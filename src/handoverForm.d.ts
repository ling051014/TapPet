import type {AppearancePose} from './appearanceMotion.js';
type Point={x:number;y:number};
export function handoverContour(p:Readonly<AppearancePose>,t:number):{x:number;y:number;left:Point;right:Point};
export function handoverTorso3D(p:Readonly<AppearancePose>,t:number,angle:number):[number,number,number];
export function handoverHead3D(p:Readonly<AppearancePose>):[number,number,number];
export function handoverJoint3D(p:Readonly<AppearancePose>,index:number):[number,number,number];
export function handoverFoot3D(index:number,p?:Readonly<AppearancePose>):[number,number,number];
export function handoverTailRoot3D(p:Readonly<AppearancePose>):[number,number,number];
export function handoverTailControls(p:Readonly<AppearancePose>):[[number,number,number],[number,number,number],[number,number,number],[number,number,number]];
export function handoverTail3D(p:Readonly<AppearancePose>,t:number,controls?:ReadonlyArray<[number,number,number]>):[number,number,number];

export interface HandoverLeg2D{root:Point;knee:Point;ankle:Point;foot:Point;upper:number;lower:number;toe:number;}
export function handoverLeg2D(p:Readonly<AppearancePose>,index:number,step:{x:number;lift:number},seatDrop?:number):HandoverLeg2D;
export function traceHandoverLeg(ctx:CanvasRenderingContext2D|Path2D,g:HandoverLeg2D):void;

export function handoverLegForeground(p:Readonly<AppearancePose>,index:number):number;
