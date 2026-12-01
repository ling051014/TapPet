import {bellPalette} from './appearanceColors';
import {resolveCustomSkin,type CatSkinConfig,type ResolvedSkin} from './catSkins';
import {sampleScruffCurve,scruffRadius,type ScruffCurve,type ScruffPose} from './scruffPose.js';
import {resolveCollarColor,type CollarColorId} from './collarColors';

type Pt=[number,number];
/** 封閉且圓滑的連續曲線；爪端屬於同一條輪廓，不覆蓋第二顆腳掌。 */
function closed(points:Pt[]):Path2D{
 const p=new Path2D(),n=points.length,first=points[0],last=points[n-1];
 p.moveTo((last[0]+first[0])/2,(last[1]+first[1])/2);
 for(let i=0;i<n;i++){const a=points[i],b=points[(i+1)%n];p.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2);}p.closePath();return p;
}
function tube(c:ScruffCurve,mult=1):Path2D{
 const left:Pt[]=[],right:Pt[]=[],cap:Pt[]=[];
 for(let i=0;i<=24;i++){
  const t=i/24,p=sampleScruffCurve(c,t),a=sampleScruffCurve(c,Math.max(0,t-.005)),b=sampleScruffCurve(c,Math.min(1,t+.005));
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.max(.00001,Math.hypot(dx,dy)),ux=dx/len,uy=dy/len,r=scruffRadius(c,t)*mult;
  left.push([p[0]-uy*r,p[1]+ux*r]);right.push([p[0]+uy*r,p[1]-ux*r]);
  if(i===24)for(let j=1;j<8;j++){const q=j/8*Math.PI;cap.push([p[0]+r*(-uy*Math.cos(q)+ux*Math.sin(q)),p[1]+r*(ux*Math.cos(q)+uy*Math.sin(q))]);}
 }
 return closed([...left,...cap,...right.reverse()]);
}
function outline(ctx:CanvasRenderingContext2D,p:Path2D,color:string|null){if(!color)return;ctx.strokeStyle=color;ctx.lineWidth=1.55;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke(p);}
function limb(ctx:CanvasRenderingContext2D,c:ScruffCurve,s:ResolvedSkin,tail=false){
 const p=tube(c,tail&&s.tailFluffy?1.27:1),a=c.points[0],b=c.points[3];
 const g=ctx.createLinearGradient(a[0],a[1],b[0],b[1]);
 g.addColorStop(0,tail?s.tailColor:s.armColor);g.addColorStop(.62,tail?s.tailColor:s.armColor);g.addColorStop(1,tail?s.tailTipColor:s.pawColor);
 ctx.fillStyle=g;ctx.fill(p);
 if(tail&&s.tailStripes&&s.stripeColor){
  ctx.save();ctx.clip(p);ctx.strokeStyle=s.stripeColor;ctx.lineWidth=5;ctx.lineCap='round';
  for(let i=1;i<=5;i++){const t=i/6,q=sampleScruffCurve(c,t),l=sampleScruffCurve(c,t-.01),r=sampleScruffCurve(c,t+.01),dx=r[0]-l[0],dy=r[1]-l[1],len=Math.max(.001,Math.hypot(dx,dy)),w=scruffRadius(c,t)*(s.tailFluffy?1.45:1.1);ctx.beginPath();ctx.moveTo(q[0]-dy/len*w,q[1]+dx/len*w);ctx.quadraticCurveTo(q[0]+dx/len*3,q[1]+dy/len*3,q[0]+dy/len*w,q[1]-dx/len*w);ctx.stroke();}
  ctx.restore();
 }
 outline(ctx,p,tail?s.outlineColor:s.pawOutlineColor||s.outlineColor);
}
/** 頭、耳、眼睛、鬍鬚使用正式引擎的原始頭部繪製回呼；
 * 懸空軀幹及四足完全是獨立姿態，正常畫面不經過這個函式。
 */
export function drawScruff2D(ctx:CanvasRenderingContext2D,p:ScruffPose,skin:CatSkinConfig,collar:CollarColorId,paintHead:()=>void,bellColor='#edb938',bellVisible=true){
 const s=resolveCustomSkin(skin.id==='ragdoll'&&skin.builtin?{...skin,flankColor:skin.flankColor??'#a99a89',tailColor:skin.tailColor??'#817367',tailFluffy:true}:skin);
 const ring=p.rings,body=closed([...ring.map(([x,y,w])=>[x-w,y] as Pt),...ring.slice().reverse().map(([x,y,w])=>[x+w,y] as Pt)]);
 ctx.save();ctx.rotate(p.swing);
 // 遠側尾巴與後腳先畫；近側前腳最後畫，爪根由身體自然遮住。
 limb(ctx,p.tail,s,true);limb(ctx,p.legs[0],s);limb(ctx,p.legs[1],s);limb(ctx,p.legs[2],s);
 const coat=ctx.createLinearGradient(0,24,0,200);coat.addColorStop(0,s.furColor);coat.addColorStop(1,s.furSecondaryColor);
 ctx.fillStyle=coat;ctx.fill(body);ctx.save();ctx.clip(body);
 if(s.flankColor){ctx.fillStyle=s.flankColor;ctx.beginPath();ctx.ellipse(-25*p.amount-20,149,35,49,-.22,0,Math.PI*2);ctx.fill();}
 if(s.bellyBibColor){ctx.fillStyle=s.bellyBibColor;ctx.beginPath();ctx.ellipse(12*p.amount,90,24,60,-.12,0,Math.PI*2);ctx.fill();}
 if(s.calicoPatchColor){ctx.fillStyle=s.calicoPatchColor;ctx.beginPath();ctx.moveTo(-55,56);ctx.bezierCurveTo(-9,44,-10,93,-26,115);ctx.bezierCurveTo(-36,132,-8,153,-57,169);ctx.closePath();ctx.fill();}
 if(s.stripeColor){ctx.strokeStyle=s.stripeColor;ctx.lineWidth=4.5;ctx.lineCap='round';for(let i=0;i<4;i++){const q=ring[3+i],x=q[0]-q[2],y=q[1];ctx.beginPath();ctx.moveTo(x-3,y-5);ctx.quadraticCurveTo(x+q[2]*.35,y+7,x+q[2]*(.58+(i%2)*.16),y+3);ctx.stroke();}}
 for(const sp of s.spots)if(sp.part==='body'){ctx.save();ctx.globalAlpha=sp.opacity??1;ctx.fillStyle=sp.color;ctx.beginPath();ctx.ellipse(ring[4][0]+sp.x*ring[4][2],120+sp.y*60,Math.max(1,sp.rx),Math.max(1,sp.ry),sp.rotation??0,0,Math.PI*2);ctx.fill();ctx.restore();}
 ctx.restore();outline(ctx,body,s.outlineColor);
 limb(ctx,p.legs[3],s);
 const color=resolveCollarColor(collar);
 if(color){const r=ring[3],y=r[1]+10,x=r[0];ctx.strokeStyle=color;ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-r[2]*.76,y-2);ctx.quadraticCurveTo(x,y+19,x+r[2]*.76,y-2);ctx.stroke();if(bellVisible){ctx.fillStyle=bellPalette(bellColor).base;ctx.beginPath();ctx.arc(x,y+13,5,0,Math.PI*2);ctx.fill();}}
 ctx.save();ctx.translate(p.head.x,p.head.y);ctx.rotate(p.head.roll);ctx.scale(p.head.scale,p.head.scale);paintHead();ctx.restore();
 ctx.restore();
}
