import type {IdleMotionId} from '../../src/idleMotion';
export type DemoPoint={x:number;y:number};
export type DemoStep=
 |{type:'key';vk:number;hold:number;gap:number;caption:string}
 |{type:'mouse';btn:'left'|'right';hold:number;gap:number;caption:string}
 |{type:'move';to:DemoPoint;duration:number;gap:number;caption:string;pet?:boolean}
 |{type:'action';id:IdleMotionId;gap:number;caption:string}
 |{type:'pause';gap:number;caption:string};
const key=(vk:number):DemoStep=>({type:'key',vk,hold:100,gap:190,caption:'打字'});
const move=(x:number,y:number,duration:number,gap:number,caption:string,pet=false):DemoStep=>({type:'move',to:{x,y},duration,gap,caption,pet});
export const DEMO_START:DemoPoint={x:.20,y:.62};
export const DEMO_SCRIPT:readonly DemoStep[]=[
  ...[0x54,0x41,0x50,0x50,0x45,0x54,0x20].map(key),
  move(.26,.64,650,100,'移動滑鼠'),
  {type:'mouse',btn:'left',hold:230,gap:390,caption:'滑鼠左鍵'},
  {type:'mouse',btn:'right',hold:230,gap:450,caption:'滑鼠右鍵'},
  move(.26,.30,850,120,'游標追視'),move(.77,.26,1000,280,'游標追視'),
  move(.22,.27,190,35,'捕獵'),move(.79,.32,190,35,'捕獵'),move(.23,.34,190,35,'捕獵'),move(.76,.27,190,900,'捕獵'),
  move(.46,.32,500,80,'摸頭',true),move(.53,.32,260,30,'摸頭',true),move(.43,.34,260,30,'摸頭',true),move(.54,.31,260,30,'摸頭',true),move(.44,.34,260,400,'摸頭',true),
  {type:'action',id:'firefly-chase',gap:6400,caption:'追逐螢火蟲'},
  {type:'action',id:'gift',gap:5000,caption:'送禮物'},
  {type:'pause',gap:600,caption:'待機'},
];
export function demoInterpolate(from:DemoPoint,to:DemoPoint,progress:number):DemoPoint{
 const t=Math.max(0,Math.min(1,progress)),u=t*t*(3-2*t);
 return {x:from.x+(to.x-from.x)*u,y:from.y+(to.y-from.y)*u};
}
