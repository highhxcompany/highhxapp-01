class SSHWorkbench {
  constructor(dialog){
    this.dialog=dialog;this.forms=new ProjectEditor(this);this.profiles=[];this.current=null;this.path='';this.offset=0;
    this.draft=null;this.terminal=null;this.busy=false;this.status=this.find('status');
  }
  find(name){return this.dialog.querySelector('[data-'+name+']');}
  request(action,values={}){return api('/api/ssh_workspace',{action,id:this.current?.id,...values});}
  async call(execute){
    if(this.busy)return;
    this.busy=true;
    try{await execute();}
    catch(error){this.status.textContent=error.message;}
    finally{this.busy=false;}
  }
  async list(id=this.current?.id){
    this.profiles=await this.request('list');
    const profiles=this.find('profiles');
    profiles.replaceChildren(new Option('Choose a connection',''),...this.profiles.map(profile=>new Option(profile.name,profile.id)));
    profiles.value=id||'';
    await this.select(profiles.value);
  }
  async select(id){
    if(!this.mayLeave())return;
    if(this.terminal)await this.closeTerminal();
    this.current=this.profiles.find(item=>item.id===id)||null;
    this.path=this.current?.directory||'';this.offset=0;this.draft=null;
    this.find('profiles').value=this.current?.id||'';
    this.find('path').value=this.path;
    this.find('browser').replaceChildren();this.find('editor').replaceChildren();this.find('output').replaceChildren();
    this.status.textContent=this.current?`${this.current.user}@${this.current.host} port ${this.current.port}`:'Select or create an SSH profile.';
    for(const name of ['connect','edit','remove','browse','terminal','command','path'])this.find(name).disabled=!this.current;
  }
  mayLeave(){
    return !this.draft||this.draft.source.value===this.draft.text||confirm('Discard unsaved remote file edits?');
  }
  profile(edit=false){
    const old=edit?this.current:null;
    const setup=this.forms.form('ssh-profile-editor',edit?'Edit SSH connection':'New SSH connection',`
      <label>Name <input name="name" required></label><label>Host <input name="host" autocomplete="off" required></label>
      <label>SSH port <input name="port" type="number" value="22" min="1" max="65535" required></label>
      <label>SSH username <input name="user" autocomplete="off" required></label>
      <label>Identity path (optional) <input name="identity" placeholder="~/.ssh/id_ed25519" autocomplete="off"></label>
      <label>Starting remote directory <input name="directory" placeholder="~" autocomplete="off"></label>
      <p>Uses OpenSSH keys and known_hosts. Load encrypted keys into your SSH agent before connecting.</p>`);
    for(const name of ['name','host','port','user','identity','directory'])if(old)setup.form.elements[name].value=old[name];
    this.forms.submit(setup,async data=>{
      const saved=await this.request('save',{...Object.fromEntries(data),id:old?.id||''});
      await this.list(saved.id);
    });
  }
  async remove(){
    if(!this.mayLeave()||!confirm('Remove this saved connection profile?'))return;
    await this.request('remove');
    this.draft=null;await this.list('');
  }
  async connect(){
    const result=await this.request('connect');
    this.status.textContent='Connected. Remote home: '+result.home;
    if(!this.draft)await this.browse(this.path||result.home,0);
  }
  async browse(path,offset=0){
    this.status.textContent='Reading remote directory…';
    const result=await this.request('browse',{path,offset});
    this.path=result.path;this.offset=offset;this.find('path').value=this.path;
    const toolbar=projectNode('div',null,'project-toolbar'),list=projectNode('ul');
    const up=projectButton('Parent directory',()=>this.call(()=>this.browse(result.parent)));
    up.disabled=result.parent===result.path;toolbar.append(up);
    if(offset)toolbar.append(projectButton('Previous page',()=>this.call(()=>this.browse(path,offset-150))));
    if(result.more)toolbar.append(projectButton('Next page',()=>this.call(()=>this.browse(path,offset+150))));
    for(const entry of result.entries){
      const row=projectNode('li');
      if(entry.kind==='directory'||entry.kind==='file'){
        row.append(projectButton(entry.name,()=>this.call(()=>entry.kind==='directory'?this.browse(entry.path):this.openFile(entry.path))));
        row.append(projectNode('small',' '+entry.kind));
      }else row.textContent=entry.name+' · '+entry.kind;
      list.append(row);
    }
    if(!result.entries.length)list.append(projectNode('li','No entries on this page.'));
    this.find('browser').replaceChildren(toolbar,list);
    this.status.textContent='Connected to '+this.current.host;
  }
  async openFile(path){
    if(!this.mayLeave())return;
    const result=await this.request('read',{path});
    const source=projectNode('textarea');
    source.value=result.text;source.rows=18;source.spellcheck=false;source.setAttribute('aria-label','Remote file source');
    this.draft={path,text:result.text,revision:result.revision,source};
    const actions=projectNode('div',null,'project-toolbar');
    actions.append(projectButton('Save remote file',()=>this.call(()=>this.save())),
      projectButton('Reload',()=>this.call(()=>this.openFile(path))));
    this.find('editor').replaceChildren(projectNode('h3',path),source,actions);
    source.focus();
  }
  async save(){
    const draft=this.draft,text=draft.source.value;
    draft.source.readOnly=true;
    try{
      const result=await this.request('write',{path:draft.path,text,revision:draft.revision});
      draft.text=text;draft.revision=result.revision;
      this.status.textContent='Remote file saved.';
    }finally{draft.source.readOnly=false;}
  }
  command(){
    const name=this.current.name;
    const setup=this.forms.form('ssh-command-editor','Run remote command',`
      <label>Command in the remote login shell <textarea name="command" rows="3" required></textarea>`,'Run on '+name);
    this.forms.submit(setup,async fields=>{
      const result=await this.request('command',{command:fields.get('command')});
      this.find('output').replaceChildren(projectNode('h3','Remote command · exit '+result.status));
      for(const channel of ['stdout','stderr'])if(result[channel])this.find('output').append(projectNode('h4',channel),projectNode('pre',result[channel]));
      this.status.textContent='Remote command exited with status '+result.status+'.';
    });
  }
  async startTerminal(){
    if(this.terminal)await this.closeTerminal();
    const result=await this.request('terminal',{cols:100,rows:24});
    this.terminal=mountDevelopmentTerminal(result,this.find('terminal-pane'),'Remote terminal for '+this.current.name,()=>this.call(()=>this.closeTerminal()));
  }
  async closeTerminal(){
    if(!this.terminal)return;
    await api('/api/term_close',{id:this.terminal.id});this.terminal.closed=true;this.terminal=null;
    this.find('terminal-pane').replaceChildren();
  }
}

async function openSSHWorkspace(){
  if($('#ssh-workspace')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('ssh-workspace',`
    <header class="knowledge-head"><h2>SSH development</h2><button data-close class="btn sm">Close</button></header>
    <div class="project-toolbar"><label>Connection <select data-profiles></select></label>
      <button class="btn sm" data-new>New connection</button><button class="btn sm" data-edit disabled>Edit connection</button>
      <button class="btn sm" data-remove disabled>Remove profile</button><button class="btn pri" data-connect disabled>Connect / reconnect</button>
      <button class="btn sm" data-terminal disabled>Terminal</button><button class="btn sm" data-command disabled>Run command</button></div>
    <div class="project-toolbar"><label>Remote path <input data-path disabled></label><button class="btn sm" data-browse disabled>Browse</button></div>
    <p aria-live="polite" data-status></p>
    <div class="sqlite-body"><aside data-browser aria-label="Remote files"></aside><section data-editor aria-label="Remote editor"></section></div>
    <section data-output></section><div data-terminal-pane></div>`,'ssh-dialog');
  const w=new SSHWorkbench(dialog),frame=dialog.querySelector('.dlg'),dismiss=dialog.close;
  frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','SSH development');
  dialog.close=()=>w.call(async()=>{if(!w.mayLeave())return;await w.closeTerminal();dismiss();$('#idSSH')?.focus();});
  const controls={close:dialog.close,new:()=>w.profile(),edit:()=>w.profile(true),remove:()=>w.remove(),connect:()=>w.connect(),
    terminal:()=>w.startTerminal(),command:()=>w.command(),browse:()=>w.browse(w.find('path').value.trim())};
  for(const [name,handler] of Object.entries(controls))w.find(name).onclick=name==='close'?handler:()=>w.call(handler);
  w.find('profiles').onchange=()=>w.call(async()=>{
    try{await w.select(w.find('profiles').value);}
    finally{w.find('profiles').value=w.current?.id||'';}
  });
  await w.call(()=>w.list());
}
