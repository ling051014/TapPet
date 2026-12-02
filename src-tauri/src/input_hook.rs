use serde::Serialize;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::mpsc;
use std::sync::OnceLock;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
#[cfg(windows)]
mod win_worker;

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum InputEvent {
    KeyDown {
        vk: u32,
        scan: u32,
        repeat: bool,
        #[serde(rename = "imeZhuyin")]
        ime_zhuyin: Option<bool>,
    },
    KeyUp {
        vk: u32,
        scan: u32,
    },
    MouseDown {
        button: String,
    },
    MouseUp {
        button: String,
    },
    MouseWheel {
        delta: i16,
    },
    MouseMove {
        x: i32,
        y: i32,
        nx: f64,
        ny: f64,
    },
    PrivacyTyping,
    ResetInputs,
}

#[allow(dead_code)]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
#[repr(u8)]
enum KeySource {
    Primary = 0, // Windows 低階 Hook 備援；macOS CGEventTap
    Hid = 1,     // Windows Raw Input；macOS IOHIDManager
    #[cfg(target_os="macos")]
    AppKit = 2,  // macOS 被動全域 NSEvent 備援
}

enum RawHookMsg {
    #[cfg(windows)]
    WorkerPacket(u64,Box<RawHookMsg>),
    #[cfg(windows)]
    WorkerLock(bool),
    KeyDown {
        vk: u32,
        scan: u32,
        source: KeySource,
    },
    KeyUp {
        vk: u32,
        scan: u32,
        source: KeySource,
    },
    PrivateActivity,
    ResetDevices,
    MouseDown(&'static str),
    MouseUp(&'static str),
    MouseWheel(i16),
    MouseMove {
        x: i32,
        y: i32,
    },
}

static HOOK_TX: OnceLock<mpsc::Sender<RawHookMsg>> = OnceLock::new();

// 在原生回呼當下隔離密碼欄輸入，避免事件排隊期間切換焦點後洩出舊鍵碼。
fn send_key_event(tx: &mpsc::Sender<RawHookMsg>, event: RawHookMsg) {
    if capture_paused() { return; }
    #[cfg(windows)]
    if let RawHookMsg::KeyDown{source,..}=&event{
        match source{
            KeySource::Hid=>{RAW_CALLBACK_DOWNS.fetch_add(1,Ordering::Relaxed);},
            KeySource::Primary=>{HOOK_CALLBACK_DOWNS.fetch_add(1,Ordering::Relaxed);},
        }
    }
    #[cfg(windows)]
    if win_worker::is_child(){win_worker::queue(tx,event);return;}
    // Secure Event Input 不可透過 HID 或任何備援管道繞過。
    #[cfg(target_os="macos")]
    if macos_hook::secure_input_enabled(){return;}
    #[cfg(target_os="linux")]
    if LINUX_KEY_GUARD.load(Ordering::SeqCst){return;}
    // 狀態診斷只累計原生回呼，不記錄任何實際鍵碼。
    if matches!(&event,RawHookMsg::KeyDown{..}){NATIVE_KEY_ACTIVITY.fetch_add(1,Ordering::Relaxed);LAST_NATIVE_KEY_MS.store(activity_ms(),Ordering::Relaxed);}
    if PASSWORD_PRIVACY_ACTIVE.load(Ordering::SeqCst) {
        match event {
            RawHookMsg::KeyDown { vk, .. } => {
                if is_alt_vk(vk) { ALT_HELD.store(true, Ordering::Relaxed); }
                let _ = tx.send(RawHookMsg::PrivateActivity);
            }
            RawHookMsg::KeyUp { vk, .. } => {
                if is_alt_vk(vk) { ALT_HELD.store(false, Ordering::Relaxed); }
            }
            _ => {}
        }
    } else {
        let _ = tx.send(event);
    }
}
static KEY_EVENTS_RECEIVED: AtomicU64 = AtomicU64::new(0);
// 只保留程序內匿名活動計數與最後活動時間，不保存按鍵、座標或輸入內容。
static NATIVE_KEY_ACTIVITY:AtomicU64=AtomicU64::new(0);
#[cfg(windows)]
static RAW_CALLBACK_DOWNS:AtomicU64=AtomicU64::new(0);
#[cfg(windows)]
static HOOK_CALLBACK_DOWNS:AtomicU64=AtomicU64::new(0);
#[cfg(windows)]
static PIPE_GATE_DROPS:AtomicU64=AtomicU64::new(0);
#[cfg(windows)]
static PRIVATE_ACTIVITY_COUNT:AtomicU64=AtomicU64::new(0);
#[cfg(windows)]
pub(crate) fn diagnostic_counts()->[u64;6]{
    [RAW_CALLBACK_DOWNS.load(Ordering::Relaxed),HOOK_CALLBACK_DOWNS.load(Ordering::Relaxed),NATIVE_KEY_ACTIVITY.load(Ordering::Relaxed),PUBLIC_KEY_ACTIVITY.load(Ordering::Relaxed),PRIVATE_ACTIVITY_COUNT.load(Ordering::Relaxed),PIPE_GATE_DROPS.load(Ordering::Relaxed)]
}
#[cfg(windows)]
pub(crate) fn diagnostic_flags()->(bool,bool,bool){
    (capture_paused(),keyboard_publication_blocked(),win_worker::active())
}
static PUBLIC_KEY_ACTIVITY:AtomicU64=AtomicU64::new(0);
static LAST_NATIVE_KEY_MS:AtomicU64=AtomicU64::new(0);
static LAST_PUBLIC_KEY_MS:AtomicU64=AtomicU64::new(0);
static ACTIVITY_CLOCK:OnceLock<Instant>=OnceLock::new();
fn activity_ms()->u64{ACTIVITY_CLOCK.get_or_init(Instant::now).elapsed().as_millis().min(u64::MAX as u128-1) as u64+1}
fn recent_activity(last:&AtomicU64)->bool{let at=last.load(Ordering::Relaxed);at!=0&&activity_ms().saturating_sub(at)<=10000}
#[cfg(windows)]
static WINDOW_ACTIVITY_SERIAL:AtomicU64=AtomicU64::new(0);
#[cfg(windows)]
pub(crate) fn window_activity_serial()->u64{WINDOW_ACTIVITY_SERIAL.load(Ordering::Relaxed)}
static ALT_HELD: AtomicBool = AtomicBool::new(false);
static HOOKS_PAUSED: AtomicBool = AtomicBool::new(false);
static SYSTEM_LOCKED:AtomicBool=AtomicBool::new(false);
pub fn system_locked()->bool{SYSTEM_LOCKED.load(Ordering::SeqCst)}
fn capture_paused()->bool{HOOKS_PAUSED.load(Ordering::SeqCst)||system_locked()}
#[cfg(windows)]
fn set_system_locked(active:bool){
    if SYSTEM_LOCKED.load(Ordering::SeqCst)==active{return;}
    if !active{set_password_privacy_active(true);}
    SYSTEM_LOCKED.store(active,Ordering::SeqCst);
    win_worker::bump_gate();
    ALT_HELD.store(false,Ordering::Relaxed);
    if let Some(tx)=HOOK_TX.get(){let _=tx.send(RawHookMsg::ResetDevices);}
    let tid=WIN_HOOK_TID.load(Ordering::SeqCst);
    if tid!=0{unsafe{windows_sys::Win32::UI::WindowsAndMessaging::PostThreadMessageW(tid,WM_TAPPET_PAUSE_TOGGLE,0,0);}}
}
static PASSWORD_PRIVACY_ACTIVE: AtomicBool = AtomicBool::new(false);
#[cfg(windows)]
static RAW_KEY_EPOCH:AtomicU64=AtomicU64::new(0);
#[cfg(target_os="linux")]
static LINUX_KEY_GUARD:AtomicBool=AtomicBool::new(true);
#[cfg(target_os="linux")]
pub fn set_linux_keyboard_guard(enabled:bool){
    if LINUX_KEY_GUARD.swap(enabled,Ordering::SeqCst)!=enabled{if let Some(tx)=HOOK_TX.get(){let _=tx.send(RawHookMsg::ResetDevices);}}
}


pub fn reset_after_system_resume(){
    #[cfg(windows)]
    win_worker::bump_gate();
    ALT_HELD.store(false,Ordering::Relaxed);
    if let Some(tx)=HOOK_TX.get(){let _=tx.send(RawHookMsg::ResetDevices);}
    #[cfg(windows)]
    {
        let tid=WIN_HOOK_TID.load(Ordering::SeqCst);
        if tid!=0{unsafe{windows_sys::Win32::UI::WindowsAndMessaging::PostThreadMessageW(tid,WM_TAPPET_PAUSE_TOGGLE,0,0);}}
    }
    #[cfg(target_os="macos")]
    macos_hook::request_reconnect_without_prompt();
}
pub fn password_privacy_active()->bool { PASSWORD_PRIVACY_ACTIVE.load(Ordering::SeqCst) }
fn keyboard_publication_blocked()->bool{
    #[cfg(target_os="macos")]
    if macos_hook::secure_input_enabled(){return true;}
    system_locked()||password_privacy_active()
}

pub fn set_password_privacy_active(active: bool) {
    let changed=PASSWORD_PRIVACY_ACTIVE.swap(active,Ordering::SeqCst)!=active;
    #[cfg(windows)]
    if changed{RAW_KEY_EPOCH.fetch_add(1,Ordering::AcqRel);win_worker::bump_gate();}
    #[cfg(not(windows))]
    let _=changed;
    crate::obs::set_privacy(active);
}
#[cfg(windows)]
static WIN_HOOK_TID: AtomicU32 = AtomicU32::new(0);
#[cfg(windows)]
const WM_TAPPET_PAUSE_TOGGLE: u32 = 0x8007; // WM_APP 訊息偏移量 +7
#[cfg(windows)]
static RAW_KEYBOARD_ACTIVE: AtomicBool = AtomicBool::new(false);
#[cfg(windows)]
static RAW_MOUSE_ACTIVE: AtomicBool = AtomicBool::new(false);
#[cfg(windows)]
static WIN_KEY_HOOK_ACTIVE:AtomicBool=AtomicBool::new(false);
#[cfg(windows)]
static WIN_MOUSE_HOOK_ACTIVE:AtomicBool=AtomicBool::new(false);

#[derive(serde::Serialize)]
#[serde(rename_all="camelCase")]
pub struct InputDiagnostics{keyboard_raw:bool,mouse_raw:bool,elevated:bool,paused:bool,platform:&'static str,backend:&'static str,keyboard_available:bool,mouse_available:bool,keyboard_guarded:bool,recent_native_key:bool,recent_public_key:bool,native_key_events:u64,public_key_events:u64,worker_active:bool,hook_only:bool,keyboard_hook:bool,privacy_reason:&'static str,#[cfg(windows)] trace:Option<crate::input_trace::TraceReport>}
pub fn input_diagnostics()->InputDiagnostics{
    #[cfg(windows)]
    let (keyboard_raw,mouse_raw,elevated)=(RAW_KEYBOARD_ACTIVE.load(Ordering::Acquire),RAW_MOUSE_ACTIVE.load(Ordering::Acquire),crate::win_is_elevated());
    #[cfg(not(windows))]
    let (keyboard_raw,mouse_raw,elevated)=(false,false,false);
    #[cfg(windows)]
    let (backend,keyboard_available,mouse_available,keyboard_guarded)=(if win_worker::active(){"Windows / 獨立輸入程序"}else{"Windows / 本機輸入執行緒"},keyboard_raw||WIN_KEY_HOOK_ACTIVE.load(Ordering::Acquire),mouse_raw||WIN_MOUSE_HOOK_ACTIVE.load(Ordering::Acquire),keyboard_publication_blocked());
    #[cfg(target_os="macos")]
    let (backend,keyboard_available,mouse_available,keyboard_guarded)={
        let s=macos_hook::get_macos_input_status();
        ("CoreGraphics / HID / AppKit",(s.tap_active&&s.tap_has_keyboard)||s.hid_active||s.appkit_active,s.tap_active,s.secure_input)
    };
    #[cfg(target_os="linux")]
    let (backend,keyboard_available,mouse_available,keyboard_guarded)={
        let active=linux_hook::active();let guarded=LINUX_KEY_GUARD.load(Ordering::SeqCst);
        (if linux_hook::is_x11_session(){"X11 / XRecord"}else{"Wayland / 未支援"},active&&!guarded,active,guarded)
    };
    #[cfg(all(not(windows),not(target_os="macos"),not(target_os="linux")))]
    let (backend,keyboard_available,mouse_available,keyboard_guarded)=("未支援",false,false,false);
    #[cfg(windows)]
    let (worker_active,hook_only,keyboard_hook)=(win_worker::active(),win_worker::hook_only(),WIN_KEY_HOOK_ACTIVE.load(Ordering::Acquire));
    #[cfg(not(windows))]
    let (worker_active,hook_only,keyboard_hook)=(false,false,false);
    InputDiagnostics{#[cfg(windows)] trace:crate::input_trace::report(),privacy_reason:crate::privacy::diagnostic_reason(),worker_active,hook_only,keyboard_hook,keyboard_raw,mouse_raw,elevated,paused:capture_paused(),platform:std::env::consts::OS,backend,keyboard_available,mouse_available,keyboard_guarded:keyboard_guarded||keyboard_publication_blocked(),recent_native_key:recent_activity(&LAST_NATIVE_KEY_MS),recent_public_key:recent_activity(&LAST_PUBLIC_KEY_MS),native_key_events:NATIVE_KEY_ACTIVITY.load(Ordering::Relaxed),public_key_events:PUBLIC_KEY_ACTIVITY.load(Ordering::Relaxed)}
}
fn is_alt_vk(vk: u32) -> bool {
    matches!(vk, 0x12 | 0xA4 | 0xA5)
}

pub fn is_alt_pressed() -> bool {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_MENU};
        let async_down = unsafe { (GetAsyncKeyState(VK_MENU as i32) as u16 & 0x8000) != 0 };
        if async_down {
            return true;
        }
    }
    #[cfg(target_os="linux")]
    if linux_hook::is_alt_pressed(){return true;}
    ALT_HELD.load(Ordering::Relaxed)
}

pub fn set_hooks_paused(paused: bool) {
    let changed=HOOKS_PAUSED.swap(paused, Ordering::SeqCst)!=paused;
    #[cfg(windows)]
    if changed{win_worker::bump_gate();}
    #[cfg(not(windows))]
    let _=changed;
    if paused {
        ALT_HELD.store(false, Ordering::Relaxed);
    }
    #[cfg(windows)]
    {
        let tid = WIN_HOOK_TID.load(Ordering::SeqCst);
        if tid != 0 {
            unsafe {
                windows_sys::Win32::UI::WindowsAndMessaging::PostThreadMessageW(
                    tid,
                    WM_TAPPET_PAUSE_TOGGLE,
                    paused as usize,
                    0,
                );
            }
        }
    }
}

/// 在 macOS 的 CGEventTap 與 IOHIDManager 同時回報相同實體按鍵或
/// Karabiner 模擬按鍵時，排除持續按住的重複事件及跨來源的重複事件
struct KeyDeduplicator {
    logical_pressed: [bool; 512],
    last_down: [Option<(Instant, KeySource)>; 512],
}

impl KeyDeduplicator {
    fn new() -> Self {
        Self {
            logical_pressed: [false; 512],
            last_down: [None; 512],
        }
    }

    /// 應發送 KeyDown 時回傳 Some(repeat)；
    /// 若為跨來源重複事件則回傳 None
    fn on_key_down(&mut self, vk: u32, source: KeySource, now: Instant) -> Option<bool> {
        let idx = vk as usize;
        if idx >= 512 {
            return Some(false);
        }
        if self.logical_pressed[idx] {
            if let Some((_, prev_src)) = self.last_down[idx] {
                if prev_src != source {
                    // 按鍵已按住時，另一個同步擷取管道送來的重複事件
                    return None;
                }
            }
            return Some(true);
        }
        // 防止極短按壓的競態條件：管道 A 已送出按下與放開，
        // 數毫秒後管道 B 才補送相同按鍵的按下事件
        if let Some((prev_at, prev_src)) = self.last_down[idx] {
            if prev_src != source && now.duration_since(prev_at) < Duration::from_millis(40) {
                return None;
            }
        }
        self.logical_pressed[idx] = true;
        self.last_down[idx] = Some((now, source));
        Some(false)
    }

    /// 若應發送 KeyUp 則回傳 true
    fn on_key_up(&mut self, vk: u32, _source: KeySource) -> bool {
        let idx = vk as usize;
        if idx >= 512 {
            return true;
        }
        if !self.logical_pressed[idx] {
            return false;
        }
        self.logical_pressed[idx] = false;
        true
    }
}

/// 將 USB HID 使用代碼（用途頁 0x07，鍵盤 / 數字鍵盤）轉成
/// TapPet 前端鍵盤配置使用的 Windows 虛擬按鍵代碼
#[allow(dead_code)]
pub fn hid_usage_to_vk(usage: u32) -> Option<u32> {
    let vk = match usage {
        // 字母 A～Z（0x04～0x1D）
        0x04..=0x1D => 0x41 + (usage - 0x04),
        // 數字 1～9（0x1E～0x26），以及 0（0x27）
        0x1E..=0x26 => 0x31 + (usage - 0x1E),
        0x27 => 0x30,
        // 控制與編輯按鍵
        0x28 => 0x0D, // Return / Enter（確認鍵）
        0x29 => 0x1B, // Escape（退出鍵）
        0x2A => 0x08, // Backspace（退格鍵）
        0x2B => 0x09, // Tab（定位鍵）
        0x2C => 0x20, // Space（空白鍵）
        // 標點符號鍵
        0x2D => 0xBD, // 符號鍵 -
        0x2E => 0xBB, // 符號鍵 =
        0x2F => 0xDB, // 符號鍵 [
        0x30 => 0xDD, // 符號鍵 ]
        0x31 | 0x32 => 0xDC, // 反斜線及非美規 # 鍵
        0x33 => 0xBA, // 符號鍵 ;
        0x34 => 0xDE, // 符號鍵 '
        0x35 => 0xC0, // 符號鍵 `
        0x36 => 0xBC, // 符號鍵 ,
        0x37 => 0xBE, // 符號鍵 .
        0x38 => 0xBF, // /
        0x39 => 0x14, // CapsLock（大寫鎖定鍵）
        // 功能鍵 F1～F12（0x3A～0x45）
        0x3A..=0x45 => 0x70 + (usage - 0x3A),
        // 導覽按鍵
        0x49 => 0x2D, // Insert（插入鍵）
        0x4A => 0x24, // Home（行首鍵）
        0x4B => 0x21, // PageUp（上一頁）
        0x4C => 0x2E, // Delete（向前刪除）
        0x4D => 0x23, // End（行尾鍵）
        0x4E => 0x22, // PageDown（下一頁）
        0x4F => 0x27, // 右方向鍵
        0x50 => 0x25, // 左方向鍵
        0x51 => 0x28, // 下方向鍵
        0x52 => 0x26, // 上方向鍵
        // 數字鍵盤
        0x53 => 0x90,  // NumLock / Clear（數字鎖定 / 清除鍵）
        0x54 => 0x6F,  // 數字鍵盤除號
        0x55 => 0x6A,  // 數字鍵盤乘號
        0x56 => 0x6D,  // 數字鍵盤減號
        0x57 => 0x6B,  // 數字鍵盤加號
        0x58 => 0x10D, // 數字鍵盤 Enter
        0x59..=0x61 => 0x61 + (usage - 0x59), // 數字鍵盤 1～9
        0x62 => 0x60,  // 數字鍵盤 0
        0x63 => 0x6E,  // 數字鍵盤小數點
        // 修飾鍵
        0xE0 => 0xA2, // 左側 Ctrl
        0xE1 => 0xA0, // 左側 Shift
        0xE2 => 0xA4, // 左側 Option / Alt
        0xE3 => 0x5B, // 左側 Command / GUI
        0xE4 => 0xA3, // 右側 Ctrl
        0xE5 => 0xA1, // 右側 Shift
        0xE6 => 0xA5, // 右側 Option / Alt
        0xE7 => 0x5C, // 右側 Command / GUI
        _ => return None,
    };
    Some(vk)
}

// 非 Windows 尚未接入系統注音辨識；手動顯示選項仍共用。
#[cfg(windows)]
fn detect_active_bopomofo_ime() -> Option<bool> {
    crate::ime::current_mode()
}
#[cfg(not(windows))]
fn detect_active_bopomofo_ime() -> Option<bool> { None }

#[cfg(windows)]
pub(crate) fn ime_monitor_suspended() -> bool {
    PASSWORD_PRIVACY_ACTIVE.load(Ordering::SeqCst) || capture_paused()
}

pub fn start_global_hooks(app: AppHandle) {
    #[cfg(windows)]
    crate::ime::start_monitor();
    let (tx, rx) = mpsc::channel::<RawHookMsg>();
    let _ = HOOK_TX.set(tx);
    #[cfg(target_os="macos")]
    macos_hook::start_appkit_fallback(app.clone());

    // 維持原本 TW 注音辨識、HID 去重及滑鼠事件限制。
    // 定期校正已發送的按鍵狀態；不發送未曾公開的按鍵。
    std::thread::spawn(move || {
        let mut dedup = KeyDeduplicator::new();
        let mut published = [false; 512];
        let mut mouse_down = [false; 3];
        let mut last_mouse_emit = Instant::now() - Duration::from_secs(1);
        let mut last_mouse_xy: Option<(i32, i32)> = None;
        let mut pending_mouse:Option<(i32,i32)>=None;
        let mut last_reconcile = Instant::now();
        let mut last_statistics_flush = Instant::now() - Duration::from_secs(1);
        let mut last_private_pulse = Instant::now() - Duration::from_secs(1);
        let mut was_private = false;
        let mut was_paused = false;
        let btn_index = |btn: &str| match btn {
            "left" => Some(0usize), "right" => Some(1), "middle" => Some(2), _ => None
        };
        let emit = |ev: InputEvent| {
            // 原神等全螢幕視窗內已正常收到的活動，用於自己的非搶焦置頂檢查；
            // 不修改遊戲視窗、焦點或輸入。防窺事件不觸發。
            #[cfg(windows)]
            if matches!(&ev,InputEvent::KeyDown{..}|InputEvent::MouseDown{..}|InputEvent::MouseMove{..})&&!keyboard_publication_blocked(){WINDOW_ACTIVITY_SERIAL.fetch_add(1,Ordering::Relaxed);}
            if matches!(&ev,InputEvent::KeyDown{..}){PUBLIC_KEY_ACTIVITY.fetch_add(1,Ordering::Relaxed);LAST_PUBLIC_KEY_MS.store(activity_ms(),Ordering::Relaxed);}
            #[cfg(windows)]
            if matches!(&ev,InputEvent::PrivacyTyping){PRIVATE_ACTIVITY_COUNT.fetch_add(1,Ordering::Relaxed);}
            crate::obs::broadcast_input(&ev); let _ = app.emit("tappet-input", ev);
        };
        loop {
            let timeout=if pending_mouse.is_some(){Duration::from_millis(16).saturating_sub(last_mouse_emit.elapsed())}else{Duration::from_millis(150)};
            let msg = match rx.recv_timeout(timeout) {
                Ok(m) => Some(m),
                Err(mpsc::RecvTimeoutError::Timeout) => None,
                Err(mpsc::RecvTimeoutError::Disconnected) => break,
            };
            #[cfg(windows)]
            let msg=match msg{Some(RawHookMsg::WorkerPacket(gate,event)) if gate==win_worker::parent_gate()=>Some(*event),Some(RawHookMsg::WorkerPacket(..))=>None,other=>other};
            let private = keyboard_publication_blocked();
            let paused = capture_paused();
            if private != was_private || paused != was_paused {
                // 使用不含鍵碼的重設事件；不把密碼按鍵或暫停中的輸入傳給前端。
                crate::input_statistics::interrupt();
                pending_mouse=None;last_mouse_xy=None;
                published.fill(false);
                mouse_down.fill(false);
                dedup = KeyDeduplicator::new();
                ALT_HELD.store(false, Ordering::Relaxed);
                emit(InputEvent::ResetInputs);
                was_private = private;
                was_paused = paused;
            }
            // 持續高頻輸入也只需定期檢查統計落盤，不必每個硬體事件競爭 Mutex。
            if last_statistics_flush.elapsed()>=Duration::from_millis(250){crate::input_statistics::flush_due();last_statistics_flush=Instant::now();}
            if paused { continue; }
            if let Some(msg) = msg {
                match msg {
                    #[cfg(windows)]
                    RawHookMsg::WorkerPacket(..)|RawHookMsg::WorkerLock(_)=>{},
                    RawHookMsg::ResetDevices => {
                        pending_mouse=None;last_mouse_xy=None;
                        published.fill(false); mouse_down.fill(false);
                        dedup=KeyDeduplicator::new();
                        ALT_HELD.store(false,Ordering::Relaxed);
                        emit(InputEvent::ResetInputs);
                    }
                    RawHookMsg::PrivateActivity => {
                        if private && last_private_pulse.elapsed() >= Duration::from_millis(45) {
                            last_private_pulse = Instant::now();
                            emit(InputEvent::PrivacyTyping);
                        }
                    }
                    RawHookMsg::KeyDown { vk, scan, source } => {
                        #[cfg(target_os="linux")]
                        if LINUX_KEY_GUARD.load(Ordering::SeqCst){continue;}
                        if is_alt_vk(vk) { ALT_HELD.store(true, Ordering::Relaxed); }
                        if let Some(repeat) = dedup.on_key_down(vk, source, Instant::now()) {
                            if private || keyboard_publication_blocked() {
                                if !repeat { emit(InputEvent::PrivacyTyping); }
                            } else if (vk as usize) < published.len() {
                                let repeat = repeat && published[vk as usize];
                                // 偵測 IME 後再次確認隱私狀態，避免跨欄位切換的競態。
                                let ime_zhuyin = if repeat { None } else { detect_active_bopomofo_ime() };
                                if keyboard_publication_blocked() { continue; }
                                published[vk as usize] = true;
                                if !repeat { KEY_EVENTS_RECEIVED.fetch_add(1, Ordering::Relaxed); crate::input_statistics::key(vk); }
                                emit(InputEvent::KeyDown { vk, scan, repeat, ime_zhuyin });
                            }
                        }
                    }
                    RawHookMsg::KeyUp { vk, scan, source } => {
                        #[cfg(target_os="linux")]
                        if LINUX_KEY_GUARD.load(Ordering::SeqCst){continue;}
                        // Shift、Win+Space 等切換後重新查詢實際狀態，不猜測每次 Shift 都切換輸入法。
                        #[cfg(windows)]
                        if matches!(vk, 0x10 | 0xA0 | 0xA1 | 0x11 | 0xA2 | 0xA3 | 0x12 | 0xA4 | 0xA5 | 0x5B | 0x5C | 0x20) {
                            crate::ime::invalidate_mode();
                        }
                        if is_alt_vk(vk) { ALT_HELD.store(false, Ordering::Relaxed); }
                        let _ = dedup.on_key_up(vk, source);
                        if (vk as usize) < published.len() && published[vk as usize] {
                            published[vk as usize] = false;
                            if !private && !keyboard_publication_blocked() {
                                emit(InputEvent::KeyUp { vk, scan });
                            }
                        }
                    }
                    RawHookMsg::MouseDown(btn) => {
                        if let Some(i) = btn_index(btn) { if !mouse_down[i] && !private && !keyboard_publication_blocked(){crate::input_statistics::click(i);} mouse_down[i] = true; }
                        emit(InputEvent::MouseDown { button: btn.to_string() });
                    }
                    RawHookMsg::MouseUp(btn) => {
                        #[cfg(windows)]
                        crate::ime::invalidate_mode();
                        if let Some(i) = btn_index(btn) { mouse_down[i] = false; }
                        emit(InputEvent::MouseUp { button: btn.to_string() });
                    }
                    RawHookMsg::MouseWheel(delta) => {if !private && !keyboard_publication_blocked(){crate::input_statistics::wheel(delta);} emit(InputEvent::MouseWheel { delta });},
                    RawHookMsg::MouseMove { x, y } => {
                        pending_mouse=Some((x,y));
                    }
                }
            }
            // Flush the last sample even if no subsequent packet arrives.
            if last_mouse_emit.elapsed()>=Duration::from_millis(16){
                if let Some((x,y))=pending_mouse.take(){
                    if !HOOKS_PAUSED.load(Ordering::SeqCst)&&last_mouse_xy.map_or(true,|(lx,ly)|x.abs_diff(lx)>1||y.abs_diff(ly)>1){
                        if !private && !keyboard_publication_blocked(){if let Some((lx,ly))=last_mouse_xy{crate::input_statistics::motion((f64::from(x)-f64::from(lx)).hypot(f64::from(y)-f64::from(ly)));}}
                        last_mouse_emit=Instant::now();last_mouse_xy=Some((x,y));
                        let (nx,ny)=normalize_screen_point(x,y);
                        emit(InputEvent::MouseMove{x,y,nx,ny});
                    }
                }
            }
            #[cfg(windows)]
            if last_reconcile.elapsed() >= Duration::from_millis(350) {
                use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState,VK_LBUTTON,VK_RBUTTON,VK_MBUTTON};
                last_reconcile = Instant::now();
                // Raw Input 自身回報 make/break；不能使用前景權限相關的 GetAsyncKeyState
                // 覆寫仍按住的硬體按鍵（例如遊戲焦點或系統管理員視窗）。
                // 僅在可確認前景程序權限時校正低階 Hook；Raw Input 永遠不以逾時釋放。
                if RAW_MOUSE_ACTIVE.load(Ordering::Acquire)&&RAW_KEYBOARD_ACTIVE.load(Ordering::Acquire){continue;}
                if !mouse_down.iter().any(|v|*v)&&!published.iter().any(|v|*v){continue;}
                if !windows_can_reconcile_foreground(){continue;}
                if !RAW_MOUSE_ACTIVE.load(Ordering::Acquire) {
                for (i,(vk,name)) in [(VK_LBUTTON,"left"),(VK_RBUTTON,"right"),(VK_MBUTTON,"middle")].iter().enumerate() {
                    if mouse_down[i] && unsafe { GetAsyncKeyState(*vk as i32) as u16 & 0x8000 == 0 } {
                        mouse_down[i] = false;
                        emit(InputEvent::MouseUp { button: name.to_string() });
                    }
                }
                }
                if !RAW_KEYBOARD_ACTIVE.load(Ordering::Acquire) {
                for vk in 1..published.len() {
                    if !dedup.logical_pressed[vk] && !published[vk] { continue; }
                    let os_vk = if vk == 0x10D { 0x0D } else if vk < 256 { vk as i32 } else { continue; };
                    if unsafe { GetAsyncKeyState(os_vk) as u16 & 0x8000 == 0 } {
                        dedup.logical_pressed[vk] = false;
                        if is_alt_vk(vk as u32) { ALT_HELD.store(false,Ordering::Relaxed); }
                        let was_public = published[vk];
                        published[vk] = false;
                        if was_public && !private && !PASSWORD_PRIVACY_ACTIVE.load(Ordering::SeqCst) {
                            emit(InputEvent::KeyUp { vk: vk as u32, scan: 0 });
                        }
                    }
                }
                }
            }
            #[cfg(not(windows))]
            let _ = &mut last_reconcile;
        }
    });

    #[cfg(windows)]
    std::thread::spawn(win_worker::supervise);

    #[cfg(target_os = "macos")]
    std::thread::spawn(|| {
        macos_hook::run_macos_hook_loop();
    });
    #[cfg(target_os="linux")]
    std::thread::spawn(linux_hook::run_linux_hook_loop);
}

#[cfg(windows)]
fn windows_can_reconcile_foreground()->bool{
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetForegroundWindow,GetWindowThreadProcessId};
    use windows_sys::Win32::System::Threading::{OpenProcess,PROCESS_QUERY_LIMITED_INFORMATION};
    unsafe{
        let fg=GetForegroundWindow();if fg.is_null(){return false;}
        let mut pid=0;GetWindowThreadProcessId(fg,&mut pid);
        let proc=OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION,0,pid);
        if proc.is_null(){return false;}
        let elevated=crate::win_process_elevation(proc);CloseHandle(proc);
        elevated==Some(false)||(elevated==Some(true)&&crate::win_is_elevated())
    }
}

#[cfg(windows)]
fn normalize_screen_point(x: i32, y: i32) -> (f64, f64) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetSystemMetrics, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN,
        SM_YVIRTUALSCREEN,
    };
    unsafe {
        let vx = GetSystemMetrics(SM_XVIRTUALSCREEN) as f64;
        let vy = GetSystemMetrics(SM_YVIRTUALSCREEN) as f64;
        let vw = GetSystemMetrics(SM_CXVIRTUALSCREEN).max(1) as f64;
        let vh = GetSystemMetrics(SM_CYVIRTUALSCREEN).max(1) as f64;
        let nx = ((x as f64 - vx) / vw).clamp(0.0, 1.0);
        let ny = ((y as f64 - vy) / vh).clamp(0.0, 1.0);
        (nx, ny)
    }
}

#[cfg(target_os = "macos")]
fn normalize_screen_point(x: i32, y: i32) -> (f64, f64) {
    let (w, h) = macos_hook::main_display_size();
    let nx = (x as f64 / w.max(1.0)).clamp(0.0, 1.0);
    let ny = (y as f64 / h.max(1.0)).clamp(0.0, 1.0);
    (nx, ny)
}

#[cfg(target_os="linux")]
fn normalize_screen_point(x:i32,y:i32)->(f64,f64){
    let (w,h)=linux_hook::primary_screen_size();
    ((x as f64/w.max(1) as f64).clamp(0.,1.),(y as f64/h.max(1) as f64).clamp(0.,1.))
}
#[cfg(all(not(windows), not(target_os = "macos"),not(target_os="linux")))]
fn normalize_screen_point(_x: i32, _y: i32) -> (f64, f64) {
    (0.5, 0.5)
}

#[cfg(windows)]
unsafe extern "system" fn keyboard_hook_proc(code: i32, wparam: usize, lparam: isize) -> isize {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, KBDLLHOOKSTRUCT, WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN, WM_SYSKEYUP,
    };

    if code >= 0 && !capture_paused() && (!RAW_KEYBOARD_ACTIVE.load(Ordering::Acquire)||win_worker::is_child()) {
        let kb = &*(lparam as *const KBDLLHOOKSTRUCT);
        // 不以合成鍵或低完整性注入事件作為備援來源。
        if kb.flags&0x10!=0{return CallNextHookEx(std::ptr::null_mut(),code,wparam,lparam);}
        let msg = wparam as u32;
        // 區分數字鍵盤 Enter（具有 LLKHF_EXTENDED=0x01 的 VK_RETURN）與主鍵盤 Enter，供 108 鍵配置使用
        let mapped_vk = if kb.vkCode == 0x0d && (kb.flags & 0x01) != 0 {
            0x10d
        } else {
            kb.vkCode
        };
        if let Some(tx) = HOOK_TX.get() {
            match msg {
                WM_KEYDOWN | WM_SYSKEYDOWN => {
                    send_key_event(tx, RawHookMsg::KeyDown {
                        vk: mapped_vk,
                        scan: kb.scanCode,
                        source: KeySource::Primary,
                    });
                }
                WM_KEYUP | WM_SYSKEYUP => {
                    send_key_event(tx, RawHookMsg::KeyUp {
                        vk: mapped_vk,
                        scan: kb.scanCode,
                        source: KeySource::Primary,
                    });
                }
                _ => {}
            }
        }
    }
    CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam)
}

#[cfg(windows)]
unsafe extern "system" fn mouse_hook_proc(code: i32, wparam: usize, lparam: isize) -> isize {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, MSLLHOOKSTRUCT, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MBUTTONDOWN,
        WM_MBUTTONUP, WM_MOUSEMOVE, WM_MOUSEWHEEL, WM_RBUTTONDOWN, WM_RBUTTONUP,
    };

    if code >= 0 && !capture_paused() && !RAW_MOUSE_ACTIVE.load(Ordering::Acquire) {
        let ms = &*(lparam as *const MSLLHOOKSTRUCT);
        let msg = wparam as u32;
        if let Some(tx) = HOOK_TX.get() {
            match msg {
                WM_MOUSEMOVE => {
                    win_worker::queue(tx,RawHookMsg::MouseMove {
                        x: ms.pt.x,
                        y: ms.pt.y,
                    });
                }
                WM_LBUTTONDOWN => {
                    win_worker::queue(tx,RawHookMsg::MouseDown("left"));
                }
                WM_LBUTTONUP => {
                    win_worker::queue(tx,RawHookMsg::MouseUp("left"));
                }
                WM_RBUTTONDOWN => {
                    win_worker::queue(tx,RawHookMsg::MouseDown("right"));
                }
                WM_RBUTTONUP => {
                    win_worker::queue(tx,RawHookMsg::MouseUp("right"));
                }
                WM_MBUTTONDOWN => {
                    win_worker::queue(tx,RawHookMsg::MouseDown("middle"));
                }
                WM_MBUTTONUP => {
                    win_worker::queue(tx,RawHookMsg::MouseUp("middle"));
                }
                WM_MOUSEWHEEL => {
                    let delta = ((ms.mouseData >> 16) & 0xffff) as i16;
                    win_worker::queue(tx,RawHookMsg::MouseWheel(delta));
                }
                _ => {}
            }
        }
    }
    CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam)
}

// Raw Input 的 VKey 為實體按鍵代碼；延伸旗標保留左右修飾鍵及數字 Enter。
// 不呼叫 ToUnicode、不讀取焦點文字、不修改作業系統的鍵鼠輸入。
#[cfg(windows)]
fn raw_keyboard_vk(vk:u16,scan:u16,flags:u16)->Option<u32>{
    if vk==0 || vk==0xff || scan==0xff { return None; }
    let extended=flags & 2 != 0;
    Some(match vk {
        0x10 => if scan==0x36 {0xa1} else {0xa0},
        0x11 => if extended {0xa3} else {0xa2},
        0x12 => if extended {0xa5} else {0xa4},
        0x0d if extended => 0x10d,
        _ => vk as u32,
    })
}

#[cfg(windows)]
fn raw_registration(hwnd:windows_sys::Win32::Foundation::HWND,usage:u16,enabled:bool)->bool{
    use windows_sys::Win32::UI::Input::{
        RegisterRawInputDevices,RAWINPUTDEVICE,RIDEV_INPUTSINK,RIDEV_DEVNOTIFY,RIDEV_REMOVE,
    };
    if enabled && hwnd.is_null() {return false;}
    let device=RAWINPUTDEVICE{
        usUsagePage:1,usUsage:usage,
        dwFlags:if enabled {RIDEV_INPUTSINK|RIDEV_DEVNOTIFY} else {RIDEV_REMOVE},
        hwndTarget:if enabled {hwnd} else {std::ptr::null_mut()},
    };
    unsafe {RegisterRawInputDevices(&device,1,std::mem::size_of::<RAWINPUTDEVICE>() as u32)!=0}
}

#[cfg(windows)]
fn registered_raw_target(hwnd:windows_sys::Win32::Foundation::HWND,usage:u16)->bool{
    use windows_sys::Win32::UI::Input::{GetRegisteredRawInputDevices,RAWINPUTDEVICE,RIDEV_INPUTSINK};
    if hwnd.is_null(){return false;}
    unsafe{
        let cb=std::mem::size_of::<RAWINPUTDEVICE>() as u32;
        let mut count=0;
        let first=GetRegisteredRawInputDevices(std::ptr::null_mut(),&mut count,cb);
        if first==u32::MAX||count==0||count>128{return false;}
        let mut list=vec![std::mem::zeroed::<RAWINPUTDEVICE>();count as usize];
        let n=GetRegisteredRawInputDevices(list.as_mut_ptr(),&mut count,cb);
        n!=u32::MAX&&list.iter().take(n as usize).any(|d|
            d.usUsagePage==1&&d.usUsage==usage&&d.hwndTarget==hwnd&&d.dwFlags&RIDEV_INPUTSINK!=0)
    }
}

#[cfg(windows)]
fn raw_window()->windows_sys::Win32::Foundation::HWND{
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{CreateWindowExW,RegisterClassW,WNDCLASSW,DestroyWindow,SetLayeredWindowAttributes,ShowWindow,WS_POPUP,WS_EX_TOOLWINDOW,WS_EX_NOACTIVATE,WS_EX_TRANSPARENT,WS_EX_LAYERED,LWA_ALPHA,SW_SHOWNOACTIVATE};
    let class:Vec<u16>="TapPetRawInputReceiver".encode_utf16().chain(Some(0)).collect();
    unsafe{
        let hmod=GetModuleHandleW(std::ptr::null());
        let mut wc:WNDCLASSW=std::mem::zeroed();
        wc.lpfnWndProc=Some(raw_input_window_proc);
        wc.hInstance=hmod;
        wc.lpszClassName=class.as_ptr();
        let _=RegisterClassW(&wc); // 類別可重用；CreateWindowExW 會驗證其有效性。
        // 參考 Catta v1.1 的獨立頂層 Raw Input 接收視窗。
        // 1px 全透明、非置頂、非搶焦、不占工作列；不再使用 HWND_MESSAGE，
        // 避免輸入接收器與遊戲 / WebView 的可視視窗生命週期混淆。
        let hwnd=CreateWindowExW(WS_EX_TOOLWINDOW|WS_EX_NOACTIVATE|WS_EX_TRANSPARENT|WS_EX_LAYERED,
            class.as_ptr(),class.as_ptr(),WS_POPUP,0,0,1,1,
            std::ptr::null_mut(),std::ptr::null_mut(),hmod,std::ptr::null());
        if hwnd.is_null(){return hwnd;}
        if SetLayeredWindowAttributes(hwnd,0,0,LWA_ALPHA)==0{DestroyWindow(hwnd);return std::ptr::null_mut();}
        ShowWindow(hwnd,SW_SHOWNOACTIVATE);hwnd
    }
}

// Windows Raw Input 的同一虛擬鍵可能由兩個實體鍵盤同時按住。
// 邏輯鍵只在第一個裝置按下、最後一個裝置放開時轉換。
#[cfg(any(windows,test))]
struct RawKeyOwners{keys:std::collections::HashSet<(usize,u32)>,counts:[usize;512]}
#[cfg(any(windows,test))]
impl RawKeyOwners{
    fn new()->Self{Self{keys:std::collections::HashSet::new(),counts:[0;512]}}
    fn reset(&mut self){self.keys.clear();self.counts.fill(0);}
    fn accept(&mut self,device:usize,vk:u32,up:bool)->bool{
        let idx=vk as usize;if idx>=512{return true;}
        if up{if !self.keys.remove(&(device,vk)){return false;}self.counts[idx]=self.counts[idx].saturating_sub(1);return self.counts[idx]==0;}
        if !self.keys.insert((device,vk)){return self.counts[idx]==1;}
        self.counts[idx]+=1;self.counts[idx]==1
    }
}
#[cfg(windows)]
thread_local!{
    static RAW_KEY_OWNERS:std::cell::RefCell<(u64,RawKeyOwners)>=std::cell::RefCell::new((0,RawKeyOwners::new()));
    // 遊戲鎖定游標時，只計算供桌寵動畫使用的虛擬位置；不移動真實游標。
    static RAW_CURSOR: std::cell::Cell<Option<(i32,i32,i32,i32)>>=const{std::cell::Cell::new(None)};
    static RAW_MOUSE_EMIT: std::cell::Cell<Option<Instant>>=const{std::cell::Cell::new(None)};
    // 8000 Hz 滑鼠的位移先在接收執行緒累加，避免每個封包都呼叫 GetCursorPos。
    static RAW_MOUSE_PENDING: std::cell::Cell<Option<(i32,i32,bool)>>=const{std::cell::Cell::new(None)};
    static RAW_MOUSE_TIMER: std::cell::Cell<bool>=const{std::cell::Cell::new(false)};
}

#[cfg(windows)]
const RAW_MOUSE_FLUSH_TIMER:usize=0x4b43;

#[cfg(windows)]
fn reset_raw_mouse(hwnd:windows_sys::Win32::Foundation::HWND){
    RAW_KEY_OWNERS.with(|s|{let mut s=s.borrow_mut();s.0=RAW_KEY_EPOCH.load(Ordering::Acquire);s.1.reset();});
    RAW_CURSOR.with(|p|p.set(None));
    RAW_MOUSE_PENDING.with(|p|p.set(None));
    RAW_MOUSE_EMIT.with(|p|p.set(None));
    if RAW_MOUSE_TIMER.with(|p|p.replace(false)){
        unsafe{windows_sys::Win32::UI::WindowsAndMessaging::KillTimer(hwnd,RAW_MOUSE_FLUSH_TIMER);}
    }
}

#[cfg(windows)]
fn raw_mouse_motion(hwnd:windows_sys::Win32::Foundation::HWND,dx:i32,dy:i32,relative:bool,tx:&mpsc::Sender<RawHookMsg>){
    if dx==0&&dy==0{return;}
    RAW_MOUSE_PENDING.with(|p|{
        let (x,y,rel)=p.get().unwrap_or((0,0,true));
        p.set(Some((x.saturating_add(dx),y.saturating_add(dy),rel&&relative)));
    });
    let now=Instant::now();
    let due=RAW_MOUSE_EMIT.with(|p|p.get().map_or(true,|last|now.duration_since(last)>=Duration::from_millis(8)));
    if due{flush_raw_mouse(hwnd,tx);return;}
    // 最後一筆移動也必須送達，不能只在下一個硬體封包到來時補送。
    if !RAW_MOUSE_TIMER.with(|p|p.get()){
        let timer=unsafe{windows_sys::Win32::UI::WindowsAndMessaging::SetTimer(hwnd,RAW_MOUSE_FLUSH_TIMER,8,None)};
        if timer!=0{RAW_MOUSE_TIMER.with(|p|p.set(true));}
        else{flush_raw_mouse(hwnd,tx);}
    }
}

#[cfg(windows)]
fn flush_raw_mouse(hwnd:windows_sys::Win32::Foundation::HWND,tx:&mpsc::Sender<RawHookMsg>){
    use windows_sys::Win32::Foundation::POINT;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetCursorPos,GetSystemMetrics,KillTimer,SM_XVIRTUALSCREEN,SM_YVIRTUALSCREEN,SM_CXVIRTUALSCREEN,SM_CYVIRTUALSCREEN,
    };
    if RAW_MOUSE_TIMER.with(|p|p.replace(false)){unsafe{KillTimer(hwnd,RAW_MOUSE_FLUSH_TIMER);}}
    let Some((dx,dy,relative))=RAW_MOUSE_PENDING.with(|p|p.take())else{return;};
    if capture_paused()||!RAW_MOUSE_ACTIVE.load(Ordering::Acquire){return;}
    unsafe{
        let mut point:POINT=std::mem::zeroed();
        if GetCursorPos(&mut point)==0{return;}
        let (x,y,changed)=RAW_CURSOR.with(|slot|{
            let (mut x,mut y)=(point.x,point.y);
            if relative{
                if let Some((last_x,last_y,vx,vy))=slot.get(){
                    if last_x==point.x&&last_y==point.y{
                        let left=GetSystemMetrics(SM_XVIRTUALSCREEN);
                        let top=GetSystemMetrics(SM_YVIRTUALSCREEN);
                        let right=left.saturating_add(GetSystemMetrics(SM_CXVIRTUALSCREEN).max(1)-1);
                        let bottom=top.saturating_add(GetSystemMetrics(SM_CYVIRTUALSCREEN).max(1)-1);
                        x=vx.saturating_add(dx).clamp(left,right);
                        y=vy.saturating_add(dy).clamp(top,bottom);
                    }
                }
            }
            let changed=slot.get().map_or(true,|(_,_,vx,vy)|vx!=x||vy!=y);
            slot.set(Some((point.x,point.y,x,y)));(x,y,changed)
        });
        RAW_MOUSE_EMIT.with(|p|p.set(Some(Instant::now())));
        if changed{win_worker::queue(tx,RawHookMsg::MouseMove{x,y});}
    }
}

#[cfg(windows)]
unsafe extern "system" fn raw_input_window_proc(
    hwnd:windows_sys::Win32::Foundation::HWND,msg:u32,wparam:usize,lparam:isize
)->isize{
    use windows_sys::Win32::UI::Input::{
        GetRawInputData,RAWINPUT,RAWINPUTHEADER,RAWKEYBOARD,RAWMOUSE,RID_INPUT,RIM_TYPEKEYBOARD,RIM_TYPEMOUSE,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{DefWindowProcW,WM_INPUT,WM_INPUT_DEVICE_CHANGE,WM_TIMER};
    // WTS 事件即使手動暫停也要處理；系統鎖與使用者暫停各自保留。
    if msg==0x02B1{
        let locked=match wparam{2|4|6|7=>Some(true),1|3|5|8=>Some(false),_=>None};
        if let Some(locked)=locked{set_system_locked(locked);if win_worker::is_child(){if let Some(tx)=HOOK_TX.get(){win_worker::queue(tx,RawHookMsg::WorkerLock(locked));}}}
        reset_raw_mouse(hwnd);
        return DefWindowProcW(hwnd,msg,wparam,lparam);
    }
    if !capture_paused(){
        if let Some(tx)=HOOK_TX.get(){
            if msg==WM_TIMER&&wparam==RAW_MOUSE_FLUSH_TIMER {
                flush_raw_mouse(hwnd,tx);
            }else if msg==WM_INPUT_DEVICE_CHANGE {
                reset_raw_mouse(hwnd);
                win_worker::queue(tx,RawHookMsg::ResetDevices);
            }else if msg==WM_INPUT{
                // 只註冊鍵盤及滑鼠，固定且對齊的堆疊緩衝區，不保存 HID 封包。
                let mut input:RAWINPUT=std::mem::zeroed();
                let header=std::mem::size_of::<RAWINPUTHEADER>() as u32;
                let mut size=std::mem::size_of::<RAWINPUT>() as u32;
                let bytes=GetRawInputData(lparam as _,RID_INPUT,(&mut input as *mut RAWINPUT).cast(),&mut size,header);
                if bytes!=u32::MAX && bytes>=header && bytes<=std::mem::size_of::<RAWINPUT>() as u32{
                    if input.header.dwType==RIM_TYPEKEYBOARD && RAW_KEYBOARD_ACTIVE.load(Ordering::Acquire)
                        && bytes>=header+std::mem::size_of::<RAWKEYBOARD>() as u32{
                        let key=input.data.keyboard;
                        if let Some(vk)=raw_keyboard_vk(key.VKey,key.MakeCode,key.Flags){
                            let up=key.Flags&1!=0;
                            let event=if up{
                                RawHookMsg::KeyUp{vk,scan:key.MakeCode as u32,source:KeySource::Hid}
                            }else{
                                RawHookMsg::KeyDown{vk,scan:key.MakeCode as u32,source:KeySource::Hid}
                            };
                            // 防窺期間不保留裝置按鍵狀態，只讓原有匿名活動訊號通過。
                            let epoch=RAW_KEY_EPOCH.load(Ordering::Acquire);
                            let blocked=keyboard_publication_blocked();
                            let accept=RAW_KEY_OWNERS.with(|s|{
                                let mut s=s.borrow_mut();if s.0!=epoch||blocked{s.0=epoch;s.1.reset();}
                                blocked||s.1.accept(input.header.hDevice as usize,vk,up)
                            });
                            if accept{send_key_event(tx,event);}
                        }
                    }else if input.header.dwType==RIM_TYPEMOUSE && RAW_MOUSE_ACTIVE.load(Ordering::Acquire)
                        && bytes>=header+std::mem::size_of::<RAWMOUSE>() as u32{
                        let mouse=input.data.mouse;
                        let buttons=mouse.Anonymous.Anonymous;
                        let flags=buttons.usButtonFlags;
                        for (down,up,name) in [(1,2,"left"),(4,8,"right"),(16,32,"middle")]{
                            if flags&down!=0{win_worker::queue(tx,RawHookMsg::MouseDown(name));}
                            if flags&up!=0{win_worker::queue(tx,RawHookMsg::MouseUp(name));}
                        }
                        if flags&1024!=0{win_worker::queue(tx,RawHookMsg::MouseWheel(buttons.usButtonData as i16));}
                        raw_mouse_motion(hwnd,mouse.lLastX,mouse.lLastY,mouse.usFlags&1==0,tx);
                    }
                }
            }
        }
    }
    // 系統依 WM_INPUT 規範完成清理；不攔截、不重送至遊戲。
    DefWindowProcW(hwnd,msg,wparam,lparam)
}

#[cfg(windows)]
#[link(name="wtsapi32")]
extern "system"{
    fn WTSRegisterSessionNotification(hwnd:windows_sys::Win32::Foundation::HWND,flags:u32)->i32;
    fn WTSUnRegisterSessionNotification(hwnd:windows_sys::Win32::Foundation::HWND)->i32;
}

#[cfg(windows)]
fn run_windows_hook_loop() {
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::System::Threading::GetCurrentThreadId;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetMessageW,PeekMessageW,DispatchMessageW,DestroyWindow,SetWindowsHookExW,UnhookWindowsHookEx,
        HHOOK,MSG,PM_NOREMOVE,WH_KEYBOARD_LL,WH_MOUSE_LL,
    };
    unsafe{
        let mut init_msg:MSG=std::mem::zeroed();
        PeekMessageW(&mut init_msg,std::ptr::null_mut(),0,0,PM_NOREMOVE);
        let hwnd=raw_window();
        let session_registered=!hwnd.is_null()&&WTSRegisterSessionNotification(hwnd,0)!=0;
        WIN_HOOK_TID.store(GetCurrentThreadId(),Ordering::SeqCst);
        let hmod=GetModuleHandleW(std::ptr::null());
        let mut kb_hook:HHOOK=std::ptr::null_mut();
        let mut ms_hook:HHOOK=std::ptr::null_mut();
        // 獨立程序的鍵盤保留 Raw Input 與被動低階 Hook，透過 worker 的每次手勢仲裁只派送一次。
        // 滑鼠仍以 Raw Input 為主；使用者也可明確選擇低階 Hook 相容路徑。
        let mut configure=|paused:bool|{
            reset_raw_mouse(hwnd);
            if paused {
                if RAW_KEYBOARD_ACTIVE.swap(false,Ordering::AcqRel){let _=raw_registration(hwnd,6,false);}
                if RAW_MOUSE_ACTIVE.swap(false,Ordering::AcqRel){let _=raw_registration(hwnd,2,false);}
                if !kb_hook.is_null(){UnhookWindowsHookEx(kb_hook);kb_hook=std::ptr::null_mut();}
                if !ms_hook.is_null(){UnhookWindowsHookEx(ms_hook);ms_hook=std::ptr::null_mut();}
                WIN_KEY_HOOK_ACTIVE.store(false,Ordering::Release);WIN_MOUSE_HOOK_ACTIVE.store(false,Ordering::Release);
                reset_raw_mouse(hwnd);
            }else{
                let hook_only=win_worker::hook_only();
                let raw_keyboard=if hook_only{let _=raw_registration(hwnd,6,false);false}else{raw_registration(hwnd,6,true)&&registered_raw_target(hwnd,6)};
                let raw_mouse=if hook_only{let _=raw_registration(hwnd,2,false);false}else{raw_registration(hwnd,2,true)&&registered_raw_target(hwnd,2)};
                RAW_KEYBOARD_ACTIVE.store(raw_keyboard,Ordering::Release);
                RAW_MOUSE_ACTIVE.store(raw_mouse,Ordering::Release);
                if raw_keyboard&&!win_worker::is_child(){
                    if !kb_hook.is_null(){UnhookWindowsHookEx(kb_hook);kb_hook=std::ptr::null_mut();}
                }else if kb_hook.is_null(){
                    kb_hook=SetWindowsHookExW(WH_KEYBOARD_LL,Some(keyboard_hook_proc),hmod,0);
                }
                if raw_mouse{
                    if !ms_hook.is_null(){UnhookWindowsHookEx(ms_hook);ms_hook=std::ptr::null_mut();}
                }else if ms_hook.is_null(){
                    ms_hook=SetWindowsHookExW(WH_MOUSE_LL,Some(mouse_hook_proc),hmod,0);
                }
                WIN_KEY_HOOK_ACTIVE.store(!kb_hook.is_null(),Ordering::Release);WIN_MOUSE_HOOK_ACTIVE.store(!ms_hook.is_null(),Ordering::Release);
                // 只記錄註冊狀態，絕不記錄鍵碼、輸入文字或滑鼠軌跡。
                crate::startup_note(if raw_keyboard {"input-raw-keyboard-ready"} else if !kb_hook.is_null() {"input-keyboard-hook-fallback"} else {"input-keyboard-unavailable"});
                crate::startup_note(if raw_mouse {"input-raw-mouse-ready"} else if !ms_hook.is_null() {"input-mouse-hook-fallback"} else {"input-mouse-unavailable"});
                if raw_keyboard&&raw_mouse{crate::startup_note("input-raw-registration-verified");}
                if let Some(tx)=HOOK_TX.get(){win_worker::queue(tx,RawHookMsg::ResetDevices);}
            }
        };
        configure(capture_paused());
        // 只驗證 Windows 的接收目標註冊，不輪詢全鍵盤、不跨越安全桌面。
        let health_timer=if !hwnd.is_null(){windows_sys::Win32::UI::WindowsAndMessaging::SetTimer(hwnd,0x4b44,2000,None)}else{0};
        let mut msg:MSG=std::mem::zeroed();
        while GetMessageW(&mut msg,std::ptr::null_mut(),0,0)>0{
            if msg.message==WM_TAPPET_PAUSE_TOGGLE{
                configure(capture_paused());
            }else if health_timer!=0&&msg.hwnd==hwnd&&msg.message==windows_sys::Win32::UI::WindowsAndMessaging::WM_TIMER&&msg.wParam==health_timer{
                if !capture_paused()&&((RAW_KEYBOARD_ACTIVE.load(Ordering::Acquire)&&!registered_raw_target(hwnd,6))||(RAW_MOUSE_ACTIVE.load(Ordering::Acquire)&&!registered_raw_target(hwnd,2))){
                    configure(false);crate::startup_note("input-raw-registration-recovered");
                }
            }else{
                DispatchMessageW(&msg);
            }
        }
        if health_timer!=0{windows_sys::Win32::UI::WindowsAndMessaging::KillTimer(hwnd,health_timer);}
        configure(true);
        WIN_HOOK_TID.store(0,Ordering::SeqCst);
        if session_registered{WTSUnRegisterSessionNotification(hwnd);}
        if !hwnd.is_null(){DestroyWindow(hwnd);}
    }
}

#[cfg(windows)]
pub fn run_input_worker(parent:u32){win_worker::run_child(parent);}
#[cfg(windows)]
pub fn set_windows_input_mode(hook_only:bool){win_worker::set_hook_only(hook_only);}

#[cfg(target_os = "macos")]
pub mod macos_hook {
    use super::{hid_usage_to_vk, send_key_event, KeySource, RawHookMsg, HOOK_TX, KEY_EVENTS_RECEIVED};
    use std::ffi::c_void;
    use std::sync::atomic::{AtomicBool, AtomicPtr, AtomicU64, Ordering};
    use std::time::{Duration, SystemTime, UNIX_EPOCH};

    type CGEventTapProxy = *mut c_void;
    type CGEventRef = *mut c_void;
    type CFMachPortRef = *mut c_void;
    type CFRunLoopSourceRef = *mut c_void;
    type CFRunLoopTimerRef = *mut c_void;
    type CFRunLoopRef = *mut c_void;
    type CFStringRef = *const c_void;
    type CFDictionaryRef = *const c_void;
    type CFArrayRef = *const c_void;
    type CFAllocatorRef = *const c_void;
    type CFBooleanRef = *const c_void;
    type CGEventType = u32;
    type CGEventMask = u64;
    type CGDirectDisplayID = u32;

    type IOHIDManagerRef = *mut c_void;
    type IOHIDValueRef = *mut c_void;
    type IOHIDElementRef = *mut c_void;
    type IOReturn = i32;
    type IOOptionBits = u32;

    #[repr(C)]
    #[derive(Copy, Clone, Debug)]
    struct CGPoint {
        x: f64,
        y: f64,
    }

    #[repr(C)]
    #[derive(Copy, Clone, Debug)]
    struct CGSize {
        width: f64,
        height: f64,
    }

    #[repr(C)]
    #[derive(Copy, Clone, Debug)]
    struct CGRect {
        origin: CGPoint,
        size: CGSize,
    }

    const K_CG_EVENT_LEFT_MOUSE_DOWN: u32 = 1;
    const K_CG_EVENT_LEFT_MOUSE_UP: u32 = 2;
    const K_CG_EVENT_RIGHT_MOUSE_DOWN: u32 = 3;
    const K_CG_EVENT_RIGHT_MOUSE_UP: u32 = 4;
    const K_CG_EVENT_MOUSE_MOVED: u32 = 5;
    const K_CG_EVENT_LEFT_MOUSE_DRAGGED: u32 = 6;
    const K_CG_EVENT_RIGHT_MOUSE_DRAGGED: u32 = 7;
    const K_CG_EVENT_KEY_DOWN: u32 = 10;
    const K_CG_EVENT_KEY_UP: u32 = 11;
    const K_CG_EVENT_FLAGS_CHANGED: u32 = 12;
    const K_CG_EVENT_SCROLL_WHEEL: u32 = 22;
    const K_CG_EVENT_OTHER_MOUSE_DOWN: u32 = 25;
    const K_CG_EVENT_OTHER_MOUSE_UP: u32 = 26;
    const K_CG_EVENT_TAP_DISABLED_BY_TIMEOUT: u32 = 0xFFFFFFFE;
    const K_CG_EVENT_TAP_DISABLED_BY_USER_INPUT: u32 = 0xFFFFFFFF;

    const K_CG_KEYBOARD_EVENT_KEYCODE: u32 = 9;
    const K_CG_SCROLL_WHEEL_EVENT_DELTA_AXIS_1: u32 = 11;

    const K_CG_SESSION_EVENT_TAP: u32 = 1;
    const K_CG_HEAD_INSERT_EVENT_TAP: u32 = 0;
    const K_CG_EVENT_TAP_OPTION_DEFAULT: u32 = 0;
    const K_CG_EVENT_TAP_OPTION_LISTEN_ONLY: u32 = 1;

    const K_CF_STRING_ENCODING_UTF8: u32 = 0x08000100;
    const K_CF_NUMBER_SINT32_TYPE: isize = 3;

    const K_IO_HID_OPTIONS_TYPE_NONE: IOOptionBits = 0;
    const K_IO_RETURN_SUCCESS: IOReturn = 0;
    const K_HID_PAGE_GENERIC_DESKTOP: i32 = 0x01;
    const K_HID_USAGE_GD_KEYBOARD: i32 = 0x06;
    const K_HID_USAGE_GD_KEYPAD: i32 = 0x07;
    const K_HID_PAGE_KEYBOARD_OR_KEYPAD: u32 = 0x07;

    // CGEventFlags 的修飾鍵遮罩
    const FLAG_CAPS_LOCK: u64 = 0x00010000;
    const FLAG_SHIFT: u64 = 0x00020000;
    const FLAG_CONTROL: u64 = 0x00040000;
    const FLAG_OPTION: u64 = 0x00080000;
    const FLAG_COMMAND: u64 = 0x00100000;

    type CGEventTapCallBack = extern "C" fn(
        proxy: CGEventTapProxy,
        event_type: CGEventType,
        event: CGEventRef,
        user_info: *mut c_void,
    ) -> CGEventRef;

    type CFRunLoopTimerCallBack = extern "C" fn(timer: CFRunLoopTimerRef, info: *mut c_void);

    type IOHIDValueCallback = extern "C" fn(
        context: *mut c_void,
        result: IOReturn,
        sender: *mut c_void,
        value: IOHIDValueRef,
    );

    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGPreflightListenEventAccess() -> bool;
        fn CGRequestListenEventAccess() -> bool;
        fn CGEventTapCreate(
            tap: u32,
            place: u32,
            options: u32,
            events_of_interest: CGEventMask,
            callback: CGEventTapCallBack,
            user_info: *mut c_void,
        ) -> CFMachPortRef;
        fn CGEventTapEnable(tap: CFMachPortRef, enable: bool);
        fn CGEventTapIsEnabled(tap: CFMachPortRef) -> bool;
        fn CGEventGetLocation(event: CGEventRef) -> CGPoint;
        fn CGEventGetIntegerValueField(event: CGEventRef, field: u32) -> i64;
        fn CGEventGetFlags(event: CGEventRef) -> u64;
        fn CGMainDisplayID() -> CGDirectDisplayID;
        fn CGDisplayBounds(display: CGDirectDisplayID) -> CGRect;
        fn CGEventCreate(source: *const c_void) -> CGEventRef;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        static kCFRunLoopCommonModes: CFStringRef;
        static kCFBooleanTrue: CFBooleanRef;
        static kCFTypeDictionaryKeyCallBacks: u8;
        static kCFTypeDictionaryValueCallBacks: u8;
        static kCFTypeArrayCallBacks: u8;

        fn CFStringCreateWithBytes(
            alloc: CFAllocatorRef,
            bytes: *const u8,
            num_bytes: isize,
            encoding: u32,
            is_external_representation: u8,
        ) -> CFStringRef;
        fn CFNumberCreate(
            allocator: CFAllocatorRef,
            the_type: isize,
            value_ptr: *const c_void,
        ) -> *const c_void;
        fn CFArrayCreate(
            allocator: CFAllocatorRef,
            values: *const *const c_void,
            num_values: isize,
            call_backs: *const c_void,
        ) -> CFArrayRef;
        fn CFDictionaryCreate(
            allocator: CFAllocatorRef,
            keys: *const *const c_void,
            values: *const *const c_void,
            num_values: isize,
            key_callbacks: *const c_void,
            value_callbacks: *const c_void,
        ) -> CFDictionaryRef;
        fn CFMachPortCreateRunLoopSource(
            allocator: CFAllocatorRef,
            port: CFMachPortRef,
            order: isize,
        ) -> CFRunLoopSourceRef;
        fn CFMachPortInvalidate(port: CFMachPortRef);
        fn CFRunLoopGetCurrent() -> CFRunLoopRef;
        fn CFRunLoopAddSource(rl: CFRunLoopRef, source: CFRunLoopSourceRef, mode: CFStringRef);
        fn CFRunLoopRemoveSource(rl: CFRunLoopRef, source: CFRunLoopSourceRef, mode: CFStringRef);
        fn CFRunLoopRun();
        fn CFRunLoopStop(rl: CFRunLoopRef);
        fn CFAbsoluteTimeGetCurrent() -> f64;
        fn CFRunLoopTimerCreate(
            allocator: CFAllocatorRef,
            fire_date: f64,
            interval: f64,
            flags: usize,
            order: isize,
            callout: CFRunLoopTimerCallBack,
            context: *mut c_void,
        ) -> CFRunLoopTimerRef;
        fn CFRunLoopAddTimer(rl: CFRunLoopRef, timer: CFRunLoopTimerRef, mode: CFStringRef);
        fn CFRunLoopTimerInvalidate(timer: CFRunLoopTimerRef);
        fn CFRelease(cf: *const c_void);
    }

    #[link(name = "IOKit", kind = "framework")]
    extern "C" {
        fn IOHIDManagerCreate(allocator: CFAllocatorRef, options: IOOptionBits) -> IOHIDManagerRef;
        fn IOHIDManagerSetDeviceMatchingMultiple(manager: IOHIDManagerRef, multiple: CFArrayRef);
        fn IOHIDManagerRegisterInputValueCallback(
            manager: IOHIDManagerRef,
            callback: Option<IOHIDValueCallback>,
            context: *mut c_void,
        );
        fn IOHIDManagerScheduleWithRunLoop(
            manager: IOHIDManagerRef,
            run_loop: CFRunLoopRef,
            run_loop_mode: CFStringRef,
        );
        fn IOHIDManagerUnscheduleFromRunLoop(
            manager: IOHIDManagerRef,
            run_loop: CFRunLoopRef,
            run_loop_mode: CFStringRef,
        );
        fn IOHIDManagerOpen(manager: IOHIDManagerRef, options: IOOptionBits) -> IOReturn;
        fn IOHIDManagerClose(manager: IOHIDManagerRef, options: IOOptionBits) -> IOReturn;
        fn IOHIDValueGetElement(value: IOHIDValueRef) -> IOHIDElementRef;
        fn IOHIDValueGetIntegerValue(value: IOHIDValueRef) -> isize;
        fn IOHIDElementGetUsagePage(element: IOHIDElementRef) -> u32;
        fn IOHIDElementGetUsage(element: IOHIDElementRef) -> u32;
    }

    #[link(name = "ApplicationServices", kind = "framework")]
    extern "C" {
        static kAXTrustedCheckOptionPrompt: CFStringRef;
        fn AXIsProcessTrusted() -> bool;
        fn AXIsProcessTrustedWithOptions(options: CFDictionaryRef) -> bool;
    }

    static TAP_PORT: AtomicPtr<c_void> = AtomicPtr::new(std::ptr::null_mut());
    static TAP_HAS_KEYBOARD: AtomicBool = AtomicBool::new(false);
    static HID_ACTIVE: AtomicBool = AtomicBool::new(false);
    static TAP_ACTIVE:AtomicBool=AtomicBool::new(false);
    static APPKIT_ACTIVE:AtomicBool=AtomicBool::new(false);
    static APPKIT_PENDING:AtomicBool=AtomicBool::new(false);
    static MAC_APP:std::sync::OnceLock<tauri::AppHandle>=std::sync::OnceLock::new();
    #[link(name="Carbon",kind="framework")]
    extern "C" { fn IsSecureEventInputEnabled()->u8; }
    pub(super) fn secure_input_enabled()->bool{unsafe{IsSecureEventInputEnabled()!=0}}

    // 參考 qianyiai/kurocat v5.1.3 (#63) 的被動 AppKit 鍵盤備援；
    // 所有來源使用 TW 同一隱私閘門與去重器，從不抑制系統事件。
    pub(super) fn start_appkit_fallback(app:tauri::AppHandle){
        let _=MAC_APP.set(app);ensure_appkit_monitor();
    }
    fn ensure_appkit_monitor(){
        use block2::RcBlock;
        use objc2_app_kit::{NSEvent,NSEventMask,NSEventType};
        use std::ptr::NonNull;
        if !unsafe{AXIsProcessTrusted()}||APPKIT_ACTIVE.load(Ordering::Acquire){return;}
        let Some(app)=MAC_APP.get()else{return;};
        if APPKIT_PENDING.swap(true,Ordering::AcqRel){return;}
        if app.run_on_main_thread(||{
            let mask=NSEventMask::KeyDown|NSEventMask::KeyUp|NSEventMask::FlagsChanged;
            let handler=RcBlock::new(|event:NonNull<NSEvent>|{
                if secure_input_enabled(){return;}
                let ev=unsafe{event.as_ref()};let kc=ev.keyCode();
                let Some(vk)=macos_keycode_to_vk(kc)else{return;};
                let Some(tx)=HOOK_TX.get()else{return;};
                let down=match ev.r#type(){
                    NSEventType::KeyDown=>true,
                    NSEventType::KeyUp=>false,
                    NSEventType::FlagsChanged=>{
                        let flags=ev.modifierFlags().0 as u64;
                        match kc{
                            0x38|0x3C=>flags&FLAG_SHIFT!=0,
                            0x3B|0x3E=>flags&FLAG_CONTROL!=0,
                            0x3A|0x3D=>flags&FLAG_OPTION!=0,
                            0x37|0x36=>flags&FLAG_COMMAND!=0,
                            0x39=>flags&FLAG_CAPS_LOCK!=0,
                            _=>return,
                        }
                    },
                    _=>return,
                };
                let msg=if down{RawHookMsg::KeyDown{vk,scan:kc as u32,source:KeySource::AppKit}}
                    else{RawHookMsg::KeyUp{vk,scan:kc as u32,source:KeySource::AppKit}};
                send_key_event(tx,msg);
            });
            if let Some(monitor)=NSEvent::addGlobalMonitorForEventsMatchingMask_handler(mask,&handler){
                // 單一監聽器與程序同壽命，重連不重複註冊。
                std::mem::forget(monitor);APPKIT_ACTIVE.store(true,Ordering::Release);
                crate::startup_note("input-appkit-ready");
            }
            APPKIT_PENDING.store(false,Ordering::Release);
        }).is_err(){APPKIT_PENDING.store(false,Ordering::Release);}
    }
    static SNAPSHOT_AX: AtomicBool = AtomicBool::new(false);
    static SNAPSHOT_LISTEN: AtomicBool = AtomicBool::new(false);
    static RECONNECT_REQUESTED: AtomicBool = AtomicBool::new(false);
    static LAST_TICK_WALL_MS: AtomicU64 = AtomicU64::new(0);
    static LAST_HID_RETRY_WALL_MS: AtomicU64 = AtomicU64::new(0);

    #[derive(Debug, Clone)]
    pub struct MacInputStatus {
        pub accessibility: bool,
        pub input_monitoring: bool,
        pub tap_active: bool,
        pub tap_has_keyboard: bool,
        pub hid_active: bool,
        pub appkit_active:bool,
        pub secure_input:bool,
        pub key_events_received: u64,
    }

    fn wall_clock_ms() -> u64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0)
    }

    pub fn get_macos_input_status() -> MacInputStatus {
        // Do not dereference a CF pointer from another thread while its worker may release it.
        let tap_active=TAP_ACTIVE.load(Ordering::Acquire);
        MacInputStatus {
            accessibility: unsafe { AXIsProcessTrusted() },
            input_monitoring: unsafe { CGPreflightListenEventAccess() },
            tap_active,
            tap_has_keyboard: TAP_HAS_KEYBOARD.load(Ordering::Acquire),
            hid_active: HID_ACTIVE.load(Ordering::Acquire),
            appkit_active:APPKIT_ACTIVE.load(Ordering::Acquire)&&unsafe{AXIsProcessTrusted()},
            secure_input:secure_input_enabled(),
            key_events_received: KEY_EVENTS_RECEIVED.load(Ordering::Relaxed),
        }
    }

    pub fn request_reconnect_without_prompt(){RECONNECT_REQUESTED.store(true,Ordering::Release);}

    pub fn trigger_macos_reconnect() {
        unsafe {
            if !CGPreflightListenEventAccess() {
                let _ = CGRequestListenEventAccess();
            }
        }
        RECONNECT_REQUESTED.store(true, Ordering::Release);
    }

    pub fn open_macos_privacy_pane(pane: &str) {
        let url = match pane {
            "input_monitoring" => {
                "x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent"
            }
            _ => "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility",
        };
        let _ = std::process::Command::new("open").arg(url).spawn();
    }

    pub fn show_macos_diagnostics_dialog() {
        let st = get_macos_input_status();
        let ax_txt = if st.accessibility {
            "已授權"
        } else {
            "未生效"
        };
        let listen_txt = if st.input_monitoring {
            "已授權"
        } else {
            "未生效"
        };
        let tap_txt = if st.tap_active && st.tap_has_keyboard {
            "執行中（鍵鼠）"
        } else if st.tap_active {
            "僅滑鼠（缺少鍵盤權限）"
        } else {
            "未執行"
        };
        let hid_txt = if st.hid_active {
            "執行中（相容 Karabiner）"
        } else {
            "未執行（需輸入監控權限）"
        };
        let tip = if !st.accessibility || !st.input_monitoring {
            "若系統設定裡開關亮著但這裡顯示「未生效」，說明更新版本後系統快取過期：請在「輔助功能」和「輸入監控」中選中 TapPet 點左下角「-」號刪除，再點「+」號重新新增並重啟。"
        } else if st.key_events_received == 0 {
            "權限均已生效！請先隨便敲幾下鍵盤測試；若使用 Karabiner-Elements 仍無響應，可點選系統匣「重新連線鍵盤監聽」。"
        } else {
            "鍵盤監聽工作正常！"
        };

        let msg = format!(
            "輔助功能權限：{}\n輸入監控權限：{}\nCGEventTap 通道：{}\nIOHIDManager 通道：{}\nAppKit 備援：{}\n安全鍵盤輸入：{}\n已收到全域按鍵：{} 次\n\n{}",
            ax_txt, listen_txt, tap_txt, hid_txt, if st.appkit_active{"執行中"}else{"未執行"}, if st.secure_input{"保護中"}else{"未啟用"}, st.key_events_received, tip
        );
        let escaped = msg
            .replace('\\', "\\\\")
            .replace('"', "\\\"")
            .replace('\n', "\\n");
        let script = format!(
            "display dialog \"{}\" with title \"TapPet 鍵盤監聽診斷\" buttons {{\"確定\"}} default button \"確定\"",
            escaped
        );
        let _ = std::process::Command::new("osascript")
            .args(["-e", &script])
            .spawn();
    }

    pub fn main_display_size() -> (f64, f64) {
        unsafe {
            let bounds = CGDisplayBounds(CGMainDisplayID());
            (bounds.size.width.max(1.0), bounds.size.height.max(1.0))
        }
    }

    pub fn cursor_pos_points() -> Option<(f64, f64)> {
        unsafe {
            let ev = CGEventCreate(std::ptr::null());
            if ev.is_null() {
                return None;
            }
            let pt = CGEventGetLocation(ev);
            CFRelease(ev as *const c_void);
            Some((pt.x, pt.y))
        }
    }

    fn request_permissions_once() {
        unsafe {
            if !AXIsProcessTrusted() {
                let keys = [kAXTrustedCheckOptionPrompt as *const c_void];
                let vals = [kCFBooleanTrue as *const c_void];
                let opts = CFDictionaryCreate(
                    std::ptr::null(),
                    keys.as_ptr(),
                    vals.as_ptr(),
                    1,
                    std::ptr::null(),
                    std::ptr::null(),
                );
                let _ = AXIsProcessTrustedWithOptions(opts);
                if !opts.is_null() {
                    CFRelease(opts as *const c_void);
                }
            }
            if !CGPreflightListenEventAccess() {
                let _ = CGRequestListenEventAccess();
            }
        }
    }

    fn macos_keycode_to_vk(kc: u16) -> Option<u32> {
        let vk = match kc {
            // 字母鍵
            0x00 => 0x41, // 字母 A
            0x0B => 0x42, // 字母 B
            0x08 => 0x43, // 字母 C
            0x02 => 0x44, // 字母 D
            0x0E => 0x45, // 字母 E
            0x03 => 0x46, // 字母 F
            0x05 => 0x47, // 字母 G
            0x04 => 0x48, // 字母 H
            0x22 => 0x49, // 字母 I
            0x26 => 0x4A, // 字母 J
            0x28 => 0x4B, // 字母 K
            0x25 => 0x4C, // 字母 L
            0x2E => 0x4D, // 字母 M
            0x2D => 0x4E, // 字母 N
            0x1F => 0x4F, // 字母 O
            0x23 => 0x50, // 字母 P
            0x0C => 0x51, // 字母 Q
            0x0F => 0x52, // 字母 R
            0x01 => 0x53, // 字母 S
            0x11 => 0x54, // 字母 T
            0x20 => 0x55, // 字母 U
            0x09 => 0x56, // 字母 V
            0x0D => 0x57, // 字母 W
            0x07 => 0x58, // 字母 X
            0x10 => 0x59, // 字母 Y
            0x06 => 0x5A, // 字母 Z
            // 數字鍵
            0x1D => 0x30, // 數字 0
            0x12 => 0x31, // 數字 1
            0x13 => 0x32, // 數字 2
            0x14 => 0x33, // 數字 3
            0x15 => 0x34, // 數字 4
            0x17 => 0x35, // 數字 5
            0x16 => 0x36, // 數字 6
            0x1A => 0x37, // 數字 7
            0x1C => 0x38, // 數字 8
            0x19 => 0x39, // 數字 9
            // 標點符號鍵
            0x1B => 0xBD, // 符號鍵 -
            0x18 => 0xBB, // 符號鍵 =
            0x21 => 0xDB, // 符號鍵 [
            0x1E => 0xDD, // 符號鍵 ]
            0x2A => 0xDC, // 符號鍵 \
            0x29 => 0xBA, // 符號鍵 ;
            0x27 => 0xDE, // 符號鍵 '
            0x2B => 0xBC, // 符號鍵 ,
            0x2F => 0xBE, // 符號鍵 .
            0x2C => 0xBF, // /
            0x32 => 0xC0, // 符號鍵 `
            // 控制與編輯按鍵
            0x35 => 0x1B,  // Esc（退出鍵）
            0x30 => 0x09,  // Tab（定位鍵）
            0x31 => 0x20,  // Space（空白鍵）
            0x24 => 0x0D,  // Return（確認鍵）
            0x4C => 0x10D, // 數字鍵盤 Enter
            0x33 => 0x08,  // Backspace（退格鍵）
            0x75 => 0x2E,  // Delete（向前刪除）
            0x39 => 0x14,  // CapsLock（大寫鎖定鍵）
            // 數字鍵盤
            0x47 => 0x90, // Clear / NumLock（清除 / 數字鎖定鍵）
            0x4B => 0x6F, // 數字鍵盤除號
            0x43 => 0x6A, // 數字鍵盤乘號
            0x4E => 0x6D, // 數字鍵盤減號
            0x45 => 0x6B, // 數字鍵盤加號
            0x41 => 0x6E, // 數字鍵盤小數點
            0x52 => 0x60, // 數字鍵盤 0
            0x53 => 0x61, // 數字鍵盤 1
            0x54 => 0x62, // 數字鍵盤 2
            0x55 => 0x63, // 數字鍵盤 3
            0x56 => 0x64, // 數字鍵盤 4
            0x57 => 0x65, // 數字鍵盤 5
            0x58 => 0x66, // 數字鍵盤 6
            0x59 => 0x67, // 數字鍵盤 7
            0x5B => 0x68, // 數字鍵盤 8
            0x5C => 0x69, // 數字鍵盤 9
            // 修飾鍵
            0x38 => 0xA0, // 左側 Shift
            0x3C => 0xA1, // 右側 Shift
            0x3B => 0xA2, // 左側 Ctrl
            0x3E => 0xA3, // 右側 Ctrl
            0x3A => 0xA4, // 左側 Option / Alt
            0x3D => 0xA5, // 右側 Option / Alt
            0x37 => 0x5B, // 左側 Command / Win
            0x36 => 0x5C, // 右側 Command / Win
            // 方向鍵與導覽鍵
            0x7B => 0x25, // 左方向鍵
            0x7C => 0x27, // 右方向鍵
            0x7D => 0x28, // 下方向鍵
            0x7E => 0x26, // 上方向鍵
            0x73 => 0x24, // Home（行首鍵）
            0x77 => 0x23, // End（行尾鍵）
            0x74 => 0x21, // PageUp（上一頁）
            0x79 => 0x22, // PageDown（下一頁）
            // 功能鍵
            0x7A => 0x70, // 功能鍵 F1
            0x78 => 0x71, // 功能鍵 F2
            0x63 => 0x72, // 功能鍵 F3
            0x76 => 0x73, // 功能鍵 F4
            0x60 => 0x74, // 功能鍵 F5
            0x61 => 0x75, // 功能鍵 F6
            0x62 => 0x76, // 功能鍵 F7
            0x64 => 0x77, // 功能鍵 F8
            0x65 => 0x78, // 功能鍵 F9
            0x6D => 0x79, // 功能鍵 F10
            0x67 => 0x7A, // 功能鍵 F11
            0x6F => 0x7B, // 功能鍵 F12
            _ => return None,
        };
        Some(vk)
    }

    extern "C" fn tap_callback(
        _proxy: CGEventTapProxy,
        event_type: CGEventType,
        event: CGEventRef,
        _user_info: *mut c_void,
    ) -> CGEventRef {
        if event_type == K_CG_EVENT_TAP_DISABLED_BY_TIMEOUT
            || event_type == K_CG_EVENT_TAP_DISABLED_BY_USER_INPUT
        {
            let tap = TAP_PORT.load(Ordering::Acquire);
            if !tap.is_null() {
                unsafe { CGEventTapEnable(tap, true) };
                TAP_ACTIVE.store(unsafe{CGEventTapIsEnabled(tap)},Ordering::Release);
            }
            return event;
        }

        if let Some(tx) = HOOK_TX.get() {
            unsafe {
                match event_type {
                    K_CG_EVENT_KEY_DOWN => {
                        let kc =
                            CGEventGetIntegerValueField(event, K_CG_KEYBOARD_EVENT_KEYCODE) as u16;
                        if let Some(vk) = macos_keycode_to_vk(kc) {
                            send_key_event(tx, RawHookMsg::KeyDown {
                                vk,
                                scan: kc as u32,
                                source: KeySource::Primary,
                            });
                        }
                    }
                    K_CG_EVENT_KEY_UP => {
                        let kc =
                            CGEventGetIntegerValueField(event, K_CG_KEYBOARD_EVENT_KEYCODE) as u16;
                        if let Some(vk) = macos_keycode_to_vk(kc) {
                            send_key_event(tx, RawHookMsg::KeyUp {
                                vk,
                                scan: kc as u32,
                                source: KeySource::Primary,
                            });
                        }
                    }
                    K_CG_EVENT_FLAGS_CHANGED => {
                        let kc =
                            CGEventGetIntegerValueField(event, K_CG_KEYBOARD_EVENT_KEYCODE) as u16;
                        let flags = CGEventGetFlags(event);
                        let is_down = match kc {
                            0x38 | 0x3C => (flags & FLAG_SHIFT) != 0,
                            0x3B | 0x3E => (flags & FLAG_CONTROL) != 0,
                            0x3A | 0x3D => (flags & FLAG_OPTION) != 0,
                            0x37 | 0x36 => (flags & FLAG_COMMAND) != 0,
                            0x39 => (flags & FLAG_CAPS_LOCK) != 0,
                            _ => false,
                        };
                        if let Some(vk) = macos_keycode_to_vk(kc) {
                            if is_down {
                                send_key_event(tx, RawHookMsg::KeyDown {
                                    vk,
                                    scan: kc as u32,
                                    source: KeySource::Primary,
                                });
                            } else {
                                send_key_event(tx, RawHookMsg::KeyUp {
                                    vk,
                                    scan: kc as u32,
                                    source: KeySource::Primary,
                                });
                            }
                        }
                    }
                    K_CG_EVENT_MOUSE_MOVED
                    | K_CG_EVENT_LEFT_MOUSE_DRAGGED
                    | K_CG_EVENT_RIGHT_MOUSE_DRAGGED => {
                        let pt = CGEventGetLocation(event);
                        let _ = tx.send(RawHookMsg::MouseMove {
                            x: pt.x.round() as i32,
                            y: pt.y.round() as i32,
                        });
                    }
                    K_CG_EVENT_LEFT_MOUSE_DOWN => {
                        let _ = tx.send(RawHookMsg::MouseDown("left"));
                    }
                    K_CG_EVENT_LEFT_MOUSE_UP => {
                        let _ = tx.send(RawHookMsg::MouseUp("left"));
                    }
                    K_CG_EVENT_RIGHT_MOUSE_DOWN => {
                        let _ = tx.send(RawHookMsg::MouseDown("right"));
                    }
                    K_CG_EVENT_RIGHT_MOUSE_UP => {
                        let _ = tx.send(RawHookMsg::MouseUp("right"));
                    }
                    K_CG_EVENT_OTHER_MOUSE_DOWN => {
                        let _ = tx.send(RawHookMsg::MouseDown("middle"));
                    }
                    K_CG_EVENT_OTHER_MOUSE_UP => {
                        let _ = tx.send(RawHookMsg::MouseUp("middle"));
                    }
                    K_CG_EVENT_SCROLL_WHEEL => {
                        let delta = CGEventGetIntegerValueField(
                            event,
                            K_CG_SCROLL_WHEEL_EVENT_DELTA_AXIS_1,
                        ) as i16;
                        let _ = tx.send(RawHookMsg::MouseWheel(delta));
                    }
                    _ => {}
                }
            }
        }
        event
    }

    extern "C" fn hid_input_callback(
        _context: *mut c_void,
        _result: IOReturn,
        _sender: *mut c_void,
        value: IOHIDValueRef,
    ) {
        if value.is_null() {
            return;
        }
        unsafe {
            let elem = IOHIDValueGetElement(value);
            if elem.is_null() {
                return;
            }
            if IOHIDElementGetUsagePage(elem) != K_HID_PAGE_KEYBOARD_OR_KEYPAD {
                return;
            }
            let usage = IOHIDElementGetUsage(elem);
            if !(0x04..=0xE7).contains(&usage) {
                return;
            }
            let Some(vk) = hid_usage_to_vk(usage) else {
                return;
            };
            let pressed = IOHIDValueGetIntegerValue(value) != 0;
            if let Some(tx) = HOOK_TX.get() {
                if pressed {
                    send_key_event(tx, RawHookMsg::KeyDown {
                        vk,
                        scan: usage,
                        source: KeySource::Hid,
                    });
                } else {
                    send_key_event(tx, RawHookMsg::KeyUp {
                        vk,
                        scan: usage,
                        source: KeySource::Hid,
                    });
                }
            }
        }
    }

    unsafe fn cf_string_from_str(s: &str) -> CFStringRef {
        CFStringCreateWithBytes(
            std::ptr::null(),
            s.as_ptr(),
            s.len() as isize,
            K_CF_STRING_ENCODING_UTF8,
            0,
        )
    }

    unsafe fn make_hid_matching_dict(usage_page: i32, usage: i32) -> CFDictionaryRef {
        let k_page = cf_string_from_str("DeviceUsagePage");
        let k_usage = cf_string_from_str("DeviceUsage");
        let v_page = CFNumberCreate(
            std::ptr::null(),
            K_CF_NUMBER_SINT32_TYPE,
            &usage_page as *const i32 as *const c_void,
        );
        let v_usage = CFNumberCreate(
            std::ptr::null(),
            K_CF_NUMBER_SINT32_TYPE,
            &usage as *const i32 as *const c_void,
        );
        let keys = [k_page as *const c_void, k_usage as *const c_void];
        let vals = [v_page, v_usage];
        let dict = CFDictionaryCreate(
            std::ptr::null(),
            keys.as_ptr(),
            vals.as_ptr(),
            2,
            &kCFTypeDictionaryKeyCallBacks as *const u8 as *const c_void,
            &kCFTypeDictionaryValueCallBacks as *const u8 as *const c_void,
        );
        if !k_page.is_null() {
            CFRelease(k_page);
        }
        if !k_usage.is_null() {
            CFRelease(k_usage);
        }
        if !v_page.is_null() {
            CFRelease(v_page);
        }
        if !v_usage.is_null() {
            CFRelease(v_usage);
        }
        dict
    }

    /// 建立非獨占、唯讀的 IOHIDManager，訂閱所有鍵盤與數字鍵盤裝置，
    /// 包含 Karabiner-Elements DriverKit 虛擬 HID 鍵盤
    unsafe fn start_hid_keyboard_listener(rl: CFRunLoopRef) -> IOHIDManagerRef {
        let mgr = IOHIDManagerCreate(std::ptr::null(), K_IO_HID_OPTIONS_TYPE_NONE);
        if mgr.is_null() {
            return std::ptr::null_mut();
        }
        let d_kb = make_hid_matching_dict(K_HID_PAGE_GENERIC_DESKTOP, K_HID_USAGE_GD_KEYBOARD);
        let d_kp = make_hid_matching_dict(K_HID_PAGE_GENERIC_DESKTOP, K_HID_USAGE_GD_KEYPAD);
        // 配對配置失敗時不得開啟未限制用途的 HID 管理器。
        if d_kb.is_null()||d_kp.is_null(){if !d_kb.is_null(){CFRelease(d_kb);}if !d_kp.is_null(){CFRelease(d_kp);}CFRelease(mgr as *const c_void);return std::ptr::null_mut();}
        {
            let dicts = [d_kb as *const c_void, d_kp as *const c_void];
            let arr = CFArrayCreate(
                std::ptr::null(),
                dicts.as_ptr(),
                2,
                &kCFTypeArrayCallBacks as *const u8 as *const c_void,
            );
            if arr.is_null(){CFRelease(d_kb);CFRelease(d_kp);CFRelease(mgr as *const c_void);return std::ptr::null_mut();}
            IOHIDManagerSetDeviceMatchingMultiple(mgr, arr);
            CFRelease(arr);
        }
        if !d_kb.is_null() {
            CFRelease(d_kb);
        }
        if !d_kp.is_null() {
            CFRelease(d_kp);
        }

        IOHIDManagerRegisterInputValueCallback(mgr, Some(hid_input_callback), std::ptr::null_mut());
        IOHIDManagerScheduleWithRunLoop(mgr, rl, kCFRunLoopCommonModes);

        let ret = IOHIDManagerOpen(mgr, K_IO_HID_OPTIONS_TYPE_NONE);
        if ret != K_IO_RETURN_SUCCESS {
            IOHIDManagerRegisterInputValueCallback(mgr, None, std::ptr::null_mut());
            IOHIDManagerUnscheduleFromRunLoop(mgr, rl, kCFRunLoopCommonModes);
            CFRelease(mgr as *const c_void);
            return std::ptr::null_mut();
        }
        mgr
    }

    /// 在相同 CFRunLoop 執行緒上週期性執行的自動修復監控程式
    /// 遇到以下情況會自動移除並重建監聽器：
    /// 1. 程式啟動後，使用者才授予輸入監控或輔助使用權限（無須重新啟動）
    /// 2. Mac 從睡眠狀態恢復（系統時間跳動超過 12 秒，可能導致事件監聽失效）
    /// 3. CGEventTap 停用且無法直接重新啟用
    /// 4. 使用者在選單列點選「重新連線鍵盤監聽」
    extern "C" fn health_timer_callback(_timer: CFRunLoopTimerRef, _info: *mut c_void) {
        unsafe {
            let now_ms = wall_clock_ms();
            let prev_ms = LAST_TICK_WALL_MS.swap(now_ms, Ordering::AcqRel);
            let woke_from_sleep = prev_ms > 0 && now_ms.saturating_sub(prev_ms) > 12_000;

            let ax_now = AXIsProcessTrusted();
            if ax_now{ensure_appkit_monitor();}
            let listen_now = CGPreflightListenEventAccess();
            let ax_upgraded = !SNAPSHOT_AX.load(Ordering::Acquire) && ax_now;
            let listen_upgraded = !SNAPSHOT_LISTEN.load(Ordering::Acquire) && listen_now;
            let manual_reconnect = RECONNECT_REQUESTED.swap(false, Ordering::AcqRel);

            let tap = TAP_PORT.load(Ordering::Acquire);
            let mut tap_dead = false;
            if !tap.is_null() {
                if !CGEventTapIsEnabled(tap) {
                    CGEventTapEnable(tap, true);
                    if !CGEventTapIsEnabled(tap) {
                        tap_dead = true;
                    }
                }
            } else if ax_now || listen_now {
                tap_dead = true;
            }

            TAP_ACTIVE.store(!tap.is_null()&&CGEventTapIsEnabled(tap),Ordering::Release);
            let hid_needs_retry = !HID_ACTIVE.load(Ordering::Acquire)
                && listen_now
                && now_ms.saturating_sub(LAST_HID_RETRY_WALL_MS.load(Ordering::Acquire)) > 15_000;

            if manual_reconnect
                || ax_upgraded
                || listen_upgraded
                || woke_from_sleep
                || tap_dead
                || hid_needs_retry
            {
                if hid_needs_retry {
                    LAST_HID_RETRY_WALL_MS.store(now_ms, Ordering::Release);
                }
                CFRunLoopStop(CFRunLoopGetCurrent());
            }
        }
    }

    pub fn run_macos_hook_loop() {
        // 首次啟動時，請求輔助使用與輸入監控權限
        request_permissions_once();

        let mouse_mask: CGEventMask = (1u64 << K_CG_EVENT_LEFT_MOUSE_DOWN)
            | (1u64 << K_CG_EVENT_LEFT_MOUSE_UP)
            | (1u64 << K_CG_EVENT_RIGHT_MOUSE_DOWN)
            | (1u64 << K_CG_EVENT_RIGHT_MOUSE_UP)
            | (1u64 << K_CG_EVENT_MOUSE_MOVED)
            | (1u64 << K_CG_EVENT_LEFT_MOUSE_DRAGGED)
            | (1u64 << K_CG_EVENT_RIGHT_MOUSE_DRAGGED)
            | (1u64 << K_CG_EVENT_SCROLL_WHEEL)
            | (1u64 << K_CG_EVENT_OTHER_MOUSE_DOWN)
            | (1u64 << K_CG_EVENT_OTHER_MOUSE_UP);

        let full_mask: CGEventMask = mouse_mask
            | (1u64 << K_CG_EVENT_KEY_DOWN)
            | (1u64 << K_CG_EVENT_KEY_UP)
            | (1u64 << K_CG_EVENT_FLAGS_CHANGED);

        loop {
            unsafe {
                let ax_ok = AXIsProcessTrusted();
                if ax_ok{ensure_appkit_monitor();}
                let listen_ok = CGPreflightListenEventAccess();
                if !ax_ok && !listen_ok {
                    TAP_PORT.store(std::ptr::null_mut(), Ordering::Release);
                    TAP_HAS_KEYBOARD.store(false, Ordering::Release);
                    HID_ACTIVE.store(false, Ordering::Release);
                    std::thread::sleep(Duration::from_secs(2));
                    continue;
                }

                SNAPSHOT_AX.store(ax_ok, Ordering::Release);
                SNAPSHOT_LISTEN.store(listen_ok, Ordering::Release);
                LAST_TICK_WALL_MS.store(wall_clock_ms(), Ordering::Release);

                let rl = CFRunLoopGetCurrent();

                // 管道 1：CGEventTap 同時擷取滑鼠與鍵盤，優先使用被動的 LISTEN_ONLY；
                // 若 ListenEvent 的 TCC 權限尚未同步到輔助使用權限，改用可透傳的 DEFAULT；
                // 若鍵盤僅由 IOHIDManager 提供，則退回只擷取滑鼠的監聽方式
                let mut tap_has_kb = true;
                let mut tap = CGEventTapCreate(
                    K_CG_SESSION_EVENT_TAP,
                    K_CG_HEAD_INSERT_EVENT_TAP,
                    K_CG_EVENT_TAP_OPTION_LISTEN_ONLY,
                    full_mask,
                    tap_callback,
                    std::ptr::null_mut(),
                );
                if tap.is_null() {
                    tap = CGEventTapCreate(
                        K_CG_SESSION_EVENT_TAP,
                        K_CG_HEAD_INSERT_EVENT_TAP,
                        K_CG_EVENT_TAP_OPTION_DEFAULT,
                        full_mask,
                        tap_callback,
                        std::ptr::null_mut(),
                    );
                }
                if tap.is_null() {
                    tap_has_kb = false;
                    tap = CGEventTapCreate(
                        K_CG_SESSION_EVENT_TAP,
                        K_CG_HEAD_INSERT_EVENT_TAP,
                        K_CG_EVENT_TAP_OPTION_LISTEN_ONLY,
                        mouse_mask,
                        tap_callback,
                        std::ptr::null_mut(),
                    );
                }

                let mut tap_src: CFRunLoopSourceRef = std::ptr::null_mut();
                if !tap.is_null() {
                    tap_src = CFMachPortCreateRunLoopSource(std::ptr::null(), tap, 0);
                    if !tap_src.is_null() {
                        TAP_PORT.store(tap, Ordering::Release);
                        TAP_HAS_KEYBOARD.store(tap_has_kb, Ordering::Release);
                        CFRunLoopAddSource(rl, tap_src, kCFRunLoopCommonModes);
                        CGEventTapEnable(tap, true);
                        TAP_ACTIVE.store(CGEventTapIsEnabled(tap),Ordering::Release);
                    } else {
                        CFMachPortInvalidate(tap);
                        CFRelease(tap as *const c_void);
                        tap = std::ptr::null_mut();
                        TAP_PORT.store(std::ptr::null_mut(), Ordering::Release);
                        TAP_HAS_KEYBOARD.store(false, Ordering::Release);
                    }
                } else {
                    TAP_PORT.store(std::ptr::null_mut(), Ordering::Release);
                    TAP_HAS_KEYBOARD.store(false, Ordering::Release);
                }

                // 管道 2：非獨占唯讀的 IOHIDManager，監聽鍵盤及數字鍵盤
                // 直接接收實體鍵盤及 Karabiner-Elements
                // DriverKit 虛擬 HID 鍵盤事件，即使 CGEventTap 受到安全輸入阻擋，
                // 或受到其他程式事件監聽器干擾，也能正常接收
                let hid_mgr = if listen_ok {
                    start_hid_keyboard_listener(rl)
                } else {
                    std::ptr::null_mut()
                };
                HID_ACTIVE.store(!hid_mgr.is_null(), Ordering::Release);
                if hid_mgr.is_null() && listen_ok {
                    LAST_HID_RETRY_WALL_MS.store(wall_clock_ms(), Ordering::Release);
                }

                if tap.is_null() && hid_mgr.is_null() {
                    std::thread::sleep(Duration::from_secs(2));
                    continue;
                }

                // 在相同 RunLoop 上以兩秒週期監控，支援權限更新與睡眠恢復而無須重啟
                let timer = CFRunLoopTimerCreate(
                    std::ptr::null(),
                    CFAbsoluteTimeGetCurrent() + 2.0,
                    2.0,
                    0,
                    0,
                    health_timer_callback,
                    std::ptr::null_mut(),
                );
                if !timer.is_null() {
                    CFRunLoopAddTimer(rl, timer, kCFRunLoopCommonModes);
                }

                CFRunLoopRun();
                TAP_ACTIVE.store(false,Ordering::Release);
                if let Some(tx)=HOOK_TX.get(){let _=tx.send(RawHookMsg::ResetDevices);}

                // 重新初始化前清除舊有資源
                if !timer.is_null() {
                    CFRunLoopTimerInvalidate(timer);
                    CFRelease(timer as *const c_void);
                }
                if !hid_mgr.is_null() {
                    HID_ACTIVE.store(false, Ordering::Release);
                    IOHIDManagerRegisterInputValueCallback(hid_mgr, None, std::ptr::null_mut());
                    IOHIDManagerUnscheduleFromRunLoop(hid_mgr, rl, kCFRunLoopCommonModes);
                    IOHIDManagerClose(hid_mgr, K_IO_HID_OPTIONS_TYPE_NONE);
                    CFRelease(hid_mgr as *const c_void);
                }
                if !tap.is_null() {
                    TAP_PORT.store(std::ptr::null_mut(), Ordering::Release);
                    TAP_HAS_KEYBOARD.store(false, Ordering::Release);
                    if !tap_src.is_null() {
                        CFRunLoopRemoveSource(rl, tap_src, kCFRunLoopCommonModes);
                        CFRelease(tap_src as *const c_void);
                    }
                    CFMachPortInvalidate(tap);
                    CFRelease(tap as *const c_void);
                }
            }
            std::thread::sleep(Duration::from_millis(500));
        }
    }
}

// Linux XRecord and evdev-keycode mapping adapted from qianyiai/kurocat main@4bd3893 (MIT).
/// Maps Linux evdev keycodes (`<linux/input-event-codes.h>`, also X11 evdev keycode - 8)
/// to Windows VK codes used by the TapPet frontend keyboard layout.
#[allow(dead_code)]
pub fn linux_evdev_to_vk(code: u16) -> Option<u32> {
    let vk = match code {
        1 => 0x1B,   // KEY_ESC
        2..=10 => 0x31 + (code as u32 - 2), // KEY_1..KEY_9
        11 => 0x30,  // KEY_0
        12 => 0xBD,  // KEY_MINUS
        13 => 0xBB,  // KEY_EQUAL
        14 => 0x08,  // KEY_BACKSPACE
        15 => 0x09,  // KEY_TAB
        16 => 0x51,  // Q
        17 => 0x57,  // W
        18 => 0x45,  // E
        19 => 0x52,  // R
        20 => 0x54,  // T
        21 => 0x59,  // Y
        22 => 0x55,  // U
        23 => 0x49,  // I
        24 => 0x4F,  // O
        25 => 0x50,  // P
        26 => 0xDB,  // KEY_LEFTBRACE [
        27 => 0xDD,  // KEY_RIGHTBRACE ]
        28 => 0x0D,  // KEY_ENTER
        29 => 0xA2,  // KEY_LEFTCTRL
        30 => 0x41,  // A
        31 => 0x53,  // S
        32 => 0x44,  // D
        33 => 0x46,  // F
        34 => 0x47,  // G
        35 => 0x48,  // H
        36 => 0x4A,  // J
        37 => 0x4B,  // K
        38 => 0x4C,  // L
        39 => 0xBA,  // KEY_SEMICOLON ;
        40 => 0xDE,  // KEY_APOSTROPHE '
        41 => 0xC0,  // KEY_GRAVE `
        42 => 0xA0,  // KEY_LEFTSHIFT
        43 => 0xDC,  // KEY_BACKSLASH \
        44 => 0x5A,  // Z
        45 => 0x58,  // X
        46 => 0x43,  // C
        47 => 0x56,  // V
        48 => 0x42,  // B
        49 => 0x4E,  // N
        50 => 0x4D,  // M
        51 => 0xBC,  // KEY_COMMA ,
        52 => 0xBE,  // KEY_DOT .
        53 => 0xBF,  // KEY_SLASH /
        54 => 0xA1,  // KEY_RIGHTSHIFT
        55 => 0x6A,  // KEY_KPASTERISK
        56 => 0xA4,  // KEY_LEFTALT
        57 => 0x20,  // KEY_SPACE
        58 => 0x14,  // KEY_CAPSLOCK
        59..=68 => 0x70 + (code as u32 - 59), // KEY_F1..KEY_F10
        69 => 0x90,  // KEY_NUMLOCK
        70 => 0x91,  // KEY_SCROLLLOCK
        71 => 0x67,  // KEY_KP7
        72 => 0x68,  // KEY_KP8
        73 => 0x69,  // KEY_KP9
        74 => 0x6D,  // KEY_KPMINUS
        75 => 0x64,  // KEY_KP4
        76 => 0x65,  // KEY_KP5
        77 => 0x66,  // KEY_KP6
        78 => 0x6B,  // KEY_KPPLUS
        79 => 0x61,  // KEY_KP1
        80 => 0x62,  // KEY_KP2
        81 => 0x63,  // KEY_KP3
        82 => 0x60,  // KEY_KP0
        83 => 0x6E,  // KEY_KPDOT
        87 => 0x7A,  // KEY_F11
        88 => 0x7B,  // KEY_F12
        96 => 0x10D, // KEY_KPENTER (distinguished Numpad Enter)
        97 => 0xA3,  // KEY_RIGHTCTRL
        98 => 0x6F,  // KEY_KPSLASH
        99 => 0x2C,  // KEY_SYSRQ (PrintScreen)
        100 => 0xA5, // KEY_RIGHTALT
        102 => 0x24, // KEY_HOME
        103 => 0x26, // KEY_UP
        104 => 0x21, // KEY_PAGEUP
        105 => 0x25, // KEY_LEFT
        106 => 0x27, // KEY_RIGHT
        107 => 0x23, // KEY_END
        108 => 0x28, // KEY_DOWN
        109 => 0x22, // KEY_PAGEDOWN
        110 => 0x2D, // KEY_INSERT
        111 => 0x2E, // KEY_DELETE
        119 => 0x13, // KEY_PAUSE
        125 => 0x5B, // KEY_LEFTMETA (Super/Win)
        126 => 0x5C, // KEY_RIGHTMETA
        127 => 0x5D, // KEY_COMPOSE (Menu)
        _ => return None,
    };
    Some(vk)
}

#[cfg(target_os = "linux")]
pub mod linux_hook {
    use super::{linux_evdev_to_vk, send_key_event, KeySource, RawHookMsg, HOOK_TX, HOOKS_PAUSED, LINUX_KEY_GUARD};
    use std::cell::RefCell;
    use std::ffi::{c_char, c_int, c_uint, c_ulong, c_void};
    use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
    use std::sync::OnceLock;
    use std::time::{Duration, Instant};

    const RTLD_LAZY: c_int = 0x00001;
    const RTLD_LOCAL: c_int = 0x00000;
    const X_RECORD_ALL_CLIENTS: c_ulong = 3;
    const X_RECORD_FROM_SERVER: c_int = 0;
    const MOD1_MASK: c_uint = 1 << 3; // Alt key in X11 modifier mask

    #[link(name = "dl")]
    extern "C" {
        fn dlopen(filename: *const c_char, flag: c_int) -> *mut c_void;
        fn dlsym(handle: *mut c_void, symbol: *const c_char) -> *mut c_void;
    }

    #[repr(C)]
    struct XRecordRange8 {
        first: u8,
        last: u8,
    }

    #[repr(C)]
    struct XRecordRange16 {
        first: u16,
        last: u16,
    }

    #[repr(C)]
    struct XRecordExtRange {
        ext_major: XRecordRange8,
        ext_minor: XRecordRange16,
    }

    #[repr(C)]
    struct XRecordRange {
        core_requests: XRecordRange8,
        core_replies: XRecordRange8,
        ext_requests: XRecordExtRange,
        ext_replies: XRecordExtRange,
        delivered_events: XRecordRange8,
        device_events: XRecordRange8,
        errors: XRecordRange8,
        client_started: c_int,
        client_died: c_int,
    }

    #[repr(C)]
    struct XRecordInterceptData {
        id_base: c_ulong,
        server_time: c_ulong,
        client_seq: c_ulong,
        category: c_int,
        client_swapped: c_int,
        data: *const u8,
        data_len: c_ulong,
    }

    type XOpenDisplayFn = unsafe extern "C" fn(*const c_char) -> *mut c_void;
    type XCloseDisplayFn = unsafe extern "C" fn(*mut c_void) -> c_int;
    type XDefaultScreenFn = unsafe extern "C" fn(*mut c_void) -> c_int;
    type XDefaultRootWindowFn = unsafe extern "C" fn(*mut c_void) -> c_ulong;
    type XDisplayWidthFn = unsafe extern "C" fn(*mut c_void, c_int) -> c_int;
    type XDisplayHeightFn = unsafe extern "C" fn(*mut c_void, c_int) -> c_int;
    type XSyncFn = unsafe extern "C" fn(*mut c_void, c_int) -> c_int;
    type XFreeFn = unsafe extern "C" fn(*mut c_void) -> c_int;
    type XQueryPointerFn = unsafe extern "C" fn(
        *mut c_void,
        c_ulong,
        *mut c_ulong,
        *mut c_ulong,
        *mut c_int,
        *mut c_int,
        *mut c_int,
        *mut c_int,
        *mut c_uint,
    ) -> c_int;

    type XRecordQueryVersionFn =
        unsafe extern "C" fn(*mut c_void, *mut c_int, *mut c_int) -> c_int;
    type XRecordAllocRangeFn = unsafe extern "C" fn() -> *mut XRecordRange;
    type XRecordCreateContextFn = unsafe extern "C" fn(
        *mut c_void,
        c_int,
        *mut c_ulong,
        c_int,
        *mut *mut XRecordRange,
        c_int,
    ) -> c_ulong;
    type XRecordInterceptProc =
        unsafe extern "C" fn(*mut c_void, *mut XRecordInterceptData);
    type XRecordEnableContextFn = unsafe extern "C" fn(
        *mut c_void,
        c_ulong,
        XRecordInterceptProc,
        *mut c_void,
    ) -> c_int;
    type XRecordFreeContextFn = unsafe extern "C" fn(*mut c_void, c_ulong) -> c_int;
    type XRecordFreeDataFn = unsafe extern "C" fn(*mut XRecordInterceptData);

    struct X11Api {
        open_display: XOpenDisplayFn,
        close_display: XCloseDisplayFn,
        default_screen: XDefaultScreenFn,
        default_root_window: XDefaultRootWindowFn,
        display_width: XDisplayWidthFn,
        display_height: XDisplayHeightFn,
        sync: XSyncFn,
        xfree: XFreeFn,
        query_pointer: XQueryPointerFn,
    }

    struct XRecordApi {
        query_version: XRecordQueryVersionFn,
        alloc_range: XRecordAllocRangeFn,
        create_context: XRecordCreateContextFn,
        enable_context: XRecordEnableContextFn,
        free_context: XRecordFreeContextFn,
        free_data: XRecordFreeDataFn,
    }

    static X11_API: OnceLock<Option<X11Api>> = OnceLock::new();
    static XRECORD_API: OnceLock<Option<XRecordApi>> = OnceLock::new();
    static XRECORD_FREE_DATA: OnceLock<XRecordFreeDataFn> = OnceLock::new();

    static SCREEN_W: AtomicI32 = AtomicI32::new(0);
    static SCREEN_H: AtomicI32 = AtomicI32::new(0);
    static LAST_CURSOR_X: AtomicI32 = AtomicI32::new(0);
    static LAST_CURSOR_Y: AtomicI32 = AtomicI32::new(0);
    static HAS_CURSOR: AtomicBool = AtomicBool::new(false);
    static X11_ALT_HELD: AtomicBool = AtomicBool::new(false);
    static XRECORD_ACTIVE:AtomicBool=AtomicBool::new(false);
    pub fn is_x11_session()->bool{
        let session=std::env::var("XDG_SESSION_TYPE").unwrap_or_default().to_ascii_lowercase();
        std::env::var_os("DISPLAY").is_some()&&session!="wayland"&&(session=="x11"||std::env::var_os("WAYLAND_DISPLAY").is_none())
    }
    pub fn active()->bool{XRECORD_ACTIVE.load(Ordering::Acquire)}
    pub fn initialize_xlib(){
        if !is_x11_session(){return;}
        unsafe{
            let lib=dlopen(b"libX11.so.6\0".as_ptr().cast(),RTLD_LAZY|RTLD_LOCAL);
            if !lib.is_null(){
                if let Some(init)=load_sym::<unsafe extern "C" fn()->c_int>(lib,b"XInitThreads\0"){let _=init();}
            }
        }
    }

    unsafe fn load_sym<T>(lib: *mut c_void, name: &'static [u8]) -> Option<T> {
        let ptr = dlsym(lib, name.as_ptr() as *const c_char);
        if ptr.is_null() {
            None
        } else {
            Some(std::mem::transmute_copy(&ptr))
        }
    }

    fn x11_api() -> Option<&'static X11Api> {
        X11_API
            .get_or_init(|| unsafe {
                let lib = dlopen(b"libX11.so.6\0".as_ptr() as *const c_char, RTLD_LAZY | RTLD_LOCAL);
                if lib.is_null() {
                    return None;
                }
                Some(X11Api {
                    open_display: load_sym(lib, b"XOpenDisplay\0")?,
                    close_display: load_sym(lib, b"XCloseDisplay\0")?,
                    default_screen: load_sym(lib, b"XDefaultScreen\0")?,
                    default_root_window: load_sym(lib, b"XDefaultRootWindow\0")?,
                    display_width: load_sym(lib, b"XDisplayWidth\0")?,
                    display_height: load_sym(lib, b"XDisplayHeight\0")?,
                    sync: load_sym(lib, b"XSync\0")?,
                    xfree: load_sym(lib, b"XFree\0")?,
                    query_pointer: load_sym(lib, b"XQueryPointer\0")?,
                })
            })
            .as_ref()
    }

    fn xrecord_api() -> Option<&'static XRecordApi> {
        XRECORD_API
            .get_or_init(|| unsafe {
                let lib = dlopen(b"libXtst.so.6\0".as_ptr() as *const c_char, RTLD_LAZY | RTLD_LOCAL);
                if lib.is_null() {
                    return None;
                }
                Some(XRecordApi {
                    query_version: load_sym(lib, b"XRecordQueryVersion\0")?,
                    alloc_range: load_sym(lib, b"XRecordAllocRange\0")?,
                    create_context: load_sym(lib, b"XRecordCreateContext\0")?,
                    enable_context: load_sym(lib, b"XRecordEnableContext\0")?,
                    free_context: load_sym(lib, b"XRecordFreeContext\0")?,
                    free_data: load_sym(lib, b"XRecordFreeData\0")?,
                })
            })
            .as_ref()
    }

    fn update_screen_size_from_display(api: &X11Api, dpy: *mut c_void) -> (i32, i32) {
        unsafe {
            let scr = (api.default_screen)(dpy);
            let w = (api.display_width)(dpy, scr);
            let h = (api.display_height)(dpy, scr);
            if w > 0 && h > 0 {
                SCREEN_W.store(w, Ordering::Relaxed);
                SCREEN_H.store(h, Ordering::Relaxed);
                (w, h)
            } else {
                (1920, 1080)
            }
        }
    }

    pub fn primary_screen_size() -> (i32, i32) {
        let cw = SCREEN_W.load(Ordering::Relaxed);
        let ch = SCREEN_H.load(Ordering::Relaxed);
        if cw > 0 && ch > 0 {
            return (cw, ch);
        }
        if !is_x11_session(){return (1920,1080);}
        if let Some(api) = x11_api() {
            unsafe {
                let dpy = (api.open_display)(std::ptr::null());
                if !dpy.is_null() {
                    let size = update_screen_size_from_display(api, dpy);
                    (api.close_display)(dpy);
                    return size;
                }
            }
        }
        (1920, 1080)
    }

    struct X11QueryConn {
        dpy: *mut c_void,
        root: c_ulong,
        close_fn: XCloseDisplayFn,
    }

    impl Drop for X11QueryConn {
        fn drop(&mut self) {
            if !self.dpy.is_null() {
                unsafe {
                    (self.close_fn)(self.dpy);
                }
            }
        }
    }

    thread_local! {
        static QUERY_CONN: RefCell<Option<Option<X11QueryConn>>> = const { RefCell::new(None) };
    }

    pub fn cursor_pos() -> Option<(i32, i32)> {
        if !is_x11_session(){return None;}
        if let Some(api) = x11_api() {
            let queried = QUERY_CONN.with(|cell| {
                let mut borrow = cell.borrow_mut();
                if borrow.is_none() {
                    let conn = unsafe {
                        let dpy = (api.open_display)(std::ptr::null());
                        if dpy.is_null() {
                            None
                        } else {
                            let root = (api.default_root_window)(dpy);
                            update_screen_size_from_display(api, dpy);
                            Some(X11QueryConn {
                                dpy,
                                root,
                                close_fn: api.close_display,
                            })
                        }
                    };
                    *borrow = Some(conn);
                }
                if let Some(Some(conn)) = borrow.as_ref() {
                    let mut root_ret: c_ulong = 0;
                    let mut child_ret: c_ulong = 0;
                    let mut root_x: c_int = 0;
                    let mut root_y: c_int = 0;
                    let mut win_x: c_int = 0;
                    let mut win_y: c_int = 0;
                    let mut mask: c_uint = 0;
                    let ok = unsafe {
                        (api.query_pointer)(
                            conn.dpy,
                            conn.root,
                            &mut root_ret,
                            &mut child_ret,
                            &mut root_x,
                            &mut root_y,
                            &mut win_x,
                            &mut win_y,
                            &mut mask,
                        )
                    };
                    if ok != 0 {
                        X11_ALT_HELD.store((mask & MOD1_MASK) != 0, Ordering::Relaxed);
                        LAST_CURSOR_X.store(root_x, Ordering::Relaxed);
                        LAST_CURSOR_Y.store(root_y, Ordering::Relaxed);
                        HAS_CURSOR.store(true, Ordering::Relaxed);
                        return Some((root_x, root_y));
                    }
                }
                None
            });
            if queried.is_some() {
                return queried;
            }
        }
        if HAS_CURSOR.load(Ordering::Relaxed) {
            Some((
                LAST_CURSOR_X.load(Ordering::Relaxed),
                LAST_CURSOR_Y.load(Ordering::Relaxed),
            ))
        } else {
            None
        }
    }

    pub fn is_alt_pressed() -> bool {
        X11_ALT_HELD.load(Ordering::Relaxed)
    }

    thread_local!{static LAST_MOTION:std::cell::Cell<Option<Instant>>=const{std::cell::Cell::new(None)};}
    unsafe extern "C" fn record_callback(
        _closure: *mut c_void,
        intercept: *mut XRecordInterceptData,
    ) {
        if intercept.is_null() {
            return;
        }
        let data_ref = &*intercept;
        if data_ref.category==4{XRECORD_ACTIVE.store(true,Ordering::Release);}
        if !HOOKS_PAUSED.load(Ordering::SeqCst) && data_ref.category == X_RECORD_FROM_SERVER
            && !data_ref.data.is_null()
            && data_ref.data_len >= 8
        {
            let byte_len = (data_ref.data_len as usize).saturating_mul(4);
            let full = std::slice::from_raw_parts(data_ref.data, byte_len);
            let swapped = data_ref.client_swapped != 0;

            if let Some(tx) = HOOK_TX.get() {
                let mut off = 0usize;
                while off + 32 <= full.len() {
                    let raw = &full[off..off + 32];
                    off += 32;
                    let ev_type = raw[0] & 0x7F;
                    let detail = raw[1];
                    match ev_type {
                        2 => {
                            // X11 KeyPress (Xorg evdev keycodes are offset by +8)
                            if detail >= 8 && !LINUX_KEY_GUARD.load(Ordering::SeqCst) {
                                if let Some(vk) = linux_evdev_to_vk((detail - 8) as u16) {
                                    send_key_event(tx,RawHookMsg::KeyDown {
                                        vk,
                                        scan: detail as u32,
                                        source: KeySource::Primary,
                                    });
                                }
                            }
                        }
                        3 => {
                            // X11 KeyRelease
                            if detail >= 8 && !LINUX_KEY_GUARD.load(Ordering::SeqCst) {
                                if let Some(vk) = linux_evdev_to_vk((detail - 8) as u16) {
                                    send_key_event(tx,RawHookMsg::KeyUp {
                                        vk,
                                        scan: detail as u32,
                                        source: KeySource::Primary,
                                    });
                                }
                            }
                        }
                        4 => {
                            // X11 ButtonPress
                            match detail {
                                1 => {
                                    let _ = tx.send(RawHookMsg::MouseDown("left"));
                                }
                                2 => {
                                    let _ = tx.send(RawHookMsg::MouseDown("middle"));
                                }
                                3 => {
                                    let _ = tx.send(RawHookMsg::MouseDown("right"));
                                }
                                4 => {
                                    let _ = tx.send(RawHookMsg::MouseWheel(120));
                                }
                                5 => {
                                    let _ = tx.send(RawHookMsg::MouseWheel(-120));
                                }
                                _ => {}
                            }
                        }
                        5 => {
                            // X11 ButtonRelease
                            match detail {
                                1 => {
                                    let _ = tx.send(RawHookMsg::MouseUp("left"));
                                }
                                2 => {
                                    let _ = tx.send(RawHookMsg::MouseUp("middle"));
                                }
                                3 => {
                                    let _ = tx.send(RawHookMsg::MouseUp("right"));
                                }
                                _ => {}
                            }
                        }
                        6 => {
                            // X11 MotionNotify
                            let mut rx = i16::from_ne_bytes([raw[20], raw[21]]);
                            let mut ry = i16::from_ne_bytes([raw[22], raw[23]]);
                            let mut state = u16::from_ne_bytes([raw[28], raw[29]]);
                            if swapped {
                                rx = rx.swap_bytes();
                                ry = ry.swap_bytes();
                                state = state.swap_bytes();
                            }
                            let x = rx as i32;
                            let y = ry as i32;
                            LAST_CURSOR_X.store(x, Ordering::Relaxed);
                            LAST_CURSOR_Y.store(y, Ordering::Relaxed);
                            HAS_CURSOR.store(true, Ordering::Relaxed);
                            X11_ALT_HELD
                                .store((state & (MOD1_MASK as u16)) != 0, Ordering::Relaxed);
                            LAST_MOTION.with(|last|{let now=Instant::now();if last.get().map_or(true,|t|now.duration_since(t)>=Duration::from_millis(16)){last.set(Some(now));let _=tx.send(RawHookMsg::MouseMove{x,y});}});
                        }
                        _ => {}
                    }
                }
            }
        }
        if let Some(free_fn) = XRECORD_FREE_DATA.get() {
            free_fn(intercept);
        }
    }

    fn try_run_xrecord_loop() -> bool {
        let (Some(x11), Some(xrec)) = (x11_api(), xrecord_api()) else {
            return false;
        };
        let _ = XRECORD_FREE_DATA.set(xrec.free_data);

        unsafe {
            let ctrl_dpy = (x11.open_display)(std::ptr::null());
            if ctrl_dpy.is_null() {
                return false;
            }
            let data_dpy = (x11.open_display)(std::ptr::null());
            if data_dpy.is_null() {
                (x11.close_display)(ctrl_dpy);
                return false;
            }

            let mut major: c_int = 0;
            let mut minor: c_int = 0;
            if (xrec.query_version)(ctrl_dpy, &mut major, &mut minor) == 0 {
                (x11.close_display)(data_dpy);
                (x11.close_display)(ctrl_dpy);
                return false;
            }

            update_screen_size_from_display(x11, ctrl_dpy);

            let range = (xrec.alloc_range)();
            if range.is_null() {
                (x11.close_display)(data_dpy);
                (x11.close_display)(ctrl_dpy);
                return false;
            }
            // Capture KeyPress(2), KeyRelease(3), ButtonPress(4), ButtonRelease(5), MotionNotify(6)
            (*range).device_events.first = 2;
            (*range).device_events.last = 6;

            let mut clients: c_ulong = X_RECORD_ALL_CLIENTS;
            let mut range_ptr = range;
            let ctx = (xrec.create_context)(ctrl_dpy, 0, &mut clients, 1, &mut range_ptr, 1);
            (x11.xfree)(range as *mut c_void);

            if ctx == 0 {
                (x11.close_display)(data_dpy);
                (x11.close_display)(ctrl_dpy);
                return false;
            }

            // Flush context creation on control connection before enabling on data connection
            (x11.sync)(ctrl_dpy, 0);

            // Blocks until context is disabled or display disconnects
            let ok = (xrec.enable_context)(data_dpy, ctx, record_callback, std::ptr::null_mut());
            XRECORD_ACTIVE.store(false,Ordering::Release);
            if let Some(tx)=HOOK_TX.get(){let _=tx.send(RawHookMsg::ResetDevices);}

            (xrec.free_context)(ctrl_dpy, ctx);
            (x11.close_display)(data_dpy);
            (x11.close_display)(ctrl_dpy);
            ok != 0
        }
    }

    pub fn run_linux_hook_loop(){
        if !is_x11_session(){crate::startup_note("linux-wayland-global-input-unavailable");return;}
        // 不啟用 evdev，不要求 root 或 input 群組。XRecord 結束後有限次重試。
        for _ in 0..3{
            let _=try_run_xrecord_loop();
            std::thread::sleep(Duration::from_secs(2));
        }
        crate::startup_note("linux-xrecord-unavailable");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn raw_keyboard_two_devices_keep_key_held_until_final_release(){
        let mut o=RawKeyOwners::new();assert!(o.accept(1,65,false));assert!(!o.accept(2,65,false));
        assert!(!o.accept(1,65,false));assert!(!o.accept(1,65,true));assert!(o.accept(2,65,true));
        assert!(o.accept(1,65,false));assert!(o.accept(1,65,false));o.reset();assert!(!o.accept(1,65,true));assert!(o.accept(2,65,false));assert!(o.accept(2,65,true));
    }
    #[cfg(windows)]
    #[test]
    fn raw_keyboard_maps_physical_keys_and_extended_modifiers(){
        assert_eq!(raw_keyboard_vk(0x57,0x11,0),Some(0x57));
        assert_eq!(raw_keyboard_vk(0x10,0x2a,0),Some(0xa0));
        assert_eq!(raw_keyboard_vk(0x10,0x36,1),Some(0xa1));
        assert_eq!(raw_keyboard_vk(0x11,0x1d,2),Some(0xa3));
        assert_eq!(raw_keyboard_vk(0x12,0x38,2),Some(0xa5));
        assert_eq!(raw_keyboard_vk(0x0d,0x1c,2),Some(0x10d));
        assert_eq!(raw_keyboard_vk(0x0d,0x1c,0),Some(0x0d));
        assert_eq!(raw_keyboard_vk(0xff,0,0),None);
    }

    #[cfg(windows)]
    #[test]
    fn registers_background_keyboard_and_mouse_with_native_windows_api(){
        use windows_sys::Win32::UI::WindowsAndMessaging::{DestroyWindow,GetWindowLongPtrW,GetAncestor,GetForegroundWindow,GWL_EXSTYLE,GA_ROOT,WS_EX_TOOLWINDOW,WS_EX_NOACTIVATE,WS_EX_LAYERED,WS_EX_TRANSPARENT,IsWindowVisible};
        let before=unsafe{GetForegroundWindow()};let hwnd=raw_window();
        assert!(!hwnd.is_null(),"無法建立 Raw Input 接收窗");
        unsafe{
            let flags=GetWindowLongPtrW(hwnd,GWL_EXSTYLE) as u32;
            let required=WS_EX_TOOLWINDOW|WS_EX_NOACTIVATE|WS_EX_LAYERED|WS_EX_TRANSPARENT;
            assert_eq!(flags&required,required);assert_eq!(GetAncestor(hwnd,GA_ROOT),hwnd);
            assert_ne!(IsWindowVisible(hwnd),0);assert_ne!(GetForegroundWindow(),hwnd,"接收窗不得搶焦");
            let _=before;
        }
        let keyboard=raw_registration(hwnd,6,true);
        let mouse=raw_registration(hwnd,2,true);
        let verified=registered_raw_target(hwnd,6)&&registered_raw_target(hwnd,2);
        let removed_keyboard=raw_registration(hwnd,6,false);
        let removed_mouse=raw_registration(hwnd,2,false);
        let cleared=!registered_raw_target(hwnd,6)&&!registered_raw_target(hwnd,2);
        unsafe{DestroyWindow(hwnd);}
        assert!(keyboard&&mouse&&verified&&removed_keyboard&&removed_mouse&&cleared,"背景鍵鼠註冊或解除註冊失敗");
    }

    #[test]
    fn hid_usage_maps_letters_digits_modifiers_and_numpad() {
        assert_eq!(hid_usage_to_vk(0x04), Some(0x41)); // 字母 A
        assert_eq!(hid_usage_to_vk(0x1D), Some(0x5A)); // 字母 Z
        assert_eq!(hid_usage_to_vk(0x1E), Some(0x31)); // 數字 1
        assert_eq!(hid_usage_to_vk(0x27), Some(0x30)); // 數字 0
        assert_eq!(hid_usage_to_vk(0x28), Some(0x0D)); // Enter（確認鍵）
        assert_eq!(hid_usage_to_vk(0x29), Some(0x1B)); // Esc（退出鍵）
        assert_eq!(hid_usage_to_vk(0x2C), Some(0x20)); // Space（空白鍵）
        assert_eq!(hid_usage_to_vk(0x58), Some(0x10D)); // 數字鍵盤 Enter
        assert_eq!(hid_usage_to_vk(0xE0), Some(0xA2)); // 左側 Ctrl
        assert_eq!(hid_usage_to_vk(0xE3), Some(0x5B)); // 左側 Command
        assert_eq!(hid_usage_to_vk(0xE7), Some(0x5C)); // 右側 Command
        assert_eq!(hid_usage_to_vk(0x00), None);
        assert_eq!(hid_usage_to_vk(0x01), None);
    }

    #[test]
    fn dedup_suppresses_parallel_hid_and_cgtap_events_without_blocking_fast_repress() {
        let mut dedup = KeyDeduplicator::new();
        let t0 = Instant::now();

        // 按下按鍵：HID 先送達，CGEventTap 於 2ms 後送達，只保留一次非重複 KeyDown
        assert_eq!(dedup.on_key_down(0x41, KeySource::Hid, t0), Some(false));
        assert_eq!(
            dedup.on_key_down(0x41, KeySource::Primary, t0 + Duration::from_millis(2)),
            None
        );

        // 持續按住按鍵時，原來源的重複事件仍須回報 repeat=true
        assert_eq!(
            dedup.on_key_down(0x41, KeySource::Hid, t0 + Duration::from_millis(350)),
            Some(true)
        );

        // 放開按鍵：HID 的 KeyUp 只發送一次，後續 CGEventTap 的 KeyUp 會被忽略
        assert!(dedup.on_key_up(0x41, KeySource::Hid));
        assert!(!dedup.on_key_up(0x41, KeySource::Primary));

        // 極短按壓競態：HID 在 5ms 內完成按放，延遲至 +10ms 的 CGEventTap 按下事件須忽略
        let t1 = t0 + Duration::from_millis(500);
        assert_eq!(dedup.on_key_down(0x42, KeySource::Hid, t1), Some(false));
        assert!(dedup.on_key_up(0x42, KeySource::Hid));
        assert_eq!(
            dedup.on_key_down(0x42, KeySource::Primary, t1 + Duration::from_millis(10)),
            None
        );

        // 同一來源連續快速敲兩次（相隔 20ms）絕不能被阻擋
        let t2 = t1 + Duration::from_millis(200);
        assert_eq!(dedup.on_key_down(0x43, KeySource::Hid, t2), Some(false));
        assert!(dedup.on_key_up(0x43, KeySource::Hid));
        assert_eq!(
            dedup.on_key_down(0x43, KeySource::Hid, t2 + Duration::from_millis(20)),
            Some(false)
        );
    }
}
