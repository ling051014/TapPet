use crate::config::AppSettings;
use crate::input_hook;
use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(windows)]
use std::sync::atomic::AtomicU8;
#[cfg(windows)]
static PROBE_RESULT:AtomicU8=AtomicU8::new(0);
pub fn diagnostic_reason()->&'static str{
    #[cfg(windows)]
    {match PROBE_RESULT.load(Ordering::Relaxed){1=>"disabled",2=>"password",3=>"unavailable",4=>"clear",5=>"locked",_=>"pending"}}
    #[cfg(not(windows))]
    {if input_hook::password_privacy_active(){"protected"}else{"clear"}}
}
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

/// 啟動輕量背景監控，偵測作業系統焦點是否位於
/// 密碼欄位（Windows UI Automation 的 `IsPassword`、Win32 的 `ES_PASSWORD`；macOS 原生的
/// `IsSecureEventInputEnabled` 與 `AXSecureTextField`）；若是，立即阻止在
/// `input_hook` 轉送按鍵內容，並通知前端讓貓咪閉眼或讓大肥魚遮眼
pub fn start_password_privacy_watcher(
    app: AppHandle,
    settings: Arc<Mutex<AppSettings>>,
    paused_guard: Arc<AtomicBool>,
) {
    std::thread::spawn(move || {
        #[cfg(windows)]
        let mut uia = win_impl::UiaDetector::new();
        #[cfg(windows)]
        let mut last_uia_retry=std::time::Instant::now();

        let mut active = input_hook::password_privacy_active();
        let mut clear_streak: u8 = 0;
        let mut last_poll=std::time::SystemTime::now();

        loop {
            std::thread::sleep(Duration::from_millis(140));
            let now=std::time::SystemTime::now();let resumed=now.duration_since(last_poll).is_ok_and(|d|d>=Duration::from_secs(5));last_poll=now;

            #[cfg(target_os="linux")]
            input_hook::set_linux_keyboard_guard(settings.lock().map(|s|s.privacy_password_guard).unwrap_or(true));
            // 鎖定期間保護獨立於密碼欄開關；解鎖後再執行兩次安全檢查。
            if input_hook::system_locked(){#[cfg(windows)] PROBE_RESULT.store(5,Ordering::Relaxed);if !active||!input_hook::password_privacy_active(){active=true;clear_streak=0;input_hook::set_password_privacy_active(true);let _=app.emit("tappet-privacy",true);}continue;}
            if input_hook::password_privacy_active()&&!active{active=true;clear_streak=0;let _=app.emit("tappet-privacy",true);}
            let guard_enabled = !paused_guard.load(Ordering::Relaxed)
                && settings
                    .lock()
                    .map(|s| s.privacy_password_guard)
                    .unwrap_or(true);

            if !guard_enabled {
                #[cfg(windows)] PROBE_RESULT.store(1,Ordering::Relaxed);
                if active {
                    active = false;
                    clear_streak = 0;
                    input_hook::set_password_privacy_active(false);
                    let _ = app.emit("tappet-privacy", false);
                }
                continue;
            }

            // Wake with the guard closed until two fresh negative checks succeed.
            #[cfg(any(windows,target_os="macos"))]
            if resumed{active=true;clear_streak=0;input_hook::set_password_privacy_active(true);let _=app.emit("tappet-privacy",true);}
            #[cfg(not(any(windows,target_os="macos")))]
            let _=resumed;
            #[cfg(windows)]
            let is_pwd = {
                if uia.is_none()&&last_uia_retry.elapsed()>=Duration::from_secs(5){last_uia_retry=std::time::Instant::now();uia=win_impl::UiaDetector::new();}
                // 逾時或無法確認焦點時維持保護；不能把探針失敗當成非密碼欄。
                let result=win_impl::is_focused_password_field(uia.as_ref());
                PROBE_RESULT.store(match result{Some(true)=>2,None=>3,Some(false)=>4},Ordering::Relaxed);
                result.unwrap_or(true)
            };
            #[cfg(target_os = "macos")]
            let is_pwd = mac_impl::is_focused_password_field();
            #[cfg(all(not(windows), not(target_os = "macos")))]
            let is_pwd = false;

            if is_pwd {
                clear_streak = 0;
                if !active {
                    active = true;
                    input_hook::set_password_privacy_active(true);
                    let _ = app.emit("tappet-privacy", true);
                }
            } else if active {
                // 結束隱私模式前先等待兩次檢查（約 280ms），避免登入表單焦點短暫跳動時眼睛反覆開合
                clear_streak = clear_streak.saturating_add(1);
                if clear_streak >= 2 {
                    active = false;
                    clear_streak = 0;
                    input_hook::set_password_privacy_active(false);
                    let _ = app.emit("tappet-privacy", false);
                }
            }
        }
    });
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
        if classic_win32_is_password(){return Some(true);}
        uia.and_then(|det|det.focused_is_password())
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
