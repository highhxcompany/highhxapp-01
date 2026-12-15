class DevelopmentWorkbench {
  constructor(dialog){
    this.dialog=dialog;this.forms=new ProjectEditor(this);this.root=ide.root;this.jobs=[];this.settings=null;
    this.tests=[];this.detector=null;this.selected=null;this.timer=null;this.refreshTimer=null;
    this.stopPreview=null;this.history=new Map();
  }
  find(name){return this.dialog.querySelector('[data-'+name+']');}
  request(action,data={}){return api('/api/development_project',{root:this.root,action,...data});}
  status(text){this.find('status').textContent=text;}
  async work(action){
    try{await action();}
    catch(error){this.status(error.message);}
  }
  async init(){
    if(!this.root){this.status('Open a code project before using development tools.');return;}
    const result=await this.request('load');
    this.settings=result.settings;this.interpreters=result.interpreters;
    this.taskOptions();
    await this.list();
  }
  async list(id=this.selected?.id){
    this.jobs=await this.request('jobs');
    const menu=this.find('jobs');
    menu.replaceChildren(new Option('Select a process',''),...this.jobs.map(job=>new Option(this.label(job),job.id)));
    menu.value=id||'';
    if(menu.value&&this.selected?.id!==menu.value)await this.monitor(menu.value);
  }
  label(job){return `${job.label} · ${job.exit==null?'PID '+job.pid:'exit '+job.exit}`;}
  taskOptions(){
    this.find('tasks').replaceChildren(new Option('Choose a saved command',''),...Object.keys(this.settings.commands).map(name=>new Option(name,name)));
  }
  async monitor(id){
    clearTimeout(this.timer);
    if(!id){this.selected=null;this.find('log').textContent='';return;}
    this.selected=this.history.get(id)||{id,revision:0,text:'',remainder:'',records:[]};
    this.history.set(id,this.selected);
    if(this.history.size>18)this.history.delete(this.history.keys().next().value);
    this.find('log').textContent=this.selected.text;
    await this.poll(this.selected);
  }
  async poll(state){
    if(!this.dialog.isConnected||this.selected!==state)return;
    try{
      const job=await this.request('poll',{id:state.id,after:state.revision});
      if(this.selected!==state)return;
      state.revision=job.revision;
      const input=(state.remainder||'')+job.output,lines=input.split('\n');
      state.remainder=job.exit==null?lines.pop():'';
      for(const line of lines){
        if(line.startsWith('HIGHHX_RESULT ')){
          try{state.records.push(JSON.parse(line.slice(14)));}catch{state.text+=line+'\n';}
        }else if(line)state.text+=line+'\n';
      }
      state.text=state.text.slice(-175000);
      const log=this.find('log');
      log.textContent=state.text;log.scrollTop=log.scrollHeight;
      this.find('stop').disabled=job.exit!=null;
      this.status(this.label(job)+(job.error?' · '+job.error:''));
      if(job.exit==null)this.timer=setTimeout(()=>this.work(()=>this.poll(state)),450);
      else{
        if(this.detector===state.id){
          this.tests=state.records.filter(record=>record.kind==='test');this.testList();
        }
        this.results(state.records.filter(record=>record.kind!=='test'));
        const item=Array.from(this.find('jobs').options).find(option=>option.value===job.id);
        if(item)item.textContent=this.label(job);
      }
    }catch(error){
      this.status(error.message);
      if(this.selected===state)this.timer=setTimeout(()=>this.work(()=>this.poll(state)),1500);
    }
  }
  async run(action,data={}){
    if(!this.root)throw new Error('Open a code project first.');
    const job=await this.request(action,data);
    if(action==='discover')this.detector=job.id;
    this.selected=null;
    await this.list(job.id);
  }
  async stop(){
    if(!this.selected)return;
    await this.request('stop',{id:this.selected.id});
    clearTimeout(this.timer);await this.poll(this.selected);
  }
  config(){
    if(!this.settings)throw new Error('Open a code project first.');
    const setup=this.forms.form('ide-project-config','Project settings',`
      <label>Python interpreter <input name="interpreter" list="ide-interpreters"><datalist id="ide-interpreters"></datalist></label>
      <label>Environment variables (JSON object) <textarea name="environment" rows="4"></textarea></label>
      <label>Named commands (JSON mapping of names to argument arrays) <textarea name="commands" rows="5"></textarea></label>
      <p>Project configuration stays in this vault. Use an OS environment or credential store for secrets.</p>`);
    const fields=setup.form.elements;
    fields.interpreter.value=this.settings.interpreter;
    setup.form.querySelector('datalist').append(...this.interpreters.map(value=>new Option(value)));
    fields.environment.value=JSON.stringify(this.settings.environment,null,2);
    fields.commands.value=JSON.stringify(this.settings.commands,null,2);
    this.forms.submit(setup,async data=>{
      const settings={interpreter:data.get('interpreter'),environment:JSON.parse(data.get('environment')),commands:JSON.parse(data.get('commands'))};
      this.settings=await this.request('save',{settings});this.taskOptions();this.status('Project settings saved.');
    });
  }
  async environment(){
    const path=await promptBox('New Python environment folder','.venv','Create');
    if(path)await this.run('venv',{path});
  }
  packages(){
    const setup=this.forms.form('ide-packages','Install project dependencies',`
      <label>Package manager <select name="manager"><option value="pip">pip</option><option value="npm">npm</option></select></label>
      <label>Requirements file <input name="path" value="requirements.txt"></label>`,'Install');
    const fields=setup.form.elements;
    fields.manager.onchange=()=>{fields.path.closest('label').hidden=fields.manager.value!=='pip';};
    this.forms.submit(setup,async data=>{
      if(!confirm('Install dependencies using '+data.get('manager')+' in the current project?'))throw new Error('Installation cancelled.');
      await this.run('install',Object.fromEntries(data));
    });
  }
  server(){
    const setup=this.forms.form('ide-dev-server','Run development server',`
      <label>Server command (JSON array) <textarea name="command" rows="3" required></textarea></label>`,'Start server');
    setup.form.elements.command.value=JSON.stringify(store.get('devServer:'+this.root,this.settings?.commands?.dev||[]));
    this.forms.submit(setup,async data=>{
      const command=JSON.parse(data.get('command'));await this.run('dev',{command});
      store.set('devServer:'+this.root,command);
    });
  }
  async preview(){
    const raw=this.find('preview-url').value.trim(),url=new URL(raw);
    if(!['http:','https:'].includes(url.protocol)||!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.username||url.password){
      throw new Error('Enter a localhost development server URL.');
    }
    this.closePreview();
    const iframe=projectNode('iframe');iframe.title='Development server preview';
    iframe.setAttribute('sandbox','allow-scripts allow-forms');iframe.src=url.href;
    this.find('preview').replaceChildren(iframe);this.find('preview').hidden=false;
    const action=()=>this.request('fingerprint');
    let revision=(await action()).revision;
    const watch=async()=>{
      if(!this.stopPreview||!iframe.isConnected)return;
      try{
        const next=(await action()).revision;
        if(next!==revision){revision=next;iframe.src=url.href;}
      }catch(error){this.status(error.message);}
      finally{if(this.stopPreview&&iframe.isConnected)this.refreshTimer=setTimeout(watch,1300);}
    };
    this.stopPreview=true;this.refreshTimer=setTimeout(watch,1300);
    this.status('Preview opened. Project source changes refresh it automatically.');
  }
  closePreview(){
    this.stopPreview=null;clearTimeout(this.refreshTimer);
    this.find('preview').replaceChildren();this.find('preview').hidden=true;
  }
  async ports(){
    const rows=await this.request('ports'),out=this.find('inspect');
    out.replaceChildren(projectNode('h3','Managed listening ports'));
    if(!rows.length)out.append(projectNode('p','No managed processes are listening on TCP.'));
    for(const row of rows){
      const entry=projectNode('div',null,'project-toolbar');
      entry.append(projectNode('span',`${row.address} · PID ${row.pid} · ${row.name}`),
        projectButton('Stop managed process',()=>this.work(async()=>{
          if(!confirm('Stop '+row.name+'?'))return;
          await this.request('stop',{id:row.job});await this.ports();await this.list();
        })));
      out.append(entry);
    }
  }
  filterTests(){
    return this.tests.filter(test=>test.name.toLowerCase().includes(this.find('test-filter').value.trim().toLowerCase()));
  }
  testList(){
    const target=this.find('tests'),rows=this.filterTests().slice(0,350);
    target.replaceChildren();
    for(const test of rows){
      const line=projectNode('li');
      line.append(projectNode('span',test.name+' '),projectButton('Run',()=>this.work(()=>this.test('run-one',test))));
      if(test.path)line.append(projectButton('Open',()=>this.work(()=>this.source(test))));
      target.append(line);
    }
    if(!rows.length)target.append(projectNode('li','No tests in this result.'));
  }
  async test(action,target){
    const fields={runner:this.find('runner').value,directory:this.find('test-dir').value.trim()||'.'};
    if(target)fields.target=target;
    await this.run(action,fields);
  }
  async profile(action){
    const tab=curTab();
    const path=await promptBox('Python script to profile',tab?.kind==='file'?tab.path:'','Run profile');
    if(!path)return;
    const args=await promptBox('Script arguments (JSON array)','[]','Run');
    if(args===null)return;
    const parsed=JSON.parse(args||'[]');
    if(!Array.isArray(parsed))throw new Error('Enter a JSON array of arguments.');
    await this.run(action,{path,args:parsed});
  }
  async source(record){
    if(!record.path)throw new Error('No source file was reported for this result.');
    const absolute=record.path.startsWith('/')?record.path:this.root+'/'+record.path;
    if(!absolute.startsWith(this.root.replace(/\/$/,'')+'/'))throw new Error('That file is outside the current project.');
    await ideOpenFile(absolute,record.line||1);
  }
  results(records){
    const target=this.find('metrics');target.replaceChildren();
    for(const item of records.slice(0,400)){
      const row=projectNode('div',null,'project-toolbar');
      if(item.kind==='failure'){
        row.append(projectButton(item.name+' · line '+item.line,()=>this.work(()=>this.source(item))),projectNode('span',item.message));
      }else if(item.kind==='coverage'){
        const percent=item.statements?Math.round(100*item.executed/item.statements):0;
        const meter=projectNode('meter');meter.min=0;meter.max=100;meter.value=percent;meter.setAttribute('aria-label','Line coverage');
        row.append(projectButton(item.path.split('/').pop(),()=>this.work(()=>this.source({...item,line:item.missing[0]}))),
          meter,projectNode('span',`${percent}% · ${item.executed}/${item.statements} lines`));
        if(item.missing.length){
          const list=projectNode('details');
          list.append(projectNode('summary','Uncovered lines'));
          for(const line of item.missing.slice(0,120))list.append(projectButton(String(line),()=>this.work(()=>this.source({...item,line}))));
          row.append(list);
        }
      }
      target.append(row);
    }
  }
  async dependencies(){
    const data=await this.request('dependencies'),root=this.find('inspect'),grouped=new Map();
    for(const link of data.links){
      if(!grouped.has(link.source))grouped.set(link.source,[]);
      grouped.get(link.source).push(link);
    }
    root.replaceChildren(projectNode('h3','Project dependencies'));
    if(!grouped.size){root.append(projectNode('p','No supported dependency declarations or local imports found.'));return;}
    const picker=projectNode('select');
    picker.setAttribute('aria-label','Dependency graph source');
    for(const name of grouped.keys())picker.append(new Option(name,name));
    const graph=projectNode('div',null,'dev-dependency-graph');
    const show=()=>{
      const source=picker.value,targets=grouped.get(source);
      const origin=projectNode('strong',source),list=projectNode('ul');
      for(const link of targets)list.append(projectNode('li','→ '+link.target+(link.version?' '+link.version:'')+' · '+link.type));
      graph.replaceChildren(origin,list);
    };
    picker.onchange=show;root.append(picker,graph);show();
  }
}

async function openDevelopmentWorkspace(){
  if($('#development-workspace')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('development-workspace',`
    <header class="knowledge-head"><h2>Development</h2><button class="btn sm" data-close>Close</button></header>
    <div class="project-toolbar"><button class="btn sm" data-config>Project settings</button><button class="btn sm" data-environment>Create Python environment</button>
      <button class="btn sm" data-packages>Install dependencies</button><button class="btn sm" data-dependencies>Dependency graph</button></div>
    <details><summary>Tests and coverage</summary>
      <div class="project-toolbar"><label>Runner <select data-runner><option value="unittest">unittest</option><option value="pytest">pytest</option></select></label>
        <label>Test directory <input data-test-dir value="."></label><button class="btn sm" data-discover>Discover tests</button><button class="btn sm" data-test-all>Run all tests</button>
        <button class="btn sm" data-coverage>Run line coverage</button><label>Filter tests <input data-test-filter></label></div><ul data-tests></ul>
    </details>
    <details><summary>Development processes</summary>
      <div class="project-toolbar"><label>Project command <select data-tasks></select></label><button class="btn sm" data-run-task>Run command</button>
        <button class="btn sm" data-server>Start dev server</button><button class="btn sm" data-ports>Listening ports</button>
        <button class="btn sm" data-cpu>CPU profile</button><button class="btn sm" data-memory>Memory profile</button></div>
      <div class="project-toolbar"><label>Preview URL <input data-preview-url placeholder="http://127.0.0.1:3000"></label>
        <button class="btn sm" data-show-preview>Preview and reload</button><button class="btn sm" data-hide-preview>Close preview</button></div>
    </details>
    <p data-status aria-live="polite"></p><section data-preview hidden></section><section data-inspect></section>
    <div class="project-toolbar"><label>Process <select data-jobs></select></label>
      <button class="btn sm" data-refresh>Refresh processes</button><button class="btn sm" data-stop disabled>Stop process</button></div>
    <pre data-log aria-label="Process output"></pre><section data-metrics></section>`,'development-dialog');
  const frame=dialog.querySelector('.dlg'),work=new DevelopmentWorkbench(dialog),dismiss=dialog.close;
  frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','Development');
  dialog.close=()=>{clearTimeout(work.timer);work.closePreview();dismiss();$('#idDevTools')?.focus();};
  const buttons={close:dialog.close,config:()=>work.config(),environment:()=>work.environment(),packages:()=>work.packages(),
    dependencies:()=>work.dependencies(),discover:()=>work.test('discover'),'test-all':()=>work.test('run-all'),coverage:()=>work.test('coverage'),
    'run-task':()=>work.run('task',{name:work.find('tasks').value}),server:()=>work.server(),ports:()=>work.ports(),
    'show-preview':()=>work.preview(),'hide-preview':()=>work.closePreview(),cpu:()=>work.profile('cpu'),memory:()=>work.profile('memory'),
    refresh:()=>work.list(),stop:()=>work.stop()};
  for(const [name,handler] of Object.entries(buttons))work.find(name).onclick=()=>work.work(handler);
  work.find('jobs').onchange=()=>work.work(()=>work.monitor(work.find('jobs').value));
  work.find('test-filter').oninput=()=>work.testList();
  await work.work(()=>work.init());
}
