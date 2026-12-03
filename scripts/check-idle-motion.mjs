import assert from 'node:assert/strict';
import './check-feline-gait.mjs';
import './check-orbit-gesture.mjs';
import {build} from 'esbuild';

// 載入實際 TypeScript 模組，避免測試複製一套公式。
const bundle=await build({stdin:{contents:"export * from './src/idleMotion.ts';export * from './src/lifeMotion.ts';export * from './src/socialMotion.ts';export * from './src/signalMotion.ts';export * from './src/previewStates.ts';export * from './src/heldInputTracker.ts';export * from './src/interactionBehavior.ts';export * from './src/manualPetActions.ts';export * from './src/inputScenarios.ts';export * from './src/companionSession.ts';export * from './src/aiActivity.ts';export * from './src/contextMotion.ts';export * from './website/src/demoSequence.ts';export * from './src/eyeClosure.ts';export * from './src/tailKeys.ts';export * from './src/keyboardLayout.ts';export * from './src/appearanceMotion.js';export * from './src/handoverForm.js';export * from './src/handoverShape2d.js';",resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node'});
const {APPEARANCE_VARIANTS,AppearanceShuffleBag,appearanceTiming,sampleAppearance,appearanceFoot,appearanceGroundFoot,appearanceGroundPosition,handoverTiming,sampleHandover,handoverContour,handoverLeg2D,handoverLegForeground,handoverOutline2D,handoverLegShape2D,handoverTorso3D,handoverHead3D,handoverJoint3D,handoverFoot3D,handoverTail3D,buildDemoTimeline,locateDemoTime,blinkEnvelope,stepEyeClosure,eyesFullyClosed,eyeOpeningRatio,closedLidColor,isTailEdgeKey,isTailKey,tailDemoKey,getKeyboardLayout,validateDemoCoverage,DEMO_SCENES,DEMO_CHAPTERS,demoScenesFor,ContextMotion,normalizeMonthDay,isLunarNewYear,normalizePower,snowParticle,AiActivity,normalizeAiEvent,CompanionSession,normalizeCompanionCommand,INPUT_PREVIEWS,prepareInputPreview,MANUAL_PET_ACTIONS,isManualPetAction,HeldInputTracker,InteractionBehavior,IDLE_MOTIONS,IdleMotionController,LifeMotionController,LIFE_PREVIEWS,prepareLifePreview,SocialMotionController,SOCIAL_PREVIEWS,prepareSocialPreview,PLAY_PREVIEWS,preparePlayPreview,PROP_PREVIEWS,preparePropPreview,KEY_REACTION_PREVIEWS,KeyReactionController,prepareKeyReactionPreview,MUSIC_PREVIEWS,MusicMotionController,prepareMusicPreview,PREVIEW_STATES,PREVIEW_STATES_3D}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
for(const random of [()=>0,()=>.999999,()=>.37,Math.random]){
 const bag=new AppearanceShuffleBag(random);let last=null;
 for(let j=0;j<80;j++){const batch=Array.from({length:APPEARANCE_VARIANTS.length},()=>bag.next());assert.equal(new Set(batch).size,APPEARANCE_VARIANTS.length);assert.notEqual(batch[0],last);last=batch.at(-1);}
}
for(const v of APPEARANCE_VARIANTS){const t=appearanceTiming(v);assert.equal(sampleAppearance(v,'out',0).travel,0);assert(sampleAppearance(v,'out',t.reaction+t.exit).hidden);assert(sampleAppearance(v,'in',0).hidden);assert.equal(sampleAppearance(v,'in',t.entry+t.settle).active,false);const p=sampleAppearance(v,'in',200);assert(p.travel<0&&p.walk>0);assert(Math.abs(appearanceFoot(p,0).x+appearanceFoot(p,1).x)<1e-10);}
const tailModule=await import('../src/tailMotion.js');
for(const lift of [-1,-.5,0,.5,1])for(const lash of [-1,0,1]){
 const c=tailModule.emotionalTailControls(lift,lash),root=c[0];assert.deepEqual(root,[0,0,0]);
 let len=0,last=root;for(let i=1;i<=48;i++){const p=tailModule.tailCubicPoint(c,i/48);len+=Math.hypot(...p.map((x,j)=>x-last[j]));last=p;}
 assert(Math.abs(len-1.43)<.01,'情緒改變不得縮短尾巴');
}
const tk={startX:0,startY:0,cp1X:15,cp1Y:0,cp2X:40,cp2Y:-35,endX:50,endY:-60},normalTail=tailModule.tailSegments2D(tk),kinkTail=tailModule.tailSegments2D(tk,1);
assert.deepEqual(tailModule.tailPoint2D(normalTail,0),tailModule.tailPoint2D(kinkTail,0));
assert.deepEqual(tailModule.tailPoint2D(normalTail,1),tailModule.tailPoint2D(kinkTail,1));
for(let i=0;i<=80;i++){const a=tailModule.tailPoint2D(normalTail,i/100),b=tailModule.tailPoint2D(kinkTail,i/100);assert(Math.hypot(a.x-b.x,a.y-b.y)<1e-7,'麒麟尾不可改變近端');}
assert.equal(tailModule.tailLightningOffset(.865),1);assert(Math.abs(tailModule.tailLightningOffset(.93)+.72)<1e-10);
const raisedTail=tailModule.emotionalTailControls(0),raisedTip=raisedTail[3];assert(raisedTip[1]>1.20&&Math.abs(raisedTip[2])<.30,'一般行走尾巴必須朝上');
const headGeometry=await import('../src/handoverShape2d.js');
for(const facing of [-1,-.65,0,.65,1]){
 const p={...sampleHandover('puff',3000).incoming,stand:1,facing,look:facing*.72,headDip:0,headReach:0,crouch:0,arch:0,bob:0};
 const h=headGeometry.handoverOutline2D(p);
 assert(Math.abs(headGeometry.handoverHeadYaw2D(p))<=1.02,'頭部保留三分之四視角');
 assert(h.points.length===25&&h.points.every(q=>q.every(Number.isFinite)));
 assert(Math.abs(h.points[4][0]-h.points[22][0])>100,'維持圓潤臉頰');
 const opposite=headGeometry.handoverOutline2D({...p,facing:-facing,look:-p.look});
 for(const [left,right] of [[0,1],[2,24],[3,23],[4,22],[5,21]]){
  assert(Math.abs(h.points[left][0]+opposite.points[right][0])<1e-6,'左右頭型對稱');
  assert(Math.abs(h.points[left][1]-opposite.points[right][1])<1e-6);
 }
}
// Handover is not serial skin swapping: both distinct actors remain present at contact
// and the newcomer begins settling while the old pet still departs.
const signatures=new Set();
for(const v of APPEARANCE_VARIANTS){
 const timing=handoverTiming(v),total=timing.approach+timing.contact+timing.depart+timing.settle;
 const start=sampleHandover(v,0),contact=sampleHandover(v,timing.approach+timing.contact*.5),depart=sampleHandover(v,timing.approach+timing.contact+timing.depart*.72),end=sampleHandover(v,total);
 signatures.add(JSON.stringify([contact.outgoing.ears,contact.outgoing.puff,contact.outgoing.look,contact.outgoing.tail,contact.outgoing.arch,contact.outgoing.headDip,contact.outgoing.headReach]));
 assert(!start.outgoing.hidden&&start.incoming.hidden);
 assert.equal(sampleHandover(v,timing.approach*.25).outgoing.stand,0,'新貓入場時舊貓必須仍坐著');
 assert(contact.bothVisible&&contact.phase==='contact'&&contact.incoming.look>0);
 if(v!=='glance')assert(contact.outgoing.look<0);else assert(contact.outgoing.look>0,'回頭必須有獨立轉頭動作');
 assert(depart.bothVisible&&depart.outgoing.travel>0&&depart.incoming.shift>-.43);
 assert(end.outgoing.hidden&&!end.incoming.hidden&&!end.incoming.active&&end.incoming.shift===0&&end.incoming.stand===0);
 assert.deepEqual(end.incoming,sampleHandover(v,total+200).incoming,'結束後維持相同待機姿勢');
 for(const [field,value] of Object.entries(end.incoming))if(typeof value==='number')assert.equal(value,0,'接班後不能殘留 '+field);
 const turning=sampleHandover(v,timing.approach+timing.contact+timing.depart*.93).incoming;
 assert(turning.facing<1&&turning.stand<1,'轉身與坐下在離場末段開始');
 assert(contact.incoming.stand===1&&contact.incoming.facing===1);
 if(v==='reluctant')assert(contact.outgoing.stand===1&&contact.outgoing.crouch>.8&&contact.outgoing.pawLift>.5);
 else assert(contact.outgoing.stand===1);
 if(v==='glance')assert(contact.outgoing.facing>-.3&&contact.outgoing.turnStep>.6);
 else assert(contact.outgoing.facing===-1);
 if(v==='puff')for(let j=0;j<=100;j++){const a=sampleHandover(v,timing.approach+timing.contact*j/101);assert(a.outgoing.facing===-1&&a.incoming.facing===1&&a.outgoing.turnStep===0,'炸毛反應不可混入轉身');}
 for(let ms=0;ms<=total;ms+=5){
   const frame=sampleHandover(v,ms);
   if(frame.bothVisible)assert(frame.outgoing.travel+frame.outgoing.shift>frame.incoming.travel+frame.incoming.shift);
   for(const p of [frame.outgoing,frame.incoming])if(p.walk>.999){const pos=appearanceGroundPosition(p,1.6,1.6);let supports=0;for(let foot=0;foot<4;foot++){const a=appearanceGroundFoot(p,foot,pos),b=appearanceGroundFoot(p,foot,pos+.000001);if(a.planted){supports++;if(b.planted)assert(Math.abs(a.x-b.x-.000001)<1e-8,'支撐腳不可沿桌面滑動');}}assert(supports>=2);}
 }
 for(const boundary of [timing.approach,timing.approach+timing.contact,timing.approach+timing.contact+timing.depart]){
   const a=sampleHandover(v,boundary-.001),b=sampleHandover(v,boundary);
   for(const role of ['outgoing','incoming'])for(const field of ['travel','shift','look','lean','stand','facing','arch','headDip','headReach','turnStep','blink','crouch','stance','pawLift','tailLift'])assert(Math.abs(a[role][field]-b[role][field])<.005);
 }
}
assert.equal(signatures.size,5,'五種交接反應需有不同姿態');
for(const facing of [-1,-.5,0,.5,1]){
 const p={...sampleHandover('puff',3000).incoming,stand:1,facing,turnStep:0};
 const legs=Array.from({length:4},(_,i)=>handoverLeg2D(p,i,{x:0,lift:0}));
 for(const leg of legs)assert([leg.root.x,leg.root.y,leg.foot.x,leg.foot.y,leg.knee.x,leg.knee.y].every(Number.isFinite));
 if(facing===0){assert(Math.abs(legs[2].foot.x-legs[0].foot.x)>12);assert(Math.abs(legs[3].foot.x-legs[1].foot.x)>12);assert.equal(handoverLegForeground(p,0),1);assert.equal(handoverLegForeground(p,2),0);}
}

for(const v of APPEARANCE_VARIANTS){
 const tm=handoverTiming(v),p=sampleHandover(v,tm.approach+tm.contact*.5).incoming;
 const head=handoverContour(p,.24),rear=handoverContour(p,.9);
 assert(head.x-rear.x>110,'側身需有明確頭臀間距');
 const a=handoverTorso3D(p,.25,0),b=handoverTorso3D(p,.75,0),h=handoverHead3D(p);
 assert(b[2]-a[2]>.7&&Math.abs(b[1]-a[1])<.55&&h[2]>b[2],'3D 軀幹應沿獨立水平脊椎延伸');
 for(let i=0;i<4;i++){const j=handoverJoint3D(p,i),foot=handoverFoot3D(i);assert(j[1]>foot[1]+.4);}
 const root=handoverTail3D(p,0),ra=handoverTorso3D(p,.16,0),rb=handoverTorso3D(p,.16,Math.PI);
 assert(root.every((x,i)=>Math.abs(x-(ra[i]+rb[i])*.5)<1e-10),'尾根必須位於實際臀部截面內');
 for(let u=0;u<=1;u+=.02)for(let angle=0;angle<Math.PI*2;angle+=.4)assert(handoverTorso3D(p,u,angle).every(Number.isFinite));
}
// Use the actual 2.5D painter's closed silhouette and limb roots, not only the
// older abstract torso stations. Looking back must not cross the neck/back.
const handoverCross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function handoverCrosses(pts){for(let i=0;i<pts.length;i++)for(let j=i+2;j<pts.length;j++){if((j+1)%pts.length===i)continue;const a=pts[i],b=pts[(i+1)%pts.length],c=pts[j],d=pts[(j+1)%pts.length];if(handoverCross(a,b,c)*handoverCross(a,b,d)<-1e-7&&handoverCross(c,d,a)*handoverCross(c,d,b)<-1e-7)return true;}return false;}
function handoverInside(pts,x,y){let inside=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const a=pts[i],b=pts[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
for(const variant of APPEARANCE_VARIANTS){
 const total=Object.values(handoverTiming(variant)).reduce((a,b)=>a+b,0);
 for(let ms=0;ms<=total;ms+=20){const frame=sampleHandover(variant,ms);for(const p of [frame.outgoing,frame.incoming]){
  if(p.hidden||p.stand<=.0001)continue;
  const g=handoverOutline2D(p);
  assert(!handoverCrosses(g.points),'2.5D 輪廓自交 '+variant+' '+ms);
  for(let i=0;i<4;i++){const leg=handoverLegShape2D(p,i,appearanceGroundFoot(p,i,p.shift+p.travel*1.8),19,g.points);
   assert(handoverInside(g.points,leg.rx-leg.u,leg.ry)&&handoverInside(g.points,leg.rx+leg.u,leg.ry),'腿根必須在身體內');}
 }}
}
// The dorsal arch is not a facial deformation. Sample the entire real
// puff envelope and assert the same crown/cheeks/jaw for identical head pose.
const puffTiming=handoverTiming('puff');
for(let ms=0;ms<=puffTiming.contact;ms+=10){
 const frame=sampleHandover('puff',puffTiming.approach+ms);
 for(const p of [frame.outgoing,frame.incoming]){
  const actual=handoverOutline2D(p),flat=handoverOutline2D({...p,arch:0,puff:0});
  for(const i of [0,1,2,3,4,5,6,20,21,22,23,24]){
   assert.deepEqual(actual.points[i],flat.points[i],'拱背不得擠壓臉頰或下顎');
  }
 }
}
for(const facing of [-1,1]){
 const p={...sampleHandover('puff',3000).incoming,facing,look:facing*.72,stand:1,arch:0,puff:0,crouch:0,headDip:0,headReach:0,bob:0};
 const outline=handoverOutline2D(p);
 assert(outline.points[13][1]>=-45,'站姿必須保留飽滿腹部');
 const leg=handoverLegShape2D(p,0,{x:0,lift:0},19,outline.points);
 assert(leg.ry>=-95&&leg.t>=13,'短而圓潤的腳掌與腿根');
}
// Check actual shoulder/hip distance, not overall bounding-box width
// (which can increase simply because of the head or tail).
for(const facing of [-1,1]){
 const p={...sampleHandover('puff',3000).incoming,facing,look:facing*.72,stand:1,arch:0,puff:0,crouch:0,headDip:0,headReach:0,bob:0,stance:0};
 const body=handoverOutline2D(p),legs=[0,1,2,3].map(i=>handoverLegShape2D(p,i,{x:0,lift:0},19,body.points));
 const shoulder=(legs[0].rx+legs[1].rx)/2,hip=(legs[2].rx+legs[3].rx)/2;
 assert(Math.abs(shoulder-hip)>115,'側身肩臀距離不足');
 const frontFoot=(legs[0].fx+legs[1].fx)/2,hindFoot=(legs[2].fx+legs[3].fx)/2;
 assert(Math.abs(frontFoot-hindFoot)>150,'後腳須隨延長的臀部移動');
 assert(body.points[13][1]>=-45,'不可藉由縮薄腹部增加身體長度');
}
assert.strictEqual(PREVIEW_STATES_3D,PREVIEW_STATES,'雙模式不可各自持有清單');
const ids=PREVIEW_STATES.map(x=>x.id);
assert.equal(ids.length,new Set(ids).size);
assert.equal(ids.length,187);
assert.equal(validateDemoCoverage(),ids.length,'每個可視語意與變體必須納入自動展示');
assert.equal(DEMO_SCENES.filter(s=>s.spatial).length,25);
const timeline=buildDemoTimeline(DEMO_SCENES);assert(timeline.total>178000);
for(const [i,e] of timeline.entries.entries()){assert.equal(locateDemoTime(timeline,e.start).index,i);for(const [j,m] of e.scene.marks.entries()){const at=locateDemoTime(timeline,e.start+m.at);assert.equal(at.index,i);assert.equal(at.markIndex,j);assert.equal(at.offset,m.at);}assert(e.duration>0);}
assert.equal(locateDemoTime(timeline,Infinity).index,0);assert.equal(locateDemoTime(timeline,timeline.total).index,DEMO_SCENES.length-1);
for(const layout of ['laptop','108'])for(const orient of ['cat','viewer']){const l=getKeyboardLayout(layout),ids=new Set(l.keys.map(k=>k.id));for(const k of l.keys){const allowed=isTailEdgeKey(k,layout,orient);assert.equal(isTailKey(k,'smart',ids,layout,orient),allowed);assert.equal(isTailKey(k,'custom',ids,layout,orient),allowed);assert.equal(isTailKey(k,'edge',ids,layout,orient),allowed);assert.equal(isTailKey(k,'off',ids,layout,orient),false);if(allowed){const gap=orient==='cat'?k.uStart:l.totalUnits-k.uStart-k.uWidth;assert(Math.abs(gap)<=.12+1e-6);}}for(const id of ['space','enter','a','l','d']){const k=l.keys.find(x=>x.id===id);assert(k&&!isTailKey(k,'custom',ids,layout,orient));}assert(isTailEdgeKey(tailDemoKey(layout,orient),layout,orient));}
for(const fps of [30,60,120]){let eyelid=0,fullyClosed=false;for(let i=0;i<=Math.ceil(.20*fps);i++){eyelid=stepEyeClosure(eyelid,blinkEnvelope(i/fps/.20),1/fps);if(eyesFullyClosed(eyelid))fullyClosed=true;}assert(fullyClosed,'眨眼必須具有完全閉合幀');}
assert.equal(stepEyeClosure(0,.85,1/60),1);assert(!eyesFullyClosed(stepEyeClosure(0,.38,1/60)));assert.equal(stepEyeClosure(0,0,1/60,true),1);
assert.equal(DEMO_CHAPTERS.flatMap(ch=>demoScenesFor(ch)).length,DEMO_SCENES.filter(s=>!s.spatial).length);
assert.equal(demoScenesFor('all').flatMap(s=>s.marks).length,162);
assert(demoScenesFor('all').every(s=>!s.spatial),'實驗性四足不得混入一般播放');
assert(DEMO_CHAPTERS.every(ch=>!ch.includes('原型')));
assert.equal(eyeOpeningRatio(0),1);assert.equal(eyeOpeningRatio(1),0);for(let c=.05;c<.8;c+=.05)assert(eyeOpeningRatio(c)<eyeOpeningRatio(c-.05));
for(const fur of ['#141314','#fbf9f3','#4a382c','#ef9e4b']){const color=closedLidColor(fur);assert(/^#[0-9a-f]{6}$/.test(color));assert.notEqual(color,fur);assert.notEqual(color,'#d4f044');}
for(const s of DEMO_SCENES){const keys=new Set(),buttons=new Set();let tail=false;for(const {command:c} of s.events){if(c.kind==='key'){if(c.down)keys.add(c.vk);else keys.delete(c.vk);}if(c.kind==='mouse'){if(c.down)buttons.add(c.button);else buttons.delete(c.button);}if(c.kind==='tail-key'){assert.notEqual(tail,c.down);tail=c.down;}}assert.equal(tail,false,'尾巴展示鍵未放開');assert.equal(keys.size,0,'展示鍵未放開');assert.equal(buttons.size,0,'展示滑鼠未放開');}
const demo=new IdleMotionController(()=>0);demo.setDemoControlled(true);for(let i=0;i<600;i++)demo.step(1/60,false);assert.equal(demo.sample().id,null,'展示不得插入隨機動作');demo.requestDemoAction('firefly-chase',true);for(let i=0;i<250;i++)demo.step(1/60,false);assert.equal(demo.sample().playPhase,'miss','落空須由完整捕獵動作產生');demo.setDemoControlled(false);
const advance=(m,n,blocked=false)=>{for(let i=0;i<n;i++)m.step(1/60,blocked);};
for(const def of IDLE_MOTIONS){
  assert(ids.includes(def.id));
  const c=new IdleMotionController(()=>.5);c.reset(false);c.play(def.id);advance(c,def.frames);
  const p=c.sample();assert.equal(p.id,def.id);assert(p.progress>0&&p.progress<1);assert(p.weight>0);
  assert(Object.values(p).filter(x=>typeof x==='number').every(Number.isFinite));
  c.preserveDuring(()=>{c.interrupt(true);});assert.deepEqual(c.sample(),p);
  c.interrupt();assert(c.sample().exiting);advance(c,1,true);assert(c.sample().weight<p.weight);
  advance(c,30,true);assert.equal(c.sample().id,null);
  c.play(def.id);c.interrupt(true);assert.equal(c.sample().id,null);
  c.play(def.id);advance(c,Math.ceil(def.duration*60)+2);assert.equal(c.sample().id,null);
}
const c=new IdleMotionController(()=>0);advance(c,300);assert.equal(c.sample().id,'head-tilt');
c.interrupt(true);advance(c,600,true);assert.equal(c.sample().id,null);
console.log('共用圖鑑、自主動作、冷卻、平滑中斷、隱私取消與保留時間軸通過');

const gate={privacy:false,held:false,petting:false,tailBusy:false};
const advanceLife=(life,n,g=gate)=>{for(let i=0;i<n;i++)life.step(1/60,g);return life.sample();};
const life=new LifeMotionController();
life.setSleepDelay(0);advanceLife(life,3600);assert.equal(life.sample().phase,'awake');
life.setSleepDelay(10);life.seekIdleForPreview();assert.equal(advanceLife(life,30).phase,'doze');
assert.equal(advanceLife(life,85).phase,'sleep-enter');
advanceLife(life,660);assert.equal(life.sample().phase,'deep-sleep');
life.keyStroke();const waking=advanceLife(life,1);
assert(waking.sleep>0&&waking.sleep<1&&waking.wakeGrump&&waking.angry);
advanceLife(life,120,{...gate,petting:true});assert(!life.sample().angry);
life.reset();for(let i=0;i<100;i++)life.keyStroke(true);assert.equal(life.sample().cps,0);
for(let i=0;i<6;i++)life.keyStroke();assert(advanceLife(life,60).angry);
const serial=life.sample().slamSerial;advanceLife(life,120,{...gate,tailBusy:true});assert.equal(life.sample().slamSerial,serial);
life.step(1/60,{...gate,privacy:true});assert.equal(life.sample().anger,0);assert.equal(life.sample().cps,0);
for(const def of LIFE_PREVIEWS){
  assert(ids.includes(def.id));
  const a=new LifeMotionController(()=>.5),b=new LifeMotionController(()=>.5);
  const n=prepareLifePreview(a,def.id);assert.equal(prepareLifePreview(b,def.id),n);
  assert.deepEqual(advanceLife(a,n),advanceLife(b,n));
}
console.log('生命週期 / 情緒圖鑑、熟睡與喚醒、重複鍵過濾、安撫、尾巴占用與隱私通過');

const socialGate={privacy:false,held:false,sleeping:false};
const tickSocial=(c,n,g=socialGate)=>{for(let i=0;i<n;i++)c.step(1/60,g);return c.sample();};
const social=new SocialMotionController();
social.observe(.05,.1,null,1000,true);social.observe(.49,.30,'head',1080,true);
assert.equal(social.sample().phase,'startle');
assert.equal(tickSocial(social,51).phase,'puff-up');assert(social.sample().puff>.95);
assert.equal(tickSocial(social,60).phase,'alert');
assert.equal(tickSocial(social,150).phase,null);
social.reset();social.observe(.5,.4,'nose',1000,true);social.press(1001);assert(social.release(1100,true));
assert.equal(social.sample().phase,'nose-boop');
social.reset();social.observe(.5,.4,'tail',1000,true);social.rawMove(.4,.4);social.press(1001);social.rawMove(.43,.4);assert(!social.release(1100,true));
social.reset();social.observe(.5,.4,'tail',1000,true);social.press(1001);assert(social.release(1100,true));assert.equal(social.sample().phase,'tail-poke');
social.reset();let socialTime=1000;for(let i=0;i<45;i++){social.observe(i%2?.47:.51,.4,'body',socialTime,true);socialTime+=50;tickSocial(social,3);}
assert.equal(social.sample().phase,'knead');
const kneading=tickSocial(social,20);assert(Math.abs(kneading.kneadLeft+kneading.kneadRight-kneading.knead)<1e-8);
tickSocial(social,16,{...socialGate,held:true});assert(!social.sample().active);
social.reset();for(let i=0;i<4;i++){social.observe(i%2?.48:.51,.4,'chin',1000+i*50,true);tickSocial(social,3);}assert.equal(social.sample().phase,'chin-scratch');
social.reset();social.observe(.51,.4,'body',1000,true);social.press(1001);
for(let i=0;i<20;i++){social.observe(i%2?.47:.51,.4,'body',1050+i*50,true);tickSocial(social,3);}assert(!social.active,'拖曳不可觸發踩奶');social.finishPointer();
social.play('fright');tickSocial(social,45);social.step(1/60,{...socialGate,privacy:true});assert.equal(social.sample().puff,0);
for(const def of SOCIAL_PREVIEWS){assert(ids.includes(def.id));const a=new SocialMotionController(),b=new SocialMotionController();const n=prepareSocialPreview(a,def.id);assert.equal(n,prepareSocialPreview(b,def.id));const x=tickSocial(a,n),y=tickSocial(b,n);assert.deepEqual(x,y);assert.equal(x.phase,def.id);}
console.log('八項受驚與親密互動、共用相位、短按 / 拖曳辨識、中斷與隱私通過');

const playPhases=['watch','aim','wiggle','pounce','hit','miss'];
for(const [i,def] of PLAY_PREVIEWS.entries()){
  assert(ids.includes(def.id));
  const a=new IdleMotionController(()=>.5),b=new IdleMotionController(()=>.5);
  a.reset(false);b.reset(false);
  const n=preparePlayPreview(a,def.id);assert.equal(n,preparePlayPreview(b,def.id));
  advance(a,n);advance(b,n);assert.equal(a.sample().playPhase,playPhases[i]);assert.deepEqual(a.sample(),b.sample());
  a.interrupt();advance(a,16,true);assert.equal(a.sample().id,null);
}
const queued=new IdleMotionController(()=>.5);
queued.queue('firefly-chase');queued.preserveDuring(()=>{queued.interrupt(true);});
advance(queued,30);assert.equal(queued.sample().id,'firefly-chase','切換不得清除排隊中的玩耍動作');
const dream=new LifeMotionController();dream.setSleepDelay(0);advanceLife(dream,3600);
assert.equal(dream.sample().phase,'awake');
const micro=new InteractionBehavior();micro.begin(0);micro.mouseMove(.5,.5,0,420,440);
for(let i=0;i<240;i++)micro.update(1/60,90000+i*16,.5,.5,.5,.5,0,false,false);
assert(micro.snapshot().sleepiness>.8);assert.equal(micro.mouseMove(.501,.5,94000,420,440),false);assert.equal(micro.mouseMove(.504,.5,95000,420,440),false);assert(micro.snapshot().sleepiness>.8);assert.equal(micro.mouseMove(.51,.5,96000,420,440),true);assert.equal(micro.snapshot().sleepiness,0);
const sa=new LifeMotionController(()=>.01),sb=new LifeMotionController(()=>.99);for(let i=0;i<1000;i++)sb.step(1/60);sa.setSnapshotRandom(true);sb.setSnapshotRandom(true);
const fa=prepareLifePreview(sa,'typing-annoy'),fb=prepareLifePreview(sb,'typing-annoy');assert.equal(fa,fb);for(let i=0;i<fa;i++){sa.step(1/60);sb.step(1/60);}const la=sa.sample(),lb=sb.sample();for(const k of ['phase','angry','anger','annoyance','blink','impact','cps'])assert.equal(la[k],lb[k],`快照相對時計不一致: ${k}`);
const dreamFrames=prepareLifePreview(dream,'sleep-twitch');advanceLife(dream,dreamFrames);
assert.equal(dream.sample().phase,'deep-sleep');assert(Math.abs(dream.sample().dreamTwitch)>.01);
for(const def of KEY_REACTION_PREVIEWS){
  assert(ids.includes(def.id));const a=new KeyReactionController(),b=new KeyReactionController();
  const n=prepareKeyReactionPreview(a,def.id);assert.equal(n,prepareKeyReactionPreview(b,def.id));
  for(let i=0;i<n;i++){a.step(1/60,false);b.step(1/60,false);}
  assert.equal(a.sample().id,def.id);assert(a.sample().alpha>0);assert.deepEqual(a.sample(),b.sample());
  a.step(1/60,true);assert.equal(a.sample().id,null);
}
const repeat=new KeyReactionController();for(let i=0;i<20;i++)repeat.keyDown(8,true);assert.equal(repeat.sample().id,null);
repeat.keyDown(0x11,false);repeat.keyDown(0x53,false);assert.equal(repeat.sample().id,'shortcut-save');
repeat.clearHeld();repeat.step(1/60,true);repeat.keyDown(0x53,false);assert.equal(repeat.sample().id,null);
for(const def of MUSIC_PREVIEWS){
  assert(ids.includes(def.id));const a=new MusicMotionController(),b=new MusicMotionController();
  const n=prepareMusicPreview(a,def.id);assert.equal(n,prepareMusicPreview(b,def.id));
  for(let i=0;i<n;i++){a.step(1/60,false,0,false);b.step(1/60,false,0,false);}
  assert.deepEqual(a.sample(),b.sample());assert(a.sample().headphones>.9);
  if(def.id==='meeting'||def.id==='meeting-shush'){assert(a.sample().environment.meeting);assert.equal(a.sample().weight,0);if(def.id==='meeting-shush')assert(a.sample().environment.shush>0);}
  else if(def.id==='music-detect'||def.id==='music-spectrum'){assert(a.sample().environment.playing);assert(a.sample().weight>.7);assert.equal(Boolean(a.sample().environment.bands),def.id==='music-spectrum');}
  else if(def.id!=='headphones')assert(a.sample().weight>.9);
}
const music=new MusicMotionController();music.setMode('dance');
for(let i=0;i<75;i++)music.step(1/60,false,0,false);
const dancing=music.sample();music.setMode('off');assert.deepEqual({...music.sample(),mode:'dance'},dancing);
for(let i=0;i<120;i++)music.step(1/60,true,1,false);
assert.equal(music.sample().weight,0);assert(Math.abs(music.sample().paw)<.001);
music.setMode('dance');music.step(1/60,false,0,true);assert.equal(music.sample().weight,0);
console.log('捕獵階段、排程保留、睡夢抽動、快捷鍵、模擬音樂淡入淡出通過');

for(const def of PROP_PREVIEWS){const a=new IdleMotionController(()=>.5),b=new IdleMotionController(()=>.5);a.reset(false);b.reset(false);const n=preparePropPreview(a,def.id);assert.equal(n,preparePropPreview(b,def.id));advance(a,n);advance(b,n);assert.deepEqual(a.sample(),b.sample());assert.equal(a.sample().propPhase,def.id);assert(ids.includes(def.id));}
const food=new IdleMotionController(()=>.5);food.requestAction('feed-eat');advance(food,30);assert.equal(food.sample().id,'feed-eat');const seen=new Set();for(let i=0;i<330;i++){food.step(1/60,false);const p=food.sample();seen.add(p.propPhase);if(p.propPhase==='feed-hold')assert(Math.abs(p.pawReach-p.leftPawReach)<1e-9);}for(const phase of ['feed-offer','feed-hold','feed-eat','feed-burp'])assert(seen.has(phase));food.requestAction('feed-eat');advance(food,40);assert.equal(food.sample().id,'feed-full');
const trouble=new IdleMotionController(()=>.5);trouble.play('object-push');advance(trouble,140);trouble.interrupt();advance(trouble,30,true);advance(trouble,40);assert.equal(trouble.sample().id,'caught');advance(trouble,120);assert.equal(trouble.sample().id,'innocent');trouble.interrupt(true);assert.equal(trouble.sample().playAlpha,0);
const awakeMusic=new LifeMotionController();awakeMusic.setSleepDelay(10);advanceLife(awakeMusic,2400,{...gate,keepAwake:true});assert.equal(awakeMusic.sample().phase,'awake');
console.log('187 個唯一預覽 ID（含 25 個空間實驗情境）、投餵、雙爪持物、冷卻、搗蛋中斷及音樂清醒條件通過');

const tracker=new HeldInputTracker();
tracker.keyDown(65);tracker.keyDown(65);tracker.keyDown(13);tracker.mouseDown('left');tracker.mouseDown('right');
assert.deepEqual(tracker.snapshot(),{keys:[65,13],buttons:['left','right']});
tracker.keyUp(65);tracker.mouseUp('left');assert.deepEqual(tracker.snapshot(),{keys:[13],buttons:['right']});
tracker.setPrivacy(true);tracker.keyDown(66);tracker.mouseDown('left');assert.deepEqual(tracker.snapshot(),{keys:[],buttons:[]});
tracker.setPrivacy(false);assert.deepEqual(tracker.snapshot(),{keys:[],buttons:[]});
// 腳掌分工依按住期間綁定；滑鼠與新按鍵都不可搶走現有腳掌。
for(const layout of ['laptop','108'])for(const orientation of ['cat','viewer']){
  const keys=getKeyboardLayout(layout).keys,behavior=new InteractionBehavior();
  const down=(id,vk=keys.find(k=>k.id===id).vkCodes[0])=>behavior.keyDown(vk,keys.find(k=>k.id===id),0,.5,.5);
  const up=id=>behavior.keyUp(keys.find(k=>k.id===id).vkCodes[0]);
  const choose=(mouse,excluded)=>{const r=behavior.chooseKeys(mouse,orientation,layout,excluded);return [r.left?.id??null,r.right?.id??null,r.hind?.id??null];};
  down('w');assert.deepEqual(choose(true),[null,'w',null]);
  down('a');assert.deepEqual(choose(true),[null,'w','a']);
  down('lshift');assert.deepEqual(choose(true),[null,'w','a']);
  down('w');assert.deepEqual(choose(true),[null,'w','a'],'重複 keyDown 不得搶爪');
  assert.deepEqual(choose(false),['lshift','w','a'],'滑鼠停下只補空位，不搬移 W/A');
  assert.deepEqual(choose(true),['lshift','w','a'],'滑鼠恢復不可搶走左爪');
  up('w');down('s');assert.deepEqual(choose(true),['lshift','s','a']);
  down('d');assert.deepEqual(choose(true),['lshift','s','a']);
  up('a');assert.deepEqual(choose(true),['lshift','s','d'],'放開後才補等待鍵');
  behavior.reset();assert.deepEqual(choose(false),[null,null,null]);

  // 一次收到多個事件（畫面尚未更新）也依原始按下順序分配。
  down('w');down('a');down('lshift');assert.deepEqual(choose(true),[null,'w','a']);
  up('w');assert.deepEqual(choose(true),[null,'lshift','a']);
  behavior.reset();

  // 左爪先按住鍵才開始移鼠，原本的腳掌不能離開。
  const leftKey=keys.find(k=>k.id===(orientation==='cat'?'p':'a'));
  down(leftKey.id);assert.deepEqual(choose(false),[leftKey.id,null,null]);
  assert.deepEqual(choose(true),[leftKey.id,null,null]);
  down('w');assert.deepEqual(choose(true),[leftKey.id,'w',null]);
  behavior.reset();

  // 修飾鍵的通用 VK 與左右專屬 VK 共用同一鍵帽；最後放開才釋放。
  down('lshift',0x10);down('lshift',0xa0);
  assert.deepEqual(choose(true),[null,'lshift',null]);
  behavior.keyUp(0x10);assert.deepEqual(choose(true),[null,'lshift',null]);
  behavior.keyUp(0xa0);assert.deepEqual(choose(true),[null,null,null]);
  down('w');down('a');assert.deepEqual(choose(true,new Set(['w'])),[null,'a',null]);
  assert.deepEqual(choose(true),[null,'a','w'],'尾巴不可達時只補空閒腳掌');
  behavior.reset();
}
console.log('兩種鍵盤及方向的固定腳掌分工、滑鼠切換、補位、重複鍵及尾巴排除測試通過');
const shortcut=new KeyReactionController();shortcut.keyDown(0x11,false);
shortcut.preserveHeldDuring(()=>shortcut.clearHeld());shortcut.keyDown(0x53,false);assert.equal(shortcut.sample().id,'shortcut-save');
console.log('目前按鍵快照、防窺清空及修飾鍵保留測試通過');

const head=new SocialMotionController();head.observe(.5,.3,'head',1000,true);
head.press(1010);assert(!head.release(1050,true));head.press(1200);assert(head.release(1240,true));assert.equal(head.sample().phase,'blink-reply');assert(tickSocial(head,55).blink>.9);
head.reset();head.observe(.5,.3,'head',2000,true);head.press(2010);head.release(2050,true);head.cancelHeadTap();head.press(2200);assert(!head.release(2240,true));assert.equal(head.sample().phase,null);
head.reset();head.observe(.5,.3,'head',3000,true);head.rawMove(.5,.3);head.press(3010);head.rawMove(.55,.3);assert(!head.release(3050,true));head.press(3200);assert(!head.release(3240,true));
for(const [id,target] of [['prey-play','fish'],['prey-mouse','mouse'],['prey-spider','spider']]){
 const p=new IdleMotionController(()=>.5);p.reset(false);p.play(id);advance(p,90);assert.equal(p.sample().playTarget,target);assert.equal(p.sample().playPhase,'aim');
 p.preserveDuring(()=>p.interrupt(true));assert.equal(p.sample().playTarget,target);p.interrupt(true);assert.equal(p.sample().playTarget,null);
}
for(const id of ['two-keys','four-keys','key-hold','key-repeat','mouse-both','blink-reply','prey-mouse','prey-spider'])assert(ids.includes(id));
console.log('雙擊慢眨眼及三種捕獵目標測試通過');

const blinkLife=new LifeMotionController(()=>.5);
let blinkSeen=false;for(let i=0;i<220;i++){if(blinkLife.step(1/60,gate).blink>.8)blinkSeen=true;}
assert(blinkSeen,'自然眨眼未由共用時計觸發');
blinkLife.seekBlinkForPreview();assert(advanceLife(blinkLife,5).blink>.95);
assert.equal(blinkLife.step(1/60,{...gate,blinkBlocked:true}).blink,0);
const sudden=new LifeMotionController(()=>.5);let nWake=prepareLifePreview(sudden,'startle-wake');
assert(advanceLife(sudden,nWake).startleWake>.8);assert(sudden.sample().wakeGrump);
advanceLife(sudden,60);assert.equal(sudden.sample().startleWake,0);
const gentle=new LifeMotionController(()=>.5);advanceLife(gentle,prepareLifePreview(gentle,'wake'));assert.equal(gentle.sample().startleWake,0);
const slam=new LifeMotionController(()=>.5);advanceLife(slam,prepareLifePreview(slam,'thump-fx'));assert(slam.sample().impact>.1);
slam.step(1/60,{...gate,privacy:true});assert.equal(slam.sample().impact,0);
console.log('共用自然眨眼、熟睡驚醒及捶桌衝擊回歸通過');

for(const [id,target] of [['gift','gift'],['pet-note','note'],['water-reminder','water'],['coffee','coffee']]){
  const a=new IdleMotionController(()=>.5),b=new IdleMotionController(()=>.5);
  a.requestAction(id);b.requestAction(id);advance(a,140);advance(b,140);
  const pose=a.sample();assert.equal(pose.id,id);assert.equal(pose.playTarget,target);
  assert(pose.playAlpha>.8&&pose.propGrip>.6&&pose.pawReach>.8&&pose.leftPawReach===pose.pawReach);
  assert.deepEqual(pose,b.sample());a.preserveDuring(()=>a.interrupt(true));assert.deepEqual(a.sample(),pose);
  a.interrupt();advance(a,18,true);assert.equal(a.sample().playTarget,null);
  b.interrupt(true);assert.equal(b.sample().playAlpha,0);
  const ordinary=new IdleMotionController(()=>.999);
  for(let i=0;i<3600;i++){ordinary.step(1/60,false);assert.notEqual(ordinary.sample().id,id,'手動陪伴不得隨機觸發');}
}
console.log('禮物、便條、飲水與咖啡的共用持物 / 中斷 / 模式切換及手動限定通過');

assert.equal(MANUAL_PET_ACTIONS.length,11);for(const action of MANUAL_PET_ACTIONS){assert(ids.includes(action.id));assert(isManualPetAction(action.id));}assert(!isManualPetAction('unknown-action'));assert(!isManualPetAction(null));

// 同一輸入序列驅動兩種引擎；測試時間前進、鍵碼按放成對及有效座標。
for(const def of INPUT_PREVIEWS){const log=[],held=new Set();const a={advance:n=>{assert(n>0);log.push(['advance',n]);},down:vk=>{assert(!held.has(vk));held.add(vk);log.push(['down',vk]);},up:vk=>{assert(held.delete(vk));log.push(['up',vk]);},move:(x,y)=>{assert(x>=0&&x<=1&&y>=0&&y<=1);log.push(['move',x,y]);},mouseDown:b=>log.push(['mouseDown',b]),mouseUp:b=>log.push(['mouseUp',b]),tailEnter:()=>{log.push(['tailEnter']);return 0x14;},game:()=>log.push(['game'])};const n=prepareInputPreview(a,def.id);assert(n>0);assert(log.length>0);assert(ids.includes(def.id));}
const breathLife=new LifeMotionController(()=>.5);const breath0=breathLife.sample().breath;advanceLife(breathLife,45);assert(breathLife.sample().breath!==breath0);const preAnger=new LifeMotionController(()=>.5);advanceLife(preAnger,prepareLifePreview(preAnger,'annoyed'));assert(preAnger.sample().annoyance>0&&!preAnger.sample().angry);const sustained=new LifeMotionController(()=>.5);advanceLife(sustained,prepareLifePreview(sustained,'typing-annoy'));assert(sustained.sample().annoyance>.5);

const safe={privacy:false,available:true,game:false,idleSeconds:0,cps:0,social:null,angry:false};
const session=new CompanionSession();
assert.equal(session.step(.1,safe,0),null);
assert.equal(normalizeCompanionCommand({mode:'unexpected'},0),null);
assert.equal(normalizeCompanionCommand({mode:'focus',minutes:500,startedAt:100},0).minutes,120);
session.set({mode:'focus',minutes:1,startedAt:0});
assert.equal(session.step(.1,safe,59999),null);
assert.equal(session.step(.1,{...safe,privacy:true},60000),null);
assert.equal(session.step(.1,{...safe,available:false},65000),null);
assert.equal(session.step(.1,safe,65001),'focus-complete');assert.equal(session.mode,'off');
session.set({mode:'companion',minutes:1,startedAt:0});
for(let i=0;i<310;i++)session.step(.2,{...safe,available:false,privacy:true},0);
assert.equal(session.step(.2,safe,0),null);
for(let i=0;i<400;i++)assert.equal(session.step(.2,{...safe,idleSeconds:i*.2},i*200),null,'無實際活動時不應開始工作計時');
session.step(.1,{...safe,cps:7,available:false},0);
assert.equal(session.step(.1,safe,0),'typing-record');
for(let i=0;i<3;i++){session.step(.1,{...safe,social:'happy',available:false},0);session.step(.1,safe,0);}
assert.equal(session.step(.1,{...safe,social:'chin-scratch'},0),'bond-celebrate');
for(let i=0;i<310;i++)session.step(.2,{...safe,available:false},0);
assert.equal(session.step(.1,safe,0),'work-break');
for(let i=0;i<310;i++)session.step(.2,{...safe,available:false},0);
assert.equal(session.step(.1,safe,0),'work-break');assert.equal(session.step(.1,safe,0),'water-reminder');
const focusMotion=new IdleMotionController(()=>.5);focusMotion.setCompanion({mode:'focus',minutes:25,startedAt:Date.now()});advance(focusMotion,200);assert.equal(focusMotion.sample().id,null);advance(focusMotion,600);assert.equal(focusMotion.sample().id,null,'專注時不得自動抽選新動作');
console.log('選配陪伴模式：真實時間專注、防窺閘門、匿名紀錄、親密里程碑、工作與飲水提醒通過');

let aiNow=0;const ai=new AiActivity(()=>aiNow);assert(!ai.report({sessionId:'one',state:'working'}));ai.setEnabled(true);assert.equal(ai.report({sessionId:'one',state:'working'}),'changed');assert.equal(ai.step(false,false),null);assert.equal(ai.step(true,false),'ai-working');assert.equal(ai.report({sessionId:'one',state:'working'}),'heartbeat');assert.equal(ai.step(true,false),null);assert(ai.report({sessionId:'one',state:'waiting'}));assert.equal(ai.step(true,false),'ai-wait');assert(ai.report({sessionId:'one',state:'done'}));assert.equal(ai.step(true,false),'ai-done');assert(!ai.report({sessionId:'one',state:'done'}));assert.equal(normalizeAiEvent({sessionId:'a/b',state:'working'}),null);assert.equal(normalizeAiEvent({sessionId:'a',state:'working',prompt:'x'}),null);ai.report({sessionId:'a',state:'working'});ai.report({sessionId:'b',state:'working'});assert.equal(ai.step(true,false),'ai-working');aiNow+=6001;assert.equal(ai.step(true,false),'ai-multi');aiNow+=120001;assert.equal(ai.step(true,false),null);assert(!ai.active);ai.report({sessionId:'two',state:'working'});ai.step(true,true);assert(!ai.active);ai.setEnabled(false);assert(!ai.report({sessionId:'one',state:'working'}));

let contextNow=new Date(2026,11,25,9).getTime(),saved=null;const ctxMotion=new ContextMotion(()=>contextNow);const cfg={enabled:true,birthday:'12-25',anniversary:'12-25',lateHour:23,sulk:true,winter:true};ctxMotion.configure(cfg,{lastDay:Math.floor(Date.UTC(2026,11,20)/86400000),served:{}},v=>saved=v);assert.equal(ctxMotion.step(true,false,10,false),null);ctxMotion.noteActivity();const contextSeen=new Set();for(let i=0;i<14;i++){contextNow+=1000;const v=ctxMotion.step(true,false,10,false);if(v){assert(!contextSeen.has(v));contextSeen.add(v);}}for(const id of ['greeting','sulk','birthday','anniversary','christmas','coffee','winter-curl','snowfall'])assert(contextSeen.has(id));assert(saved.lastDay!==null);assert.equal(normalizeMonthDay('02-30'),'');assert.equal(normalizeMonthDay('02-29'),'02-29');assert.equal(normalizePower({level:2,charging:false}),null);ctxMotion.setPowerEnabled(true);ctxMotion.reportPower({level:.1,charging:false});contextNow+=1000;assert.equal(ctxMotion.step(true,false,0,false),'low-battery');assert(ctxMotion.lowPower);ctxMotion.reportPower({level:.1,charging:true});contextNow+=1000;assert.equal(ctxMotion.step(true,false,0,false),'charging');assert(!ctxMotion.lowPower);ctxMotion.configure({enabled:false});contextNow+=1000;assert.equal(ctxMotion.step(true,false,15,true),'self-type');contextNow+=1000;assert.equal(ctxMotion.step(true,false,15,true),null);for(let i=0;i<12;i++){const p=snowParticle(i,.5);assert(p.y>=0&&p.y<1&&p.alpha>=0&&p.alpha<=1);} 

const dragLife=new LifeMotionController(()=>.5);dragLife.setDragging(true);advanceLife(dragLife,35);assert(dragLife.sample().drag>.95);dragLife.setDragging(false);advanceLife(dragLife,60);assert(dragLife.sample().drag<.01);dragLife.setCometEnabled(true);dragLife.keyStroke();advanceLife(dragLife,12);assert(dragLife.sample().cometStrength>.05);dragLife.step(.1,{...gate,privacy:true});assert.equal(dragLife.sample().cometStrength,0);dragLife.clearTransient();assert.equal(dragLife.sample().drag,0);

// 環抱保持放鬆平台期，輸入中斷沿共用時間軸返回。
{const c=new IdleMotionController(()=>.5);c.play('tail-wrap');for(let i=0;i<120;i++)c.step(1/60,false);assert(c.sample().tailWrap>.99);c.interrupt();for(let i=0;i<16;i++)c.step(1/60,true);assert.equal(c.sample().tailWrap,0);}
