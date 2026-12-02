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

export const TAIL_MODEL_LENGTH:number;
export const TAIL_SCREEN_LENGTH:number;
export type TailCubic3D=[TailPoint3D,TailPoint3D,TailPoint3D,TailPoint3D];
export function tailCurveLength(c:readonly (readonly number[])[],steps?:number):number;
export function fitTailLength(c:TailCubic3D,length:number,horizontal?:boolean,onlyLimit?:boolean):TailCubic3D;
export function fitTailLength(c:TailCubic2D,length:number,horizontal?:boolean,onlyLimit?:boolean):TailCubic2D;
export function tailCubicFromSamples(root:TailPoint3D,a:TailPoint3D,b:TailPoint3D,tip:TailPoint3D):TailCubic3D;
export function seatedTailControls(root:TailPoint3D):TailCubic3D;
export function tailTapControls(root:TailPoint3D,tip:TailPoint3D,length:number,preferred:TailPoint3D):TailCubic3D|null;
export function tailTapControls(root:TailPoint2D,tip:TailPoint2D,length:number,preferred:TailPoint2D):TailCubic2D|null;
export function tailPoseControls(p:TailPose2D):TailCubic2D;
export function tailControlsPose(c:TailCubic2D):TailPose2D;

export function limitTailBend<T extends TailPoint2D|TailPoint3D>(c:readonly T[]):[T,T,T,T];

export function wrapTailControls<T extends TailPoint2D|TailPoint3D>(root:T,length:number,weight:number,normal:[T,T,T,T],target:[T,T,T]):[T,T,T,T];
