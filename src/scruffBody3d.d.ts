export const SCRUFF_3D:Readonly<{upper:number;width:number;depth:number;drop:number;back:number;lift:number;yaw:number;pitch:number;frontDrop:number;frontForward:number;hindDrop:number;tailDrop:number}>;
export function scruffSection3D(y:number,amount:number):{xScale:number;zScale:number;yDrop:number;zShift:number};
export function scruffPoint3D(x:number,y:number,z:number,amount:number):[number,number,number];
export function scruffJointLocal3D(width:number,center:number,depth:number,y:number,side:number,front:boolean):[number,number,number];
export function scruffTailDelta3D(u:number,t:number,kink:boolean):[number,number,number];
