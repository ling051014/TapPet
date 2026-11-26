use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

fn default_cat_breed() -> String {
    "black".to_string()
}

fn default_mcp_enabled() -> bool {
    true
}

fn default_privacy_password_guard() -> bool {
    true
}

fn default_mcp_port() -> u16 {
    27420
}

pub fn default_keyboard_layout() -> String {
    "laptop".to_string()
}

pub fn normalize_keyboard_layout(raw: &str) -> String {
    if raw.trim() == "108" {
        "108".to_string()
    } else {
        "laptop".to_string()
    }
}

pub fn default_bubble_input_mode() -> String {
    "auto".to_string()
}

pub fn normalize_bubble_input_mode(raw: &str) -> String {
    match raw.trim() {
        "english" | "zhuyin" => raw.trim().to_string(),
        _ => default_bubble_input_mode(),
    }
}

pub fn default_keyboard_orientation() -> String {
    "cat".to_string()
}

pub fn normalize_keyboard_orientation(raw: &str) -> String {
    if raw.trim() == "viewer" {
        "viewer".to_string()
    } else {
        "cat".to_string()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct KeyboardColors {
    pub shell: String, pub key: String, pub accent: String, pub pressed: String,
}
impl Default for KeyboardColors {
    fn default() -> Self { Self { shell:"#353041".into(),key:"#f5efff".into(),accent:"#aa8fd5".into(),pressed:"#edc45e".into() } }
}
impl KeyboardColors {
    fn normalize(&mut self) {
        fn color(value:&mut String,fallback:String) {
            let trimmed=value.trim();
            if trimmed.len()==7 && trimmed.starts_with('#') && trimmed.as_bytes()[1..].iter().all(|b|b.is_ascii_hexdigit()) { *value=trimmed.to_ascii_lowercase(); }
            else { *value=fallback; }
        }
        let d=Self::default();
        color(&mut self.shell,d.shell);color(&mut self.key,d.key);color(&mut self.accent,d.accent);color(&mut self.pressed,d.pressed);
        // 舊版預設色票更新成對比按下色；非預設自訂色保持不變。
        const LEGACY: [(&str,&str,&str,&str,&str);7] = [
            ("#24262c","#f8f8f5","#f4a524","#d2f244","#5694e8"),
            ("#30302c","#fffcf5","#df884d","#f6b478","#70a9c2"),
            ("#293934","#f0faf4","#66b99a","#a0e1c9","#e88b91"),
            ("#353041","#f5efff","#aa8fd5","#c9b9f1","#edc45e"),
            ("#3d302e","#fff3ec","#e79a7c","#ffc2a2","#62b5bf"),
            ("#2b3846","#f0f8ff","#76abd7","#a8d5fa","#eea15c"),
            ("#17181d","#41434b","#b492ec","#9bdfd2","#c5df69"),
        ];
        for (shell,key,accent,pressed,next) in LEGACY {
            if self.shell == shell && self.key == key && self.accent == accent && self.pressed == pressed {
                self.pressed = next.into();
                break;
            }
        }
        // 舊蜜桃色票完整吻合時，遷移至新版莓粉色；其餘自訂色不變。
        if self.shell == "#3d302e" && self.key == "#fff3ec"
            && self.accent == "#e79a7c" && self.pressed == "#62b5bf" {
            self.shell="#52333c".into();
            self.key="#ffe2d6".into();
            self.accent="#d36691".into();
            self.pressed="#54c5bd".into();
        }
        if self.shell=="#17212b" && self.key=="#2b3948" &&
            ((self.accent=="#56e0dc" && self.pressed=="#ffba7e")||
             (self.accent=="#2b3948" && self.pressed=="#7045a0")) {
            self.accent="#347c91".into(); self.pressed="#7045a0".into();
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub x: Option<i32>,
    pub y: Option<i32>,
    pub scale: f64,
    pub always_on_top: bool,
    pub click_through_locked: bool,
    pub show_key_bubbles: bool,
    #[serde(default = "default_bubble_input_mode")]
    pub bubble_input_mode: String,
    pub sound_enabled: bool,
    pub autostart: bool,
    #[serde(default = "default_cat_breed")]
    pub cat_breed: String,
    #[serde(default = "default_mcp_enabled")]
    pub mcp_enabled: bool,
    #[serde(default = "default_mcp_port")]
    pub mcp_port: u16,
    #[serde(default = "default_keyboard_layout")]
    pub keyboard_layout: String,
    #[serde(default = "default_keyboard_orientation")]
    pub keyboard_orientation: String,
    #[serde(default)]
    pub keyboard_colors: KeyboardColors,
    #[serde(default = "default_privacy_password_guard")]
    pub privacy_password_guard: bool,
    #[serde(default = "default_render_mode")]
    pub render_mode: String,
    #[serde(default = "default_performance_mode")]
    pub performance_mode: String,
    #[serde(default = "default_sleep_delay")]
    pub sleep_delay_seconds: u32,
    #[serde(default = "default_collar_color")]
    pub collar_color: String,
    #[serde(default)]
    pub headphones: bool,
    #[serde(default = "default_tail_key_mode")]
    pub tail_key_mode: String,
    #[serde(default = "default_tail_key_ids")]
    pub tail_key_ids: Vec<String>,
    #[serde(default)]
    pub obs_enabled: bool,
    #[serde(default)]
    pub headphone_auto: bool,
    #[serde(default)]
    pub display_pin: Option<String>,
}

fn default_render_mode() -> String { "2d".into() }
fn default_performance_mode() -> String { "auto".into() }
fn default_sleep_delay() -> u32 { 28 }
fn default_collar_color() -> String { "none".into() }
fn default_tail_key_mode() -> String { "off".into() }
fn default_tail_key_ids() -> Vec<String> { vec!["space".into(),"enter".into()] }
pub fn normalize_render_settings(s: &mut AppSettings) {
    s.keyboard_colors.normalize();
    if s.render_mode != "3d" { s.render_mode = default_render_mode(); }
    if s.performance_mode != "smooth" { s.performance_mode = default_performance_mode(); }
    if s.sleep_delay_seconds != 0 { s.sleep_delay_seconds = s.sleep_delay_seconds.clamp(10,600); }
    if s.collar_color.len()==7 && s.collar_color.starts_with('#') && s.collar_color.as_bytes()[1..].iter().all(|b|b.is_ascii_hexdigit()) {
        s.collar_color=s.collar_color.to_ascii_lowercase();
    } else if !matches!(s.collar_color.as_str(), "none"|"red"|"blue"|"pink"|"green") {
        s.collar_color=default_collar_color();
    }
    if !matches!(s.tail_key_mode.as_str(),"smart"|"edge"|"custom"|"off") { s.tail_key_mode = default_tail_key_mode(); }
    s.tail_key_ids = s.tail_key_ids.iter().map(|v|v.trim().to_ascii_lowercase()).filter(|v| !v.is_empty() && v.len()<=32 && v.chars().all(|c| c.is_ascii_alphanumeric() || c=='-' || c=='_')).take(108).collect();
    s.tail_key_ids.sort(); s.tail_key_ids.dedup();
    if s.display_pin.as_ref().is_some_and(|v|v.len()>512||v.is_empty()) {s.display_pin=None;}
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            x: None,
            y: None,
            scale: 1.0,
            always_on_top: true,
            click_through_locked: false,
            show_key_bubbles: true,
            bubble_input_mode: default_bubble_input_mode(),
            sound_enabled: true,
            autostart: false,
            cat_breed: default_cat_breed(),
            mcp_enabled: default_mcp_enabled(),
            mcp_port: default_mcp_port(),
            keyboard_layout: default_keyboard_layout(),
            keyboard_orientation: default_keyboard_orientation(),
            keyboard_colors: KeyboardColors::default(),
            privacy_password_guard: default_privacy_password_guard(),
            render_mode: default_render_mode(), performance_mode: default_performance_mode(), sleep_delay_seconds: default_sleep_delay(),
            collar_color: default_collar_color(), headphones: false, tail_key_mode: default_tail_key_mode(), tail_key_ids: default_tail_key_ids(), obs_enabled: false, headphone_auto: false, display_pin: None,
        }
    }
}

pub fn app_data_dir() -> PathBuf {
    #[cfg(windows)]
    {
        let base = std::env::var("APPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("."));
        base.join("kuro-cat-pet")
    }
    #[cfg(target_os = "macos")]
    {
        let home = std::env::var("HOME")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("."));
        home.join("Library")
            .join("Application Support")
            .join("kuro-cat-pet")
    }
    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        let home = std::env::var("HOME")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("."));
        home.join(".config").join("kuro-cat-pet")
    }
}

pub fn config_path() -> PathBuf {
    app_data_dir().join("settings.json")
}

pub fn load_settings() -> AppSettings {
    let path = config_path();
    if let Ok(content) = fs::read_to_string(&path) {
        if let Ok(mut parsed) = serde_json::from_str::<AppSettings>(&content) {
            parsed.scale = parsed.scale.clamp(0.20, 1.50);
            parsed.bubble_input_mode = normalize_bubble_input_mode(&parsed.bubble_input_mode);
            parsed.keyboard_layout = normalize_keyboard_layout(&parsed.keyboard_layout);
            normalize_render_settings(&mut parsed);
            if !crate::cats::cat_exists(&parsed.cat_breed) {
                parsed.cat_breed = default_cat_breed();
            }
            return parsed;
        }
    }
    AppSettings::default()
}

pub fn save_settings(settings: &AppSettings) {
    #[cfg(target_os="linux")]
    crate::input_hook::set_linux_keyboard_guard(settings.privacy_password_guard);
    let path = config_path();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(settings) {
        let _ = fs::write(path, json);
    }
}

#[cfg(windows)]
pub fn set_windows_autostart(enabled: bool) -> Result<(), String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_SET_VALUE, REG_SZ,
    };

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    let subkey = to_wide("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
    let value_name = to_wide("KuroCat-TW");

    unsafe {
        let mut hkey: HKEY = std::ptr::null_mut();
        let status = RegOpenKeyExW(
            HKEY_CURRENT_USER,
            subkey.as_ptr(),
            0,
            KEY_SET_VALUE,
            &mut hkey,
        );
        if status != 0 {
            return Err(format!("RegOpenKeyExW failed with code {}", status));
        }

        let result = if enabled {
            let exe = std::env::current_exe()
                .map_err(|e| e.to_string())?
                .to_string_lossy()
                .to_string();
            let quoted = format!("\"{}\"", exe);
            let data = to_wide(&quoted);
            let byte_len = (data.len() * std::mem::size_of::<u16>()) as u32;
            let st = RegSetValueExW(
                hkey,
                value_name.as_ptr(),
                0,
                REG_SZ,
                data.as_ptr() as *const u8,
                byte_len,
            );
            if st == 0 {
                Ok(())
            } else {
                Err(format!("RegSetValueExW failed with code {}", st))
            }
        } else {
            let _ = RegDeleteValueW(hkey, value_name.as_ptr());
            Ok(())
        };

        RegCloseKey(hkey);
        result
    }
}

#[cfg(target_os = "macos")]
pub fn set_windows_autostart(enabled: bool) -> Result<(), String> {
    let home = std::env::var("HOME").map_err(|e| e.to_string())?;
    let agents_dir = PathBuf::from(home).join("Library").join("LaunchAgents");
    let plist_path = agents_dir.join("com.l1ng.kurocat.tw.plist");

    if enabled {
        fs::create_dir_all(&agents_dir).map_err(|e| e.to_string())?;
        let exe = std::env::current_exe()
            .map_err(|e| e.to_string())?
            .to_string_lossy()
            .to_string();
        let plist = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.l1ng.kurocat.tw</string>
    <key>ProgramArguments</key>
    <array>
        <string>{}</string>
    </array>
    <key>RunAtLoad</key>
    <true/>
</dict>
</plist>
"#,
            exe
        );
        fs::write(plist_path, plist).map_err(|e| e.to_string())
    } else {
        if plist_path.exists() {
            let _ = fs::remove_file(plist_path);
        }
        Ok(())
    }
}

#[cfg(target_os="linux")]
pub fn set_windows_autostart(enabled:bool)->Result<(),String>{
    let config=std::env::var_os("XDG_CONFIG_HOME").map(PathBuf::from)
        .filter(|p|p.is_absolute()).or_else(||std::env::var_os("HOME").map(|h|PathBuf::from(h).join(".config"))).ok_or("找不到使用者設定目錄")?;
    let dir=config.join("autostart");let file=dir.join("com.l1ng.kurocat.tw.desktop");
    if !enabled {return match fs::remove_file(file){Ok(())=>Ok(()),Err(e) if e.kind()==std::io::ErrorKind::NotFound=>Ok(()),Err(e)=>Err(e.to_string())};}
    let exe=std::env::var_os("APPIMAGE").map(PathBuf::from).filter(|p|p.is_absolute()&&p.is_file())
        .or_else(||std::env::current_exe().ok()).ok_or("找不到執行檔")?;
    let exe=exe.to_str().ok_or("執行檔路徑不是 UTF-8")?;
    if exe.contains('\n')||exe.contains('\r'){return Err("執行檔路徑含換行".into());}
    let escaped=exe.replace('%',"%%").replace('\\',"\\\\").replace('"',"\\\"").replace('`',"\\`").replace('

#[cfg(windows)]
pub fn create_desktop_shortcut() -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let exe_path = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_str = exe_path.to_string_lossy().replace('\'', "''");
    let work_dir = exe_path
        .parent()
        .map(|p| p.to_string_lossy().replace('\'', "''"))
        .unwrap_or_default();

    let script = format!(
        "$desktop = [Environment]::GetFolderPath('Desktop'); \
         $lnk = Join-Path $desktop 'KuroCat-TW.lnk'; \
         $ws = New-Object -ComObject WScript.Shell; \
         $s = $ws.CreateShortcut($lnk); \
         $s.TargetPath = '{exe}'; \
         $s.WorkingDirectory = '{wd}'; \
         $s.IconLocation = '{exe},0'; \
         $s.Description = 'KuroCat-TW Desktop Companion'; \
         $s.Save(); \
         Write-Output $lnk",
        exe = exe_str,
        wd = work_dir,
    );

    let output = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("Failed to invoke PowerShell: {}", e))?;

    if output.status.success() {
        let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
        Ok(path)
    } else {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        Err(if err.is_empty() {
            "Failed to create desktop shortcut".to_string()
        } else {
            err
        })
    }
}

#[cfg(not(windows))]
pub fn create_desktop_shortcut() -> Result<String, String> {
    Ok("Desktop shortcut is managed via Applications on this OS".to_string())
}

#[cfg(test)]
mod keyboard_color_tests {
    use super::*;
    #[test] fn old_color_settings_migrate_without_losing_custom_colors(){
        let mut preset:KeyboardColors=serde_json::from_value(serde_json::json!({
            "shell":"#353041","key":"#f5efff","modifier":"#ded3ef","accent":"#aa8fd5","pressed":"#c9b9f1"
        })).unwrap();
        preset.normalize();
        assert_eq!(preset.pressed,"#edc45e");
        let json=serde_json::to_value(&preset).unwrap();
        assert_eq!(json.as_object().unwrap().len(),4);
        assert!(json.get("modifier").is_none());
        let mut custom:KeyboardColors=serde_json::from_value(serde_json::json!({
            "shell":"#123456","key":"#abcdef","modifier":"#999999","accent":"#fedcba","pressed":"#fed123"
        })).unwrap();
        custom.normalize();
        assert_eq!(custom.pressed,"#fed123");
        assert_eq!(custom.shell,"#123456");
    }
    #[test] fn keyboard_colors_default_and_normalize(){
        let mut s:AppSettings=serde_json::from_value(serde_json::to_value(AppSettings::default()).unwrap()).unwrap();
        assert_eq!(s.keyboard_colors.shell,"#353041");
        s.keyboard_colors.key="#AABBCC".into();s.keyboard_colors.shell="invalid".into();normalize_render_settings(&mut s);
        assert_eq!(s.keyboard_colors.key,"#aabbcc");assert_eq!(s.keyboard_colors.shell,"#353041");
        let mut old=serde_json::to_value(&s).unwrap();old.as_object_mut().unwrap().remove("keyboardColors");
        let restored:AppSettings=serde_json::from_value(old).unwrap();assert_eq!(restored.keyboard_colors.key,"#f5efff");
    }
}

#[cfg(test)]
mod keyboard_layout_migration_tests {
    use super::*;
    #[test]
    fn laptop_is_default_and_legacy_compact_migrates() {
        assert_eq!(default_keyboard_layout(),"laptop");
        assert_eq!(normalize_keyboard_layout("65"),"laptop");
        assert_eq!(normalize_keyboard_layout("laptop"),"laptop");
        assert_eq!(normalize_keyboard_layout("108"),"108");
        assert_eq!(AppSettings::default().keyboard_layout,"laptop");
    }
}
,"\\$");
    fs::create_dir_all(dir).map_err(|e|e.to_string())?;
    fs::write(file,format!("[Desktop Entry]\nType=Application\nName=KuroCat-TW\nExec=\"{}\"\nTerminal=false\nX-GNOME-Autostart-enabled=true\n",escaped)).map_err(|e|e.to_string())
}
#[cfg(all(not(windows),not(target_os="macos"),not(target_os="linux")))]
pub fn set_windows_autostart(_enabled:bool)->Result<(),String>{Err("此平台尚不支援開機啟動".into())}

#[cfg(windows)]
pub fn create_desktop_shortcut() -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let exe_path = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_str = exe_path.to_string_lossy().replace('\'', "''");
    let work_dir = exe_path
        .parent()
        .map(|p| p.to_string_lossy().replace('\'', "''"))
        .unwrap_or_default();

    let script = format!(
        "$desktop = [Environment]::GetFolderPath('Desktop'); \
         $lnk = Join-Path $desktop 'KuroCat-TW.lnk'; \
         $ws = New-Object -ComObject WScript.Shell; \
         $s = $ws.CreateShortcut($lnk); \
         $s.TargetPath = '{exe}'; \
         $s.WorkingDirectory = '{wd}'; \
         $s.IconLocation = '{exe},0'; \
         $s.Description = 'KuroCat-TW Desktop Companion'; \
         $s.Save(); \
         Write-Output $lnk",
        exe = exe_str,
        wd = work_dir,
    );

    let output = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("Failed to invoke PowerShell: {}", e))?;

    if output.status.success() {
        let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
        Ok(path)
    } else {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        Err(if err.is_empty() {
            "Failed to create desktop shortcut".to_string()
        } else {
            err
        })
    }
}

#[cfg(not(windows))]
pub fn create_desktop_shortcut() -> Result<String, String> {
    Ok("Desktop shortcut is managed via Applications on this OS".to_string())
}

#[cfg(test)]
mod keyboard_color_tests {
    use super::*;
    #[test] fn old_color_settings_migrate_without_losing_custom_colors(){
        let mut preset:KeyboardColors=serde_json::from_value(serde_json::json!({
            "shell":"#353041","key":"#f5efff","modifier":"#ded3ef","accent":"#aa8fd5","pressed":"#c9b9f1"
        })).unwrap();
        preset.normalize();
        assert_eq!(preset.pressed,"#edc45e");
        let json=serde_json::to_value(&preset).unwrap();
        assert_eq!(json.as_object().unwrap().len(),4);
        assert!(json.get("modifier").is_none());
        let mut custom:KeyboardColors=serde_json::from_value(serde_json::json!({
            "shell":"#123456","key":"#abcdef","modifier":"#999999","accent":"#fedcba","pressed":"#fed123"
        })).unwrap();
        custom.normalize();
        assert_eq!(custom.pressed,"#fed123");
        assert_eq!(custom.shell,"#123456");
    }
    #[test] fn keyboard_colors_default_and_normalize(){
        let mut s:AppSettings=serde_json::from_value(serde_json::to_value(AppSettings::default()).unwrap()).unwrap();
        assert_eq!(s.keyboard_colors.shell,"#353041");
        s.keyboard_colors.key="#AABBCC".into();s.keyboard_colors.shell="invalid".into();normalize_render_settings(&mut s);
        assert_eq!(s.keyboard_colors.key,"#aabbcc");assert_eq!(s.keyboard_colors.shell,"#353041");
        let mut old=serde_json::to_value(&s).unwrap();old.as_object_mut().unwrap().remove("keyboardColors");
        let restored:AppSettings=serde_json::from_value(old).unwrap();assert_eq!(restored.keyboard_colors.key,"#f5efff");
    }
}

#[cfg(test)]
mod keyboard_layout_migration_tests {
    use super::*;
    #[test]
    fn laptop_is_default_and_legacy_compact_migrates() {
        assert_eq!(default_keyboard_layout(),"laptop");
        assert_eq!(normalize_keyboard_layout("65"),"laptop");
        assert_eq!(normalize_keyboard_layout("laptop"),"laptop");
        assert_eq!(normalize_keyboard_layout("108"),"108");
        assert_eq!(AppSettings::default().keyboard_layout,"laptop");
    }
}
