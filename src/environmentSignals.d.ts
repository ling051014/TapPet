export type EnvironmentSignal={kind:'music';playing:boolean;energy:number;beat?:number;bands?:number[]}|{kind:'meeting'|'camera';active:boolean};
export type EnvironmentPose={meeting:boolean;camera:boolean;playing:boolean;energy:number;beat:number|null;bands:number[]|null;shush:number};
export function normalizeEnvironmentSignal(v:unknown):unknown|null;
export class EnvironmentSignals{setEnabled(on:boolean):void;clear():void;report(value:unknown):boolean;step(dt:number,cps:number,privacy:boolean):EnvironmentPose;takeGroom(ready:boolean):boolean;sample():EnvironmentPose;}
