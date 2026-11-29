export const ORBIT_MIN_ELEVATION:number;
export const ORBIT_MAX_ELEVATION:number;
export const ORBIT_DEFAULT_ELEVATION:number;
export interface OrbitPointerState {startX:number;startY:number;x:number;y:number;travel:number;dragging:boolean}
export function orbitDrag(azimuth:number,elevation:number,dx:number,dy:number,height:number):{azimuth:number;elevation:number};
export function orbitPointerStep(state:OrbitPointerState,x:number,y:number,threshold?:number):OrbitPointerState&{dx:number;dy:number};
