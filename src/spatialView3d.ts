import * as THREE from 'three';
import {makeCatHead,makeCattaEar,makeCattaInnerEar,CATTA_HEAD_SCALE,CATTA_SHAPE} from './catForm3d';
import {CattaFace3D} from './cattaFace3d';
import {FurShaderSystem,resolveFurPalette3D} from './furShader3d';
import {resolveCustomSkin,type CatSkinConfig} from './catSkins';
import type {SpatialSample,SpatialPose} from './spatialMotion.js';
/** 獨立四足試驗骨架；沿用 Catta 頭、耳、臉部曲面與既有毛色。 */
class SpatialCat{
 root=new THREE.Group();body=new THREE.Group();head=new THREE.Group();feet:THREE.Mesh[]=[];tail:THREE.Mesh;face:CattaFace3D;fur=new FurShaderSystem();skinKey='';
 private coat=new THREE.MeshStandardMaterial({color:'#232227',roughness:.67});
 private paw=new THREE.MeshStandardMaterial({color:'#232227',roughness:.7});
 private tailMat=new THREE.MeshStandardMaterial({color:'#232227',roughness:.7});
 private gift=new THREE.Mesh(new THREE.BoxGeometry(12,10,9),new THREE.MeshStandardMaterial({color:'#d99ab6'}));
 private sign=new THREE.Mesh(new THREE.PlaneGeometry(30,18),new THREE.MeshBasicMaterial({color:'#dcd1ef',side:THREE.DoubleSide}));
 constructor(parent:THREE.Scene){
  parent.add(this.root);this.root.add(this.body,this.head,this.gift,this.sign);
  const torso=new THREE.Mesh(new THREE.SphereGeometry(1,24,18),this.coat);torso.scale.set(27,17,15);this.body.add(torso);this.body.position.y=23;
  this.head.scale.setScalar(43);this.head.add(new THREE.Mesh(makeCatHead(),this.fur.createMaterial('CAT_BODY',0,'head')));
  for(const side of [-1,1]){const ear=new THREE.Group();ear.position.set(side*.46*CATTA_SHAPE.earSpread*CATTA_HEAD_SCALE.x,.3*CATTA_HEAD_SCALE.y,-.04*CATTA_HEAD_SCALE.z);ear.rotation.z=-side*.24;ear.scale.copy(CATTA_HEAD_SCALE).multiplyScalar(CATTA_SHAPE.earSize);const shell=new THREE.Mesh(makeCattaEar(),this.fur.createMaterial('EAR'));shell.scale.z=.5;ear.add(shell,new THREE.Mesh(makeCattaInnerEar(),new THREE.MeshBasicMaterial({color:'#caa3ae'})));this.head.add(ear);}
  this.face=new CattaFace3D(this.head);
  this.tail=new THREE.Mesh(new THREE.CapsuleGeometry(4,26,5,10),this.tailMat);this.tail.rotation.z=.72;this.tail.position.set(-29,28,-4);this.root.add(this.tail);
  const g=new THREE.SphereGeometry(1,16,12);
  for(let i=0;i<4;i++){const leg=new THREE.Mesh(g,this.paw);leg.scale.set(5.5,12,5.5);this.root.add(leg);this.feet.push(leg);}
  this.gift.visible=this.sign.visible=false;
 }
 apply(p:SpatialPose,skin:CatSkinConfig){
  const key=JSON.stringify(skin);if(key!==this.skinKey){this.skinKey=key;const s=resolveCustomSkin(skin),palette=resolveFurPalette3D(skin,'3d');this.fur.applyPalette(palette,skin.spots??[]);this.face.setPalette(palette);this.coat.color.set(s.furColor);this.paw.color.set(s.pawColor);this.tailMat.color.set(s.tailColor);}
  this.root.visible=true;this.root.position.set(p.x,340-p.y,0);this.root.scale.x=p.facing<0?-1:1;this.root.rotation.y=p.facing<0?-.32:.32;
  const curl=p.curl,drop=1-p.squash*.25,shake=p.shake*Math.sin(p.progress*37);
  this.body.position.y=23*drop-curl*7;this.body.scale.set(1+curl*.08,drop,1);this.body.rotation.z=shake*.08;
  this.head.position.set(20-curl*9,37*drop-curl*10,2);this.head.rotation.y=-.25;this.head.rotation.z=p.id==='edge-peek'?-0.16:shake*.06;
  this.face.update(1/30,p.gaze*.4,0,curl>.4?1:0,false,false,false,0,p.progress);
  this.tail.rotation.z=.72+Math.sin(p.stride*6.283)*.12+shake*.13;
  for(let i=0;i<4;i++){const f=p.feet[i],reach=i===0?p.reach:0;this.feet[i].position.set((i%2?-17:15)+f.x*(1-curl)+reach*18,12-f.y*(1-curl)+reach*8-curl*7,i<2?9:-9);this.feet[i].scale.y=12*(1-curl*.5);}
  this.gift.visible=p.carry;this.gift.position.set(40,27,10);this.sign.visible=p.sign;this.sign.position.set(38,61,10);
 }
 dispose(){this.fur.dispose();}
}
export class SpatialView3D{
 private scene=new THREE.Scene();private camera=new THREE.OrthographicCamera();private cats:SpatialCat[]=[];private world=new THREE.Group();private key='';private footprints:THREE.Mesh[]=[];private toy:THREE.Mesh;
 private snow=new THREE.Group();private snowMat=new THREE.MeshBasicMaterial({color:'#edf8ff',transparent:true});private snowGeo=new THREE.SphereGeometry(1.5,8,6);
 constructor(){
  this.scene.add(this.world,this.snow,new THREE.HemisphereLight('#ffffff','#9c94b3',2.1));
  const light=new THREE.DirectionalLight('#fff4e3',2);light.position.set(-150,200,500);this.scene.add(light);
  this.camera.position.set(320,175,700);this.camera.lookAt(320,175,0);
  this.toy=new THREE.Mesh(new THREE.SphereGeometry(5,12,8),new THREE.MeshBasicMaterial({color:'#efcb6e'}));this.scene.add(this.toy);
  for(let i=0;i<48;i++){const m=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),new THREE.MeshBasicMaterial({color:'#a6bfd1',transparent:true}));m.scale.set(3,1,1.5);m.visible=false;this.footprints.push(m);this.scene.add(m);}
  for(let i=0;i<12;i++){this.snow.add(new THREE.Mesh(this.snowGeo,this.snowMat));}
 }
 render(renderer:THREE.WebGLRenderer,s:SpatialSample,skins:CatSkinConfig[]){
  const size=renderer.getSize(new THREE.Vector2()),aspect=size.x/Math.max(1,size.y),w=Math.max(640,380*aspect),h=w/aspect;
  this.camera.left=-w/2;this.camera.right=w/2;this.camera.top=h/2;this.camera.bottom=-h/2;this.camera.near=.1;this.camera.far=2000;this.camera.updateProjectionMatrix();
  const key=JSON.stringify(s.world.platforms);
  if(key!==this.key){this.key=key;for(const o of this.world.children){const m=o as THREE.Mesh;m.geometry?.dispose();(m.material as THREE.Material)?.dispose();}this.world.clear();
   for(const p of s.world.platforms){const m=new THREE.Mesh(new THREE.BoxGeometry(p.right-p.left,5,24),new THREE.MeshStandardMaterial({color:'#b6afca',roughness:.8}));m.position.set((p.left+p.right)/2,340-p.y-3,0);this.world.add(m);}
  }
  for(const o of this.world.children){const m=o as THREE.Mesh;(m.material as THREE.MeshStandardMaterial).color.set('#b6afca').lerp(new THREE.Color('#e6f4ff'),s.snow*.8);}
  while(this.cats.length<s.actors.length)this.cats.push(new SpatialCat(this.scene));
  this.cats.forEach((c,i)=>{if(i<s.actors.length)c.apply(s.actors[i],skins[i%skins.length]);else c.root.visible=false;});
  this.footprints.forEach((m,i)=>{const p=s.footprints[i];m.visible=!!p;if(p){m.position.set(p.x,340-p.y+1,14);(m.material as THREE.MeshBasicMaterial).opacity=Math.max(0,1-p.age/8);}});
  this.toy.visible=!!s.toy;if(s.toy)this.toy.position.set(s.toy.x,340-s.toy.y,15);
  this.snow.visible=s.snow>.01;this.snowMat.opacity=s.snow;
  this.snow.children.forEach((o,i)=>o.position.set((i*137+s.actors[0].progress*50)%640,(i*57+s.actors[0].progress*310)%310,24));
  renderer.render(this.scene,this.camera);
 }
 dispose(){this.cats.forEach(c=>c.dispose());const g=new Set<THREE.BufferGeometry>(),m=new Set<THREE.Material>();this.scene.traverse(o=>{const mesh=o as THREE.Mesh;if(mesh.geometry)g.add(mesh.geometry);if(mesh.material)for(const a of Array.isArray(mesh.material)?mesh.material:[mesh.material])m.add(a);});g.forEach(a=>a.dispose());m.forEach(a=>a.dispose());this.scene.clear();}
}
