//! Codex → TapPet 本機狀態橋接，使用者明確操作才安裝 Hooks。
use serde::Serialize;
use serde_json::{json,Value};
use std::{fs,io::{Read,Write},net::{SocketAddr,TcpStream},path::{Path,PathBuf},time::{Duration,SystemTime,UNIX_EPOCH}};

const MARKER:&str="--tappet-codex-hook";
const EVENTS:&[(&str,&str)]=&[
    ("UserPromptSubmit","working"),("PreToolUse","command"),
    ("PermissionRequest","waiting"),("PostToolUse","working"),
    ("PreModelRequest","working"),("Stop","done"),("Interrupt","interrupted"),("SessionEnd","interrupted"),
];

#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct CodexHookStatus{pub installed:bool,pub needs_repair:bool,pub path:String,pub message:String}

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
    if text.chars().any(|c|c=='\n'||c=='\r'){return Err("安裝路徑包含無法安全使用的字元".into());}
    #[cfg(windows)]
    {
        // Codex Windows Hooks 由 PowerShell 執行；帶引號的 EXE 路徑本身不是呼叫指令。
        // 顯式導向 stdin/stdout，GUI 子程序不會等待或遺失 JSON 輸入。
        let path=text.replace('\'',"''");
        Ok(format!("$p=New-Object System.Diagnostics.ProcessStartInfo; $p.FileName='{path}'; $p.Arguments='{MARKER}'; $p.UseShellExecute=$false; $p.CreateNoWindow=$true; $p.RedirectStandardInput=$true; $p.RedirectStandardOutput=$true; $x=[System.Diagnostics.Process]::Start($p); [Console]::OpenStandardInput().CopyTo($x.StandardInput.BaseStream); $x.StandardInput.Close(); $out=$x.StandardOutput.ReadToEnd(); $x.WaitForExit(); if($out){{[Console]::Out.Write($out)}} # {MARKER}"))
    }
    #[cfg(not(windows))]
    {Ok(format!("'{}' {MARKER}",text.replace('\'',"'\\''")))}
}
fn current_install(doc:&Value,cmd:&str)->bool{
    EVENTS.iter().all(|(name,state)|state.is_empty()||doc["hooks"][*name].as_array().is_some_and(|groups|
        groups.iter().any(|g|g["hooks"].as_array().is_some_and(|handlers|
            handlers.iter().any(|v|ours(v)&&v["command"].as_str()==Some(cmd)&&v["commandWindows"].as_str()==Some(cmd))))))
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
        if !add&&events.get(name).and_then(Value::as_array).is_some_and(|v|v.is_empty()){events.remove(name);}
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
    let doc=read_doc(&path)?;
    let found=installed(&doc);
    let needs_repair=found&&!current_install(&doc,&command()?);
    Ok(CodexHookStatus{
        installed:found,needs_repair,path:path.to_string_lossy().into_owned(),
        message:if needs_repair{"已安裝舊版 Hooks，請更新聯動並重新信任。".into()}else if found{"設定已安裝；實際連線請查看事件接收狀態。".into()}else{"未安裝 Codex Hooks".into()}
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
// 只保存最近一次匿名事件和結果，不保留工作內容、會話 ID 或命令。
#[derive(Clone,Serialize,Default)]
#[serde(rename_all="camelCase")]
struct EventStamp{at:u64,event:String,result:String}
#[derive(Clone,Serialize,Default)]
#[serde(rename_all="camelCase")]
struct RuntimeDiagnostic{received:u64,renderer_received:u64,last_received:Option<EventStamp>,last_renderer:Option<EventStamp>,last_test_renderer:Option<EventStamp>}
static DIAGNOSTIC:std::sync::Mutex<RuntimeDiagnostic>=std::sync::Mutex::new(RuntimeDiagnostic{received:0,renderer_received:0,last_received:None,last_renderer:None,last_test_renderer:None});
fn stamp(event:&str,result:&str)->EventStamp{
    EventStamp{at:SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64,event:event.into(),result:result.into()}
}
fn diagnostic_path()->PathBuf{crate::config::app_data_dir().join("codex-hook-last.json")}
fn write_attempt(event:&str,result:&str){
    let path=diagnostic_path();
    let Some(dir)=path.parent() else{return};
    if fs::create_dir_all(dir).is_err(){return;}
    let value=stamp(event,result);
    let temp=path.with_extension(format!("tmp-{}-{}",std::process::id(),value.at));
    if let Ok(data)=serde_json::to_vec(&value){if fs::write(&temp,data).is_ok(){let _=fs::rename(&temp,&path);}}
    let _=fs::remove_file(temp);
}
fn codex_state(event:&Value)->Option<(&str,bool)>{
    let id=event["sessionId"].as_str()?;
    let state=event["state"].as_str()?;
    if !["working","command","waiting","done","error","interrupted"].contains(&state){return None;}
    if id=="cx_test"{return Some((state,true));}
    let hex=id.strip_prefix("cx_")?;
    if hex.len()==16&&hex.bytes().all(|b|b.is_ascii_hexdigit()){Some((state,false))}else{None}
}
pub(crate) fn record_dispatched(event:&Value){
    if let Some((state,false))=codex_state(event){
        if let Ok(mut d)=DIAGNOSTIC.lock(){d.received+=1;d.last_received=Some(stamp(state,"dispatched"));}
    }
}
#[tauri::command]
pub fn report_codex_renderer(window:tauri::WebviewWindow,event:Value){
    if window.label()!="main"{return;}
    if let Some((state,test))=codex_state(&event){
        if let Ok(mut d)=DIAGNOSTIC.lock(){
            if test{d.last_test_renderer=Some(stamp(state,"accepted"));}
            else{d.renderer_received+=1;d.last_renderer=Some(stamp(state,"accepted"));}
        }
    }
}
fn parse_response(response:&str)->Result<Value,String>{
    let (header,body)=response.split_once("\r\n\r\n").ok_or("invalid_response")?;
    if header.split_whitespace().nth(1)!=Some("200"){return Err("http_rejected".into());}
    serde_json::from_str(body).map_err(|_|"invalid_json".into())
}
fn request(port:u16,method:&str,path:&str,body:&str)->Result<Value,String>{
    let addr=SocketAddr::from(([127,0,0,1],port));
    let mut stream=TcpStream::connect_timeout(&addr,Duration::from_millis(250)).map_err(|_|"connect_failed")?;
    stream.set_write_timeout(Some(Duration::from_millis(250))).map_err(|_|"write_failed")?;
    stream.set_read_timeout(Some(Duration::from_millis(750))).map_err(|_|"read_failed")?;
    let message=format!("{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",body.len());
    stream.write_all(message.as_bytes()).map_err(|_|"write_failed")?;
    let mut response=String::new();
    stream.take(65536).read_to_string(&mut response).map_err(|_|"read_failed")?;
    parse_response(&response)
}
fn send(port:u16,session:&str,state:&str)->Result<(),String>{
    let body=json!({"jsonrpc":"2.0","id":1,"method":"tools/call",
        "params":{"name":"report_ai_state","arguments":{"sessionId":session,"state":state}}}).to_string();
    let reply=request(port,"POST","/mcp",&body)?;
    if reply.get("error").is_some()||reply["result"]["isError"].as_bool()!=Some(false){return Err("event_rejected".into());}
    let accepted=reply["result"]["content"][0]["text"].as_str().and_then(|s|serde_json::from_str::<Value>(s).ok()).is_some_and(|v|v["dispatched"].as_bool()==Some(true));
    if accepted{Ok(())}else{Err("no_dispatch_ack".into())}
}
fn current_port(s:&crate::config::AppSettings)->u16{if s.mcp_port==0{27420}else{s.mcp_port}}
#[tauri::command]
pub async fn get_codex_hook_diagnostics()->Result<Value,String>{
    tauri::async_runtime::spawn_blocking(||{
        let s=crate::config::load_settings();
        let health=s.mcp_enabled&&request(current_port(&s),"GET","/health","").ok().is_some_and(|v|v["ok"].as_bool()==Some(true)&&v["name"].as_str()==Some("tappet"));
        let last=fs::read(diagnostic_path()).ok().and_then(|b|serde_json::from_slice::<Value>(&b).ok());
        let live=DIAGNOSTIC.lock().map_err(|_|"診斷暫時無法讀取".to_string())?.clone();
        Ok(json!({"mcpReady":health,"enabled":s.ai_activity_enabled&&s.mcp_enabled,"lastAttempt":last,"runtime":live}))
    }).await.map_err(|e|e.to_string())?
}
#[tauri::command]
pub async fn test_codex_hook()->Result<(),String>{
    tauri::async_runtime::spawn_blocking(||{
        let s=crate::config::load_settings();
        if !s.mcp_enabled||!s.ai_activity_enabled{return Err("請先開啟 MCP 擴充及 AI 工作狀態".into());}
        if let Ok(mut d)=DIAGNOSTIC.lock(){d.last_test_renderer=None;}
        send(current_port(&s),"cx_test","working")?;
        std::thread::sleep(Duration::from_millis(1800));
        send(current_port(&s),"cx_test","done")
    }).await.map_err(|e|e.to_string())?
}
pub fn relay(){
    let mut input=String::new();
    let _=std::io::stdin().take(1024*1024).read_to_string(&mut input);
    if let Ok(v)=serde_json::from_str::<Value>(&input){
        let event=v.get("hook_event_name").and_then(Value::as_str).unwrap_or("");
        let session=v.get("session_id").and_then(Value::as_str).unwrap_or("");
        if let (Some(state),Some(id))=(event_state(event),anonymous_session(session)){
            let s=crate::config::load_settings();
            if s.mcp_enabled&&s.ai_activity_enabled{
                let result=send(current_port(&s),&id,state);
                write_attempt(event,result.as_ref().map(|_|"dispatched").unwrap_or_else(|e|e.as_str()));
            }else{write_attempt(event,"disabled");}
        }
        // 不批准、不拒絕、不修改 Codex 的工作；Stop 回覆空物件。
        if event=="Stop"{let _=std::io::stdout().write_all(b"{}\n");}
    }else{write_attempt("unknown","invalid_input");}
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
    #[test] fn response_ack_is_required(){
        assert!(parse_response("HTTP/1.1 200 OK\r\n\r\n{}").is_ok());
        assert!(parse_response("HTTP/1.1 403 Forbidden\r\n\r\n{}").is_err());
        assert!(parse_response("HTTP/1.1 200 OK\r\n\r\ninvalid").is_err());
    }
    #[test] fn refuses_incompatible_file(){
        let mut broken=json!({"hooks":{"Stop":{"wrong":true}}});
        assert!(modify(&mut broken,true,"TapPet.exe --tappet-codex-hook").is_err());
    }
    #[test] fn event_mapping_and_anonymity(){
        assert_eq!(event_state("Stop"),Some("done"));
        assert_eq!(event_state("SessionStart"),None);
        assert_eq!(event_state("SessionEnd"),Some("interrupted"));
        assert_eq!(event_state("Interrupt"),Some("interrupted"));
        assert_eq!(event_state("PreModelRequest"),Some("working"));
        assert_eq!(anonymous_session("test"),anonymous_session("test"));
        assert_ne!(anonymous_session("test"),anonymous_session("other"));
    }
}