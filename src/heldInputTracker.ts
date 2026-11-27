/** 只保存目前按住的鍵碼及滑鼠鍵；無文字、歷史、持久化或合成原生事件。 */
export type HeldMouseButton='left'|'right'|'middle';
const isButton=(s:string):s is HeldMouseButton=>s==='left'||s==='right'||s==='middle';
export class HeldInputTracker {
  private keys=new Set<number>();
  private buttons=new Set<HeldMouseButton>();
  private privacy=false;
  setPrivacy(active:boolean):void{this.privacy=active;if(active)this.clear();}
  keyDown(vk:number):void{if(!this.privacy&&Number.isInteger(vk)&&vk>=0&&vk<=255)this.keys.add(vk);}
  keyUp(vk:number):void{this.keys.delete(vk);}
  mouseDown(button:string):void{if(!this.privacy&&isButton(button))this.buttons.add(button);}
  mouseUp(button:string):void{if(isButton(button))this.buttons.delete(button);}
  clear():void{this.keys.clear();this.buttons.clear();}
  snapshot():{keys:number[];buttons:HeldMouseButton[]}{return {keys:[...this.keys],buttons:[...this.buttons]};}
}
