//! WebKitGTK transparency fallback, adapted from qianyiai/kurocat v5.1.3 (MIT).
#[derive(Debug,PartialEq,Eq)]
enum DmaPlan{Native,ForceShm,LegacyDisable}
fn dma_plan(version:Option<(u32,u32)>,risky_driver:bool,explicit_override:bool)->DmaPlan{
    if explicit_override||!risky_driver{return DmaPlan::Native;}
    match version{
        Some(v) if v>=(2,44)=>DmaPlan::ForceShm,
        Some(v) if v.0==2=>DmaPlan::LegacyDisable,
        _=>DmaPlan::Native,
    }
}

#[cfg(target_os="linux")]
fn webkit_version()->Option<(u32,u32)>{
    use std::ffi::{c_char,c_int,c_void};
    #[link(name="dl")]
    extern "C"{
        fn dlopen(name:*const c_char,flags:c_int)->*mut c_void;
        fn dlsym(handle:*mut c_void,symbol:*const c_char)->*mut c_void;
        fn dlclose(handle:*mut c_void)->c_int;
    }
    unsafe{
        // Only query the already loaded 4.1 runtime. Never load 4.0/libsoup2.
        let read=|handle:*mut c_void|->Option<(u32,u32)>{
            let major=dlsym(handle,b"webkit_get_major_version\0".as_ptr().cast());
            let minor=dlsym(handle,b"webkit_get_minor_version\0".as_ptr().cast());
            if major.is_null()||minor.is_null(){return None;}
            let major:unsafe extern "C" fn()->u32=std::mem::transmute(major);
            let minor:unsafe extern "C" fn()->u32=std::mem::transmute(minor);
            let v=(major(),minor());(v.0>0).then_some(v)
        };
        if let Some(v)=read(std::ptr::null_mut()){return Some(v);}
        let h=dlopen(b"libwebkit2gtk-4.1.so.0\0".as_ptr().cast(),1|4);
        if h.is_null(){return None;}
        let v=read(h);let _=dlclose(h);v
    }
}

#[cfg(target_os="linux")]
pub fn configure(){
    let explicit=["WEBKIT_DISABLE_DMABUF_RENDERER","WEBKIT_DMABUF_RENDERER_FORCE_SHM","WEBKIT_FORCE_DMABUF_RENDERER","WEBKIT_DISABLE_COMPOSITING_MODE"]
        .iter().any(|k|std::env::var_os(k).is_some());
    let nvidia=std::path::Path::new("/proc/driver/nvidia/version").is_file();
    let software=std::env::var("LIBGL_ALWAYS_SOFTWARE").is_ok_and(|v|matches!(v.as_str(),"1"|"true"));
    let version=webkit_version();
    let plan=dma_plan(version,nvidia||software,explicit);
    match plan{
        DmaPlan::ForceShm=>std::env::set_var("WEBKIT_DMABUF_RENDERER_FORCE_SHM","1"),
        DmaPlan::LegacyDisable=>std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER","1"),
        DmaPlan::Native=>{},
    }
    crate::startup_note(&format!("linux-webkit-compositing={plan:?}; version={version:?}"));
    // Preserve the user's actual display protocol. Wayland global input remains unsupported.
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn compatibility_does_not_override_native_or_user_choice(){
        assert_eq!(dma_plan(Some((2,44)),true,false),DmaPlan::ForceShm);
        assert_eq!(dma_plan(Some((2,42)),true,false),DmaPlan::LegacyDisable);
        assert_eq!(dma_plan(Some((2,54)),false,false),DmaPlan::Native);
        assert_eq!(dma_plan(Some((2,54)),true,true),DmaPlan::Native);
        assert_eq!(dma_plan(None,true,false),DmaPlan::Native);
    }
}
