export type SpatialId="roam-depart"|"roam-walk"|"roam-run"|"roam-turn"|"roam-brake"|"roam-crouch"|"roam-jump"|"roam-land"|"roam-climb"|"roam-fall"|"edge-peek"|"roam-nap"|"roam-return"|"carry-object"|"roam-screen"|"ai-sign"|"snowpack"|"snow-footprint"|"snow-paw-shake"|"snow-body-shake"|"multi-gaze"|"multi-pat"|"multi-play"|"multi-rest"|"multi-input";
export type Point={x:number;y:number};
export type Platform={id:string;left:number;right:number;y:number;screen:string};
export type SpatialWorld={areas:{id:string;left:number;right:number;top:number;bottom:number}[];platforms:Platform[];home:Point;homePlatform:string};
export type SpatialPose={id:SpatialId|'rest';progress:number;x:number;y:number;facing:number;stride:number;speed:number;feet:Point[];squash:number;curl:number;gaze:number;reach:number;carry:boolean;sign:boolean;shake:number;role:'keyboard'|'mouse'|null};
export type SpatialSample={world:SpatialWorld;actors:SpatialPose[];snow:number;footprints:(Point&{age:number;side:number})[];toy:Point|null};
export const SPATIAL_STATES:readonly {id:SpatialId;name:string;detail:string}[];
export function isSpatialId(id:unknown):id is SpatialId;
export function demoWorld():SpatialWorld;
export function routePlatforms(world:SpatialWorld,from:string,to:string):string[]|null;
export class RoamActor {constructor(world:SpatialWorld,pos?:Point,platform?:string);pos:Point;platform:string;facing:number;readonly active:boolean;readonly state:SpatialId|'rest';clear():void;move(target:string,x:number,fast?:boolean,returning?:boolean):boolean;recall():boolean;gesture(id:SpatialId,duration?:number):boolean;removePlatform(id:string):void;setRole(role:'keyboard'|'mouse'|null):void;step(dt:number,snow?:boolean):SpatialPose;sample():SpatialPose;}
export class SpatialMotion {constructor(world?:SpatialWorld,pair?:boolean);world:SpatialWorld;actors:RoamActor[];at(time:number,fn:()=>void):void;setSnow(on:boolean):void;routeInput(kind:'key'|'mouse'):number|null;recall():void;step(dt:number,blocked?:boolean):SpatialSample;sample():SpatialSample;}
export function spatialScenario(id:SpatialId):{scene:SpatialMotion;seconds:number};
export function spatialPreview(id:SpatialId):SpatialSample;
