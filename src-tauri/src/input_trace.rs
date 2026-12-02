//! 使用者主動啟動的 20 秒診斷。只在記憶體保存匿名累計數，不保存按鍵、文字、視窗標題或輸入時序。
use serde::Serialize;
use std::{sync::{Mutex,atomic::{AtomicU64,Ordering}},time::{Duration,Instant}};
use crate::{input_hook,privacy,game_detect};
const DURATION:Duration=Duration::from_secs(20);
static NEXT:AtomicU64=AtomicU64::new(1);
static STATE:Mutex<Option<Trace>>=Mutex::new(None);
#[derive(Clone,Debug,Default,Serialize)]
#[serde(rename_all="camelCase")]
pub(crate) struct TraceReport{
    pub id:u64,pub running:bool,pub seconds_remaining:u64,
    pub raw:u64,pub hook:u64,pub received:u64,pub dispatched:u64,pub privacy_pulses:u64,pub gate_drops:u64,
    pub renderer_received:u64,pub renderer_delivered:u64,
    pub samples:u64,pub unknown_privacy_samples:u64,pub guarded_samples:u64,pub game_samples:u64,pub foreground_game_samples:u64,pub genshin_samples:u64,pub paused_samples:u64,pub worker_samples:u64,
    pub elevated:bool,
}
struct Trace{start:Instant,base:[u64;6],report:TraceReport}
fn deltas(base:[u64;6],now:[u64;6])->[u64;6]{std::array::from_fn(|i|now[i].saturating_sub(base[i]))}
fn sample(t:&mut Trace){
    let [raw,hook,received,dispatched,privacy_pulses,gate_drops]=deltas(t.base,input_hook::diagnostic_counts());
    let (paused,guarded,worker)=input_hook::diagnostic_flags();
    let r=&mut t.report;r.raw=raw;r.hook=hook;r.received=received;r.dispatched=dispatched;r.privacy_pulses=privacy_pulses;r.gate_drops=gate_drops;
    r.samples+=1;r.unknown_privacy_samples+=u64::from(privacy::diagnostic_reason()=="unavailable");
    r.guarded_samples+=u64::from(guarded);r.game_samples+=u64::from(game_detect::is_game_active());
    let kind=game_detect::foreground_kind();r.foreground_game_samples+=u64::from(kind!=0);r.genshin_samples+=u64::from(kind==2);
    r.paused_samples+=u64::from(paused);r.worker_samples+=u64::from(worker);
    let remain=DURATION.saturating_sub(t.start.elapsed());
    r.seconds_remaining=remain.as_secs()+u64::from(remain.subsec_nanos()>0);r.running=!remain.is_zero();
}
pub(crate) fn begin()->Result<u64,String>{
    let mut state=STATE.lock().map_err(|_|"診斷狀態無法取得")?;
    if state.as_ref().is_some_and(|t|t.report.running){return Err("正在進行輸入診斷".into());}
    let id=NEXT.fetch_add(1,Ordering::Relaxed);
    *state=Some(Trace{start:Instant::now(),base:input_hook::diagnostic_counts(),report:TraceReport{id,running:true,seconds_remaining:20,elevated:crate::win_is_elevated(),..Default::default()}});
    drop(state);
    std::thread::spawn(move||loop{
        std::thread::sleep(Duration::from_millis(250));
        let Ok(mut state)=STATE.lock()else{return;};
        let Some(t)=state.as_mut().filter(|t|t.report.id==id&&t.report.running)else{return;};
        sample(t);if !t.report.running{return;}
    });
    Ok(id)
}
pub(crate) fn report()->Option<TraceReport>{STATE.lock().ok().and_then(|s|s.as_ref().map(|t|t.report.clone()))}
pub(crate) fn renderer(id:u64,received:u32,delivered:u32){
    if let Ok(mut state)=STATE.lock(){if let Some(t)=state.as_mut().filter(|t|t.report.id==id&&t.start.elapsed()<=DURATION+Duration::from_secs(2)){
        t.report.renderer_received=t.report.renderer_received.max(received as u64);
        t.report.renderer_delivered=t.report.renderer_delivered.max(delivered.min(received) as u64);
    }}
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn diagnostic_count_deltas_never_underflow(){
        assert_eq!(deltas([10,20,5,4,3,2],[15,25,9,2,3,4]),[5,5,4,0,0,2]);
    }
}
