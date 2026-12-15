class ScreenshotEditor {
  constructor(canvas,state,onchange){
    this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});
    this.state=state;this.onchange=onchange;this.steps=[];this.redoSteps=[];this.image=null;this.pending=null;
    canvas.onpointerdown=event=>{
      if(!this.image||event.button!==0)return;
      const point=this.point(event);
      this.pending={kind:state.tool.value,a:point,b:point,color:state.color.value,width:Number(state.width.value),text:state.text.value};
      canvas.setPointerCapture(event.pointerId);
    };
    canvas.onpointermove=event=>{
      if(!this.pending)return;
      this.pending.b=this.point(event);this.queue();
    };
    canvas.onpointerup=event=>{
      if(!this.pending)return;
      this.pending.b=this.point(event);
      const next=this.pending;this.pending=null;
      if((next.kind==='text'&&next.text.trim())||Math.hypot(next.a.x-next.b.x,next.a.y-next.b.y)>2){
        this.steps.push(next);this.redoSteps=[];this.draw();this.onchange();
      }
      this.queue();
    };
    canvas.onpointercancel=()=>{this.pending=null;this.queue();};
  }
  point(event){
    const bounds=this.canvas.getBoundingClientRect();
    return {x:Math.round(Math.max(0,Math.min(1,(event.clientX-bounds.left)/bounds.width))*this.canvas.width),
      y:Math.round(Math.max(0,Math.min(1,(event.clientY-bounds.top)/bounds.height))*this.canvas.height)};
  }
  async load(blob){
    const image=await createImageBitmap(blob);
    if(image.width*image.height>40000000){image.close();throw new Error('Images above 40 megapixels exceed the editor limit.');}
    this.image?.close();this.image=image;
    this.steps=[];this.redoSteps=[];this.pending=null;this.draw();this.onchange();
  }
  bounds(step){
    return {x:Math.min(step.a.x,step.b.x),y:Math.min(step.a.y,step.b.y),
      w:Math.abs(step.a.x-step.b.x),h:Math.abs(step.a.y-step.b.y)};
  }
  apply(operation,preview=false){
    const {ctx,canvas}=this;
    if(operation.transform){this.applyTransform(operation);return;}
    const {kind,a,b,color,width,text}=operation,{x,y,w,h}=this.bounds(operation);
    ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';
    if(kind==='crop'){
      if(preview){ctx.setLineDash([7,4]);ctx.strokeRect(x,y,w,h);}
      else if(w>1&&h>1){
        const region=ctx.getImageData(x,y,w,h);
        canvas.width=w;canvas.height=h;ctx.putImageData(region,0,0);
      }
    }else if(kind==='rectangle')ctx.strokeRect(x,y,w,h);
    else if(kind==='circle'&&w&&h){
      ctx.beginPath();ctx.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,Math.PI*2);ctx.stroke();
    }else if(kind==='arrow'){
      const angle=Math.atan2(b.y-a.y,b.x-a.x),tip=Math.max(13,width*3);
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
      ctx.moveTo(b.x-tip*Math.cos(angle-.55),b.y-tip*Math.sin(angle-.55));ctx.lineTo(b.x,b.y);
      ctx.lineTo(b.x-tip*Math.cos(angle+.55),b.y-tip*Math.sin(angle+.55));ctx.stroke();
    }else if(kind==='text'){
      ctx.font=`${Math.max(14,width*5)}px system-ui`;ctx.textBaseline='top';ctx.fillText(text,a.x,a.y);
    }else if(kind==='highlight'){
      ctx.globalAlpha=.30;ctx.fillRect(x,y,w,h);
    }else if(kind==='redact'){
      ctx.fillStyle='#000';ctx.fillRect(x,y,w,h);
    }else if((kind==='pixelate'||kind==='blur')&&w&&h){
      const tile=document.createElement('canvas'),block=Math.max(4,width*3);
      tile.width=Math.max(1,Math.ceil(w/block));tile.height=Math.max(1,Math.ceil(h/block));
      const paint=tile.getContext('2d');
      paint.drawImage(canvas,x,y,w,h,0,0,tile.width,tile.height);
      ctx.imageSmoothingEnabled=kind==='blur';
      if(kind==='blur')ctx.imageSmoothingQuality='high';
      ctx.drawImage(tile,0,0,tile.width,tile.height,x,y,w,h);
    }
    ctx.restore();
  }
  applyTransform(operation){
    const {canvas,ctx}=this;
    const copy=document.createElement('canvas');
    copy.width=canvas.width;copy.height=canvas.height;
    copy.getContext('2d').drawImage(canvas,0,0);
    if(operation.transform==='adjust'){
      ctx.save();
      ctx.filter='brightness('+2**operation.ev+') contrast('+operation.contrast+'%) saturate('+operation.saturation+'%)';
      ctx.drawImage(copy,0,0);
      ctx.restore();
    }else if(operation.transform==='resize'){
      canvas.width=operation.width;canvas.height=operation.height;
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(copy,0,0,canvas.width,canvas.height);
    }else if(operation.transform==='rotate'){
      canvas.width=copy.height;canvas.height=copy.width;
      ctx.translate(canvas.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(copy,0,0);
    }else{
      ctx.translate(operation.transform==='flip-horizontal'?canvas.width:0,operation.transform==='flip-vertical'?canvas.height:0);
      ctx.scale(operation.transform==='flip-horizontal'?-1:1,operation.transform==='flip-vertical'?-1:1);
      ctx.drawImage(copy,0,0);
    }
    ctx.resetTransform();
  }
  transform(operation){
    if(!this.image)throw new Error('Open an image before editing.');
    if(operation.transform==='resize'&&(!Number.isInteger(operation.width)||!Number.isInteger(operation.height)||
       operation.width<1||operation.height<1||operation.width>16384||operation.height>16384||
       operation.width*operation.height>40000000))throw new Error('Enter valid dimensions within the 40 megapixel limit.');
    this.steps.push(operation);this.redoSteps=[];this.draw();this.onchange();
  }
  queue(){
    if(!this.raf)this.raf=requestAnimationFrame(()=>{this.raf=null;this.draw();});
  }
  draw(){
    if(!this.image)return;
    this.canvas.width=this.image.width;this.canvas.height=this.image.height;
    this.ctx.drawImage(this.image,0,0);
    for(const step of this.steps)this.apply(step);
    if(this.pending)this.apply(this.pending,true);
  }
  undo(){if(this.steps.length){this.redoSteps.push(this.steps.pop());this.draw();this.onchange();}}
  redo(){if(this.redoSteps.length){this.steps.push(this.redoSteps.pop());this.draw();this.onchange();}}
  blob(type='image/png'){return new Promise((resolve,reject)=>{
    if(!this.image){reject(new Error('Capture or open a screenshot first.'));return;}
    this.draw();this.canvas.toBlob(value=>value?resolve(value):reject(new Error('Could not encode image.')),type,.92);
  });}
  close(){if(this.raf)cancelAnimationFrame(this.raf);this.image?.close();}
}
