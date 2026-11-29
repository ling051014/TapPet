export const SEATED_BODY_SLICES:ReadonlyArray<Readonly<{t:number;hw:number}>>;
export const CAT_ANATOMY:Readonly<{headSize:number;headW:number;headH:number;neckW:number;shoulderW:number;shoulderX2D:number;shoulderRadius:number;elbowRadius:number;wristRadius:number;pawRadiusX:number;pawRadiusY:number;muzzleDepth:number}>;
export function muzzleDepthOffset(x:number,y:number,z:number):number;
export function profileCheekOffset(t:number,side:number,yaw:number):number;
export function limbRadiusFactor(u:number):number;
export function projectedForelimb(sx:number,sy:number,px:number,py:number):{ex:number;ey:number;upper:{x:number;y:number};lower:{x:number;y:number};elbowTangent:{x:number;y:number};upperLength:number;lowerLength:number;sample(t:number,offset?:number):{x:number;y:number;angle:number}};
export function showsExpressionMuzzle(privacy:boolean,yawn:number,mouthOpen:number,lick:number,smile:number):boolean;
