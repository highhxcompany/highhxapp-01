function mountDevelopmentTerminal(result,host,title,close){
    const pane=projectNode('div',null,'docker-terminal');
    const screen=projectNode('pre'),input=projectNode('textarea');
    input.setAttribute('aria-label',title+' input');input.rows=1;
    pane.append(projectNode('h3',title),screen,input,
      projectButton('Close terminal',close));
    host.replaceChildren(pane);
    const term=ideTermClass(result.id,pane);
    input.onkeydown=event=>{
      if(event.metaKey)return;
      if(event.ctrlKey&&/^[a-z]$/i.test(event.key)){
        event.preventDefault();term.send(String.fromCharCode(event.key.toUpperCase().charCodeAt(0)-64));
      }else if(TKEY[event.key]){
        event.preventDefault();term.send(TKEY[event.key]);
      }
    };
    input.oninput=()=>{term.send(input.value);input.value='';};
    input.onpaste=event=>{event.preventDefault();term.send(event.clipboardData.getData('text').replace(/\r?\n/g,'\r'));};
    input.focus();term.poll();return term;
}

const DOCKER_KINDS=[['container','Containers'],['image','Images'],['volume','Volumes'],['network','Networks'],['compose','Compose']];

class DockerWorkbench {
  constructor(dialog){
    this.dialog=dialog;this.kind='container';this.busy=false;this.activeTerm=null;
    this.forms=new ProjectEditor(this);
  }
  find(name){return this.dialog.querySelector('[data-'+name+']');}
  request(action,data={}){return api('/api/docker_workspace',{action,kind:this.kind,...data});}
  async work(run){
    if(this.busy)return;
    this.busy=true;this.find('status').textContent='Working…';
    try{await run();}
    catch(error){this.find('status').textContent=error.message;}
    finally{this.busy=false;}
  }
  async select(kind){
    this.kind=kind;
    for(const button of this.find('kinds').querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.kind===kind));
    this.find('content').replaceChildren();
    this.find('details').replaceChildren();
    const primary=this.find('primary');
    primary.replaceChildren();
    if(kind==='compose'){
      this.compose(primary);return;
    }
    const add=kind==='image'?'Pull image':kind==='container'?'Create container':kind==='volume'?'Create volume':'Create network';
    primary.append(projectButton(add,()=>kind==='container'?this.create():this.named(kind)));
    if(kind==='container')primary.append(projectButton('Monitor resources',()=>this.work(()=>this.stats())));
    await this.list();
  }
  async list(){
    const {items}=await this.request('list');
    const table=this.table(items.map(row=>{
      const image=[row.Repository,row.Tag].filter(part=>part&&part!=='<none>').join(':');
      const id=this.kind==='image'?image||row.ID:row.Name||row.Names||row.ID;
      return [id||'',row.Image||row.Repository||row.Driver||'',row.Status||row.Size||row.Scope||'',
        this.actions(id,row)];
    }),['Name or reference','Image or driver','State or size','Actions']);
    this.find('content').replaceChildren(table);
    this.find('status').textContent=items.length?`${items.length} ${this.kind} resources`:`No ${this.kind} resources.`;
  }
  actions(id,item){
    const group=projectNode('div',null,'project-toolbar');
    if(!id)return group;
    if(this.kind==='container'){
      for(const [action,label] of [['start','Start'],['stop','Stop'],['restart','Restart'],['logs','Logs'],['ports','Ports'],['terminal','Terminal']]){
        const control=projectButton(label,()=>this.work(()=>this.container(action,item.ID||id)));
        control.disabled=action==='terminal'&&item.State!=='running';group.append(control);
      }
    }
    group.append(projectButton('Remove',()=>this.work(async()=>{
      if(!confirm('Remove Docker '+this.kind+' '+id+'?'))return;
      await this.request('remove',{id,confirmed:true});
      await this.list();
    })));
    return group;
  }
  table(rows,columns){
    const table=projectNode('table'),head=table.createTHead().insertRow(),body=table.createTBody();
    for(const label of columns)head.append(projectNode('th',label));
    for(const row of rows){
      const target=body.insertRow();
      for(const value of row){
        const cell=target.insertCell();
        if(value instanceof Node)cell.append(value);
        else cell.textContent=value==null?'':String(value);
      }
    }
    return table;
  }
  async container(action,id){
    if(action==='terminal'){await this.terminal(id);this.find('status').textContent='Container terminal opened.';return;}
    const result=await this.request(action,{id});
    const details=this.find('details');
    if(action==='logs'){
      details.replaceChildren(projectNode('h3','Container logs'),projectNode('pre',result.text||'No log output.'));
    }else if(action==='ports'){
      const rows=[];
      for(const [container,bindings] of Object.entries(result.ports)){
        if(bindings?.length)for(const binding of bindings)rows.push([container,binding.HostIp,binding.HostPort]);
        else rows.push([container,'','Unpublished']);
      }
      details.replaceChildren(projectNode('h3','Port mappings'),rows.length?this.table(rows,['Container port','Host address','Host port']):projectNode('p','No published or exposed ports.'));
    }else await this.list();
    if(['logs','ports'].includes(action))this.find('status').textContent='';
  }
  create(){
    const setup=this.forms.form('docker-container-editor','Create container',`
      <label>Image reference <input name="image" required></label><label>Container name <input name="name"></label>
      <label>Local port mappings <textarea name="ports" placeholder="8080:80"></textarea></label>
      <label>Environment variables <textarea name="environment" placeholder="KEY=value"></textarea></label>
      <label>Command arguments (JSON array) <textarea name="command">[]</textarea></label>`,'Create');
    this.forms.submit(setup,async data=>{
      const split=name=>String(data.get(name)).split('\n').map(text=>text.trim()).filter(Boolean);
      await this.request('create',{image:String(data.get('image')).trim(),name:String(data.get('name')).trim(),
        ports:split('ports'),environment:split('environment'),command:JSON.parse(data.get('command'))});
      await this.list();
    });
  }
  named(kind){
    const title=kind==='image'?'Pull image':'Create '+kind;
    const setup=this.forms.form('docker-resource-editor',title,'<label>Docker name or reference <input name="id" required></label>',kind==='image'?'Pull':'Create');
    this.forms.submit(setup,async data=>{await this.request(kind==='image'?'pull':'new',{id:String(data.get('id')).trim()});await this.list();});
  }
  async stats(){
    const {items}=await this.request('stats');
    const fields=['Name','CPUPerc','MemUsage','MemPerc','NetIO','BlockIO','PIDs'];
    this.find('details').replaceChildren(projectNode('h3','Container resource usage'),
      this.table(items.map(row=>fields.map(field=>row[field])),['Container','CPU','Memory','Memory %','Network','Disk I/O','Processes']),
      projectButton('Refresh usage',()=>this.work(()=>this.stats())));
    this.find('status').textContent=items.length?'Resource snapshot updated.':'No running containers.';
  }
  compose(primary){
    this.find('status').textContent=ide.root?'Choose a Compose file in the code project.':'Open a code project before using Compose.';
    if(!ide.root)return;
    const file=projectNode('input');file.value=store.get('dockerCompose:'+ide.root,'compose.yaml');file.setAttribute('aria-label','Compose file');
    primary.append(file);
    for(const [operation,label] of [['services','Services'],['logs','Logs'],['up','Start project'],['stop','Stop project'],['restart','Restart project'],['down','Remove project containers']]){
      primary.append(projectButton(label,()=>this.work(async()=>{
        const readOnly=['services','logs'].includes(operation);
        if(!readOnly&&!confirm(label+' using '+file.value+'?'))return;
        const values={file:file.value.trim(),root:ide.root};
        const result=await this.request('compose',{...values,operation,confirmed:!readOnly});
        store.set('dockerCompose:'+ide.root,values.file);
        if(operation==='logs')this.find('content').replaceChildren(projectNode('pre',result.text||'No service logs.'));
        else{
          const items=result.items||(await this.request('compose',{...values,operation:'services'})).items;
          this.find('content').replaceChildren(this.table(items.map(row=>[row.Service,row.Image,row.State,row.Status]),['Service','Image','State','Status']));
        }
        this.find('status').textContent='';
      })));
    }
  }
  async terminal(id){
    if(this.activeTerm)await this.stopTerminal();
    const result=await this.request('terminal',{id,cols:100,rows:24});
    this.activeTerm=mountDevelopmentTerminal(result,this.find('terminal-pane'),'Container terminal',()=>this.work(()=>this.stopTerminal()));
  }
  async stopTerminal(){
    const term=this.activeTerm;
    if(!term)return;
    await api('/api/term_close',{id:term.id});term.closed=true;this.activeTerm=null;
    this.find('terminal-pane').replaceChildren();
  }
}

async function openDockerWorkspace(){
  if($('#docker-workspace')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('docker-workspace',`
    <header class="knowledge-head"><h2>Docker</h2><button data-close class="btn sm">Close</button></header>
    <div class="project-toolbar" data-kinds aria-label="Docker resource type"></div>
    <div class="project-toolbar" data-primary></div><p data-status aria-live="polite"></p>
    <div data-content class="sqlite-results"></div><div data-details class="sqlite-results"></div><div data-terminal-pane></div>`,'docker-dialog');
  const work=new DockerWorkbench(dialog),close=dialog.close,frame=dialog.querySelector('.dlg');
  frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','Docker');
  dialog.close=()=>work.work(async()=>{if(work.activeTerm)await work.stopTerminal();close();$('#idDocker')?.focus();});
  work.find('close').onclick=dialog.close;
  for(const [kind,label] of DOCKER_KINDS){
    const button=projectButton(label,()=>work.work(()=>work.select(kind)));button.dataset.kind=kind;
    work.find('kinds').append(button);
  }
  await work.work(()=>work.select('container'));
}
