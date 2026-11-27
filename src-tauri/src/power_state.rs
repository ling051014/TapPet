use serde::Serialize;
#[derive(Clone,Copy,Serialize)]
#[serde(rename_all="camelCase")]
pub struct PowerState{level:f64,charging:bool}
#[cfg(windows)]
pub fn read()->Option<PowerState>{
 use windows_sys::Win32::System::Power::{GetSystemPowerStatus,SYSTEM_POWER_STATUS};
 let mut status:SYSTEM_POWER_STATUS=unsafe{std::mem::zeroed()};
 if unsafe{GetSystemPowerStatus(&mut status)}==0||status.BatteryFlag==255||status.BatteryFlag&128!=0||status.BatteryLifePercent>100||status.ACLineStatus>1{return None;}
 Some(PowerState{level:status.BatteryLifePercent as f64/100.0,charging:status.ACLineStatus==1})
}
#[cfg(target_os="linux")]
pub fn read()->Option<PowerState>{
 let mut total=0u32;let mut n=0u32;let mut plugged=false;let mut known=false;
 for entry in std::fs::read_dir("/sys/class/power_supply").ok()?.flatten(){
  let p=entry.path();let field=|name:&str|std::fs::read_to_string(p.join(name)).ok().map(|v|v.trim().to_string());
  let ty=field("type").unwrap_or_default();
  if ty=="Battery"{
   if field("present").as_deref()==Some("0"){continue;}
   if let Some(value)=field("capacity").and_then(|v|v.parse::<u32>().ok()).filter(|v|*v<=100){total+=value;n+=1;}
   if let Some(status)=field("status"){if matches!(status.as_str(),"Charging"|"Full"|"Not charging"){plugged=true;known=true;}else if status=="Discharging"{known=true;}}
  }else if let Some(v)=field("online"){if v=="1"{plugged=true;known=true;}else if v=="0"{known=true;}}
 }
 if n==0||!known{return None;}
 Some(PowerState{level:total as f64/(n as f64*100.0),charging:plugged})
}
#[cfg(target_os="macos")]
pub fn read()->Option<PowerState>{
 let result=std::process::Command::new("/usr/bin/pmset").args(["-g","batt"]).output().ok()?;
 if !result.status.success(){return None;}
 parse_pmset(&String::from_utf8_lossy(&result.stdout))
}
#[cfg(any(test,target_os="macos"))]
fn parse_pmset(s:&str)->Option<PowerState>{
 let mut lines=s.lines();let first=lines.next()?;
 let charging=if first.contains("AC Power"){true}else if first.contains("Battery Power"){false}else{return None;};
 for line in lines{if !line.contains("InternalBattery"){continue;}
  let percent=line.split_whitespace().find_map(|w|w.strip_suffix("%;").or_else(||w.strip_suffix('%')).and_then(|v|v.parse::<u32>().ok()));
  if let Some(value)=percent.filter(|v|*v<=100){return Some(PowerState{level:value as f64/100.0,charging});}
 }
 None
}
#[cfg(not(any(windows,target_os="linux",target_os="macos")))]
pub fn read()->Option<PowerState>{None}
#[cfg(test)]
mod tests{use super::*;#[test]fn mac_status(){let p=parse_pmset("Now drawing from 'Battery Power'\n -InternalBattery-0 (id=42) 12%; discharging;").unwrap();assert_eq!(p.level,0.12);assert!(!p.charging);assert!(parse_pmset("Now drawing from 'AC Power'\n").is_none());}}
