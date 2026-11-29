/** 共用環視方向：拖曳模型而非推動相機，採 OrbitControls 慣例。
 * 水平與垂直皆以舞台高度換算角度，小視窗限制最高靈敏度。 */
export const ORBIT_MIN_ELEVATION=6;
export const ORBIT_MAX_ELEVATION=80;
export const ORBIT_DEFAULT_ELEVATION=24.5;
export function orbitDrag(azimuth,elevation,dx,dy,height){
 if(![azimuth,elevation,dx,dy,height].every(Number.isFinite))return {azimuth,elevation};
 const gain=360/Math.max(360,height);
 return {azimuth:azimuth-dx*gain,elevation:Math.max(ORBIT_MIN_ELEVATION,Math.min(ORBIT_MAX_ELEVATION,elevation+dy*gain))};
}
/** 短按和拖曳分離。跨過門檻時補回起點至當前的完整位移。 */
export function orbitPointerStep(state,x,y,threshold=4){
 const travel=state.travel+Math.hypot(x-state.x,y-state.y);
 const dragging=state.dragging||travel>=threshold;
 const dx=dragging?x-(state.dragging?state.x:state.startX):0;
 const dy=dragging?y-(state.dragging?state.y:state.startY):0;
 return {...state,x,y,travel,dragging,dx,dy};
}
