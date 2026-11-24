/**
 * Catta v1.1 cat3d.js：makePatch、onHead、fillPatch、眼瞼及瞳孔的 TypeScript 適配。
 * Copyright (c) 2026 heavenambulance123 (Catta)
 * https://github.com/heavenambulance123/Catta
 * 保留 KuroCat-TW 色票、輸入、隱私與動畫狀態管理。
 */
import * as THREE from 'three';
import type {FurPalette3D} from './furShader3d';
import {CATTA_HEAD_R as HEAD_R,CATTA_SHAPE as P,CATTA_HEAD_SCALE} from './catForm3d';
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const smooth=(a:number,b:number,v:number)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const PR=6,PS=32;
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
  const pos=mesh.geometry.attributes.position,inside=Math.max(.03,1-(cx/HEAD_R[0])**2-(cy/HEAD_R[1])**2),cz=HEAD_R[2]*Math.sqrt(inside);
  let ax=1,az=-(cx/HEAD_R[0]**2)/(cz/HEAD_R[2]**2),al=Math.hypot(ax,az);ax/=al;az/=al;
  let by=1,bz=-(cy/HEAD_R[1]**2)/(cz/HEAD_R[2]**2),bl=Math.hypot(by,bz);by/=bl;bz/=bl;
  const co=Math.cos(turn),si=Math.sin(turn);onHead(cx,cy+bend,cz,lift,pos,0);
  for(let r=1;r<=PR;r++)for(let k=0;k<PS;k++){
    const a=k/PS*Math.PI*2,u=Math.cos(a)*rx*r/PR,v=Math.sin(a)*ry*r/PR,lx=u*co-v*si,ly=u*si+v*co+bend*(1-(u/rx)**2);
    onHead(cx+ax*lx,cy+by*ly,cz+az*lx+bz*ly,lift,pos,1+(r-1)*PS+k);
  }
  pos.needsUpdate=true;
}
// 參照 2.5D 嘴角：一條雙二次弧線貼在實際頭部表面，不用三塊橢圓拼接。
function makeMouthLine(mat:THREE.MeshBasicMaterial){
  const segments=32,geo=new THREE.BufferGeometry(),idx:number[]=[];
  const pos=new THREE.BufferAttribute(new Float32Array((segments+1)*2*3),3);
  geo.setAttribute('position',pos);
  for(let i=0;i<segments;i++)idx.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
  geo.setIndex(idx);
  for(let i=0;i<=segments;i++){
    const t=i/segments,x=(t-.5)*.155;
    const u=t<.5?t*2:(1-t)*2;
    const y=-.275-.045*4*u*(1-u);
    const w=.006*Math.min(1,Math.sin(Math.PI*t)*5);
    for(let j=0;j<2;j++){const yy=y+(j===0?-w:w);
      const z=HEAD_R[2]*Math.sqrt(Math.max(0,1-(x/HEAD_R[0])**2-(yy/HEAD_R[1])**2));
      onHead(x,yy,z,.009,pos,i*2+j);
    }
  }
  geo.computeBoundingSphere();
  const mesh=new THREE.Mesh(geo,mat);mesh.renderOrder=5;return mesh;
}
export class CattaFace3D{
  readonly root=new THREE.Group();
  private readonly M={lid:onFace('#101010',3),blush:onFace('#f08f9c',2),shut:onFace('#8b8f86',1),eye:onFace('#b9d36b',1),pupil:onFace('#0b0b0b',2),rim:onFace('#fffdf8',2),mouth:onFace('#572e38',3),nose:onFace('#ee8e9e',3),lip:onFace('#5c524c',3),stripe:onFace('#101010',1),mask:onFace('#7b4f34',1)};
  readonly eyes=([-1,1] as const).map(s=>({s,rim:makePatch(this.M.rim,2),iris:makePatch(this.M.eye,3),pupil:makePatch(this.M.pupil,4),lid:makePatch(this.M.lid,5),blush:makePatch(this.M.blush,2)}));
  readonly tongue=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshBasicMaterial({color:'#f08a98'}));
  readonly mouth=makePatch(this.M.mouth,4);
  readonly nose=makePatch(this.M.nose,5);
  readonly lips=makeMouthLine(this.M.lip);
  private hasMouthLine=true;
  private readonly stripes=[-.2,0,.2].map(x=>({x,mesh:makePatch(this.M.stripe,3)}));
  private readonly mask=makePatch(this.M.mask,1);
  private eyeRim=false;
  private lid=0;
  constructor(parent:THREE.Group){
    this.root.scale.copy(CATTA_HEAD_SCALE);parent.add(this.root);
    for(const e of this.eyes)this.root.add(e.rim,e.iris,e.pupil,e.lid,e.blush);
    for(const s of this.stripes)this.root.add(s.mesh);
    this.root.add(this.mask,this.mouth,this.nose,this.lips,this.tongue);
    fillPatch(this.nose,0,-.205,.041,.024,0,.009);
    this.tongue.position.set(.02,-.36,.6);this.tongue.scale.set(.06,.085,.04);
    this.tongue.visible=this.mouth.visible=this.mask.visible=false;
    this.stripes.forEach(s=>s.mesh.visible=false);
    this.update(1/60,0,0,0,false,false,false,0,0);
  }
  setPalette(p:FurPalette3D){
    this.M.eye.color.set(p.eyeTop);this.M.pupil.color.set(p.pupil);this.M.lid.color.set(p.squintLine);
    this.nose.visible=p.nose!==null;this.hasMouthLine=p.mouth!==null;
    if(p.nose)this.M.nose.color.set(p.nose);
    if(p.mouth)this.M.lip.color.set(p.mouth);
    this.lips.visible=this.hasMouthLine&&!this.mouth.visible;
    this.M.shut.color.set(p.isDarkFur?p.eyeTop:p.lid);this.M.stripe.color.set(p.dark);this.M.mask.color.set(p.point);
    this.eyeRim=p.eyeCatchlight&&!p.isDarkFur&&p.id!=='siamese';
    this.mask.visible=false; // 重點色由頭部 shader 繪製，不疊純色橢圓。
    if(this.mask.visible){fillPatch(this.mask,0,P.eyeY+.01,.56,.30,0,.004);this.M.lid.color.set(p.point);}
    for(const st of this.stripes){
      st.mesh.visible=p.stripes>0.5;
      if(st.mesh.visible)fillPatch(st.mesh,st.x*.8,clamp(P.eyeY+.3,.34,.5)-Math.abs(st.x)*.25,.04,.09,0,.006);
    }
  }
  /** 原始 Catta 的閉眼遮罩、橢球曲面瞳孔邊界及舌頭／哈欠公式。 */
  update(dt:number,gazeX:number,gazeY:number,close:number,pet:boolean,typing:boolean,lick:boolean,yawn:number,t:number,privateMode=false,updateGeometry=true){
    const target=clamp(close,0,1);this.lid+=(target-this.lid)*(1-Math.exp(-dt*(target>this.lid?34:16)));
    if(privateMode)this.lid=1;
    if(!updateGeometry)return;
    const c=this.lid,dir=pet?-1:1,ex=.37*P.eyeSpread,ey=P.eyeY,er=.205*P.eyeSize,iry=er*.74,widen=typing?1.25:1;
    for(const e of this.eyes){
      const shut=c>.82,h=iry*Math.max(.08,1-smooth(0,1,c));
      const eyc=ey+(dir*h*(pet?.84:.7)-iry)*smooth(.35,.7,c);
      e.rim.visible=this.eyeRim&&!shut;
      if(e.rim.visible)fillPatch(e.rim,e.s*ex,eyc,er*1.08,h*1.08,e.s*P.eyeTilt,.006);
      e.iris.material=this.M.eye;e.iris.visible=!shut;
      fillPatch(e.iris,e.s*ex,eyc,er*(shut?(pet?.8:.92):1),h,e.s*P.eyeTilt,.008);
      const prx=er*.3*widen,dx=clamp(gazeX*er*.42,-(er*.9-prx),er*.9-prx);
      const room=h*Math.sqrt(Math.max(0,1-((Math.abs(dx)+prx*.7)/er)**2));
      const pry=Math.min(er*.62,room*.68),dy=clamp(gazeY*iry*.34,-(room-pry),room-pry);
      fillPatch(e.pupil,e.s*ex+dx,eyc+dy,prx,pry,e.s*P.eyeTilt*.5,.013);
      e.pupil.visible=c<.45&&!privateMode;e.lid.visible=shut;
      if(shut)fillPatch(e.lid,e.s*ex,ey,er*.82,.012,e.s*P.eyeTilt,.014,pet?.042:-.038);
      const joy=pet?smooth(.5,1,c):0;e.blush.visible=joy>.02;
      if(e.blush.visible)fillPatch(e.blush,e.s*ex*1.42,ey-er*1.3,er*.46*joy,er*.25*joy,0,.007);
    }
    this.tongue.visible=lick&&!privateMode;
    const lickPhase=(1+Math.sin(t*1000/140))*.5;
    const open=lick?.32+.24*lickPhase:yawn;
    this.mouth.visible=open>.04&&!privateMode;
    this.lips.visible=this.hasMouthLine&&!this.mouth.visible;
    if(this.mouth.visible)fillPatch(this.mouth,0,-.29-.035*open,.028+.065*open,.009+.095*open,0,.012);
    if(this.tongue.visible){
      const y=-.32-.08*lickPhase;
      const z=HEAD_R[2]*Math.sqrt(Math.max(0,1-(y/HEAD_R[1])**2));
      this.tongue.position.set(0,y,z+.035);
      this.tongue.scale.set(.035,.038+.03*lickPhase,.026);
    }
  }
}
