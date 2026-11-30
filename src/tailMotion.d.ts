export type TailPoint3D=[number,number,number];
export type TailPoint2D=[number,number];
export type TailCubic2D=[TailPoint2D,TailPoint2D,TailPoint2D,TailPoint2D];
export interface TailPose2D{startX:number;startY:number;cp1X:number;cp1Y:number;cp2X:number;cp2Y:number;endX:number;endY:number;}
export function emotionalTailControls(lift?:number,lash?:number,walk?:number,cycle?:number,maxDrop?:number):[TailPoint3D,TailPoint3D,TailPoint3D,TailPoint3D];
export function tailCubicPoint(c:readonly TailPoint3D[],t:number):TailPoint3D;
export function tailSegments2D(p:TailPose2D,kink?:number):TailCubic2D[];
export function tailPoint2D(segments:TailCubic2D[],t:number):{x:number;y:number};
export function traceTail2D(ctx:CanvasRenderingContext2D,segments:TailCubic2D[]):void;

export const TAIL_KINK_BREAKS:readonly number[];
export function tailLightningOffset(t:number):number;
