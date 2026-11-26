#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(windows)]
    {let mut args=std::env::args().skip(1);if args.next().as_deref()==Some("--open-release-url"){if let Some(url)=args.next(){kuro_cat_pet_lib::run_release_url_helper(&url);}return;}}
    if std::env::args().any(|a| a == "--mcp") {
        kuro_cat_pet_lib::run_mcp_stdio();
        return;
    }
    kuro_cat_pet_lib::run();
}
