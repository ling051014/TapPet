import type {AppearancePose} from './appearanceMotion.js';
export interface HandoverOutline2D{points:[number,number][];head:{x:number;y:number};d:number;profile:number;segments?:number[][];}
export interface HandoverLegShape2D{rx:number;ry:number;fx:number;fy:number;kx:number;ky:number;ax:number;ay:number;u:number;l:number;t:number;depth:number;index:number;}
export function handoverOutline2D(p:Readonly<AppearancePose>,tilt?:number):HandoverOutline2D;
export function handoverHeadYaw2D(p:Readonly<AppearancePose>):number;
export function handoverEyeVisibility2D(p:Readonly<AppearancePose>,side:number):number;
export function handoverBodyStation2D(p:Readonly<AppearancePose>,t:number):{x:number;y:number;left:{x:number;y:number};right:{x:number;y:number}};
export interface SeatedBodyCubics{start:number[];segments:number[][];}
export function seatedBodyCubics(left:{x:number;y:number}[],right:{x:number;y:number}[],crown:{x:number;y:number},base:{x:number;y:number},tilt:number):SeatedBodyCubics;
export function blendHandoverOutline2D(seated:SeatedBodyCubics,p:Readonly<AppearancePose>,tilt?:number,liveHead?:{x:number;y:number}):HandoverOutline2D;
export function traceHandoverOutline2D(ctx:CanvasRenderingContext2D|Path2D,g:HandoverOutline2D):void;
export function handoverLegShape2D(p:Readonly<AppearancePose>,i:number,step:{x?:number;targetX?:number;targetZ?:number;lift:number},drop:number,points:[number,number][]):HandoverLegShape2D;
export function traceHandoverLegShape2D(ctx:CanvasRenderingContext2D|Path2D,g:HandoverLegShape2D):void;

export function fitHandoverEye2D(p:Readonly<AppearancePose>,x:number,y:number,rx:number,ry:number,visibility:number):{x:number;y:number;scale:number};

export function handoverRump2D(p:Readonly<AppearancePose>):{x:number;y:number};
export function handoverEyeWidth2D(p:Readonly<AppearancePose>,side:number):number;

export function traceHandoverHead2D(ctx:CanvasRenderingContext2D|Path2D,g:HandoverOutline2D):void;


export function handoverFootHome2D(p:Readonly<AppearancePose>,i:number,drop?:number):[number,number];
