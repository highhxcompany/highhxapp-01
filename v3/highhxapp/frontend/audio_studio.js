// Request self-framed AAC. Never label raw MPEG-4 packets as a playable .aac file.
const studioAACConfig={codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:1,bitrate:128000,aac:{format:'adts'}};
async function studioHardwareAAC(samples,rate){
  if(rate!==studioAACConfig.sampleRate)throw Error('AAC requires 48 kHz studio audio.');
  const frames=[];
  let failure;
  const encoder=new AudioEncoder({
    error:e=>{failure=e;},
    output:chunk=>{
      const frame=new Uint8Array(chunk.byteLength);
      chunk.copyTo(frame);
      if(frame[0]!==255||(frame[1]&246)!==240){failure=Error('The installed encoder does not support ADTS framing.');return;}
      frames.push(frame);
    }
  });
  try{
    encoder.configure(studioAACConfig);
    for(let offset=0;offset<samples.length;offset+=4096){
      if(failure)throw failure;
      const data=samples.subarray(offset,offset+4096);
      const packet=new AudioData({format:'f32',sampleRate:rate,numberOfChannels:1,numberOfFrames:data.length,
        timestamp:Math.round(offset*1e6/rate),data});
      try{encoder.encode(packet);}finally{packet.close();}
      while(encoder.encodeQueueSize>32&&!failure)await new Promise(resolve=>setTimeout(resolve,10));
    }
    await encoder.flush();
    if(failure)throw failure;
    if(!frames.length)throw Error('AAC encoder returned no audio.');
    return new Blob(frames,{type:'audio/aac'});
  }finally{if(encoder.state!=='closed')encoder.close();}
}
function studioWave(samples,rate){
  const buffer=new ArrayBuffer(44+samples.length*2),d=new DataView(buffer);
  const text=(i,s)=>[...s].forEach((c,k)=>d.setUint8(i+k,c.charCodeAt(0)));
  text(0,'RIFF');d.setUint32(4,buffer.byteLength-8,true);text(8,'WAVEfmt ');
  d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);
  d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);
  text(36,'data');d.setUint32(40,samples.length*2,true);
  samples.forEach((v,i)=>d.setInt16(44+i*2,Math.round(Math.min(1,Math.max(-1,v))*32767),true));
  return new Blob([buffer],{type:'audio/wav'});
}
let studioAACProbe;
function studioHasAAC(){
  if(!studioAACProbe)studioAACProbe=(async()=>{
    try{
      if(typeof AudioEncoder!=='function'||typeof AudioData!=='function'||!(await AudioEncoder.isConfigSupported(studioAACConfig)).supported)return false;
      return (await studioHardwareAAC(new Float32Array(4096),48000)).size>7;
    }catch{return false;}
  })();
  return studioAACProbe;
}
async function studioAAC(samples,rate,progress){
  if(await studioHasAAC()){
    try{return await studioHardwareAAC(samples,rate);}
    catch{studioAACProbe=Promise.resolve(false);}
  }
  return StudioAAC.encode(samples,rate,progress);
}
async function openAudioStudio(){
  if($('#audio-studio'))return;
  const {panel,body}=WorkspaceSupport.dialog('audio-studio','Audio studio');
  const el=highhElement,btn=highhButton,bar=(...children)=>el('div',{className:'project-toolbar',children});
  const field=(name,type='text',value='')=>el('input',{attrs:{placeholder:name,'aria-label':name,type,value}});
  const lab=(name,node)=>el('label',{text:name+' ',children:[node]});
  const mic=field('Microphone','checkbox'),system=field('System audio','checkbox'),bundle=field('Application bundle ID (optional)');
  mic.checked=true;
  const listen=field('Monitor with headphones','checkbox'),noise=field('Mic noise suppression','checkbox'),compress=field('Compressor','checkbox');
  const meter=el('meter',{attrs:{min:0,max:1,value:0,'aria-label':'Master peak'}});
  const waveform=el('canvas',{attrs:{width:880,height:150,'aria-label':'Recording waveform'}});waveform.style.width='100%';
  const status=el('p',{attrs:{role:'status'}}),history=el('div'),player=el('audio',{attrs:{controls:''}});
  const schedule=field('Schedule','datetime-local'),duration=field('Maximum seconds','number',300);
  const trimIn=field('Start seconds','number',0),trimOut=field('End seconds','number',0),normalize=field('Normalize','checkbox');
  const format=el('select',{attrs:{'aria-label':'Audio export format'}});format.add(new Option('WAV','wav'));
  const presets=el('select',{attrs:{'aria-label':'Mixer preset'}});
  for(const p of ['Flat','Voice','Music','Saved'])presets.add(new Option(p,p));
  const knobs={},strip=bar();
  let ctx,stream,processor,monitor,compression,systemGain,pending,systemPackets=0,queued=0,session=0,paused=false,recording=false;
  let chunks=[],count=0,current,url,timer,armed=false,frame,nodes={},takes=[];
  for(const [name,min,max,value] of [['Microphone',0,3,1],['System',0,3,1],['Bass',-18,18,0],['Mid',-18,18,0],['Treble',-18,18,0],['Master',0,2,1]]){
    const slider=knobs[name]=field(name,'range',value),out=el('output',{text:value});
    slider.min=min;slider.max=max;slider.step=.05;slider.value=value;
    slider.oninput=()=>{out.textContent=slider.value;if(nodes[name])nodes[name].gain.value=+slider.value;};
    strip.append(lab(name,slider),out);
  }
  presets.onchange=()=>{
    const values=({Voice:[1.2,.5,-4,3,2,.9],Music:[1,1,2,0,1,.9],Saved:store.get('studio-mix',null)})[presets.value]||[1,1,0,0,0,1];
    Object.values(knobs).forEach((slider,i)=>{slider.value=values[i];slider.oninput();});
  };
  const draw=samples=>{
    const c=waveform.getContext('2d');c.clearRect(0,0,880,150);c.fillStyle=getComputedStyle(status).color;
    const step=Math.max(1,Math.ceil(samples.length/880));
    for(let i=0;i<samples.length;i+=step){
      let peak=0;for(let k=i;k<Math.min(i+step,samples.length);k++)peak=Math.max(peak,Math.abs(samples[k]));
      c.fillRect(i/step,75-peak*72,1,Math.max(1,peak*144));
    }
  };
  const show=take=>{
    current=take;
    if(url)URL.revokeObjectURL(url);
    trimIn.value=0;trimOut.value=take.data.length/take.rate;draw(take.data);
    player.src=url=URL.createObjectURL(studioWave(take.data,take.rate));
  };
  const indicator=btn('Stop audio capture',()=>stop());indicator.id='studio-stop';
  const state=on=>{
    armed=on;
    for(const node of [mic,system,bundle,noise,compress,schedule,duration,start])node.disabled=on;
    pause.disabled=!recording;stopButton.disabled=!on;
    if(on)document.body.append(indicator);else indicator.remove();
  };
  function stop(reason='Stopped'){
    session++;clearTimeout(timer);cancelAnimationFrame(frame);
    pending?.reject(Error('Capture stopped.'));pending=null;
    if(nat&&system.checked)post({type:'studioAudio',action:'stop'});
    if(processor)processor.onaudioprocess=null;
    stream?.getTracks().forEach(track=>track.stop());stream=null;
    const rate=ctx?.sampleRate;
    ctx?.close();ctx=null;nodes={};monitor=null;processor=null;
    recording=paused=false;pause.textContent='Pause';state(false);meter.value=0;
    if(count&&!mic.checked&&system.checked&&!systemPackets){count=0;reason='No system audio samples received. Check permissions and the selected app.';}
    if(count){
      const data=new Float32Array(count);let offset=0;
      for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
      takes.unshift({data,rate,time:new Date().toLocaleTimeString()});takes.splice(4);
      while(takes.length>1&&takes.reduce((sum,t)=>sum+t.data.length,0)>32000000)takes.pop();
      show(takes[0]);history.replaceChildren(...takes.map(t=>btn(t.time+' · '+(t.data.length/rate).toFixed(1)+' s',()=>show(t))));
    }
    chunks=[];count=0;status.textContent=reason;
  }
  window.__studioAudio=event=>{
    if(!ctx||!system.checked)return;
    if(event.error){stop(event.error);return;}
    if(event.ready){pending?.resolve();pending=null;}
    if(!event.pcm||!recording||paused)return;
    systemPackets++;
    const floats=new Float32Array(Uint8Array.from(atob(event.pcm),c=>c.charCodeAt(0)).buffer);
    const block=ctx.createBuffer(1,floats.length,48000);block.copyToChannel(floats,0);
    const source=ctx.createBufferSource();source.buffer=block;source.connect(systemGain);
    queued=Math.max(ctx.currentTime+.015,queued);source.start(queued);queued+=block.duration;
  };
  async function begin(id){
    try{
      if(!panel.isConnected||session!==id)return;
      ctx=new AudioContext({sampleRate:48000});await ctx.resume();
      if(id!==session)return;
      const bus=ctx.createGain();nodes.Microphone=ctx.createGain();nodes.System=systemGain=ctx.createGain();
      nodes.Microphone.connect(bus);systemGain.connect(bus);let last=bus;
      for(const [key,type,hz] of [['Bass','lowshelf',180],['Mid','peaking',1400],['Treble','highshelf',5500]]){
        const eq=nodes[key]=ctx.createBiquadFilter();eq.type=type;eq.frequency.value=hz;last.connect(eq);last=eq;
      }
      if(compress.checked){compression=ctx.createDynamicsCompressor();last.connect(compression);last=compression;}
      const master=nodes.Master=ctx.createGain();last.connect(master);
      for(const knob of Object.values(knobs))knob.oninput();
      monitor=ctx.createGain();monitor.gain.value=listen.checked?1:0;master.connect(monitor);monitor.connect(ctx.destination);
      processor=ctx.createScriptProcessor(4096,1,1);master.connect(processor);processor.connect(ctx.destination);
      const max=Math.round(+duration.value*ctx.sampleRate);
      processor.onaudioprocess=e=>{
        if(!recording||paused)return;
        const raw=e.inputBuffer.getChannelData(0).slice(0,max-count);
        chunks.push(raw);count+=raw.length;
        let peak=0;for(const v of raw)peak=Math.max(peak,Math.abs(v));meter.value=peak;draw(raw);
        status.textContent='Recording · '+(count/ctx.sampleRate).toFixed(1)+' s'+
          (system.checked&&!systemPackets?' · Waiting for system audio samples':'');
        if(count>=max)stop('Duration reached');
      };
      indicator.textContent='Audio input active · Stop';
      if(mic.checked){
        const input=await navigator.mediaDevices.getUserMedia({audio:{noiseSuppression:noise.checked,autoGainControl:false,echoCancellation:false}});
        if(id!==session){input.getTracks().forEach(t=>t.stop());return;}
        stream=input;ctx.createMediaStreamSource(input).connect(nodes.Microphone);
        input.getAudioTracks()[0].onended=()=>stop('Microphone disconnected.');
      }
      if(system.checked){
        queued=0;systemPackets=0;
        await new Promise((resolve,reject)=>{pending={resolve,reject};post({type:'studioAudio',action:'start',bundle:bundle.value.trim()});});
      }
      if(id!==session)return;
      recording=true;state(true);indicator.textContent='Recording · Stop';
    }catch(e){if(id===session)stop(e.message);}
  }
  const start=btn('Record or schedule',async()=>{
    if(!mic.checked&&!system.checked){status.textContent='Choose an audio source.';return;}
    if(!(+duration.value>=1&&+duration.value<=600)){status.textContent='Choose 1–600 seconds.';return;}
    const delay=schedule.value?new Date(schedule.value).getTime()-Date.now():0;
    if(delay<0||delay>2147483647){status.textContent='Choose a future time within 24 days.';return;}
    if(!await confirmBox('Capture '+[mic.checked?'microphone':'',system.checked?bundle.value||'system sound':''].filter(Boolean).join(' and ')+' for up to '+duration.value+' seconds? Keep the studio open for permission prompts.','Continue'))return;
    if(!panel.isConnected||armed)return;
    const id=++session;state(true);indicator.textContent=delay?'Audio scheduled · Cancel':'Starting audio · Cancel';
    status.textContent=delay?'Scheduled for '+schedule.value:'Waiting for permission…';
    if(delay)timer=setTimeout(()=>begin(id),delay);else begin(id);
  });
  listen.onchange=()=>{if(monitor)monitor.gain.value=listen.checked?1:0;};
  const pause=btn('Pause',()=>{paused=!paused;pause.textContent=paused?'Resume':'Pause';indicator.textContent=paused?'Paused · Input active · Stop':'Recording · Stop';status.textContent=indicator.textContent;});
  const stopButton=btn('Stop',()=>stop());
  const exportButton=btn('Export selection',async()=>{
    if(!current){status.textContent='Record a take first.';return;}
    const {rate,data}=current,a=Math.round(+trimIn.value*rate),b=Math.round(+trimOut.value*rate);
    if(!(a>=0&&b>a&&b<=data.length)){status.textContent='Choose a valid time range.';return;}
    const part=data.slice(a,b);
    if(normalize.checked){
      let peak=0;for(const v of part)peak=Math.max(peak,Math.abs(v));
      if(peak)for(let i=0;i<part.length;i++)part[i]*=.98/peak;
    }
    const to=format.value;
    if(to==='aac'){
      exportButton.disabled=true;
      try{status.textContent='Encoding AAC…';const encoded=await studioAAC(part,rate,fraction=>{
        if(!panel.isConnected)throw Error('Export cancelled.');
        status.textContent='Encoding AAC · '+Math.round(fraction*100)+'%';
      });
      if(!panel.isConnected)return;
      downloadCanvasFile(encoded,'take.aac');status.textContent='AAC encoded.';}
      catch(e){status.textContent=e.message;}finally{exportButton.disabled=false;}
      return;
    }
    const wave=studioWave(part,rate);
    if(to==='wav'){downloadCanvasFile(wave,'take.wav');return;}
    exportButton.disabled=true;
    try{
      const r=await fetch('/api/conv_stage?name=take.wav',{method:'POST',headers:{'X-Notes':'1'},body:wave});
      const info=await r.json();if(!r.ok)throw Error(info.error);
      const out=await api('/api/conv_do',{id:info.id,to});
      status.textContent='Saved to '+out.folder;
    }catch(e){status.textContent=e.message;}finally{exportButton.disabled=false;}
  });
  body.append(bar(lab('Microphone',mic),...(nat?[lab('System sound',system),bundle]:[]),lab('Mic noise suppression',noise),lab('Compression',compress),lab('Monitor · headphones recommended',listen)),
    bar(presets,btn('Save mixer preset',()=>store.set('studio-mix',Object.values(knobs).map(k=>+k.value)))),strip,waveform,meter,status,
    bar(lab('Scheduled start',schedule),lab('Seconds',duration),start,pause,stopButton),
    el('h3',{text:'Session takes · closing clears audio'}),history,player,
    bar(lab('From',trimIn),lab('To',trimOut),lab('Normalize',normalize),format,exportButton));
  state(false);
  const close=panel.close;panel.close=()=>{stop();player.pause();if(url)URL.revokeObjectURL(url);takes=[];current=null;window.__studioAudio=null;window.__studioLock=null;close();};
  window.__studioLock=()=>panel.close();
  format.add(new Option('AAC · ADTS','aac'));
  try{const {targets}=await api('/api/conv_targets?ext=wav');
    for(const t of targets)if(t.ok&&['mp3','m4a','flac','aiff','ogg'].includes(t.to))format.add(new Option(t.to==='m4a'?'AAC · M4A':t.to.toUpperCase(),t.to));
  }catch(e){status.textContent=e.message;}
}
