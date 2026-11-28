import type {AppearancePose} from './appearanceMotion.js';
type Point={x:number;y:number};
export function handoverContour(p:Readonly<AppearancePose>,t:number):{x:number;y:number;left:Point;right:Point};
export function handoverTorso3D(p:Readonly<AppearancePose>,t:number,angle:number):[number,number,number];
export function handoverHead3D(p:Readonly<AppearancePose>):[number,number,number];
export function handoverJoint3D(p:Readonly<AppearancePose>,index:number):[number,number,number];
export function handoverFoot3D(index:number):[number,number,number];
export function handoverTail3D(p:Readonly<AppearancePose>,t:number):[number,number,number];
