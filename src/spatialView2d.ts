import {resolveCustomSkin,type CatSkinConfig} from './catSkins';
import type {SpatialSample,SpatialPose} from './spatialMotion.js';
import {drawMotionGlyph} from './motionGlyph';
const W=640,H=380;
function oval(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();}
function cat(c:CanvasRenderingContext2D,p:SpatialPose,raw:CatSkinConfig){
 const s=resolveCustomSkin(raw),squash=1-p.squash*.25,curl=p.curl,shake=p.shake*Math.sin(p.progress*37);
 c.save();c.translate(p.x,p.y);c.scale(p.facing||1,1);
 oval(c,0,1,30,5,'rgba(31,29,37,.17)');
 c.translate(0,-curl*1);c.rotate(shake*.07);
 c.strokeStyle=s.tailColor;c.lineWidth=10;c.lineCap='round';c.beginPath();c.moveTo(-20,-23);c.bezierCurveTo(-43,-21,-49,-36-shake*5,-39,-47);c.stroke();
 if(s.tailTipColor!==s.tailColor){c.strokeStyle=s.tailTipColor;c.beginPath();c.moveTo(-43,-36-shake*5);c.quadraticCurveTo(-43,-44,-39,-47);c.stroke();}
 const drawFoot=(i:number)=>{const f=p.feet[i],x=(i%2?-17:15)+f.x*(1-curl),y=-4+f.y*(1-curl);c.strokeStyle=s.armColor;c.lineWidth=8;c.beginPath();c.moveTo(i%2?-17:15,-23*squash);c.quadraticCurveTo(x,-13,x,y);c.stroke();oval(c,x,y,6,4,s.pawColor);};
 drawFoot(2);drawFoot(3);
 c.save();c.translate(0,-23*squash+curl*6);c.scale(1+curl*.03,squash);
 oval(c,-3,0,29,19,s.furColor);
 c.save();c.beginPath();c.ellipse(-3,0,29,19,0,0,Math.PI*2);c.clip();
 if(s.bellyBibColor)oval(c,14,7,19,17,s.bellyBibColor);
 if(s.flankColor)oval(c,-19,-4,20,21,s.flankColor);
 if(s.calicoPatchColor){oval(c,-14,-13,19,16,s.calicoPatchColor);oval(c,17,1,12,15,s.furSecondaryColor);}
 if(s.stripeColor){c.strokeStyle=s.stripeColor;c.lineWidth=4;for(const x of [-21,-11,1,12]){c.beginPath();c.moveTo(x,-19);c.quadraticCurveTo(x+7,-7,x+3,0);c.stroke();}}
 for(const spot of s.spots.filter(z=>z.part==='body')){oval(c,-3+spot.x*29,spot.y*19,Math.max(1,spot.rx*29),Math.max(1,spot.ry*19),spot.color);}
 c.restore();c.restore();
 drawFoot(0);drawFoot(1);
 c.save();c.translate(21-curl*9,-37*squash+curl*13);c.rotate(p.id==='edge-peek'?.16:p.id==='roam-turn'?Math.sin(p.progress*Math.PI)*.12:0);
 for(const side of [-1,1]){const x=side*12;c.fillStyle=s.earOuterColor;c.beginPath();c.moveTo(x-9,-7);c.quadraticCurveTo(x-7,-32,x,-29);c.quadraticCurveTo(x+8,-20,x+9,-7);c.fill();if(s.earInnerColor){c.fillStyle=s.earInnerColor;c.beginPath();c.moveTo(x-5,-13);c.lineTo(x,-24);c.lineTo(x+5,-13);c.fill();}}
 oval(c,0,0,23,19,s.furColor);
 if(s.maskColor)oval(c,1,4,19,12,s.maskColor);if(s.foreheadBridgeColor)oval(c,0,-6,5,13,s.foreheadBridgeColor);
 if(s.stripeColor){c.strokeStyle=s.stripeColor;c.lineWidth=2.7;c.beginPath();c.moveTo(-8,-18);c.lineTo(-3,-10);c.lineTo(0,-15);c.lineTo(4,-10);c.lineTo(9,-18);c.stroke();}
 if(s.calicoPatchColor)oval(c,-13,-5,8,12,s.calicoPatchColor);
 for(const side of [-1,1]){const x=side*9;if(curl>.4){c.strokeStyle=s.squintColor;c.lineWidth=2;c.beginPath();c.moveTo(x-5,0);c.quadraticCurveTo(x,-3,x+5,0);c.stroke();}else{oval(c,x,0,5.6,5.1,s.eyeColorTop);oval(c,x+Math.min(2,Math.abs(p.gaze)),0,2.6,4.4,s.pupilColor);}}
 if(s.noseColor)oval(c,0,7,2.8,1.7,s.noseColor);
 c.strokeStyle=s.whiskerColor;c.lineWidth=1.1;for(const side of [-1,1])for(let i=0;i<3;i++){c.beginPath();c.moveTo(side*15,5+i*3);c.lineTo(side*29,3+i*5);c.stroke();}
 c.restore();
 if(p.reach>.01){c.strokeStyle=s.armColor;c.lineWidth=8;c.beginPath();c.moveTo(17,-23);c.quadraticCurveTo(28,-20,26+19*p.reach,-12-10*p.reach);c.stroke();oval(c,26+19*p.reach,-12-10*p.reach,6,4,s.pawColor);}
 if(p.carry)drawMotionGlyph(c,'gift',41,-25,16);
 if(p.sign)drawMotionGlyph(c,'ai-wait',35,-60,29);
 if(p.curl>.4){c.fillStyle='#a9a0c5';c.font='bold 13px sans-serif';c.fillText('Z',24,-50);}
 c.restore();
 if(p.role){c.fillStyle='#555268';c.font='11px sans-serif';c.textAlign='center';c.fillText(p.role==='keyboard'?'鍵盤':'滑鼠',p.x,p.y+20);}
}
export function drawSpatial2d(c:CanvasRenderingContext2D,s:SpatialSample,skins:CatSkinConfig[]){
 c.save();c.clearRect(0,0,c.canvas.width,c.canvas.height);
 const scale=Math.min(c.canvas.width/W,c.canvas.height/H);c.translate((c.canvas.width-W*scale)/2,(c.canvas.height-H*scale)/2+25*scale);c.scale(scale,scale);
 for(const area of s.world.areas){c.strokeStyle='rgba(132,139,157,.23)';c.strokeRect(area.left+1,area.top+1,area.right-area.left-2,area.bottom-area.top-2);}
 for(const p of s.world.platforms){c.fillStyle='#b3aec4';c.fillRect(p.left,p.y+1,p.right-p.left,5);c.fillStyle='#d9d5e7';c.fillRect(p.left,p.y-1,p.right-p.left,2);if(s.snow>.01){c.fillStyle='rgba(232,246,255,'+s.snow+')';c.fillRect(p.left,p.y-3*s.snow,p.right-p.left,3*s.snow);}}
 for(const fp of s.footprints){c.globalAlpha=Math.max(0,1-fp.age/8)*.7;oval(c,fp.x,fp.y-3,3,1.7,'#94adbe');}c.globalAlpha=1;
 const home=s.world.home;c.fillStyle='#b7b1cb';c.fillRect(home.x-35,home.y+3,70,12);for(let i=0;i<10;i++){c.fillStyle='#ede9f5';c.fillRect(home.x-32+i*6.5,home.y+5,5,4);}
 if(s.toy)drawMotionGlyph(c,'firefly',s.toy.x,s.toy.y,18);
 s.actors.forEach((p,i)=>cat(c,p,skins[i%skins.length]));
 if(s.snow>.01)for(let i=0;i<12;i++){const p=s.actors[0],x=((i*137+Math.round(p.progress*50))%640);const y=(i*57+Math.round(p.progress*310))%310;oval(c,x,y,1.6,1.6,'rgba(211,237,255,'+s.snow+')');}
 c.restore();
}
