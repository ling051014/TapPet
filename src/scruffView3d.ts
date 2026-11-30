import * as THREE from 'three';
import {CAT_RIG} from './catPoseRig.js';
import {CAT_HEAD_CENTER_Y,makeCatTorso} from './catForm3d';
import {createCattaLimb} from './cattaLimb3d';
import type {FurShaderSystem} from './furShader3d';
import {SCRUFF_HELD_RINGS,sampleScruffRing,sampleScruffCurve,scruffRadius,type ScruffPose,type ScruffCurve} from './scruffPose.js';
import {resolveCollarColor,type CollarColorId} from './collarColors';
const UNIT=CAT_HEAD_CENTER_Y/(218-42.24),ORIGIN=218*UNIT;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
/** 專用懸空場景：保留原頭部網格及材質；不修改正常場景的幾何、相機或鍵鼠。
 * 軀幹使用原 UV/rest 資料，獨立網格只在被拎起時變形。
 */
export class ScruffView3D{
 readonly scene=new THREE.Scene();
 private readonly root=new THREE.Group();
 private readonly pivot=new THREE.Group();
 private readonly model=new THREE.Group();
 private readonly torsoGeo=makeCatTorso();
 private readonly torsoRest=Float32Array.from(this.torsoGeo.attributes.position.array);
 private readonly torso:THREE.Mesh;
 private readonly head:THREE.Group;
 private readonly headParts:Array<[THREE.Object3D,THREE.Object3D]>=[];
 private readonly legs:ReturnType<typeof createCattaLimb>[];
 private readonly tail:ReturnType<typeof createCattaLimb>;
 private readonly collarMat=new THREE.MeshBasicMaterial({color:'#d9483b'});
 private readonly collar=new THREE.Group();
 private readonly bellMat=new THREE.MeshBasicMaterial({color:'#edb938'});
 private readonly ring=new THREE.Mesh(new THREE.TorusGeometry(.24,.028,8,36),this.collarMat);
 private readonly bell=new THREE.Mesh(new THREE.SphereGeometry(.047,18,12),this.bellMat);
 private readonly ownedGeometries=new Set<THREE.BufferGeometry>();
 private readonly ownedMaterials=new Set<THREE.Material>();
 constructor(private readonly sourceHead:THREE.Group,fur:FurShaderSystem){
  this.scene.add(this.root);this.root.scale.setScalar(CAT_RIG.modelScale);this.root.add(this.pivot);this.pivot.position.y=ORIGIN;this.pivot.add(this.model);this.model.position.y=-ORIGIN;
  this.torso=new THREE.Mesh(this.torsoGeo,fur.createMaterial('CAT_BODY'));this.torso.frustumCulled=false;this.model.add(this.torso);
  // 複製物件階層但共享正式的頭部幾何與五官材質；不另外造一張臉。
  this.head=sourceHead.clone(true);this.model.add(this.head);
  const a:THREE.Object3D[]=[],b:THREE.Object3D[]=[];sourceHead.traverse(o=>a.push(o));this.head.traverse(o=>b.push(o));a.slice(1).forEach((o,i)=>this.headParts.push([o,b[i+1]]));
  this.legs=[-1,1,-1,1].map(s=>createCattaLimb(this.model,fur.createMaterial('ARM',s)));
  this.tail=createCattaLimb(this.model,fur.createMaterial('TAIL'),0,true);
  this.ring.rotation.x=Math.PI/2;this.bell.position.set(0,-.085,.23);this.collar.add(this.ring,this.bell);this.model.add(this.collar);
  for(const mesh of [this.torso,...this.legs.map(l=>l.fill.mesh),this.tail.fill.mesh,this.ring,this.bell]){this.ownedGeometries.add(mesh.geometry);for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material])this.ownedMaterials.add(m);}
 }
 render(renderer:THREE.WebGLRenderer,camera:THREE.Camera,p:ScruffPose,home:THREE.Vector3,collar:CollarColorId){
  const w=p.amount;this.root.position.copy(home);this.pivot.rotation.z=-p.swing;
  const pos=this.torsoGeo.attributes.position,grid=45*57;
  for(let i=0;i<pos.count;i++){
   const t=i<grid?1-Math.floor(i/57)/44:0,a=i<grid?(i%57)/56*Math.PI*2:0;
   const [x,y,r,d]=sampleScruffRing(SCRUFF_HELD_RINGS,t),j=i*3;
   const xx=(x+(i<grid?Math.cos(a)*r:0))*UNIT,yy=ORIGIN-y*UNIT,zz=(i<grid?Math.sin(a)*d:0)*UNIT;
   pos.setXYZ(i,mix(this.torsoRest[j],xx,w),mix(this.torsoRest[j+1],yy,w),mix(this.torsoRest[j+2],zz,w));
  }
  pos.needsUpdate=true;this.torsoGeo.computeVertexNormals();
  const update=(limb:ReturnType<typeof createCattaLimb>,c:ScruffCurve)=>limb.update((u,out)=>{const [x,y,z]=sampleScruffCurve(c,u);out.set(x*UNIT,ORIGIN-y*UNIT,z*UNIT);},u=>scruffRadius(c,u)*UNIT);
  this.legs.forEach((limb,i)=>update(limb,p.legs[i]));update(this.tail,p.tail);
  for(const [a,b] of this.headParts){b.position.copy(a.position);b.quaternion.copy(a.quaternion);b.scale.copy(a.scale);b.visible=a.visible;}
  this.head.position.copy(this.sourceHead.position).lerp(new THREE.Vector3(24*UNIT,ORIGIN-59*UNIT,.16),w);
  this.head.scale.setScalar(p.head.scale);this.head.quaternion.copy(this.sourceHead.quaternion).slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.08,.48,-.10,'YXZ')),w);
  const color=resolveCollarColor(collar);this.collar.visible=!!color;
  if(color){this.collarMat.color.set(color);const [x,y,r,d]=p.rings[3];this.collar.position.set(x*UNIT,ORIGIN-(y+7)*UNIT,0);this.ring.scale.set(r*UNIT/.24,d*UNIT/.24,1);}
  renderer.render(this.scene,camera);
 }
 dispose(){this.ownedGeometries.forEach(g=>g.dispose());this.ownedMaterials.forEach(m=>m.dispose());this.scene.clear();}
}
