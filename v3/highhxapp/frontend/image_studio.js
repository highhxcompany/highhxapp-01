async function openImageStudio(){
  await loadWorkspaceScript('capture_editor.js');await loadWorkspaceScript('capture_export.js');
  if($('#image-studio'))return;
  const {panel,body}=WorkspaceSupport.dialog('image-studio','Image studio');
  const el=highhElement,bar=(...children)=>el('div',{className:'project-toolbar',children});
  const msg=el('output'),btn=(name,fn)=>highhButton(name,async()=>{try{await fn();}catch(e){msg.textContent=e.message;}});
  const field=(name,type='text',value='')=>el('input',{attrs:{type,value,placeholder:name,'aria-label':name}});
  const select=(name,items)=>{
    const node=el('select',{attrs:{'aria-label':name}});
    items.forEach(item=>node.add(new Option(item,item)));return node;
  };
  function surface(w,h){
    if(!(w>0&&h>0&&w*h<=16000000&&w<=16384&&h<=16384))throw Error('Choose dimensions up to 16 megapixels and 16,384 pixels per side.');
    return el('canvas',{attrs:{width:w,height:h}});
  }
  const context=c=>c.getContext('2d');
  function copy(image){const out=surface(image.width,image.height);context(out).drawImage(image,0,0);return out;}
  const canvas=surface(960,640),stage=el('div',{className:'art-stage',children:[canvas]});
  const tool=select('Tool',['brush','eraser','select','crop','move','mask out','mask in','clone','rectangle','circle','arrow','gradient','text','sample']);
  const color=field('Ink','color','#bf7755'),end=field('Gradient end','color','#171d28'),size=field('Brush size','number',12);
  const label=field('Text layer'),layerList=el('div'),width=field('Width','number',960),height=field('Height','number',640);
  const defaults={Exposure:0,Contrast:100,Saturation:100,Red:0,Green:0,Blue:0,Shadows:0,Whites:255,Midpoint:128,Blur:0,Sharpen:0};
  const adjustments=el('section'),controls={},undo=[],redo=[];
  let layers=[],index=0,selection=null,stroke=null,clone=null,frame=0;
  const layer=(image,name)=>({image,name,alpha:1,blend:'source-over',visible:true,group:'',tone:{...defaults},mask:null});
  const current=()=>layers[index];
  const snapshot=()=>({layers,index,selection});
  function save(){
    undo.push(snapshot());redo.length=0;
    while(undo.length>1&&undo.length*canvas.width*canvas.height>36000000)undo.shift();
    if(undo.length>48)undo.shift();
  }
  function travel(from,to){
    if(!from.length)return;
    to.push(snapshot());({layers,index,selection}=from.pop());refresh();
  }
  function change(props,record=true){
    if(record)save();
    layers=layers.map((item,i)=>index===i?{...item,...props}:item);render();
  }
  function toneImage(src,t){
    if(Object.keys(defaults).every(k=>defaults[k]===t[k]))return src;
    const out=copy(src),ctx=context(out),w=out.width,h=out.height;
    const img=ctx.getImageData(0,0,w,h),d=img.data,channels=[t.Red,t.Green,t.Blue];
    const curve=new Float32Array(256);
    for(let x=0;x<256;x++){
      const v=Math.min(1,Math.max(0,(x*2**t.Exposure-t.Shadows)/Math.max(1,t.Whites-t.Shadows)));
      curve[x]=((v+4*v*(1-v)*(t.Midpoint-128)/255)-.5)*t.Contrast*2.55+127.5;
    }
    for(let i=0;i<d.length;i+=4){
      const gray=curve[d[i]]*.2126+curve[d[i+1]]*.7152+curve[d[i+2]]*.0722;
      for(let c=0;c<3;c++)d[i+c]=gray+(curve[d[i+c]]-gray)*t.Saturation/100+channels[c];
    }
    if(t.Sharpen||t.Blur){
      const raw=new Uint8ClampedArray(d),temp=new Float32Array(d.length),r=t.Blur||1;
      for(let axis=0;axis<2;axis++){
        const stride=axis?4*w:4,n=axis?h:w,lines=axis?w:h;
        for(let line=0;line<lines;line++)for(let c=0;c<3;c++){
          const base=line*(axis?4:4*w)+c,input=axis?temp:raw;
          const read=k=>input[base+Math.min(n-1,Math.max(0,k))*stride];
          let sum=0;for(let k=-r;k<=r;k++)sum+=read(k);
          for(let k=0;k<n;k++){
            const i=base+k*stride,avg=sum/(2*r+1);
            if(axis)d[i]=(t.Blur?avg:raw[i])+t.Sharpen/100*(raw[i]-avg);
            else temp[i]=avg;
            sum+=read(k+r+1)-read(k-r);
          }
        }
      }
    }
    ctx.putImageData(img,0,0);return out;
  }
  const cache=new WeakMap();
  function paint(target,preview=false){
    const ctx=context(target);ctx.clearRect(0,0,target.width,target.height);
    for(const item of layers){
      if(!item.visible)continue;
      let image=cache.get(item);
      if(!image){
        image=toneImage(item.image,item.tone);
        if(item.mask){
          image=copy(image);const c=context(image);c.globalCompositeOperation='destination-in';c.drawImage(item.mask,0,0);c.globalCompositeOperation='source-over';
        }
        cache.set(item,image);
      }
      ctx.save();ctx.globalAlpha=item.alpha;ctx.globalCompositeOperation=item.blend;ctx.drawImage(image,0,0);ctx.restore();
    }
    if(preview&&selection){
      const {x,y,w,h}=selection;
      ctx.save();ctx.strokeStyle='#fff';ctx.strokeRect(x,y,w,h);ctx.setLineDash([6,6]);ctx.strokeStyle='#222';ctx.strokeRect(x,y,w,h);ctx.restore();
    }
  }
  function render(){cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>paint(canvas,true));}
  const opacity=field('Opacity','range',100),blend=select('Blend',['source-over','multiply','screen','overlay','darken','lighten','difference','color','luminosity']);
  const group=field('Layer group');
  function refresh(){
    const item=current();
    if(item.caption)label.value=item.caption.text;
    if(canvas.width!==item.image.width||canvas.height!==item.image.height){canvas.width=item.image.width;canvas.height=item.image.height;}
    width.value=canvas.width;height.value=canvas.height;
    opacity.value=item.alpha*100;blend.value=item.blend;group.value=item.group;
    for(const k in controls){controls[k].value=item.tone[k];controls[k].nextSibling.textContent=item.tone[k];}
    layerList.replaceChildren(...layers.map((r,i)=>{
      const pick=btn((r.group?r.group+' / ':'')+r.name+(r.mask?' ◐':''),()=>{index=i;refresh();});
      pick.setAttribute('aria-pressed',index===i);
      return bar(pick,btn(r.visible?'Hide':'Show',()=>{index=i;change({visible:!r.visible});refresh();}));
    }).reverse());
    msg.textContent=canvas.width+' × '+canvas.height+' · '+layers.length+' layers';render();
  }
  for(const [k,v] of Object.entries(defaults)){
    const node=controls[k]=field(k,'range',v);
    const [min,max,step]=({Exposure:[-3,3,.1],Blur:[0,20,1],Sharpen:[0,200,1],Shadows:[0,127,1],Whites:[128,255,1],Midpoint:[65,191,1],Contrast:[0,200,1],Saturation:[0,200,1]})[k]||[-100,100,1];
    node.min=min;node.max=max;node.step=step;node.value=v;
    node.onchange=()=>{change({tone:{...current().tone,[k]:+node.value}});node.nextSibling.textContent=node.value;};
    adjustments.append(el('label',{text:k,children:[node,el('output',{text:v})]}));
  }
  opacity.onchange=()=>change({alpha:+opacity.value/100});blend.onchange=()=>change({blend:blend.value});
  group.onchange=()=>{change({group:group.value.trim()});refresh();};
  function add(image,name){
    save();layers=[...layers,layer(image,name)];index=layers.length-1;refresh();
  }
  function transform(op){
    function apply(image){
      const dest=copy(image),editor=Object.create(ScreenshotEditor.prototype);
      editor.canvas=dest;editor.ctx=context(dest);
      if(op.transform==='resize')surface(op.width,op.height);
      editor.apply(op);return dest;
    }
    const next=layers.map(r=>({...r,caption:null,image:apply(r.image),mask:r.mask&&apply(r.mask)}));
    save();layers=next;selection=null;refresh();
  }
  function clip(ctx){
    if(!selection)return;
    const {x,y,w,h}=selection;ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  }
  const point=e=>ScreenshotEditor.prototype.point.call({canvas},e);
  function drawStroke(s,b){
    const {a,kind,base,mask}=s,live=['brush','eraser','mask out','mask in','clone'].includes(kind);
    const image=live?s.image:copy(base),ctx=context(image),w=Math.max(1,Math.min(500,+size.value||1));
    ctx.save();clip(ctx);
    if(live){
      ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=w;ctx.strokeStyle=color.value;
      if(kind==='eraser'||kind==='mask out')ctx.globalCompositeOperation='destination-out';
      if(kind==='clone'){
        ctx.beginPath();ctx.arc(b.x,b.y,w/2,0,Math.PI*2);ctx.clip();ctx.drawImage(base,a.x-clone.x,a.y-clone.y);
      }else{
        ctx.beginPath();ctx.moveTo(s.prev.x,s.prev.y);ctx.lineTo(b.x+.01,b.y);ctx.stroke();
      }
      s.prev=b;
    }else if(kind==='move') {
      ctx.clearRect(0,0,image.width,image.height);ctx.drawImage(base,b.x-a.x,b.y-a.y);
    }else if(kind==='gradient'){
      const grad=ctx.createLinearGradient(a.x,a.y,b.x,b.y);grad.addColorStop(0,color.value);grad.addColorStop(1,end.value);
      ctx.fillStyle=grad;ctx.fillRect(0,0,image.width,image.height);
    }else{
      const editor=Object.assign(Object.create(ScreenshotEditor.prototype),{canvas:image,ctx});
      editor.apply({kind,a,b,color:color.value,width:w,text:label.value});
    }
    ctx.restore();
    if(kind==='text')change({image,caption:{a,b,color:color.value,width:w,text:label.value},name:label.value},false);
    else change(mask?{mask:image}:{image,caption:null},false);
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0||stroke)return;
    const a=point(e),kind=tool.value;
    if(kind==='sample'){
      const pixel=context(canvas).getImageData(a.x,a.y,1,1).data;
      color.value='#'+[...pixel.slice(0,3)].map(v=>v.toString(16).padStart(2,'0')).join('');return;
    }
    if(kind==='clone'&&(e.altKey||!clone)){clone=a;msg.textContent='Clone source set. Paint to retouch. Option-click to reset.';return;}
    if(kind==='text'){
      if(!label.value){msg.textContent='Enter text before placing it.';return;}
      add(surface(canvas.width,canvas.height),label.value);
    }else if(!['select','crop'].includes(kind))save();
    const mask=kind.startsWith('mask'),base=current().image;
    const image=copy(mask?current().mask||base:base);
    if(mask&&!current().mask){const ctx=context(image);ctx.fillStyle='white';ctx.fillRect(0,0,image.width,image.height);}
    stroke={a,prev:a,base,kind,mask,image};canvas.setPointerCapture(e.pointerId);
    if(!['select','crop'].includes(kind))drawStroke(stroke,a);
  };
  canvas.onpointermove=e=>{
    if(!stroke)return;
    const b=point(e);
    if(['select','crop'].includes(stroke.kind)){selection=ScreenshotEditor.prototype.bounds({a:stroke.a,b});render();}
    else drawStroke(stroke,b);
  };
  canvas.onpointerup=e=>{
    if(!stroke)return;
    const completed=stroke,{kind,a}=completed;stroke=null;
    if(kind==='crop')transform({kind,a,b:point(e),color:'#000',width:1});
    if(!['select','crop','brush','eraser','clone','mask in','mask out'].includes(kind))drawStroke({...completed},point(e));
    if(kind==='select'){selection=ScreenshotEditor.prototype.bounds({a,b:point(e)});if(!selection.w||!selection.h)selection=null;}
    refresh();
  };
  canvas.onpointercancel=()=>{stroke=null;refresh();};
  const files=field('Open as layers','file'),batch=field('Batch apply current adjustments','file');
  for(const input of [files,batch]){input.accept='image/*';input.multiple=true;}
  const format=select('Export format',['png','jpeg','webp','gif']);
  async function output(image,name){
    let blob;
    if(format.value==='gif'){
      const gif=new CaptureGIF(image.width,image.height);gif.add(context(image).getImageData(0,0,image.width,image.height).data);blob=gif.blob();
    }else blob=await new Promise(resolve=>image.toBlob(resolve,'image/'+format.value,.95));
    if(blob?.type!=='image/'+format.value)throw Error('This encoder is unavailable. Choose PNG.');
    downloadCanvasFile(blob,name+'.'+format.value);
  }
  async function load(input){
    const tone=current().tone;
    try{
      for(const file of input.files){
        const bitmap=await createImageBitmap(file);
        try{
          if(input===batch){await output(toneImage(copy(bitmap),tone),file.name+'-processed');continue;}
          if(layers.length===1&&layers[0].name==='Empty'&&!undo.length){layers=[layer(copy(bitmap),file.name)];refresh();}
          else{
            const out=surface(canvas.width,canvas.height),scale=Math.min(1,out.width/bitmap.width,out.height/bitmap.height);
            context(out).drawImage(bitmap,0,0,bitmap.width*scale,bitmap.height*scale);add(out,file.name);
          }
        }finally{bitmap.close();}
      }
    }catch(e){msg.textContent=e.message;}finally{input.value='';}
  }
  files.onchange=()=>load(files);batch.onchange=()=>load(batch);
  function editText(){
    if(!current().caption)throw Error('Choose an untransformed text layer.');
    if(!label.value.trim())throw Error('Enter text.');
    const {a,b}=current().caption,base=surface(canvas.width,canvas.height);
    save();drawStroke({kind:'text',a,base},b);refresh();
  }
  function keyOut(){
    const image=current().image,mask=current().mask?copy(current().mask):copy(image),ctx=context(mask);
    const pixels=context(image).getImageData(0,0,image.width,image.height).data,data=ctx.getImageData(0,0,image.width,image.height);
    const rgb=color.value.slice(1).match(/../g).map(x=>parseInt(x,16));
    for(let i=0;i<pixels.length;i+=4){
      if(!current().mask)data.data[i+3]=255;
      if(Math.hypot(pixels[i]-rgb[0],pixels[i+1]-rgb[1],pixels[i+2]-rgb[2])<45)data.data[i+3]=0;
    }
    ctx.putImageData(data,0,0);change({mask});refresh();
  }
  function reorder(step){
    const next=index+step;if(!layers[next])return;
    save();layers=layers.slice();[layers[index],layers[next]]=[layers[next],layers[index]];index=next;refresh();
  }
  const side=el('aside',{children:[el('h3',{text:'Layers'}),layerList,bar(btn('Add',()=>add(surface(canvas.width,canvas.height),'Paint')),btn('Raise',()=>reorder(1)),btn('Lower',()=>reorder(-1)),btn('Remove',()=>{
    if(layers.length<2)return;
    save();layers=layers.filter((_,i)=>i!==index);index=Math.max(0,index-1);refresh();
  })),bar(group,btn('Toggle group',()=>{
    const target=current();if(!target.group)throw Error('Name a layer group first.');
    save();layers=layers.map(r=>r.group===target.group?{...r,visible:!target.visible}:r);refresh();
  })),bar(opacity,blend),bar(btn('Remove ink color from background',keyOut),btn('Clear mask',()=>{change({mask:null});refresh();})),
    el('h3',{text:'Adjustments'}),adjustments,bar(btn('Mono',()=>{change({tone:{...current().tone,Saturation:0}});refresh();}),btn('Reset',()=>{change({tone:{...defaults}});refresh();})),
    el('label',{text:'Batch export with current adjustments ',children:[batch]})]});
  body.append(bar(el('label',{text:'Open layers ',children:[files]}),btn('Undo',()=>travel(undo,redo)),btn('Redo',()=>travel(redo,undo)),format,
    btn('Export',async()=>{const image=surface(canvas.width,canvas.height);paint(image);await output(image,'composition');})),
    bar(tool,color,end,size,label,btn('Update text',editText),btn('Deselect',()=>{selection=null;render();}),width,height,btn('Resize',()=>transform({transform:'resize',width:Math.floor(+width.value),height:Math.floor(+height.value)})),
      ...['rotate','flip-horizontal','flip-vertical'].map(transformName=>btn(transformName,()=>transform({transform:transformName})))),
    el('div',{className:'art-workbench',children:[stage,side]}),msg);
  layers=[layer(surface(canvas.width,canvas.height),'Empty')];refresh();
}
