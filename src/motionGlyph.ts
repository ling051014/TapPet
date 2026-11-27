/** 兩種渲染器共用的小道具與粒子繪圖；所有素材皆為程序化形狀。 */
export type MotionGlyph='firefly'|'light'|'fish'|'mouse'|'spider'|'question'|'heart'|'sneeze'|'star'|'sweat'|'save'|'copy'|'paste'|'camera'|'treat'|'cup'|'crumb'|'burp'|'thump'|'gift'|'note'|'water'|'coffee'|'crown'|'clock'|'break-note'|'ai-work'|'ai-command'|'meeting-shush'|'ai-wait'|'ai-done'|'ai-error'|'ai-stop'|'ai-multi'|'cake'|'pumpkin'|'lantern'|'moon'|'battery'|'milk'|'snow-flake';
export function drawMotionGlyph(ctx:CanvasRenderingContext2D,kind:MotionGlyph,x:number,y:number,size:number,alpha=1,rotation=0):void{
  if(alpha<=.001||size<=0)return;
  ctx.save();ctx.translate(x,y);ctx.rotate(rotation);ctx.scale(size/32,size/32);ctx.globalAlpha*=Math.max(0,Math.min(1,alpha));ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=1.7;
  const ellipse=(x:number,y:number,rx:number,ry:number,color:string)=>{ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();};
  const line=(x0:number,y0:number,x1:number,y1:number,color:string)=>{ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();};
  const box=(x:number,y:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);ctx.strokeStyle='#343447';ctx.strokeRect(x,y,w,h);};
  if(kind==='meeting-shush'){ctx.save();ctx.fillStyle='#ede5f7';ctx.strokeStyle='#9a83b9';ctx.lineWidth=1.4;ctx.beginPath();ctx.roundRect(-14,-11,28,22,7);ctx.fill();ctx.stroke();ctx.fillStyle='#685679';ctx.font='bold 17px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('噓',0,0);ctx.restore();ctx.restore();return;}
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
  }else if(kind==='gift'){
    box(-12,-7,24,20,'#d8c5f3');box(-14,-10,28,5,'#eae0fa');
    ctx.fillStyle='#e89bae';ctx.fillRect(-2.3,-10,4.6,23);ctx.fillRect(-12,1,24,3.8);
    ctx.strokeStyle='#b76a84';ctx.beginPath();ctx.moveTo(0,-9);ctx.bezierCurveTo(-15,-21,-17,-7,0,-9);ctx.bezierCurveTo(17,-7,15,-21,0,-9);ctx.stroke();ellipse(0,-10,3,2,'#e89bae');
  }else if(kind==='note'){
    ctx.fillStyle='#fff6d9';ctx.strokeStyle='#bca878';ctx.beginPath();ctx.roundRect(-14,-11,28,22,3);ctx.fill();ctx.stroke();
    ctx.fillStyle='#856f4d';ctx.font='600 8.5px "Noto Sans TC","Microsoft JhengHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('辛苦了',0,-1);
    ctx.fillStyle='#dc95a6';ctx.beginPath();ctx.moveTo(0,8);ctx.bezierCurveTo(-7,3,-2,1,0,4);ctx.bezierCurveTo(2,1,7,3,0,8);ctx.fill();
  }else if(kind==='water'){
    ctx.fillStyle='#d9f2f8';ctx.strokeStyle='#719baa';ctx.beginPath();ctx.moveTo(-10,-12);ctx.lineTo(10,-12);ctx.lineTo(7,12);ctx.quadraticCurveTo(0,15,-7,12);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#85cddd';ctx.beginPath();ctx.moveTo(-8,-2);ctx.quadraticCurveTo(0,1,8,-2);ctx.lineTo(6,11);ctx.quadraticCurveTo(0,13,-6,11);ctx.closePath();ctx.fill();ellipse(0,-12,10,2.8,'#b6e2ed');line(-6,-8,-5,6,'#fff');
  }else if(kind==='coffee'){
    ctx.fillStyle='#f3e4d2';ctx.strokeStyle='#947d72';ctx.beginPath();ctx.roundRect(-11,-4,21,17,4);ctx.fill();ctx.stroke();
    ellipse(-.5,-4,10.5,3.4,'#a87d5a');ellipse(-.5,-4,7,2,'#d5ad83');
    ctx.strokeStyle='#947d72';ctx.beginPath();ctx.moveTo(10,0);ctx.bezierCurveTo(19,-2,19,10,9,10);ctx.stroke();
    ctx.strokeStyle='#b7adad';ctx.lineWidth=1.4;for(const x of [-4,3]){ctx.beginPath();ctx.moveTo(x,-8);ctx.bezierCurveTo(x-4,-11,x+4,-13,x,-17);ctx.stroke();}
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
  }else if(kind==='crown'){
    ctx.fillStyle='#f4ca76';ctx.strokeStyle='#a57b39';ctx.beginPath();ctx.moveTo(-13,-8);ctx.lineTo(-7,-2);ctx.lineTo(0,-12);ctx.lineTo(7,-2);ctx.lineTo(13,-8);ctx.lineTo(10,9);ctx.lineTo(-10,9);ctx.closePath();ctx.fill();ctx.stroke();line(-9,5,9,5,'#fff2b9');ellipse(0,0,2,2,'#dc8ba4');
  }else if(kind==='clock'){
    ellipse(0,0,12,12,'#e9e1fa');ctx.strokeStyle='#81759c';ctx.beginPath();ctx.arc(0,0,12,0,Math.PI*2);ctx.stroke();line(0,0,0,-7,'#75688d');line(0,0,5,3,'#75688d');
  }else if(kind==='break-note'){
    ctx.fillStyle='#fff7db';ctx.strokeStyle='#bca878';ctx.beginPath();ctx.roundRect(-14,-12,28,24,3);ctx.fill();ctx.stroke();
    ctx.fillStyle='#78654c';ctx.font='600 8px "Noto Sans TC","Microsoft JhengHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('休息一下',0,-1,25);
  }else if(kind.startsWith('ai-')){
    const ink=kind==='ai-error'?'#b95772':kind==='ai-done'?'#518c78':'#70628f';
    ctx.fillStyle='#f4effc';ctx.strokeStyle=ink;ctx.beginPath();ctx.roundRect(-14,-10,28,20,3);ctx.fill();ctx.stroke();
    ctx.fillStyle=ink;ctx.font='bold 10px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    const text=kind==='ai-work'?'AI…':kind==='ai-command'?'>_':kind==='ai-wait'?'AI ?':kind==='ai-done'?'AI ✓':kind==='ai-error'?'AI !':kind==='ai-stop'?'AI ■':'AI ×2+';
    ctx.fillText(text,0,0,25);
  }else if(kind==='cake'){
    box(-11,0,22,10,'#f7c8dc');box(-13,-4,26,5,'#fff3e3');for(const x of [-6,0,6]){line(x,-5,x,-12,'#8c80bc');ellipse(x,-13,1.5,2.5,'#f4ad55');}for(const [x,y] of [[-13,-12],[13,-11],[-14,3],[14,4]])ellipse(x,y,1.4,1.4,'#a99adc');
  }else if(kind==='pumpkin'){
    ellipse(-7,1,7,9,'#e69a50');ellipse(7,1,7,9,'#e69a50');ellipse(0,1,9,11,'#f6b65d');line(0,-10,2,-14,'#71894b');ellipse(-4,-1,1.4,2.4,'#553c36');ellipse(4,-1,1.4,2.4,'#553c36');line(-3,5,3,5,'#553c36');
  }else if(kind==='lantern'){
    line(0,-14,0,-10,'#b58a4e');ellipse(0,0,10,10,'#de6b71');ellipse(0,0,6,10,'#ef8a83');line(-6,-9,6,-9,'#e6c07e');line(-6,9,6,9,'#e6c07e');line(0,10,0,15,'#e6c07e');
  }else if(kind==='moon'){
    ctx.fillStyle='#e8cc7d';ctx.beginPath();ctx.arc(0,0,11,.25,Math.PI*1.78);ctx.quadraticCurveTo(-1,2,11,3);ctx.fill();ellipse(8,-10,1.8,1.8,'#fff0b8');ellipse(12,-4,1,1,'#fff0b8');
  }else if(kind==='battery'){
    ctx.fillStyle='#e7e3ee';ctx.strokeStyle='#746a85';ctx.beginPath();ctx.roundRect(-13,-6,24,12,3);ctx.fill();ctx.stroke();box(11,-2,2,4,'#746a85');ctx.fillStyle='#dc7888';ctx.fillRect(-10,-3,4,6);
  }else if(kind==='milk'){
    ctx.fillStyle='#fbf7e8';ctx.strokeStyle='#9c8c80';ctx.beginPath();ctx.roundRect(-7,-7,14,20,4);ctx.fill();ctx.stroke();box(-6,-10,12,4,'#a1cde4');ellipse(0,-12,3,3,'#eac4a6');ellipse(0,4,3,3,'#c4dbea');
  }else if(kind==='snow-flake'){
    for(let i=0;i<3;i++){const a=i*Math.PI/3;line(-10*Math.cos(a),-10*Math.sin(a),10*Math.cos(a),10*Math.sin(a),'#d4eaf7');}ellipse(0,0,2,2,'#fff');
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
