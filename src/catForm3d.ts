import {CAT_RIG} from './catPoseRig.js';
import {CAT_ANATOMY,muzzleDepthOffset} from './catAnatomy.js';
/**
 * Catta v1.1 cat3d.js：原始角色 buildBody、applyShape 與耳朵曲面的 TypeScript 適配。
 * Copyright (c) 2026 heavenambulance123 (Catta)
 * https://github.com/heavenambulance123/Catta
 * 場景尺度換算、封閉網格與 TapPet 接合為本專案適配。
 */
import * as THREE from 'three';
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const smooth=(a:number,b:number,v:number)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
export const CATTA_UNIT=CAT_RIG.modelUnit;
export const CATTA_SHAPE={headSize:CAT_ANATOMY.headSize,headW:CAT_ANATOMY.headW,headH:CAT_ANATOMY.headH,neck:.02,neckW:CAT_ANATOMY.neckW,earSize:1.05,earSpread:.95,eyeSize:1.2,eyeSpread:.9,eyeY:.31,eyeTilt:-.08,bodyW:.86,bodyH:CAT_RIG.bodyHeightFactor,legThick:.97,legGap:1,footSize:.89,tailThick:.73,shoulderW:CAT_ANATOMY.shoulderW,whiskY:.08} as const;
const P=CATTA_SHAPE,U=CATTA_UNIT;
export const CATTA_HEAD_R=[.86,.66,.70] as const;
export const CATTA_HEAD_SCALE=new THREE.Vector3(U*P.headSize*P.headW,U*P.headSize*P.headH,U*P.headSize);
export const CAT_HEAD_CENTER_Y=(2.3*P.bodyH+P.neck)*U;
export const CAT_HEAD_DEPTH_OFFSET=.1*U;
export const CAT_HEAD_RADII={x:CATTA_HEAD_R[0]*CATTA_HEAD_SCALE.x,y:CATTA_HEAD_R[1]*CATTA_HEAD_SCALE.y,z:CATTA_HEAD_R[2]*CATTA_HEAD_SCALE.z};
const BODY_H=2.5;
export const CAT_TORSO_TOP=BODY_H*P.bodyH*U;

// Catta 原始三條 SplineCurve 截面及形態參數。
const spline=(pts:Array<[number,number]>)=>{
  const c=new THREE.SplineCurve(pts.map(([a,b])=>new THREE.Vector2(a,b)));
  const table=c.getPoints(120);
  return (y:number)=>{let k=0;while(k<table.length-2&&table[k+1].x<y)k++;
    const a=table[k],b=table[k+1],f=clamp((y-a.x)/Math.max(1e-6,b.x-a.x),0,1);
    return a.y+(b.y-a.y)*f;};
};
const halfW=spline([[0,.92],[.07,.97],[.3,1.09],[.62,1.13],[.95,.93],[1.3,.75],[1.6,.58],[1.85,.47],[2.02,.41],[BODY_H,.37]]);
const frontZ=spline([[0,.4],[.07,.43],[.3,.5],[.6,.54],[.95,.52],[1.3,.48],[1.6,.46],[1.9,.42],[2.02,.4],[BODY_H,.36]]);
const backZ=spline([[0,-1.14],[.07,-1.19],[.3,-1.32],[.6,-1.38],[.95,-1.24],[1.3,-1],[1.6,-.76],[1.9,-.56],[2.02,-.5],[BODY_H,-.44]]);
export function torsoSection(y:number){
  const h=clamp(y/(U*P.bodyH),0,BODY_H);
  const close=Math.sqrt(1-(1-Math.min(1,h/.12))**2);
  const f=(1+(P.neckW-1)*smooth(1.15,1.95,h))*(1+(P.shoulderW-1)*smooth(.55,1.4,h)*(1-smooth(1.6,2.25,h)))*(1+.34*smooth(1.72,2.2,h));
  const g=1+(f/(1+.34*smooth(1.72,2.2,h))-1)*.3;
  const top=1-.8*smooth(2.17,2.46,h);
  const width=halfW(h)*f*close*top*P.bodyW*U;
  const center=((frontZ(h)+backZ(h))/2+.1*(1-top))*U;
  const depth=(frontZ(h)-backZ(h))/2*g*close*top*U;
  return {width,front:center+depth,back:center-depth,center,depth};
}
export function makeCatTorso():THREE.BufferGeometry{
  // 原始 56×44 參數化曲面；u=.25 朝向正面，統一外側法線。
  const rings=44,sides=56,vertices:number[]=[],uv:number[]=[],indices:number[]=[];
  for(let row=0;row<=rings;row++){
    const y=CAT_TORSO_TOP*row/rings,s=torsoSection(y);
    for(let col=0;col<=sides;col++){
      const a=2*Math.PI*col/sides;
      vertices.push(Math.cos(a)*s.width,y,s.center+Math.sin(a)*s.depth);
      uv.push(col/sides,row/rings);
    }
  }
  for(let row=0;row<rings;row++)for(let col=0;col<sides;col++){
    const a=row*(sides+1)+col,b=a+1,c=a+sides+1,d=c+1;
    indices.push(a,c,b,b,c,d);
  }
  const end=vertices.length/3,s=torsoSection(CAT_TORSO_TOP);
  vertices.push(0,CAT_TORSO_TOP,s.center);uv.push(.25,1);
  for(let col=0;col<sides;col++)indices.push(rings*(sides+1)+col,end,rings*(sides+1)+col+1);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  geo.setAttribute('rest',geo.attributes.position.clone());
  geo.setAttribute('restNormal',geo.attributes.normal.clone());
  geo.computeBoundingSphere();return geo;
}
export function makeCatHead():THREE.SphereGeometry{
  const geo=new THREE.SphereGeometry(1,40,28);
  const position=geo.attributes.position;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i)*CATTA_HEAD_R[0],y=position.getY(i)*CATTA_HEAD_R[1],z=position.getZ(i)*CATTA_HEAD_R[2];
    position.setXYZ(i,x*CATTA_HEAD_SCALE.x,y*CATTA_HEAD_SCALE.y,(z+muzzleDepthOffset(x,y,z))*CATTA_HEAD_SCALE.z);
  }
  position.needsUpdate=true;
  const rest=geo.attributes.position.clone();
  for(let i=0;i<rest.count;i++)rest.setY(i,rest.getY(i)+CAT_HEAD_CENTER_Y);
  geo.setAttribute('rest',rest);geo.computeVertexNormals();geo.computeBoundingSphere();return geo;
}
export function catFaceDepth(x:number,y:number):number{
  const nx=x/CATTA_HEAD_SCALE.x,ny=y/CATTA_HEAD_SCALE.y;
  const z=CATTA_HEAD_R[2]*Math.sqrt(Math.max(0,1-(nx/CATTA_HEAD_R[0])**2-(ny/CATTA_HEAD_R[1])**2));
  return (z+muzzleDepthOffset(nx,ny,z))*CATTA_HEAD_SCALE.z;
}
const earR=spline([[0,.3],[.12,.285],[.32,.22],[.48,.13],[.56,.062],[.588,0]]);
export function makeCattaEar():THREE.LatheGeometry{
  const geo=new THREE.LatheGeometry(Array.from({length:29},(_,i)=>new THREE.Vector2(Math.max(0,earR(i/28*.588)),i/28*.588)),32);
  geo.setAttribute('rest',geo.attributes.position.clone());return geo;
}
export function makeCattaInnerEar():THREE.BufferGeometry{
  const cols=20,rows=28,p:number[]=[],idx:number[]=[];
  for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
    const u=j/cols,v=i/rows,y=.1+(.47-.1)*v,r=earR(y);
    const a=(u-.5)*2*.72*Math.sqrt(Math.max(0,1-v**5))*(.72+.28*Math.min(1,v*6));
    p.push(r*Math.sin(a),y,r*Math.cos(a)*.5+.007);
  }
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
    const a=i*(cols+1)+j,b=a+1,c=a+cols+1,d=c+1;idx.push(a,b,c,b,d,c);
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setIndex(idx);geo.computeVertexNormals();return geo;
}
