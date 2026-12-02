type Point3=[number,number,number];
type Controls3=[Point3,Point3,Point3,Point3];
export function seatedPawHalfSpan(radius:number,scale:number):number;
export function forelimbRootX(width:number,radius:number,scale:number):number;
export function forelimbControls3D(root:Point3,end:Point3,height:number,elbow:Point3|null,activity:number):Controls3;
export function sampleForelimbCurve3D(c:Controls3,t:number):Point3;
export function fitForelimbClearance3D(c:Controls3,height:number,weight:number,surface:(q:Point3,u:number)=>number):Controls3;
export function blendForelimbControls3D(a:Controls3,b:Controls3,weight:number):Controls3;
export function sampleForelimbPose3D(c:Controls3,t:number,restPoint:((u:number)=>Point3)|null,restWeight:number):Point3;
