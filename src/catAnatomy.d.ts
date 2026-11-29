export const SEATED_BODY_SLICES:ReadonlyArray<Readonly<{t:number;hw:number}>>;
export const CAT_ANATOMY:Readonly<{headSize:number;headW:number;headH:number;neckW:number;shoulderW:number;shoulderX2D:number;shoulderRadius:number;elbowRadius:number;wristRadius:number;pawRadiusX:number;pawRadiusY:number;muzzleDepth:number}>;
export function muzzleDepthOffset(x:number,y:number,z:number):number;
export function profileCheekOffset(t:number,side:number,yaw:number):number;
export function limbRadiusFactor(u:number):number;
