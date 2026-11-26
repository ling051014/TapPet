//! Windows Job Object for this desktop process and its own WebView2 descendants.
//! External installers/relaunch helpers explicitly break away. Never kill by process name.
use std::sync::atomic::{AtomicUsize,Ordering};
use std::os::windows::process::CommandExt;
use windows_sys::Win32::Foundation::{CloseHandle,HANDLE};
use windows_sys::Win32::System::JobObjects::{
    AssignProcessToJobObject,CreateJobObjectW,IsProcessInJob,JobObjectExtendedLimitInformation,
    SetInformationJobObject,JOBOBJECT_EXTENDED_LIMIT_INFORMATION,JOB_OBJECT_LIMIT_BREAKAWAY_OK,
    JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
};
use windows_sys::Win32::System::Threading::GetCurrentProcess;

static JOB:AtomicUsize=AtomicUsize::new(0);
const BREAKAWAY:u32=0x01000000;
fn set_limits(job:HANDLE,flags:u32)->bool{
    unsafe{
        let mut limits:JOBOBJECT_EXTENDED_LIMIT_INFORMATION=std::mem::zeroed();
        limits.BasicLimitInformation.LimitFlags=flags;
        SetInformationJobObject(job,JobObjectExtendedLimitInformation,(&limits as *const JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(),std::mem::size_of_val(&limits) as u32)!=0
    }
}
pub fn initialize(){
    unsafe{
        let process=GetCurrentProcess();
        let mut already=0;
        // Do not interfere with a terminal, installer or CI runner's existing Job.
        if IsProcessInJob(process,std::ptr::null_mut(),&mut already)==0||already!=0{
            crate::startup_note("webview-job-skipped-existing-job");return;
        }
        let job=CreateJobObjectW(std::ptr::null(),std::ptr::null());
        if job.is_null(){crate::startup_note("webview-job-unavailable");return;}
        if !set_limits(job,JOB_OBJECT_LIMIT_BREAKAWAY_OK|JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE)||AssignProcessToJobObject(job,process)==0{
            CloseHandle(job);crate::startup_note("webview-job-unavailable");return;
        }
        // Non-inheritable handle: the OS closes it on exit, even after a crash.
        JOB.store(job as usize,Ordering::Release);
        crate::startup_note("webview-job-active");
    }
}
pub fn active()->bool{JOB.load(Ordering::Acquire)!=0}
pub fn external_command(exe:impl AsRef<std::ffi::OsStr>)->std::process::Command{
    let mut command=std::process::Command::new(exe);
    if active(){command.creation_flags(BREAKAWAY);}
    command
}
// Shell elevation normally starts outside our Job. If not, do not sacrifice the
// new process when the old one exits. In this case cleanup falls back to normal shutdown.
pub fn preserve_restart_child(child:HANDLE)->bool{
    let raw=JOB.load(Ordering::Acquire);
    if raw==0{return true;}
    let mut member=0;
    if child.is_null()||unsafe{IsProcessInJob(child,raw as HANDLE,&mut member)}==0{return false;}
    if member==0{return true;}
    let ok=set_limits(raw as HANDLE,JOB_OBJECT_LIMIT_BREAKAWAY_OK);
    if ok{crate::startup_note("webview-job-restart-detached");}
    ok
}
