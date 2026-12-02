//! Codex → TapPet 本機狀態橋接，使用者明確操作才安裝 Hooks。
use serde::Serialize;
use serde_json::{json,Value};
use std::{fs,io::{Read,Write},net::{SocketAddr,TcpStream},path::{Path,PathBuf},time::{Duration,SystemTime,UNIX_EPOCH}};

const MARKER:&str="--tappet-codex-hook";
const EVENTS:&[(&str,&str)]=&[
    ("UserPromptSubmit","working"),("PreToolUse","command"),
    ("PermissionRequest","waiting"),("PostToolUse","working"),
    ("Stop","done"),("Interrupt",""),("SessionEnd","interrupted"),
];

#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct CodexHookStatus{pub installed:bool,pub path:String,pub message:String}

fn hooks_path()->Result<PathBuf,String>{
    let home=std::env::var_os("CODEX_HOME").map(PathBuf::from)
        .or_else(||std::env::var_os("USERPROFILE").map(|p|PathBuf::from(p).join(".codex")))
        .or_else(||std::env::var_os("HOME").map(|p|PathBuf::from(p).join(".codex")))
        .ok_or("找不到 Codex 使用者設定資料夾")?;
    Ok(home.join("hooks.json"))
}
fn ours(handler:&Value)->bool{
    handler.get("type").and_then(Value::as_str)==Some("command") &&
    handler.get("command").and_then(Value::as_str).is_some_and(|s|s.ends_with(MARKER))
}
fn installed(doc:&Value)->bool{
    doc.get("hooks").and_then(Value::as_object).is_some_and(|events|
        events.values().any(|groups|groups.as_array().is_some_and(|groups|
            groups.iter().any(|g|g.get("hooks").and_then(Value::as_array)
                .is_some_and(|handlers|handlers.iter().any(ours))))))
}
fn read_doc(path:&Path)->Result<Value,String>{
    match fs::read(path){
        Ok(bytes)=>{
            let doc:Value=serde_json::from_slice(&bytes).map_err(|e|format!("Codex Hooks JSON 格式錯誤，未覆蓋既有設定：{e}"))?;
            if !doc.is_object(){return Err("Codex Hooks 頂層格式錯誤".into());}
            Ok(doc)
        }
        Err(e) if e.kind()==std::io::ErrorKind::NotFound=>Ok(json!({})),
        Err(e)=>Err(format!("Codex Hooks 讀取失敗：{e}")),
    }
}
fn command()->Result<String,String>{
    let exe=std::env::current_exe().map_err(|e|e.to_string())?;
    let text=exe.to_string_lossy();
    if text.chars().any(|c|c=='"'||c=='\n'||c=='\r'||c as u32==96){return Err("安裝路徑包含不能安全用於 Hook 的字元".into());}
    #[cfg(windows)]
    {Ok(format!("\"{text}\" {MARKER}"))}
    #[cfg(not(windows))]
    {Ok(format!("\"{}\" {MARKER}",text.replace('\\',"\\\\").replace('$',"\\$")))}
}
fn modify(doc:&mut Value,add:bool,cmd:&str)->Result<(),String>{
    let root=doc.as_object_mut().ok_or("Hook 文件不是物件")?;
    if !add&&!root.contains_key("hooks"){return Ok(());}
    let events=root.entry("hooks").or_insert_with(||json!({})).as_object_mut()
        .ok_or("既有 hooks 欄位格式錯誤，已停止修改")?;
    // 完全保留其他工具的 Hooks，只移除 TapPet 自己的 command。
    for &(name,state) in EVENTS {
        if let Some(v)=events.get_mut(name){
            let groups=v.as_array_mut().ok_or_else(||format!("{name} 的設定不是陣列"))?;
            for g in groups.iter_mut(){
                let commands=g.get_mut("hooks").and_then(Value::as_array_mut)
                    .ok_or_else(||format!("{name} 的既有 Hook 格式錯誤"))?;
                commands.retain(|c|!ours(c));
            }
            groups.retain(|g|g.get("hooks").and_then(Value::as_array).is_some_and(|v|!v.is_empty()));
        }
        if add&&!state.is_empty() {
            events.entry(name).or_insert_with(||json!([])).as_array_mut()
                .ok_or_else(||format!("{name} 格式不相容"))?
                .push(json!({"hooks":[{"type":"command","command":cmd,"commandWindows":cmd,"timeout":3}]}));
        }
    }
    Ok(())
}
fn save(path:&Path,doc:&Value)->Result<(),String>{
    let dir=path.parent().ok_or("Codex 路徑無效")?;
    fs::create_dir_all(dir).map_err(|e|e.to_string())?;
    let stamp=SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos();
    let tmp=path.with_extension(format!("json.tappet-tmp-{stamp}"));
    let bak=path.with_extension(format!("json.tappet-backup-{stamp}"));
    fs::write(&tmp,serde_json::to_vec_pretty(doc).map_err(|e|e.to_string())?).map_err(|e|e.to_string())?;
    let exists=path.exists();
    if exists {
        if let Err(e)=fs::copy(path,&bak){let _=fs::remove_file(&tmp);return Err(format!("無法備份原有 Hooks，已停止修改：{e}"));}
        if let Err(e)=fs::remove_file(path){let _=fs::remove_file(&tmp);return Err(format!("無法寫入 Hooks：{e}"));}
    }
    if let Err(e)=fs::rename(&tmp,path){
        if exists{let _=fs::copy(&bak,path);}
        let _=fs::remove_file(&tmp);
        return Err(format!("Hooks 更新失敗，已嘗試還原備份：{e}"));
    }
    Ok(())
}
pub fn status()->Result<CodexHookStatus,String>{
    let path=hooks_path()?;
    let found=installed(&read_doc(&path)?);
    Ok(CodexHookStatus{
        installed:found,path:path.to_string_lossy().into_owned(),
        message:if found{"已安裝。請在 Codex 的 /hooks 信任 TapPet Hooks。".into()}else{"未安裝 Codex Hooks".into()}
    })
}
pub fn install()->Result<CodexHookStatus,String>{
    let path=hooks_path()?;
    let original=read_doc(&path)?;
    let mut changed=original.clone();
    modify(&mut changed,true,&command()?)?;
    if original!=changed{save(&path,&changed)?;}
    status()
}
pub fn uninstall()->Result<CodexHookStatus,String>{
    let path=hooks_path()?;
    if !path.exists(){return status();}
    let original=read_doc(&path)?;
    let mut changed=original.clone();
    modify(&mut changed,false,"")?;
    if original!=changed{save(&path,&changed)?;}
    status()
}
#[tauri::command] pub fn get_codex_hook_status()->Result<CodexHookStatus,String>{status()}
#[tauri::command] pub fn install_codex_hooks()->Result<CodexHookStatus,String>{install()}
#[tauri::command] pub fn uninstall_codex_hooks()->Result<CodexHookStatus,String>{uninstall()}

fn event_state(name:&str)->Option<&'static str>{
    EVENTS.iter().find(|(event,state)|*event==name&&!state.is_empty()).map(|(_,state)|*state)
}
fn anonymous_session(raw:&str)->Option<String>{
    if raw.is_empty()||raw.len()>256{return None;}
    let mut hash=0xcbf29ce484222325u64;
    for byte in raw.bytes(){hash^=u64::from(byte);hash=hash.wrapping_mul(0x100000001b3);}
    Some(format!("cx_{hash:016x}"))
}
fn send(port:u16,session:&str,state:&str)->std::io::Result<()>{
    let addr=SocketAddr::from(([127,0,0,1],port));
    let mut stream=TcpStream::connect_timeout(&addr,Duration::from_millis(250))?;
    stream.set_write_timeout(Some(Duration::from_millis(250)))?;
    let body=json!({"jsonrpc":"2.0","id":1,"method":"tools/call",
        "params":{"name":"report_ai_state","arguments":{"sessionId":session,"state":state}}}).to_string();
    let message=format!("POST /mcp HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",body.len());
    stream.write_all(message.as_bytes())
}
pub fn relay(){
    let mut input=String::new();
    let _=std::io::stdin().take(1024*1024).read_to_string(&mut input);
    if let Ok(v)=serde_json::from_str::<Value>(&input){
        let event=v.get("hook_event_name").and_then(Value::as_str).unwrap_or("");
        let session=v.get("session_id").and_then(Value::as_str).unwrap_or("");
        if let (Some(state),Some(id))=(event_state(event),anonymous_session(session)){
            let s=crate::config::load_settings();
            if s.mcp_enabled&&s.ai_activity_enabled {
                let port=if s.mcp_port==0{27420}else{s.mcp_port};
                let _=send(port,&id,state);
            }
        }
        // Codex Stop 需要合法 JSON 回覆；不更動權限、回應或停止邏輯。
        if event=="Stop"{let _=std::io::stdout().write_all(b"{}\n");}
    }
}
#[cfg(test)] mod tests{
    use super::*;
    #[test] fn preserves_existing_hooks_and_uninstalls(){
        let mut config=json!({"hooks":{"Stop":[{"hooks":[{"type":"command","command":"echo keep"}]}]},"custom":123});
        modify(&mut config,true,"TapPet.exe --tappet-codex-hook").unwrap();
        assert!(installed(&config));
        let snapshot=config.clone();
        modify(&mut config,true,"TapPet.exe --tappet-codex-hook").unwrap();
        assert_eq!(config,snapshot);
        modify(&mut config,false,"").unwrap();
        assert!(!installed(&config));
        assert!(config["hooks"]["SessionEnd"].is_null());
        assert_eq!(config["hooks"]["Stop"][0]["hooks"][0]["command"],"echo keep");
        assert_eq!(config["custom"],123);
    }
    #[test] fn refuses_incompatible_file(){
        let mut broken=json!({"hooks":{"Stop":{"wrong":true}}});
        assert!(modify(&mut broken,true,"TapPet.exe --tappet-codex-hook").is_err());
    }
    #[test] fn event_mapping_and_anonymity(){
        assert_eq!(event_state("Stop"),Some("done"));
        assert_eq!(event_state("SessionStart"),None);
        assert_eq!(event_state("SessionEnd"),Some("interrupted"));
        assert_eq!(event_state("Interrupt"),None);
        assert_eq!(anonymous_session("test"),anonymous_session("test"));
        assert_ne!(anonymous_session("test"),anonymous_session("other"));
    }
}