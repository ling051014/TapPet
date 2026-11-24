//! Work-area placement for multiple displays, including negative desktop coordinates.
use serde::Serialize;
use tauri::{AppHandle, Manager, PhysicalPosition, WebviewWindow};
use crate::AppState;
use std::sync::atomic::Ordering;
use std::time::Duration;

#[derive(Clone,Serialize)]
#[serde(rename_all="camelCase")]
pub struct DisplayChoice { id:String, label:String }

fn id(m:&tauri::Monitor)->String {
    let pos=m.position();
    format!("{}|{}|{}",m.name().map(|s|s.as_str()).unwrap_or("Display"),pos.x,pos.y)
}
pub fn list(win:&WebviewWindow)->Vec<DisplayChoice>{
    win.available_monitors().unwrap_or_default().iter().enumerate().map(|(i,m)|DisplayChoice{
        id:id(m),label:format!("{} · {}×{} ({},{})",m.name().map(|s|s.as_str()).unwrap_or(&format!("螢幕 {}",i+1)),m.size().width,m.size().height,m.position().x,m.position().y)
    }).collect()
}
fn select(win:&WebviewWindow,pin:&str)->Option<tauri::Monitor>{
    let monitors=win.available_monitors().ok()?;
    if let Some(m)=monitors.iter().find(|m|id(m)==pin){return Some(m.clone());}
    // 名稱唯一時容許螢幕排列改變；名稱重複時不猜測，暫回主螢幕。
    let name=pin.rsplitn(3,'|').last().unwrap_or(pin);
    let matches:Vec<_>=monitors.iter().filter(|m|m.name().is_some_and(|s|s.as_str()==name)).collect();
    if matches.len()==1{return Some(matches[0].clone());}
    win.primary_monitor().ok().flatten().or_else(||monitors.first().cloned())
}
fn anchor(x:i32,y:i32,w:u32,h:u32,window_w:u32,window_h:u32,pad:i32)->(i32,i32){
    let right=x as i64+w as i64;let bottom=y as i64+h as i64;
    ((right-window_w as i64-pad as i64).max(x as i64) as i32,
     (bottom-window_h as i64-pad as i64).max(y as i64) as i32)
}
pub fn place(win:&WebviewWindow,pin:&str)->Option<(i32,i32)>{
    let m=select(win,pin)?;
    let a=m.work_area();let sz=win.outer_size().ok()?;
    let pad=(12.0*m.scale_factor()).round() as i32;
    let target=anchor(a.position.x,a.position.y,a.size.width,a.size.height,sz.width,sz.height,pad);
    if win.outer_position().ok().map(|p|(p.x,p.y))!=Some(target){
        let _=win.set_position(PhysicalPosition::new(target.0,target.1));
    }
    Some(target)
}
pub fn watch(app:AppHandle){
    std::thread::spawn(move||loop{
        std::thread::sleep(Duration::from_millis(1600));
        let state=app.state::<AppState>();
        let pinned=state.settings.lock().ok().and_then(|s|s.display_pin.clone());
        if pinned.is_none()||state.dragging.load(Ordering::Relaxed)||crate::scale_preview_active(){continue;}
        let handle=app.clone();
        let _=app.run_on_main_thread(move||{
            let state=handle.state::<AppState>();
            if state.dragging.load(Ordering::Relaxed)||crate::scale_preview_active(){return;}
            let pin=state.settings.lock().ok().and_then(|s|s.display_pin.clone());
            if let (Some(pin),Some(win))=(pin,handle.get_webview_window("main")){
                // 未連接的螢幕不刪除偏好；重連後恢復所選位置。
                let _=place(&win,&pin);
            }
        });
    });
}
#[cfg(test)]
mod tests{use super::*;
 #[test]fn negative_work_area(){
    assert_eq!(anchor(-1920,0,1920,1040,420,440,12),(-432,588));
    assert_eq!(anchor(0,-1080,1920,1080,420,440,12),(1488,-452));
 }
 #[test]fn oversized_pet(){assert_eq!(anchor(-100,-40,100,100,420,440,12),(-100,-40));}
}
