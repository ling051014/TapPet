//! Optional, token-protected localhost OBS Browser Source. No network listener until enabled.
//! Adapted from qianyiai/KuroCat's local OBS SSE design (MIT).
use crate::{cats::all_cats, input_hook::InputEvent, AppState};
use serde_json::json;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener,TcpStream};
use std::sync::{mpsc,Arc,Mutex,OnceLock};
use std::sync::atomic::{AtomicBool,AtomicUsize,Ordering};
use std::thread::{self,JoinHandle};
use std::time::Duration;
use tauri::{AppHandle,Manager};

const PORT:u16=27421;
const MAX_CONNECTIONS:usize=12;
static ENABLED:AtomicBool=AtomicBool::new(false);
static PRIVACY:AtomicBool=AtomicBool::new(false);
struct Shared {
    running:AtomicBool,
    connections:AtomicUsize,
    token:String,
    clients:Mutex<Vec<mpsc::SyncSender<String>>>,
}
struct Server { shared:Arc<Shared>, thread:JoinHandle<()> }
static SERVER:OnceLock<Mutex<Option<Server>>>=OnceLock::new();
fn slot()->&'static Mutex<Option<Server>>{SERVER.get_or_init(||Mutex::new(None))}
fn url(token:&str)->String{format!("http://127.0.0.1:{PORT}/obs?token={token}")}
pub fn source_url()->Result<String,String>{
    slot().lock().map_err(|_|"OBS 狀態讀取失敗".to_string())?.as_ref().map(|s|url(&s.shared.token)).ok_or_else(||"請先啟用 OBS 透明來源".to_string())
}
pub fn sync(app:&AppHandle,enabled:bool)->Result<(),String>{
    let mut guard=slot().lock().map_err(|_|"OBS 狀態讀取失敗".to_string())?;
    if !enabled {
        ENABLED.store(false,Ordering::Release);
        if let Some(old)=guard.take(){
            old.shared.running.store(false,Ordering::Release);
            if let Ok(mut clients)=old.shared.clients.lock(){clients.clear();}
            let _=old.thread.join();
        }
        return Ok(());
    }
    if guard.is_some(){return Ok(());}
    let listener=TcpListener::bind(("127.0.0.1",PORT)).map_err(|e|format!("OBS 本機連接埠 {PORT} 無法啟用：{e}"))?;
    listener.set_nonblocking(true).map_err(|e|e.to_string())?;
    let mut random=[0u8;24];
    getrandom::fill(&mut random).map_err(|_|"無法產生 OBS 存取權杖".to_string())?;
    let token=random.iter().map(|b|format!("{b:02x}")).collect::<Vec<_>>().join("");
    let shared=Arc::new(Shared{running:AtomicBool::new(true),connections:AtomicUsize::new(0),token,clients:Mutex::new(Vec::new())});
    let run=shared.clone();let handle=app.clone();
    let thread=thread::spawn(move||{
        while run.running.load(Ordering::Acquire){
            match listener.accept(){
                Ok((stream,_))=>{
                    if run.connections.fetch_add(1,Ordering::AcqRel)>=MAX_CONNECTIONS {
                        run.connections.fetch_sub(1,Ordering::AcqRel);continue;
                    }
                    let state=run.clone();let app=handle.clone();
                    thread::spawn(move||{
                        let _guard=ConnectionGuard(state.clone());
                        serve(stream,&app,&state);
                    });
                }
                Err(e) if e.kind()==std::io::ErrorKind::WouldBlock=>thread::sleep(Duration::from_millis(25)),
                Err(_)=>break,
            }
        }
        run.running.store(false,Ordering::Release);
    });
    *guard=Some(Server{shared,thread});ENABLED.store(true,Ordering::Release);Ok(())
}
struct ConnectionGuard(Arc<Shared>);
impl Drop for ConnectionGuard{fn drop(&mut self){self.0.connections.fetch_sub(1,Ordering::AcqRel);}}
pub fn set_privacy(active:bool){
    PRIVACY.store(active,Ordering::SeqCst);
    broadcast("privacy",if active{"true"}else{"false"});
}
pub fn broadcast_input(ev:&InputEvent){
    if !ENABLED.load(Ordering::Acquire){return;}
    // 不送出密碼鍵碼、掃描碼；僅轉送已通過原生隱私過濾的動畫事件。
    if (PRIVACY.load(Ordering::SeqCst)||crate::input_hook::system_locked())&&matches!(ev,InputEvent::KeyDown{..}|InputEvent::KeyUp{..}){return;}
    if let Ok(s)=serde_json::to_string(ev){broadcast("input",&s);}
}
pub fn broadcast(event:&str,data:&str){
    if !ENABLED.load(Ordering::Acquire){return;}
    let Ok(guard)=slot().lock()else{return;};
    if let Some(server)=guard.as_ref(){
        let frame=format!("event: {}\ndata: {}\n\n",event,data.replace('\r',"").replace('\n'," "));
        if let Ok(mut clients)=server.shared.clients.lock(){
            // 排隊滿即斷線重連並清空按鍵，不讓放開事件遺失造成卡鍵。
            clients.retain(|tx|tx.try_send(frame.clone()).is_ok());
        }
    }
}
fn allowed_path(path:&str)->Option<&str>{
    let path=path.split('?').next()?;
    if path=="/obs"{return Some("obs.html");}
    let p=path.strip_prefix('/')?;
    if p.starts_with("assets/")&&!p.contains("..")&&!p.contains('\\')&&!p.contains('%')&&p.chars().all(|c|c.is_ascii_alphanumeric()||"/._-".contains(c)){Some(p)}else{None}
}
fn authorized(query:&str,token:&str)->bool{
    query.split('&').any(|p|p.strip_prefix("token=")==Some(token))
}
fn respond(stream:&mut TcpStream,status:&str,mime:&str,body:&[u8]){
    let header=format!("HTTP/1.1 {status}\r\nContent-Type: {mime}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nCross-Origin-Resource-Policy: same-origin\r\nContent-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'\r\nConnection: close\r\n\r\n",body.len());
    let _=stream.write_all(header.as_bytes());let _=stream.write_all(body);
}
fn snapshot(app:&AppHandle)->String{
    let settings=app.state::<AppState>().settings.lock().unwrap().clone();
    json!({"settings":settings,"cats":all_cats(),"privacy":PRIVACY.load(Ordering::SeqCst),"privacyPresentation":crate::privacy::current_presentation(),"gameActive":crate::game_detect::is_game_active(),"captureSuspended":app.state::<AppState>().paused_guard.load(Ordering::SeqCst)||crate::input_hook::system_locked()}).to_string()
}
fn serve(mut stream:TcpStream,app:&AppHandle,shared:&Arc<Shared>){
    let _=stream.set_read_timeout(Some(Duration::from_secs(3)));
    let _=stream.set_write_timeout(Some(Duration::from_secs(3)));
    let mut first=String::new();let mut host=String::new();let mut origin=None;
    {
        let mut reader=BufReader::new((&stream).take(8192));
        if reader.read_line(&mut first).unwrap_or(0)==0{return;}
        let mut completed=false;
        for _ in 0..64{
            let mut line=String::new();if reader.read_line(&mut line).unwrap_or(0)==0{break;}
            if line.trim().is_empty(){completed=true;break;}
            if let Some((k,v))=line.split_once(':'){
                if k.eq_ignore_ascii_case("host"){host=v.trim().to_string();}
                if k.eq_ignore_ascii_case("origin"){origin=Some(v.trim().to_string());}
            }
        }
        if !completed{return;}
    }
    let expected=format!("127.0.0.1:{PORT}");
    if host!=expected||origin.as_ref().is_some_and(|o|o!=&format!("http://{expected}")){
        respond(&mut stream,"403 Forbidden","text/plain",b"Forbidden");return;
    }
    let mut p=first.split_whitespace();
    if p.next()!=Some("GET"){respond(&mut stream,"405 Method Not Allowed","text/plain",b"GET only");return;}
    let raw=p.next().unwrap_or("");
    let (route,query)=raw.split_once('?').unwrap_or((raw,""));
    if (route=="/obs"||route=="/obs/events")&&!authorized(query,&shared.token){
        respond(&mut stream,"403 Forbidden","text/plain",b"Invalid OBS token");return;
    }
    if route=="/obs/events"{
        let (tx,rx)=mpsc::sync_channel::<String>(256);
        if let Ok(mut clients)=shared.clients.lock(){clients.push(tx);}else{return;}
        let head=b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nCross-Origin-Resource-Policy: same-origin\r\nConnection: keep-alive\r\n\r\n";
        if stream.write_all(head).is_err(){return;}
        if writeln!(stream,"event: state\ndata: {}\n",snapshot(app)).is_err(){return;}
        while shared.running.load(Ordering::Acquire){
            match rx.recv_timeout(Duration::from_secs(1)){
                Ok(frame)=>if stream.write_all(frame.as_bytes()).is_err(){break;},
                Err(mpsc::RecvTimeoutError::Timeout)=>if stream.write_all(b": ping\n\n").is_err(){break;},
                Err(_)=>break,
            }
        }
        return;
    }
    if let Some(asset)=allowed_path(raw){
        if let Some(data)=app.asset_resolver().get(asset.to_string()){
            respond(&mut stream,"200 OK",&data.mime_type,&data.bytes);return;
        }
    }
    respond(&mut stream,"404 Not Found","text/plain",b"Not Found");
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn paths_and_token(){
        assert_eq!(allowed_path("/obs?token=ok"),Some("obs.html"));
        assert_eq!(allowed_path("/assets/renderer-x.js"),Some("assets/renderer-x.js"));
        assert!(allowed_path("/assets/../Cargo.toml").is_none());
        assert!(allowed_path("/assets/%2e%2e/secret").is_none());
        assert!(allowed_path("/index.html").is_none());
        assert!(!authorized("token=no","yes"));assert!(authorized("x=1&token=yes","yes"));
    }
}
