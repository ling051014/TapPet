/**
 * Catta v1.1 cat3d.js paintCoat：原始 UV 斑塊與葉狀虎斑演算法。
 * Copyright (c) 2026 heavenambulance123 (Catta)
 * https://github.com/heavenambulance123/Catta
 * 沿用圖案，保留 TW 既有品種與色票；不使用來源圖片。
 */
import * as THREE from 'three';
import type {FurPalette3D} from './furShader3d';
import {traceCattaLeaf,traceCoatPatch,CATTA_TABBY_MARKS,CATTA_CALICO_BODY,CATTA_CALICO_HEAD} from './catCoatPatterns';
const TEX=256;
const mkTex=()=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=TEX;
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;
  return {g:canvas.getContext('2d')!,t};
};
const blob=(g:CanvasRenderingContext2D,u:number,v:number,ru:number,rv:number,color:string,rot=0)=>{
  g.fillStyle=color;
  for(const du of [-1,0,1]){traceCoatPatch(g,(u+du)*TEX,(1-v)*TEX,ru*TEX,rv*TEX,rot,u*5+v*3);g.fill();}
};
export class CattaCoatTextures{
  readonly body=mkTex();readonly head=mkTex();
  paint(p:FurPalette3D){
    const b=this.body.g,h=this.head.g;
    for(const g of [b,h]){g.fillStyle=p.fur;g.fillRect(0,0,TEX,TEX);}
    if(p.id==='ragdoll'){
      blob(b,.75,.48,.34,.3,p.point);blob(h,.25,.62,.245,.14,p.point);
      blob(h,.25,.78,.025,.20,p.light);
    }
    if(p.stripes>.5){
      const leaf=(g:CanvasRenderingContext2D,u0:number,v0:number,u1:number,v1:number,th:number)=>{
        g.fillStyle=p.dark;
        for(const du of [-1,0,1]){
          traceCattaLeaf(g,(u0+du)*TEX,(1-v0)*TEX,(u1+du)*TEX,(1-v1)*TEX,th*TEX);g.fill();
        }
      };
      for(const [v,len,droop] of CATTA_TABBY_MARKS){
        leaf(b,.86,v+.02,.86+len+.12,v-droop,.02);leaf(b,.64,v+.02,.64-len-.12,v-droop,.02);
      }
      leaf(b,.75,.12,.75,.7,.02);
      leaf(h,.75,.35,.75,.85,.022);leaf(h,.68,.45,.62,.72,.016);leaf(h,.82,.45,.88,.72,.016);
    }
    if(p.calico>.5){
      for(const [u,v,ru,rv,k] of CATTA_CALICO_BODY)blob(b,u,v,ru,rv,k?p.patchB:p.patchA);
      for(const [u,v,ru,rv,rot,k] of CATTA_CALICO_HEAD)blob(h,u,v,ru,rv,k?p.patchB:p.patchA,rot);
    }
    this.body.t.needsUpdate=this.head.t.needsUpdate=true;
  }
}
