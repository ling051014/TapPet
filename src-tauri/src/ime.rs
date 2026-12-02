//! Windows 自動注音偵測。只查詢輸入法身分、模式與工作列指示器，
//! 不讀取輸入內容、不注入 DLL、不切換系統輸入法。
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};
use windows::Win32::Foundation::HWND;
use windows::core::GUID;
use windows::Win32::UI::TextServices::{
    ITfInputProcessorProfileMgr, CLSID_TF_InputProcessorProfiles,
    TF_INPUTPROCESSORPROFILE, TF_IPP_FLAG_ENABLED, TF_IPP_FLAG_SUBSTITUTEDBYINPUTPROCESSOR,
    TF_PROFILETYPE_INPUTPROCESSOR, TF_PROFILETYPE_KEYBOARDLAYOUT, GUID_TFCAT_TIP_KEYBOARD,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER,
    COINIT_MULTITHREADED,
};
use windows::Win32::UI::Accessibility::{
    CUIAutomation, IUIAutomation, IUIAutomationElement, TreeScope_Descendants,
};
use windows_sys::Win32::UI::Input::Ime::{ImmGetDefaultIMEWnd, ImmGetDescriptionW};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::GetKeyboardLayout;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    FindWindowW, GetForegroundWindow, GetGUIThreadInfo, GetWindowThreadProcessId,
    SendMessageTimeoutW, GUITHREADINFO, SMTO_ABORTIFHUNG,
};

const POLL_INTERVAL: Duration = Duration::from_millis(100);
const MAX_SAMPLE_AGE: Duration = Duration::from_millis(220);
const MAX_TRAY_AGE: Duration = Duration::from_millis(800);
const TW_LANG: usize = 0x0404;
const MS_BOPOMOFO_LEGACY: usize = 0xe020_0404;
const BOPOMOFO_CLSID: GUID = GUID::from_u128(0xb115690a_ea02_48d5_a231_e3578d2fdf80);
const BOPOMOFO_PROFILE: GUID = GUID::from_u128(0xb2f9c502_1742_11d4_9790_0080c882687e);
const WM_IME_CONTROL: u32 = 0x0283;
const IMC_GETCONVERSIONMODE: usize = 0x0001;
const IMC_GETOPENSTATUS: usize = 0x0005;
const IME_CMODE_NATIVE: usize = 0x0001;

// 只存在記憶體。用整數保存視窗識別，避免跨執行緒傳遞 COM 或 HWND 指標。
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Context {
    foreground: usize,
    focus: usize,
    thread: u32,
    layout: usize,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Profile { Bopomofo, Other, Unknown }

#[derive(Clone, Copy, Debug)]
struct Sample {
    context: Context,
    mode: Option<bool>,
    measured: Instant,
}

static SAMPLE: Mutex<Option<Sample>> = Mutex::new(None);
static MONITOR: OnceLock<thread::Thread> = OnceLock::new();
static TRAY_MONITOR: OnceLock<thread::Thread> = OnceLock::new();
#[derive(Clone, Copy)]
struct ProfileHint { layout: usize, profile: Profile, sole_bopomofo: bool, measured: Instant }
#[derive(Clone, Copy)]
struct TraySample { context: Context, state: TrayState, measured: Instant }
static PROFILE_HINT: Mutex<Option<ProfileHint>> = Mutex::new(None);
static TRAY_SAMPLE: Mutex<Option<TraySample>> = Mutex::new(None);

fn context() -> Option<Context> {
    unsafe {
        let foreground = GetForegroundWindow();
        if foreground.is_null() { return None; }
        let foreground_thread = GetWindowThreadProcessId(foreground, std::ptr::null_mut());
        if foreground_thread == 0 { return None; }
        let mut info: GUITHREADINFO = std::mem::zeroed();
        info.cbSize = std::mem::size_of::<GUITHREADINFO>() as u32;
        let focus = if GetGUIThreadInfo(foreground_thread, &mut info) != 0 && !info.hwndFocus.is_null() {
            info.hwndFocus
        } else { foreground };
        let focus_thread = GetWindowThreadProcessId(focus, std::ptr::null_mut());
        let thread = if focus_thread != 0 { focus_thread } else { foreground_thread };
        let layout = GetKeyboardLayout(thread) as usize;
        if layout == 0 { return None; }
        Some(Context { foreground: foreground as usize, focus: focus as usize, thread, layout })
    }
}

fn profile_name(text: &str) -> Profile {
    let s = text.trim().to_lowercase();
    if s.contains("bopomofo") || s.contains("注音") || s.contains("zhuyin") ||
        s.contains("phonetic") || s == "注" || s == "ㄅ" || s.starts_with("ㄅ ") || s.starts_with("ㄅ（") || s.starts_with("ㄅ(") {
        Profile::Bopomofo
    } else if matches!(s.as_str(), "倉" | "速") || ["changjie", "cangjie", "倉頡", "\u{4ed3}\u{9889}", "速成", "microsoft quick", "pinyin", "拼音", "wubi", "五筆", "五\u{7b14}", "行列", "嘸蝦米"].iter().any(|x| s.contains(x)) {
        Profile::Other
    } else { Profile::Unknown }
}

fn layout_profile(layout: usize, description: &str) -> Profile {
    if layout & 0xffff != TW_LANG { return Profile::Other; }
    // 現代 TSF HKL 可能是動態配置碼；不把所有 0404 或空白描述都當成注音。
    if layout & 0xffff_ffff == MS_BOPOMOFO_LEGACY { return Profile::Bopomofo; }
    profile_name(description)
}

fn active_profile(c: Context) -> Profile {
    unsafe {
        let mut buf = [0u16; 128];
        let n = ImmGetDescriptionW(c.layout as _, buf.as_mut_ptr(), buf.len() as u32);
        layout_profile(c.layout, &String::from_utf16_lossy(&buf[..(n as usize).min(buf.len())]))
    }
}

// 查詢的是「目前模式」，不是「點一下切換至另一模式」的操作提示。
// 只接受明確狀態字串；未知文字不猜測。
fn indicator_mode(name: &str) -> Option<bool> {
    let s = name.trim().to_lowercase();
    let s = s.trim_matches(|c: char| matches!(c, ':' | '：' | '.' | '。'));
    if matches!(s, "中" | "中文" | "中文模式" | "中文輸入" | "中文輸入模式" | "chinese" | "chinese mode" | "chinese input mode") ||
        ["中 (", "中（", "中(", "中，", "中,", "中文模式，", "中文模式,", "中文輸入模式，", "中文輸入模式,", "中文模式 (", "中文模式（", "中文輸入模式 (", "中文輸入模式（", "chinese mode (", "chinese input mode (", "目前模式：中文", "目前為中文模式", "current mode: chinese"].iter().any(|p| s.starts_with(p)) {
        Some(true)
    } else if matches!(s, "英" | "英文" | "英文模式" | "英數" | "英數模式" | "英文輸入" | "英文輸入模式" | "english" | "english mode" | "english input mode" | "alphanumeric mode") ||
        ["英 (", "英（", "英(", "英，", "英,", "英文模式，", "英文模式,", "英數模式，", "英數模式,", "英文輸入模式，", "英文輸入模式,", "英文模式 (", "英文模式（", "英數模式 (", "英數模式（", "英文輸入模式 (", "英文輸入模式（", "english mode (", "english input mode (", "目前模式：英文", "目前為英文模式", "current mode: english"].iter().any(|p| s.starts_with(p)) {
        Some(false)
    } else { None }
}

#[derive(Clone, Copy, Debug, Default)]
struct TrayState {
    bopomofo: bool,
    other_ime: bool,
    chinese: bool,
    english: bool,
}

impl TrayState {
    fn add(&mut self, name: &str, help: &str) {
        for text in [name, help] {
            match profile_name(text) {
                Profile::Bopomofo => self.bopomofo = true,
                Profile::Other => self.other_ime = true,
                Profile::Unknown => {}
            }
        }
        // HelpText 可能描述下一個動作，不能拿來判斷中英狀態。
        match indicator_mode(name) {
            Some(true) => self.chinese = true,
            Some(false) => self.english = true,
            None => {}
        }
    }
    fn mode(self) -> Option<bool> {
        match (self.chinese, self.english) {
            (true, false) => Some(true),
            (false, true) => Some(false),
            _ => None,
        }
    }
}

fn resolve(profile: Profile, tray: TrayState, imm: Option<bool>) -> Option<bool> {
    if profile == Profile::Other { return Some(false); }
    // 工作列可能顯示其他繁中輸入法，例如倉頡；不可僅因為「中」就使用大千注音。
    if profile == Profile::Unknown && tray.other_ime && !tray.bopomofo { return Some(false); }
    let is_bopomofo = profile == Profile::Bopomofo || (tray.bopomofo && !tray.other_ime);
    if !is_bopomofo { return None; }
    // 避免其他輸入法的工作列資訊污染已確認的注音設定檔。
    if tray.other_ime { return imm; }
    tray.mode().or(imm)
}

fn resolve_with_hint(profile: Profile, tray: TrayState, imm: Option<bool>, sole_bopomofo: bool) -> Option<bool> {
    let result = resolve(profile, tray, imm);
    if result.is_some() { return result; }
    // 現代 TSF 可能沒有獨立 HKL。只有繁中唯一啟用的鍵盤文字服務確為微軟注音，
    // 且實際模式查詢有回應，才採用該模式；不把 0404 直接當作注音。
    if profile == Profile::Unknown && sole_bopomofo && !tray.other_ime {
        return tray.mode().or(imm);
    }
    None
}

fn tsf_hint(layout: usize, mgr: &ITfInputProcessorProfileMgr) -> (Profile, bool) {
    unsafe {
        let Ok(items) = mgr.EnumProfiles(TW_LANG as u16) else { return (Profile::Unknown, false); };
        let mut exact_bopo = false;
        let mut exact_other = false;
        let mut plain_match = false;
        let mut bopo_enabled = false;
        let mut other_enabled = false;
        for _ in 0..128 {
            let mut p = [TF_INPUTPROCESSORPROFILE::default()];
            let mut fetched = 0;
            if items.Next(&mut p, &mut fetched).is_err() || fetched == 0 { break; }
            let p = p[0];
            if p.dwFlags & TF_IPP_FLAG_ENABLED == 0 { continue; }
            let same = |h: usize| h != 0 && (h as u32) == (layout as u32);
            if p.dwProfileType == TF_PROFILETYPE_KEYBOARDLAYOUT {
                if same(p.hkl.0 as usize) && p.dwFlags & TF_IPP_FLAG_SUBSTITUTEDBYINPUTPROCESSOR == 0 {
                    plain_match = true;
                }
                continue;
            }
            if p.dwProfileType != TF_PROFILETYPE_INPUTPROCESSOR || p.catid != GUID_TFCAT_TIP_KEYBOARD { continue; }
            let bopo = p.clsid == BOPOMOFO_CLSID && p.guidProfile == BOPOMOFO_PROFILE;
            let matches = same(p.hklSubstitute.0 as usize) || same(p.hkl.0 as usize);
            if bopo { bopo_enabled = true; exact_bopo |= matches; }
            else { other_enabled = true; exact_other |= matches; }
        }
        let profile = match (exact_bopo, exact_other, plain_match) {
            (true,false,false) => Profile::Bopomofo,
            (false,true,false) => Profile::Other,
            _ => Profile::Unknown,
        };
        // 其他文字服務或明確一般鍵盤不能被誤判為注音。
        (profile, bopo_enabled && !other_enabled && !plain_match)
    }
}

fn profile_evidence(c: Context) -> (Profile, bool) {
    let direct = active_profile(c);
    if direct != Profile::Unknown { return (direct, false); }
    if let Ok(slot) = PROFILE_HINT.lock() {
        if let Some(hint) = *slot {
            if hint.layout == c.layout && hint.measured.elapsed() <= Duration::from_secs(3) {
                return (hint.profile, hint.sole_bopomofo);
            }
        }
    }
    (Profile::Unknown, false)
}

fn tray_evidence(c: Context) -> TrayState {
    if let Ok(slot) = TRAY_SAMPLE.lock() {
        if let Some(sample) = *slot {
            if sample.context == c && sample.measured.elapsed() <= MAX_TRAY_AGE { return sample.state; }
        }
    }
    TrayState::default()
}

fn measure_mode(c: Context) -> Option<bool> {
    if c.layout & 0xffff != TW_LANG { return Some(false); }
    let (profile, sole) = profile_evidence(c);
    if profile == Profile::Other { return Some(false); }
    let tray = tray_evidence(c);
    let native = if profile == Profile::Bopomofo || tray.bopomofo || sole { imm_mode(c) } else { None };
    resolve_with_hint(profile, tray, native, sole)
}

fn imm_mode(c: Context) -> Option<bool> {
    unsafe {
        let ime = ImmGetDefaultIMEWnd(c.focus as _);
        let ime = if ime.is_null() { ImmGetDefaultIMEWnd(c.foreground as _) } else { ime };
        if ime.is_null() { return None; }
        let query = |command| -> Option<usize> {
            let mut value = 0usize;
            let ok = SendMessageTimeoutW(ime, WM_IME_CONTROL, command, 0, SMTO_ABORTIFHUNG, 15, &mut value);
            if ok == 0 { None } else { Some(value) }
        };
        let open = query(IMC_GETOPENSTATUS)?;
        if open == 0 { return Some(false); }
        // IME 開啟不代表中文模式；必須另外讀取 Native/Alphanumeric 轉換旗標。
        Some(query(IMC_GETCONVERSIONMODE)? & IME_CMODE_NATIVE != 0)
    }
}

struct TrayReader {
    automation: IUIAutomation,
    elements: Vec<IUIAutomationElement>,
    last_scan: Option<Instant>,
    layout: usize,
}

impl TrayReader {
    fn new() -> Option<Self> {
        let automation = unsafe { CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER).ok()? };
        Some(Self { automation, elements: Vec::new(), last_scan: None, layout: 0 })
    }

    fn refresh(&mut self, layout: usize) {
        self.elements.clear();
        self.last_scan = Some(Instant::now());
        self.layout = layout;
        unsafe {
            // 僅從 Windows Explorer 工作列根節點讀取系統匣指示器，不查詢前景程式的文字欄位。
            let class: Vec<u16> = "Shell_TrayWnd".encode_utf16().chain(Some(0)).collect();
            let hwnd = FindWindowW(class.as_ptr(), std::ptr::null());
            if hwnd.is_null() { return; }
            let Ok(root) = self.automation.ElementFromHandle(HWND(hwnd)) else { return; };
            let Ok(condition) = self.automation.RawViewCondition() else { return; };
            let Ok(items) = root.FindAll(TreeScope_Descendants, &condition) else { return; };
            let len = items.Length().unwrap_or(0).clamp(0, 800);
            for i in 0..len {
                let Ok(item) = items.GetElement(i) else { continue; };
                if item.CurrentIsOffscreen().map(|v|v.as_bool()).unwrap_or(true) { continue; }
                let name = item.CurrentName().map(|x|x.to_string()).unwrap_or_default();
                let help = item.CurrentHelpText().map(|x|x.to_string()).unwrap_or_default();
                let id = item.CurrentAutomationId().map(|x| x.to_string()).unwrap_or_default().to_lowercase();
                let class = item.CurrentClassName().map(|x| x.to_string()).unwrap_or_default().to_lowercase();
                let meta = format!("{id} {class}");
                let known = profile_name(&name)!=Profile::Unknown || profile_name(&help)!=Profile::Unknown || indicator_mode(&name).is_some();
                if known || ["systemtrayicon", "inputindicator", "languagebar", "imeindicator", "imemode", "inputmode", "traybutton", "inputswitch", "languageindicator", "languagebutton"].iter().any(|s| meta.contains(s)) {
                    self.elements.push(item);
                }
            }
        }
    }

    fn read(&mut self, layout: usize) -> TrayState {
        if self.layout != layout || self.last_scan.map_or(true, |t| t.elapsed() > Duration::from_secs(2)) {
            self.refresh(layout);
        }
        let mut result = TrayState::default();
        unsafe {
            for item in &self.elements {
                if item.CurrentIsOffscreen().map(|v| v.as_bool()).unwrap_or(true) { continue; }
                let name = item.CurrentName().map(|x| x.to_string()).unwrap_or_default();
                let help = item.CurrentHelpText().map(|x| x.to_string()).unwrap_or_default();
                result.add(&name, &help);
            }
        }
        result
    }
}

pub(crate) fn request_refresh() {
    if let Some(worker) = MONITOR.get() { worker.unpark(); }
    if let Some(worker) = TRAY_MONITOR.get() { worker.unpark(); }
}

pub(crate) fn invalidate_mode() {
    if let Ok(mut slot) = SAMPLE.lock() { *slot = None; }
    if let Ok(mut slot) = TRAY_SAMPLE.lock() { *slot = None; }
    request_refresh();
}

pub(crate) fn start_monitor() {
    static START: OnceLock<()> = OnceLock::new();
    START.get_or_init(|| {
        // UI Automation 的跨行程查詢可能很慢，不能阻塞原生 IME/TSF 取樣或按鍵派送。
        thread::spawn(|| {
            let _ = TRAY_MONITOR.set(thread::current());
            let initialized = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() };
            let mut tray = if initialized { TrayReader::new() } else { None };
            loop {
                if crate::input_hook::ime_monitor_suspended() {
                    if let Ok(mut slot) = TRAY_SAMPLE.lock() { *slot = None; }
                } else if let Some(c) = context() {
                    if c.layout & 0xffff == TW_LANG {
                        let state = tray.as_mut().map(|r| r.read(c.layout)).unwrap_or_default();
                        if context() == Some(c) && !crate::input_hook::ime_monitor_suspended() {
                            if let Ok(mut slot) = TRAY_SAMPLE.lock() {
                                *slot = Some(TraySample { context:c, state, measured:Instant::now() });
                            }
                        }
                    } else if let Ok(mut slot) = TRAY_SAMPLE.lock() { *slot = None; }
                }
                thread::park_timeout(Duration::from_millis(180));
            }
        });
        thread::spawn(|| {
            let _ = MONITOR.set(thread::current());
            let initialized = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() };
            let mgr: Option<ITfInputProcessorProfileMgr> = if initialized {
                unsafe { CoCreateInstance(&CLSID_TF_InputProcessorProfiles, None, CLSCTX_INPROC_SERVER).ok() }
            } else { None };
            let mut last_hint: Option<(usize, Instant)> = None;
            loop {
                if crate::input_hook::ime_monitor_suspended() {
                    if let Ok(mut slot) = SAMPLE.lock() { *slot = None; }
                    thread::park_timeout(POLL_INTERVAL); continue;
                }
                let current = context();
                if let Some(c) = current {
                    if c.layout & 0xffff == TW_LANG && last_hint.map_or(true, |(h,t)| h != c.layout || t.elapsed() > Duration::from_secs(2)) {
                        let (profile, sole_bopomofo) = mgr.as_ref().map(|m| tsf_hint(c.layout,m)).unwrap_or((Profile::Unknown,false));
                        last_hint = Some((c.layout,Instant::now()));
                        if let Ok(mut slot) = PROFILE_HINT.lock() {
                            *slot=Some(ProfileHint {layout:c.layout,profile,sole_bopomofo,measured:Instant::now()});
                        }
                    }
                }
                let sample = current.and_then(|c| {
                    let mode = measure_mode(c);
                    if context()!=Some(c) || crate::input_hook::ime_monitor_suspended() { None }
                    else { Some(Sample{context:c,mode,measured:Instant::now()}) }
                });
                if let Ok(mut slot) = SAMPLE.lock() { *slot = sample; }
                thread::park_timeout(POLL_INTERVAL);
            }
        });
    });
}

pub(crate) fn current_mode() -> Option<bool> {
    if crate::input_hook::ime_monitor_suspended() { return None; }
    let c = context()?;
    if c.layout & 0xffff != TW_LANG { return Some(false); }
    if let Ok(slot) = SAMPLE.lock() {
        if let Some(sample) = *slot {
            if sample.context == c && sample.measured.elapsed() <= MAX_SAMPLE_AGE && sample.mode.is_some() {
                return sample.mode;
            }
        }
    }
    request_refresh();
    // 焦點或模式切換後不等待 UIA；只有已辨識的文字服務才使用 IMM 查詢。
    let mode=measure_mode(c);
    if context()==Some(c) && !crate::input_hook::ime_monitor_suspended() { mode } else { None }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn distinguishes_input_profile_from_language_and_mode() {
        assert_eq!(layout_profile(0x0409_0409, ""), Profile::Other);
        assert_eq!(layout_profile(MS_BOPOMOFO_LEGACY, ""), Profile::Bopomofo);
        assert_eq!(layout_profile(0xd001_0404, "Microsoft 注音"), Profile::Bopomofo);
        assert_eq!(layout_profile(0xd001_0404, "Microsoft Quick"), Profile::Other);
        assert_eq!(layout_profile(0x0404_0404, ""), Profile::Unknown);
        assert_eq!(profile_name("ㄅ"), Profile::Bopomofo);
        assert_eq!(profile_name("ㄅ Microsoft 注音"), Profile::Bopomofo);
        assert_eq!(profile_name("倉"), Profile::Other);
        assert_eq!(indicator_mode("中（中文模式）"), Some(true));
        assert_eq!(indicator_mode("英 (English mode)"), Some(false));
        assert_eq!(indicator_mode("中文模式"), Some(true));
        assert_eq!(indicator_mode("英文模式"), Some(false));
        assert_eq!(indicator_mode("Chinese Mode"), Some(true));
        assert_eq!(indicator_mode("切換至中文模式"), None);
        assert_eq!(indicator_mode("Switch to English mode"), None);
    }

    #[test]
    fn modern_indicator_overrides_legacy_imm_and_rejects_other_imes() {
        let mut tray = TrayState::default();
        tray.add("ㄅ", "");
        tray.add("中", "切換至英文模式");
        assert_eq!(resolve(Profile::Unknown, tray, Some(false)), Some(true));
        let mut english = TrayState::default();
        english.add("ㄅ", "");
        english.add("英", "切換至中文模式");
        assert_eq!(resolve(Profile::Unknown, english, Some(true)), Some(false));
        let mut other = TrayState::default();
        other.add("Microsoft 倉頡", "");
        other.add("中", "");
        assert_eq!(resolve(Profile::Unknown, other, Some(true)), Some(false));
        assert_eq!(resolve(Profile::Unknown, TrayState::default(), Some(true)), None);
        assert_eq!(resolve(Profile::Bopomofo, TrayState::default(), Some(true)), Some(true));
        assert_eq!(resolve(Profile::Bopomofo, TrayState::default(), Some(false)), Some(false));
        assert_eq!(resolve(Profile::Bopomofo, other, Some(true)), Some(true));
        assert_eq!(resolve_with_hint(Profile::Unknown, TrayState::default(), Some(true), true), Some(true));
        assert_eq!(resolve_with_hint(Profile::Unknown, TrayState::default(), None, true), None);
        assert_eq!(resolve_with_hint(Profile::Unknown, TrayState::default(), Some(true), false), None);
        assert_eq!(resolve_with_hint(Profile::Unknown, other, Some(true), true), Some(false));
        assert_eq!(indicator_mode("中，按一下切換至英文模式"),Some(true));
        assert_eq!(indicator_mode("英，按一下切換至中文模式"),Some(false));
    }

    #[test]
    fn native_queries_do_not_crash_on_ci_desktop() {
        let initialized = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() };
        if initialized {
            if let Some(mut reader) = TrayReader::new() {
                if let Some(c) = context() {
                    let _ = active_profile(c);
                    let _ = reader.read(c.layout);
                    if c.layout & 0xffff == TW_LANG { let _ = imm_mode(c); }
                }
            }
            unsafe { CoUninitialize(); }
        }
    }
}
