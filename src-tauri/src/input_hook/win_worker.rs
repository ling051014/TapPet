//! Catta v1.1 的獨立輸入程序架構：只用本程式、匿名繼承管線及現有 Win32 被動監聽。
//! 不開 TCP / 命名管線服務，不保存鍵碼，不注入、不跨安全桌面、不自行提升權限。
use super::*;
use std::{io::{Read,Write},process::{Command,Stdio},os::windows::process::CommandExt,collections::VecDeque};
use std::sync::Arc;
const HELLO:&[u8;15]=b"TAPPET-INPUT/1\n";
const PAUSED:u64=1;
const PRIVATE:u64=2;
const HOOK_ONLY:u64=4;
const STATUS:u8=1;
const LOCK:u8=2;
const RESET:u8=3;
const PRIVATE_ACTIVITY:u8=4;
const DOWN:u8=5;
const UP:u8=6;
const MOUSE_DOWN:u8=7;
const MOUSE_UP:u8=8;
const WHEEL:u8=9;
const MOVE:u8=10;
// 匿名累計數；不包含實際按鍵、文字或時間序列。
const COUNTS:u8=11;
const SIZE:usize=24;
static CHILD:AtomicBool=AtomicBool::new(false);
static ACTIVE:AtomicBool=AtomicBool::new(false);
static MODE:AtomicBool=AtomicBool::new(false);
static EPOCH:AtomicU64=AtomicU64::new(1);
static CHILD_GATE:AtomicU64=AtomicU64::new(PAUSED|PRIVATE);
pub(super) fn is_child()->bool{CHILD.load(Ordering::Acquire)}
pub(super) fn active()->bool{ACTIVE.load(Ordering::Acquire)}
pub(super) fn hook_only()->bool{MODE.load(Ordering::Acquire)}
pub(super) fn bump_gate(){if !is_child(){EPOCH.fetch_add(1,Ordering::AcqRel);}}
pub(super) fn parent_gate()->u64{
    (EPOCH.load(Ordering::Acquire)<<3)|if capture_paused(){PAUSED}else{0}|if keyboard_publication_blocked(){PRIVATE}else{0}|if hook_only(){HOOK_ONLY}else{0}
}
pub(super) fn set_hook_only(value:bool){
    if MODE.swap(value,Ordering::AcqRel)!=value{
        bump_gate();
        if let Some(tx)=HOOK_TX.get(){let _=tx.send(RawHookMsg::ResetDevices);}
        let tid=WIN_HOOK_TID.load(Ordering::Acquire);
        if tid!=0{unsafe{windows_sys::Win32::UI::WindowsAndMessaging::PostThreadMessageW(tid,WM_TAPPET_PAUSE_TOGGLE,0,0);}}
    }
}
// 原生回呼當下固定 gate，防止排隊事件在防窺解除後才送出。
pub(super) fn queue(tx:&mpsc::Sender<RawHookMsg>,mut event:RawHookMsg){
    if !is_child(){let _=tx.send(event);return;}
    let gate=CHILD_GATE.load(Ordering::Acquire);
    if !matches!(&event,RawHookMsg::ResetDevices|RawHookMsg::WorkerLock(_)){
        if gate&PAUSED!=0||capture_paused(){return;}
        if gate&PRIVATE!=0||keyboard_publication_blocked(){
            event=match event{RawHookMsg::KeyDown{..}=>RawHookMsg::PrivateActivity,RawHookMsg::KeyUp{..}=>return,other=>other};
        }
    }
    let _=tx.send(RawHookMsg::WorkerPacket(gate,Box::new(event)));
}
#[derive(Clone,Copy,Debug)]
struct Packet{kind:u8,source:u8,gate:u64,a:i32,b:i32}
impl Packet{
    fn new(kind:u8,source:u8,gate:u64,a:i32,b:i32)->Self{Self{kind,source,gate,a,b}}
    fn bytes(self)->[u8;SIZE]{
        let mut out=[0;SIZE];out[0]=self.kind;out[1]=self.source;out[4..12].copy_from_slice(&self.gate.to_le_bytes());out[12..16].copy_from_slice(&self.a.to_le_bytes());out[16..20].copy_from_slice(&self.b.to_le_bytes());out
    }
    fn read(input:&mut impl Read)->std::io::Result<Self>{
        let mut b=[0;SIZE];input.read_exact(&mut b)?;Ok(Self::new(b[0],b[1],u64::from_le_bytes(b[4..12].try_into().unwrap()),i32::from_le_bytes(b[12..16].try_into().unwrap()),i32::from_le_bytes(b[16..20].try_into().unwrap())))
    }
    fn from_event(gate:u64,event:RawHookMsg)->Option<Self>{
        let (kind,source,a,b)=match event{
            RawHookMsg::WorkerLock(v)=>(LOCK,0,v as i32,0),
            RawHookMsg::ResetDevices=>(RESET,0,0,0),
            RawHookMsg::PrivateActivity=>(PRIVATE_ACTIVITY,0,0,0),
            RawHookMsg::KeyDown{vk,scan,source}=>(DOWN,source as u8,vk as i32,scan as i32),
            RawHookMsg::KeyUp{vk,scan,source}=>(UP,source as u8,vk as i32,scan as i32),
            RawHookMsg::MouseDown(name)=>(MOUSE_DOWN,0,button_id(name)?,0),
            RawHookMsg::MouseUp(name)=>(MOUSE_UP,0,button_id(name)?,0),
            RawHookMsg::MouseWheel(v)=>(WHEEL,0,v as i32,0),
            RawHookMsg::MouseMove{x,y}=>(MOVE,0,x,y),
            RawHookMsg::WorkerPacket(..)=>return None,
        };Some(Self::new(kind,source,gate,a,b))
    }
    fn event(self)->Option<RawHookMsg>{
        Some(match self.kind{
            RESET=>RawHookMsg::ResetDevices,PRIVATE_ACTIVITY=>RawHookMsg::PrivateActivity,
            DOWN|UP if (1..512).contains(&self.a)&&(0..=65535).contains(&self.b)=>{
                let source=match self.source{0=>KeySource::Primary,1=>KeySource::Hid,_=>return None};
                if self.kind==DOWN{RawHookMsg::KeyDown{vk:self.a as u32,scan:self.b as u32,source}}else{RawHookMsg::KeyUp{vk:self.a as u32,scan:self.b as u32,source}}
            },
            MOUSE_DOWN=>RawHookMsg::MouseDown(button_name(self.a)?),MOUSE_UP=>RawHookMsg::MouseUp(button_name(self.a)?),
            WHEEL=>RawHookMsg::MouseWheel(i16::try_from(self.a).ok()?),MOVE=>RawHookMsg::MouseMove{x:self.a,y:self.b},
            _=>return None,
        })
    }
}
fn button_id(name:&str)->Option<i32>{match name{"left"=>Some(0),"right"=>Some(1),"middle"=>Some(2),_=>None}}
fn button_name(id:i32)->Option<&'static str>{match id{0=>Some("left"),1=>Some("right"),2=>Some("middle"),_=>None}}
fn status(gate:u64)->Packet{
    let flags=(RAW_KEYBOARD_ACTIVE.load(Ordering::Acquire) as i32)|((RAW_MOUSE_ACTIVE.load(Ordering::Acquire) as i32)<<1)|((WIN_KEY_HOOK_ACTIVE.load(Ordering::Acquire) as i32)<<2)|((WIN_MOUSE_HOOK_ACTIVE.load(Ordering::Acquire) as i32)<<3);
    Packet::new(STATUS,0,gate,flags,0)
}
fn counts(gate:u64)->Packet{
    Packet::new(COUNTS,0,gate,RAW_CALLBACK_DOWNS.load(Ordering::Relaxed) as u32 as i32,HOOK_CALLBACK_DOWNS.load(Ordering::Relaxed) as u32 as i32)
}
fn set_status(flags:i32){
    RAW_KEYBOARD_ACTIVE.store(flags&1!=0,Ordering::Release);RAW_MOUSE_ACTIVE.store(flags&2!=0,Ordering::Release);
    WIN_KEY_HOOK_ACTIVE.store(flags&4!=0,Ordering::Release);WIN_MOUSE_HOOK_ACTIVE.store(flags&8!=0,Ordering::Release);
}
fn apply_gate(gate:u64){
    let old=CHILD_GATE.swap(gate,Ordering::AcqRel);
    let paused=gate&PAUSED!=0;
    let privacy=gate&PRIVATE!=0||system_locked();
    PASSWORD_PRIVACY_ACTIVE.store(privacy,Ordering::SeqCst);
    if old!=gate{RAW_KEY_EPOCH.fetch_add(1,Ordering::AcqRel);}
    let changed=MODE.swap(gate&HOOK_ONLY!=0,Ordering::AcqRel)!=(gate&HOOK_ONLY!=0);
    let paused_changed=HOOKS_PAUSED.swap(paused,Ordering::SeqCst)!=paused;
    if changed||paused_changed{
        let tid=WIN_HOOK_TID.load(Ordering::Acquire);
        if tid!=0{unsafe{windows_sys::Win32::UI::WindowsAndMessaging::PostThreadMessageW(tid,WM_TAPPET_PAUSE_TOGGLE,0,0);}}
    }
}
// 確認為相同 TapPet 可執行檔建立的直接子程序，且 stdin / stdout 均為管線。
// 不是可供其他應用連線的通用鍵盤服務。
fn parent_matches(parent:u32)->bool{
    use windows_sys::Win32::Foundation::{CloseHandle,INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot,Process32FirstW,Process32NextW,PROCESSENTRY32W,TH32CS_SNAPPROCESS};
    use windows_sys::Win32::System::Threading::{OpenProcess,QueryFullProcessImageNameW,PROCESS_QUERY_LIMITED_INFORMATION};
    #[link(name="kernel32")]extern "system"{fn GetStdHandle(n:u32)->windows_sys::Win32::Foundation::HANDLE;fn GetFileType(h:windows_sys::Win32::Foundation::HANDLE)->u32;}
    unsafe{
        if GetFileType(GetStdHandle((-10i32) as u32))!=3||GetFileType(GetStdHandle((-11i32) as u32))!=3{return false;}
        let snap=CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS,0);if snap==INVALID_HANDLE_VALUE||snap.is_null(){return false;}
        let mut entry:PROCESSENTRY32W=std::mem::zeroed();entry.dwSize=std::mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut found=false;let mut ok=Process32FirstW(snap,&mut entry);
        while ok!=0{if entry.th32ProcessID==std::process::id(){found=entry.th32ParentProcessID==parent;break;}ok=Process32NextW(snap,&mut entry);}
        CloseHandle(snap);if !found{return false;}
        let handle=OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION,0,parent);if handle.is_null(){return false;}
        let mut path=[0u16;32768];let mut len=path.len() as u32;
        let ok=QueryFullProcessImageNameW(handle,0,path.as_mut_ptr(),&mut len)!=0;CloseHandle(handle);
        ok&&std::env::current_exe().ok().is_some_and(|own|own.to_string_lossy().eq_ignore_ascii_case(&String::from_utf16_lossy(&path[..len as usize])))
    }
}
// 每次實體鍵盤手勢選擇一個來源。Raw Input 優先；Hook 等待短時間補齊沒有 Raw 封包的事件。
// 既有 RawKeyOwners 仍負責同一虛擬鍵的多實體鍵盤。
struct GestureArbiter{
    owner:[Option<u8>;512],recent:[Option<(Instant,u8)>;512],pending:VecDeque<(Instant,Packet)>
}
impl GestureArbiter{
    fn new()->Self{Self{owner:[None;512],recent:[None;512],pending:VecDeque::new()}}
    fn accept(&mut self,p:Packet,now:Instant)->Option<Packet>{
        if !(1..512).contains(&p.a){return None;}let i=p.a as usize;
        if p.kind==DOWN{
            if let Some(owner)=self.owner[i]{
                if owner==0&&p.source==1{self.owner[i]=Some(1);return None;}
                return if owner==p.source{Some(p)}else{None};
            }
            if self.recent[i].is_some_and(|(at,source)|source!=p.source&&now.saturating_duration_since(at)<Duration::from_millis(20)){return None;}
            self.owner[i]=Some(p.source);Some(p)
        }else if self.owner[i]==Some(p.source){
            self.owner[i]=None;self.recent[i]=Some((now,p.source));Some(p)
        }else{None}
    }
    fn push(&mut self,p:Packet,now:Instant,raw:bool,out:&mut Vec<Packet>){
        if p.kind!=DOWN&&p.kind!=UP{if p.kind==RESET||p.kind==LOCK{*self=Self::new();}out.push(p);return;}
        if p.source==0&&raw{
            if self.pending.len()>=512{*self=Self::new();out.push(Packet::new(RESET,0,p.gate,0,0));}
            self.pending.push_back((now,p));return;
        }
        if p.source==1{
            if let Some(i)=self.pending.iter().position(|(_,q)|q.a==p.a&&q.kind==p.kind&&q.gate==p.gate){self.pending.remove(i);}
        }
        if let Some(v)=self.accept(p,now){out.push(v);}
    }
    fn flush(&mut self,now:Instant,out:&mut Vec<Packet>){
        while self.pending.front().is_some_and(|(t,_)|now.saturating_duration_since(*t)>=Duration::from_millis(14)){
            let (_,p)=self.pending.pop_front().unwrap();if let Some(v)=self.accept(p,now){out.push(v);}
        }
    }
}
pub(super) fn run_child(parent:u32){
    if !parent_matches(parent){return;}
    let mut input=std::io::stdin();
    let mut hello=[0;HELLO.len()];let mut g=[0;8];
    if input.read_exact(&mut hello).is_err()||&hello!=HELLO||input.read_exact(&mut g).is_err(){return;}
    CHILD.store(true,Ordering::Release);apply_gate(u64::from_le_bytes(g));
    let (tx,rx)=mpsc::channel();if HOOK_TX.set(tx).is_err(){return;}
    // 父程序退出 / 關閉管線時立即結束；無須查找或終止其他程序。
    std::thread::spawn(move||{loop{let mut g=[0;8];if input.read_exact(&mut g).is_err(){std::process::exit(0);}apply_gate(u64::from_le_bytes(g));}});
    std::thread::spawn(||{run_windows_hook_loop();std::process::exit(0);});
    let stdout=std::io::stdout();let mut output=stdout.lock();
    let mut last_status=Instant::now()-Duration::from_secs(1);
    let mut current=CHILD_GATE.load(Ordering::Acquire);let mut arbiter=GestureArbiter::new();let mut packets=Vec::with_capacity(16);
    loop{
        let received=rx.recv_timeout(Duration::from_millis(if arbiter.pending.is_empty(){100}else{5}));
        let gate=CHILD_GATE.load(Ordering::Acquire);
        if gate!=current{current=gate;arbiter=GestureArbiter::new();}
        if let Ok(msg)=received{
            match msg{
                RawHookMsg::WorkerPacket(at,event) if at==gate||matches!(&*event,RawHookMsg::WorkerLock(_))=>{
                    if let Some(p)=Packet::from_event(at,*event){arbiter.push(p,Instant::now(),RAW_KEYBOARD_ACTIVE.load(Ordering::Acquire),&mut packets);}
                },
                RawHookMsg::ResetDevices=>{arbiter=GestureArbiter::new();packets.push(Packet::new(RESET,0,gate,0,0));},
                _=>{},
            }
        }
        arbiter.flush(Instant::now(),&mut packets);
        if last_status.elapsed()>=Duration::from_millis(400){packets.push(status(gate));packets.push(counts(gate));last_status=Instant::now();}
        for p in packets.drain(..){
            // 關閉防窺或暫停後不得重放舊 gate 事件；最後一刻再次檢查。
            let latest=CHILD_GATE.load(Ordering::Acquire);
            if !matches!(p.kind,STATUS|COUNTS|LOCK)&&(p.gate!=latest||latest&PAUSED!=0){continue;}
            if matches!(p.kind,DOWN|UP)&&(latest&PRIVATE!=0||keyboard_publication_blocked()){continue;}
            if output.write_all(&p.bytes()).and_then(|_|output.flush()).is_err(){return;}
        }
    }
}
fn receive(mut output:impl Read,heartbeat:Arc<AtomicU64>){
    let mut registered=false;
    let (mut last_raw,mut last_hook)=(0u32,0u32);
    while let Ok(p)=Packet::read(&mut output){
        if p.kind==COUNTS{
            let (raw,hook)=(p.a as u32,p.b as u32);
            RAW_CALLBACK_DOWNS.fetch_add(raw.wrapping_sub(last_raw) as u64,Ordering::Relaxed);
            HOOK_CALLBACK_DOWNS.fetch_add(hook.wrapping_sub(last_hook) as u64,Ordering::Relaxed);
            last_raw=raw;last_hook=hook;continue;
        }
        if p.kind==STATUS{
            heartbeat.store(activity_ms(),Ordering::Release);set_status(p.a);
            if !ACTIVE.swap(true,Ordering::AcqRel){crate::startup_note("input-worker-ready");}
            if !registered&&p.a&3==3{registered=true;crate::startup_note("input-raw-registration-verified");}
            continue;
        }
        if p.kind==LOCK{if p.a==0||p.a==1{set_system_locked(p.a==1);}continue;}
        if p.gate!=parent_gate()||capture_paused(){if p.kind==DOWN{PIPE_GATE_DROPS.fetch_add(1,Ordering::Relaxed);}continue;}
        if matches!(p.kind,DOWN|UP)&&keyboard_publication_blocked(){if p.kind==DOWN{PIPE_GATE_DROPS.fetch_add(1,Ordering::Relaxed);}continue;}
        if let Some(event)=p.event(){
            if matches!(&event,RawHookMsg::KeyDown{..}|RawHookMsg::PrivateActivity){NATIVE_KEY_ACTIVITY.fetch_add(1,Ordering::Relaxed);LAST_NATIVE_KEY_MS.store(activity_ms(),Ordering::Relaxed);}
            if let Some(tx)=HOOK_TX.get(){let _=tx.send(RawHookMsg::WorkerPacket(p.gate,Box::new(event)));}
        }
    }
}
fn attempt()->bool{
    let Ok(exe)=std::env::current_exe()else{return false;};
    let Ok(mut child)=Command::new(exe).arg("--tappet-input-worker").arg(std::process::id().to_string())
        .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).creation_flags(0x08000000).spawn()else{return false;};
    let (Some(mut input),Some(output))=(child.stdin.take(),child.stdout.take())else{let _=child.kill();let _=child.wait();return false;};
    let heartbeat=Arc::new(AtomicU64::new(activity_ms()));let clock=heartbeat.clone();
    let reader=std::thread::spawn(move||receive(output,clock));
    let mut gate=parent_gate();let start=Instant::now();
    let connected=input.write_all(HELLO).and_then(|_|input.write_all(&gate.to_le_bytes())).and_then(|_|input.flush()).is_ok();
    if connected{loop{
        if !matches!(child.try_wait(),Ok(None)){break;}
        if activity_ms().saturating_sub(heartbeat.load(Ordering::Acquire))>8000{break;}
        let next=parent_gate();if next!=gate{gate=next;if input.write_all(&gate.to_le_bytes()).and_then(|_|input.flush()).is_err(){break;}}
        std::thread::sleep(Duration::from_millis(30));
    }}
    drop(input);let _=child.kill();let _=child.wait();let _=reader.join();
    ACTIVE.store(false,Ordering::Release);set_status(0);bump_gate();
    if let Some(tx)=HOOK_TX.get(){let _=tx.send(RawHookMsg::ResetDevices);}
    start.elapsed()>=Duration::from_secs(30)
}
pub(super) fn supervise(){
    let mut failures=0;
    loop{
        if attempt(){failures=0;}else{failures+=1;}
        if failures>=3{crate::startup_note("input-worker-fallback-local");run_windows_hook_loop();return;}
        std::thread::sleep(Duration::from_millis(500));
    }
}
#[cfg(test)]mod tests{
    use super::*;
    #[test]fn pipe_packets_preserve_epoch_and_validate_kind(){
        let p=Packet::new(DOWN,1,41,65,30);let q=Packet::read(&mut &p.bytes()[..]).unwrap();
        assert_eq!(q.gate,41);assert!(matches!(q.event(),Some(RawHookMsg::KeyDown{vk:65,scan:30,source:KeySource::Hid})));
        assert!(Packet::new(DOWN,7,41,65,30).event().is_none());assert!(Packet::new(DOWN,0,41,999,30).event().is_none());
    }
    #[test]fn raw_and_hook_yield_one_gesture_and_hook_fills_missing_raw(){
        let mut a=GestureArbiter::new();let now=Instant::now();let mut out=Vec::new();
        let p=|kind,source|Packet::new(kind,source,16,65,30);
        a.push(p(DOWN,0),now,true,&mut out);a.push(p(DOWN,1),now,true,&mut out);
        a.push(p(UP,0),now+Duration::from_millis(70),true,&mut out);a.push(p(UP,1),now+Duration::from_millis(70),true,&mut out);
        a.flush(now+Duration::from_millis(90),&mut out);assert_eq!(out.len(),2);
        assert_eq!(out[0].kind,DOWN);assert_eq!(out[1].kind,UP);
        out.clear();let t=now+Duration::from_millis(200);a.push(p(DOWN,0),t,true,&mut out);a.flush(t+Duration::from_millis(15),&mut out);
        a.push(p(UP,0),t+Duration::from_millis(60),true,&mut out);a.flush(t+Duration::from_millis(80),&mut out);
        assert_eq!(out.len(),2);assert_eq!(out[0].source,0);assert_eq!(out[1].kind,UP);
    }
}
