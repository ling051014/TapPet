import type {AppearancePose} from './appearanceMotion.js';
export interface FelineFoot{targetX:number;targetZ:number;lift:number;planted:boolean;swing:number;}
export interface FelineGaitPlan{key:string;feet:{initial:number[];events:{start:number;end:number;from:number[];to:number[];height:number}[]}[];cycles:number;}
export const FELINE_FOOTFALL:readonly number[];
export const FELINE_SWING:number;
export function felineGaitPlan(previous:FelineGaitPlan|null,p:Readonly<AppearancePose>,left:number,right:number,home:(p:Readonly<AppearancePose>,i:number)=>[number,number],geometryKey?:string,ground?:(p:Readonly<AppearancePose>)=>[number,number]):FelineGaitPlan|null;
export function sampleFelineFoot(plan:FelineGaitPlan|null,p:Readonly<AppearancePose>,i:number,position:number,depth?:number):FelineFoot|null;
export function sampleFelineFeet(plan:FelineGaitPlan|null,p:Readonly<AppearancePose>,position:number,depth?:number):(FelineFoot|null)[];
export function felineLegBend(front:boolean,lift:number):{joint:number;jointOffset:number;distal:number;distalOffset:number};
