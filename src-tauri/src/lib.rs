#![recursion_limit = "256"]

mod cats;
mod config;
mod input_hook;
#[cfg(windows)]
mod input_trace;
mod input_statistics;
#[cfg(windows)]
mod ime;
mod mcp;
mod codex_hooks;
mod privacy;
mod tray;
mod updater;
mod obs;
mod displays;
mod game_detect;
mod power_state;
mod instance;
#[cfg(any(target_os="linux",test))]
mod linux_display;
#[cfg(windows)]
mod win_job;

use cats::{all_cats, cat_exists, cats_path, sanitize_cat_id, CatSkinConfig};
use config::{
    config_path, load_settings, normalize_keyboard_layout, normalize_keyboard_orientation,
    save_settings, set_windows_autostart, AppSettings,
};
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime};
use tauri::{AppHandle, Emitter, Listener, LogicalSize, Manager, PhysicalPosition, Size, State};

pub const BASE_WIDTH: f64 = 420.0;
pub const BASE_HEIGHT: f64 = 440.0;
pub const BASE_WIDTH_108: f64 = 540.0;
pub const BASE_HEIGHT_108: f64 = 456.0;
pub const MIN_WINDOW_WIDTH: f64 = 260.0;
pub const MIN_WINDOW_HEIGHT: f64 = 410.0;

pub fn base_dimensions(layout: &str) -> (f64, f64) {
    if layout == "108" {
        (BASE_WIDTH_108, BASE_HEIGHT_108)
    } else {
        (BASE_WIDTH, BASE_HEIGHT)
    }
}

pub fn window_dimensions(layout: &str, scale: f64) -> (f64, f64) {
    let (bw, bh) = base_dimensions(layout);
    let s = scale.clamp(0.20, 1.50);
    (
        (bw * s).round().max(MIN_WINDOW_WIDTH),
        (bh * s).round().max(MIN_WINDOW_HEIGHT),
    )
}

fn resize_window_anchored_bottom_right(
    win: &tauri::WebviewWindow,
    layout: &str,
    scale: f64,
) -> Option<(i32, i32)> {
    let (new_w, new_h) = window_dimensions(layout, scale);
    let old_pos = win.outer_position().ok();
    let old_size = win.outer_size().ok();
    let sf = win.scale_factor().unwrap_or(1.0);

    let _ = win.set_size(Size::Logical(LogicalSize::new(new_w, new_h)));

    if let (Some(pos), Some(sz)) = (old_pos, old_size) {
        let new_pw = (new_w * sf).round() as i32;
        let new_ph = (new_h * sf).round() as i32;
        let new_x = pos.x + sz.width as i32 - new_pw;
        let new_y = pos.y + sz.height as i32 - new_ph;
        if new_x != pos.x || new_y != pos.y {
            let _ = win.set_position(PhysicalPosition::new(new_x, new_y));
        }
        return Some((new_x, new_y));
    }
    None
}

// 預覽與永久設定分開保存；拖曳時固定原來的右下角座標，避免連續 resize 造成位移累積。
#[derive(Clone, Copy)]
struct ScalePreview { scale: f64, anchor: (i32,i32) }
static SCALE_PREVIEW: Mutex<Option<ScalePreview>> = Mutex::new(None);

fn live_preview_scale() -> Option<f64> {
    SCALE_PREVIEW.lock().ok().and_then(|s|s.as_ref().map(|p|p.scale))
}
pub(crate) fn scale_preview_active() -> bool { live_preview_scale().is_some() }

fn scale_preview_position(anchor:(i32,i32),layout:&str,scale:f64,sf:f64)->(i32,i32) {
    let (w,h)=window_dimensions(layout,scale);
    (anchor.0-(w*sf).round() as i32,anchor.1-(h*sf).round() as i32)
}

#[tauri::command]
fn preview_pet_scale(app:AppHandle,state:State<'_,AppState>,window:tauri::WebviewWindow,scale:f64,commit:bool)->Result<f64,String>{
    if window.label()!="settings" { return Err("只有設定視窗可調整縮放預覽".into()); }
    if !scale.is_finite() { return Err("縮放比例不正確".into()); }
    let scale=scale.clamp(0.2,1.5);
    let win=app.get_webview_window("main").ok_or("找不到桌寵視窗")?;
    let layout={state.settings.lock().map_err(|e|e.to_string())?.keyboard_layout.clone()};
    let mut preview=SCALE_PREVIEW.lock().map_err(|e|e.to_string())?;
    let anchor=if let Some(p)=*preview { p.anchor }else{
        let pos=win.outer_position().map_err(|e|e.to_string())?;
        let size=win.outer_size().map_err(|e|e.to_string())?;
        (pos.x+size.width as i32,pos.y+size.height as i32)
    };
    let sf=win.scale_factor().map_err(|e|e.to_string())?;
    let (w,h)=window_dimensions(&layout,scale);
    let (x,y)=scale_preview_position(anchor,&layout,scale,sf);
    win.set_size(Size::Logical(LogicalSize::new(w,h))).map_err(|e|e.to_string())?;
    win.set_position(PhysicalPosition::new(x,y)).map_err(|e|e.to_string())?;
    if commit {
        let updated={
            let mut s=state.settings.lock().map_err(|e|e.to_string())?;
            s.scale=scale;s.x=Some(x);s.y=Some(y);
            save_settings(&s);
            s.clone()
        };
        *preview=None;
        drop(preview);
        let _=app.emit_to("main","tappet-scale-preview",serde_json::json!({"scale":scale,"committed":true}));
        let _=app.emit("tappet-settings",updated);
    }else{
        *preview=Some(ScalePreview{scale,anchor});
        drop(preview);
        let _=app.emit_to("main","tappet-scale-preview",serde_json::json!({"scale":scale,"committed":false}));
    }
    Ok(scale)
}

#[cfg(windows)]
pub fn run_release_url_helper(url:&str){updater::open_url_in_browser(url);}

pub fn run_mcp_stdio() {
    mcp::run_stdio_mcp();
}
pub fn run_codex_hook() { codex_hooks::relay(); }

pub struct AppState {
    pub settings: Arc<Mutex<AppSettings>>,
    pub menu_open: Arc<AtomicBool>,
    pub dragging: Arc<AtomicBool>,
    pub mcp_enabled: Arc<AtomicBool>,
    pub update_banner_open: Arc<AtomicBool>,
    pub paused_guard: Arc<AtomicBool>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct WindowCursorInfo {
    rel_x: f64,
    rel_y: f64,
    inside_window: bool,
    over_cat: bool,
    alt_override: bool,
}

#[tauri::command]
async fn get_pet_power(app:AppHandle,state:State<'_,AppState>)->Result<Option<power_state::PowerState>,String>{
    if !state.settings.lock().unwrap().power_reactions{return Ok(None);}
    let result=tauri::async_runtime::spawn_blocking(power_state::read).await.map_err(|e|e.to_string())?;
    if !state.settings.lock().unwrap().power_reactions{return Ok(None);}
    if let Ok(data)=serde_json::to_string(&result){obs::broadcast("power-state",&data);}
    let _=app;Ok(result)
}
#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> AppSettings {
    state.settings.lock().unwrap().clone()
}

#[tauri::command]
fn get_cats() -> Vec<CatSkinConfig> {
    all_cats()
}

#[tauri::command]
fn get_mcp_config(state: State<'_, AppState>) -> String {
    let port = state.settings.lock().unwrap().mcp_port;
    let exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|_| "TapPet.exe".to_string());
    serde_json::to_string_pretty(&serde_json::json!({
        "mcpServers": {
            "tappet": {
                "command": exe,
                "args": ["--mcp"],
                "url": format!("http://127.0.0.1:{}/mcp", port)
            }
        }
    }))
    .unwrap_or_default()
}

#[tauri::command]
fn update_settings(app: AppHandle, state: State<'_, AppState>, mut patch: AppSettings) -> AppSettings {
    patch.scale = patch.scale.clamp(0.20, 1.50);
    let clean_breed = sanitize_cat_id(&patch.cat_breed);
    patch.cat_breed = if cat_exists(&clean_breed) {
        clean_breed
    } else {
        "black".to_string()
    };
    if patch.mcp_port == 0 {
        patch.mcp_port = 27420;
    }
    patch.bubble_input_mode = config::normalize_bubble_input_mode(&patch.bubble_input_mode);
    config::normalize_render_settings(&mut patch);
    if let Err(e) = obs::sync(&app,patch.obs_enabled) { eprintln!("{e}"); patch.obs_enabled=false; }
    patch.keyboard_layout = normalize_keyboard_layout(&patch.keyboard_layout);
    patch.keyboard_orientation = normalize_keyboard_orientation(&patch.keyboard_orientation);

    let (prev_autostart, prev_scale, prev_layout, prev_pin,prev_top) = {
        let s = state.settings.lock().unwrap();
        (s.autostart, s.scale, s.keyboard_layout.clone(),s.display_pin.clone(),s.always_on_top)
    };
    if patch.autostart != prev_autostart {
        if let Err(error)=set_windows_autostart(patch.autostart){startup_note(&format!("autostart-failed: {error}"));patch.autostart=prev_autostart;}
    }

    state.mcp_enabled.store(patch.mcp_enabled, Ordering::Relaxed);

    let size_changed = (patch.scale - prev_scale).abs() > 0.005 || patch.keyboard_layout != prev_layout;
    if let Some(win) = app.get_webview_window("main") {
        if patch.always_on_top!=prev_top{
            let _ = win.set_always_on_top(patch.always_on_top);
            #[cfg(target_os = "macos")]
            configure_macos_fullscreen_overlay(&win, patch.always_on_top);
        }
        if size_changed {
            if let Some((nx, ny)) =
                resize_window_anchored_bottom_right(&win, &patch.keyboard_layout, patch.scale)
            {
                patch.x = Some(nx);
                patch.y = Some(ny);
            }
        }
        if size_changed || patch.display_pin != prev_pin {
            if let Some(pin)=patch.display_pin.as_deref(){if let Some((x,y))=displays::place(&win,pin){patch.x=Some(x);patch.y=Some(y);}}
        }
    }

    {
        let mut s = state.settings.lock().unwrap();
        *s = patch.clone();
        save_settings(&s);
    }
    let _ = app.emit("tappet-settings", patch.clone());
    patch
}

/// 獨立設定視窗放在桌寵左側，左側不足時放右側；不改變桌寵的位置或縮放。
static SETTINGS_OPEN_LOCK:Mutex<()>=Mutex::new(());
pub(crate) fn show_settings_window(app: &AppHandle) -> Result<(), String> {
    // Only create on demand, outside synchronous UI handlers. Both WebViews use
    // exactly the same browser arguments with the shared WebView2 environment.
    let _guard=SETTINGS_OPEN_LOCK.lock().map_err(|e|e.to_string())?;
    startup_note("settings-open-requested");
    let win=if let Some(win)=app.get_webview_window("settings"){win}else{
        let cfg=app.config().app.windows.iter().find(|w|w.label=="settings").ok_or("找不到設定視窗配置")?;
        tauri::WebviewWindowBuilder::from_config(app,cfg).map_err(|e|e.to_string())?
            .build().map_err(|e|format!("無法建立設定視窗：{e}"))?
    };
    if win.is_minimized().unwrap_or(false) { let _=win.unminimize(); }
    if win.is_visible().unwrap_or(false) { let _=win.set_focus(); return Ok(()); }
    if let Some(pet)=app.get_webview_window("main") {
        if let (Ok(p),Ok(ps),Ok(ws),Ok(Some(m)))=(pet.outer_position(),pet.outer_size(),win.outer_size(),pet.current_monitor()) {
            let a=m.work_area();
            let gap=(16.0*m.scale_factor()).round() as i32;
            let left=a.position.x;let top=a.position.y;
            let right=left+a.size.width as i32;let bottom=top+a.size.height as i32;
            let ww=ws.width as i32;let wh=ws.height as i32;
            let left_x=p.x-ww-gap;let right_x=p.x+ps.width as i32+gap;
            let x=if left_x>=left {left_x} else if right_x+ww<=right {right_x} else {left+gap};
            let y=p.y.max(top).min((bottom-wh).max(top));
            let _=win.set_position(PhysicalPosition::new(x.max(left).min((right-ww).max(left)),y));
        }
    }
    win.show().map_err(|e|e.to_string())?;
    let _=win.set_focus();
    startup_note("settings-window-shown");
    Ok(())
}

#[tauri::command]
async fn open_settings_window(app: AppHandle) -> Result<(), String> {
    show_settings_window(&app)
}

// 僅保留啟動階段診斷；不記錄輸入內容。CI 透過環境變數使用獨立暫存目錄。
fn startup_log_path() -> std::path::PathBuf {
    std::env::var_os("TAPPET_STARTUP_SMOKE_DIR").map(std::path::PathBuf::from)
        .unwrap_or_else(config::app_data_dir).join("startup.log")
}
fn startup_note(message:&str){
    use std::io::Write;
    let path=startup_log_path();
    if let Some(parent)=path.parent(){let _=std::fs::create_dir_all(parent);}
    if let Ok(mut file)=std::fs::OpenOptions::new().create(true).append(true).open(path){
        let _=writeln!(file,"{message}");
    }
}
fn start_startup_log(){
    let path=startup_log_path();
    if let Some(parent)=path.parent(){let _=std::fs::create_dir_all(parent);}
    let _=std::fs::write(path,format!("TapPet v{} starting\n",updater::CURRENT_VERSION));
    let previous=std::panic::take_hook();
    std::panic::set_hook(Box::new(move|info|{
        startup_note(&format!("panic: {info}"));
        previous(info);
    }));
}
#[tauri::command]
fn report_ui_error(window:tauri::WebviewWindow,message:String){
    if matches!(window.label(),"main"|"settings"){
        startup_note(&format!("{} startup error: {}",window.label(),message.chars().take(500).collect::<String>()));
    }
}
#[tauri::command]
fn report_ui_ready(app:AppHandle,window:tauri::WebviewWindow){
    if !matches!(window.label(),"main"|"settings"){return;}
    startup_note(&format!("{}-ready",window.label()));
    #[cfg(windows)]
    if window.label()=="main"&&CLEANUP_PREVIOUS_EXE.swap(false,Ordering::AcqRel){
        if let Ok(exe)=std::env::current_exe(){let _=std::fs::remove_file(exe.with_extension("exe.tappet-old"));}
    }
    // The packaged-EXE smoke test also exercises the second WebView. Ordinary
    // users still open settings themselves; this branch never runs by default.
    if window.label()=="main" && std::env::var_os("TAPPET_STARTUP_SMOKE_DIR").is_some(){
        static ONCE:AtomicBool=AtomicBool::new(false);
        if !ONCE.swap(true,Ordering::SeqCst){
            std::thread::spawn(move||{
                if let Err(e)=show_settings_window(&app){startup_note(&format!("settings startup error: {e}"));}
            });
        }
    }
}

#[tauri::command]
fn set_menu_open(state: State<'_, AppState>, open: bool) {
    state.menu_open.store(open, Ordering::Relaxed);
}

#[tauri::command]
fn set_dragging(state: State<'_, AppState>, dragging: bool) {
    state.dragging.store(dragging, Ordering::Relaxed);
}

#[tauri::command]
fn set_update_banner_open(state: State<'_, AppState>, open: bool) {
    state.update_banner_open.store(open, Ordering::Relaxed);
}

#[tauri::command]
fn get_app_version() -> String {
    updater::CURRENT_VERSION.to_string()
}

#[tauri::command]
async fn check_for_update() -> Result<updater::UpdateInfo, String> {
    tauri::async_runtime::spawn_blocking(updater::check_latest_update)
        .await
        .map_err(|e| format!("檢查更新任務異常: {}", e))?
}

#[tauri::command]
async fn install_update(app: AppHandle, info: updater::UpdateInfo) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || updater::perform_update_install(&app, info))
        .await
        .map_err(|e| format!("安裝更新任務異常: {}", e))?
}

#[tauri::command]
fn open_release_page(url: String) {
    updater::open_url_in_browser(&url);
}

#[tauri::command]
fn save_window_pos(app: AppHandle, state: State<'_, AppState>) {
    if let Some(win) = app.get_webview_window("main") {
        if let Ok(pos) = win.outer_position() {
            let mut s = state.settings.lock().unwrap();
            s.x = Some(pos.x);
            s.y = Some(pos.y);
            s.display_pin=None;
            save_settings(&s);
            let _=app.emit("tappet-settings",s.clone());
        }
    }
}

#[tauri::command]
fn reset_position(app: AppHandle) {
    reset_window_position(&app);
}

#[tauri::command]
fn create_desktop_shortcut() -> Result<String, String> {
    config::create_desktop_shortcut()
}

#[tauri::command]
fn list_displays(app:AppHandle)->Vec<displays::DisplayChoice>{
    app.get_webview_window("main").map(|w|displays::list(&w)).unwrap_or_default()
}
#[tauri::command]
fn get_game_active()->bool{game_detect::is_game_active()}
#[tauri::command]
fn get_game_status()->game_detect::GameActivePayload{game_detect::current_status()}
#[tauri::command]
fn get_input_diagnostics()->input_hook::InputDiagnostics{input_hook::input_diagnostics()}
#[tauri::command]
fn begin_input_trace(app:AppHandle)->Result<(),String>{
    #[cfg(windows)]
    {let id=input_trace::begin()?;let _=app.emit_to("main","tappet-input-trace",id);Ok(())}
    #[cfg(not(windows))]
    {let _=app;Err("此診斷僅適用 Windows".into())}
}
#[tauri::command]
fn report_input_trace(window:tauri::WebviewWindow,id:u64,received:u32,delivered:u32){
    #[cfg(windows)]
    if window.label()=="main"{input_trace::renderer(id,received,delivered);}
    #[cfg(not(windows))]
    let _=(window,id,received,delivered);
}
#[cfg(windows)]
pub fn run_input_worker(parent:u32){input_hook::run_input_worker(parent);}
#[tauri::command]
fn set_windows_input_mode(mode:String)->Result<(),String>{
    #[cfg(windows)]
    {match mode.as_str(){"auto"=>input_hook::set_windows_input_mode(false),"hook"=>input_hook::set_windows_input_mode(true),_=>return Err("未知輸入相容模式".into())};Ok(())}
    #[cfg(not(windows))]
    {let _=mode;Err("此設定僅適用 Windows".into())}
}
#[tauri::command]
fn get_privacy_active()->bool{input_hook::password_privacy_active()}
#[tauri::command]
fn get_privacy_presentation()->privacy::PrivacyPresentation{privacy::current_presentation()}
#[tauri::command]
fn get_render_visibility(app:AppHandle,state:State<'_,AppState>)->bool{
    !state.paused_guard.load(Ordering::Relaxed)&&!input_hook::system_locked()&&app.get_webview_window("main").is_some_and(|w|w.is_visible().unwrap_or(true))
}
#[tauri::command]
fn restart_as_admin(app:AppHandle){
    #[cfg(windows)]
    if !win_is_elevated(){win_restart_as_admin(app);}
    #[cfg(not(windows))]
    let _=app;
}
#[tauri::command]
fn get_obs_source_url() -> Result<String,String> { obs::source_url() }

#[tauri::command]
fn quit_app(app: AppHandle) {
    input_statistics::flush();
    app.exit(0);
}

pub fn apply_breed_and_save(app: &AppHandle, breed: &str) {
    let clean = sanitize_cat_id(breed);
    let normalized = if cat_exists(&clean) {
        clean
    } else {
        "black".to_string()
    };
    let state = app.state::<AppState>();
    let updated = {
        let mut s = state.settings.lock().unwrap();
        s.cat_breed = normalized;
        save_settings(&s);
        s.clone()
    };
    let _ = app.emit("tappet-settings", updated);
}

pub fn reload_and_emit_all(app: &AppHandle) {
    let mut disk_settings = load_settings();
    if let Err(e)=obs::sync(app,disk_settings.obs_enabled){eprintln!("{e}");disk_settings.obs_enabled=false;}
    let cats = all_cats();
    let state = app.state::<AppState>();

    let (size_changed, top_changed) = {
        let mut s = state.settings.lock().unwrap();
        let sc = (s.scale - disk_settings.scale).abs() > 0.01
            || s.keyboard_layout != disk_settings.keyboard_layout;
        let tc = s.always_on_top != disk_settings.always_on_top;
        *s = disk_settings.clone();
        (sc, tc)
    };
    state
        .mcp_enabled
        .store(disk_settings.mcp_enabled, Ordering::Relaxed);

    if let Some(win) = app.get_webview_window("main") {
        if top_changed {
            let _ = win.set_always_on_top(disk_settings.always_on_top);
        }
        if size_changed && !scale_preview_active() {
            let _ = resize_window_anchored_bottom_right(
                &win,
                &disk_settings.keyboard_layout,
                disk_settings.scale,
            );
        }
    }

    let _ = app.emit("tappet-cats", cats);
    let _ = app.emit("tappet-settings", disk_settings);
}

fn file_mtime(path: &std::path::Path) -> Option<SystemTime> {
    std::fs::metadata(path).ok().and_then(|m| m.modified().ok())
}

fn start_storage_watcher(app: AppHandle) {
    std::thread::spawn(move || {
        let c_path = cats_path();
        let s_path = config_path();
        let mut last_cats_m = file_mtime(&c_path);
        let mut last_settings_m = file_mtime(&s_path);

        loop {
            std::thread::sleep(Duration::from_millis(400));
            let cur_c = file_mtime(&c_path);
            let cur_s = file_mtime(&s_path);
            if cur_c != last_cats_m || cur_s != last_settings_m {
                last_cats_m = cur_c;
                last_settings_m = cur_s;
                reload_and_emit_all(&app);
            }
        }
    });
}

pub fn apply_scale_and_save(app: &AppHandle, scale: f64) {
    let clamped = scale.clamp(0.20, 1.50);
    let state = app.state::<AppState>();
    let layout = { state.settings.lock().unwrap().keyboard_layout.clone() };
    let new_pos = app
        .get_webview_window("main")
        .and_then(|win| resize_window_anchored_bottom_right(&win, &layout, clamped));
    let updated = {
        let mut s = state.settings.lock().unwrap();
        s.scale = clamped;
        if let Some((nx, ny)) = new_pos {
            s.x = Some(nx);
            s.y = Some(ny);
        }
        save_settings(&s);
        s.clone()
    };
    let _ = app.emit("tappet-settings", updated);
}

pub fn apply_keyboard_layout_and_save(app: &AppHandle, layout: &str) {
    let normalized = normalize_keyboard_layout(layout);
    let state = app.state::<AppState>();
    let cur_scale = { state.settings.lock().unwrap().scale };
    let new_pos = app
        .get_webview_window("main")
        .and_then(|win| resize_window_anchored_bottom_right(&win, &normalized, cur_scale));
    let updated = {
        let mut s = state.settings.lock().unwrap();
        s.keyboard_layout = normalized;
        if let Some((nx, ny)) = new_pos {
            s.x = Some(nx);
            s.y = Some(ny);
        }
        save_settings(&s);
        s.clone()
    };
    let _ = app.emit("tappet-settings", updated);
}

pub fn apply_keyboard_orientation_and_save(app: &AppHandle, orientation: &str) {
    let normalized = normalize_keyboard_orientation(orientation);
    let state = app.state::<AppState>();
    let updated = {
        let mut s = state.settings.lock().unwrap();
        s.keyboard_orientation = normalized;
        save_settings(&s);
        s.clone()
    };
    let _ = app.emit("tappet-settings", updated);
}

pub fn reset_window_position(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let size = win.outer_size().unwrap_or(tauri::PhysicalSize::new(420, 440));
        let sf = win.scale_factor().unwrap_or(1.0);
        let (target_x, target_y) = default_bottom_right_position(size.width as i32, size.height as i32, sf);
        let _ = win.set_position(PhysicalPosition::new(target_x, target_y));
        let state = app.state::<AppState>();
        let mut s = state.settings.lock().unwrap();
        s.x = Some(target_x);
        s.y = Some(target_y);
        save_settings(&s);
    }
}

#[cfg(windows)]
fn default_bottom_right_position(win_w: i32, win_h: i32, _scale_factor: f64) -> (i32, i32) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXSCREEN, SM_CYSCREEN};
    unsafe {
        let sw = GetSystemMetrics(SM_CXSCREEN);
        let sh = GetSystemMetrics(SM_CYSCREEN);
        ((sw - win_w - 28).max(20), (sh - win_h - 68).max(20))
    }
}

#[cfg(target_os = "macos")]
fn default_bottom_right_position(win_w: i32, win_h: i32, scale_factor: f64) -> (i32, i32) {
    let (sw_pt, sh_pt) = input_hook::macos_hook::main_display_size();
    let sw = (sw_pt * scale_factor).round() as i32;
    let sh = (sh_pt * scale_factor).round() as i32;
    let pad_x = (28.0 * scale_factor).round() as i32;
    let pad_y = (84.0 * scale_factor).round() as i32;
    ((sw - win_w - pad_x).max(20), (sh - win_h - pad_y).max(20))
}

#[cfg(target_os="linux")]
fn default_bottom_right_position(win_w:i32,win_h:i32,_scale_factor:f64)->(i32,i32){
    let (w,h)=input_hook::linux_hook::primary_screen_size();
    ((w-win_w-28).max(0),(h-win_h-68).max(0))
}
#[cfg(all(not(windows),not(target_os="macos"),not(target_os="linux")))]
fn default_bottom_right_position(_win_w: i32, _win_h: i32, _scale_factor: f64) -> (i32, i32) {
    (900, 500)
}

#[cfg(windows)]
fn get_cursor_pos(_scale_factor: f64) -> Option<(i32, i32)> {
    use windows_sys::Win32::Foundation::POINT;
    use windows_sys::Win32::UI::WindowsAndMessaging::GetCursorPos;
    unsafe {
        let mut pt = POINT { x: 0, y: 0 };
        if GetCursorPos(&mut pt) != 0 {
            Some((pt.x, pt.y))
        } else {
            None
        }
    }
}

#[cfg(target_os = "macos")]
fn get_cursor_pos(scale_factor: f64) -> Option<(i32, i32)> {
    input_hook::macos_hook::cursor_pos_points().map(|(x, y)| {
        (
            (x * scale_factor).round() as i32,
            (y * scale_factor).round() as i32,
        )
    })
}

#[cfg(target_os="linux")]
fn get_cursor_pos(_scale_factor:f64)->Option<(i32,i32)>{input_hook::linux_hook::cursor_pos()}
#[cfg(all(not(windows),not(target_os="macos"),not(target_os="linux")))]
fn get_cursor_pos(_scale_factor: f64) -> Option<(i32, i32)> {
    None
}

#[cfg(windows)]
fn win_is_click_through(win: &tauri::WebviewWindow) -> Option<bool> {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, GWL_EXSTYLE, WS_EX_TRANSPARENT,
    };
    let hwnd = win.hwnd().ok()?.0 as windows_sys::Win32::Foundation::HWND;
    let ex = unsafe { GetWindowLongPtrW(hwnd, GWL_EXSTYLE) };
    Some((ex & (WS_EX_TRANSPARENT as isize)) != 0)
}

#[cfg(windows)]
fn win_force_click_through(win: &tauri::WebviewWindow, ignore: bool) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, SWP_FRAMECHANGED,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, WS_EX_LAYERED, WS_EX_TRANSPARENT,
    };
    let Ok(raw_hwnd) = win.hwnd() else {
        return;
    };
    let hwnd = raw_hwnd.0 as windows_sys::Win32::Foundation::HWND;
    unsafe {
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let new_ex = if ignore {
            ex | (WS_EX_TRANSPARENT as isize) | (WS_EX_LAYERED as isize)
        } else {
            ex & !(WS_EX_TRANSPARENT as isize)
        };
        if new_ex != ex {
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, new_ex);
            let _ = SetWindowPos(
                hwnd,
                std::ptr::null_mut(),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
        }
    }
}

#[cfg(windows)]
fn win_foreground_hwnd() -> windows_sys::Win32::Foundation::HWND {
    use windows_sys::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
    unsafe { GetForegroundWindow() }
}

#[cfg(windows)]
fn win_is_topmost(hwnd: windows_sys::Win32::Foundation::HWND) -> bool {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, GWL_EXSTYLE, WS_EX_TOPMOST,
    };
    if hwnd.is_null() {
        return false;
    }
    let ex = unsafe { GetWindowLongPtrW(hwnd, GWL_EXSTYLE) };
    (ex & (WS_EX_TOPMOST as isize)) != 0
}

#[cfg(windows)]
fn win_is_iconic(hwnd: windows_sys::Win32::Foundation::HWND) -> bool {
    use windows_sys::Win32::UI::WindowsAndMessaging::IsIconic;
    if hwnd.is_null() {
        return false;
    }
    unsafe { IsIconic(hwnd) != 0 }
}

#[cfg(windows)]
fn win_is_ignored_shell_window(hwnd: windows_sys::Win32::Foundation::HWND) -> bool {
    use windows_sys::Win32::UI::WindowsAndMessaging::GetClassNameW;
    let mut buf = [0u16; 64];
    let len = unsafe { GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
    if len <= 0 {
        return false;
    }
    let class_name = String::from_utf16_lossy(&buf[..len as usize]);
    matches!(
        class_name.as_str(),
        "Shell_TrayWnd"
            | "Shell_SecondaryTrayWnd"
            | "Progman"
            | "WorkerW"
            | "Windows.UI.Core.CoreWindow"
            | "XamlExplorerHostIslandWindow"
            | "MultitaskingViewFrame"
            | "TaskListThumbnailWnd"
    )
}

#[cfg(windows)]
fn win_rects_overlap(
    a: windows_sys::Win32::Foundation::HWND,
    b: windows_sys::Win32::Foundation::HWND,
) -> bool {
    use windows_sys::Win32::Foundation::RECT;
    use windows_sys::Win32::UI::WindowsAndMessaging::GetWindowRect;
    let mut ra = RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    let mut rb = RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    unsafe {
        if GetWindowRect(a, &mut ra) == 0 || GetWindowRect(b, &mut rb) == 0 {
            return true;
        }
    }
    ra.left < rb.right && ra.right > rb.left && ra.top < rb.bottom && ra.bottom > rb.top
}

/// 參考 BongoCat ADR-0096：透過 Windows Z 順序判斷前景視窗是否
/// 疊放在桌寵視窗上方；利用可提前結束的同步
/// EnumWindows 檢查，涵蓋具有 WS_EX_TOPMOST 的全螢幕視窗，以及
/// 任何螢幕上由 Shell 提升層級的無邊框 / FSO 全螢幕視窗
#[cfg(windows)]
fn win_window_is_above(
    candidate: windows_sys::Win32::Foundation::HWND,
    model: windows_sys::Win32::Foundation::HWND,
) -> bool {
    use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows_sys::Win32::UI::WindowsAndMessaging::EnumWindows;

    if candidate.is_null() || model.is_null() || candidate == model {
        return false;
    }
    if win_is_ignored_shell_window(candidate) || !win_rects_overlap(candidate, model) {
        return false;
    }

    #[repr(C)]
    struct OrderCtx {
        candidate: HWND,
        model: HWND,
        candidate_above: bool,
    }

    unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam as *mut OrderCtx);
        if hwnd == ctx.candidate {
            ctx.candidate_above = true;
            0
        } else if hwnd == ctx.model {
            0
        } else {
            1
        }
    }

    let mut ctx = OrderCtx {
        candidate,
        model,
        candidate_above: false,
    };
    unsafe {
        let _ = EnumWindows(Some(enum_proc), (&mut ctx as *mut OrderCtx) as LPARAM);
    }
    ctx.candidate_above
}

#[cfg(any(windows,test))]
fn priority_window_class(class:&str)->bool{
    matches!(class,"TscShellContainerClass"|"Windows.UI.Core.CoreWindow"|"XamlExplorerHostIslandWindow"|"ControlCenterWindow"|"TopLevelWindowForOverflowXamlIsland"|"NotifyIconOverflowWindow"|"MultitaskingViewFrame"|"TaskListThumbnailWnd"|"PopupHost")
}
#[cfg(any(windows,test))]
fn remote_desktop_exe(name:&str)->bool{
    matches!(name.to_ascii_lowercase().as_str(),"mstsc.exe"|"msrdc.exe"|"rdclient.exe"|"windowsapp.exe"|"rustdesk.exe"|"todesk.exe"|"sunloginclient.exe"|"parsec.exe"|"teamviewer.exe"|"anydesk.exe"|"wfica32.exe"|"vmware-view.exe")
}
#[cfg(windows)]
fn win_priority_foreground(fg:windows_sys::Win32::Foundation::HWND)->bool{
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{OpenProcess,QueryFullProcessImageNameW,PROCESS_QUERY_LIMITED_INFORMATION};
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetClassNameW,GetWindowThreadProcessId,IsWindowVisible};
    if fg.is_null(){return false;}
    unsafe{
        if IsWindowVisible(fg)==0{return false;}
        let mut class=[0u16;128];let n=GetClassNameW(fg,class.as_mut_ptr(),class.len() as i32);
        if n>0&&priority_window_class(&String::from_utf16_lossy(&class[..n as usize])){return true;}
        let mut pid=0;GetWindowThreadProcessId(fg,&mut pid);
        if pid==0||pid==std::process::id(){return false;}
        let p=OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION,0,pid);
        if p.is_null(){return false;}
        let mut buf=[0u16;512];let mut n=buf.len() as u32;
        let ok=QueryFullProcessImageNameW(p,0,buf.as_mut_ptr(),&mut n)!=0;CloseHandle(p);
        if !ok{return false;}
        let path=String::from_utf16_lossy(&buf[..n as usize]);
        remote_desktop_exe(path.rsplit('\\').next().unwrap_or(&path))
    }
}
#[cfg(windows)]
fn win_yield_to_priority(win:&tauri::WebviewWindow){
    use windows_sys::Win32::UI::WindowsAndMessaging::{SetWindowPos,HWND_NOTOPMOST,SWP_NOACTIVATE,SWP_NOMOVE,SWP_NOSIZE};
    let Ok(raw)=win.hwnd()else{return;};let hwnd=raw.0 as windows_sys::Win32::Foundation::HWND;
    let fg=win_foreground_hwnd();
    if fg!=hwnd&&win_rects_overlap(fg,hwnd)&&win_priority_foreground(fg){
        unsafe{let _=SetWindowPos(hwnd,HWND_NOTOPMOST,0,0,0,0,SWP_NOACTIVATE|SWP_NOMOVE|SWP_NOSIZE);}
    }
}
#[cfg(test)]
mod foreground_priority_tests{
    use super::*;
    #[test]fn recognizes_remote_and_shell_without_games(){
        assert!(remote_desktop_exe("MSTSC.EXE"));
        assert!(remote_desktop_exe("rustdesk.exe"));
        assert!(priority_window_class("NotifyIconOverflowWindow"));
        assert!(!remote_desktop_exe("TS4_x64.exe"));
        assert!(!priority_window_class("Chrome_WidgetWin_1"));
    }
}

#[cfg(windows)]
pub fn win_gentle_reassert_topmost(win: &tauri::WebviewWindow) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    };
    let Ok(raw_hwnd) = win.hwnd() else {
        return;
    };
    let hwnd = raw_hwnd.0 as windows_sys::Win32::Foundation::HWND;
    let fg=win_foreground_hwnd();
    if fg!=hwnd&&win_rects_overlap(fg,hwnd)&&win_priority_foreground(fg){win_yield_to_priority(win);return;}
    unsafe {
        let _ = SetWindowPos(
            hwnd,
            HWND_TOPMOST,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
        );
    }
}

#[cfg(windows)]
pub fn win_is_elevated() -> bool {
    unsafe{win_process_elevation(windows_sys::Win32::System::Threading::GetCurrentProcess()).unwrap_or(false)}
}

#[cfg(windows)]
pub(crate) unsafe fn win_process_elevation(process:windows_sys::Win32::Foundation::HANDLE)->Option<bool>{
    use std::ffi::c_void;
    use windows_sys::Win32::Foundation::{BOOL, CloseHandle, HANDLE};
    #[link(name = "advapi32")]
    extern "system" {
        fn OpenProcessToken(
            process_handle: HANDLE,
            desired_access: u32,
            token_handle: *mut HANDLE,
        ) -> BOOL;
        fn GetTokenInformation(
            token_handle: HANDLE,
            token_information_class: u32,
            token_information: *mut c_void,
            token_information_length: u32,
            return_length: *mut u32,
        ) -> BOOL;
    }

    const TOKEN_QUERY: u32 = 0x0008;
    const TOKEN_ELEVATION_CLASS: u32 = 20;

    #[repr(C)]
    struct TokenElevation {
        token_is_elevated: u32,
    }

    unsafe {
        let mut token: HANDLE = std::ptr::null_mut();
        if OpenProcessToken(process, TOKEN_QUERY, &mut token) == 0 || token.is_null() {
            return None;
        }
        let mut elevation = TokenElevation {
            token_is_elevated: 0,
        };
        let mut ret_len: u32 = 0;
        let ok = GetTokenInformation(
            token,
            TOKEN_ELEVATION_CLASS,
            (&mut elevation as *mut TokenElevation).cast(),
            std::mem::size_of::<TokenElevation>() as u32,
            &mut ret_len,
        );
        let _ = CloseHandle(token);
        (ok != 0).then_some(elevation.token_is_elevated != 0)
    }
}

#[cfg(windows)]
pub fn win_restart_as_admin(app:AppHandle){
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Foundation::{CloseHandle,GetLastError};
    use windows_sys::Win32::System::Threading::{CreateEventW,WaitForMultipleObjects,WaitForSingleObject};
    use windows_sys::Win32::UI::Shell::{ShellExecuteExW,SHELLEXECUTEINFOW,SEE_MASK_NOCLOSEPROCESS,SEE_MASK_NOASYNC};
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    static PENDING:AtomicBool=AtomicBool::new(false);
    let Ok(exe)=std::env::current_exe()else{return;};
    if PENDING.swap(true,Ordering::AcqRel){return;}
    let pid=std::process::id();
    std::thread::spawn(move||{
        let wide=|s:&std::ffi::OsStr|s.encode_wide().chain(std::iter::once(0)).collect::<Vec<u16>>();
        let outcome=(||->Result<(),String>{
            let mut nonce=[0u8;16];getrandom::fill(&mut nonce).map_err(|e|e.to_string())?;
            let nonce=nonce.iter().map(|b|format!("{b:02x}")).collect::<String>();
            let name=format!("Local\\TapPet.Admin.{}.{}",pid,nonce);
            let event_name=wide(std::ffi::OsStr::new(&name));
            unsafe{
                let event=CreateEventW(std::ptr::null(),1,0,event_name.as_ptr());
                if event.is_null(){return Err("無法建立重啟交接事件".into());}
                let verb=wide(std::ffi::OsStr::new("runas"));
                let file=wide(exe.as_os_str());
                let params=wide(std::ffi::OsStr::new(&format!("--wait-pid {pid} --handoff-event {name}")));
                let dir=exe.parent().map(|p|wide(p.as_os_str()));
                let mut sei:SHELLEXECUTEINFOW=std::mem::zeroed();
                sei.cbSize=std::mem::size_of_val(&sei) as u32;
                sei.fMask=SEE_MASK_NOCLOSEPROCESS|SEE_MASK_NOASYNC;
                sei.lpVerb=verb.as_ptr();sei.lpFile=file.as_ptr();sei.lpParameters=params.as_ptr();
                sei.lpDirectory=dir.as_ref().map_or(std::ptr::null(),|v|v.as_ptr());sei.nShow=SW_SHOWNORMAL;
                use windows::Win32::System::Com::{CoInitializeEx,CoUninitialize,COINIT_APARTMENTTHREADED,COINIT_DISABLE_OLE1DDE};
                let com=CoInitializeEx(None,COINIT_APARTMENTTHREADED|COINIT_DISABLE_OLE1DDE).is_ok();
                let launched=ShellExecuteExW(&mut sei)!=0;let err=GetLastError();
                if com{CoUninitialize();}
                if !launched||sei.hProcess.is_null(){
                    CloseHandle(event);
                    return Err(format!("未完成管理員重啟（{err}）"));
                }
                let child=sei.hProcess;
                let handles=[event,child];
                let ready=WaitForMultipleObjects(2,handles.as_ptr(),0,15000)==0
                    && WaitForSingleObject(child,0)==258
                    && win_job::preserve_restart_child(child);
                CloseHandle(child);CloseHandle(event);
                if !ready{return Err("管理員程序未完成交接".into());}
            }
            input_hook::set_hooks_paused(true);input_statistics::flush();app.exit(0);Ok(())
        })();
        if let Err(e)=outcome{
            startup_note(&format!("admin-restart-failed: {e}"));
            let _=app.emit("tappet-admin-restart-failed",format!("{e}；原本桌寵仍在執行。"));
        }
        PENDING.store(false,Ordering::Release);
    });
}

#[cfg(windows)]
static CLEANUP_PREVIOUS_EXE:AtomicBool=AtomicBool::new(false);

#[cfg(windows)]
fn win_wait_for_previous_pid_if_requested()->bool{
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{OpenProcess,WaitForSingleObject,OpenEventW,SetEvent};
    let mut wait_pid=None;let mut cleanup=false;let mut handoff=None;
    let mut args=std::env::args().skip(1);
    while let Some(arg)=args.next(){
        match arg.as_str(){
            "--wait-pid"=>wait_pid=args.next().and_then(|s|s.parse::<u32>().ok()),
            "--cleanup-tappet-backup"=>cleanup=true,
            "--handoff-event"=>handoff=args.next(),
            _=>{},
        }
    }
    let Some(pid)=wait_pid else{return handoff.is_none();};
    if pid==0||pid==std::process::id(){return false;}
    unsafe{
        let parent=OpenProcess(0x00100000,0,pid);
        if let Some(name)=handoff.as_deref(){
            let prefix=format!("Local\\TapPet.Admin.{pid}.");
            if parent.is_null()||!win_is_elevated()||!name.strip_prefix(&prefix).is_some_and(|s|s.len()==32&&s.bytes().all(|b|b.is_ascii_hexdigit())){
                if !parent.is_null(){CloseHandle(parent);}return false;
            }
            let wide=name.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
            let event=OpenEventW(0x0002,0,wide.as_ptr());
            if event.is_null(){CloseHandle(parent);return false;}
            let ok=SetEvent(event)!=0;CloseHandle(event);
            if !ok{CloseHandle(parent);return false;}
        }
        let exited=if parent.is_null(){false}else{
            let result=WaitForSingleObject(parent,20000)==0;CloseHandle(parent);result
        };
        if handoff.is_some()&&!exited{return false;}
        if cleanup&&exited{CLEANUP_PREVIOUS_EXE.store(true,Ordering::Release);}
    }
    true
}

#[cfg(target_os = "macos")]
pub fn configure_macos_fullscreen_overlay(win: &tauri::WebviewWindow, always_on_top: bool) {
    use std::ffi::{c_char, c_void};
    #[link(name = "objc")]
    extern "C" {
        fn sel_registerName(name: *const c_char) -> *mut c_void;
        fn objc_msgSend();
    }
    if let Ok(raw_ns_win) = win.ns_window() {
        if raw_ns_win.is_null() {
            return;
        }
        unsafe {
            let sel_get_behavior =
                sel_registerName(b"collectionBehavior\0".as_ptr() as *const c_char);
            let sel_set_behavior =
                sel_registerName(b"setCollectionBehavior:\0".as_ptr() as *const c_char);
            let sel_set_level = sel_registerName(b"setLevel:\0".as_ptr() as *const c_char);

            let get_fn: extern "C" fn(*mut c_void, *mut c_void) -> usize =
                std::mem::transmute(objc_msgSend as *const ());
            let set_usize_fn: extern "C" fn(*mut c_void, *mut c_void, usize) =
                std::mem::transmute(objc_msgSend as *const ());
            let set_isize_fn: extern "C" fn(*mut c_void, *mut c_void, isize) =
                std::mem::transmute(objc_msgSend as *const ());

            let cur = get_fn(raw_ns_win, sel_get_behavior);
            // macOS 視窗集合選項：CanJoinAllSpaces（1 << 0）｜Stationary（1 << 4）｜FullScreenAuxiliary（1 << 8）
            let next = cur | (1 << 0) | (1 << 4) | (1 << 8);
            set_usize_fn(raw_ns_win, sel_set_behavior, next);
            // NSStatusWindowLevel 為 25（高於原生全螢幕應用與遊戲）；Normal 為 0
            set_isize_fn(raw_ns_win, sel_set_level, if always_on_top { 25 } else { 0 });
        }
    }
}

fn is_over_interactive_silhouette(rx: f64, ry: f64, is_108: bool) -> (bool, bool) {
    // 貓咪身體 / 頭部橢圓中心：筆電鍵盤與全108鍵各自對齊實際渲染
    let (cat_cx, cat_rx) = if is_108 { (0.51, 0.21) } else { (0.517, 0.25) };
    let dx_cat = (rx - cat_cx) / cat_rx;
    let dy_cat = (ry - 0.49) / 0.27;
    let over_cat = (dx_cat * dx_cat + dy_cat * dy_cat) <= 1.0;

    // 鍵盤與滑鼠所在的下方區域
    let over_desk = if is_108 {
        rx >= 0.04 && rx <= 0.94 && ry >= 0.65 && ry <= 0.94
    } else {
        rx >= 0.025 && rx <= 0.98 && ry >= 0.65 && ry <= 0.95
    };

    (over_cat || over_desk, over_cat)
}

fn start_hit_test_loop(
    app: AppHandle,
    settings: Arc<Mutex<AppSettings>>,
    menu_open: Arc<AtomicBool>,
    dragging: Arc<AtomicBool>,
    update_banner_open: Arc<AtomicBool>,
    paused_guard: Arc<AtomicBool>,
) {
    std::thread::spawn(move || {
        let mut last_ignore: Option<bool> = None;
        let mut last_render_visible:Option<bool>=None;
        let mut last_capture_suspended:Option<bool>=None;
        let mut last_poll=SystemTime::now();
        let mut last_geometry=None;
        let mut last_cursor: (i32, i32) = (i32::MIN, i32::MIN);
        let mut last_alt_override = false;
        let mut last_effective_locked = false;
        #[cfg(windows)]
        let mut drift_ticks: u8 = 0;
        #[cfg(windows)]
        let mut last_fg_hwnd: isize = 0;
        #[cfg(windows)]
        let mut priority_foreground=false;
        #[cfg(windows)]
        let mut topmost_check_ticks: u8 = 0;
        #[cfg(windows)]
        let mut fg_above_attempts: u8 = 0;
        #[cfg(windows)]
        let mut last_topmost_reassert = Instant::now() - Duration::from_secs(5);
        #[cfg(windows)]
        let mut last_window_activity=input_hook::window_activity_serial();

        loop {
            std::thread::sleep(if last_render_visible==Some(false){Duration::from_millis(150)}else{Duration::from_millis(25)});
            let now=SystemTime::now();
            let resumed=now.duration_since(last_poll).is_ok_and(|d|d>=Duration::from_secs(5));last_poll=now;
            if resumed{
                input_hook::reset_after_system_resume();
                last_render_visible=None;last_ignore=None;last_cursor=(i32::MIN,i32::MIN);
                let _=app.emit_to("main","tappet-system-resume",());
                obs::broadcast("system-resume","true");
                startup_note("system-resume-input-reset");
            }

            let Some(win) = app.get_webview_window("main") else { continue; };
            // Explicit native hide/pause/lock; a foreground game occluding the pet is not a pause.
            let capture_suspended=paused_guard.load(Ordering::Relaxed)||input_hook::system_locked();
            if last_capture_suspended!=Some(capture_suspended){
                last_capture_suspended=Some(capture_suspended);
                obs::broadcast("capture-suspended",if capture_suspended{"true"}else{"false"});
            }
            let render_visible=!capture_suspended&&win.is_visible().unwrap_or(true);
            if last_render_visible!=Some(render_visible){
                last_render_visible=Some(render_visible);
                let _=app.emit_to("main","tappet-render-visible",render_visible);
                last_ignore=None;
                last_cursor=(i32::MIN,i32::MIN);
            }
            if !render_visible { continue; }
            let sf = win.scale_factor().unwrap_or(1.0);
            let Some((cx, cy)) = get_cursor_pos(sf) else {
                continue;
            };
            let Ok(pos) = win.outer_position() else {
                continue;
            };
            let Ok(size) = win.outer_size() else {
                continue;
            };
            let w = size.width.max(1) as f64;
            let h = size.height.max(1) as f64;
            let geometry=(pos.x,pos.y,size.width,size.height,sf.to_bits());
            if last_geometry!=Some(geometry){last_geometry=Some(geometry);last_cursor=(i32::MIN,i32::MIN);}
            let rx = (cx as f64-pos.x as f64) / w;
            let ry = (cy as f64-pos.y as f64) / h;
            let inside = rx >= 0.0 && rx <= 1.0 && ry >= 0.0 && ry <= 1.0;
            let (locked, always_on_top, is_108, cur_scale, layout_str) = {
                let s = settings.lock().unwrap();
                (
                    s.click_through_locked,
                    s.always_on_top,
                    s.keyboard_layout == "108",
                    s.scale.clamp(0.20, 1.50),
                    s.keyboard_layout.clone(),
                )
            };

            let cur_scale=live_preview_scale().unwrap_or(cur_scale);
            let is_menu = menu_open.load(Ordering::Relaxed);
            let is_drag = dragging.load(Ordering::Relaxed);
            let is_banner = update_banner_open.load(Ordering::Relaxed);

            // 針對無邊框與 FSO 全螢幕遊戲，持續檢查 Windows 視窗 Z 順序（參考 ADR-0096）：
            // 每約 150ms（以及前景視窗切換後）確認最上層視窗群組與 EnumWindows 的
            // 堆疊順序，必要時重新設定桌寵視窗為
            // HWND_TOPMOST；僅在擁有視窗的執行緒中執行，並以 SWP_NOACTIVATE 避免搶走焦點
            #[cfg(windows)]
            if always_on_top && !is_menu && !is_drag {
                let fg_raw = win_foreground_hwnd();
                let fg_id = fg_raw as isize;
                if fg_id != last_fg_hwnd {
                    last_fg_hwnd = fg_id;
                    priority_foreground=win_priority_foreground(fg_raw);
                    fg_above_attempts = 0;
                    topmost_check_ticks = 4; // 切換焦點約 50ms 後立即觸發 Z 順序檢查
                }
                // Catta 在實際輸入後重新確認自身 Z 順序；仍沿用既有優先視窗退讓、
                // 非搶焦、最少 250ms 間隔與有限嘗試，不重複搶占系統浮層。
                let activity=input_hook::window_activity_serial();
                if activity!=last_window_activity{
                    last_window_activity=activity;
                    if game_detect::is_game_active()&&!priority_foreground&&last_topmost_reassert.elapsed()>=Duration::from_millis(900){
                        fg_above_attempts=0;topmost_check_ticks=5;
                    }
                }
                topmost_check_ticks = topmost_check_ticks.saturating_add(1);
                if topmost_check_ticks >= 6 {
                    topmost_check_ticks = 0;
                    if let Ok(raw_hwnd) = win.hwnd() {
                        let our_hwnd = raw_hwnd.0 as windows_sys::Win32::Foundation::HWND;
                        if !win_is_iconic(our_hwnd) {
                            let lost_topmost = !win_is_topmost(our_hwnd);
                            let fg_above = !lost_topmost
                                && !fg_raw.is_null()
                                && fg_raw != our_hwnd
                                && win_window_is_above(fg_raw, our_hwnd);

                            let yield_now=priority_foreground&&fg_raw!=our_hwnd&&win_rects_overlap(fg_raw,our_hwnd);
                            if yield_now {
                                if !lost_topmost {
                                    let app_for_top=app.clone();
                                    let _=app.run_on_main_thread(move||{if let Some(w)=app_for_top.get_webview_window("main"){win_yield_to_priority(&w);}});
                                }
                                fg_above_attempts=0;
                            } else if !lost_topmost && !fg_above {
                                fg_above_attempts = 0;
                            } else if lost_topmost {
                                if last_topmost_reassert.elapsed() >= Duration::from_millis(250) {
                                    let app_for_top = app.clone();
                                    let _ = app.run_on_main_thread(move || {
                                        if let Some(w) = app_for_top.get_webview_window("main") {
                                            if w.is_visible().unwrap_or(false) {
                                                win_gentle_reassert_topmost(&w);
                                            }
                                        }
                                    });
                                    last_topmost_reassert = Instant::now();
                                }
                            } else if fg_above_attempts < 3 {
                                let cooldown = match fg_above_attempts {
                                    0 => Duration::from_millis(250),
                                    1 => Duration::from_millis(350),
                                    _ => Duration::from_millis(900),
                                };
                                if last_topmost_reassert.elapsed() >= cooldown {
                                    let app_for_top = app.clone();
                                    let _ = app.run_on_main_thread(move || {
                                        if let Some(w) = app_for_top.get_webview_window("main") {
                                            if w.is_visible().unwrap_or(false) {
                                                win_gentle_reassert_topmost(&w);
                                            }
                                        }
                                    });
                                    last_topmost_reassert = Instant::now();
                                    fg_above_attempts = fg_above_attempts.saturating_add(1);
                                }
                            }
                        }
                    }
                }
            } else {
                topmost_check_ticks = 0;
                fg_above_attempts = 0;
            }
            let alt_override = input_hook::is_alt_pressed();
            let effective_locked = locked && !alt_override;

            // 將視窗相對座標 (rx, ry) 對應到桌寵局部座標 (pet_rx, pet_ry)，
            // 因為縮放至 20%～90% 時，桌寵會靠齊具備最小安全尺寸的選單視窗右下角
            let (bw, bh) = base_dimensions(&layout_str);
            let win_log_w = (w / sf).max(1.0);
            let win_log_h = (h / sf).max(1.0);
            let pet_w_frac = ((bw * cur_scale) / win_log_w).clamp(0.05, 1.0);
            let pet_h_frac = ((bh * cur_scale) / win_log_h).clamp(0.05, 1.0);
            let pet_x0 = 1.0 - pet_w_frac;
            let pet_y0 = 1.0 - pet_h_frac;
            let pet_rx = (rx - pet_x0) / pet_w_frac;
            let pet_ry = (ry - pet_y0) / pet_h_frac;
            let inside_pet = pet_rx >= 0.0 && pet_rx <= 1.0 && pet_ry >= 0.0 && pet_ry <= 1.0;

            let (over_interactive, raw_over_cat) = if inside_pet {
                is_over_interactive_silhouette(pet_rx, pet_ry, is_108)
            } else {
                (false, false)
            };
            // 啟用點擊穿透鎖定且未按住 Alt 時，停用撫摸懸停效果，
            // 避免貓咪故意穿透時仍瞇眼，誤導使用者以為可以互動
            let over_cat = if effective_locked { false } else { raw_over_cat };

            let over_banner = is_banner && inside && ry <= 0.19;

            let should_ignore = if is_menu || is_drag || over_banner {
                false
            } else if effective_locked {
                true
            } else {
                !over_interactive
            };

            if last_ignore != Some(should_ignore) {
                let _ = win.set_ignore_cursor_events(should_ignore);
                last_ignore = Some(should_ignore);
                #[cfg(windows)]
                {
                    drift_ticks = 0;
                }
            } else {
                // 若 DWM、Wallpaper Engine 或顯示桌面功能改變 WS_EX_TRANSPARENT，自動修復 Windows 穿透設定
                #[cfg(windows)]
                if let Some(actual_transparent) = win_is_click_through(&win) {
                    if actual_transparent != should_ignore {
                        drift_ticks = drift_ticks.saturating_add(1);
                        if drift_ticks >= 4 {
                            win_force_click_through(&win, should_ignore);
                            let _ = win.set_ignore_cursor_events(should_ignore);
                            drift_ticks = 0;
                        }
                    } else {
                        drift_ticks = 0;
                    }
                }
            }

            if (cx, cy) != last_cursor
                || alt_override != last_alt_override
                || effective_locked != last_effective_locked
            {
                last_cursor = (cx, cy);
                last_alt_override = alt_override;
                last_effective_locked = effective_locked;
                let _ = app.emit(
                    "tappet-cursor",
                    WindowCursorInfo {
                        rel_x: pet_rx,
                        rel_y: pet_ry,
                        inside_window: inside_pet,
                        over_cat,
                        alt_override,
                    },
                );
            }
        }
    });
}

/// 只整理本程序，不觸碰遊戲或其他程序的工作集。
fn trim_own_idle_memory(){
    #[cfg(windows)]
    unsafe{
        #[link(name="psapi")]
        extern "system"{fn EmptyWorkingSet(process:windows_sys::Win32::Foundation::HANDLE)->i32;}
        let _=EmptyWorkingSet(windows_sys::Win32::System::Threading::GetCurrentProcess());
    }
    #[cfg(all(target_os="linux",target_env="gnu"))]
    unsafe{extern "C"{fn malloc_trim(pad:usize)->i32;}let _=malloc_trim(0);}
    #[cfg(target_os="macos")]
    unsafe{extern "C"{fn malloc_zone_pressure_relief(zone:*mut std::ffi::c_void,goal:usize)->usize;}let _=malloc_zone_pressure_relief(std::ptr::null_mut(),0);}
}

/// Retire an unused settings WebView only after it has stayed hidden for 30 seconds.
fn start_settings_idle_reaper(app:AppHandle){
    std::thread::spawn(move||{
        let mut hidden_since:Option<Instant>=None;
        let mut idle_since:Option<Instant>=None;let mut trimmed=false;
        let mut last_poll=SystemTime::now();
        loop{
            std::thread::sleep(Duration::from_secs(5));
            let now=SystemTime::now();let resumed=now.duration_since(last_poll).is_ok_and(|d|d>=Duration::from_secs(12));last_poll=now;
            let Ok(_guard)=SETTINGS_OPEN_LOCK.lock()else{continue;};
            if let Some(win)=app.get_webview_window("settings"){
                if win.is_visible().unwrap_or(true){hidden_since=None;}else{
                    let since=*hidden_since.get_or_insert_with(Instant::now);
                    if resumed||since.elapsed()>=Duration::from_secs(30){let _=win.destroy();hidden_since=None;}
                }
            }else{hidden_since=None;}
            let state=app.state::<AppState>();
            let paused=state.paused_guard.load(Ordering::Relaxed)||input_hook::system_locked();
            let obs_active=state.settings.lock().map(|s|s.obs_enabled).unwrap_or(true);
            let settings_visible=app.get_webview_window("settings").is_some_and(|w|w.is_visible().unwrap_or(true));
            if paused&&!settings_visible&&!obs_active&&!game_detect::is_game_active(){
                let since=*idle_since.get_or_insert_with(Instant::now);
                if !trimmed&&since.elapsed()>=Duration::from_secs(60){trimmed=true;drop(_guard);trim_own_idle_memory();}
            }else{idle_since=None;trimmed=false;}
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os="linux")]
    input_hook::linux_hook::initialize_xlib();
    #[cfg(windows)]
    if !win_wait_for_previous_pid_if_requested(){return;}

    // A normal duplicate launch still exits immediately. A known restart may wait
    // briefly for the previous process to release the OS-owned lock.
    let restart_requested=std::env::args().any(|arg|arg=="--wait-pid");
    let lock_result=if restart_requested{instance::acquire_with_retry(Duration::from_secs(5))}else{instance::acquire()};
    let _desktop_lock = match lock_result {
        Ok(Some(lock)) => lock,
        Ok(None) => {
            startup_note("instance-lock-already-held");
            eprintln!("TapPet is already running.");
            return;
        }
        Err(error) => {
            startup_note(&format!("instance-lock-failed: {error}"));
            eprintln!("Could not acquire TapPet instance lock: {error}");
            return;
        }
    };
    start_startup_log();
    #[cfg(target_os="linux")]
    linux_display::configure();
    let mut initial_settings = load_settings();
    // 每次啟動預設解除鎖定，避免使用者誤開穿透鎖定後，跨重啟或升級永久無法操作
    if initial_settings.click_through_locked {
        initial_settings.click_through_locked = false;
        save_settings(&initial_settings);
    }
    let settings_arc = Arc::new(Mutex::new(initial_settings.clone()));
    let menu_open = Arc::new(AtomicBool::new(false));
    let dragging = Arc::new(AtomicBool::new(false));
    let mcp_enabled = Arc::new(AtomicBool::new(initial_settings.mcp_enabled));
    let update_banner_open = Arc::new(AtomicBool::new(false));
    let paused_guard = Arc::new(AtomicBool::new(false));

    let settings_for_setup = settings_arc.clone();
    let menu_for_setup = menu_open.clone();
    let drag_for_setup = dragging.clone();
    let mcp_for_setup = mcp_enabled.clone();
    let banner_for_setup = update_banner_open.clone();
    let paused_for_setup = paused_guard.clone();

    #[cfg(windows)]
    if win_is_elevated()&&std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").is_none(){
        let dir=std::env::var_os("LOCALAPPDATA").map(std::path::PathBuf::from)
            .unwrap_or_else(config::app_data_dir).join("com.l1ng.tappet").join("EBWebView-Admin");
        if std::fs::create_dir_all(&dir).is_ok(){std::env::set_var("WEBVIEW2_USER_DATA_FOLDER",dir);}
    }
    #[cfg(windows)]
    win_job::initialize();
    let builder=tauri::Builder::default();
    // Tao 的 DeviceEvent 未被本程式使用。Windows 同一進程的 Raw Input 每種裝置只允許一個接收窗，
    // 先停用 Tao 的裝置註冊，再由獨立原生輸入執行緒接收，不干擾 WebView 的一般鍵鼠事件。
    #[cfg(windows)]
    let builder=builder.device_event_filter(tauri::DeviceEventFilter::Always);
    builder
        .manage(AppState {
            settings: settings_arc,
            menu_open,
            dragging,
            mcp_enabled,
            update_banner_open,
            paused_guard,
        })
        .setup(move |app| {
            let handle = app.handle().clone();
            let s = settings_for_setup.lock().unwrap().clone();

            #[cfg(target_os = "macos")]
            {
                let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            }

            if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_always_on_top(s.always_on_top);
                #[cfg(target_os = "macos")]
                {
                    let _ = win.set_visible_on_all_workspaces(true);
                    configure_macos_fullscreen_overlay(&win, s.always_on_top);
                }
                let (win_w, win_h) = window_dimensions(&s.keyboard_layout, s.scale);
                let _ = win.set_size(Size::Logical(LogicalSize::new(win_w, win_h)));
                if let (Some(x), Some(y)) = (s.x, s.y) {
                    let _ = win.set_position(PhysicalPosition::new(x, y));
                } else {
                    let sz = win.outer_size().unwrap_or(tauri::PhysicalSize::new(420, 440));
                    let sf = win.scale_factor().unwrap_or(1.0);
                    let (dx, dy) = default_bottom_right_position(sz.width as i32, sz.height as i32, sf);
                    let _ = win.set_position(PhysicalPosition::new(dx, dy));
                }
            }

            // Protect the first input events while the OS password detector initializes.
            #[cfg(any(windows,target_os="macos"))]
            input_hook::set_password_privacy_active(s.privacy_password_guard);
            if let Err(e)=obs::sync(&handle,s.obs_enabled){
                eprintln!("{e}"); let mut config=settings_for_setup.lock().unwrap();config.obs_enabled=false;save_settings(&config);
            }
            for (native,event) in [("tappet-settings","settings"),("tappet-cats","cats"),("tappet-cursor","cursor"),("tappet-pet-action","pet-action"),("tappet-companion-session","companion-session"),("tappet-calendar-action","calendar-action")] {
                handle.listen(native,move|ev|obs::broadcast(event,ev.payload()));
            }
            if let (Some(pin),Some(win))=(s.display_pin.as_deref(),handle.get_webview_window("main")){let _=displays::place(&win,pin);}
            displays::watch(handle.clone());
            game_detect::start_game_detection_watcher(handle.clone(),settings_for_setup.clone(),paused_for_setup.clone());
            handle.listen("tappet-game-active", |ev| { if let Ok(data)=serde_json::from_str::<serde_json::Value>(ev.payload()){obs::broadcast("game",if data.get("active").and_then(|v|v.as_bool())==Some(true){"true"}else{"false"});} });
            startup_note("main-window-created");
            tray::setup_tray(&handle, &s)?;
            startup_note("tray-created");
            #[cfg(target_os="linux")]
            input_hook::set_linux_keyboard_guard(s.privacy_password_guard);
            input_statistics::initialize();
            input_hook::start_global_hooks(handle.clone());
            privacy::start_password_privacy_watcher(
                handle.clone(),
                settings_for_setup.clone(),
                paused_for_setup.clone(),
            );
            start_hit_test_loop(
                handle.clone(),
                settings_for_setup,
                menu_for_setup,
                drag_for_setup,
                banner_for_setup,
                paused_for_setup,
            );
            start_storage_watcher(handle.clone());
            start_settings_idle_reaper(handle.clone());
            updater::start_background_update_checker(handle.clone());

            let http_handle = handle.clone();let activity_handle=handle.clone();
            let activity_rate=Mutex::new((std::time::Instant::now(),0u32));
            let mcp_port = if s.mcp_port == 0 { 27420 } else { s.mcp_port };
            mcp::start_http_mcp_server(mcp_port, mcp_for_setup, move || {
                reload_and_emit_all(&http_handle);
            },move |event|{
                let state=activity_handle.state::<AppState>();
                let environment=event.get("kind").is_some();
                let enabled={let settings=state.settings.lock().unwrap();if environment{settings.environment_signals}else{settings.ai_activity_enabled}};
                if !enabled||state.paused_guard.load(Ordering::Relaxed)||input_hook::system_locked()||input_hook::password_privacy_active(){
                    return Err("狀態功能未啟用、暫停或防窺中".into());
                }
                let mut rate=activity_rate.lock().map_err(|_|"AI 狀態暫時不可用".to_string())?;
                if rate.0.elapsed()>=Duration::from_secs(1){*rate=(std::time::Instant::now(),0);}
                if rate.1>=12{return Err("AI 狀態事件過於頻繁".into());}rate.1+=1;drop(rate);
                activity_handle.emit(if environment{"tappet-environment"}else{"tappet-ai-activity"},event.clone()).map_err(|e|e.to_string())?;
                if !environment{codex_hooks::record_dispatched(event);}
                obs::broadcast(if environment{"environment"}else{"ai-activity"},&event.to_string());
                Ok(())
            });

            if std::env::args().any(|a| a == "--demo") {
                let demo_handle = handle.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(1200));
                    let keys: &[u32] = &[0x46, 0x53, 0x41, 0x45, 0x20, 0xA0, 0x4B];
                    for &vk in keys {
                        let _ = demo_handle.emit(
                            "tappet-input",
                            serde_json::json!({ "kind": "keyDown", "vk": vk, "scan": 0, "repeat": false }),
                        );
                        std::thread::sleep(Duration::from_millis(100));
                        let _ = demo_handle.emit(
                            "tappet-input",
                            serde_json::json!({ "kind": "keyUp", "vk": vk, "scan": 0 }),
                        );
                    }
                    let _ = demo_handle.emit(
                        "tappet-input",
                        serde_json::json!({ "kind": "mouseMove", "x": 400, "y": 400, "nx": 0.25, "ny": 0.4 }),
                    );
                    let _ = demo_handle.emit(
                        "tappet-input",
                        serde_json::json!({ "kind": "mouseDown", "button": "left" }),
                    );
                    let _ = demo_handle.emit(
                        "tappet-input",
                        serde_json::json!({ "kind": "keyDown", "vk": 0x4B, "scan": 0, "repeat": false }),
                    );
                });
            }

            Ok(())
        })
        .on_window_event(|win,event|{
            if win.label()=="settings" {
                if let tauri::WindowEvent::CloseRequested {api,..}=event {
                    api.prevent_close();let _=win.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            input_statistics::get_input_statistics,
            input_statistics::set_input_statistics,
            input_statistics::clear_input_statistics,
            get_pet_power,
            get_cats,
            get_mcp_config,
            codex_hooks::get_codex_hook_status,
            codex_hooks::install_codex_hooks,
            codex_hooks::uninstall_codex_hooks,
            codex_hooks::get_codex_hook_diagnostics,
            codex_hooks::test_codex_hook,
            codex_hooks::report_codex_renderer,
            get_obs_source_url,
            list_displays,
            get_game_active,
            get_game_status,
            get_input_diagnostics,
            begin_input_trace,
            report_input_trace,
            set_windows_input_mode,
            get_privacy_active,
            get_privacy_presentation,
            get_render_visibility,
            restart_as_admin,
            get_app_version,
            update_settings,
            preview_pet_scale,
            open_settings_window,
            report_ui_error,
            report_ui_ready,
            set_menu_open,
            set_dragging,
            set_update_banner_open,
            save_window_pos,
            reset_position,
            create_desktop_shortcut,
            check_for_update,
            install_update,
            open_release_page,
            quit_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running TapPet");
}

#[cfg(all(test, windows))]
mod windows_zorder_tests {
    use super::*;
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DestroyWindow, SetWindowPos, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE,
        SWP_NOSIZE, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_POPUP,
    };

    #[test]
    fn detects_and_recovers_topmost_zorder_without_stealing_focus() {
        let class_name: Vec<u16> = "STATIC\0".encode_utf16().collect();
        let title: Vec<u16> = "TapPetZOrderTest\0".encode_utf16().collect();
        unsafe {
            let hinst = GetModuleHandleW(std::ptr::null());
            let ex = WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
            let model = CreateWindowExW(
                ex,
                class_name.as_ptr(),
                title.as_ptr(),
                WS_POPUP,
                100,
                100,
                200,
                200,
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                hinst,
                std::ptr::null(),
            );
            let fg = CreateWindowExW(
                ex,
                class_name.as_ptr(),
                title.as_ptr(),
                WS_POPUP,
                120,
                120,
                200,
                200,
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                hinst,
                std::ptr::null(),
            );
            assert!(!model.is_null() && !fg.is_null());
            assert!(win_is_topmost(model));
            assert!(win_is_topmost(fg));

            // 將模擬的前景最上層視窗放到模型上方
            SetWindowPos(
                fg,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
            assert!(
                win_window_is_above(fg, model),
                "expected fg topmost window to be detected above model"
            );

            // 將模型重新設為 HWND_TOPMOST（與 win_gentle_reassert_topmost 相同）
            SetWindowPos(
                model,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
            assert!(
                !win_window_is_above(fg, model),
                "expected model to sit above fg after HWND_TOPMOST reassert"
            );

            // 移開前景視窗，使矩形不再重疊（例如移至其他螢幕）
            SetWindowPos(fg, HWND_TOPMOST, 2000, 2000, 200, 200, SWP_NOACTIVATE);
            assert!(
                !win_window_is_above(fg, model),
                "non-overlapping fg window should never trigger topmost reorder"
            );

            let _ = DestroyWindow(fg);
            let _ = DestroyWindow(model);
        }

        // 確認權限提升狀態查詢可安全執行且不會觸發 panic
        let _ = win_is_elevated();
    }
}

#[cfg(test)]
mod startup_window_tests {
    #[test]
    fn scale_preview_preserves_bottom_right_across_repeated_changes(){
        use super::*;
        let anchor=(1920,1040);
        for scale in [0.2,0.5,1.0,1.5,0.8,1.0] {
            let (x,y)=scale_preview_position(anchor,"laptop",scale,1.25);
            let (w,h)=window_dimensions("laptop",scale);
            assert_eq!((x+(w*1.25).round() as i32,y+(h*1.25).round() as i32),anchor);
        }
    }
    #[test]
    fn settings_are_lazy_and_webview_browser_arguments_match(){
        let cfg:serde_json::Value=serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let windows=cfg["app"]["windows"].as_array().unwrap();
        let main=windows.iter().find(|v|v["label"]=="main").unwrap();
        let settings=windows.iter().find(|v|v["label"]=="settings").unwrap();
        assert_eq!(settings["create"],false);
        assert_eq!(settings["decorations"],false);
        let html=include_str!("../../index.html");
        assert!(html.contains("settings-minimize") && html.contains("settings-maximize") && html.contains("settings-close"));
        assert!(html.contains("settings-header\" data-tauri-drag-region"));
        assert_eq!(settings["additionalBrowserArgs"],main["additionalBrowserArgs"]);
    }
}
