export type SleepPostureId='loaf'|'prone'|'curl'|'side'|'face'|'stretch'|'belly';
export type SleepVec3=[number,number,number];
export type SleepVec2=[number,number];
export type SleepCurve=[SleepVec3,SleepVec3,SleepVec3,SleepVec3];
export interface SleepShape{arch?:number;breath?:number;length:number;width:number;thickness:number;curve:number;yaw:number;roll:number;headY:number;headPitch:number;headRoll:number;canvasTilt:number;fore:number;hind:number;ventral:number;face:number;wrap:number;headReach:number;reach:number;headTurn:number;headGround:number;}
export interface SleepPostureSample{id:SleepPostureId;target:SleepPostureId;transitioning:boolean;progress:number;adjust:number;shape:Readonly<SleepShape>;}
export const SLEEP_POSTURES:readonly SleepPostureId[];
export const SLEEP_NAMES:Readonly<Record<SleepPostureId,string>>;
export const SLEEP_SHAPES:Readonly<Record<SleepPostureId,Readonly<SleepShape>>>;
export const STRETCH_SHAPE:Readonly<SleepShape>;
export const SLEEP_NEIGHBORS:Readonly<Record<SleepPostureId,readonly SleepPostureId[]>>;
export function sleepTransition(from:Readonly<SleepShape>,to:Readonly<SleepShape>,t:number):{shape:SleepShape;adjust:number};
export function sleepTransitionDuration(from:SleepPostureId,to:SleepPostureId):number;
export class SleepPostureController{constructor(random?:()=>number);reset():void;adopt(other:SleepPostureController):void;request(id:SleepPostureId):boolean;seek(id:SleepPostureId):void;step(dt:number,asleep:boolean,weight:number):SleepPostureSample;sample():SleepPostureSample;}
export function sleepFrame(p:Readonly<SleepShape>,t:number):{center:SleepVec3;forward:SleepVec3;lateral:SleepVec3;right:SleepVec3;up:SleepVec3;width:number;height:number};
export function sleepBreathingShape(p:Readonly<SleepShape>,breath:number):Readonly<SleepShape>;
export function sleepRingPoint(f:ReturnType<typeof sleepFrame>,nx:number,nz:number):SleepVec3;
export function sleepTorsoPoint(p:Readonly<SleepShape>,t:number,nx:number,nz:number):SleepVec3;
export function sleepHeadSupport(p:Readonly<SleepShape>):number;
export function sleepHead(p:Readonly<SleepShape>):{center:SleepVec3;pitch:number;yaw:number;roll:number;canvasTilt:number};
export function sleepLegStation(p:Readonly<SleepShape>,index:number):number;
export const SLEEP_LIMB_LENGTHS:Readonly<{fore:readonly [number,number];hind:readonly [number,number]}>;
export function sleepLeg(p:Readonly<SleepShape>,index:number,adjust?:number):SleepCurve;
export function sleepLegPoint(q:ReadonlyArray<SleepVec3>,t:number,arch?:boolean):SleepVec3;
export function sleepTail(p:Readonly<SleepShape>):SleepCurve;
export function sleepCubic(c:ReadonlyArray<SleepVec3>,t:number):SleepVec3;
export function sleepProject(q:SleepVec3):SleepVec2;
export interface SleepCanvasLayout{head:SleepVec2; rump:SleepVec2;outline:SleepVec2[];start:SleepVec2;segments:number[][];edge(t:number,side:number):SleepVec2;spine(t:number):SleepVec2;}
export function sleepCanvasLayout(p:Readonly<SleepShape>):SleepCanvasLayout;
