import {SPATIAL_STATES,isSpatialId,spatialScenario,type SpatialMotion} from '../../src/spatialMotion.js';
import {drawSpatial2d} from '../../src/spatialView2d';
import type {SpatialView3D} from '../../src/spatialView3d';
import type {WebGLRenderer} from 'three';
import {BUILTIN_WEB_CATS} from './builtinCats';
import {syncStyledSelect} from './styledSelect';
export function initSpatialStage(){
 const details=document.getElementById('spatial-experiment') as HTMLDetailsElement|null;if(!details)return;
 const canvas=document.getElementById('spatial-2d') as HTMLCanvasElement, surface=document.getElementById('spatial-3d') as HTMLCanvasElement;
 const state=document.getElementById('spatial-state') as HTMLSelectElement,mode=document.getElementById('spatial-mode') as HTMLSelectElement,skin=document.getElementById('spatial-skin') as HTMLSelectElement,status=document.getElementById('spatial-status')!;
 const play=document.getElementById('spatial-play') as HTMLButtonElement,recall=document.getElementById('spatial-recall') as HTMLButtonElement;
 for(const item of SPATIAL_STATES)state.append(new Option(item.name,item.id));
 for(const item of BUILTIN_WEB_CATS)skin.append(new Option(item.name,item.id));
 let view:SpatialView3D|null=null,renderer:WebGLRenderer|null=null,scene:SpatialMotion|null=null,frame=0,last=0,remaining=0,visible=false,token=0;
 const stop=()=>{if(frame)cancelAnimationFrame(frame);frame=0;last=0;};
 const release=()=>{view?.dispose();renderer?.dispose();view=null;renderer=null;};
 const draw=()=>{if(!scene)return;const s=scene.sample(),a=BUILTIN_WEB_CATS.find(c=>c.id===skin.value)??BUILTIN_WEB_CATS[0],b=BUILTIN_WEB_CATS.find(c=>c.id!==a.id)!;
  if(mode.value==='3d'&&view&&renderer)view.render(renderer,s,[a,b]);else drawSpatial2d(canvas.getContext('2d')!,s,[a,b]);
  const def=SPATIAL_STATES.find(d=>d.id===s.actors[0].id);status.textContent=(def?.name??'待機')+' · '+(s.actors.length===2?'雙貓':'單貓')+' · 空間原型';
 };
 const resize=()=>{const width=Math.max(1,Math.round(canvas.parentElement!.clientWidth)),height=Math.round(width*380/640),dpr=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);canvas.style.height=height+'px';surface.style.height=height+'px';renderer?.setPixelRatio(dpr);renderer?.setSize(width,height,false);draw();};
 const tick=(now:number)=>{frame=0;if(!details.open||!visible||document.hidden||!scene)return;if(!last)last=now;
  if(now-last>=32){let dt=Math.min(.05,(now-last)/1000);last=now;scene.step(dt);remaining-=dt;draw();}
  if(remaining>0)frame=requestAnimationFrame(tick);else last=0;
 };
 const resume=()=>{if(!frame&&scene&&remaining>0&&details.open&&visible&&!document.hidden)frame=requestAnimationFrame(tick);};
 async function switchMode(){const t=++token;stop();if(mode.value==='3d'){
   try{if(!renderer){const [{WebGLRenderer},{SpatialView3D}]=await Promise.all([import('three'),import('../../src/spatialView3d')]);if(t!==token||!details.open)return;renderer=new WebGLRenderer({canvas:surface,alpha:true,antialias:true,powerPreference:'low-power'});renderer.setClearColor(0,0);view=new SpatialView3D();}canvas.hidden=true;surface.hidden=false;}
   catch{mode.value='2d';syncStyledSelect(mode);status.textContent='此裝置無法啟用 WebGL；使用 2.5D。';release();canvas.hidden=false;surface.hidden=true;}
  }else{canvas.hidden=false;surface.hidden=true;}
  resize();resume();
 }
 function launch(){if(!isSpatialId(state.value))return;const setup=spatialScenario(state.value);scene=setup.scene;remaining=setup.seconds;last=0;draw();resume();}
 play.addEventListener('click',launch);state.addEventListener('change',launch);skin.addEventListener('change',draw);mode.addEventListener('change',()=>void switchMode());
 recall.addEventListener('click',()=>{if(!scene)return;scene.recall();remaining=6;last=0;resume();});
 // Only explicit focused experiment input; never capture password or global input.
 details.addEventListener('keydown',e=>{if(e.target!==canvas&&e.target!==surface)return;if(e.key==='Escape'){scene?.recall();remaining=6;resume();}else if(!e.repeat&&scene&&scene.routeInput('key')!==null){remaining=Math.max(remaining,1);resume();}});
 for(const c of [canvas,surface])c.addEventListener('pointerdown',()=>{c.focus();if(scene&&scene.routeInput('mouse')!==null){remaining=Math.max(remaining,1);resume();}});
 details.addEventListener('toggle',()=>{if(details.open){resize();if(!scene)launch();void switchMode();}else{++token;stop();release();}});
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(visible)resume();else stop();}).observe(details);
 new ResizeObserver(()=>{if(details.open)resize();}).observe(canvas.parentElement!);
 document.addEventListener('visibilitychange',()=>document.hidden?stop():resume());window.addEventListener('pagehide',()=>{++token;stop();release();});
}
