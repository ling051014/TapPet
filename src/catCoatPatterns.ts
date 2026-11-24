// 共用原創毛色形態規格；2D Canvas 和 3D shader 使用同一組曲線比例。
// 仍遵守原先額頭三條、側腹左右各四條及淡出端點的設計。
export const TABBY_FLANKS=[
  {t:.56,reach:12,drop:8,bend:1.65,width:1.5,opacity:.56},
  {t:.68,reach:17,drop:11,bend:2.15,width:1.75,opacity:.64},
  {t:.80,reach:19,drop:10,bend:1.95,width:1.65,opacity:.61},
  {t:.91,reach:13,drop:6,bend:1.25,width:1.45,opacity:.53},
] as const;
export const TABBY_FOREHEAD=[
  {from:[-10,-30],c1:[-10.4,-28.4],c2:[-9.1,-26.4],to:[-8.2,-24.7],width:1.55,opacity:.68},
  {from:[0,-31],c1:[.6,-29.4],c2:[.9,-27.2],to:[.6,-25.3],width:1.65,opacity:.72},
  {from:[10,-29.8],c1:[10.4,-28.2],c2:[9.0,-26.1],to:[8.2,-24.9],width:1.55,opacity:.67},
] as const;

// 不規則毛色邊界：依穩定的低頻曲線形成圓潤斑塊，不使用顆粒雜訊或生硬圓形。
export const COAT_PATCH_WAVE={a:.085,b:.055} as const;
export function coatPatchRadius(angle:number,phase:number):number{
  return 1+COAT_PATCH_WAVE.a*Math.sin(3*angle+phase)+COAT_PATCH_WAVE.b*Math.cos(5*angle-phase);
}
export function traceCoatPatch(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,rotation:number,phase:number):void{
  const points:Array<{x:number;y:number}>=[];
  const ca=Math.cos(rotation),sa=Math.sin(rotation);
  for(let i=0;i<48;i++){
    const a=i/48*2*Math.PI,r=coatPatchRadius(a,phase);
    const px=rx*Math.cos(a)*r,py=ry*Math.sin(a)*r;
    points.push({x:x+px*ca-py*sa,y:y+px*sa+py*ca});
  }
  ctx.beginPath();
  const first=points[0],last=points[points.length-1];
  ctx.moveTo((first.x+last.x)/2,(first.y+last.y)/2);
  for(let i=0;i<points.length;i++){
    const p=points[i],next=points[(i+1)%points.length];
    ctx.quadraticCurveTo(p.x,p.y,(p.x+next.x)/2,(p.y+next.y)/2);
  }
  ctx.closePath();
}
const n=(v:number)=>v.toFixed(5);
const v2=(x:number,y:number)=>'vec2('+n(x)+','+n(y)+')';
const foreheadPoint=(p:readonly [number,number])=>v2(p[0]/55,-p[1]/46);
/** GLSL 片段由同一份 2D 規格生成，曲線與筆觸強弱不需各維護一次。 */
export const TABBY_FOREHEAD_GLSL=TABBY_FOREHEAD.map(m=>
  'mk=max(mk,softCurve(q,'+[m.from,m.c1,m.c2,m.to].map(foreheadPoint).join(',')+','+n(m.width/55)+')*'+n(m.opacity)+');'
).join('\n');
export const TABBY_FLANK_GLSL=TABBY_FLANKS.map(m=>{
  const y=.10+(1-m.t)*1.40,start=1.67,end=start-m.reach/43;
  const dy=m.drop/165;
  return 'band=max(band,softCurve(vec2(ang,p.y),'+[v2(start,y),v2(start-(start-end)*.23,y-dy*.15),v2(start-(start-end)*.71,y-dy*.66),v2(end,y-dy)].join(',')+','+n(m.width/90)+')*'+n(m.opacity)+');';
}).join('\n');
