/**
 * Catta v1.1 cat3d.js 的 makeSausage / shapeSausage 連續管狀網格。
 * Copyright (c) 2026 heavenambulance123 (Catta), https://github.com/heavenambulance123/Catta
 * 適配 TW 的曲線取樣函式及 rest-space 毛色 shader；維持無骨骼即時變形。
 */
import * as THREE from 'three';
const SEG=48,SIDES=14,CAP=5,RINGS=SEG+1+CAP;
const RING_COS=Array.from({length:SIDES},(_,k)=>Math.cos(k/SIDES*Math.PI*2));
const RING_SIN=Array.from({length:SIDES},(_,k)=>Math.sin(k/SIDES*Math.PI*2));
export function createCattaLimb(parent:THREE.Object3D,material:THREE.Material,order=0,tail=false){
  const geo=new THREE.BufferGeometry(),index:number[]=[];
  geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(RINGS*SIDES*3),3));
  geo.setAttribute('along',new THREE.Float32BufferAttribute(Array.from({length:RINGS*SIDES},(_,i)=>Math.min(1,Math.floor(i/SIDES)/SEG)),1));
  for(let r=0;r<RINGS-1;r++)for(let k=0;k<SIDES;k++){
    const a=r*SIDES+k,b=r*SIDES+(k+1)%SIDES,c=a+SIDES,d=b+SIDES;
    index.push(a,b,c,b,d,c);
  }
  geo.setIndex(index);
  const mesh=new THREE.Mesh(geo,material);mesh.frustumCulled=false;mesh.renderOrder=order;parent.add(mesh);
  const P=new THREE.Vector3(),T=new THREE.Vector3(),N=new THREE.Vector3(),B=new THREE.Vector3(),lo=new THREE.Vector3(),hi=new THREE.Vector3();
  const ref=tail?new THREE.Vector3(0,0,1):new THREE.Vector3(1,0,0);
  const eps=1e-4;
  return {fill:{mesh},caps:[] as THREE.Mesh[],update(point:(t:number,out:THREE.Vector3)=>void,radius:(t:number)=>number,contact?:{y:number;weight:number}){
    const pos=geo.attributes.position;let n=0,endR=0;
    for(let r=0;r<RINGS;r++){
      const u=Math.min(1,r/SEG);
      point(u,P);point(Math.max(0,u-eps),lo);point(Math.min(1,u+eps),hi);
      T.subVectors(hi,lo).normalize();
      if(T.lengthSq()<1e-8)T.set(0,1,0);
      let rad=Math.max(.00001,radius(u));
      if(r===SEG)endR=rad;
      else if(r>SEG){const a=(r-SEG)/CAP*Math.PI/2;P.addScaledVector(T,endR*Math.sin(a));rad=Math.max(.00001,endR*Math.cos(a));}
      N.copy(ref).addScaledVector(T,-ref.dot(T));
      if(N.lengthSq()<1e-6){N.set(0,1,0).addScaledVector(T,-T.y);if(N.lengthSq()<1e-6)N.set(0,0,1).addScaledVector(T,-T.z);}
      N.normalize();B.crossVectors(T,N).normalize();
      for(let k=0;k<SIDES;k++){const c=RING_COS[k]*rad,d=RING_SIN[k]*rad;
        const y=P.y+N.y*c+B.y*d;
        // 只有明確提供承重平面的前腳才壓平底部；其餘所有原有管狀網格完全不變。
        const planted=contact&&y<contact.y?y+(contact.y-y)*contact.weight:y;
        pos.setXYZ(n++,P.x+N.x*c+B.x*d,planted,P.z+N.z*c+B.z*d);}
    }
    pos.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere();
  }};
}
