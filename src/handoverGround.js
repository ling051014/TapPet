import {appearanceGroundPosition} from './appearanceMotion.js';
/** 桌面位置以鍵鼠實際占地為準；unit 是固定角色步距單位，不是鍵盤寬度。
 * 2.5D 使用邏輯像素，3D 使用桌面世界座標。相機只決定可視範圍，不是骨架方向。
 */
export function handoverTravelBounds(anchor,viewMin,viewMax,deskMin,deskMax,extent,unit){
 return {left:(Math.max(0,anchor-Math.min(viewMin,deskMin))+extent)/unit,
 right:(Math.max(0,Math.max(viewMax,deskMax)-anchor)+extent)/unit};
}
export function handoverRearLane(rear,seatDepth,forwardExtent,margin){
 return Math.min(0,rear-seatDepth-forwardExtent-margin);
}
export function handoverGround2D(p,left,right,lane,unit){
 return [appearanceGroundPosition(p,left,right),lane*Math.max(0,Math.min(1,p.stand))/unit];
}
