import assert from 'node:assert/strict';
import {build} from 'esbuild';

// 載入實際 TypeScript 模組，避免測試複製一套公式。
const bundle=await build({stdin:{contents:"export * from './src/idleMotion.ts';export * from './src/previewStates.ts';",resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node'});
const {IDLE_MOTIONS,IdleMotionController,PREVIEW_STATES,PREVIEW_STATES_3D}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
assert.strictEqual(PREVIEW_STATES_3D,PREVIEW_STATES,'雙模式不可各自持有清單');
const ids=PREVIEW_STATES.map(x=>x.id);
assert.equal(ids.length,new Set(ids).size);
assert(ids.length>=24);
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
