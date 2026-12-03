use crate::config::AppSettings;
use crate::input_hook;
use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(windows)]
use std::sync::atomic::AtomicU8;
#[cfg(windows)]
static PROBE_RESULT:AtomicU8=AtomicU8::new(0);
#[cfg(windows)]
static CONFIRMED_PRIVACY:AtomicBool=AtomicBool::new(false);
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

pub fn diagnostic_reason()->&'static str{
    #[cfg(windows)]
    {match PROBE_RESULT.load(Ordering::Relaxed){1=>"disabled",2=>"password",3=>"unavailable",4=>"clear",5=>"locked",_=>"pending"}}
    #[cfg(not(windows))]
    {if input_hook::password_privacy_active(){"protected"}else{"clear"}}
}

// 原生閘門保持 fail-closed；未知焦點不能傳出鍵碼，但不等同確認密碼。
#[derive(Clone,Copy,Debug,PartialEq,Eq,serde::Serialize)]
#[serde(rename_all="camelCase")]
pub(crate) struct PrivacyPresentation{pub blocked:bool,pub close_eyes:bool}
pub(crate) fn current_presentation()->PrivacyPresentation{
    let locked=input_hook::system_locked();
    let blocked=locked||input_hook::password_privacy_active();
    #[cfg(windows)]
    let close_eyes=blocked&&(locked||CONFIRMED_PRIVACY.load(Ordering::SeqCst));
    #[cfg(not(windows))]
    let close_eyes=blocked;
    PrivacyPresentation{blocked,close_eyes}
}
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
enum FocusObservation{Disabled,Locked,Password,Unknown,Clear}
struct FocusGuard{state:PrivacyPresentation,clear_streak:u8}
impl FocusGuard{
    fn new(blocked:bool)->Self{Self{state:PrivacyPresentation{blocked,close_eyes:false},clear_streak:0}}
    fn observe(&mut self,observation:FocusObservation){
        match observation{
            FocusObservation::Disabled=>{
                self.state=PrivacyPresentation{blocked:false,close_eyes:false};self.clear_streak=0;
            }
            FocusObservation::Locked|FocusObservation::Password=>{
                self.state=PrivacyPresentation{blocked:true,close_eyes:true};self.clear_streak=0;
            }
            FocusObservation::Unknown=>{
                // 若之前已確認密碼或鎖屏，未知不得提前解除閉眼。
                self.state.blocked=true;self.clear_streak=0;
            }
            FocusObservation::Clear=>{
                if self.state.blocked{
                    self.clear_streak=self.clear_streak.saturating_add(1);
                    if self.clear_streak>=2{self.state=PrivacyPresentation{blocked:false,close_eyes:false};self.clear_streak=0;}
                }else{self.clear_streak=0;}
            }
        }
    }
}
fn publish(app:&AppHandle,guard:&mut FocusGuard,previous:&mut Option<PrivacyPresentation>){
    if input_hook::system_locked(){
        guard.observe(FocusObservation::Locked);
        #[cfg(windows)]
        PROBE_RESULT.store(5,Ordering::Relaxed);
    }
    #[cfg(windows)]
    CONFIRMED_PRIVACY.store(guard.state.close_eyes,Ordering::SeqCst);
    let blocked=guard.state.blocked;
    if input_hook::password_privacy_active()!=blocked{
        input_hook::set_password_privacy_active(blocked);
        let _=app.emit("tappet-privacy",blocked);
    }
    let presentation=current_presentation();
    if *previous!=Some(presentation){
        *previous=Some(presentation);
        let _=app.emit("tappet-privacy-presentation",presentation);
        if let Ok(data)=serde_json::to_string(&presentation){crate::obs::broadcast("privacy-presentation",&data);}
    }
}
/// 密碼與鎖屏立即閉眼；Windows 未知焦點保持安全待機。
/// 連續兩次確定非密碼才可解除原生閘門。
pub fn start_password_privacy_watcher(app:AppHandle,settings:Arc<Mutex<AppSettings>>,paused_guard:Arc<AtomicBool>){
    std::thread::spawn(move||{
        #[cfg(windows)]
        let mut uia=win_impl::UiaDetector::new();
        #[cfg(windows)]
        let mut last_uia_retry=std::time::Instant::now();
        let mut guard=FocusGuard::new(input_hook::password_privacy_active());
        let mut previous=None;
        let mut last_poll=std::time::SystemTime::now();
        publish(&app,&mut guard,&mut previous);
        loop{
            std::thread::sleep(Duration::from_millis(140));
            let now=std::time::SystemTime::now();
            let resumed=now.duration_since(last_poll).is_ok_and(|d|d>=Duration::from_secs(5));last_poll=now;
            #[cfg(target_os="linux")]
            input_hook::set_linux_keyboard_guard(settings.lock().map(|s|s.privacy_password_guard).unwrap_or(true));
            if input_hook::system_locked(){
                guard.observe(FocusObservation::Locked);publish(&app,&mut guard,&mut previous);continue;
            }
            // 原生解鎖可能先關閉閘門；必須接手保護而非直接解除。
            if input_hook::password_privacy_active()&&!guard.state.blocked{
                guard.observe(FocusObservation::Unknown);publish(&app,&mut guard,&mut previous);
            }
            let enabled=!paused_guard.load(Ordering::Relaxed)&&settings.lock().map(|s|s.privacy_password_guard).unwrap_or(true);
            if !enabled{
                #[cfg(windows)]
                PROBE_RESULT.store(1,Ordering::Relaxed);
                guard.observe(FocusObservation::Disabled);publish(&app,&mut guard,&mut previous);continue;
            }
            #[cfg(any(windows,target_os="macos"))]
            if resumed{
                #[cfg(windows)]
                PROBE_RESULT.store(0,Ordering::Relaxed);
                guard.observe(FocusObservation::Unknown);publish(&app,&mut guard,&mut previous);
            }
            #[cfg(not(any(windows,target_os="macos")))]
            let _=resumed;
            #[cfg(windows)]
            let observation={
                if uia.is_none()&&last_uia_retry.elapsed()>=Duration::from_secs(5){last_uia_retry=std::time::Instant::now();uia=win_impl::UiaDetector::new();}
                let result=win_impl::is_focused_password_field(uia.as_ref());
                PROBE_RESULT.store(match result{Some(true)=>2,None=>3,Some(false)=>4},Ordering::Relaxed);
                match result{Some(true)=>FocusObservation::Password,Some(false)=>FocusObservation::Clear,None=>FocusObservation::Unknown}
            };
            #[cfg(target_os="macos")]
            let observation=if mac_impl::is_focused_password_field(){FocusObservation::Password}else{FocusObservation::Clear};
            #[cfg(all(not(windows),not(target_os="macos")))]
            let observation=FocusObservation::Clear;
            guard.observe(observation);
            publish(&app,&mut guard,&mut previous);
        }
    });
}
#[cfg(test)]
mod guard_tests{
    use super::*;
    fn check(g:&FocusGuard,blocked:bool,close_eyes:bool){assert_eq!(g.state,PrivacyPresentation{blocked,close_eyes});}
    #[test]
    fn unknown_focus_keeps_keys_private_without_closing_eyes(){
        let mut g=FocusGuard::new(false);
        for _ in 0..30{g.observe(FocusObservation::Unknown);check(&g,true,false);}
        g.observe(FocusObservation::Clear);check(&g,true,false);
        g.observe(FocusObservation::Unknown);check(&g,true,false);
        g.observe(FocusObservation::Clear);g.observe(FocusObservation::Clear);check(&g,false,false);
    }
    #[test]
    fn confirmed_password_survives_unknown_and_one_clear(){
        let mut g=FocusGuard::new(false);g.observe(FocusObservation::Unknown);g.observe(FocusObservation::Password);check(&g,true,true);
        g.observe(FocusObservation::Unknown);check(&g,true,true);
        g.observe(FocusObservation::Clear);check(&g,true,true);
        g.observe(FocusObservation::Password);g.observe(FocusObservation::Clear);check(&g,true,true);
        g.observe(FocusObservation::Clear);check(&g,false,false);
    }
    #[test]
    fn lock_unlock_startup_and_disable(){
        let mut g=FocusGuard::new(true);check(&g,true,false);
        g.observe(FocusObservation::Locked);check(&g,true,true);
        g.observe(FocusObservation::Unknown);g.observe(FocusObservation::Clear);check(&g,true,true);
        g.observe(FocusObservation::Clear);check(&g,false,false);
        g.observe(FocusObservation::Unknown);g.observe(FocusObservation::Disabled);check(&g,false,false);
        g.observe(FocusObservation::Locked);check(&g,true,true);
    }
}

#[cfg(windows)]
mod win_impl {
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER,
        COINIT_MULTITHREADED,
    };
    use windows::core::Interface;
    use windows::Win32::UI::Accessibility::{CUIAutomation8, CUIAutomation, IUIAutomation, IUIAutomation2};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetForegroundWindow, GetGUIThreadInfo, GetWindowLongPtrW, GetWindowThreadProcessId,
        GUITHREADINFO, GWL_STYLE,
    };

    const ES_PASSWORD: isize = 0x0020;
    fn native_edit_password(class_name:&str,style:isize)->bool{
        // ES_PASSWORD 是 Edit 專屬低位元，不可套用任意 Unity / 遊戲自訂視窗樣式。
        let lower=class_name.to_ascii_lowercase();
        (lower=="edit"||lower.starts_with("richedit")||lower.starts_with("windowsforms10.edit."))&&(style&ES_PASSWORD)!=0
    }
    #[cfg(test)]
    #[test]
    fn password_style_is_not_generic_window_style(){
        assert!(native_edit_password("Edit",ES_PASSWORD));assert!(native_edit_password("WindowsForms10.EDIT.app.0.123",ES_PASSWORD));
        assert!(!native_edit_password("UnityWndClass",ES_PASSWORD));assert!(!native_edit_password("Edit",0));
    }

    pub struct UiaDetector {
        uia: Option<IUIAutomation>,
        com_inited: bool,
    }

    impl UiaDetector {
        pub fn new() -> Option<Self> {
            unsafe {
                let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
                let com_inited = hr.is_ok();
                let automation: windows::core::Result<IUIAutomation> = CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER).or_else(|_|CoCreateInstance(&CUIAutomation,None,CLSCTX_INPROC_SERVER));
                match automation {
                    Ok(uia)=>{
                        if let Ok(v2)=uia.cast::<IUIAutomation2>(){let _=v2.SetConnectionTimeout(400);let _=v2.SetTransactionTimeout(600);}
                        Some(Self{uia:Some(uia),com_inited})
                    },
                    Err(_)=>{if com_inited{CoUninitialize();}None}
                }
            }
        }

        pub fn focused_is_password(&self) -> Option<bool> {
            unsafe {let uia=self.uia.as_ref()?;let el=uia.GetFocusedElement().ok()?;el.CurrentIsPassword().ok().map(|b|b.as_bool())}
        }
    }

    impl Drop for UiaDetector {
        fn drop(&mut self) {
            // 先釋放 UI Automation 的 COM 介面，再解除執行緒 COM 初始化。
            drop(self.uia.take());
            if self.com_inited {
                unsafe {
                    CoUninitialize();
                }
            }
        }
    }

    fn classic_win32_is_password() -> bool {
        unsafe {
            let fg = GetForegroundWindow();
            if fg.is_null() {
                return false;
            }
            let tid = GetWindowThreadProcessId(fg, std::ptr::null_mut());
            if tid == 0 {
                return false;
            }
            let mut info: GUITHREADINFO = std::mem::zeroed();
            info.cbSize = std::mem::size_of::<GUITHREADINFO>() as u32;
            if GetGUIThreadInfo(tid, &mut info) == 0 || info.hwndFocus.is_null() {
                return false;
            }
            let mut class_buf=[0u16;128];let len=GetClassNameW(info.hwndFocus,class_buf.as_mut_ptr(),class_buf.len() as i32);
            if len<=0{return false;}
            let class_name=String::from_utf16_lossy(&class_buf[..len as usize]);
            let style = GetWindowLongPtrW(info.hwndFocus, GWL_STYLE);
            native_edit_password(&class_name,style)
        }
    }

    pub fn is_focused_password_field(uia: Option<&UiaDetector>) -> Option<bool> {
        let foreground=unsafe{GetForegroundWindow()};
        if foreground.is_null(){return None;}
        if classic_win32_is_password(){return Some(true);}
        let result=uia.and_then(|det|det.focused_is_password());
        // 前景已切換時，不採用過期的非密碼判斷。
        if unsafe{GetForegroundWindow()}!=foreground&&result!=Some(true){None}else{result}
    }
}

#[cfg(target_os = "macos")]
mod mac_impl {
    use std::ffi::c_void;

    const K_CF_STRING_ENCODING_UTF8: u32 = 0x0800_0100;

    #[link(name = "Carbon", kind = "framework")]
    extern "C" {
        fn IsSecureEventInputEnabled() -> u8;
    }

    #[link(name = "ApplicationServices", kind = "framework")]
    extern "C" {
        fn AXIsProcessTrusted() -> bool;
        fn AXUIElementCreateSystemWide() -> *mut c_void;
        fn AXUIElementSetMessagingTimeout(element:*mut c_void,timeout:f32)->i32;
        fn AXUIElementCopyAttributeValue(
            element: *mut c_void,
            attribute: *const c_void,
            value: *mut *mut c_void,
        ) -> i32;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFRelease(cf: *const c_void);
        fn CFStringCreateWithBytes(
            alloc: *const c_void,
            bytes: *const u8,
            num_bytes: isize,
            encoding: u32,
            is_external_rep: u8,
        ) -> *mut c_void;
        fn CFGetTypeID(cf: *const c_void) -> usize;
        fn CFStringGetTypeID() -> usize;
        fn CFEqual(cf1: *const c_void, cf2: *const c_void) -> u8;
    }

    unsafe fn make_cf_string(s: &str) -> *mut c_void {
        CFStringCreateWithBytes(
            std::ptr::null(),
            s.as_ptr(),
            s.len() as isize,
            K_CF_STRING_ENCODING_UTF8,
            0,
        )
    }

    unsafe fn ax_focused_is_secure_text_field() -> bool {
        if !AXIsProcessTrusted() {
            return false;
        }
        let sys_wide = AXUIElementCreateSystemWide();
        if sys_wide.is_null() {
            return false;
        }
        // Accessibility 服務不回應時避免每 140ms 探針卡住背景監控。
        let _=AXUIElementSetMessagingTimeout(sys_wide,0.08);
        let attr_focused = make_cf_string("AXFocusedUIElement");
        let attr_subrole = make_cf_string("AXSubrole");
        let secure_subrole = make_cf_string("AXSecureTextField");

        let mut is_secure = false;
        if !attr_focused.is_null() && !attr_subrole.is_null() && !secure_subrole.is_null() {
            let mut focused: *mut c_void = std::ptr::null_mut();
            let err1 = AXUIElementCopyAttributeValue(sys_wide, attr_focused, &mut focused);
            if err1 == 0 && !focused.is_null() {
                let _=AXUIElementSetMessagingTimeout(focused,0.08);
                let mut subrole: *mut c_void = std::ptr::null_mut();
                let err2 = AXUIElementCopyAttributeValue(focused, attr_subrole, &mut subrole);
                if err2 == 0 && !subrole.is_null() {
                    if CFGetTypeID(subrole) == CFStringGetTypeID()
                        && CFEqual(subrole, secure_subrole) != 0
                    {
                        is_secure = true;
                    }
                    CFRelease(subrole);
                }
                CFRelease(focused);
            }
        }

        if !secure_subrole.is_null() {
            CFRelease(secure_subrole);
        }
        if !attr_subrole.is_null() {
            CFRelease(attr_subrole);
        }
        if !attr_focused.is_null() {
            CFRelease(attr_focused);
        }
        CFRelease(sys_wide);
        is_secure
    }

    pub fn is_focused_password_field() -> bool {
        unsafe {
            if IsSecureEventInputEnabled() != 0 {
                return true;
            }
            ax_focused_is_secure_text_field()
        }
    }
}

#[cfg(test)]
mod tests {
    #[cfg(windows)]
    #[test]
    fn windows_password_detector_initializes_and_probes_safely() {
        let det = super::win_impl::UiaDetector::new();
        assert!(det.is_some(), "CUIAutomation COM object should initialize cleanly on Windows");
        let _ = super::win_impl::is_focused_password_field(det.as_ref());
    }
}
