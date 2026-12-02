//! Lightweight, anti-cheat-safe automatic game detector for TapPet gaming headphones.
//!
//! - Read-only foreground window/executable metadata query ONLY (never injects DLLs, never opens
//!   game memory, uses `PROCESS_QUERY_LIMITED_INFORMATION` on Windows).
//! - Runs for adaptive rendering or automatic headphones while not paused (~1.8 s polling).
//! - Includes an ~7s Alt-Tab grace period so briefly switching to WeChat/browser doesn't flicker
//!   the headphones off and back on.

use crate::config::AppSettings;
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

static GAME_ACTIVE: AtomicBool = AtomicBool::new(false);
static GAME_NAME: Mutex<Option<String>> = Mutex::new(None);
static NEEDS_ADMIN:AtomicBool=AtomicBool::new(false);
// 診斷只記錄本次前景探針的分類，不將 Alt-Tab 緩衝算成實際辨識。
static FOREGROUND_KIND:std::sync::atomic::AtomicU8=std::sync::atomic::AtomicU8::new(0);
pub(crate) fn foreground_kind()->u8{FOREGROUND_KIND.load(Ordering::Relaxed)}
fn observed_kind(name:Option<&str>)->u8{match name{None=>0,Some("Genshin Impact"|"原神")=>2,Some(_)=>1}}
pub fn current_status()->GameActivePayload{GameActivePayload{active:is_game_active(),game_name:GAME_NAME.lock().ok().and_then(|v|v.clone()),needs_admin:NEEDS_ADMIN.load(Ordering::Relaxed)}}

pub fn is_game_active() -> bool {
    GAME_ACTIVE.load(Ordering::Relaxed)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameActivePayload {
    pub active: bool,
    pub game_name: Option<String>,
    pub needs_admin:bool,
}

// 僅在有明確權限證據時提示；不因無法讀取程序就猜測管理員權限。
pub fn should_suggest_admin(exe:&str,game:bool,target_elevated:bool,self_elevated:bool)->bool{
    let lower=exe.replace('/',"\\").to_ascii_lowercase();
    let name=lower.rsplit('\\').next().unwrap_or("");
    game&&target_elevated&&!self_elevated&&!name.is_empty()&&
        !matches!(name,"valorant-win64-shipping.exe"|"deltaforceclient-win64-shipping.exe"|"df_client.exe"|"league of legends.exe")
}

/// Known non-game apps (browsers, video players, office, chat, IDEs, streaming tools) that must
/// NEVER trigger gaming headphones even when playing fullscreen video or running hardware acceleration.
const EXCLUDED_EXES: &[&str] = &[
    "tappet.exe",
    "explorer.exe",
    "searchhost.exe",
    "shellexperiencehost.exe",
    "startmenuexperiencehost.exe",
    "lockapp.exe",
    "applicationframehost.exe",
    "dwm.exe",
    "taskmgr.exe",
    // Browsers
    "chrome.exe",
    "msedge.exe",
    "firefox.exe",
    "brave.exe",
    "opera.exe",
    "vivaldi.exe",
    "arc.exe",
    "360chrome.exe",
    "360chromex.exe",
    "qqbrowser.exe",
    "sogouexplorer.exe",
    "quark.exe",
    // Media & video players
    "vlc.exe",
    "potplayermini64.exe",
    "potplayermini.exe",
    "mpv.exe",
    "mpc-hc64.exe",
    "mpc-be64.exe",
    "wmplayer.exe",
    "bilibili.exe",
    "douyin.exe",
    "qiyi.exe",
    "iqiyi.exe",
    "youkumedia.exe",
    "qqlive.exe",
    "cloudmusic.exe",
    "qqmusic.exe",
    "spotify.exe",
    // Office / productivity / chat / streaming
    "powerpnt.exe",
    "winword.exe",
    "excel.exe",
    "wps.exe",
    "wpp.exe",
    "et.exe",
    "acrobat.exe",
    "code.exe",
    "cursor.exe",
    "devenv.exe",
    "idea64.exe",
    "wechat.exe",
    "weixin.exe",
    "qq.exe",
    "tim.exe",
    "dingtalk.exe",
    "feishu.exe",
    "lark.exe",
    "slack.exe",
    "discord.exe",
    "zoom.exe",
    "wemeetapp.exe",
    "obs64.exe",
    "obs32.exe",
    // CAD、3D、繪圖與擷取工具即使使用全螢幕 GPU 也不是遊戲。
    "acad.exe", "acadlt.exe", "inventor.exe", "revit.exe", "sldworks.exe",
    "fusion360.exe", "blender.exe", "photoshop.exe", "clipstudiopaint.exe",
    "snippingtool.exe", "sharex.exe", "screenclippinghost.exe",
    "mstsc.exe",
    "mstscax.exe",
    "windowsterminal.exe",
    "cmd.exe",
    "powershell.exe",
    "pwsh.exe",
    // Game store launchers themselves (should wait until actual game launches)
    "steam.exe",
    "steamwebhelper.exe",
    "epicgameslauncher.exe",
    "wegame.exe",
    "tgp_daemon.exe",
    "riotclientservices.exe",
    "riotclientux.exe",
    "battle.net.exe",
    "hyp.exe",
    "hoyoplay.exe",
    "launcher.exe",
    "upc.exe",
    "eadesktop.exe",
];

/// Popular PC games (MOBA, FPS, Battle Royale, Action/RPG, Gacha, Sandbox, Indie, Rhythm, Party).
const KNOWN_GAME_EXES: &[(&str, &str)] = &[
    // MOBA & Competitive FPS / Battle Royale
    ("ts4_x64.exe", "The Sims 4"),
    ("ts4_dx9_x64.exe", "The Sims 4"),
    ("ts4.exe", "The Sims 4"),
    ("league of legends.exe", "League of Legends"),
    ("valorant-win64-shipping.exe", "VALORANT"),
    ("cs2.exe", "Counter-Strike 2"),
    ("csgo.exe", "CS:GO"),
    ("dota2.exe", "Dota 2"),
    ("r5apex.exe", "Apex Legends"),
    ("r5apex_dx12.exe", "Apex Legends"),
    ("tslgame.exe", "PUBG"),
    ("overwatch.exe", "Overwatch"),
    ("narakabladepoint.exe", "Naraka: Bladepoint"),
    ("deltaforceclient-win64-shipping.exe", "Delta Force"),
    ("df_client.exe", "Delta Force"),
    ("crossfire.exe", "CrossFire"),
    ("crossfire_x64.exe", "CrossFire"),
    ("dnf.exe", "DNF"),
    ("rainbowsix.exe", "Rainbow Six Siege"),
    ("rainbowsix_vulkan.exe", "Rainbow Six Siege"),
    ("rainbowsix_be.exe", "Rainbow Six Siege"),
    ("fortniteclient-win64-shipping.exe", "Fortnite"),
    ("cod.exe", "Call of Duty"),
    ("bf2042.exe", "Battlefield 2042"),
    ("deadlock.exe", "Deadlock"),
    ("discovery.exe", "THE FINALS"),
    ("escapefromtarkov.exe", "Escape from Tarkov"),
    ("worldoftanks.exe", "World of Tanks"),
    ("aces.exe", "War Thunder"),
    ("marvel-win64-shipping.exe", "Marvel Rivals"),
    // RPG / Open World / Gacha / Action
    ("genshinimpact.exe", "Genshin Impact"),
    ("yuanshen.exe", "原神"),
    ("starrail.exe", "崩壞：星穹鐵道"),
    ("zenlesszonezero.exe", "絕區零"),
    ("honkai3rd.exe", "崩壞3"),
    ("bh3.exe", "崩壞3"),
    ("client-win64-shipping.exe", "鳴潮"),
    ("b1-win64-shipping.exe", "黑神話：悟空"),
    ("eldenring.exe", "Elden Ring"),
    ("sekiro.exe", "Sekiro"),
    ("darksoulsiii.exe", "Dark Souls III"),
    ("cyberpunk2077.exe", "Cyberpunk 2077"),
    ("gta5.exe", "GTA V"),
    ("gta5_enhanced.exe", "GTA V"),
    ("rdr2.exe", "Red Dead Redemption 2"),
    ("witcher3.exe", "The Witcher 3"),
    ("bg3.exe", "Baldur's Gate 3"),
    ("bg3_dx11.exe", "Baldur's Gate 3"),
    ("monsterhunterwilds.exe", "Monster Hunter Wilds"),
    ("monsterhunterworld.exe", "Monster Hunter: World"),
    ("monsterhunterrise.exe", "Monster Hunter Rise"),
    ("palworld-win64-shipping.exe", "Palworld"),
    ("helldivers2.exe", "Helldivers 2"),
    ("wow.exe", "World of Warcraft"),
    ("wowclassic.exe", "WoW Classic"),
    ("ffxiv_dx11.exe", "Final Fantasy XIV"),
    ("diablo iv.exe", "Diablo IV"),
    ("pathofexile.exe", "Path of Exile"),
    ("pathofexile2.exe", "Path of Exile 2"),
    ("pathofexilesteam.exe", "Path of Exile"),
    ("lostark.exe", "Lost Ark"),
    ("jx3client.exe", "劍網3"),
    ("jx3clientx64.exe", "劍網3"),
    ("nsh.exe", "逆水寒"),
    ("hearthstone.exe", "Hearthstone"),
    ("nikke.exe", "NIKKE"),
    ("identityv.exe", "第五人格"),
    ("yys.exe", "陰陽師"),
    // Sandbox / Indie / Rhythm / Strategy / Party
    ("minecraft.windows.exe", "Minecraft"),
    ("robloxplayerbeta.exe", "Roblox"),
    ("osu!.exe", "osu!"),
    ("terraria.exe", "Terraria"),
    ("stardew valley.exe", "Stardew Valley"),
    ("hollow_knight.exe", "Hollow Knight"),
    ("celeste.exe", "Celeste"),
    ("hades.exe", "Hades"),
    ("hades2.exe", "Hades II"),
    ("balatro.exe", "Balatro"),
    ("among us.exe", "Among Us"),
    ("lethal company.exe", "Lethal Company"),
    ("partyanimals.exe", "Party Animals"),
    ("factorio.exe", "Factorio"),
    ("rimworldwin64.exe", "RimWorld"),
    ("civilizationvi.exe", "Civilization VI"),
    ("civilizationvii.exe", "Civilization VII"),
    ("eurotrucks2.exe", "Euro Truck Simulator 2"),
    ("forzahorizon5.exe", "Forza Horizon 5"),
    ("fc24.exe", "EA SPORTS FC 24"),
    ("fc25.exe", "EA SPORTS FC 25"),
    ("nba2k25.exe", "NBA 2K25"),
    ("splitfiction.exe", "Split Fiction"),
    ("ittakestwo.exe", "It Takes Two"),
    ("dontstarve_steam_x64.exe", "Don't Starve Together"),
    ("human.exe", "Human: Fall Flat"),
    ("fallguys_client_game.exe", "Fall Guys"),
    ("rocketleague.exe", "Rocket League"),
    ("deadbydaylight-win64-shipping.exe", "Dead by Daylight"),
    ("phasmophobia.exe", "Phasmophobia"),
    ("rustclient.exe", "Rust"),
    ("valheim.exe", "Valheim"),
    ("subnautica.exe", "Subnautica"),
    ("left4dead2.exe", "Left 4 Dead 2"),
    ("hl2.exe", "Half-Life 2"),
    ("tf_win64.exe", "Team Fortress 2"),
    ("destiny2.exe", "Destiny 2"),
    ("warframe.x64.exe", "Warframe"),
];

const GAME_LIBRARY_PATH_MARKERS: &[&str] = &[
    "\\steamapps\\common\\",
    "\\epic games\\",
    "\\riot games\\",
    "\\wegameapps\\",
    "\\rail_apps\\",
    "\\hoyoplay\\games\\",
    "\\mihoyo\\",
    "\\ubisoft game launcher\\games\\",
    "\\ea games\\",
    "\\xboxgames\\",
    "\\gog galaxy\\games\\",
    "\\blizzard\\",
];

const NON_GAME_HELPER_WORDS: &[&str] = &[
    "launcher",
    "updater",
    "update",
    "crash",
    "reporter",
    "unins",
    "setup",
    "install",
    "redist",
    "vcredist",
    "anticheat",
    "helper",
    "cef",
    "webhelper",
    "config",
    "overlay",
    "patcher",
];

fn clean_display_name(exe_name: &str, window_title: &str) -> String {
    let title = window_title.trim();
    if !title.is_empty() && title.chars().count() <= 48 {
        return title.to_string();
    }
    exe_name
        .trim_end_matches(".exe")
        .trim_end_matches(".EXE")
        .to_string()
}

// 完整程序路徑不可讀時，只依同一 PID 的已知執行檔名稱辨識。
// 無名稱才接受原神的精確標題與 Unity 視窗類別；不以全螢幕本身猜測身分。
#[cfg(any(windows,test))]
fn classify_windows_fallback(exe_name:Option<&str>,title:&str,class_name:&str)->Option<String>{
    if let Some(name)=exe_name.filter(|s|!s.trim().is_empty()){
        let lower=name.trim().to_ascii_lowercase();
        return KNOWN_GAME_EXES.iter().find(|(exe,_)|*exe==lower.as_str()).map(|(_,display)|display.to_string());
    }
    match title.trim().to_ascii_lowercase().as_str(){
        "the sims 4"|"the sims™ 4"|"模擬市民4"|"模擬市民 4"=>Some("The Sims 4".into()),
        "原神"|"genshin impact"|"genshin impact™" if class_name.eq_ignore_ascii_case("UnityWndClass")||class_name.eq_ignore_ascii_case("UnityWindowClass")=>Some("原神".into()),
        _=>None,
    }
}

/// Pure, unit-testable Windows foreground game classifier.
pub fn classify_windows_foreground(
    exe_path: &str,
    window_title: &str,
    is_d3d_fullscreen: bool,
) -> Option<String> {
    let path_lower = exe_path.trim().replace('/', "\\").to_ascii_lowercase();
    let exe_name = path_lower.rsplit('\\').next().unwrap_or("");
    if exe_name.is_empty() {
        return None;
    }

    if EXCLUDED_EXES.contains(&exe_name) {
        return None;
    }

    // 1) Exact match against popular PC games
    for &(known_exe, display) in KNOWN_GAME_EXES {
        if exe_name == known_exe {
            return Some(display.to_string());
        }
    }

    // 2) Java Minecraft / modded launchers
    let title_lower = window_title.to_ascii_lowercase();
    if (exe_name == "javaw.exe" || exe_name == "java.exe")
        && (title_lower.contains("minecraft") || title_lower.contains("我的世界"))
    {
        return Some("Minecraft".to_string());
    }

    // 3) Unreal Engine shipping binaries (e.g. `*-Win64-Shipping.exe`, `*-WinGDK-Shipping.exe`)
    if exe_name.ends_with("-win64-shipping.exe")
        || exe_name.ends_with("-wingdk-shipping.exe")
        || exe_name.ends_with("_shipping.exe")
    {
        return Some(clean_display_name(exe_name, window_title));
    }

    // 4) Executable located inside a major game store library directory (excluding helper tools)
    if GAME_LIBRARY_PATH_MARKERS.iter().any(|m| path_lower.contains(m))
        && !NON_GAME_HELPER_WORDS.iter().any(|w| exe_name.contains(w))
    {
        return Some(clean_display_name(exe_name, window_title));
    }

    // 5) DirectX / D3D exclusive fullscreen reported by Windows Shell (excluding browsers/media above)
    if is_d3d_fullscreen && !NON_GAME_HELPER_WORDS.iter().any(|w| exe_name.contains(w)) {
        return Some(clean_display_name(exe_name, window_title));
    }

    None
}

#[cfg(any(target_os = "macos", test))]
pub fn classify_macos_foreground(bundle_id: &str, app_name: &str) -> Option<String> {
    let bid = bundle_id.trim().to_ascii_lowercase();
    let name = app_name.trim();
    let name_lower = name.to_ascii_lowercase();
    if bid.is_empty() && name_lower.is_empty() {
        return None;
    }

    // Exclude system/browsers/media/productivity
    if bid.starts_with("com.apple.")
        || bid.contains("google.chrome")
        || bid.contains("microsoft.edgemac")
        || bid.contains("mozilla.firefox")
        || bid.contains("brave")
        || bid.contains("vscode")
        || bid.contains("wechat")
        || bid.contains("tencent.qq")
        || bid.contains("obsproject")
        || bid.contains("videolan.vlc")
        || bid.contains("iina")
        || bid.contains("tappet")
    {
        return None;
    }

    const MAC_GAME_KEYWORDS: &[&str] = &[
        "riotgames",
        "thesims4",
        "the sims 4",
        "leagueoflegends",
        "blizzard",
        "hearthstone",
        "worldofwarcraft",
        "mihoyo",
        "hoyoverse",
        "genshin",
        "starrail",
        "minecraft",
        "roblox",
        "dota2",
        "csgo",
        "baldursgate3",
        "larian",
        "stardewvalley",
        "hollowknight",
        "hades",
        "balatro",
        "factorio",
        "rimworld",
        "civilization",
        "osu!",
        "unity.player",
        "unrealengine",
        "valvesoftware.source",
    ];
    if MAC_GAME_KEYWORDS
        .iter()
        .any(|k| bid.contains(k) || name_lower.contains(k))
    {
        return Some(if name.is_empty() { bid } else { name.to_string() });
    }
    None
}

/// Starts a super-lightweight background watcher that detects active PC games when
/// adaptive performance or automatic headphones are enabled, emitting `tappet-game-active` to the frontend and OBS.
pub fn start_game_detection_watcher(
    app: AppHandle,
    _settings: Arc<Mutex<AppSettings>>,
    paused_guard: Arc<AtomicBool>,
) {
    std::thread::spawn(move || {
        let mut active = false;
        let mut active_name: Option<String> = None;
        let mut clear_streak: u8 = 0;
        let mut active_needs_admin=false;
        // ~7.2s Alt-Tab grace window (4 ticks * 1800ms) so quick Alt-Tabs don't flicker headphones
        const CLEAR_GRACE_TICKS: u8 = 4;

        loop {
            std::thread::sleep(Duration::from_millis(1800));

            // 診斷與遊戲權限提示不受選擇的 FPS / 耳機模式影響。
            let auto_enabled = !paused_guard.load(Ordering::Relaxed);

            if !auto_enabled {
                FOREGROUND_KIND.store(0,Ordering::Relaxed);
                if active {
                    active = false;
                    active_name = None;
                    active_needs_admin=false;NEEDS_ADMIN.store(false,Ordering::Relaxed);
                    clear_streak = 0;
                    if let Ok(mut name)=GAME_NAME.lock(){*name=None;}
                    GAME_ACTIVE.store(false, Ordering::Relaxed);
                    let _ = app.emit(
                        "tappet-game-active",
                        GameActivePayload {
                            active: false,
                            game_name: None,needs_admin:false,
                        },
                    );
                }
                continue;
            }

            #[cfg(windows)]
            let (detected,needs_admin)=win_impl::detect_foreground_game();
            #[cfg(target_os = "macos")]
            let (detected,needs_admin) = {
                let (tx,rx)=std::sync::mpsc::sync_channel(1);
                let _=app.run_on_main_thread(move||{let _=tx.send(mac_impl::detect_foreground_game());});
                (rx.recv_timeout(Duration::from_millis(500)).ok().flatten(),false)
            };
            #[cfg(target_os = "linux")]
            let (detected,needs_admin)=(linux_impl::detect_foreground_game(),false);
            #[cfg(all(not(windows),not(target_os="macos"),not(target_os="linux")))]
            let (detected,needs_admin):(Option<String>,bool)=(None,false);

            FOREGROUND_KIND.store(observed_kind(detected.as_deref()),Ordering::Relaxed);
            if let Some(game_name) = detected {
                clear_streak = 0;
                if !active || active_name.as_deref() != Some(game_name.as_str())||active_needs_admin!=needs_admin {
                    active = true;
                    active_name = Some(game_name.clone());active_needs_admin=needs_admin;NEEDS_ADMIN.store(needs_admin,Ordering::Relaxed);
                    if let Ok(mut name)=GAME_NAME.lock(){*name=Some(game_name.clone());}
                    GAME_ACTIVE.store(true, Ordering::Relaxed);
                    let _ = app.emit(
                        "tappet-game-active",
                        GameActivePayload {
                            active: true,
                            game_name: Some(game_name),needs_admin,
                        },
                    );
                }
            } else if active {
                if active_needs_admin{active_needs_admin=false;NEEDS_ADMIN.store(false,Ordering::Relaxed);let _=app.emit("tappet-game-active",current_status());}
                clear_streak = clear_streak.saturating_add(1);
                if clear_streak >= CLEAR_GRACE_TICKS {
                    active = false;
                    active_name = None;
                    clear_streak = 0;
                    if let Ok(mut name)=GAME_NAME.lock(){*name=None;}
                    GAME_ACTIVE.store(false, Ordering::Relaxed);
                    let _ = app.emit(
                        "tappet-game-active",
                        GameActivePayload {
                            active: false,
                            game_name: None,needs_admin:false,
                        },
                    );
                }
            }
        }
    });
}

#[cfg(windows)]
mod win_impl {
    use super::classify_windows_foreground;
    use windows_sys::Win32::Foundation::{CloseHandle,INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot,Process32FirstW,Process32NextW,PROCESSENTRY32W,TH32CS_SNAPPROCESS};
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId,
    };

    // 僅在完整路徑不可讀時讀取系統程序清冊，不讀遊戲記憶體或模組。
    unsafe fn snapshot_exe_name(pid:u32)->Option<String>{
        let snapshot=CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS,0);
        if snapshot==INVALID_HANDLE_VALUE||snapshot.is_null(){return None;}
        let mut entry:PROCESSENTRY32W=std::mem::zeroed();
        entry.dwSize=std::mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut result=None;
        let mut ok=Process32FirstW(snapshot,&mut entry);
        while ok!=0{
            if entry.th32ProcessID==pid{
                let len=entry.szExeFile.iter().position(|c|*c==0).unwrap_or(entry.szExeFile.len());
                if len>0{result=Some(String::from_utf16_lossy(&entry.szExeFile[..len]));}
                break;
            }
            ok=Process32NextW(snapshot,&mut entry);
        }
        CloseHandle(snapshot);result
    }
    unsafe fn restricted_foreground(fg:windows_sys::Win32::Foundation::HWND,pid:u32)->(Option<String>,bool){
        let name=snapshot_exe_name(pid);
        let mut title_buf=[0u16;160];let n=GetWindowTextW(fg,title_buf.as_mut_ptr(),title_buf.len() as i32);
        let title=String::from_utf16_lossy(&title_buf[..n.max(0) as usize]);
        let mut class_buf=[0u16;128];let n=GetClassNameW(fg,class_buf.as_mut_ptr(),class_buf.len() as i32);
        let class_name=String::from_utf16_lossy(&class_buf[..n.max(0) as usize]);
        let mut current_pid=0;GetWindowThreadProcessId(fg,&mut current_pid);
        if GetForegroundWindow()!=fg||current_pid!=pid{return (None,false);}
        (super::classify_windows_fallback(name.as_deref(),&title,&class_name),false)
    }
    #[cfg(test)]
    #[test]
    fn native_process_snapshot_resolves_current_executable_without_opening_it(){
        let expected=std::env::current_exe().unwrap();
        let expected=expected.file_name().unwrap().to_string_lossy();
        let actual=unsafe{snapshot_exe_name(std::process::id())}.expect("程序清冊未找到測試程序");
        assert!(actual.eq_ignore_ascii_case(expected.as_ref()));
    }
    pub fn detect_foreground_game() -> (Option<String>,bool) {
        unsafe {
            let fg = GetForegroundWindow();
            if fg.is_null() {
                return (None,false);
            }

            let mut pid: u32 = 0;
            GetWindowThreadProcessId(fg, &mut pid);
            if pid == 0 {
                return (None,false);
            }

            let hproc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if hproc.is_null() {
                return restricted_foreground(fg,pid);
            }

            let mut path_buf = [0u16; 32768];
            let mut path_len: u32 = path_buf.len() as u32;
            let ok = QueryFullProcessImageNameW(hproc, 0, path_buf.as_mut_ptr(), &mut path_len);
            if ok == 0 || path_len == 0 {
                CloseHandle(hproc);return restricted_foreground(fg,pid);
            }
            let exe_path = String::from_utf16_lossy(&path_buf[..path_len as usize]);

            let mut title_buf = [0u16; 160];
            let title_len = GetWindowTextW(fg, title_buf.as_mut_ptr(), title_buf.len() as i32);
            let window_title = if title_len > 0 {
                String::from_utf16_lossy(&title_buf[..title_len as usize])
            } else {
                String::new()
            };

            // 已知執行檔不需要等待 Shell 的獨占全螢幕查詢；該訊號只供未知遊戲備援。
            // 原神的辨識不依賴 D3D 全螢幕旗標。
            let result=classify_windows_foreground(&exe_path,&window_title,false).or_else(||{
                let mut quns=0;
                let fullscreen=SHQueryUserNotificationState(&mut quns)==0&&quns==QUNS_RUNNING_D3D_FULL_SCREEN;
                if fullscreen{classify_windows_foreground(&exe_path,&window_title,true)}else{None}
            });
            let mut current_pid=0;GetWindowThreadProcessId(fg,&mut current_pid);
            if GetForegroundWindow()!=fg||current_pid!=pid{CloseHandle(hproc);return (None,false);}
            let target_elevated=result.is_some()&&crate::win_process_elevation(hproc)==Some(true);
            CloseHandle(hproc);
            let needs_admin=super::should_suggest_admin(&exe_path,result.is_some(),target_elevated,crate::win_is_elevated());
            (result,needs_admin)
        }
    }
}

#[cfg(target_os = "macos")]
mod mac_impl {
    use super::classify_macos_foreground;
    use objc2::msg_send;
    use objc2::rc::autoreleasepool;
    use objc2::runtime::{AnyClass, AnyObject};
    use objc2_foundation::NSString;

    pub fn detect_foreground_game() -> Option<String> {
        autoreleasepool(|_| unsafe {
            let cls = AnyClass::get(c"NSWorkspace")?;
            let ws: *mut AnyObject = msg_send![cls, sharedWorkspace];
            if ws.is_null() {
                return None;
            }
            let app: *mut AnyObject = msg_send![ws, frontmostApplication];
            if app.is_null() {
                return None;
            }
            let bid_obj: *const NSString = msg_send![app, bundleIdentifier];
            let name_obj: *const NSString = msg_send![app, localizedName];
            let bid = if !bid_obj.is_null() {
                (*bid_obj).to_string()
            } else {
                String::new()
            };
            let name = if !name_obj.is_null() {
                (*name_obj).to_string()
            } else {
                String::new()
            };
            classify_macos_foreground(&bid, &name)
        })
    }
}


#[cfg(any(target_os="linux",test))]
pub fn classify_linux_foreground(wm_class:&str,exe_path:&str)->Option<String>{
    let lower=wm_class.trim().trim_matches('"').to_ascii_lowercase();
    let path=exe_path.trim().to_ascii_lowercase();
    if lower.is_empty(){return None;}
    // Steam / Wine / Proton launchers、瀏覽器、編輯器以及遊戲庫工具都不是遊戲。
    const EXCLUDE:&[&str]=&[
        "steamwebhelper","steam.exe","steam (","steam,","discord","chrome","chromium","firefox",
        "brave","edge","code","vscode","jetbrains","blender","krita","gimp","obs",
        "vlc","mpv","winecfg","explorer.exe","protontricks","lutris","heroic",
        "bottles","file-roller","nautilus","dolphin","konsole","terminal","tappet",
    ];
    if EXCLUDE.iter().any(|q|lower.contains(q)){return None;}
    // Steam X11 遊戲 WM_CLASS 由 Steam 指定，可區分遊戲視窗與其客戶端。
    if let Some(id)=lower.split(|c:char|!c.is_ascii_alphanumeric()&&c!='_').find_map(|v|v.strip_prefix("steam_app_")){
        if id.len()>=2&&id.len()<=12&&id.bytes().all(|b|b.is_ascii_digit()){
            return Some(format!("Steam 遊戲 {id}"));
        }
    }
    const GAME_NAMES:&[&str]=&[
        "minecraft","thesims4","the sims 4","factorio","stardew","hollowknight",
        "balatro","rimworld","terraria","hades","roblox","genshin","starrail",
        "leagueoflegends","worldofwarcraft","dota2","csgo","counter-strike","eldenring",
        "baldursgate3","wine64-preloader",
    ];
    let detected=GAME_NAMES.iter().any(|name|lower.contains(name))||
        (path.contains("/steamapps/common/")&&!["crash","launcher","helper"].iter().any(|s|path.contains(s)))||
        (path.contains("/compatdata/")&&path.contains("/drive_c/")&&!["launcher","helper","crash"].iter().any(|s|path.contains(s)));
    if !detected{return None;}
    let result=wm_class.split(',').last().unwrap_or(wm_class).trim().trim_matches('"').trim();
    if result.is_empty(){return None;}
    Some(result.chars().take(64).collect())
}
#[cfg(target_os="linux")]
mod linux_impl{
    use super::classify_linux_foreground;
    // X11 only, bounded 350ms per read. No DLL injection, process memory access or Wayland spoofing.
    fn xprop(args:&[&str])->Option<String>{
        let out=std::process::Command::new("timeout")
            .args(["-k","0.1","0.35","xprop"]).args(args).output().ok()?;
        if !out.status.success()||out.stdout.len()>4096{return None;}
        String::from_utf8(out.stdout).ok()
    }
    pub fn detect_foreground_game()->Option<String>{
        let session=std::env::var("XDG_SESSION_TYPE").unwrap_or_default().to_ascii_lowercase();
        if session=="wayland"||std::env::var_os("DISPLAY").is_none(){return None;}
        let root=xprop(&["-root","_NET_ACTIVE_WINDOW"])?;
        let id=root.split_whitespace().last()?;
        if !id.starts_with("0x")||!id[2..].bytes().all(|b|b.is_ascii_hexdigit())||id=="0x0"{return None;}
        let props=xprop(&["-id",id,"WM_CLASS","_NET_WM_PID"])?;
        let class=props.lines().find(|s|s.starts_with("WM_CLASS("))?.split_once('=')?.1.trim();
        let pid=props.lines().find(|s|s.starts_with("_NET_WM_PID("))
            .and_then(|line|line.split_once('=')).and_then(|(_,v)|v.trim().parse::<u32>().ok());
        let executable=pid.and_then(|id|std::fs::read_link(format!("/proc/{id}/exe")).ok())
            .map(|p|p.to_string_lossy().to_string()).unwrap_or_default();
        classify_linux_foreground(class,&executable)
    }
}

#[cfg(test)]
mod tests {
    use super::{classify_macos_foreground,classify_linux_foreground, classify_windows_foreground, should_suggest_admin};

    #[test]
    fn linux_game_detection_filters_browsers_and_launchers() {
        assert_eq!(classify_linux_foreground("steam_app_620", "/home/me/.steam/steamapps/common/Portal 2/portal2").as_deref(), Some("Steam 遊戲 620"));
        assert!(classify_linux_foreground("steam", "/usr/bin/steam").is_none());
        assert!(classify_linux_foreground("Google-chrome", "/usr/bin/google-chrome").is_none());
        assert!(classify_linux_foreground("Blender", "/usr/bin/blender").is_none());
        assert_eq!(classify_linux_foreground("factorio", "/home/me/games/factorio/bin/x64/factorio").as_deref(), Some("factorio"));
        assert!(classify_linux_foreground("code", "/usr/share/code/code").is_none());
        assert!(classify_linux_foreground("Lutris", "/usr/bin/lutris").is_none());
    }
    #[test]
    fn admin_hint_requires_confirmed_privilege_difference_and_known_game() {
        assert!(should_suggest_admin("TS4_x64.exe", true, true, false));
        assert!(!should_suggest_admin("TS4_x64.exe", true, false, false));
        assert!(!should_suggest_admin("TS4_x64.exe", true, true, true));
        assert!(!should_suggest_admin("unknown.exe", false, true, false));
        assert!(!should_suggest_admin("VALORANT-Win64-Shipping.exe", true, true, false));
    }

    #[test]
    fn restricted_foreground_recognizes_genshin_without_full_path_and_rejects_title_collisions(){
        use super::classify_windows_fallback;
        assert_eq!(classify_windows_fallback(Some("GenshinImpact.exe"),"","").as_deref(),Some("Genshin Impact"));
        assert_eq!(classify_windows_fallback(Some("YUANSHEN.EXE"),"","UnityWndClass").as_deref(),Some("原神"));
        assert_eq!(classify_windows_fallback(None,"原神","UnityWndClass").as_deref(),Some("原神"));
        assert_eq!(classify_windows_fallback(None,"Genshin Impact","UnityWndClass").as_deref(),Some("原神"));
        assert!(classify_windows_fallback(Some("chrome.exe"),"原神","UnityWndClass").is_none());
        assert!(classify_windows_fallback(Some("launcher.exe"),"Genshin Impact","UnityWndClass").is_none());
        assert!(classify_windows_fallback(None,"Genshin Impact","Chrome_WidgetWin_1").is_none());
        assert!(classify_windows_fallback(None,"原神攻略","UnityWndClass").is_none());
        assert!(classify_windows_fallback(None,"","UnityWndClass").is_none());
        assert_eq!(classify_windows_fallback(None,"模擬市民 4","").as_deref(),Some("The Sims 4"));
    }
    #[test]
    fn diagnostic_distinguishes_live_game_observation_from_no_game(){
        assert_eq!(super::observed_kind(Some("Genshin Impact")),2);assert_eq!(super::observed_kind(Some("原神")),2);
        assert_eq!(super::observed_kind(Some("The Sims 4")),1);assert_eq!(super::observed_kind(None),0);
        assert_eq!(classify_windows_foreground(r"D:\Games\GenshinImpact.exe","",false).as_deref(),Some("Genshin Impact"));
    }
    #[test]
    fn recognizes_known_games_and_engine_paths() {
        assert_eq!(
            classify_windows_foreground(r"C:\Riot Games\VALORANT\live\ShooterGame\Binaries\Win64\VALORANT-Win64-Shipping.exe", "VALORANT  ", false).as_deref(),
            Some("VALORANT")
        );
        assert_eq!(
            classify_windows_foreground(r"D:\Games\Genshin Impact\Genshin Impact Game\YuanShen.exe", "原神", false).as_deref(),
            Some("原神")
        );
        assert_eq!(
            classify_windows_foreground(r"D:\SteamLibrary\steamapps\common\Hollow Knight Silksong\Silksong.exe", "Silksong", false).as_deref(),
            Some("Silksong")
        );
        assert_eq!(
            classify_windows_foreground(r"C:\Program Files\Java\bin\javaw.exe", "Minecraft 1.21.4", false).as_deref(),
            Some("Minecraft")
        );
        assert_eq!(
            classify_windows_foreground(r"D:\Indie\MyCoolGame-Win64-Shipping.exe", "My Cool Game", false).as_deref(),
            Some("My Cool Game")
        );
        // Unknown D3D fullscreen game should be detected
        assert!(
            classify_windows_foreground(r"D:\CustomGames\SpaceRacer.exe", "Space Racer", true).is_some()
        );
    }

    #[test]
    fn rejects_browsers_video_players_office_and_launchers() {
        assert!(classify_windows_foreground(r"C:\Program Files\Google\Chrome\Application\chrome.exe", "YouTube", true).is_none());
        assert!(classify_windows_foreground(r"C:\Program Files\VideoLAN\VLC\vlc.exe", "Movie.mp4", true).is_none());
        assert!(classify_windows_foreground(r"C:\Program Files\Tencent\WeChat\WeChat.exe", "微信", false).is_none());
        assert!(classify_windows_foreground(r"C:\Program Files (x86)\Steam\steam.exe", "Steam", false).is_none());
        assert!(classify_windows_foreground(r"D:\SteamLibrary\steamapps\common\SomeGame\CrashReporter.exe", "Crash Reporter", false).is_none());
        assert!(classify_windows_foreground(r"C:\Program Files\Java\bin\javaw.exe", "IntelliJ Helper", false).is_none());
        for exe in ["acad.exe","blender.exe","clipstudiopaint.exe","snippingtool.exe","sharex.exe"] {
            assert!(classify_windows_foreground(exe,"全螢幕工作",true).is_none());
        }
        assert!(classify_macos_foreground("com.google.Chrome", "Google Chrome").is_none());
        assert!(classify_macos_foreground("com.riotgames.LeagueOfLegends", "League of Legends").is_some());
    }
}
