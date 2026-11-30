import type {AppearancePose} from './appearanceMotion.js';
export function handoverTravelBounds(anchor:number,viewMin:number,viewMax:number,deskMin:number,deskMax:number,extent:number,unit:number):{left:number;right:number};
export function handoverRearLane(rear:number,seatDepth:number,forwardExtent:number,margin:number):number;
export function handoverGround2D(p:Readonly<AppearancePose>,left:number,right:number,lane:number,unit:number):[number,number];
