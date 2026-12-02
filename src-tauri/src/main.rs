#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(windows)]
    {let mut args=std::env::args().skip(1);if args.next().as_deref()==Some("--tappet-input-worker"){if let Some(parent)=args.next().and_then(|v|v.parse::<u32>().ok()){tappet_lib::run_input_worker(parent);}return;}}
    #[cfg(windows)]
    {let mut args=std::env::args().skip(1);if args.next().as_deref()==Some("--open-release-url"){if let Some(url)=args.next(){tappet_lib::run_release_url_helper(&url);}return;}}
    if std::env::args().any(|a| a == "--tappet-codex-hook") {
        tappet_lib::run_codex_hook();
        return;
    }
    if std::env::args().any(|a| a == "--mcp") {
        tappet_lib::run_mcp_stdio();
        return;
    }
    tappet_lib::run();
}
