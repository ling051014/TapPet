/** 共用空間狀態機。只接收明確提供的區域 / 平台幾何，不讀視窗內容、不送 OS 輸入。 */
export const SPATIAL_STATES=Object.freeze([{"id":"roam-depart","name":"離開鍵盤","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"roam-walk","name":"走路","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"roam-run","name":"奔跑","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"roam-turn","name":"轉身","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"roam-brake","name":"急煞","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"roam-crouch","name":"跳躍蓄力","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"roam-jump","name":"跳躍","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"roam-land","name":"落地","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"roam-climb","name":"攀爬窗框","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"roam-fall","name":"失去平台","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"edge-peek","name":"貼邊偷看","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"roam-nap","name":"在外蜷睡","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"roam-return","name":"返回鍵盤","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"carry-object","name":"叼走物品","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"roam-screen","name":"跨螢幕移動","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"ai-sign","name":"AI 等待舉牌","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"snowpack","name":"平台積雪","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"snow-footprint","name":"踩雪腳印","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"snow-paw-shake","name":"抖爪上的雪","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"snow-body-shake","name":"全身甩雪","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"multi-gaze","name":"互相追視","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"multi-pat","name":"互相拍打","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"multi-play","name":"互相玩耍","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"multi-rest","name":"共同休息","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"},{"id":"multi-input","name":"鍵鼠分工","detail":"空間互動實驗場：共用路徑與姿態；原生桌面尚待接入"}]);
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease=u=>u*u*(3-2*u);
const lerp=(a,b,u)=>a+(b-a)*u;
const inset=p=>Math.min(26,(p.right-p.left)/3);
const at=(p,x)=>({x:clamp(x,p.left+inset(p),p.right-inset(p)),y:p.y});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function isSpatialId(id){return SPATIAL_STATES.some(s=>s.id===id);}
export function demoWorld(){return {areas:[{id:'A',left:0,right:320,top:0,bottom:340},{id:'B',left:320,right:640,top:0,bottom:340}],platforms:[{id:'floor-a',left:0,right:320,y:310,screen:'A'},{id:'floor-b',left:320,right:640,y:310,screen:'B'},{id:'home',left:35,right:215,y:245,screen:'A'},{id:'shelf',left:225,right:320,y:170,screen:'A'},{id:'ledge',left:320,right:600,y:170,screen:'B'},{id:'upper',left:460,right:590,y:45,screen:'B'}],home:{x:105,y:245},homePlatform:'home'};}
function adjacent(a,b,world){
 if(a.id===b.id)return false;
 const gap=Math.max(0,Math.max(a.left,b.left)-Math.min(a.right,b.right));
 const rise=a.y-b.y;
 if(a.screen!==b.screen){
  const A=world.areas.find(x=>x.id===a.screen),B=world.areas.find(x=>x.id===b.screen);
  return !!A&&!!B&&Math.abs(rise)<=1&&gap<=1&&(Math.abs(A.right-B.left)<=1||Math.abs(B.right-A.left)<=1)&&a.y>=Math.max(A.top,B.top)&&a.y<=Math.min(A.bottom,B.bottom);
 }
 if(rise>100)return rise<=145&&gap<=1;
 return rise>=-145&&gap+inset(a)+inset(b)<=180;
}
export function routePlatforms(world,from,to){
 if(!world.platforms.some(p=>p.id===from)||!world.platforms.some(p=>p.id===to))return null;
 const q=[[from]],seen=new Set([from]);
 while(q.length){const path=q.shift(),id=path.at(-1);if(id===to)return path;const a=world.platforms.find(p=>p.id===id);
  for(const b of world.platforms)if(!seen.has(b.id)&&adjacent(a,b,world)){seen.add(b.id);q.push([...path,b.id]);}
 }return null;
}
export class RoamActor{
 constructor(world,pos=world.home,platform=world.homePlatform){this.world=world;this.pos={...pos};this.platform=platform;this.facing=1;this.queue=[];this.clip=null;this.stride=0;this.speed=0;this.clock=0;this.footprints=[];this.lastFoot=-1;this.carry=false;this.role=null;}
 get active(){return !!this.clip||this.queue.length>0;}
 get state(){return this.clip?.id??'rest';}
 support(id=this.platform){return this.world.platforms.find(p=>p.id===id);}
 clear(){this.clip=null;this.queue=[];this.speed=0;this.carry=false;}
 setRole(role){this.role=role==='keyboard'||role==='mouse'?role:null;}
 add(id,to,duration,platform=this.platform,facing=this.facing){const from=this.queue.at(-1)?.to??this.clip?.to??this.pos;this.queue.push({id,from:{...from},to:{...to},duration:Math.max(.08,duration),platform,facing,elapsed:0});}
 next(){if(!this.clip&&this.queue.length){this.clip=this.queue.shift();this.clip.from={...this.pos};}}
 move(target,x,fast=false,returning=false){
  const path=routePlatforms(this.world,this.platform,target);if(!path||!Number.isFinite(x))return false;
  const current=this.support();if(!current)return false;
  this.clear();let p=current,here={...this.pos};
  const first=this.support(path[1]);const direction=Math.sign((first?(first.left+first.right)/2:x)-here.x)||this.facing;
  if(direction!==this.facing)this.add('roam-turn',here,.35,p.id,direction);
  if(p.id===this.world.homePlatform&&!returning)this.add('roam-depart',here,.45,p.id,direction);
  for(const id of path.slice(1)){
   const n=this.support(id),start=at(p,(n.left+n.right)/2),end=at(n,start.x);
   if(dist(here,start)>1)this.add(fast?'roam-run':'roam-walk',start,dist(here,start)/(fast?160:85),p.id,Math.sign(start.x-here.x)||direction);
   if(p.screen!==n.screen)this.add('roam-screen',end,dist(start,end)/90,n.id,Math.sign(end.x-start.x)||direction);
   else if(Math.abs(p.y-n.y)<=1&&Math.abs(start.x-end.x)<=54)this.add('roam-walk',end,dist(start,end)/85,n.id,Math.sign(end.x-start.x)||direction);
   else{this.add('roam-crouch',start,.36,p.id,direction);this.add(p.y-n.y>100?'roam-climb':'roam-jump',end,p.y-n.y>100?1.4:.85,n.id,Math.sign(end.x-start.x)||direction);this.add('roam-land',end,.3,n.id,direction);}
   here=end;p=n;
  }
  const end=at(p,x);if(dist(here,end)>1)this.add(returning?'roam-return':fast?'roam-run':'roam-walk',end,dist(here,end)/(fast?160:85),p.id,Math.sign(end.x-here.x)||direction);
  this.add('roam-brake',end,.32,p.id,Math.sign(end.x-here.x)||direction);this.next();return true;
 }
 recall(){if(this.clip&&['roam-jump','roam-climb','roam-fall'].includes(this.clip.id)){this.queue=[];this.recallAfterLanding=true;return true;}return this.move(this.world.homePlatform,this.world.home.x,true,true);}
 gesture(id,duration=2){if(!this.support())return false;this.clear();this.add(id,this.pos,duration);this.next();return true;}
 removePlatform(id){this.world.platforms=this.world.platforms.filter(p=>p.id!==id);if(this.platform!==id&&this.clip?.platform!==id){this.queue=this.queue.filter(c=>c.platform!==id);return;}this.clear();
  const p=this.world.platforms.filter(p=>p.y>=this.pos.y&&this.pos.x>=p.left&&this.pos.x<=p.right).sort((a,b)=>a.y-b.y)[0];
  if(p){this.add('roam-fall',at(p,this.pos.x),Math.max(.25,Math.sqrt(2*Math.max(1,p.y-this.pos.y)/550)),p.id);this.add('roam-land',at(p,this.pos.x),.3,p.id);this.next();}
 }
 step(dt,snow=false){
  const d=clamp(Number.isFinite(dt)?dt:0,0,.05);this.clock+=d;this.footprints=this.footprints.filter(p=>p.age<8);for(const p of this.footprints)p.age+=d;this.next();
  const c=this.clip;if(c){
   if(!this.support(c.platform)){this.removePlatform(c.platform);return this.sample();}
   c.elapsed=Math.min(c.duration,c.elapsed+d);const u=clamp(c.elapsed/c.duration),s=ease(u),old={...this.pos};this.facing=c.facing;
   this.pos={x:lerp(c.from.x,c.to.x,s),y:lerp(c.from.y,c.to.y,c.id==='roam-fall'?u*u:s)-(c.id==='roam-jump'?Math.sin(Math.PI*u)*(25+Math.abs(c.to.y-c.from.y)*.25):0)};
   this.speed=d>0?dist(old,this.pos)/d:0;this.stride=(this.stride+this.speed*d/46)%1;
   if(snow&&this.speed>5&&['roam-walk','roam-run','roam-return','roam-screen'].includes(c.id)&&this.clock-this.lastFoot>.22){this.lastFoot=this.clock;this.footprints.push({x:this.pos.x,y:this.pos.y,age:0,side:this.footprints.length%2});if(this.footprints.length>24)this.footprints.shift();}
   if(u>=1){this.pos={...c.to};this.platform=c.platform;this.clip=null;if(this.recallAfterLanding){this.recallAfterLanding=false;this.recall();}this.next();}
  }else this.speed=0;return this.sample();
 }
 sample(){
  const c=this.clip,id=c?.id??'rest',u=c?clamp(c.elapsed/c.duration):0,w=Math.sin(Math.PI*u);
  const gait=['roam-walk','roam-run','roam-return','roam-screen','roam-climb'].includes(id);
  const feet=[0,.5,.75,.25].map(phase=>{const p=(phase+this.stride)%1,s=p>.62?(p-.62)/.38:0;return {x:gait?Math.cos(p*Math.PI*2)*(id==='roam-run'?15:9):0,y:gait?-Math.sin(s*Math.PI)*13:0};});
  return {id,progress:u,x:this.pos.x,y:this.pos.y,facing:this.facing,stride:this.stride,speed:this.speed,feet,squash:id==='roam-crouch'?w*.7:id==='roam-land'?w*.55:id==='roam-brake'?w*.4:0,curl:['roam-nap','multi-rest'].includes(id)?ease(clamp(u*3)):0,gaze:['multi-gaze','multi-pat','multi-play','edge-peek'].includes(id)?this.facing:0,reach:['multi-pat','multi-play','snow-paw-shake','multi-input'].includes(id)?w:0,carry:this.carry||id==='carry-object',sign:id==='ai-sign',shake:['snow-paw-shake','snow-body-shake'].includes(id)?w:0,role:this.role};
 }
}
export class SpatialMotion{
 constructor(world=demoWorld(),pair=false){this.world=JSON.parse(JSON.stringify(world));this.actors=[new RoamActor(this.world)];if(pair)this.actors.push(new RoamActor(this.world,{x:510,y:310},'floor-b'));this.snow=0;this.targetSnow=0;this.toy=null;this.clock=0;this.schedule=[];}
 at(time,fn){this.schedule.push({time,fn});this.schedule.sort((a,b)=>a.time-b.time);}
 setSnow(on){this.targetSnow=on?1:0;}
 routeInput(kind){const role=kind==='key'?'keyboard':'mouse',i=this.actors.findIndex(a=>a.role===role);if(i>=0)this.actors[i].gesture('multi-input',.8);return i>=0?i:null;}
 recall(){this.schedule=[];this.toy=null;this.actors[0].recall();}
 step(dt,blocked=false){const d=clamp(Number.isFinite(dt)?dt:0,0,.05);if(blocked){this.schedule=[];this.toy=null;for(const a of this.actors)a.clear();return this.sample();}
  this.clock+=d;while(this.schedule[0]?.time<=this.clock)this.schedule.shift().fn();this.snow=lerp(this.snow,this.targetSnow,Math.min(1,d*.9));for(const a of this.actors)a.step(d,this.snow>.2);return this.sample();}
 sample(){return {world:this.world,actors:this.actors.map(a=>a.sample()),snow:this.snow,footprints:this.actors.flatMap(a=>a.footprints),toy:this.toy};}
}
export function spatialScenario(id){
 if(!isSpatialId(id))throw Error('Unknown spatial state');
 const scene=new SpatialMotion(demoWorld(),id.startsWith('multi-')),a=scene.actors[0],b=scene.actors[1];
 const place=(actor,p,x)=>{actor.clear();actor.platform=p;actor.pos=at(actor.support(p),x);};
 let seconds=2.6;
 switch(id){
  case 'roam-depart':a.move('home',180);break;
  case 'roam-walk':case 'roam-run':place(a,'floor-a',70);a.move('floor-a',260,id==='roam-run');break;
  case 'roam-turn':place(a,'floor-a',250);a.move('floor-a',70);break;
  case 'roam-brake':place(a,'floor-a',120);a.move('floor-a',165,true);break;
  case 'roam-crouch':case 'roam-jump':case 'roam-land':place(a,'home',180);a.move('shelf',265);break;
  case 'roam-climb':place(a,'ledge',520);a.move('upper',520);break;
  case 'roam-fall':place(a,'shelf',265);a.removePlatform('shelf');break;
  case 'roam-screen':place(a,'floor-a',280);a.move('floor-b',450);break;
  case 'roam-return':place(a,'home',175);a.recall();break;
  case 'edge-peek':place(a,'ledge',570);a.gesture(id);break;
  case 'roam-nap':place(a,'shelf',270);a.gesture(id,4);seconds=4;break;
  case 'carry-object':place(a,'floor-a',70);a.move('floor-a',260);a.carry=true;break;
  case 'ai-sign':place(a,'home',105);a.move('home',175);scene.at(1.9,()=>a.gesture(id,3));seconds=4.9;break;
  case 'snowpack':scene.setSnow(true);seconds=4;break;
  case 'snow-footprint':place(a,'floor-a',80);scene.setSnow(true);scene.at(.7,()=>a.move('floor-a',260));seconds=3.3;break;
  case 'snow-paw-shake':case 'snow-body-shake':place(a,'floor-a',100);scene.setSnow(true);a.move('floor-a',190);scene.at(1.7,()=>a.gesture(id,2.6));seconds=4.3;break;
  default:place(a,'floor-b',410);place(b,'floor-b',515);a.facing=1;b.facing=-1;
   if(id==='multi-input'){a.setRole('keyboard');b.setRole('mouse');scene.routeInput('key');scene.routeInput('mouse');}
   else{if(id==='multi-play')scene.toy={x:463,y:245};a.gesture(id,3);b.gesture(id,3);}break;
 }
 return {scene,seconds};
}
export function spatialPreview(id){const {scene,seconds}=spatialScenario(id);let best=null;
 for(let i=0;i<Math.ceil(seconds*60);i++){const s=scene.step(1/60),a=s.actors[0];if(a.id===id&&a.progress>=.4&&a.progress<=.7)return s;if(id==='carry-object'&&a.carry&&a.speed>20)return s;if(id==='snowpack'&&s.snow>.75)return s;if(id==='snow-footprint'&&s.footprints.length>=3)return s;if(a.id===id)best=s;}
 return best??scene.sample();
}
