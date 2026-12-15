/* Local image history is opt-in. Never use the original for OCR, sharing or pinning. */
class CaptureStudio {
  constructor(work){
    this.work=work;
    const find=name=>work.find(name);
    const remember=find('keep-images');
    remember.checked=store.get('capture-keep',false);
    remember.onchange=async()=>{
      if(remember.checked&&!await confirmBox('Save up to eight original images, including information you later redact, in unencrypted local browser storage?','Keep originals')){
        remember.checked=false;return;
      }
      store.set('capture-keep',remember.checked);
      this.save();
    };
    const shortcut=find('shot-key');
    for(const letter of 'ABCDEFGHILMNOPQRSTUVXYZ')shortcut.add(new Option('Ctrl/⌘ Alt Shift '+letter,letter));
    shortcut.value=store.get('capture-shortcut','');
    shortcut.onchange=()=>{
      store.set('capture-shortcut',shortcut.value);
      store.set('capture-mode',find('mode').value);
    };
    find('mode').value=store.get('capture-mode','screen');
    find('mode').onchange=()=>store.set('capture-mode',find('mode').value);
    find('share-image').hidden=!nat&&!navigator.share;
    find('ocr-output').hidden=true;
    this.serial=Promise.resolve();
  }
  async db(value){
    const db=await new Promise((resolve,reject)=>{
      const open=indexedDB.open('highhx-capture-local',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('originals');
      open.onsuccess=()=>resolve(open.result);
      open.onerror=()=>reject(open.error);
    });
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction('originals',value===undefined?'readonly':'readwrite');
        const entries=tx.objectStore('originals');
        const req=value===undefined?entries.get('recent'):entries.put(value,'recent');
        tx.oncomplete=()=>resolve(req.result);
        tx.onabort=()=>reject(tx.error);
      });
    }finally{db.close();}
  }
  save(){
    const values=this.work.find('keep-images').checked?this.work.history.slice():[];
    this.serial=this.serial.then(()=>this.db(values)).catch(error=>this.work.status('Could not update local images. '+error.message));
  }
  async restore(){
    if(!this.work.find('keep-images').checked)return;
    const history=await this.db();
    if(history&&!this.work.history.length){this.work.history=history;this.work.historyControls();}
  }
  async png(){
    const blob=await this.work.editor.blob();
    if(blob.size>22000000)throw Error('Reduce the image below 22 MB first.');
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }
  async ocr(){
    const work=this.work,button=work.find('ocr'),output=work.find('ocr-output');
    button.disabled=true;output.hidden=true;output.value='';
    work.status('Reading the edited screenshot with Apple Vision…');
    try{
      const {text}=await work.request('ocr',{png:await this.png()});
      output.hidden=!text;output.value=text;
      work.status(text?'Text recognized locally.':'No readable text found.');
    }finally{button.disabled=false;}
  }
  async share(){
    if(nat){post({type:'shareScreenshot',png:await this.png()});return;}
    const files=[new File([await this.work.editor.blob()],'screenshot.png',{type:'image/png'})];
    if(!navigator.canShare?.({files}))throw Error('Image sharing is unavailable. Use Save image.');
    await navigator.share({files});
  }
  async pin(){
    if(nat){post({type:'pinScreenshot',png:await this.png()});return;}
    this.preview(true);
  }
  preview(pinned=false){
    const source=this.work.editor.canvas;
    document.querySelector(pinned?'#hh-pin':'#hh-preview')?.remove();
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,(pinned?900:340)/source.width,700/source.height);
    canvas.width=Math.max(1,Math.round(source.width*scale));canvas.height=Math.max(1,Math.round(source.height*scale));
    canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
    const node=highhElement('aside',{className:'hh-image-float',attrs:{id:pinned?'hh-pin':'hh-preview','aria-label':pinned?'Pinned screenshot':'Screenshot preview'}});
    node.append(canvas,highhButton('Close',()=>node.remove()));
    document.body.append(node);
    if(!pinned){
      node.append(highhButton('Pin',()=>this.work.action(()=>this.pin())));
      setTimeout(()=>node.remove(),4500);
    }else{
      canvas.onpointerdown=e=>{
        const rect=node.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
        canvas.setPointerCapture(e.pointerId);
        canvas.onpointermove=event=>{
          node.style.inset='auto';
          node.style.left=Math.max(0,Math.min(innerWidth-node.offsetWidth,event.clientX-x))+'px';
          node.style.top=Math.max(0,Math.min(innerHeight-node.offsetHeight,event.clientY-y))+'px';
        };
        canvas.onlostpointercapture=()=>{canvas.onpointermove=null;};
      };
    }
  }
  async append(blob){
    const first=this.work.editor.canvas,second=await createImageBitmap(blob);
    try{
      if(first.width!==second.width||first.height<second.height||second.height<64)
        throw Error('Capture the same width and height, scrolling down less than one screen.');
      const w=first.width,h=second.height;
      if(w*h>40000000)throw Error('Use smaller screenshots for stitching.');
      const strip=document.createElement('canvas');
      strip.width=80;strip.height=h;
      const ctx=strip.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(first,0,first.height-h,w,h,0,0,80,h);
      const a=ctx.getImageData(0,0,80,h).data;
      ctx.drawImage(second,0,0,80,h);
      const b=ctx.getImageData(0,0,80,h).data;
      let best=Infinity,shift=0;
      for(let dy=0;dy<h*.85;dy++){
        let diff=0;
        for(let i=0;i<24;i++){
          const y=Math.floor((h-dy)*(i+1)/25);
          for(let x=4;x<76;x+=4){
            const k=(y*80+x)*4;
            diff+=Math.abs(a[k+dy*320+1]-b[k+1]);
          }
        }
        if(diff<best){best=diff;shift=dy;}
      }
      if(!shift||best/(24*18)>7)throw Error('No clear overlap. Use a static page without a sticky header and leave at least 15% overlap.');
      const out=document.createElement('canvas');
      if(w*(first.height+shift)>40000000||first.height+shift>16384)throw Error('Stitched image exceeds the editor limit.');
      out.width=w;out.height=first.height+shift;
      const paint=out.getContext('2d');
      paint.drawImage(first,0,0);
      paint.drawImage(second,0,h-shift,w,shift,0,first.height,w,shift);
      return await new Promise((resolve,reject)=>out.toBlob(value=>value?resolve(value):reject(Error('Stitch failed.'))));
    }finally{second.close();}
  }
}
