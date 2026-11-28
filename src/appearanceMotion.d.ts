export type AppearanceVariant='airplane'|'puff'|'glance'|'tail-flick'|'reluctant';
export type AppearancePhase='idle'|'reaction'|'exit'|'entry'|'settle';
export interface AppearancePose{
 gaitRole?:'outgoing'|'incoming';gaitTime?:number;
 active:boolean;phase:AppearancePhase;variant:AppearanceVariant;travel:number;shift:number;lean:number;stand:number;facing:number;arch:number;headDip:number;headReach:number;turnStep:number;walk:number;cycle:number;bob:number;
 ears:number;puff:number;look:number;blink:number;tail:number;hunch:number;crouch:number;stance:number;pawLift:number;tailLift:number;hidden:boolean;
}
export const APPEARANCE_VARIANTS:readonly AppearanceVariant[];
export const APPEARANCE_REST:Readonly<AppearancePose>;
export class AppearanceShuffleBag{constructor(random?:()=>number);next():AppearanceVariant;}
export function appearanceTiming(variant:AppearanceVariant):{reaction:number;exit:number;entry:number;settle:number};
export function sampleAppearance(variant:AppearanceVariant,direction:'out'|'in',elapsed:number):AppearancePose;
export function appearanceFoot(p:Readonly<AppearancePose>,index:number):{x:number;lift:number};

export type HandoverPhase='approach'|'contact'|'depart'|'settle'|'idle';
export interface HandoverFrame{phase:HandoverPhase;outgoing:AppearancePose;incoming:AppearancePose;bothVisible:boolean;duration:number;}
export function handoverTiming(variant:AppearanceVariant):{approach:number;contact:number;depart:number;settle:number};
export function sampleHandover(variant:AppearanceVariant,elapsed:number):HandoverFrame;

export const APPEARANCE_NAMES:Readonly<Record<AppearanceVariant,string>>;
export function appearanceGroundFoot(p:Readonly<AppearancePose>,index:number,position:number,stride?:number):{x:number;lift:number;planted:boolean};
export function appearanceGroundPosition(p:Readonly<AppearancePose>,left:number,right:number):number;

export function handoverTurnWindow(variant:AppearanceVariant):{start:number;end:number};
