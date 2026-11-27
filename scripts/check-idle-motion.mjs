import assert from 'node:assert/strict';
import {build} from 'esbuild';

// 載入實際 TypeScript 模組，避免測試複製一套公式。
const bundle=await build({stdin:{contents:"export * from './src/idleMotion.ts';export * from './src/lifeMotion.ts';export * from './src/socialMotion.ts';export * from './src/previewStates.ts';",resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node'});
const {IDLE_MOTIONS,IdleMotionController,LifeMotionController,LIFE_PREVIEWS,prepareLifePreview,SocialMotionController,SOCIAL_PREVIEWS,prepareSocialPreview,PREVIEW_STATES,PREVIEW_STATES_3D}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
assert.strictEqual(PREVIEW_STATES_3D,PREVIEW_STATES,'雙模式不可各自持有清單');
const ids=PREVIEW_STATES.map(x=>x.id);
assert.equal(ids.length,new Set(ids).size);
assert(ids.length>=42);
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
console.log('共用圖鑑、八項動作、冷卻、平滑中斷、隱私取消與保留時間軸通過');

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
  const a=new LifeMotionController(),b=new LifeMotionController();
  const n=prepareLifePreview(a,def.id);assert.equal(prepareLifePreview(b,def.id),n);
  assert.deepEqual(advanceLife(a,n),advanceLife(b,n));
}
console.log('十項生命週期／情緒圖鑑、熟睡與喚醒、重複鍵過濾、安撫、尾巴占用與隱私通過');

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
console.log('八項受驚與親密互動、共用相位、短按／拖曳辨識、中斷與隱私通過');
