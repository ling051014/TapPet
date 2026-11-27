/** 兩種渲染器共用的小道具與粒子繪圖；所有素材皆為程序化形狀。 */
export type MotionGlyph='firefly'|'light'|'fish'|'mouse'|'spider'|'question'|'heart'|'sneeze'|'star'|'sweat'|'save'|'copy'|'paste'|'camera'|'treat'|'cup'|'crumb'|'burp'|'thump';
export function drawMotionGlyph(ctx:CanvasRenderingContext2D,kind:MotionGlyph,x:number,y:number,size:number,alpha=1,rotation=0):void{
  if(alpha<=.001||size<=0)return;
  ctx.save();ctx.translate(x,y);ctx.rotate(rotation);ctx.scale(size/32,size/32);ctx.globalAlpha*=Math.max(0,Math.min(1,alpha));ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=1.7;
  const ellipse=(x:number,y:number,rx:number,ry:number,color:string)=>{ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();};
  const line=(x0:number,y0:number,x1:number,y1:number,color:string)=>{ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();};
  const box=(x:number,y:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);ctx.strokeStyle='#343447';ctx.strokeRect(x,y,w,h);};
  if(kind==='firefly'||kind==='light'){
    const light=ctx.createRadialGradient(0,0,0,0,0,15);light.addColorStop(0,kind==='firefly'?'#fff5aa':'#ffb2b2');light.addColorStop(.35,kind==='firefly'?'#d4ec7999':'#fb718599');light.addColorStop(1,'#faffb000');ctx.fillStyle=light;ctx.fillRect(-15,-15,30,30);
    if(kind==='firefly'){ellipse(-3,-3,4,2.7,'#f3f8d9');ellipse(3,-3,4,2.7,'#f3f8d9');ellipse(0,0,3,5,'#b2c868');ellipse(0,2,2.6,3.2,'#fff8a2');}else ellipse(0,0,3.4,3.4,'#ffe1df');
  }else if(kind==='fish'){
    ellipse(-1,0,9,5.7,'#82c8d1');ctx.fillStyle='#6caebc';ctx.beginPath();ctx.moveTo(6,0);ctx.lineTo(14,-7);ctx.lineTo(14,7);ctx.closePath();ctx.fill();ellipse(-5,-1,1.4,1.4,'#343447');
  }else if(kind==='mouse'){
    ctx.strokeStyle='#897984';ctx.beginPath();ctx.moveTo(8,2);ctx.bezierCurveTo(14,4,17,13,10,13);ctx.stroke();
    ellipse(1,1,10,6,'#a99ba7');ellipse(-7,-1,6,5,'#b6a8b6');
    ellipse(-6,-6,3.6,3.6,'#a99ba7');ellipse(-6,-6,2,2,'#e4b5c3');
    ellipse(-10,-2,1.2,1.2,'#343447');ellipse(-13,0,1.5,1.3,'#b97e92');
  }else if(kind==='spider'){
    for(const sign of [-1,1])for(let i=0;i<4;i++){
      const x=-6+i*4;ctx.strokeStyle='#65566e';ctx.beginPath();ctx.moveTo(x,sign*3);ctx.lineTo(x-3+i*2,sign*9);ctx.lineTo(x-6+i*4,sign*13);ctx.stroke();
    }
    ellipse(3,0,7,6,'#85778f');ellipse(-5,0,4.8,4.5,'#65566e');
    ellipse(-7,-2,1,1,'#f3e8ff');ellipse(-7,2,1,1,'#f3e8ff');
  }else if(kind==='treat'){
    ellipse(-1,0,9,4.2,'#d7aa75');ctx.fillStyle='#b68151';ctx.beginPath();ctx.moveTo(6,0);ctx.lineTo(13,-5);ctx.lineTo(13,5);ctx.closePath();ctx.fill();
    line(-5,-2,4,2,'#b98c61');ellipse(-6,-.5,1.15,1.15,'#715442');
  }else if(kind==='cup'){
    ctx.fillStyle='#d9d5ee';ctx.strokeStyle='#67647b';ctx.beginPath();ctx.moveTo(-11,-10);ctx.lineTo(10,-10);ctx.lineTo(7,11);ctx.quadraticCurveTo(-1,14,-8,11);ctx.closePath();ctx.fill();ctx.stroke();
    ellipse(-.5,-10,10.5,3.8,'#aaa2c9');ellipse(-.5,-9.6,8.1,2.4,'#786985');
    ctx.strokeStyle='#67647b';ctx.beginPath();ctx.moveTo(10,-5);ctx.bezierCurveTo(23,-8,22,11,8,7);ctx.stroke();
  }else if(kind==='crumb'){
    ellipse(-7,-3,2,1.7,'#d3a273');ellipse(3,-8,2.6,1.9,'#e7c99d');ellipse(8,3,1.6,1.7,'#bc8b5c');
  }else if(kind==='burp'){
    ellipse(-5,0,5,4,'#e8e5f4');ellipse(0,-4,6,5,'#edeaf9');ellipse(6,1,5,4,'#e8e5f4');
  }else if(kind==='thump'){
    ellipse(-10,5,5,3,'#d7d4df');ellipse(10,4,5,3,'#d7d4df');ellipse(-7,9,3,2,'#e7e4ec');ellipse(7,8,3,2,'#e7e4ec');
    ctx.fillStyle='#fff0be';ctx.strokeStyle='#b79762';ctx.beginPath();for(let i=0;i<12;i++){const a=i*Math.PI/6,r=i%2?3.5:10;const x=Math.cos(a)*r,y=Math.sin(a)*r;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.closePath();ctx.fill();ctx.stroke();
  }else if(kind==='star'){
    ctx.fillStyle='#ffdd85';ctx.strokeStyle='#a57832';ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?5:13;const x=Math.cos(a)*r,y=Math.sin(a)*r;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.closePath();ctx.fill();ctx.stroke();
  }else if(kind==='heart'){
    ctx.fillStyle='#f49aaa';ctx.beginPath();ctx.moveTo(0,12);ctx.bezierCurveTo(-22,-1,-8,-18,0,-7);ctx.bezierCurveTo(8,-18,22,-1,0,12);ctx.fill();
  }else if(kind==='question'){
    ctx.font='bold 25px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#fff';ctx.lineWidth=3.5;ctx.strokeText('?',0,0);ctx.fillStyle='#7a6caa';ctx.fillText('?',0,0);
  }else if(kind==='sneeze'){
    line(-7,0,7,-7,'#8ed5e0');line(-7,3,12,2,'#8ed5e0');ellipse(10,8,2,2,'#c4e9ef');
  }else if(kind==='sweat'){
    ctx.fillStyle='#8ad6f3';ctx.beginPath();ctx.moveTo(0,-13);ctx.bezierCurveTo(16,5,7,14,0,14);ctx.bezierCurveTo(-8,14,-13,5,0,-13);ctx.fill();
  }else if(kind==='save'){
    ellipse(0,0,12,12,'#91c8a4');line(-6,0,-1,5,'#fff');line(-1,5,7,-5,'#fff');
  }else if(kind==='copy'){
    box(-10,-12,15,20,'#d9d2f6');box(-4,-6,15,20,'#faf7ff');line(0,0,7,0,'#b4a5dc');line(0,4,7,4,'#b4a5dc');
  }else if(kind==='paste'){
    box(-10,-12,20,25,'#d9d2f6');box(-6,-6,12,14,'#fff');line(-3,0,3,0,'#b4a5dc');line(-3,4,3,4,'#b4a5dc');
  }else{
    box(-12,-7,24,16,'#e3dcee');box(-6,-11,10,4,'#e3dcee');ellipse(1,1,5,5,'#4c516a');ellipse(1,1,2.3,2.3,'#9bc7d6');
  }
  ctx.restore();
}
