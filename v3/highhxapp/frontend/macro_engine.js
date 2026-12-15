/* Command workflows and recorded macros share one interpreter and one approval boundary. */
const MacroEngine=(()=>{
  let current=null,recording=null,timer,previous={},polling=false;
  const pending=new Map(),active=()=>store.get('launcher-commands',[]);
  const request=(action,params)=>api('/api/macro_actions',{action,...params});
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const hints={
    wait:'Milliseconds · up to 60,000',set:'name=value · use {name} in later actions',
    file:'Source path on line 1, new destination path on line 2',
    key:'App bundle ID on line 1, copy, paste, undo, save, select all, find or new on line 2',
    click:'App bundle ID on line 1, x,y screen points on line 2',tool:'Registered tool ID',
    link:'https://example.com/search?q={query}',copy:'Text to copy'
  };
  const kinds={link:'URL or search provider',application:'Launch app',tool:'Open tool',copy:'Copy text',
    file:'Copy file',set:'Set variable',wait:'Wait',...(nat?{key:'Keyboard shortcut',click:'Mouse click'}:{}),
    python:'Python',javascript:'JavaScript',bash:'Shell'};
  function banner(message,callback){
    const label=highhElement('span',{text:message}),bar=highhElement('div',{className:'hh-macro-banner',
      children:[label,highhButton('Stop · Esc',callback)]});
    document.body.append(bar);return {bar,label};
  }
  function stop(){
    if(current)current.stopped=true;
    recording?.finish();
  }
  document.addEventListener('keydown',event=>{
    if(recording&&nat&&event.metaKey&&!event.altKey&&!event.ctrlKey&&!event.shiftKey&&!event.repeat){
      const action=({KeyC:'copy',KeyV:'paste',KeyZ:'undo',KeyS:'save',KeyA:'select all',KeyF:'find',KeyN:'new'})[event.code];
      if(action)capture({kind:'key',value:'@self\n'+action});
    }
    if(event.key==='Escape'&&(recording||document.querySelector('.hh-macro-banner'))){
      event.stopImmediatePropagation();event.preventDefault();stop();
    }
  },true);
  function capture(item){
    if(!recording)return;
    recording.items.push(item);
    recording.label.textContent='Recording tool actions · '+recording.items.length;
    if(recording.items.length>=20)recording.finish();
  }
  function record(panel,callback){
    if(recording||current)return;
    panel.hidden=true;
    const {bar,label}=banner(nat?'Recording tools and app shortcuts · 0':'Recording tool actions · 0',stop);
    recording={label,items:[],finish(){
      const items=recording.items;recording=null;
      bar.remove();panel.hidden=false;document.body.append(panel);callback(items);
    }};
  }
  function native(kind,value){
    if(!nat)throw Error('Open the native macOS app to play input actions.');
    const [target,data]=value.split('\n');
    if(!target||!data)throw Error(hints[kind]);
    const id=crypto.randomUUID();
    return new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>{pending.delete(id);reject(Error('No response from the native shell.'));},4000);
      pending.set(id,error=>{clearTimeout(timeout);pending.delete(id);error?reject(Error(error)):resolve();});
      post({type:'macroInput',kind,target,value:data.trim(),id});
    });
  }
  window.__highhMacroResult=result=>pending.get(result.id)?.(result.error);
  function checked(value,min,max){
    const n=Number(value);
    if(!Number.isInteger(n)||n<min||n>max)throw Error('Expected a whole number between '+min+' and '+max+'.');
    return n;
  }
  async function run(launcher,command,argument=''){
    if(current||recording)throw Error('Finish the current macro first.');
    const state={stopped:false};
    current=state;
    const steps=command.steps,logs=[],vars={query:argument},started=Date.now();
    const snapshot=steps.map(s=>[s.kind,s.value,'×'+(s.times||1),s.when?'if '+s.when:'','retries '+(s.retries||0)].join(' ')).join('\n');
    const check=()=>{if(state.stopped)throw Error('Macro stopped.');};
    const insert=value=>value.replace(/\{([a-zA-Z_]\w*)\}/g,(token,name)=>Object.hasOwn(vars,name)?vars[name]:token);
    let display,outcome='Cancelled',approved=false;
    try{
      if(!await confirmBox('Run '+command.name+' with your user permissions? Review scripts and input actions.\nArgument: '+argument+'\n'+snapshot,'Run workflow',true))return false;
      approved=true;
      display=banner('Starting '+command.name,stop);
      for(const [index,step] of steps.entries()){
        check();
        if(step.when){
          const at=step.when.indexOf('='),key=step.when.slice(0,at).trim();
          if(at<1||!Object.hasOwn(vars,key))throw Error('Unknown condition variable: '+key);
          if(vars[key]!==insert(step.when.slice(at+1)))continue;
        }
        for(let count=1;count<=checked(step.times??1,1,50);count++){
          vars.iteration=String(count);
          const value=insert(step.value);
          display.label.textContent=command.name+' · '+(index+1)+'/'+steps.length+' · '+step.kind+' × '+count;
          for(let attempt=0;;attempt++){
            check();
            try{
              if(step.kind==='wait'){
                const end=Date.now()+checked(value,0,60000);
                while(Date.now()<end){check();await sleep(Math.min(100,end-Date.now()));}
              }else if(step.kind==='set'){
                const match=value.match(/^([a-zA-Z_]\w*)=([\s\S]*)$/);
                if(!match||['__proto__','constructor','prototype'].includes(match[1]))throw Error('Use name=value.');
                vars[match[1]]=match[2];
              }else if(step.kind==='link'){
                launcher.link(step.value.replace(/\{([a-zA-Z_]\w*)\}/g,(token,name)=>Object.hasOwn(vars,name)?encodeURIComponent(vars[name]):token));
              }else if(step.kind==='copy')await WorkspacePlatform.clipboard.write(value);
              else if(step.kind==='application')await api('/api/desktop_apps',{launch:value,confirmed:true});
              else if(step.kind==='tool'){
                if(!FeatureCatalog.get(value))throw Error('Unknown tool '+value);
                await workspaceShell.openFeature(value);
              }else if(step.kind==='file'){
                const [source,destination]=value.split('\n');
                if(!source||!destination)throw Error(hints.file);
                await request('copy',{source,destination,confirm:true});
              }else if(['key','click'].includes(step.kind))await native(step.kind,value);
              else if(['python','javascript','bash'].includes(step.kind)){
                const {id}=await request('script',{language:step.kind,code:step.value,argument,confirm:true});
                for(;;){
                  await sleep(140);
                  if(state.stopped){await request('stop',{id});check();}
                  const result=await request('status',{id});
                  if(result.exit===null)continue;
                  if(result.exit!==0||result.error)throw Error(result.error||result.output.slice(-2000)||'Script failed.');
                  logs.push(result.output.slice(-60000)||'Completed.');break;
                }
              }else throw Error('Unknown action.');
              break;
            }catch(error){
              check();
              if(attempt>=checked(step.retries??0,0,3))throw error;
              await sleep(500*(attempt+1));
            }
          }
          await sleep(0);
        }
      }
      check();outcome='Completed';
      if(logs.length){
        const {body}=WorkspaceSupport.dialog('launcher-output',command.name);
        body.append(highhElement('pre',{className:'hh-support-output',text:logs.join('\n')}));
        return 'output';
      }
      return true;
    }catch(error){outcome=state.stopped?'Stopped':'Failed';throw error;}
    finally{
      display?.bar.remove();current=null;
      if(approved)store.set('macro-log',[{name:command.name,started,outcome,duration:Date.now()-started},...store.get('macro-log',[])].slice(0,100));
    }
  }
  async function trigger(cmd){
    if(current||recording)return;
    if(nat)post({type:'launcherMain'});
    try{await run(new LauncherActions(),cmd);}
    catch(error){toast(error.message,5000);}
  }
  window.__highhActivate=async({app})=>{
    for(const cmd of active().filter(item=>item.trigger==='app'&&item.match===app))await trigger(cmd);
  };
  async function poll(){
    if(current||recording||polling)return;
    polling=true;
    try{
      const commands=active();
      const due=commands.find(cmd=>cmd.trigger==='schedule'&&Date.parse(cmd.match)<=Date.now());
      if(due){
        due.trigger='manual';
        store.setRequired('launcher-commands',commands);
        arm();await trigger(due);return;
      }
      const files=commands.filter(cmd=>cmd.trigger==='file');
      if(!files.length)return;
      const next=await request('watch',{paths:files.map(cmd=>cmd.match)});
      const changed=files.filter(cmd=>previous[cmd.match]&&next[cmd.match]!=='unavailable'&&next[cmd.match]!==previous[cmd.match]);
      previous=next;
      for(const cmd of changed)await trigger(cmd);
    }catch(error){toast(error.message);}
    finally{polling=false;}
  }
  function arm(){
    clearInterval(timer);previous={};
    const commands=active();
    if(nat)post({type:'macroWatch',apps:commands.filter(cmd=>cmd.trigger==='app').map(cmd=>cmd.match)});
    if(commands.some(cmd=>['schedule','file'].includes(cmd.trigger)))timer=setInterval(poll,5000);
  }
  return {record,capture,run,arm,hints,kinds,checked,stop};
})();
