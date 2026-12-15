/* GIF89a, fixed 3/3/2 RGB palette. Reset before LZW reaches 10 bits. */
class CaptureGIF {
  constructor(width,height){
    this.width=width;this.height=height;this.frames=0;
    const head=[71,73,70,56,57,97,width&255,width>>8,height&255,height>>8,247,0,0];
    for(let i=0;i<256;i++)head.push(Math.round((i>>5)*255/7),Math.round(((i>>2)&7)*255/7),(i&3)*85);
    head.push(33,255,11,...Array.from('NETSCAPE2.0',x=>x.charCodeAt(0)),3,1,0,0,0);
    this.parts=[Uint8Array.from(head)];
  }
  add(pixels){
    const w=this.width,h=this.height;
    const frame=[33,249,4,4,10,0,0,0,44,0,0,0,0,w&255,w>>8,h&255,h>>8,0,8];
    const bytes=new Uint8Array(Math.ceil(w*h*1.2)+64);
    let bits=0,pending=0,offset=0;
    const emit=code=>{
      pending|=code<<bits;bits+=9;
      while(bits>=8){bytes[offset++]=pending&255;pending>>>=8;bits-=8;}
    };
    let prefix=-1,next=258;
    const table=new Map();
    emit(256);
    for(let i=0;i<pixels.length;i+=4){
      const value=(pixels[i]&224)|((pixels[i+1]>>3)&28)|(pixels[i+2]>>6);
      if(prefix===-1){prefix=value;continue;}
      const key=(prefix<<8)|value;
      const match=table.get(key);
      if(match!==undefined){prefix=match;continue;}
      emit(prefix);
      if(next<510)table.set(key,next++);
      else{emit(256);table.clear();next=258;}
      prefix=value;
    }
    emit(prefix);emit(257);
    if(bits)bytes[offset++]=pending&255;
    const block=new Uint8Array(frame.length+offset+Math.ceil(offset/255)+1);
    block.set(frame);let pos=frame.length;
    for(let i=0;i<offset;i+=255){
      const count=Math.min(255,offset-i);
      block[pos++]=count;block.set(bytes.subarray(i,i+count),pos);pos+=count;
    }
    this.parts.push(block);this.frames++;
  }
  blob(){
    if(!this.frames)throw Error('No video frames captured.');
    return new Blob([...this.parts,Uint8Array.of(59)],{type:'image/gif'});
  }
}

async function exportRecording(work,gif){
  if(!work.video||work.busy||work.recording.prepared)return;
  const from=work.find('trim-start').valueAsNumber,to=work.find('trim-end').valueAsNumber;
  if(!(from>=0&&to>from&&Number.isFinite(to)))throw Error('Choose a start and a later end in seconds.');
  if(gif&&to-from>20)throw Error('Select up to 20 seconds for a GIF.');
  const source=document.createElement('video');
  source.playsInline=true;
  const cancel=work.find('cancel-export');
  const progress=work.find('export-progress');
  work.busy=true;work.controls();cancel.hidden=progress.hidden=false;
  progress.max=to-from;progress.value=0;
  const waitFor=event=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>finish(Error('Video decoding timed out.')),15000);
    function finish(error){
      clearTimeout(timer);source['on'+event]=null;source.onerror=null;
      error?reject(error):resolve();
    }
    source['on'+event]=()=>finish();
    source.onerror=()=>finish(Error('Cannot decode this recording in this browser.'));
    cancel.onclick=()=>finish(Error('Export cancelled.'));
  });
  let recorder,stream,audio,mix,interval;
  try{
    work.find('video').pause();
    work.status('Preparing clip…');
    const ready=waitFor('loadeddata');
    source.src=work.url;await ready;
    if(from>=source.duration||to>source.duration+.15)throw Error('The requested range extends beyond the recording.');
    if(from>0){
      const seek=waitFor('seeked');source.currentTime=from;await seek;
      if(Math.abs(source.currentTime-from)>.2)throw Error('The recording cannot seek to this start time.');
    }
    const canvas=document.createElement('canvas');
    const scale=gif?Math.min(1,640/source.videoWidth,480/source.videoHeight):1;
    canvas.width=Math.max(1,Math.round(source.videoWidth*scale));
    canvas.height=Math.max(1,Math.round(source.videoHeight*scale));
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:gif});
    let encoder,done,chunks=[],failure,bytes=0;
    if(gif){
      source.muted=true;
      encoder=new CaptureGIF(canvas.width,canvas.height);
    }else{
      stream=canvas.captureStream(30);
      audio=new AudioContext();
      const input=audio.createMediaElementSource(source);
      mix=audio.createMediaStreamDestination();input.connect(mix);
      await audio.resume();
      stream.addTrack(mix.stream.getAudioTracks()[0]);
      recorder=new MediaRecorder(stream,{videoBitsPerSecond:Number(work.find('bitrate').value)*1000000});
      done=new Promise(resolve=>recorder.onstop=resolve);
      recorder.ondataavailable=event=>{
        bytes+=event.data.size;
        if(bytes>400*1024*1024)failure=Error('Clip exceeds 400 MB.');
        else chunks.push(event.data);
      };
      recorder.onerror=()=>{failure=Error('Encoding failed.');};
    }
    work.status('Exporting in real time. Keep this tab visible.');
    await source.play();
    recorder?.start(1000);
    await new Promise((resolve,reject)=>{
      let last=-1,start=performance.now();
      cancel.onclick=()=>reject(Error('Export cancelled.'));
      interval=setInterval(()=>{
        try{
          if(failure)throw failure;
          if(document.hidden)throw Error('Export interrupted because the tab was hidden.');
          if(performance.now()-start>1000*(to-from+12))throw Error('Playback stalled.');
          const elapsed=source.currentTime-from;
          if(elapsed>=to-from||source.ended){resolve();return;}
          if(!gif||Math.floor(elapsed*10)>last){
            ctx.drawImage(source,0,0,canvas.width,canvas.height);
            if(gif)encoder.add(ctx.getImageData(0,0,canvas.width,canvas.height).data);
            last=Math.floor(elapsed*10);
          }
          progress.value=Math.max(0,elapsed);
        }catch(error){reject(error);}
      },25);
    });
    clearInterval(interval);source.pause();
    if(recorder){
      recorder.stop();await done;
      if(failure)throw failure;
      if(!bytes)throw Error('No video data encoded.');
      downloadCanvasFile(new Blob(chunks,{type:recorder.mimeType}),recorder.mimeType.includes('mp4')?'clip.mp4':'clip.webm');
    }else downloadCanvasFile(encoder.blob(),'clip.gif');
    work.status('Clip exported. The original recording is unchanged.');
  }finally{
    clearInterval(interval);source.pause();source.removeAttribute('src');source.load();
    if(recorder&&recorder.state!=='inactive')recorder.stop();
    for(const track of stream?.getTracks()||[])track.stop();
    for(const track of mix?.stream.getTracks()||[])track.stop();
    audio?.close().catch(()=>{});
    cancel.hidden=progress.hidden=true;cancel.onclick=null;work.busy=false;work.controls();
  }
}
