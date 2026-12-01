import {hexColor} from './appearanceColors';
/**
 * Catta v1.1 cat3d.js：makePatch、onHead、fillPatch、眼瞼及瞳孔的 TypeScript 適配。
 * Copyright (c) 2026 heavenambulance123 (Catta)
 * https://github.com/heavenambulance123/Catta
 * 保留 TapPet 色票、輸入、隱私與動畫狀態管理。
 */
import * as THREE from 'three';
import {stepEyeClosure,eyesFullyClosed,eyeOpeningRatio,closedLidColor} from './eyeClosure';
import type {FurPalette3D} from './furShader3d';
import {CATTA_HEAD_R as HEAD_R,CATTA_SHAPE as P,CATTA_HEAD_SCALE} from './catForm3d';
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const smooth=(a:number,b:number,v:number)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const PR=6,PS=32;
const PATCH_COS=Array.from({length:PS},(_,k)=>Math.cos(k/PS*Math.PI*2));
const PATCH_SIN=Array.from({length:PS},(_,k)=>Math.sin(k/PS*Math.PI*2));
const patchParameters=new WeakMap<THREE.BufferGeometry,number[]>();
function onFace(color:string,k:number){
  return new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4*k,polygonOffsetUnits:-4*k});
}
function makePatch(mat:THREE.MeshBasicMaterial,order:number){
  const geo=new THREE.BufferGeometry(),index:number[]=[];
  geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array((1+PR*PS)*3),3));
  for(let k=0;k<PS;k++)index.push(0,1+k,1+(k+1)%PS);
  for(let r=0;r<PR-1;r++)for(let k=0;k<PS;k++){const a=1+r*PS+k,b=1+r*PS+(k+1)%PS,c=a+PS,d=b+PS;index.push(a,c,b,b,c,d);}
  geo.setIndex(index);const mesh=new THREE.Mesh(geo,mat);mesh.renderOrder=order;mesh.frustumCulled=false;return mesh;
}
function onHead(x:number,y:number,z:number,lift:number,out:THREE.BufferAttribute|THREE.InterleavedBufferAttribute,n:number){
  const k=1/Math.sqrt((x/HEAD_R[0])**2+(y/HEAD_R[1])**2+(z/HEAD_R[2])**2);x*=k;y*=k;z*=k;
  const nx=x/HEAD_R[0]**2,ny=y/HEAD_R[1]**2,nz=z/HEAD_R[2]**2,nl=Math.hypot(nx,ny,nz);
  out.setXYZ(n,x+nx/nl*lift,y+ny/nl*lift,z+nz/nl*lift);
}
function fillPatch(mesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>,cx:number,cy:number,rx:number,ry:number,turn:number,lift:number,bend=0){
  cx=clamp(cx,-.78,.78);cy=clamp(cy,-.58,.58);
  const values=[cx,cy,rx,ry,turn,lift,bend],previous=patchParameters.get(mesh.geometry);
  if(previous&&values.every((v,i)=>v===previous[i]))return;
  patchParameters.set(mesh.geometry,values);
  const pos=mesh.geometry.attributes.position,inside=Math.max(.03,1-(cx/HEAD_R[0])**2-(cy/HEAD_R[1])**2),cz=HEAD_R[2]*Math.sqrt(inside);
  let ax=1,az=-(cx/HEAD_R[0]**2)/(cz/HEAD_R[2]**2),al=Math.hypot(ax,az);ax/=al;az/=al;
  let by=1,bz=-(cy/HEAD_R[1]**2)/(cz/HEAD_R[2]**2),bl=Math.hypot(by,bz);by/=bl;bz/=bl;
  const co=Math.cos(turn),si=Math.sin(turn);onHead(cx,cy+bend,cz,lift,pos,0);
  for(let r=1;r<=PR;r++)for(let k=0;k<PS;k++){
    const u=PATCH_COS[k]*rx*r/PR,v=PATCH_SIN[k]*ry*r/PR,lx=u*co-v*si,ly=u*si+v*co+bend*(1-(u/rx)**2);
    onHead(cx+ax*lx,cy+by*ly,cz+az*lx+bz*ly,lift,pos,1+(r-1)*PS+k);
  }
  pos.needsUpdate=true;
}
const LID_SEGMENTS=32;
/** 在同一隻眼睛的切平面裁切原始橢圓；被眼皮遮住的頂點收斂到同一條邊界。 */
function fillEyeAperture(mesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>,cx:number,cy:number,rx:number,ry:number,turn:number,lift:number,cut:number,dx=0,dy=0){
  const values=[cx,cy,rx,ry,turn,lift,cut,dx,dy],prev=patchParameters.get(mesh.geometry);
  if(prev&&prev.length===values.length&&values.every((v,i)=>v===prev[i]))return;
  patchParameters.set(mesh.geometry,values);
  const pos=mesh.geometry.attributes.position,cz=HEAD_R[2]*Math.sqrt(Math.max(.03,1-(cx/HEAD_R[0])**2-(cy/HEAD_R[1])**2));
  const az=-(cx/HEAD_R[0]**2)/(cz/HEAD_R[2]**2),bz=-(cy/HEAD_R[1]**2)/(cz/HEAD_R[2]**2),al=Math.hypot(1,az),bl=Math.hypot(1,bz),co=Math.cos(turn),si=Math.sin(turn);
  const point=(u:number,v:number,i:number)=>{v=Math.min(v,cut);const lx=u*co-v*si,ly=u*si+v*co;onHead(cx+lx/al,cy+ly/bl,cz+az*lx/al+bz*ly/bl,lift,pos,i);};
  point(dx,dy,0);
  for(let r=1;r<=PR;r++)for(let k=0;k<PS;k++)point(dx+PATCH_COS[k]*rx*r/PR,dy+PATCH_SIN[k]*ry*r/PR,1+(r-1)*PS+k);
  pos.needsUpdate=true;
}
function makeLidStroke(mat:THREE.MeshBasicMaterial){
  const geo=new THREE.BufferGeometry(),indices:number[]=[];
  geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array((LID_SEGMENTS+1)*2*3),3));
  for(let i=0;i<LID_SEGMENTS;i++){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
  geo.setIndex(indices);
  const mesh=new THREE.Mesh(geo,mat);mesh.renderOrder=5;mesh.frustumCulled=false;return mesh;
}
/** 真正的曲面眼皮線：窄帶沿弧線貼到頭部，端點收尖，絕不是壓扁的虹膜橢圓。 */
function fillLidStroke(mesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>,cx:number,cy:number,rx:number,bend:number,turn:number){
  const pos=mesh.geometry.attributes.position,cz=HEAD_R[2]*Math.sqrt(Math.max(.03,1-(cx/HEAD_R[0])**2-(cy/HEAD_R[1])**2));
  const az=-(cx/HEAD_R[0]**2)/(cz/HEAD_R[2]**2),bz=-(cy/HEAD_R[1]**2)/(cz/HEAD_R[2]**2);
  const al=Math.hypot(1,az),bl=Math.hypot(1,bz),co=Math.cos(turn),si=Math.sin(turn);
  for(let i=0;i<=LID_SEGMENTS;i++){
    const u=i/LID_SEGMENTS*2-1,x=rx*u,y=bend*(1-u*u),half=.0055*Math.sqrt(Math.max(0,1-u*u));
    for(let side=0;side<2;side++){
      const yy=y+(side===0?-half:half),lx=x*co-yy*si,ly=x*si+yy*co;
      onHead(cx+lx/al,cy+ly/bl,cz+az*lx/al+bz*ly/bl,.015,pos,2*i+side);
    }
  }
  pos.needsUpdate=true;
}
export class CattaFace3D{
  readonly root=new THREE.Group();
  private readonly M={lid:onFace('#101010',3),blush:onFace('#f08f9c',2),shut:onFace('#8b8f86',1),eye:onFace('#b9d36b',1),eyeRight:onFace('#b9d36b',1),pupil:onFace('#0b0b0b',2),rim:onFace('#fffdf8',2),mouth:onFace('#572e38',3),stripe:onFace('#101010',1),mask:onFace('#7b4f34',1)};
  readonly eyes=([-1,1] as const).map(s=>({s,rim:makePatch(this.M.rim,2),iris:makePatch(s<0?this.M.eyeRight:this.M.eye,3),pupil:makePatch(this.M.pupil,4),lid:makeLidStroke(this.M.lid),blush:makePatch(this.M.blush,2)}));
  readonly tongue=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshBasicMaterial({color:'#f08a98'}));
  readonly mouth=makePatch(this.M.mouth,4);
  private readonly stripes=[-.2,0,.2].map(x=>({x,mesh:makePatch(this.M.stripe,3)}));
  private readonly mask=makePatch(this.M.mask,1);
  private eyeRim=false;
  private lid=0;
  constructor(parent:THREE.Group){
    this.root.scale.copy(CATTA_HEAD_SCALE);parent.add(this.root);
    for(const e of this.eyes)this.root.add(e.rim,e.iris,e.pupil,e.lid,e.blush);
    for(const s of this.stripes)this.root.add(s.mesh);
    // Catta 原本不繪製靜態鼻口；只在特殊表情使用動態嘴部與舌頭。
    this.root.add(this.mask,this.mouth,this.tongue);
    this.tongue.position.set(.02,-.36,.6);this.tongue.scale.set(.06,.085,.04);
    this.tongue.visible=this.mouth.visible=this.mask.visible=false;
    this.stripes.forEach(s=>s.mesh.visible=false);
    this.update(1/60,0,0,0,false,false,false,0,0);
  }
  setPalette(p:FurPalette3D,left?:string,right?:string){
    this.M.eye.color.set(hexColor(left,p.eyeTop));this.M.eyeRight.color.set(hexColor(right,p.eyeTop));this.M.pupil.color.set(p.pupil);this.M.lid.color.set(closedLidColor(p.points>.5?p.point:p.fur));
    this.M.shut.color.set(p.isDarkFur?p.eyeTop:p.lid);this.M.stripe.color.set(p.dark);this.M.mask.color.set(p.point);
    this.eyeRim=p.eyeCatchlight&&!p.isDarkFur&&p.id!=='siamese';
    this.mask.visible=false; // 重點色由頭部 shader 繪製，不疊純色橢圓。
    if(this.mask.visible){fillPatch(this.mask,0,P.eyeY+.01,.56,.30,0,.004);this.M.lid.color.set(closedLidColor(p.point));}
    for(const st of this.stripes){
      st.mesh.visible=p.stripes>0.5;
      if(st.mesh.visible)fillPatch(st.mesh,st.x*.8,clamp(P.eyeY+.3,.34,.5)-Math.abs(st.x)*.25,.04,.09,0,.006);
    }
  }
  /** 原始 Catta 的閉眼遮罩、橢球曲面瞳孔邊界及舌頭 / 哈欠公式。 */
  update(dt:number,gazeX:number,gazeY:number,close:number,pet:boolean,typing:boolean,lick:boolean,yawn:number,t:number,privateMode=false,updateGeometry=true,lickAmount=lick?1:0,sharedLickPhase?:number,anger=0,alert=0,mouthOpen=0,smile=0,blush=0,expressionLid=0){
    this.lid=stepEyeClosure(this.lid,close,dt,privateMode);
    if(!updateGeometry)return;
    const c=this.lid,dir=pet?-1:1,ex=.37*P.eyeSpread,ey=P.eyeY,er=.205*P.eyeSize,iry=er*.74*(1+.16*alert),widen=(typing?1.25:1)*(1+.62*alert);
    for(const e of this.eyes){
      const opening=eyeOpeningRatio(c),h=iry*opening,shut=eyesFullyClosed(c)||opening<.065;
      const half=clamp(expressionLid,0,1)*(1-smooth(.30,.82,c));
      const tilt=e.s*(P.eyeTilt+.32*anger)*(1-half*.9),cut=h*(1-half);
      const eyc=ey+(dir*h*(pet?.84:.7)-iry)*smooth(.35,.7,c);
      e.rim.visible=this.eyeRim&&!shut;
      if(e.rim.visible){if(half>.001)fillEyeAperture(e.rim,e.s*ex,eyc,er*1.08,h*1.08,tilt,.006,cut);else fillPatch(e.rim,e.s*ex,eyc,er*1.08,h*1.08,tilt,.006);}
      e.iris.visible=!shut;
      if(e.iris.visible){if(half>.001)fillEyeAperture(e.iris,e.s*ex,eyc,er,h,tilt,.008,cut);else fillPatch(e.iris,e.s*ex,eyc,er,h,tilt,.008);}
      const prx=Math.min(er*.66,er*.3*widen)*(.65+.35*opening),bound=Math.max(0,er*.9-prx),dx=clamp(gazeX*er*.42,-bound,bound);
      const room=h*Math.sqrt(Math.max(0,1-((Math.abs(dx)+prx)/er)**2));
      const pry=Math.min(er*.62,room*.90),dy=clamp(gazeY*iry*.34,-Math.max(0,room-pry),Math.max(0,room-pry));
      e.pupil.visible=!shut&&!privateMode;e.lid.visible=shut;
      if(e.pupil.visible){if(half>.001)fillEyeAperture(e.pupil,e.s*ex,eyc,prx,pry,tilt,.013,cut,dx,dy);else fillPatch(e.pupil,e.s*ex+dx,eyc+dy,prx,pry,tilt*.5,.013);}
      if(shut)fillLidStroke(e.lid,e.s*ex,ey,er*.82,pet?.048:-.043,e.s*P.eyeTilt);
      const joy=Math.max(pet?smooth(.5,1,c):0,privateMode?0:blush);e.blush.visible=joy>.02;
      if(e.blush.visible)fillPatch(e.blush,e.s*ex*1.42,ey-er*1.3,er*.46*joy,er*.25*joy,0,.007);
    }
    this.tongue.visible=lick&&!privateMode;
    const lickPhase=sharedLickPhase??(1+Math.sin(t*1000/140))*.5;
    const open=Math.max(yawn,mouthOpen,lick?lickAmount*(.32+.24*lickPhase):0);
    this.mouth.visible=(open>.04||smile>.025)&&!privateMode;
    if(this.mouth.visible)fillPatch(this.mouth,0,-.29-.035*open,.028+.065*open+.055*smile,.009+.095*open+.006*smile,0,.012,.035*smile);
    if(this.tongue.visible){
      const y=-.32-.08*lickPhase;
      const z=HEAD_R[2]*Math.sqrt(Math.max(0,1-(y/HEAD_R[1])**2));
      this.tongue.position.set(0,y,z+.035);
      this.tongue.scale.set(.035*lickAmount,(.038+.03*lickPhase)*lickAmount,.026*lickAmount);
    }
  }
}
