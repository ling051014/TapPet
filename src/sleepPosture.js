import {fitTailLength,TAIL_MODEL_LENGTH} from './tailMotion.js';
/** 七種連續睡姿，與生命週期及呼吸共用時計。+Y 向上、+Z 向前。
 * 同一頭部、脊柱截面、四肢與尾根，翻身依序收爪、轉移重心、落定。
 */
export const SLEEP_POSTURES=Object.freeze(['loaf','prone','curl','side','face','stretch','belly']);
export const SLEEP_NAMES=Object.freeze({loaf:'香箱睡',prone:'趴睡',curl:'蜷縮睡',side:'側睡',face:'遮臉睡',stretch:'伸展睡',belly:'仰睡'});
// length, width, thickness, curve, yaw, roll, headY, headPitch, headRoll, canvasTilt, fore, hind, ventral, face, wrap, headReach, reach, headTurn
// reach：前後腿伸展權重，沿軀幹站位移動腿根。headTurn：蜷縮時向胸腹內側回頭。
const DEFINITIONS={
 loaf:    [1.48,1.03,1.04,.04,-.40,0,.77,.15,0,.04,.12,.14,.22,0,.82,.09,0,0],
 prone:   [1.78,1.00,.92,.06,-.96,0,.49,.23,-.10,-.17,.53,.10,.29,0,.68,.14,.30,0],
 curl:    [1.62,1.08,.97,.32,-1.03,.42,.50,.39,.38,.44,-.05,-.12,.20,0,1,-.045,0,.80],
 side:    [1.94,1.00,.91,.10,-1.14,1.57,.51,.07,1.44,-1.10,.14,.04,.40,0,.23,.13,0,0],
 face:    [1.79,1.03,.94,.18,-1.02,1.09,.53,.16,.69,-.57,.15,.11,.36,1,.75,.08,0,0],
 stretch: [2.38,.81,.83,.025,-1.12,1.57,.51,.02,1.44,-1.10,.82,.72,.23,0,.04,.08,1,0],
 belly:   [1.80,1.03,1.01,.07,-.96,3.04,.56,-.13,1.85,-1.45,-.04,-.04,.36,0,.34,.12,0,0]
};
const FIELDS=['length','width','thickness','curve','yaw','roll','headY','headPitch','headRoll','canvasTilt','fore','hind','ventral','face','wrap','headReach','reach','headTurn','headGround'];
export const SLEEP_SHAPES=Object.freeze(Object.fromEntries(SLEEP_POSTURES.map(id=>[id,Object.freeze(Object.fromEntries(FIELDS.map((k,i)=>[k,k==='headGround'?(id==='loaf'?0:1):DEFINITIONS[id][i]])))])));
/** 清醒伸懶腰：雙前爪前伸、肩胸伏低、後腿承重、脊背與臀部拱起。 */
export const STRETCH_SHAPE=Object.freeze({...SLEEP_SHAPES.prone,arch:1,length:1.75,width:.99,thickness:1,curve:.055,yaw:-1.18,roll:0,headY:.51,headPitch:.29,headRoll:-.04,canvasTilt:-.23,fore:.64,hind:.12,reach:0,headTurn:0,ventral:.25,face:0,wrap:.20,headReach:.12});
export const SLEEP_NEIGHBORS=Object.freeze({loaf:['prone','curl'],prone:['loaf','curl','side','stretch'],curl:['loaf','prone','side','face'],side:['prone','curl','face','stretch','belly'],face:['curl','side','prone'],stretch:['prone','side','belly'],belly:['side','stretch']});
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{const t=clamp(x);return t*t*t*(10+t*(-15+6*t));};
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,k)=>a.map(v=>v*k),lerp=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const norm=a=>Math.hypot(...a),unit=a=>mul(a,1/Math.max(1e-8,norm(a))),phase=(t,a,b)=>smooth((t-a)/(b-a));
export function sleepTransition(from,to,t){
 const u=clamp(t),roll=phase(u,.12,.85),body=phase(u,.10,.88),head=phase(u,.20,.96),legs=phase(u,.02,.97),tail=phase(u,.27,1),p={};
 for(const k of FIELDS){const q=k==='roll'||k==='yaw'?roll:k.startsWith('head')||k==='canvasTilt'?head:k==='fore'||k==='hind'||k==='ventral'||k==='face'||k==='reach'?legs:k==='wrap'?tail:body;p[k]=mix(from[k],to[k],q);}
 const lift=Math.sin(Math.PI*body)**2;p.headY+=.035*lift;
 return {shape:p,adjust:lift};
}
export function sleepTransitionDuration(from,to){return 2.15+.45*Math.min(1,Math.abs(SLEEP_SHAPES[from].roll-SLEEP_SHAPES[to].roll));}
export class SleepPostureController{
 constructor(random=Math.random){this.random=random;this.reset();}
 reset(){this.current=this.target='loaf';this.frame=this.from=SLEEP_SHAPES.loaf;this.elapsed=this.duration=this.hold=this.adjust=0;this.wait=18+24*clamp(this.random());this.queue=[];this.last=null;this.session=this.waking=false;}
 adopt(other){for(const k of ['current','target','elapsed','duration','hold','wait','last','adjust','session','waking'])this[k]=other[k];this.frame={...other.frame};this.from={...other.from};this.queue=[...other.queue];}
 path(to){if(!SLEEP_POSTURES.includes(to))return [];const from=this.target,work=[[from]],seen=new Set([from]);while(work.length){const a=work.shift(),last=a.at(-1);if(last===to)return a.slice(1);for(const b of SLEEP_NEIGHBORS[last])if(!seen.has(b)){seen.add(b);work.push([...a,b]);}}return [];}
 request(to){this.queue=this.path(to);if(!this.duration&&this.queue.length)this.begin(this.queue.shift());return this.queue.length>0||this.target===to;}
 begin(id){if(id===this.current)return;this.from=this.frame;this.target=id;this.elapsed=0;this.duration=sleepTransitionDuration(this.current,id);this.hold=0;}
 seek(id){if(!SLEEP_POSTURES.includes(id))return;this.current=this.target=id;this.frame=this.from=SLEEP_SHAPES[id];this.elapsed=this.duration=this.hold=this.adjust=0;this.wait=60;this.queue=[];this.session=true;this.waking=false;}
 step(dt,asleep,weight){
  const d=clamp(Number.isFinite(dt)?dt:0,0,.2);
  if(!asleep&&weight<=.001){if(this.session)this.reset();return this.sample();}
  this.session=true;
  if(!asleep){
   // 先從當下角度收回重心，再配合睡意抬頭；打斷翻身不跳到終點。
   if(!this.waking){this.from=this.frame;this.waking=true;this.elapsed=0;this.duration=0;this.queue=[];}
   this.elapsed+=d;this.frame=sleepTransition(this.from,SLEEP_SHAPES.loaf,phase(this.elapsed,0,.48)).shape;this.adjust=0;return this.sample();
  }
  this.waking=false;if(weight<.98)return this.sample();
  if(this.duration>0){
   this.elapsed=Math.min(this.duration,this.elapsed+d);const u=this.elapsed/this.duration,q=sleepTransition(this.from,SLEEP_SHAPES[this.target],u);
   this.frame=q.shape;this.adjust=q.adjust;
   if(u>=1){this.last=this.current;this.current=this.target;this.frame=SLEEP_SHAPES[this.current];this.duration=this.elapsed=this.adjust=0;this.hold=0;this.wait=18+24*clamp(this.random());}
  }else if(this.queue.length)this.begin(this.queue.shift());
  else{this.hold+=d;if(this.hold>=this.wait){let a=SLEEP_NEIGHBORS[this.current].filter(x=>x!==this.last);if(!a.length)a=SLEEP_NEIGHBORS[this.current];this.begin(a[Math.min(a.length-1,Math.floor(clamp(this.random())*a.length))]);}}
  return this.sample();
 }
 sample(){return {id:this.current,target:this.target,transitioning:this.duration>0&&!this.waking,progress:this.duration>0?clamp(this.elapsed/this.duration):1,adjust:this.adjust,shape:this.frame};}
}
// 從原 Catta 軀幹半寬約 .64、半深約 .69 校正睡姿體積。
// 胸腹及臀部在躺下時仍保有原本體格，頭部網格、耳朵及五官完全不縮放。
// 頭頸內的末端截面維持原值；不要透過增加頸部厚度來填補體積。
// 單一 Bernstein 截面曲線。sqrt(u) 形成圓鈍臀端；半徑沿脊柱連續變化，
// 不在中間截面強制水平切線，避免一節一節的鼓包。保留原有胸腹體積及頸端尺寸。
function section(t){
 const u=clamp(t),v=1-u,k=Math.sqrt(u),a=v*v*v,b=3*u*v*v,c=3*u*u*v,d=u*u*u;
 return [k*(1.1264*a+1.4388*b+.5653*c+.15*d),k*(1.2349*a+1.1229*b+.5159*c+.16*d)];
}
const smoothMax=(a,b,band=.025)=>{const d=Math.abs(a-b),h=Math.max(0,band-d);return Math.max(a,b)+h*h/(4*band);};
// 對應 Catta 正式頭部橢球；YXZ 旋轉後求垂直支撐半徑，不縮放頭部。
const HEAD_RADII=[.86*.72*.86*.94,.66*.72*.86*1.01,.70*.72*.86];
export function sleepHeadSupport(p){
 const cp=Math.cos(p.headPitch),sp=Math.sin(p.headPitch),cr=Math.cos(p.headRoll),sr=Math.sin(p.headRoll);
 return Math.hypot(HEAD_RADII[0]*sr*cp,HEAD_RADII[1]*cr*cp,HEAD_RADII[2]*sp);
}
// 香箱睡頭部可抬起；其餘六種躺姿依頭頰、下巴或後腦的實際接觸半徑落定。
function headRestY(p){return p.arch?p.headY:mix(p.headY,sleepHeadSupport(p)+.010,p.headGround||0);}
export function sleepFrame(p,t){
 const u=clamp(t),co=Math.cos(p.yaw),si=Math.sin(p.yaw),z=(u-.5)*p.length;
 // 截面內側不可越過曲率中心；以最大有效半徑限制蜷縮，翻身時平滑接近上限。
 const maxCurve=.60*p.length*p.length/(Math.PI*Math.PI*Math.max(.66*p.width,.59*p.thickness));
 const curve=-smoothMax(-p.curve,-maxCurve,.015),x=curve*Math.sin(Math.PI*u),dx=curve*Math.PI*Math.cos(Math.PI*u),dz=p.length;
 const forward=unit([co*dx+si*dz,0,-si*dx+co*dz]),lateral=[forward[2],0,-forward[0]],cr=Math.cos(p.roll),sr=Math.sin(p.roll);
 const right=add(mul(lateral,cr),[0,sr,0]),up=add(mul(lateral,-sr),[0,cr,0]);
 // 躺下後依承重方向局部卸力；互逆半徑比例保留原截面面積。
 // 呼吸只使肋腹柔和擴縮，頭頸、臀端及承重面不應整體上下移動。
 const envelope=Math.sin(Math.PI*u)**2;
 const load=p.arch?0:.055*envelope*Math.cos(2*p.roll);
 const rib=p.arch?0:.060*clamp(p.breath||0,-1,1)*envelope*envelope;
 const widthScale=(1+load)*(1+rib),depthScale=(1+rib)/(1+load);
 const baseY=mix(Math.hypot(.64*p.width*widthScale*sr,.57*p.thickness*depthScale*cr)+.008,headRestY(p)-.015,phase(u,.69,1));
 // 腰背與臀部真正抬高，肩胸降低。
 const raisedRump=.73+.19*Math.exp(-(((u-.30)/.26)**2)),bowY=mix(raisedRump,p.headY-.015,phase(u,.34,.93));
 const [r,d]=section(u),width=r*p.width*widthScale,height=d*p.thickness*depthScale,radiusY=Math.hypot(width*sr,height*cr),floor=radiusY+.005;
 // 沿實際旋轉截面的底面建立連續承重區，不能用尾巴或懸起的腳掌代替胸腹承重。
 // 平滑權重保留肩頸、臀端與脊背的連續曲線；只調整截面中心高度，不縮放身體。
 // 躺姿肩胸和骨盆都須落低，不能只用腹部中間一小段接觸。
 const lying=p.arch?0:p.headGround||0,originalContact=Math.sin(Math.PI*u)**4;
 const contact=mix(originalContact,phase(u,0,.27)*(1-phase(u,.72,1)),lying);
 const endY=baseY-.10*lying*(1-phase(u,0,.27));
 const supportedY=mix(endY,floor+.001,contact);
 const center=[co*x+si*z,p.arch?smoothMax(radiusY+.055,bowY):smoothMax(floor,supportedY,.008),-si*x+co*z-.10];
 return {center,forward,lateral,right,up,width,height};
}
/** 單一生命週期的呼吸取樣；不改寫睡姿控制器或轉場時計。 */
export function sleepBreathingShape(p,breath){
 const b=clamp(Number.isFinite(breath)?breath:0,-1,1);
 return p.arch||Math.abs(b)<1e-8?p:{...p,breath:b};
}
export function sleepRingPoint(f,nx,nz){return add(f.center,add(mul(f.right,f.width*nx),mul(f.up,-f.height*nz)));}
export function sleepTorsoPoint(p,t,nx,nz){return sleepRingPoint(sleepFrame(p,t),nx,nz);}
export function sleepHead(p){const f=sleepFrame(p,1),center=add(f.center,mul(f.forward,p.headReach));center[1]=headRestY(p);return {center,pitch:p.headPitch,yaw:Math.atan2(f.forward[0],f.forward[2])+(p.headTurn||0),roll:p.headRoll,canvasTilt:p.canvasTilt};}
/** 伸展睡與遮臉睡的肩胛 / 骨盆站位須隨姿態移動，而非單純拉長四肢。 */
export function sleepLegStation(p,index){
 return index<2?.60+.13*(p.reach||0)+.17*(index===1?p.face:0):.244-.075*(p.reach||0);
}
export function sleepLeg(p,index,adjust=0){
 const front=index<2,side=index%2===0?-1:1,t=sleepLegStation(p,index),f=sleepFrame(p,t),root=sleepTorsoPoint(p,t,side*.23,front?.18:.10);
 const extension=front?p.fore:-p.hind;
 // 腿根可隨胸腹起伏，腳掌目標仍取未呼吸的承重截面。
 const support=p.breath?sleepFrame({...p,breath:0},t):f;
 let foot=add(support.center,add(mul(support.forward,extension),add(mul(support.right,side*.19),mul(support.up,-p.ventral))));
 foot[1]=Math.max(.13,foot[1]);
 // 朝下的腳留在桌面，上側的腳隨側身放鬆；翻至仰睡時逐步抬離桌面。
 // 連續權重避免跨角度時腳掌突然落地或抬起。
 const groundWeight=side<0?1-phase(p.roll,1.55,2.30):1-phase(p.roll,.18,1.12);
 foot[1]=mix(foot[1],.13,groundWeight);
 // 側睡時上側腳放鬆，沿身體前後方向略錯開，避免兩腳疊成同一團。
 // 翻回腹面朝上時，才逐步恢復仰睡的抬腳姿態。
 const sideRest=phase(p.roll,.20,1.20)*(1-phase(p.roll,1.57,2.64));
 if(side>0&&!p.arch){
  const relax=sideRest*(1-(front?.85:0)*p.face)*(1-.82*(p.reach||0));
  foot=add(foot,mul(f.forward,(front?.14:-.16)*relax));
  foot[1]=mix(foot[1],front?.35:.34,relax);
 }
 // 伸展睡的腳掌沿脊柱兩端延伸；側睡則維持屈肢。
 if(p.reach&&!p.arch){
  const w=p.reach,extension=front?p.fore:-p.hind;
  const base=add(support.center,add(mul(f.forward,extension+(side>0?(front?.11:-.09):0)),mul(f.lateral,.27+(side>0?.12:0))));
  base[1]=side>0?.24:.13;foot=lerp(foot,base,w);
 }
 if(front&&side===1&&p.face>0){const h=sleepHead(p),face=add(h.center,add(mul(f.forward,.34),add(mul(f.lateral,.37),[0,.08,0])));foot=lerp(foot,face,p.face);}
 if(p.arch){foot=add(f.center,add(mul(f.forward,front?p.fore:-.10),mul(f.lateral,side*(front?.23:.28))));foot[1]=.13;}
 // 清醒伸懶腰仍沿用原本已校正的拱背、落掌曲線，不套用睡眠腿長。
 if(p.arch){
  const delta=sub(foot,root),dist=norm(delta);
  if(dist>1.02)foot=add(root,mul(delta,1.02/dist));
  const joint=front?lerp(root,foot,1/3):add(lerp(root,foot,.36),add(mul(f.forward,.075),mul(f.right,side*.045)));
  const wrist=lerp(root,foot,front?2/3:.78);
  joint[1]=Math.max(.12,joint[1]);wrist[1]=Math.max(.115,wrist[1]);
  return [root,joint,wrist,foot];
 }
 // 固定骨長的雙段逆向運動學。收爪只折疊關節，不能縮短骨骼。
 foot[1]+=adjust*(index%2===0?.065:.035)*(1-p.face*.4);
 const [upper,lower]=SLEEP_LIMB_LENGTHS[front?'fore':'hind'];
 const max=upper+lower-.008,min=Math.abs(upper-lower)+.035;
 // 優先保留承重腳掌的高度，目標不可達時縮短水平伸距，不把爪子抬離桌面。
 const dy=foot[1]-root[1],horizontal=Math.hypot(foot[0]-root[0],foot[2]-root[2]);
 const reach=Math.sqrt(Math.max(0,max*max-dy*dy));
 if(horizontal>reach){const k=reach/horizontal;foot[0]=mix(root[0],foot[0],k);foot[2]=mix(root[2],foot[2],k);}
 let delta=sub(foot,root),d=norm(delta);
 if(d<min){foot=add(root,mul(d>1e-8?unit(delta):f.forward,min));delta=sub(foot,root);d=norm(delta);}
 // 極端外部姿勢也不得造成無解；內建姿勢均能保持原腳掌高度。
 if(d>max){foot=add(root,mul(unit(delta),max));delta=sub(foot,root);d=norm(delta);}
 const axis=unit(delta),dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0),project=v=>sub(v,mul(axis,dot(v,axis)));
 const along=(upper*upper-lower*lower+d*d)/(2*d),height=Math.sqrt(Math.max(0,upper*upper-along*along)),mid=add(root,mul(axis,along));
 // 彎曲平面隨脊柱及身體翻滾方向改變，優先向身體內側收肘與膝。
 const c=[axis[1]*f.forward[2]-axis[2]*f.forward[1],axis[2]*f.forward[0]-axis[0]*f.forward[2],axis[0]*f.forward[1]-axis[1]*f.forward[0]];
 const preferred=add(mul(c,side),add(mul(f.right,-side),add(mul(f.up,-.5),[0,1,0])));
 const pole=project(preferred);
 let bend=unit(norm(pole)>1e-7?pole:project(norm(project(f.forward))>1e-7?f.forward:f.lateral));
 // 在同一 IK 圓周內限制最低關節高度，不能直接把肘的位置上移而改變骨長。
 const upward=project([0,1,0]),uy=norm(upward);
 if(uy>1e-7&&mid[1]+height*bend[1]<.125){
  const up=mul(upward,1/uy),other=sub(bend,mul(up,dot(bend,up))),target=clamp((.125-mid[1])/Math.max(1e-8,height*uy),-1,1);
  bend=norm(other)>1e-7?add(mul(up,target),mul(unit(other),Math.sqrt(Math.max(0,1-target*target)))):up;
 }
 const joint=add(mid,mul(bend,height)),wrist=lerp(joint,foot,.79);
 return [root,joint,wrist,foot];
}
/** 以原站姿肩根 / 髖根至腳掌距離為基準的風格化固定長度；兩側共用，不隨姿勢或呼吸縮放。 */
export const SLEEP_LIMB_LENGTHS=Object.freeze({fore:Object.freeze([.4032,.4368]),hind:Object.freeze([.4056,.3744])});
/** 兩端沿骨段，僅在關節附近做局部圓角。不能將關節當成整條 Bezier 曲線的控制點。 */
export function sleepLegPoint(q,t,arch=false){
 if(arch)return sleepCubic(q,t);
 const u=clamp(t),a=lerp(q[0],q[1],.88),b=lerp(q[1],q[3],.12);
 if(u<=.44)return lerp(q[0],a,u/.44);
 if(u>=.56)return lerp(b,q[3],(u-.56)/.44);
 const v=(u-.44)/.12;return lerp(lerp(a,q[1],v),lerp(q[1],b,v),v);
}

export function sleepTail(p){
 const f=sleepFrame(p,.147),root=sleepTorsoPoint(p,.147,0,-.43),wrap=p.wrap,rear=mul(f.forward,-1),side=f.lateral;
 if(p.arch){
  return [root,add(root,add(mul(rear,.34),[0,.12,0])),add(root,add(mul(rear,.65),add(mul(side,.12),[0,.78,0]))),add(root,add(mul(rear,.42),add(mul(side,.18),[0,.98,0])))];
 }
 // 睡眠尾根留在臀部，之後向外退出再垂落；末段以桌面為參考而非尾根高度。
 // 3D 尾管半徑約 .084，模型縮放 .90；.10 使尾端貼近桌面而不穿透。
 const restY=.10;
 const c1=add(root,mul(rear,.62));
 const c2=add(root,add(mul(rear,mix(1.10,.26,wrap)),mul(side,mix(.16,1.06,wrap))));
 const end=add(root,add(mul(rear,mix(1.12,-.65,wrap)),mul(side,mix(.22,.85,wrap))));
 c1[1]=restY+.075;c2[1]=restY;end[1]=restY;
 return fitTailLength([root,c1,c2,end],TAIL_MODEL_LENGTH,true);
}
export function sleepCubic(c,t){const u=clamp(t),v=1-u;return c[0].map((x,i)=>v*v*v*x+3*v*v*u*c[1][i]+3*v*u*u*c[2][i]+u*u*u*c[3][i]);}
export function sleepProject(q){return [104*q[0],104*(-q[1]+.20*q[2])];}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function hull(points){const q=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]),chain=a=>{const out=[];for(const p of a){while(out.length>1&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();out.push(p);}return out;};return [...chain(q).slice(0,-1),...chain(q.reverse()).slice(0,-1)];}
/** 2.5D 使用立體截面與正式頭部的投影，不另造一張臉。 */
export function sleepCanvasLayout(p){
 const h=sleepHead(p),head=sleepProject(h.center),rump=sleepProject(sleepFrame(p,0).center),points=[];
 for(let i=0;i<=16;i++){const f=sleepFrame(p,i/16);for(let j=0;j<24;j++){const a=j*Math.PI/12;points.push(sleepProject(sleepRingPoint(f,Math.cos(a),Math.sin(a))));}}
 const co=Math.cos(p.canvasTilt),si=Math.sin(p.canvasTilt);
 for(let j=0;j<64;j++){const a=j*Math.PI/32,x=56*Math.cos(a),y=43*Math.sin(a);points.push([head[0]+co*x-si*y,head[1]+si*x+co*y]);}
 const outline=hull(points),center=outline.reduce((a,b)=>add(a,b),[0,0]).map(v=>v/outline.length),axis=unit(sub(rump,head)),right=[axis[1],-axis[0]];
 const at=angle=>{
  const d=add(mul(axis,-Math.cos(angle)),mul(right,Math.sin(angle)));let hit=Infinity;
  for(let i=0;i<outline.length;i++){const a=outline[i],b=outline[(i+1)%outline.length],e=sub(b,a),ac=sub(a,center),den=d[0]*e[1]-d[1]*e[0];if(Math.abs(den)<1e-9)continue;const t=(ac[0]*e[1]-ac[1]*e[0])/den,u=(ac[0]*d[1]-ac[1]*d[0])/den;if(t>=0&&u>=-1e-8&&u<=1+1e-8)hit=Math.min(hit,t);}
  return add(center,mul(d,Number.isFinite(hit)?hit:0));
 };
 const angles=[-.24,.24];for(let j=1;j<=12;j++)angles.push(mix(.24,Math.PI-.28,j/12));angles.push(Math.PI+.28);for(let j=1;j<=10;j++)angles.push(mix(Math.PI+.28,2*Math.PI-.24,j/11));
 const nodes=angles.map(at),segments=nodes.map((b,i)=>{const a=nodes[(i+24)%25],c=nodes[(i+1)%25],d=nodes[(i+2)%25],span=norm(sub(c,b));const tan=(x,y)=>mul(sub(y,x),Math.min(.16,span*.36/Math.max(.001,norm(sub(y,x)))));return [...add(b,tan(a,c)),...sub(c,tan(b,d)),...c];});
 return {head,rump,outline,start:nodes[0],segments,edge(t,side){return at(side*mix(.40,Math.PI-.28,clamp((t-.12)/.88)));},spine(t){
   const y=(t-.24)*226,headLine=add(head,[-si*y,co*y]);
   if(t<=.30)return headLine;
   // 僅 2.5D 投影接點：原先右極限回到 head，與左側相差 13.56px。
   // 在 .30 至 .38 平滑收回頭部切線偏移；頭中心、其餘取樣站、睡姿輪廓及 3D 均維持原值。
   const neck=lerp(head,headLine,1-phase(t,.30,.38));
   return lerp(neck,sleepProject(sleepFrame(p,clamp((1-t)/.70)).center),phase(t,.30,.52));
 }};
}
