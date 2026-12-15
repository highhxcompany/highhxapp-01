class ScreenRecording {
  constructor(work){
    this.work=work;this.streams=[];this.chunks=[];this.bytes=0;this.timer=null;
    this.startedAt=null;this.elapsed=0;this.finalizing=false;this.blob=null;this.selection=null;this.canvasFrame=null;
  }
  get active(){return Boolean(this.recorder&&this.recorder.state!=='inactive');}
  get prepared(){return Boolean(this.sources);}
  async prepare(mode,options){
    if(!navigator.mediaDevices?.getDisplayMedia||typeof MediaRecorder==='undefined'){
      throw new Error('Browser screen capture is unavailable here. On macOS, use the native recording option.');
    }
    const screen=await navigator.mediaDevices.getDisplayMedia({
      video:{displaySurface:mode==='window'?'window':'monitor'},
      audio:options.system,
      systemAudio:options.system?'include':'exclude'
    });
    this.streams.push(screen);
    const track=screen.getVideoTracks()[0];
    const surface=track.getSettings().displaySurface;
    if((mode==='window'&&surface&&surface!=='window')||(mode==='screen'&&surface&&surface!=='monitor')){
      this.cancel();throw new Error('Select the requested display or window in the system picker.');
    }
    track.addEventListener('ended',()=>{
      if(this.active)this.stop();
      else if(this.prepared){this.cancel();this.work.status('Screen sharing ended.');}
    },{once:true});
    try{
      if(options.microphone){
        const microphone=await navigator.mediaDevices.getUserMedia({audio:true});
        this.streams.push(microphone);
      }
      if(options.webcam){
        const webcam=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640}},audio:false});
        this.streams.push(webcam);
        this.camera=projectNode('video');
        this.camera.muted=true;this.camera.playsInline=true;this.camera.srcObject=webcam;
        await this.camera.play();
      }
      if(track.readyState==='ended')throw Error('Screen sharing ended before recording.');
      this.options=options;this.sources=screen;
      if(mode==='region'){
        await this.region(screen);
      }else if(this.camera){
        const video=this.regionVideo=projectNode('video');
        video.muted=true;video.playsInline=true;video.srcObject=screen;
        await video.play();
        this.selection={x:0,y:0,w:video.videoWidth,h:video.videoHeight};
        await this.cropped();
      }else{
        await this.record(screen.getVideoTracks()[0]);
      }
      if(options.system&&!screen.getAudioTracks().length)this.work.status('This source did not provide system audio. Stop and choose another source if audio is required.');
    }catch(error){this.cancel();throw error;}
  }
  async region(screen){
    const stage=this.work.find('region');
    stage.hidden=false;
    const video=this.regionVideo=projectNode('video');
    video.muted=true;video.playsInline=true;video.srcObject=screen;
    const canvas=projectNode('canvas',null,'capture-region-canvas');
    stage.replaceChildren(video,canvas);
    await video.play();
    if(!video.videoWidth)throw new Error('The capture source did not report its dimensions.');
    canvas.width=video.videoWidth;canvas.height=video.videoHeight;
    const selection=canvas.getContext('2d');
    const point=event=>{
      const rect=canvas.getBoundingClientRect();
      return {x:Math.max(0,Math.min(canvas.width,(event.clientX-rect.left)*canvas.width/rect.width)),
        y:Math.max(0,Math.min(canvas.height,(event.clientY-rect.top)*canvas.height/rect.height))};
    };
    const paint=()=>{
      selection.clearRect(0,0,canvas.width,canvas.height);
      if(!this.selection)return;
      const {x,y,w,h}=this.selection;
      selection.fillStyle='rgba(15,23,42,.42)';selection.fillRect(0,0,canvas.width,canvas.height);selection.clearRect(x,y,w,h);
      selection.strokeStyle='#fff';selection.lineWidth=3;selection.strokeRect(x,y,w,h);
    };
    let start=null;
    canvas.onpointerdown=event=>{start=point(event);canvas.setPointerCapture(event.pointerId);};
    canvas.onpointermove=event=>{
      if(!start)return;
      const end=point(event);
      this.selection={x:Math.round(Math.min(start.x,end.x)),y:Math.round(Math.min(start.y,end.y)),
        w:Math.round(Math.abs(start.x-end.x)),h:Math.round(Math.abs(start.y-end.y))};
      paint();this.work.controls();
    };
    canvas.onpointerup=()=>{start=null;};
    canvas.onpointercancel=()=>{start=null;};
    this.work.status('Drag across the preview to select a region, then start the recording.');
    this.work.controls();
  }
  async cropped(){
    if(!this.regionVideo||!this.selection||this.selection.w<16||this.selection.h<16)throw new Error('Select a region at least 16 pixels wide and tall.');
    const source=this.regionVideo,region={...this.selection},canvas=projectNode('canvas');
    if(!canvas.captureStream)throw new Error('This browser cannot record the selected region.');
    const scale=Math.min(1,1920/region.w,1080/region.h);
    canvas.width=Math.max(2,Math.round(region.w*scale/2)*2);
    canvas.height=Math.max(2,Math.round(region.h*scale/2)*2);
    const paint=canvas.getContext('2d',{alpha:false});
    const draw=()=>{
      paint.drawImage(source,region.x,region.y,region.w,region.h,0,0,canvas.width,canvas.height);
      if(this.camera){
        const width=Math.round(canvas.width*.23),height=Math.min(canvas.height*.4,width*this.camera.videoHeight/this.camera.videoWidth);
        paint.drawImage(this.camera,canvas.width-width-canvas.width*.02,canvas.height-height-canvas.height*.03,width,height);
      }
      if(!this.camera&&source.requestVideoFrameCallback)this.canvasFrame=source.requestVideoFrameCallback(draw);
    };
    draw();
    if(this.camera||!source.requestVideoFrameCallback)this.paintInterval=setInterval(draw,1000/25);
    const stream=canvas.captureStream(25);this.streams.push(stream);
    await this.record(stream.getVideoTracks()[0]);
  }
  async record(video){
    this.chunks=[];this.bytes=0;this.elapsed=0;this.startedAt=null;
    const inputs=this.streams.filter(stream=>stream.getAudioTracks().length);
    let audio=[];
    if(inputs.length>1){
      const context=this.audio=new AudioContext(),target=context.createMediaStreamDestination();
      for(const stream of inputs)context.createMediaStreamSource(stream).connect(target);
      await context.resume();this.streams.push(target.stream);audio=target.stream.getAudioTracks();
    }else if(inputs.length)audio=inputs[0].getAudioTracks();
    const media=new MediaStream([video,...audio]);
    const mime=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/mp4','video/webm']
      .find(type=>MediaRecorder.isTypeSupported(type));
    const recorder=this.recorder=new MediaRecorder(media,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:Number(this.work.find('bitrate').value)*1000000});
    recorder.ondataavailable=event=>{
      if(!event.data.size)return;
      this.bytes+=event.data.size;this.chunks.push(event.data);
      if(this.bytes>400*1024*1024&&this.active){this.work.status('Recording reached the size limit.');this.stop();}
    };
    recorder.onstop=()=>{
      clearInterval(this.timer);this.finalizing=false;
      this.blob=new Blob(this.chunks,{type:recorder.mimeType||this.chunks[0]?.type||'video/webm'});
      const gif=this.gif;
      this.chunks=[];this.release();
      if(gif?.frames)downloadCanvasFile(gif.blob(),'recording.gif');
      if(this.blob.size)this.work.videoResult(this.blob);
      this.work.controls();
    };
    recorder.onerror=event=>{this.work.status(event.error?.message||'Recording failed.');this.stop();};
    if(this.options.gif){
      const preview=this.gifPreview=projectNode('video');
      preview.muted=true;preview.playsInline=true;preview.srcObject=media;
      await preview.play();
      const canvas=projectNode('canvas'),scale=Math.min(1,640/preview.videoWidth,480/preview.videoHeight);
      canvas.width=Math.max(1,Math.round(preview.videoWidth*scale));
      canvas.height=Math.max(1,Math.round(preview.videoHeight*scale));
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      const gif=this.gif=new CaptureGIF(canvas.width,canvas.height);
      this.gifTimer=setInterval(()=>{
        if(recorder.state!=='recording')return;
        ctx.drawImage(preview,0,0,canvas.width,canvas.height);
        gif.add(ctx.getImageData(0,0,canvas.width,canvas.height).data);
        if(gif.frames>=200)this.stop();
      },100);
    }
    recorder.start(1000);
    this.startedAt=performance.now();
    this.timer=setInterval(()=>this.updateClock(),250);
    this.work.status('Recording.');this.updateClock();this.work.controls();
  }
  updateClock(){
    const seconds=Math.floor((this.elapsed+(this.startedAt===null?0:performance.now()-this.startedAt))/1000);
    this.work.find('duration').textContent=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
  }
  pause(){
    if(this.recorder?.state!=='recording')return;
    this.recorder.pause();this.elapsed+=performance.now()-this.startedAt;this.startedAt=null;
    this.work.status('Recording paused.');this.updateClock();this.work.controls();
  }
  resume(){
    if(this.recorder?.state!=='paused')return;
    this.recorder.resume();this.startedAt=performance.now();
    this.work.status('Recording resumed.');this.work.controls();
  }
  stop(){
    if(!this.active)return;
    if(this.startedAt!==null){this.elapsed+=performance.now()-this.startedAt;this.startedAt=null;}
    this.updateClock();this.finalizing=true;this.recorder.stop();this.work.status('Finalizing recording…');
  }
  release(){
    clearInterval(this.gifTimer);
    if(this.gifPreview)this.gifPreview.srcObject=null;
    this.gifPreview=null;this.gif=null;
    if(this.canvasFrame!==null)this.regionVideo?.cancelVideoFrameCallback?.(this.canvasFrame);
    clearInterval(this.paintInterval);this.canvasFrame=null;
    for(const stream of this.streams)for(const track of stream.getTracks())track.stop();
    this.streams=[];
    if(this.camera)this.camera.srcObject=null;
    this.camera=null;
    if(this.regionVideo)this.regionVideo.srcObject=null;
    this.audio?.close().catch(error=>this.work.status(error.message));this.audio=null;
    this.sources=null;this.regionVideo=null;this.selection=null;
    const stage=this.work.find('region');stage.hidden=true;stage.replaceChildren();
  }
  cancel(){this.release();this.work.controls();}
}
