//! Prevent duplicate desktop instances without blocking MCP stdio tools.
//! The OS releases the lock on process exit, including unexpected termination.
#[cfg(windows)]
pub struct DesktopLock(windows_sys::Win32::Foundation::HANDLE);
#[cfg(unix)]
pub struct DesktopLock(#[allow(dead_code)] std::fs::File);

#[cfg(windows)]
impl Drop for DesktopLock {
    fn drop(&mut self) {
        unsafe { windows_sys::Win32::Foundation::CloseHandle(self.0); }
    }
}

#[cfg(windows)]
pub fn acquire() -> std::io::Result<Option<DesktopLock>> {
    use std::ffi::c_void;
    use windows_sys::Win32::Foundation::{CloseHandle, GetLastError, HANDLE};
    #[link(name = "kernel32")]
    extern "system" {
        fn CreateMutexW(attributes: *const c_void, initial_owner: i32, name: *const u16) -> HANDLE;
    }
    let name: Vec<u16> = "Local\\KuroCat-TW.Desktop.Instance.v1".encode_utf16().chain(std::iter::once(0)).collect();
    unsafe {
        let handle = CreateMutexW(std::ptr::null(), 0, name.as_ptr());
        let error = GetLastError();
        if handle.is_null() {
            if error == 5 { return Ok(None); }
            return Err(std::io::Error::from_raw_os_error(error as i32));
        }
        if error == 183 {
            CloseHandle(handle);
            return Ok(None);
        }
        Ok(Some(DesktopLock(handle)))
    }
}

#[cfg(unix)]
fn lock_file(path: &std::path::Path) -> std::io::Result<Option<DesktopLock>> {
    use std::os::fd::AsRawFd;
    use std::os::unix::fs::OpenOptionsExt;
    extern "C" { fn flock(fd: std::ffi::c_int, operation: std::ffi::c_int) -> std::ffi::c_int; }
    let file = std::fs::OpenOptions::new().read(true).write(true).create(true).mode(0o600).open(path)?;
    // LOCK_EX | LOCK_NB; never remove the lock file while another process may own it.
    if unsafe { flock(file.as_raw_fd(), 2 | 4) } == 0 {
        Ok(Some(DesktopLock(file)))
    } else {
        let error = std::io::Error::last_os_error();
        if error.kind() == std::io::ErrorKind::WouldBlock { Ok(None) } else { Err(error) }
    }
}

#[cfg(unix)]
pub fn acquire() -> std::io::Result<Option<DesktopLock>> {
    // Keep the previous lock namespace to prevent old and new releases running together.
    let dir = crate::config::legacy_app_data_dir();
    std::fs::create_dir_all(&dir)?;
    lock_file(&dir.join("kurocat-tw-instance.lock"))
}

#[cfg(all(test, unix))]
mod tests {
    #[test]
    fn duplicate_lock_is_rejected_and_exit_releases_it() {
        let dir = std::env::temp_dir().join(format!("tappet-lock-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("instance.lock");
        let first = super::lock_file(&path).unwrap().unwrap();
        assert!(super::lock_file(&path).unwrap().is_none());
        drop(first);
        assert!(super::lock_file(&path).unwrap().is_some());
        let _ = std::fs::remove_dir_all(dir);
    }
}

/// Wait only for a requested restart, not for ordinary duplicate launches.
pub fn acquire_with_retry(timeout:std::time::Duration)->std::io::Result<Option<DesktopLock>>{
    let deadline=std::time::Instant::now()+timeout;
    loop{
        match acquire()?{
            Some(lock)=>return Ok(Some(lock)),
            None if std::time::Instant::now()<deadline=>std::thread::sleep(std::time::Duration::from_millis(100)),
            None=>return Ok(None),
        }
    }
}
