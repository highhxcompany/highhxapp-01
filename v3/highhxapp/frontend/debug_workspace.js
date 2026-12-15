class DebugWorkbench {
  constructor(dialog){
    this.dialog=dialog;this.root=ide.root;this.adapters={};this.active=false;this.stopped=false;this.starting=false;
    this.threads=[];this.frames=[];this.capabilities={};this.watch=[];this.revision=0;this.pollTimer=null;
    this.breakpoints=store.get('dap-breakpoints:'+this.root,{});this.profiles=store.get('dap-profiles:'+this.root,[]);
    this.forms=new ProjectEditor(this);
  }
  find(name){return this.dialog.querySelector('[data-'+name+']');}
  request(action,args={}){return api('/api/debug_workspace',{action,root:this.root,...args});}
  command(action,arguments_={}){return this.request(action,{arguments:arguments_});}
  async work(action){
    try{await action();}
    catch(error){this.status(error.message);}
  }
  status(text){this.find('status').textContent=text;}
  controls(){
    this.find('start').disabled=!this.root||this.active||this.starting;
    this.find('stop').disabled=!this.active||this.starting;
    this.find('pause').disabled=!this.active||this.stopped||this.starting;
    for(const key of ['continue','next','step-in','step-out','evaluate','refresh-watch'])this.find(key).disabled=!this.active||!this.stopped;
  }
  async discover(){
    this.controls();
    if(!this.root){this.status('Open a code project before debugging.');return;}
    this.adapters=await this.request('discover');
    this.find('adapter').replaceChildren(...Object.entries(this.adapters).map(([id,info])=>new Option(info.name+(info.installed?' · installed':''),id)));
    this.find('adapter').value=ideExt(curTab()?.path||'')==='py'?'python':'native';
    this.profilesView();this.defaults();this.breakpointTable();
    this.status('Select an adapter and configure a debug target.');
  }
  defaults(){
    const kind=this.find('adapter').value,intent=this.find('intent').value,adapter=this.adapters[kind];
    if(!adapter)return;
    this.find('command').value=JSON.stringify(adapter.command);
    const active=curTab(),program=active?.kind==='file'?active.path:'';
    let settings={};
    if(intent==='launch')settings={program:kind==='native'?'':program,args:[],stopOnEntry:true};
    if(intent==='attach')settings=kind==='python'?{processId:0}:kind==='native'?{pid:0}:{};
    this.find('settings').value=JSON.stringify(settings,null,2);
    this.find('install').textContent=adapter.install;
  }
  profile(){
    const command=JSON.parse(this.find('command').value),settings=JSON.parse(this.find('settings').value);
    if(!Array.isArray(command)||!settings||Array.isArray(settings)||typeof settings!=='object')throw new Error('Use a JSON command array and settings object.');
    return {command,settings,kind:this.find('adapter').value,intent:this.find('intent').value};
  }
  profilesView(id=''){
    const picker=this.find('profiles');
    picker.replaceChildren(new Option('Choose a profile',''),...this.profiles.map(profile=>new Option(profile.name,profile.id)));
    picker.value=id;
    this.find('remove-profile').disabled=!id;
  }
  loadProfile(){
    const id=this.find('profiles').value,profile=this.profiles.find(item=>item.id===id);
    this.find('remove-profile').disabled=!profile;
    if(!profile)return;
    this.find('adapter').value=profile.kind;this.find('intent').value=profile.intent;
    this.find('command').value=JSON.stringify(profile.command);
    this.find('settings').value=JSON.stringify(profile.settings,null,2);
    this.find('install').textContent=this.adapters[profile.kind].install;
  }
  async saveProfile(){
    const profile=this.profile();
    const prior=this.profiles.find(item=>item.id===this.find('profiles').value);
    const name=await promptBox('Launch profile name',prior?.name||'','Save');
    if(!name)return;
    if(Object.keys(profile.settings.env||{}).length&&!confirm('Environment values in this profile will be saved as local settings. Save this profile?'))return;
    const id=prior?.id||crypto.randomUUID();
    this.profiles=[{...profile,id,name},...this.profiles.filter(item=>item.id!==id)].slice(0,40);
    store.set('dap-profiles:'+this.root,this.profiles);this.profilesView(id);
  }
  removeProfile(){
    const id=this.find('profiles').value;
    if(!id||!confirm('Delete this debug profile?'))return;
    this.profiles=this.profiles.filter(item=>item.id!==id);
    store.set('dap-profiles:'+this.root,this.profiles);this.profilesView();
  }
  async start(){
    if(this.active||this.starting)return;
    const profile=this.profile();
    const launch=profile.intent==='launch';
    if(!confirm(launch?'Start the selected local program under the debugger?':'Attach to the configured process with the selected debugger?'))return;
    this.starting=true;this.controls();this.status('Starting debug adapter…');
    try{
      this.capabilities=await this.request('start',{...profile,breakpoints:this.breakpoints});
      this.intent=profile.intent;this.active=true;this.stopped=false;this.revision=0;
      this.find('console').textContent='';this.find('variables').replaceChildren();
      this.find('frames').replaceChildren();this.find('threads').replaceChildren();
      this.schedule(0);
    }finally{this.starting=false;this.controls();}
  }
  schedule(delay=320){
    clearTimeout(this.pollTimer);
    if(this.active&&this.dialog.isConnected)this.pollTimer=setTimeout(()=>this.work(()=>this.poll()),delay);
  }
  async poll(){
    let result;
    try{result=await this.request('poll',{after:this.revision});}
    catch(error){this.status(error.message);this.schedule(1200);return;}
    this.revision=result.revision;
    for(const entry of result.events){
      const body=entry.body;
      if(entry.event==='output')this.print(body.output,body.category);
      else if(entry.event==='workspaceReady'&&!this.stopped)this.status('Debugger attached.');
      else if(entry.event==='stopped'){
        this.stopped=true;this.status('Paused · '+(body.description||body.reason||'debugger'));
        await this.work(()=>this.loadThreads(body.threadId));
      }else if(entry.event==='continued'){
        this.stopped=false;this.status('Running…');
        this.find('frames').replaceChildren();this.find('variables').replaceChildren();
      }else if(entry.event==='terminated'||entry.event==='exited'){
        this.stopped=false;this.status(body.exitCode==null?'Debug target ended.':'Debug target exited with status '+body.exitCode+'.');
      }else if(entry.event==='workspaceError'){
        this.status(body.message);this.print(body.message,'adapter');
      }else if(entry.event==='workspaceBreakpoints'){
        for(const breakpoint of body.breakpoints)if(!breakpoint.verified)this.print(breakpoint.message||`Breakpoint at line ${breakpoint.line||'?'} is pending verification`,'adapter');
      }
    }
    if(!result.alive){this.active=false;this.stopped=false;this.status('Debug adapter disconnected.');}
    this.controls();this.schedule();
  }
  async stop(terminate=false){
    if(!this.active)return;
    clearTimeout(this.pollTimer);
    await this.request('stop',{terminate});
    this.active=false;this.stopped=false;this.controls();this.status('Debugger stopped.');
  }
  print(message,category){
    if(!message)return;
    const console=this.find('console');
    console.textContent=(console.textContent+`[${category||'output'}] `+message+(message.endsWith('\n')?'':'\n')).slice(-150000);
    console.scrollTop=console.scrollHeight;
  }
  async loadThreads(preferred){
    const result=await this.command('threads');
    this.threads=result.threads||[];
    const select=this.find('threads');
    select.replaceChildren(...this.threads.map(item=>new Option(item.name,item.id)));
    if(this.threads.some(item=>item.id===preferred))select.value=String(preferred);
    if(select.value)await this.stack(Number(select.value));
  }
  async stack(threadId){
    const result=await this.command('stackTrace',{threadId,startFrame:0,levels:100});
    this.frames=result.stackFrames||[];
    this.find('frames').replaceChildren(...this.frames.map(frame=>new Option(frame.name+(frame.source?.path?' · '+frame.source.path.split('/').pop()+':'+frame.line:''),frame.id)));
    if(this.frames[0])await this.scopes(this.frames[0].id);
  }
  async scopes(frameId){
    const result=await this.command('scopes',{frameId});
    const root=this.find('variables');
    root.replaceChildren(...(result.scopes||[]).map(scope=>this.variableTree(scope.name,scope.variablesReference)));
    if(this.watch.length)await this.refreshWatches();
  }
  variableTree(label,ref){
    const details=projectNode('details'),title=projectNode('summary',label),items=projectNode('div');
    details.append(title,items);
    details.ontoggle=()=>{
      if(details.open&&!items.children.length)this.work(async()=>{
        const result=await this.command('variables',{variablesReference:ref,start:0,count:100});
        for(const variable of (result.variables||[]).slice(0,100)){
          const description=variable.name+' = '+variable.value;
          items.append(variable.variablesReference?this.variableTree(description,variable.variablesReference):projectNode('div',description));
        }
        if(!items.children.length)items.append(projectNode('p','No variables.'));
      });
    };
    return details;
  }
  async step(action){
    let id=Number(this.find('threads').value);
    if(!id){await this.loadThreads();id=Number(this.find('threads').value);}
    if(!id)throw new Error('The debugger did not report an active thread.');
    await this.command(action,{threadId:id});
    if(action!=='pause'){this.stopped=false;this.controls();}
  }
  async source(){
    const selected=this.frames.find(item=>item.id===Number(this.find('frames').value));
    if(!selected?.source?.path)throw new Error('This frame has no local source file.');
    if(!selected.source.path.startsWith(this.root.replace(/\/$/,'')+'/'))throw new Error('This frame is outside the current code project.');
    await ideOpenFile(selected.source.path,selected.line);
    this.status('Frame source opened in the code editor.');
  }
  async evaluate(expression,context){
    if(!expression.trim())return null;
    return this.command('evaluate',{expression,context,frameId:Number(this.find('frames').value)||undefined});
  }
  async refreshWatches(){
    const root=this.find('watches');
    root.replaceChildren();
    for(const expression of this.watch){
      let result;
      try{result=await this.evaluate(expression,'watch');}
      catch(error){result={result:error.message};}
      const item=projectNode('div');
      item.append(result?.variablesReference?this.variableTree(expression+' = '+result.result,result.variablesReference):projectNode('span',expression+' = '+(result?.result||'')),
        projectButton('Remove',()=>{this.watch=this.watch.filter(value=>value!==expression);this.work(()=>this.refreshWatches());}));
      root.append(item);
    }
  }
  async addWatch(){
    const expr=this.find('expression').value.trim();
    if(expr&&!this.watch.includes(expr)&&this.watch.length<24)this.watch.push(expr);
    if(this.stopped)await this.refreshWatches();
    else this.status('Watch added. Its value appears when a thread stops.');
  }
  breakpoint(){
    const tab=curTab(),editor=curPane()?.view;
    const setup=this.forms.form('dap-breakpoint-editor','Add breakpoint',`
      <label>Project file <input name="path" required></label><label>Line <input name="line" type="number" min="1" max="1000000" required></label>
      <label>Condition <input name="condition"></label><label>Log message <input name="logMessage"></label>`,'Add breakpoint');
    setup.form.elements.path.value=tab?.kind==='file'?tab.path:'';
    setup.form.elements.line.value=editor?editor.state.doc.lineAt(editor.state.selection.main.head).number:1;
    this.forms.submit(setup,async data=>{
      const path=String(data.get('path')).trim();
      const line=Number(data.get('line')),row={line};
      for(const name of ['condition','logMessage'])if(data.get(name))row[name]=data.get(name);
      if(this.active&&row.condition&&!this.capabilities.supportsConditionalBreakpoints)throw new Error('This adapter does not support conditional breakpoints.');
      if(this.active&&row.logMessage&&!this.capabilities.supportsLogPoints)throw new Error('This adapter does not support logpoints.');
      const rows=[...(this.breakpoints[path]||[]).filter(item=>item.line!==line),row].sort((a,b)=>a.line-b.line);
      await this.updateBreakpoints(path,rows);
    });
  }
  async updateBreakpoints(path,rows){
    if(this.active)await this.command('setBreakpoints',{[path]:rows});
    if(rows.length)this.breakpoints[path]=rows;else delete this.breakpoints[path];
    store.set('dap-breakpoints:'+this.root,this.breakpoints);this.breakpointTable();
  }
  breakpointTable(){
    const section=this.find('breakpoints');section.replaceChildren();
    for(const [path,rows] of Object.entries(this.breakpoints)){
      for(const row of rows){
        const item=projectNode('div');
        item.append(projectNode('span',path+':'+row.line+(row.condition?' · if '+row.condition:'')+(row.logMessage?' · log '+row.logMessage:'')),
          projectButton('Remove',()=>this.work(()=>this.updateBreakpoints(path,rows.filter(value=>value!==row)))));
        section.append(item);
      }
    }
  }
}

async function openDebugWorkspace(){
  if($('#debug-workspace')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('debug-workspace',`
    <header class="knowledge-head"><h2>Debugger</h2><button class="btn sm" data-close>Close</button></header>
    <details open><summary>Launch and attach</summary><div class="project-toolbar">
      <label>Profile <select data-profiles></select></label><button class="btn sm" data-save-profile>Save profile</button>
      <button class="btn sm" data-remove-profile>Remove profile</button>
      <label>Adapter <select data-adapter></select></label><label>Mode <select data-intent><option value="launch">Launch</option><option value="attach">Attach</option></select></label></div>
      <label>Adapter command (JSON array) <input data-command></label><p data-install></p>
      <label>Adapter configuration (JSON object) <textarea data-settings rows="4"></textarea></label>
    </details>
    <div class="project-toolbar"><button class="btn pri" data-start>Start debugging</button><button class="btn sm" data-stop disabled>Stop</button>
      <button class="btn sm" data-pause disabled>Pause</button><button class="btn sm" data-continue disabled>Continue</button>
      <button class="btn sm" data-step-in disabled>Step into</button><button class="btn sm" data-next disabled>Step over</button><button class="btn sm" data-step-out disabled>Step out</button></div>
    <p data-status aria-live="polite"></p>
    <details><summary>Breakpoints</summary><button class="btn sm" data-breakpoint>Add breakpoint</button><div data-breakpoints></div></details>
    <div class="project-toolbar"><label>Threads <select data-threads></select></label><label>Call stack <select data-frames></select></label>
      <button class="btn sm" data-source>Open frame source</button></div>
    <div data-variables aria-label="Frame variables"></div>
    <label>Expression <input data-expression></label><div class="project-toolbar"><button class="btn sm" data-evaluate disabled>Evaluate in console</button>
      <button class="btn sm" data-add-watch>Add watch</button><button class="btn sm" data-refresh-watch disabled>Refresh watches</button></div>
    <div data-watches aria-label="Watch expressions"></div><h3>Debug console</h3><pre data-console></pre>`,'debug-dialog');
  const frame=dialog.querySelector('.dlg'),work=new DebugWorkbench(dialog),dismiss=dialog.close;
  frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','Debugger');
  dialog.close=()=>work.work(async()=>{
    if(work.starting)return;
    await work.stop();dismiss();$('#idDebug')?.focus();
  });
  const actions={close:dialog.close,start:()=>work.start(),stop:()=>work.stop(work.intent==='launch'),
    pause:()=>work.step('pause'),continue:()=>work.step('continue'),next:()=>work.step('next'),
    'step-in':()=>work.step('stepIn'),'step-out':()=>work.step('stepOut'),
    'save-profile':()=>work.saveProfile(),'remove-profile':()=>work.removeProfile(),breakpoint:()=>work.breakpoint(),
    source:()=>work.source(),evaluate:async()=>{const result=await work.evaluate(work.find('expression').value,'repl');if(result)work.print(result.result,'evaluate');},
    'add-watch':()=>work.addWatch(),'refresh-watch':()=>work.refreshWatches()};
  for(const [name,handler] of Object.entries(actions))work.find(name).onclick=()=>work.work(handler);
  for(const name of ['adapter','intent'])work.find(name).onchange=()=>work.defaults();
  work.find('profiles').onchange=()=>work.loadProfile();
  work.find('threads').onchange=()=>work.work(()=>work.stack(Number(work.find('threads').value)));
  work.find('frames').onchange=()=>work.work(()=>work.scopes(Number(work.find('frames').value)));
  await work.work(()=>work.discover());
}
