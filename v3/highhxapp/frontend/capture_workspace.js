class CaptureWorkbench {
  constructor(dialog){
    this.dialog=dialog;this.busy=false;this.native=false;this.video=null;this.url=null;
    this.editor=new ScreenshotEditor(this.find('image'),Object.fromEntries(['tool','color','width','text'].map(key=>[key,this.find(key)])),()=>this.controls());
    this.recording=new ScreenRecording(this);
    this.history=[];this.studio=new CaptureStudio(this);
    const bitrate=this.find('bitrate');
    bitrate.value=store.get('recording-bitrate','4');
    if(!bitrate.value)bitrate.value='4';
    bitrate.onchange=()=>store.set('recording-bitrate',bitrate.value);
    this.find('adjustments').hidden=!('filter' in this.editor.ctx);
  }
  find(action){return this.dialog.querySelector('[data-'+action+']');}
  request(action,params={}){return api('/api/capture_workspace',{action,...params});}
  status(message){this.find('status').textContent=message;}
  async action(work){
    try{await work();}
    catch(error){this.status(error.message);}
    finally{this.controls();}
  }
  async init(){
    const available=await this.request('available');
    this.native=available.native;
    this.find('ocr').hidden=!available.ocr;
    await this.studio.restore();
    this.controls();
  }
  controls(){
    if(!this.recording)return;
    const r=this.recording,isRecording=r.active;
    for(const name of ['shot','open-image','record','native-video'])this.find(name).disabled=this.busy||isRecording||r.prepared;
    this.find('shot').disabled||=!this.native&&!navigator.mediaDevices?.getDisplayMedia;
    this.find('record').disabled||=!navigator.mediaDevices?.getDisplayMedia||typeof MediaRecorder==='undefined';
    this.find('native-video').hidden=!this.native;
    this.find('record-gif').disabled=this.find('record').disabled;
    this.find('webcam').closest('label').hidden=!navigator.mediaDevices?.getDisplayMedia;
    this.find('native-options').hidden=!this.native;
    this.find('region-start').disabled=!(r.selection?.w>=16&&r.selection?.h>=16)||isRecording;
    this.find('region-start').hidden=!r.regionVideo||isRecording;
    this.find('cancel-region').hidden=!r.regionVideo||isRecording;
    this.find('pause').disabled=r.recorder?.state!=='recording';
    this.find('resume').disabled=r.recorder?.state!=='paused';
    this.find('stop').disabled=!isRecording;
    this.find('undo').disabled=!this.editor.steps.length;this.find('redo').disabled=!this.editor.redoSteps.length;
    this.find('save-image').disabled=!this.editor.image;
    for(const name of ['ocr','pin-image','share-image','adjust','rotate-image','flip-horizontal','flip-vertical','resize-image'])this.find(name).disabled=!this.editor.image;
    this.find('image-size').textContent=this.editor.image?this.editor.canvas.width+' × '+this.editor.canvas.height:'';
    this.find('copy-image').disabled=!this.editor.image||!navigator.clipboard?.write||typeof ClipboardItem==='undefined';
    this.find('attach-image').disabled=!this.editor.image||!cur||view!=='note';
    this.find('save-video').disabled=!this.video;
    this.find('clips').hidden=!this.video;
    this.find('trim').disabled=this.find('gif').disabled=this.busy||r.prepared;
    this.find('trim').hidden=!HTMLCanvasElement.prototype.captureStream||typeof MediaRecorder==='undefined'||typeof AudioContext==='undefined';
    this.find('webcam').disabled=!navigator.mediaDevices?.getUserMedia||!HTMLCanvasElement.prototype.captureStream||r.prepared||this.busy;
    this.find('attach-video').disabled=!this.video||!cur||view!=='note';
    this.find('image').hidden=!this.editor.image;
  }
  confirmCapture(message){
    if(this.busy||this.recording.active||this.recording.prepared)return false;
    return confirm(message);
  }
  async nativeCapture(video){
    const kind=this.find('mode').value;
    const mic=video&&this.find('microphone').checked,system=video&&this.find('system').checked;
    if(!this.confirmCapture((video?'Record':'Capture')+' the selected '+kind+(mic?' with microphone audio':'')+(system?' and system audio':'')+'?'))return;
    const duration=Number(this.find('native-duration').value);
    this.busy=true;this.controls();
    this.status(video?'Waiting for the macOS recording…':'Waiting for the macOS screenshot…');
    let key;
    try{
      if(!video)await this.waitForScreenshot();
      const result=await this.request('capture',{mode:kind,video,duration,microphone:mic,system,confirmed:true});
      key=result.key;
      const response=await fetch('/api/capture_file?key='+encodeURIComponent(key));
      if(!response.ok)throw new Error('Could not retrieve the completed capture.');
      const blob=await response.blob();
      if(video)this.videoResult(new Blob([blob],{type:'video/quicktime'}));
      else await this.captureFrame(blob);
    }finally{
      this.busy=false;
      if(key)await this.request('release',{key});
    }
  }
  async screenshot(){
    if(this.native){await this.nativeCapture(false);return;}
    const mode=this.find('mode').value;
    if(!this.confirmCapture('Take one screenshot of a display or window you choose?'))return;
    this.busy=true;this.controls();
    let stream;
    try{
      stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:mode==='window'?'window':'monitor'},audio:false});
      const video=projectNode('video');
      video.muted=true;video.playsInline=true;video.srcObject=stream;
      await video.play();
      const surface=stream.getVideoTracks()[0].getSettings().displaySurface;
      if((mode==='window'&&surface&&surface!=='window')||(mode==='screen'&&surface&&surface!=='monitor'))throw new Error('Choose the requested display or window in the system picker.');
      await this.waitForScreenshot();
      if(!stream.active)throw new Error('Screen sharing ended before the screenshot.');
      const snapshot=projectNode('canvas');
      snapshot.width=video.videoWidth;snapshot.height=video.videoHeight;
      snapshot.getContext('2d').drawImage(video,0,0);
      const blob=await new Promise(resolve=>snapshot.toBlob(resolve,'image/png'));
      if(!blob)throw new Error('The browser could not encode the screenshot.');
      await this.captureFrame(blob);
      if(mode==='region'){this.find('tool').value='crop';this.status('Drag over the screenshot to keep the selected region.');}
    }finally{
      this.busy=false;
      if(stream)for(const track of stream.getTracks())track.stop();
    }
  }
  async waitForScreenshot(){
    for(let seconds=Number(this.find('shot-delay').value);seconds>0;seconds--){
      this.status('Screenshot in '+seconds+'…');
      await new Promise(resolve=>setTimeout(resolve,1000));
    }
  }
  async resizeImage(){
    const canvas=this.editor.canvas;
    workspaceForm('capture-resize','Resize image',[['width','Width in pixels','number'],['height','Height in pixels','number']],
      async fields=>this.editor.transform({transform:'resize',width:Number(fields.width),height:Number(fields.height)}),
      {width:canvas.width,height:canvas.height});
  }
  async exportImage(){
    const blob=await this.editor.blob(this.find('image-format').value);
    const type=blob.type==='image/jpeg'?'jpg':blob.type==='image/webp'?'webp':'png';
    downloadCanvasFile(blob,'screenshot.'+type);
  }
  async captureFrame(blob){
    if(this.find('scroll').checked&&this.editor.image)blob=await this.studio.append(blob);
    await this.image(blob);
    this.studio.preview();
  }
  async image(blob,remember=true){
    this.find('ocr-output').hidden=true;
    this.find('ocr-output').value='';
    await this.editor.load(blob);
    if(remember){
      this.history.unshift({blob,at:new Date().toLocaleTimeString()});
      while(this.history.length>8||this.history.reduce((sum,e)=>sum+e.blob.size,0)>64*1024**2)this.history.pop();
      this.historyControls();
      if(this.find('keep-images').checked)this.studio.save();
    }
    this.status('Screenshot ready. Choose a tool, then drag on the image.');
  }
  historyControls(){
    const box=this.find('history');
    box.hidden=!this.history.length;
    box.replaceChildren(highhElement('span',{text:'Recent originals'}),
      ...this.history.map(entry=>highhButton(entry.at,()=>this.action(async()=>{
        if(this.editor.steps.length&&!await confirmBox('Discard current edits and reopen the original?','Reopen',true))return;
        await this.image(entry.blob,false);
      }))),highhButton('Clear history',()=>{this.history=[];this.historyControls();this.studio.save();}));
  }
  async record(gif=false){
    const webcam=this.find('webcam').checked;
    const system=!gif&&this.find('system').checked,microphone=!gif&&this.find('microphone').checked;
    if(!this.confirmCapture('Share a display or window for recording'+(webcam?' with webcam overlay':'')+(microphone?' with microphone audio':'')+(system?' and system audio':'')+'?'))return;
    this.busy=true;this.controls();
    try{await this.recording.prepare(this.find('mode').value,{system,microphone,webcam,gif});}
    finally{this.busy=false;}
  }
  videoResult(blob){
    if(this.url)URL.revokeObjectURL(this.url);
    this.video=blob;this.url=URL.createObjectURL(blob);
    const preview=this.find('video');
    this.find('trim-start').value='0';
    this.find('trim-end').value='';
    preview.onloadedmetadata=()=>{
      if(Number.isFinite(preview.duration))this.find('trim-end').value=preview.duration.toFixed(2);
    };
    preview.src=this.url;preview.hidden=false;
    this.status('Recording ready to save or attach.');
  }
  async attach(blob,name){
    if(!cur||view!=='note')throw new Error('Open a note before attaching a capture.');
    const target=cur,uploadResult=await upload(new File([blob],name,{type:blob.type}),progress=>this.status(`Attaching… ${Math.round(progress*100)}%`));
    if(cur!==target||view!=='note')throw new Error('The active note changed during attachment. The capture remains in the vault assets folder.');
    insertAtt({t:'att',name:uploadResult.name,display:uploadResult.display||name,kind:uploadResult.kind||kindOf(uploadResult.name)});
    await flush();this.status('Capture attached to the note.');
  }
  videoName(){
    return 'recording.'+(this.video.type.includes('quicktime')?'mov':this.video.type.includes('mp4')?'mp4':'webm');
  }
  copy(){
    if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')throw new Error('Image clipboard access is unavailable.');
    return navigator.clipboard.write([new ClipboardItem({'image/png':this.editor.blob()})]).then(()=>this.status('Screenshot copied.'));
  }
  close(dismiss){
    if(this.busy||this.recording.active||this.recording.finalizing){this.status('Wait for capture to finish, or stop recording.');return;}
    if((this.editor.image||this.video)&&!confirm('Close the capture workspace? Exported files and note attachments are kept.'))return;
    document.querySelector('#hh-preview')?.remove();
    this.recording.cancel();this.editor.close();
    if(this.url)URL.revokeObjectURL(this.url);
    dismiss();$('#fCapture').focus();
  }
}

async function openCaptureWorkspace(){
  if($('#capture-workspace')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('capture-workspace',`
    <header class="knowledge-head"><h2>Screen capture</h2><button class="btn sm" data-close>Close</button></header>
    <div class="project-toolbar"><label>Capture area <select data-mode><option value="screen">Display</option><option value="window">Window</option><option value="region">Region</option></select></label>
      <button class="btn sm" data-shot>Take screenshot</button><label>Screenshot delay <select data-shot-delay><option value="0">None</option><option value="3">3 seconds</option><option value="5">5 seconds</option><option value="10">10 seconds</option></select></label><label>Open image <input type="file" data-open-image accept="image/png,image/jpeg,image/webp"></label>
      <label>Browser bitrate <select data-bitrate><option value="2">2 Mbps</option><option value="4">4 Mbps</option><option value="8">8 Mbps</option><option value="16">16 Mbps</option></select></label>
      <label><input type="checkbox" data-webcam> Webcam overlay (browser)</label>
      <button class="btn sm" data-record>Record in browser</button><button class="btn sm" data-record-gif>Record silent GIF · 20 s max</button><label><input type="checkbox" data-microphone> Microphone</label>
      <label><input type="checkbox" data-system> System audio, if supported</label></div>
    <div class="project-toolbar" data-native-options hidden><label>Native recording limit (seconds) <input data-native-duration type="number" min="1" max="120" value="15"></label>
      <button class="btn sm" data-native-video>Record with macOS</button></div>
    <div class="project-toolbar"><button class="btn pri" data-region-start hidden>Record selected region</button><button class="btn sm" data-cancel-region hidden>Cancel selection</button>
      <button class="btn sm" data-pause>Pause</button><button class="btn sm" data-resume>Resume</button><button class="btn sm" data-stop>Stop</button>
      <output aria-label="Recording duration" data-duration>0:00</output></div>
    <div data-region class="capture-region" hidden></div>
    <p data-status aria-live="polite"></p>
    <details><summary>Screenshot options</summary><div class="project-toolbar">
      <label><input type="checkbox" data-scroll> Stitch next screenshot below current image</label>
      <label><input type="checkbox" data-keep-images> Keep recent originals locally</label>
      <label>In-app screenshot shortcut <select data-shot-key><option value="">Off</option></select></label></div>
      <p>For scrolling captures, scroll down between shots and leave 15% overlap or more. Keep the same width. Avoid moving content and fixed headers.</p></details>
    <div class="project-toolbar" data-history hidden></div>
    <details open><summary>Image annotation</summary><div class="project-toolbar">
        <label>Tool <select data-tool><option value="arrow">Arrow</option><option value="rectangle">Rectangle</option><option value="circle">Circle</option>
          <option value="text">Text</option><option value="highlight">Highlight</option><option value="blur">Blur</option><option value="pixelate">Pixelate</option>
          <option value="redact">Solid redaction</option><option value="crop">Crop</option></select></label>
        <label>Color <input data-color type="color" value="#f04455"></label><label>Width <input data-width type="number" min="1" max="40" value="4"></label>
        <label>Text annotation <input data-text maxlength="400"></label>
        <button class="btn sm" data-undo>Undo</button><button class="btn sm" data-redo>Redo</button></div>
      <div class="project-toolbar"><button class="btn sm" data-rotate-image>Rotate clockwise</button>
        <button class="btn sm" data-flip-horizontal>Flip horizontally</button><button class="btn sm" data-flip-vertical>Flip vertically</button>
        <button class="btn sm" data-resize-image>Resize image</button><output data-image-size></output></div>
      <div class="project-toolbar" data-adjustments>
        <label>Exposure (EV) <input data-ev type="number" min="-3" max="3" step="0.1" value="0"></label>
        <label>Contrast % <input data-contrast type="number" min="0" max="300" value="100"></label>
        <label>Saturation % <input data-saturation type="number" min="0" max="300" value="100"></label>
        <button class="btn sm" data-adjust>Apply adjustments</button></div>
      <canvas data-image hidden aria-label="Screenshot annotation canvas"></canvas><div class="project-toolbar">
        <button class="btn sm" data-ocr hidden>Read text</button><button class="btn sm" data-pin-image>Pin screenshot</button>
        <button class="btn sm" data-share-image>Share image</button>
        <label>Export format <select data-image-format><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option></select></label><button class="btn sm" data-save-image>Save image</button><button class="btn sm" data-copy-image>Copy PNG</button><button class="btn sm" data-attach-image>Attach image to note</button></div>
    </details>
    <textarea data-ocr-output rows="6" readonly hidden aria-label="Recognized text"></textarea>
    <div class="project-toolbar" data-clips hidden>
      <label>Start (s) <input data-trim-start type="number" step=".01" min="0" value="0"></label>
      <label>End (s) <input data-trim-end type="number" step=".01" min="0"></label>
      <button class="btn sm" data-trim>Export trimmed video</button>
      <button class="btn sm" data-gif>Export GIF · up to 20 s</button>
      <progress data-export-progress hidden aria-label="Clip export"></progress>
      <button class="btn sm" data-cancel-export hidden>Cancel export</button></div>
    <video controls playsinline data-video hidden></video><div class="project-toolbar"><button class="btn sm" data-save-video>Save recording</button>
      <button class="btn sm" data-attach-video>Attach recording to note</button></div>`,'capture-dialog');
  const frame=dialog.querySelector('.dlg'),work=new CaptureWorkbench(dialog),dismiss=dialog.close;
  frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','Screen capture');
  dialog.close=()=>work.close(dismiss);
  const buttons={close:dialog.close,shot:()=>work.screenshot(),record:()=>work.record(),'record-gif':()=>work.record(true),'native-video':()=>work.nativeCapture(true),
    'region-start':()=>work.recording.cropped(),'cancel-region':()=>work.recording.cancel(),pause:()=>work.recording.pause(),
    resume:()=>work.recording.resume(),stop:()=>work.recording.stop(),undo:()=>work.editor.undo(),redo:()=>work.editor.redo(),
    adjust:()=>{
      const fields=['ev','contrast','saturation'].map(key=>work.find(key));
      if(fields.some(field=>!field.value||!field.reportValidity()))return;
      const [ev,contrast,saturation]=fields.map(field=>field.valueAsNumber);
      work.editor.transform({transform:'adjust',ev,contrast,saturation});
    },
    trim:()=>exportRecording(work,false),gif:()=>exportRecording(work,true),
    ocr:()=>work.studio.ocr(),'pin-image':()=>work.studio.pin(),'share-image':()=>work.studio.share(),
    'copy-image':()=>work.copy(),'save-image':()=>work.exportImage(),
    'rotate-image':()=>work.editor.transform({transform:'rotate'}),'resize-image':()=>work.resizeImage(),
    'flip-horizontal':()=>work.editor.transform({transform:'flip-horizontal'}),'flip-vertical':()=>work.editor.transform({transform:'flip-vertical'}),
    'attach-image':async()=>work.attach(await work.editor.blob(),'screenshot.png'),
    'save-video':()=>downloadCanvasFile(work.video,work.videoName()),'attach-video':()=>work.attach(work.video,work.videoName())};
  for(const [name,handler] of Object.entries(buttons))work.find(name).onclick=()=>work.action(handler);
  work.find('open-image').onchange=()=>work.action(async()=>{
    const file=work.find('open-image').files[0];if(file)await work.image(file);
    work.find('open-image').value='';
  });
  work.controls();
  await work.action(()=>work.init());
}
$('#fCapture').onclick=openCaptureWorkspace;
