export const CAT_RIG:Readonly<{modelUnit:number;modelScale:number;bodyHeightFactor:number;shoulderStation:number;bodyHeight2D:number;shoulderHeight2D:number;upperRatio:number;lowerRatio:number;comfortableReach:number;reachLateral:number;reachLower:number;reachForward:number}>;
export const RIG_SHOULDER_Y:number;
export function chestInfluence(h:number):number;
export function forelimbLengths(h:number):[number,number];
export interface ReachGoal{shoulder:number[];target:number[];weight:number}
export function solveChestReach(goals:readonly ReachGoal[],h:number,bounds:readonly (readonly [number,number])[]):number[];
export function limitForepaw(shoulder:number[],target:number[],h:number):number[];
export function limitCompanionPaw(shoulder:number[],target:number[],h:number):number[];
export function solveForelimb(shoulder:number[],target:number[],h:number,pole:number[]):{end:number[];elbow:number[];upper:number;lower:number;clamped:boolean};
export function sampleForelimb(shoulder:number[],elbow:number[],end:number[],t:number):number[];

export function solveMousePosture(goals:readonly ReachGoal[],h:number,dimensions?:2|3):{chest:number[];seat:number[];angle:number};

export function limitChestLean(offset:readonly number[],h:number,maxAngle?:number):number[];
