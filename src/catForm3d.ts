import * as THREE from 'three';

// 原創參數化角色截面。座標沿用 KuroCat-TW，維持原鍵盤、爪子落點與相機的尺度。
export const CAT_HEAD_CENTER_Y=1.56;
export const CAT_HEAD_DEPTH_OFFSET=.035;
export const CAT_HEAD_RADII={x:.745,y:.525,z:.605} as const;
export const CAT_TORSO_TOP=1.76;

// 高度、半寬、前緣深度、後緣深度：前胸和後背可以獨立控制。
// 封閉的頸部頂端深入頭部，不會因轉頭露出空洞。
const sections=[
  [0,.0,-.11,-.11],
  [.025,.53,.36,-.53],
  [.12,.68,.48,-.68],
  [.34,.775,.53,-.76],
  [.57,.755,.54,-.73],
  [.79,.68,.51,-.65],
  [1.00,.56,.46,-.51],
  [1.16,.435,.39,-.36],
  [1.34,.37,.34,-.28],
  [1.50,.31,.29,-.23],
  [1.66,.18,.18,-.13],
  [CAT_TORSO_TOP,0,.025,.025],
] as const;

export function torsoSection(y:number):{width:number;front:number;back:number;center:number;depth:number}{
  const h=Math.max(0,Math.min(CAT_TORSO_TOP,y));
  let i=0;while(i<sections.length-2&&h>sections[i+1][0])i++;
  const a=sections[i],b=sections[i+1];
  const t=(h-a[0])/(b[0]-a[0]);
  const p=sections[Math.max(0,i-1)],q=sections[Math.min(sections.length-1,i+2)];
  // 高度方向三次 Hermite 插值，避免切片之間突兀階梯；限制於相鄰端點範圍。
  const value=(k:1|2|3)=>{
    const span=b[0]-a[0],m0=(b[k]-p[k])/Math.max(.00001,b[0]-p[0])*span;
    const m1=(q[k]-a[k])/Math.max(.00001,q[0]-a[0])*span;
    const tt=t*t,ttt=tt*t;
    const v=(2*ttt-3*tt+1)*a[k]+(ttt-2*tt+t)*m0+(-2*ttt+3*tt)*b[k]+(ttt-tt)*m1;
    return Math.max(Math.min(a[k],b[k]),Math.min(Math.max(a[k],b[k]),v));
  };
  const width=value(1),front=value(2),back=value(3);
  return {width,front,back,center:(front+back)*.5,depth:(front-back)*.5};
}

export function makeCatTorso():THREE.BufferGeometry{
  const rings=64,sides=72,vertices:number[]=[],uv:number[]=[],indices:number[]=[];
  for(let row=0;row<=rings;row++){
    const y=CAT_TORSO_TOP*row/rings,s=torsoSection(y);
    for(let col=0;col<=sides;col++){
      const a=2*Math.PI*col/sides;
      vertices.push(Math.sin(a)*s.width,y,s.center+Math.cos(a)*s.depth);
      uv.push(col/sides,row/rings);
    }
  }
  for(let row=0;row<rings;row++)for(let col=0;col<sides;col++){
    const a=row*(sides+1)+col,b=a+1,c=a+sides+1,d=c+1;
    indices.push(a,b,c,b,d,c);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  // 焊接 UV 接縫的法線，避免背面有人工分割線。
  const n=g.attributes.normal;
  for(let row=0;row<=rings;row++){
    const a=row*(sides+1),b=a+sides;
    const v=new THREE.Vector3(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();
    n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z);
  }
  g.setAttribute('rest',g.attributes.position.clone());
  g.computeBoundingSphere();return g;
}

export function makeCatHead():THREE.SphereGeometry{
  const g=new THREE.SphereGeometry(1,64,48);
  g.scale(CAT_HEAD_RADII.x,CAT_HEAD_RADII.y,CAT_HEAD_RADII.z);
  const rest=g.attributes.position.clone();
  for(let i=0;i<rest.count;i++)rest.setXYZ(i,rest.getX(i),rest.getY(i)+CAT_HEAD_CENTER_Y,rest.getZ(i));
  g.setAttribute('rest',rest);g.computeVertexNormals();g.computeBoundingSphere();
  return g;
}

/** 臉部貼片與真正的頭部橢球共用方程式，避免轉頭時眼睛／鬍鬚漂浮。 */
export function catFaceDepth(x:number,y:number):number{
  return CAT_HEAD_RADII.z*Math.sqrt(Math.max(0,1-(x/CAT_HEAD_RADII.x)**2-(y/CAT_HEAD_RADII.y)**2));
}
