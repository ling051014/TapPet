import type {SleepPostureId} from '../../src/sleepPosture.js';
import {PREVIEW_STATES,type PreviewStateId} from '../../src/previewStates';
import {IDLE_MOTIONS,type IdleMotionId} from '../../src/idleMotion';
import type {LifePreviewId} from '../../src/lifeMotion';
import type {SocialPreviewId} from '../../src/socialMotion';
import type {MusicPreviewId} from '../../src/signalMotion';
import {isSpatialId,spatialScenario,type SpatialId} from '../../src/spatialMotion.js';

export type DemoPoint={x:number;y:number};
type MouseButton='left'|'right'|'middle';
export type DemoCommand=
 |{kind:'key';vk:number;down:boolean;repeat?:boolean}
 |{kind:'mouse';button:MouseButton;down:boolean}
 |{kind:'move';to:DemoPoint;duration:number;pet?:boolean;visualOnly?:boolean}
 |{kind:'wheel'}
 |{kind:'action';id:IdleMotionId;miss?:boolean}
 |{kind:'life';id:LifePreviewId|'sleep'}
 |{kind:'sleep-start'}
 |{kind:'sleep-posture';id:SleepPostureId}
 |{kind:'social';id:SocialPreviewId}
 |{kind:'music';id:MusicPreviewId}
 |{kind:'privacy';active:boolean}
 |{kind:'tail';active:boolean}
 |{kind:'tail-key';down:boolean}
 |{kind:'game';active:boolean}
 |{kind:'drag';active:boolean}
 |{kind:'comet';active:boolean};
export type DemoEvent={at:number;command:DemoCommand};
export type DemoMark={at:number;id:PreviewStateId};
export type DemoScene={chapter:string;marks:readonly DemoMark[];events:readonly DemoEvent[];duration:number;spatial?:SpatialId};
export const DEMO_START:DemoPoint={x:.20,y:.62};
const event=(at:number,command:DemoCommand):DemoEvent=>({at,command});
const mark=(at:number,id:PreviewStateId):DemoMark=>({at,id});
const move=(at:number,x:number,y:number,duration:number,pet=false,visualOnly=false)=>event(at,{kind:'move',to:{x,y},duration,pet,visualOnly});
const key=(at:number,vk:number,down:boolean,repeat=false)=>event(at,{kind:'key',vk,down,repeat});
const mouse=(at:number,button:MouseButton,down:boolean)=>event(at,{kind:'mouse',button,down});
const tailTap=(at:number,hold:number)=>[event(at,{kind:'tail-key',down:true}),event(at+hold,{kind:'tail-key',down:false})];
const tap=(at:number,vk:number,hold=100)=>[key(at,vk,true),key(at+hold,vk,false)];
const chord=(at:number,keys:readonly number[],hold=850)=>[...keys.map(v=>key(at,v,true)),...keys.slice().reverse().map(v=>key(at+hold,v,false))];
const typing=(at:number,keys:readonly number[],gap=160,hold=65)=>keys.flatMap((v,i)=>tap(at+i*gap,v,hold));
const stroke=(y:number)=>[move(0,.43,y,350,true),...Array.from({length:7},(_,i)=>move(350+i*180,i%2?.43:.54,y,180,true)),move(1650,.22,.62,300,false)];
const fastCursor=[move(0,.22,.27,450),move(450,.79,.32,170),move(620,.23,.34,170),move(790,.76,.27,170)];
const idleDuration=(id:IdleMotionId)=>Math.ceil(IDLE_MOTIONS.find(x=>x.id===id)!.duration*1000)+1250;
type Draft=Omit<DemoScene,'chapter'>;
const scene=(id:PreviewStateId,duration:number,events:readonly DemoEvent[]=[]):Draft=>({marks:[mark(0,id)],duration,events});
const chain=(duration:number,marks:readonly DemoMark[],events:readonly DemoEvent[]):Draft=>({duration,marks,events});
const action=(id:IdleMotionId):Draft=>scene(id,idleDuration(id),[event(0,{kind:'action',id})]);
const actions=(...ids:IdleMotionId[])=>ids.map(action);
const social=(id:SocialPreviewId,x:number,y:number):Draft=>scene(id,3700,[move(0,x,y,550,false,true),event(550,{kind:'social',id})]);
const life=(id:LifePreviewId,duration=2500):Draft=>scene(id,duration,[event(0,{kind:'life',id})]);
const music=(id:MusicPreviewId):Draft=>scene(id,2900,[event(0,{kind:'music',id})]);
const spatial=(id:SpatialId):Draft=>({...scene(id,0),spatial:id});
const shortcut=(id:PreviewStateId,keys:number[]):Draft=>scene(id,1700,chord(0,keys,100));
const hold=(id:PreviewStateId,keys:number[],duration=2100):Draft=>scene(id,duration,chord(0,keys,duration-700));
const click=(id:PreviewStateId,buttons:MouseButton[]):Draft=>scene(id,1750,[move(0,.26,.64,400),...buttons.map(b=>mouse(400,b,true)),...buttons.map(b=>mouse(1050,b,false))]);
const chapter=(name:string,scenes:readonly Draft[]):DemoScene[]=>scenes.map(s=>({...s,chapter:name,events:[...s.events].sort((a,b)=>a.at-b.at)}));
const playChain=(id:'firefly-chase'|'light-chase'|'prey-play'|'prey-mouse'|'prey-spider',miss=false)=>event(0,{kind:'action',id,miss});
/** 所有階段沿用共用控制器。新圖鑑狀態必須明確編入情境，否則覆蓋測試失敗。 */
export const DEMO_SCENES:readonly DemoScene[]=[
 ...chapter('鍵鼠入門',[
  scene('typing',1700,typing(0,[0x54,0x41,0x50,0x50,0x45,0x54,0x20])),
  scene('mouse-follow',1800,[move(0,.26,.64,500),move(500,.73,.37,850)]),
  click('mouse-left',['left']),click('mouse-right',['right']),
  scene('look-up',1350,[move(0,.16,.16,800)]),scene('look-down',1350,[move(0,.85,.80,800)]),
  scene('hunt',2100,fastCursor),
 ]),
 ...chapter('日常與鍵鼠進階',[
  scene('idle',1500),scene('breathing',2400),life('blink',1500),
  ...actions('ear-twitch','head-tilt','look-around','tail-watch','tail-wrap','tail-play','loaf'),
  scene('typing-alternate',1800,typing(0,[0x41,0x4c,0x44,0x4a],260,120)),
  scene('key-impact',1350,tap(0,0x4b,220)),
  scene('typing-flow',2400,typing(0,[0x41,0x4c,0x44,0x4a,0x53,0x4b,0x46,0x4a],155,80)),
  hold('two-keys',[0x41,0x4c]),hold('three-keys',[0x41,0x4c,0x44]),
  scene('four-keys',2200,[event(0,{kind:'tail',active:true}),...chord(100,[0x41,0x4c,0x44],1200),...tailTap(100,1200)]),
  scene('tail-key',1700,[event(0,{kind:'tail',active:true}),...tailTap(100,800)]),
  hold('key-hold',[0x41],2600),
  scene('key-repeat',2200,[key(0,0x41,true),...Array.from({length:8},(_,i)=>key(200+i*120,0x41,true,true)),key(1400,0x41,false)]),
  scene('enter-tail',2200,[event(0,{kind:'tail',active:true}),...tailTap(100,500),...tailTap(900,500)]),
  hold('key-gaze',[0x4c]),
  scene('mouse-grip',1900,[move(0,.26,.64,500),mouse(500,'left',true),mouse(1400,'left',false)]),
  click('mouse-middle',['middle']),click('mouse-both',['left','right']),
  scene('mouse-wheel',1600,[move(0,.26,.64,500),event(500,{kind:'wheel'}),event(800,{kind:'wheel'})]),
  scene('combo',2200,[move(0,.26,.64,300),mouse(300,'left',true),...chord(350,[0x44,0x41],1200),mouse(1550,'left',false)]),
  scene('keyboard-comet',2500,[event(0,{kind:'comet',active:true}),...typing(100,[0x41,0x53,0x44,0x46,0x4a,0x4b,0x4c])]),
  scene('backspace-sweat',1900,typing(0,[8,8,8,8],125,55)),
  shortcut('shortcut-save',[0x11,0x53]),shortcut('shortcut-copy',[0x11,0x43]),shortcut('shortcut-paste',[0x11,0x56]),shortcut('shortcut-screenshot',[0x2c]),
 ]),
 ...chapter('情緒與受驚',[
  scene('typing-fast',2000,typing(0,Array.from({length:8},(_,i)=>[0x41,0x4c,0x44,0x4a][i%4]),142,65)),
  chain(8800,[mark(0,'typing-mash'),mark(800,'typing-annoy'),mark(1500,'annoyed'),mark(2400,'airplane-ears'),mark(3200,'angry'),mark(4000,'tail-lash'),mark(4700,'desk-thump'),mark(5400,'thump-fx'),mark(6500,'calm-down')],[
    ...typing(0,Array.from({length:25},(_,i)=>[0x41,0x4c,0x44,0x4a,0x53,0x4b][i%6]),70,32),
    event(2350,{kind:'life',id:'angry'}),...stroke(.30).map(e=>({...e,at:e.at+6500})),
  ]),
  chain(4400,[mark(0,'startle'),mark(600,'puff-up'),mark(1700,'alert')],[move(0,.12,.20,280,false,true),move(280,.48,.30,160,false,true),event(450,{kind:'social',id:'startle'})]),
  ...actions('bored','side-eye','confused','shy','blush','laugh','smug','sulk'),
 ]),
 ...chapter('捕獵與玩耍',[
  scene('curious',2200,fastCursor),
  chain(6300,[mark(0,'firefly-watch'),mark(1500,'hunt-aim'),mark(2100,'hunt-wiggle'),mark(2850,'hunt-pounce'),mark(3500,'hunt-hit'),mark(4450,'firefly-chase')],[playChain('firefly-chase')]),
  scene('hunt-miss',6300,[playChain('firefly-chase',true)]),
  ...actions('light-chase','prey-play','prey-mouse','prey-spider'),
 ]),
 ...chapter('親密與清潔',[
  scene('pet-head',2450,stroke(.30)),scene('pet-back',2450,stroke(.61)),
  social('happy',.48,.30),social('chin-scratch',.5,.44),social('nose-boop',.5,.37),...actions('sneeze'),
  social('tail-poke',.75,.59),
  scene('scruff-reaction',2500,[move(0,.51,.20,180,false,true),event(180,{kind:'drag',active:true}),event(1550,{kind:'drag',active:false})]),
  ...actions('purr'),social('knead',.48,.35),...actions('slow-blink'),social('blink-reply',.48,.30),
  ...actions('rub-cursor','seek-petting','lick','groom-face','groom-body','fur-shake','slack-off'),
 ]),
 ...chapter('餵食與搗蛋',[
  chain(6600,[mark(0,'feed-offer'),mark(750,'feed-hold'),mark(1700,'feed-eat'),mark(4300,'feed-burp')],[event(0,{kind:'action',id:'feed-eat'})]),
  ...actions('feed-full'),
  chain(5800,[mark(0,'cup-watch'),mark(1200,'cup-test'),mark(2350,'object-push')],[event(0,{kind:'action',id:'object-push'})]),
  ...actions('caught','innocent','gift','bond-celebrate','pet-note','self-type','typing-record'),
 ]),
 ...chapter('音樂、遊戲與會議',[
  music('headphones'),music('music-nod'),music('music-sway'),music('music-dance'),music('music-bounce'),music('music-fallback'),music('music-detect'),music('music-spectrum'),
  scene('game',3000,[event(0,{kind:'game',active:true}),move(0,.26,.64,500),mouse(500,'left',true),...chord(600,[0x57,0x44],1250),mouse(2000,'left',false)]),
  music('meeting'),music('meeting-shush'),...actions('camera-groom'),
 ]),
 ...chapter('工作與 AI 陪伴',[
  ...actions('coffee','water-reminder','work-break','keyboard-occupy','focus','focus-complete','ai-working','ai-command','ai-wait','ai-done','ai-error','ai-interrupt','ai-multi'),
 ]),
 ...chapter('日曆與環境（模擬）',[
  ...actions('greeting','anniversary','birthday','christmas','halloween','lunar-new-year','late-night','winter-curl','snowfall','low-battery','charging'),
 ]),
 ...chapter('睡眠與喚醒',[
  ...actions('yawn'),
  // 入睡到正常喚醒、伸懶腰只有一條情境時計；換姿不重設、不發送虛擬滑鼠。
  // 各睡姿標籤在轉場落定後顯示，保留實際觀察姿勢的時間。
  chain(49300+idleDuration('stretch'),[
    mark(0,'doze'),mark(900,'sleep-enter'),mark(4900,'sleep'),mark(11600,'deep-sleep'),mark(12500,'sleep-twitch'),
    mark(16600,'sleep-loaf'),mark(21600,'sleep-prone'),mark(25200,'sleep-curl'),mark(29000,'sleep-side'),
    mark(32500,'sleep-face'),mark(38900,'sleep-stretch'),mark(43200,'sleep-belly'),mark(44300,'sleep-turn'),
    mark(47500,'wake'),mark(49300,'stretch')
  ],[
    event(0,{kind:'sleep-start'}),
    event(19100,{kind:'sleep-posture',id:'prone'}),event(22700,{kind:'sleep-posture',id:'curl'}),
    event(26300,{kind:'sleep-posture',id:'side'}),event(29900,{kind:'sleep-posture',id:'face'}),
    event(34100,{kind:'sleep-posture',id:'stretch'}),event(40500,{kind:'sleep-posture',id:'belly'}),
    event(44300,{kind:'sleep-posture',id:'side'}),
    move(47500,.2,.3,420),event(49300,{kind:'action',id:'stretch'})
  ]),
  // 突然驚醒與起床氣為獨立情境示範，不插入正常睡姿循環。
  scene('startle-wake',2200,[event(0,{kind:'life',id:'startle-wake'})]),life('wake-grump',3500),
 ]),
 ...chapter('防窺（模擬）',[
  chain(2900,[mark(0,'privacy'),mark(1300,'privacy-look-away')],[event(0,{kind:'privacy',active:true}),event(2600,{kind:'privacy',active:false})]),
 ]),
 ...chapter('空間漫遊原型',[
  ...(['roam-depart','roam-walk','roam-run','roam-turn','roam-brake','roam-crouch','roam-jump','roam-land','roam-climb','roam-fall','edge-peek','roam-nap','roam-return','carry-object','roam-screen','ai-sign'] as const).map(spatial),
 ]),
 ...chapter('雪地空間原型',[
  ...(['snowpack','snow-footprint','snow-paw-shake','snow-body-shake'] as const).map(spatial),
 ]),
 ...chapter('多寵物原型',[
  ...(['multi-gaze','multi-pat','multi-play','multi-rest','multi-input'] as const).map(spatial),
 ]),
];
export const MAIN_DEMO_SCENES=DEMO_SCENES.filter(s=>!s.spatial);
export const DEMO_CHAPTERS=[...new Set(MAIN_DEMO_SCENES.map(s=>s.chapter))];
export const DEMO_STATE_NAMES=new Map<PreviewStateId,string>(PREVIEW_STATES.map(s=>[s.id,s.name]));
export function demoScenesFor(chapter:string){return chapter==='all'?MAIN_DEMO_SCENES:MAIN_DEMO_SCENES.filter(s=>s.chapter===chapter);}
/** 連續時間（毫秒）與情境內偏移共用同一權威資料。 */
export function buildDemoTimeline(scenes:readonly DemoScene[]){
 let total=0;
 const entries=scenes.map(scene=>{const duration=scene.spatial?spatialScenario(scene.spatial).seconds*1000+350:scene.duration;const start=total;total+=duration;return {scene,start,duration};});
 return {entries,total};
}
export function locateDemoTime(timeline:ReturnType<typeof buildDemoTimeline>,time:number){
 const t=Math.max(0,Math.min(Math.max(0,timeline.total-1),Number.isFinite(time)?time:0));
 const index=Math.max(0,timeline.entries.findIndex(e=>t<e.start+e.duration));const entry=timeline.entries[index];
 if(!entry)throw Error('空白展示時間軸');const offset=t-entry.start;
 let markIndex=0;for(let i=1;i<entry.scene.marks.length;i++)if(entry.scene.marks[i].at<=offset)markIndex=i;
 return {index,offset,markIndex,time:t,entry};
}
/** 舊版睡姿情境合併後仍保留使用者原本的相對進度，不跳回章節開頭。 */
export function restoreDemoScenePosition(scene:string,offset:number){
 return scene==='sleep-loaf'?{scene:'doze',offset:16600+Math.min(32699,Math.max(0,offset))}:{scene,offset};
}
export function validateDemoCoverage(){
 const sleeping=MAIN_DEMO_SCENES.find(s=>s.marks[0].id==='doze');
 if(!sleeping)throw Error('缺少連續睡眠情境');
 const wake=sleeping.marks.find(m=>m.id==='wake');
 if(!wake||sleeping.marks.filter(m=>m.id.startsWith('sleep-')&&m.id!=='sleep-enter'&&m.id!=='sleep-twitch').length!==8||
   sleeping.marks.some(m=>m.id.startsWith('sleep-')&&m.at>=wake.at)||
   sleeping.events.some(e=>e.at<wake.at&&e.command.kind!=='sleep-start'&&e.command.kind!=='sleep-posture')||
   sleeping.events.filter(e=>e.command.kind==='sleep-start').length!==1)
   throw Error('七種睡姿與翻身必須先於唯一正常喚醒，且中途不得重設或模擬輸入');
 const ids=DEMO_SCENES.flatMap(s=>s.marks.map(m=>m.id)),expected=PREVIEW_STATES.map(s=>s.id);
 const missing=expected.filter(id=>!ids.includes(id)),extra=ids.filter(id=>!expected.includes(id)),duplicates=ids.filter((id,i)=>ids.indexOf(id)!==i);
 if(missing.length||extra.length||duplicates.length)throw Error('自動展示清冊不一致：missing='+missing.join(',')+' extra='+extra.join(',')+' duplicate='+duplicates.join(','));
 for(const s of DEMO_SCENES){
  if(!s.marks.length||s.marks[0].at!==0||s.marks.some((m,i)=>i>0&&m.at<=s.marks[i-1].at))throw Error('無效展示階段');
  if(s.spatial){if(s.marks.length!==1||!isSpatialId(s.spatial)||s.marks[0].id!==s.spatial||s.events.length)throw Error('無效空間展示');}
  else if(s.duration<=0||s.marks.some(m=>m.at>=s.duration)||s.events.some(e=>e.at<0||e.at>=s.duration||e.command.kind==='move'&&e.at+e.command.duration>s.duration))throw Error('無效展示時序：'+s.marks[0].id);
 }
 return ids.length;
}
export function demoInterpolate(from:DemoPoint,to:DemoPoint,progress:number):DemoPoint{
 const t=Math.max(0,Math.min(1,progress)),u=t*t*(3-2*t);
 return {x:from.x+(to.x-from.x)*u,y:from.y+(to.y-from.y)*u};
}
