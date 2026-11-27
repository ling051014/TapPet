/** 共用真實事件情境：僅呼叫既有引擎鍵鼠 API，不直接指定肢體姿態。 */
export const INPUT_PREVIEWS=[
 {id:'typing-alternate',name:'雙爪交替打字',detail:'兩側鍵位先後按下及放開'},
 {id:'key-impact',name:'按鍵衝擊',detail:'落爪、鍵帽下沉及短促回彈'},
 {id:'typing-flow',name:'連續打字',detail:'多個有效鍵事件與收爪連續銜接'},
 {id:'enter-tail',name:'尾巴連續拍邊緣鍵',detail:'依鍵盤朝向選取最外側可達鍵帽並回收'},
 {id:'mouse-follow',name:'游標追視',detail:'低速指標移動，頭眼平滑跟隨'},
 {id:'mouse-grip',name:'握滑鼠',detail:'操作滑鼠後指定前爪自然移至鼠身'},
 {id:'key-gaze',name:'鍵位追視',detail:'沒有近期滑鼠移動時看向目前按住的鍵位'},
 {id:'curious',name:'好奇大眼',detail:'快速游標刺激後減速，眼睛放大並張望'},
 {id:'game',name:'遊戲陪伴（示範）',detail:'手動遊戲模式、耳機及鍵鼠操作；原生辨識待驗'},
] as const;
export type InputPreviewId=typeof INPUT_PREVIEWS[number]['id'];
type InputPreviewAdapter={
 advance:(frames:number)=>void;
 down:(vk:number)=>void;up:(vk:number)=>void;move:(x:number,y:number)=>void;
 mouseDown:(button:string)=>void;mouseUp:(button:string)=>void;
 tailEnter:()=>number;game:()=>void;
};
export function prepareInputPreview(a:InputPreviewAdapter,id:InputPreviewId):number{
 const tap=(vk:number,hold=8,gap=6)=>{a.down(vk);a.advance(hold);a.up(vk);a.advance(gap);};
 switch(id){
  case 'typing-alternate':tap(0x41);tap(0x4c);tap(0x44);a.down(0x4a);return 7;
  case 'key-impact':a.down(0x4b);return 6;
  case 'typing-flow':for(const vk of [0x41,0x4c,0x44,0x4a,0x53,0x4b,0x46])tap(vk,6,6);a.down(0x4a);return 9;
  case 'enter-tail':{const vk=a.tailEnter();a.down(vk);a.advance(12);a.up(vk);a.advance(12);a.down(vk);return 10;}
  case 'mouse-follow':for(let i=0;i<=16;i++){a.move(.2+i*.033,.24+i*.007);a.advance(3);}return 8;
  case 'mouse-grip':a.move(.26,.64);a.advance(20);a.mouseDown('left');return 15;
  case 'key-gaze':a.down(0x41);return 22;
  case 'curious':a.move(.20,.23);a.advance(4);for(const x of [.42,.65,.84,.61,.36]){a.move(x,.24);a.advance(3);}return 12;
  case 'game':a.game();a.advance(60);a.move(.28,.65);a.mouseDown('left');a.down(0x57);a.down(0x44);return 18;
 }
}
