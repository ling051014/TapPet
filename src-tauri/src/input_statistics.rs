//! 選配本機匿名彙總。由原生去重後事件唯一計數，完全獨立於渲染器與 OBS。
use serde::{Deserialize,Serialize};
use std::{collections::{BTreeMap,VecDeque},sync::{Mutex,OnceLock,atomic::{AtomicBool,AtomicU64,Ordering}},time::{Instant,Duration,SystemTime,UNIX_EPOCH}};
#[derive(Clone,Default,Deserialize,Serialize)]
#[serde(default,rename_all="camelCase")]
pub struct Bucket{keys:u64,clicks:[u64;3],wheel:u64,pixels:u64,active_ms:u64,peak_kps:u32,peak_kpm:u32,key_counts:BTreeMap<u32,u64>}
#[derive(Clone,Default,Deserialize,Serialize)]
#[serde(default,rename_all="camelCase")]
struct Store{enabled:bool,lifetime:Bucket,hours:BTreeMap<u64,Bucket>}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Snapshot{enabled:bool,lifetime:Bucket,hours:BTreeMap<u64,Bucket>,kps:usize,kpm:usize,error:Option<String>}
struct State{store:Store,dirty:bool,revision:u64,last_save:Instant,last_event:Option<Instant>,stamps:VecDeque<Instant>,error:Option<String>}
static STATE:OnceLock<Mutex<State>>=OnceLock::new();
static ENABLED:AtomicBool=AtomicBool::new(false);
static CHANGE_REV:AtomicU64=AtomicU64::new(0);
static SAVE_GATE:OnceLock<Mutex<()>>=OnceLock::new();
static SAVE_IN_FLIGHT:AtomicBool=AtomicBool::new(false);
fn save_gate()->&'static Mutex<()>{SAVE_GATE.get_or_init(||Mutex::new(()))}
fn mark_dirty(s:&mut State){s.dirty=true;s.revision=s.revision.wrapping_add(1);CHANGE_REV.store(s.revision,Ordering::Release);}
fn path()->std::path::PathBuf{crate::config::app_data_dir().join("input-statistics.json")}
fn hour()->u64{SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs()/3600}
fn state()->&'static Mutex<State>{STATE.get_or_init(||{
 let mut error=None;let store=match std::fs::read(path()){Ok(bytes)=>match serde_json::from_slice::<Store>(&bytes){Ok(s)=>s,Err(e)=>{error=Some(format!("統計資料無法讀取：{e}"));Store::default()}},Err(e) if e.kind()==std::io::ErrorKind::NotFound=>Store::default(),Err(e)=>{error=Some(e.to_string());Store::default()}};
 ENABLED.store(store.enabled,Ordering::Release);
 Mutex::new(State{store,dirty:false,revision:0,last_save:Instant::now(),last_event:None,stamps:VecDeque::new(),error})
})}
pub fn initialize(){let _=state();}
fn write_snapshot(store:&Store)->Result<(),String>{
 let p=path();let parent=p.parent().ok_or("無法取得統計資料夾")?;
 let data=serde_json::to_vec(store).map_err(|e|e.to_string())?;
 std::fs::create_dir_all(parent).map_err(|e|e.to_string())?;
 let tmp=p.with_extension("tmp");
 std::fs::write(&tmp,data).map_err(|e|e.to_string())?;
 std::fs::rename(&tmp,&p).map_err(|e|e.to_string())
}
fn save(s:&mut State)->Result<(),String>{
 if !s.dirty{return Ok(())}
 let _gate=save_gate().lock().map_err(|_|"統計寫入鎖損壞".to_string())?;
 write_snapshot(&s.store)?;s.dirty=false;s.last_save=Instant::now();s.error=None;Ok(())
}
pub fn flush(){if let Ok(mut s)=state().lock(){if let Err(e)=save(&mut s){s.error=Some(e);s.last_save=Instant::now();}}}
/// 鍵鼠派送執行緒僅複製匿名彙總；序列化與檔案 I/O 不進入輸入熱路徑。
pub fn flush_due(){
 if SAVE_IN_FLIGHT.load(Ordering::Acquire){return;}
 let Some(m)=STATE.get()else{return};
 let (snapshot,revision)={
  let Ok(s)=m.try_lock()else{return};
  if !s.dirty||s.last_save.elapsed()<Duration::from_secs(15){return;}
  if SAVE_IN_FLIGHT.compare_exchange(false,true,Ordering::AcqRel,Ordering::Relaxed).is_err(){return;}
  (s.store.clone(),s.revision)
 };
 std::thread::spawn(move||{
  let result=match save_gate().lock(){
   Ok(_gate)=>{
    if CHANGE_REV.load(Ordering::Acquire)!=revision{None}
    else{Some(write_snapshot(&snapshot))}
   },
   Err(_)=>Some(Err("統計寫入鎖損壞".into())),
  };
  if let Some(m)=STATE.get(){if let Ok(mut s)=m.lock(){
   if let Some(result)=result{
    match result{
     Ok(())=>{if s.revision==revision{s.dirty=false;s.error=None;}s.last_save=Instant::now();},
     Err(e)=>{s.error=Some(e);s.last_save=Instant::now();}
    }
   }
  }}
  SAVE_IN_FLIGHT.store(false,Ordering::Release);
 });
}
pub fn interrupt(){if !ENABLED.load(Ordering::Acquire){return}if let Ok(mut s)=state().lock(){s.last_event=None;s.stamps.clear();}}
#[derive(Clone,Copy)]
enum Event{Key(u32),Click(usize),Wheel(u64),Motion(u64)}
fn add(b:&mut Bucket,event:Event,active:u64,kps:u32,kpm:u32){
 b.active_ms=b.active_ms.saturating_add(active);b.peak_kps=b.peak_kps.max(kps);b.peak_kpm=b.peak_kpm.max(kpm);
 match event{Event::Key(v)=>{b.keys=b.keys.saturating_add(1);let n=b.key_counts.entry(v).or_default();*n=n.saturating_add(1);},Event::Click(i)=>{if i<3{b.clicks[i]=b.clicks[i].saturating_add(1);}},Event::Wheel(n)=>b.wheel=b.wheel.saturating_add(n),Event::Motion(n)=>b.pixels=b.pixels.saturating_add(n)}
}
fn speed(s:&mut State,now:Instant)->(usize,usize){while s.stamps.front().map_or(false,|v|now.saturating_duration_since(*v)>=Duration::from_secs(60)){s.stamps.pop_front();}(s.stamps.iter().rev().take_while(|v|now.saturating_duration_since(**v)<Duration::from_secs(1)).count(),s.stamps.len())}
fn record(event:Event){
 if !ENABLED.load(Ordering::Acquire)||crate::input_hook::password_privacy_active()||crate::input_hook::system_locked(){return}
 if let Ok(mut s)=state().lock(){if !s.store.enabled{return}let now=Instant::now();let active=s.last_event.map_or(0,|v|{let d=now.saturating_duration_since(v);if d<=Duration::from_secs(30){d.as_millis() as u64}else{0}});s.last_event=Some(now);
 if matches!(event,Event::Key(_)){s.stamps.push_back(now);if s.stamps.len()>6000{s.stamps.pop_front();}}
 // 非鍵盤事件不能創造新的 KPS / KPM 峰值，不必在每筆高頻滑鼠位移掃描按鍵時間佇列。
 let (kps,kpm)=if matches!(event,Event::Key(_)){speed(&mut s,now)}else{(0,0)};let h=hour();
 add(&mut s.store.lifetime,event,active,kps as u32,kpm as u32);add(s.store.hours.entry(h).or_default(),event,active,kps as u32,kpm as u32);
 // 近 366 天詳細小時彙總，永久累計另存。每次啟用均可清除。
 let cutoff=h.saturating_sub(366*24);while s.store.hours.keys().next().map_or(false,|k|*k<cutoff){s.store.hours.pop_first();}
 mark_dirty(&mut s);
 }}
pub fn key(v:u32){if v<=511{record(Event::Key(v))}}
pub fn click(i:usize){record(Event::Click(i))}
pub fn wheel(delta:i16){if delta!=0{record(Event::Wheel(u64::from(delta.unsigned_abs()).div_ceil(120)))}}
pub fn motion(pixels:f64){if pixels.is_finite()&&pixels>0.0&&pixels<20000.0{record(Event::Motion(pixels.round() as u64))}}
#[tauri::command]
pub fn get_input_statistics()->Result<Snapshot,String>{let mut s=state().lock().map_err(|_|"無法讀取統計")?;let (kps,kpm)=speed(&mut s,Instant::now());Ok(Snapshot{enabled:s.store.enabled,lifetime:s.store.lifetime.clone(),hours:s.store.hours.clone(),kps,kpm,error:s.error.clone()})}
#[tauri::command]
pub fn set_input_statistics(enabled:bool)->Result<(),String>{let mut s=state().lock().map_err(|_|"無法更新統計")?;if s.error.is_some()&&!s.dirty&&enabled{return Err("舊統計資料無法讀取，請先匯出備份或明確清除".into())}s.store.enabled=enabled;s.last_event=None;s.stamps.clear();mark_dirty(&mut s);ENABLED.store(enabled,Ordering::Release);save(&mut s)}
#[tauri::command]
pub fn clear_input_statistics()->Result<(),String>{let mut s=state().lock().map_err(|_|"無法清除統計")?;let enabled=s.store.enabled;s.store=Store{enabled,..Store::default()};s.stamps.clear();s.last_event=None;mark_dirty(&mut s);save(&mut s)}
#[cfg(test)]mod tests{use super::*;#[test]fn aggregate_counts(){let mut b=Bucket::default();add(&mut b,Event::Key(65),0,1,1);add(&mut b,Event::Key(65),100,2,2);add(&mut b,Event::Click(1),200,0,2);add(&mut b,Event::Wheel(2),0,0,2);assert_eq!(b.keys,2);assert_eq!(b.key_counts[&65],2);assert_eq!(b.clicks,[0,1,0]);assert_eq!(b.active_ms,300);assert_eq!(b.peak_kps,2);assert_eq!(b.wheel,2);}}
