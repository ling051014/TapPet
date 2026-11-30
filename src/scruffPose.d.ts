export type ScruffPoint=[number,number,number];
export type ScruffRing=readonly [number,number,number,number];
export interface ScruffCurve{points:ScruffPoint[];rootRadius:number;waistRadius:number;tipRadius:number}
export interface ScruffPose{active:boolean;phase:'idle'|'lifting'|'held'|'landing';amount:number;swing:number;rings:ScruffRing[];legs:ScruffCurve[];tail:ScruffCurve;head:{x:number;y:number;scale:number;roll:number}}
export const SCRUFF_THRESHOLD:number;
export const SCRUFF_HELD_RINGS:readonly ScruffRing[];
export function startsScruffDrag(dx:number,dy:number):boolean;
export function sampleScruffPose(drag:number,dragging:boolean,elapsed?:number,kink?:boolean):ScruffPose;
export function sampleScruffRing(rings:readonly ScruffRing[],t:number):ScruffRing;
export function sampleScruffCurve(c:ScruffCurve,t:number):ScruffPoint;
export function scruffRadius(c:ScruffCurve,t:number):number;
