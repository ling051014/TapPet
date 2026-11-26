import {KuroCatEngine} from '../../src/catEngine';
import type {KuroCatEngine3D} from '../../src/catEngine3d';
import {BUILTIN_WEB_CATS} from './builtinCats';
import {PREVIEW_STATES,PREVIEW_STATES_3D,type PreviewStateId,type PreviewState3DId} from '../../src/previewStates';

type Mode='2d'|'3d';
type Task={mode:Mode;skinId:string;stateId:PreviewState3DId;img:HTMLImageElement;trigger:HTMLButtonElement;shot:HTMLElement;queued:boolean;finished:boolean};
type GalleryRow={row:HTMLElement;skinId:string;tasks:Task[]};
const statesFor=(mode:Mode)=>mode==='3d'?PREVIEW_STATES_3D:PREVIEW_STATES;
const modeName=(mode:Mode)=>mode==='3d'?'3D 立體':'2.5D 手繪';

/** 共用圖鑑；只有目前可見、已選取的縮圖才使用實際引擎繪製。 */
export function initStateGallery():void{
  const root=document.getElementById('state-gallery-grid');
  const toolbar=document.getElementById('state-gallery-filters');
  if(!root||!toolbar)return;
  const makeCanvas=()=>{
    const stage=document.createElement('div');
    stage.className='state-render-stage';stage.setAttribute('aria-hidden','true');
    const canvas=document.createElement('canvas');canvas.style.width='380px';canvas.style.height='390px';
    stage.append(canvas);document.body.append(stage);return canvas;
  };
  let canvas2d:HTMLCanvasElement|null=null,renderer3d:KuroCatEngine3D|null=null;
  let renderer3dError:unknown=null;
  let releaseTimer:number|null=null;
  function cancelRelease(){if(releaseTimer!==null){window.clearTimeout(releaseTimer);releaseTimer=null;}}
  function releaseInactive3d(){
    cancelRelease();
    releaseTimer=window.setTimeout(()=>{
      releaseTimer=null;
      if(activeMode()==='3d'||working)return;
      if(renderer3d){const stage=renderer3dCanvas?.parentElement;renderer3d.dispose();renderer3d=null;renderer3dCanvas=null;stage?.remove();}
      renderer3dError=null;
    },8000);
  }
  let renderer3dCanvas:HTMLCanvasElement|null=null;
  const dialog=document.createElement('dialog');
  dialog.className='state-preview-dialog';dialog.setAttribute('aria-label','桌寵狀態放大預覽');
  const close=document.createElement('button');close.type='button';close.className='state-dialog-close';
  close.textContent='×';close.setAttribute('aria-label','關閉預覽');close.addEventListener('click',()=>dialog.close());
  const large=document.createElement('img');large.alt='';
  const title=document.createElement('p');title.className='state-dialog-title';
  dialog.append(close,large,title);document.body.append(dialog);
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  const makeFilter=(id:string,label:string,options:readonly {id:string;name:string}[],initial:string)=>{
    const field=document.createElement('label');field.className='state-gallery-field';
    const text=document.createElement('span');text.textContent=label;
    const select=document.createElement('select');select.id=id;
    options.forEach(option=>select.add(new Option(option.name,option.id)));
    select.value=initial;field.append(text,select);toolbar.append(field);return select;
  };
  const modeFilter=makeFilter('gallery-mode-filter','模式',[{id:'2d',name:modeName('2d')},{id:'3d',name:modeName('3d')}],'2d');
  const skinFilter=makeFilter('gallery-skin-filter','外觀',[{id:'all',name:'全部外觀'},...BUILTIN_WEB_CATS],'all');
  const stateFilter=makeFilter('gallery-state-filter','狀態',[{id:'all',name:'全部狀態'},...PREVIEW_STATES],'idle');
  const count=document.createElement('span');count.className='state-gallery-count';count.setAttribute('role','status');toolbar.append(count);
  const savedRows=new Map<Mode,GalleryRow[]>();
  const visibleShots=new Set<HTMLElement>(),queue:Task[]=[];
  let working=false,mountedMode:Mode|null=null,rows:GalleryRow[]=[];
  const activeMode=():Mode=>modeFilter.value==='3d'?'3d':'2d';
  function needed(job:Task):boolean{
    return job.mode===activeMode()&&!job.finished&&!!root?.contains(job.shot)&&!job.shot.hidden&&
      !job.shot.closest('.state-skin-row')?.hasAttribute('hidden')&&visibleShots.has(job.shot);
  }
  async function renderNext():Promise<void>{
    const job=queue.shift();if(!job){working=false;if(activeMode()!=='3d'&&renderer3d)releaseInactive3d();return;}job.queued=false;
    try{
      if(!needed(job))return;
      const skin=BUILTIN_WEB_CATS.find(s=>s.id===job.skinId);
      if(!skin)throw new Error('找不到外觀：'+job.skinId);
      let source:string;
      if(job.mode==='3d'){
        if(renderer3dError)throw renderer3dError;
        if(!renderer3d){
          const {KuroCatEngine3D}=await import('../../src/catEngine3d');
          if(!needed(job))return;
          const canvas=makeCanvas();
          try{renderer3d=new KuroCatEngine3D(canvas,{embedded:true});renderer3dCanvas=canvas;}
          catch(error){canvas.parentElement?.remove();renderer3dError=error;throw error;}
        }
        if(!needed(job))return;
        source=renderer3d.captureStatePreview(skin,job.stateId);
      }else{
        canvas2d??=makeCanvas();
        const engine=new KuroCatEngine(canvas2d,{embedded:true,snapshot:true});
        engine.setCatAppearance(skin.id,skin);engine.setKeyboardConfig('laptop','cat');
        engine.renderStatePreview(job.stateId as PreviewStateId);source=canvas2d.toDataURL('image/webp',.86);
      }
      if(!source.startsWith('data:image/'))throw new Error('縮圖無法匯出');
      job.img.src=source;job.img.classList.add('ready');job.shot.classList.add('ready');job.trigger.disabled=false;job.finished=true;
    }catch(error){
      if(needed(job)){console.warn('狀態預覽無法產生',job.mode,job.skinId,job.stateId,error);job.img.alt+='（產生失敗）';job.shot.classList.add('failed');job.finished=true;}
    }finally{requestAnimationFrame(()=>{void renderNext();});}
  }
  function scheduleVisible(){
    for(const {row,tasks} of rows){
      if(row.hidden)continue;
      for(const task of tasks){if(task.queued||!needed(task))continue;task.queued=true;queue.push(task);}
    }
    if(!working&&queue.length){working=true;requestAnimationFrame(()=>{void renderNext();});}
  }
  function buildRows(mode:Mode):GalleryRow[]{
    const states=statesFor(mode);
    return BUILTIN_WEB_CATS.map(skin=>{
      const row=document.createElement('article');row.className='state-skin-row';row.dataset.skinId=skin.id;
      const header=document.createElement('header');header.className='state-skin-heading';
      const heading=document.createElement('h3');heading.textContent=(skin.emoji||'🐱')+' '+skin.name;
      const meta=document.createElement('span');meta.textContent=states.length+' 種預覽狀態 · 筆電鍵盤';header.append(heading,meta);
      const grid=document.createElement('div');grid.className='state-shot-grid';
      const tasks:Task[]=states.map(state=>{
        const shot=document.createElement('figure');shot.className='state-shot';shot.dataset.stateId=state.id;
        const trigger=document.createElement('button');trigger.type='button';trigger.className='state-shot-trigger';trigger.disabled=true;
        trigger.setAttribute('aria-label','放大預覽：'+skin.name+'－'+state.name+'（'+modeName(mode)+'）');
        const img=document.createElement('img');img.alt=skin.name+'的'+state.name+'狀態（'+modeName(mode)+'）';img.loading='lazy';img.decoding='async';img.width=380;img.height=390;
        trigger.addEventListener('click',()=>{
          if(!img.getAttribute('src'))return;
          large.src=img.src;large.alt=img.alt;title.textContent=skin.name+' · '+state.name+'｜'+state.detail+' · '+modeName(mode);dialog.showModal();
        });
        trigger.append(img);
        const caption=document.createElement('figcaption'),stateName=document.createElement('strong'),description=document.createElement('span');
        stateName.textContent=state.name;description.textContent=state.detail;caption.append(stateName,description);shot.append(trigger,caption);grid.append(shot);
        return {mode,skinId:skin.id,stateId:state.id,img,trigger,shot,queued:false,finished:false};
      });
      row.append(header,grid);return {row,skinId:skin.id,tasks};
    });
  }
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){const shot=entry.target as HTMLElement;if(entry.isIntersecting&&root.contains(shot))visibleShots.add(shot);else visibleShots.delete(shot);}
    scheduleVisible();
  },{rootMargin:'240px 0px'});
  function updateGallery(){
    queue.splice(0).forEach(task=>{task.queued=false;});
    const mode=activeMode();
    if(mode==='3d')cancelRelease();else if(renderer3d)releaseInactive3d();
    if(mountedMode!==mode){
      const selected=stateFilter.value;
      stateFilter.replaceChildren(new Option('全部狀態','all'),...statesFor(mode).map(s=>new Option(s.name,s.id)));
      stateFilter.value=selected==='all'||statesFor(mode).some(s=>s.id===selected)?selected:'idle';
      observer.disconnect();observer.takeRecords();visibleShots.clear();
      if(!savedRows.has(mode))savedRows.set(mode,buildRows(mode));
      rows=savedRows.get(mode)!;root.replaceChildren(...rows.map(x=>x.row));root.dataset.mode=mode;mountedMode=mode;
    }
    const allStates=stateFilter.value==='all';root.classList.toggle('show-all-states',allStates);
    let catCount=0,shotCount=0;observer.disconnect();observer.takeRecords();visibleShots.clear();
    for(const {row,skinId,tasks} of rows){
      row.hidden=skinFilter.value!=='all'&&skinFilter.value!==skinId;
      if(!row.hidden)catCount++;
      for(const task of tasks){
        task.shot.hidden=!allStates&&task.stateId!==stateFilter.value;
        if(!row.hidden&&!task.shot.hidden){shotCount++;if(!task.finished)observer.observe(task.shot);}
      }
    }
    count.textContent=catCount+' 款外觀 · '+shotCount+' 張預覽';
  }
  modeFilter.addEventListener('change',updateGallery);skinFilter.addEventListener('change',updateGallery);stateFilter.addEventListener('change',updateGallery);
  document.getElementById('preview-3d-link')?.addEventListener('click',()=>{modeFilter.value='3d';updateGallery();});
  updateGallery();
}
