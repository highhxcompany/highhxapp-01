/* Developer controls compose the IDE job and project file APIs. */
class WorkspaceDeveloperUI {
  constructor(work) { this.work=work;this.root=store.get('extraProjectRoot','');this.timer=0; }
  api(action,data={}) { return api('/api/project_launchpad',{action,root:this.root,...data}); }
  changes(action,data={}) { return api('/api/project_changes',{action,root:this.root,...data}); }
  mock(action,data={}) { return api('/api/mock_workspace',{action,...data}); }
  run(fn) { return this.work.run(fn); }
  stop() { clearInterval(this.timer); }
  async screen(mode, subsection=this.subsection) {
    this.stop(); this.mode=mode;this.subsection=subsection;
    const target=this.work.target;target.replaceChildren();
    const toolbar=projectNode('div',null,'project-toolbar');
    const root=projectNode('input');root.value=this.root;root.setAttribute('aria-label','Project folder');
    root.placeholder='Absolute project folder';
    toolbar.append(root,projectButton('Open project',()=>this.run(async()=>{
      if(!root.value.trim())throw new Error('Enter an existing project folder.');
      this.root=root.value.trim();store.set('extraProjectRoot',this.root);await this.screen(mode);
    })),projectButton('Choose folder',()=>this.run(async()=>{
      const selected=await api('/api/fs_pick',{});
      if(selected.path){this.root=selected.path;store.set('extraProjectRoot',this.root);await this.screen(mode);}
    })));
    target.append(toolbar);
    this.panel=projectNode('div');target.append(this.panel);
    if(mode==='mock'){await this.mocks();return;}
    if(!this.root){this.panel.append(projectNode('p','Open the project folder to continue.'));return;}
    if(mode==='launcher'||mode==='deployments')await this.launchers();
    else if(mode==='environment')await this.environment();
    else if(mode==='processes'||mode==='logs')await this.processes(mode==='logs');
    else if(mode==='health')await this.health();
    else if(mode==='changes')await this.projectChanges();
    else if(mode==='preview')this.preview();
    const targetLabel={context:'Browse project files',checkpoints:'Create checkpoint',patches:'Preview patch',
      instructions:'Instruction files',live:'Preview',inspect:'Inspect project HTML'}[subsection];
    if(targetLabel){
      const action=[...this.panel.querySelectorAll('button')].find(button=>button.textContent===targetLabel);
      action?.focus({preventScroll:true});
      action?.classList.add('hh-workspace-primary');
    }
  }
  fieldForm(id,title,fields,handler,initial) {
    return workspaceForm(id,title,fields,handler,initial);
  }
  async launchers() {
    const state=await this.api('list'), panel=this.panel;
    const styles=projectNode('div',null,'project-toolbar');
    const profile=projectNode('select');profile.setAttribute('aria-label','Environment profile');
    profile.add(new Option('Default environment',''));
    for(const row of state.profiles)profile.add(new Option(row.name,row.name));
    styles.append(profile,projectButton('Configure launcher',()=>this.configureLauncher()));
    panel.append(projectNode('h3','Project launchers'),styles);
    for(const row of state.launchers){
      const entry=projectNode('section',null,'workspace-extra-card');
      const isDeploy=row.steps.some(step=>step.role==='deployment');
      entry.append(projectNode('h4',row.name),projectNode('small',row.steps.map(step=>step.label).join(' · ')),
        projectButton(isDeploy?'Deploy':'Launch',()=>this.run(async()=>{
          if(isDeploy&&!await confirmBox('Run the configured deployment commands?','Deploy'))return;
          const result=await this.api('launch',{name:row.name,profile:profile.value});
          for(const terminal of result.terminals)this.terminal(terminal.id);
          this.work.status.textContent=result.jobs.length+' processes started';
          if(result.jobs.length)this.stream(result.jobs.at(-1));
        })),projectButton('Edit',()=>this.configureLauncher(row)));
      if(row.steps.some(step=>step.health_url)){
        const status=projectNode('small');status.setAttribute('aria-live','polite');
        entry.append(projectButton('Check application',()=>this.run(async()=>{
          const result=await this.api('deployment_status',{name:row.name});
          status.textContent=(result.healthy?'Healthy':'Unhealthy')+' · HTTP '+result.status;
        })),status);
      }
      panel.append(entry);
    }
    if(state.deployments.length){
      const jobs=await this.api('jobs'), byId=new Map(jobs.map(row=>[row.id,row]));
      panel.append(projectNode('h3','Deployment history'));
      for(const item of state.deployments){
        const job=byId.get(item.job);
        const card=projectNode('section',null,'workspace-extra-card');
        card.append(projectNode('span',item.label+' · '+item.created+' · '+(job?(job.exit===null?'Running':'Exit '+job.exit):item.result||'Process history expired')));
        if(job)card.append(projectButton('Open logs',()=>this.stream(job)));
        panel.append(card);
      }
    }
  }
  configureLauncher(item) {
    this.fieldForm('workspace-launcher-form','Configure startup commands',[
      ['name','Launcher name'],['steps','Startup steps as JSON (label, role, argv, optional health_url)','textarea']
    ],async fields=>{
      await this.api('launcher',{name:fields.name,steps:JSON.parse(fields.steps)});await this.screen(this.mode);
    },{name:item?.name||'',steps:item?JSON.stringify(item.steps,null,2):''});
  }
  async environment() {
    const state=await this.api('list');
    const edit=row=>this.fieldForm('workspace-env-profile','Environment profile',[
      ['name','Profile name'],['values','Ordinary variables (JSON object)','textarea'],
      ['secret_name','Secret variable'],['secret_value','Secret value','password']
    ],async fields=>{
      const secrets=fields.secret_name?{[fields.secret_name]:fields.secret_value}:{};
      await this.api('profile',{name:fields.name,values:JSON.parse(fields.values||'{}'),secrets});await this.screen('environment');
    },{name:row?.name||'',values:JSON.stringify(row?.env||{},null,2)});
    this.panel.append(projectButton('New profile',()=>edit()),projectButton('Open or create .env file',()=>this.run(async()=>{
      const name=await promptBox('Project environment filename','.env','Open');
      if(!name)return;
      const result=await this.api('read_env',{name});
      this.fieldForm('workspace-dotenv','Edit '+name,[['text','Plaintext environment file','textarea']],async fields=>{
        await this.api('write_env',{name,text:fields.text});
      },result);
    })));
    for(const row of state.profiles){
      const entry=projectNode('section',null,'workspace-extra-card');
      entry.append(projectButton(row.name,()=>edit(row)),projectNode('small',row.secret_names.length+' protected variables'));
      this.panel.append(entry);
    }
  }
  async processes(logsOnly=false) {
    const jobs=await this.api('jobs');
    const mode=logsOnly?'logs':'processes';
    const heading=projectNode('h3',logsOnly?'Application logs':'Project processes');
    const rows=projectNode('div');
    const show=filter=>{
      rows.replaceChildren();
      const matches=jobs.filter(job=>job.label.toLowerCase().includes(filter.toLowerCase().trim()));
      if(!matches.length)rows.append(projectNode('p',jobs.length?'No processes match that filter.':'No processes for this project. Start a configured process from Project launcher.'));
      for(const job of matches){
        const line=projectNode('section',null,'workspace-extra-card');
        line.append(projectNode('span',job.label+' · PID '+job.pid+(job.exit===null?' · Running':' · Exit '+job.exit)),
          projectButton('Stream logs',()=>this.stream(job)));
        if(!logsOnly&&job.exit===null)line.append(projectButton('Stop',()=>this.run(async()=>{
          if(await confirmBox('Stop this process and its children?','Stop',true)){
            await this.api('stop',{id:job.id});await this.screen('processes');
          }
        })));
        rows.append(line);
      }
    };
    this.panel.append(heading,projectButton('Refresh',()=>this.run(()=>this.screen(mode))));
    if(logsOnly){
      const input=highhElement('input',{attrs:{type:'search','aria-label':'Filter processes',placeholder:'Filter processes…'}});
      input.oninput=()=>show(input.value);
      this.panel.append(input);
    }
    this.panel.append(rows);show('');
    if(logsOnly)return;
    this.panel.append(projectNode('h3','Project listeners'));
    try{
      const ports=await this.api('ports');
      if(!ports.length)this.panel.append(projectNode('p','No listening ports found for this project.'));
      for(const row of ports)this.panel.append(projectNode('p',row.address+' · PID '+row.pid+' · '+row.name));
    }catch(error){this.panel.append(projectNode('p',error.message));}
    const system=projectNode('div');
    this.panel.append(projectButton('Scan all local listeners',()=>this.run(async()=>{
      const ports=await this.api('ports_system');system.replaceChildren();
      if(!ports.length)system.append(projectNode('p','No local TCP listeners found.'));
      for(const row of ports){
        const line=projectNode('section',null,'workspace-extra-card');
        line.append(projectNode('span',row.address+' · '+row.name+' · PID '+row.pid),
          projectButton('Stop listener',()=>this.run(async()=>{
            const {identity}=await this.api('identify_port',{pid:row.pid});
            if(await confirmBox('Stop '+row.name+' (PID '+row.pid+') at '+row.address+'?','Stop')){
              await this.api('stop_port',{pid:row.pid,address:row.address,identity,confirmed:true});
              await this.screen('processes');
            }
          })));
        system.append(line);
      }
    })),system);
  }
  stream(job) {
    if($('#workspace-log'))return;
    const root=this.root;
    const dialog=overlay('workspace-log','<header class="knowledge-head"><h2>Process logs</h2><button class="btn sm" data-close>Close</button></header><div class="project-toolbar"><input aria-label="Filter log text" placeholder="Filter log text"><label><input type="checkbox"> Errors only</label></div><pre class="workspace-extra-log"></pre><p aria-live="polite"></p>','project-editor');
    const input=dialog.querySelector('input'), only=dialog.querySelector('[type=checkbox]'), output=dialog.querySelector('pre');
    const status=dialog.querySelector('p');let tail='',offset=0,busy=false;
    status.textContent='Reading '+job.label+'…';
    const draw=()=>{
      const lines=tail.split('\n').filter(line=>line.toLowerCase().includes(input.value.toLowerCase())&&(!only.checked||/error|fatal|exception/i.test(line)));
      output.replaceChildren(...lines.slice(-400).map(line=>{
        const span=projectNode('span',line+'\n');if(/error|fatal|exception/i.test(line))span.className='workspace-log-error';return span;
      }));
    };
    const poll=async()=>{
      if(busy)return;busy=true;
      try{
        const result=await api('/api/project_launchpad',{action:'poll',root,id:job.id,after:offset});
        offset=result.revision;tail=(tail+result.output).slice(-100000);draw();
        status.textContent=result.exit===null?'Running':'Exit '+result.exit+(result.error?' · '+result.error:'');
        if(result.exit!==null)clearInterval(timer);
      }catch(error){status.textContent=error.message;clearInterval(timer);}
      finally{busy=false;}
    };
    const timer=setInterval(poll,850);
    const close=dialog.close;dialog.close=()=>{clearInterval(timer);close();};
    dialog.querySelector('[data-close]').onclick=dialog.close;input.oninput=only.onchange=draw;poll();
  }
  terminal(id) {
    const name='workspace-terminal-'+id;
    const dialog=overlay(name,'<header class="knowledge-head"><h2>Project terminal</h2><button class="btn sm" data-close>Close</button></header><pre class="workspace-extra-log"></pre><form><label>Terminal input <input></label><button class="btn sm">Send</button></form><p></p>','project-editor');
    const input=dialog.querySelector('input'),out=dialog.querySelector('pre'),status=dialog.querySelector('p');
    let pos=0,busy=false;
    const timer=setInterval(async()=>{
      if(busy)return;busy=true;
      try{
        const value=await api('/api/term_out',{id,pos});pos=value.pos;
        out.textContent=(out.textContent+value.data.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'')).slice(-80000);
        if(!value.alive){clearInterval(timer);status.textContent='Terminal exited.';}
      }catch(error){status.textContent=error.message;clearInterval(timer);}
      finally{busy=false;}
    },600);
    dialog.querySelector('form').onsubmit=event=>{event.preventDefault();this.run(()=>api('/api/term_in',{id,data:input.value+'\n'}));input.value='';};
    const close=dialog.close;dialog.close=()=>{clearInterval(timer);this.run(()=>api('/api/term_close',{id}));close();};
    dialog.querySelector('[data-close]').onclick=dialog.close;
  }
  async health() {
    const result=await this.api('dependencies');
    this.panel.append(projectNode('h3','Project health'));
    const tools=projectNode('div',null,'project-toolbar');
    for(const check of ['Build','npm audit','npm outdated','Python audit','Python outdated'])
      tools.append(projectButton(check,()=>this.run(async()=>{
        if(check!=='Build'&&!await confirmBox('Run the selected tool? It may contact the configured package registry.','Run'))return;
        this.stream(await this.api('health',{check}));
      })));
    this.panel.append(tools);
    for(const group of Object.entries(result)){
      if(!Array.isArray(group[1]))continue;
      this.panel.append(projectNode('h4',workspaceLabel(group[0])),projectNode('pre',JSON.stringify(group[1],null,2)));
    }
  }
  async projectChanges() {
    const panel=this.panel;
    const pathsField=['paths','Project-relative file paths, one per line','textarea'];
    const paths=data=>data.paths.split('\n').map(item=>item.trim()).filter(Boolean);
    const toolbar=projectNode('div',null,'project-toolbar');
    toolbar.append(projectButton('Export coding context',()=>this.fieldForm('workspace-context','Export selected local context',[pathsField],async fields=>{
      const result=await this.changes('context',{paths:paths(fields)});
      workspaceDownload(result.text,'highhx-project-context.md');
    })),projectButton('Create checkpoint',()=>this.fieldForm('workspace-checkpoint','Create project checkpoint',[
      ['title','Checkpoint name'],pathsField
    ],async fields=>{
      await this.changes('snapshot',{title:fields.title,paths:paths(fields)});await this.screen('changes');
    })),projectButton('Preview patch',()=>this.fieldForm('workspace-patch','Preview project changes',[
      ['format','Patch format','select',[['unified','Unified text diff'],['replace','Full-text replacement (JSON)']]],
      ['files','Patch contents','textarea']
    ],async fields=>this.patchPreview('patch',fields.format==='unified'?{patch:fields.files}:{files:JSON.parse(fields.files)}))),
    projectButton('Instruction files',()=>this.run(async()=>{
      const result=await this.changes('instructions');
      const filename=await new Promise(resolve=>{
        this.fieldForm('workspace-instruction-select','Instruction files',[
          ['path','File','select',result.items.map(name=>[name,name])]
        ],async fields=>resolve(fields.path));
      });
      const {files}=await this.changes('read',{paths:[filename]});
      this.fieldForm('workspace-instruction-editor','Edit '+filename,[['body','Instructions','textarea']],async fields=>{
        await this.patchPreview('patch',{files:{[filename]:fields.body}});
      },{body:files[filename]||''});
    })));
    toolbar.append(projectButton('Browse project files',()=>this.run(async()=>{
      const {items}=await this.changes('files');
      const picker=overlay('workspace-project-files','<header class="knowledge-head"><h2>Select project files</h2><button class="btn sm" data-close>Close</button></header><input placeholder="Filter project paths" aria-label="Filter project paths"><div class="workspace-extra-log"></div><button class="btn pri" data-export>Export selection</button>','project-editor');
      const list=picker.querySelector('div.workspace-extra-log'), filter=picker.querySelector('input'), selected=new Set();
      const draw=()=>{
        list.replaceChildren(...items.filter(name=>name.toLowerCase().includes(filter.value.toLowerCase())).slice(0,180).map(name=>{
          const label=projectNode('label'), check=projectNode('input');check.type='checkbox';check.checked=selected.has(name);
          check.onchange=()=>check.checked?selected.add(name):selected.delete(name);
          label.append(check,document.createTextNode(name));label.style.display='block';return label;
        }));
      };
      filter.oninput=draw;draw();picker.querySelector('[data-close]').onclick=picker.close;
      picker.querySelector('[data-export]').onclick=()=>this.run(async()=>{
        const result=await this.changes('context',{paths:[...selected]});workspaceDownload(result.text,'highhx-project-context.md');picker.close();
      });
    })));
    panel.append(toolbar,projectNode('h3','Project checkpoints'));
    for(const row of await this.changes('checkpoints')){
      const card=projectNode('section',null,'workspace-extra-card');
      card.append(projectNode('span',row.label+' · '+row.created),
        projectButton('Compare / restore',()=>this.run(()=>this.patchPreview('restore',{id:row.id}))));
      panel.append(card);
    }
  }
  async patchPreview(action, data) {
    const preview=await this.changes(action+'_preview',data);
    const dialog=overlay('workspace-patch-preview','<header class="knowledge-head"><h2>Compare project changes</h2><button class="btn sm" data-close>Close</button></header><pre class="workspace-extra-log"></pre><button class="btn pri" data-apply>Apply these changes</button><p aria-live="polite"></p>','project-editor');
    dialog.querySelector('pre').textContent=preview.diff||(preview.changed?'Empty file creation or deletion.':'The selected files already match.');
    dialog.querySelector('[data-close]').onclick=dialog.close;
    const apply=dialog.querySelector('[data-apply]');
    apply.disabled=!preview.changed;
    apply.onclick=async()=>{
      apply.disabled=true;
      try{
        const result=await this.changes(action,{...data,expected:preview.expected,confirmed:true});
        this.work.status.textContent=result.changed+' files updated. Recovery checkpoint '+result.checkpoint+'.';
        dialog.close();await this.screen('changes');
      }catch(error){dialog.querySelector('p').textContent=error.message;apply.disabled=false;}
    };
  }
  preview() {
    const panel=this.panel;
    const form=projectNode('form',null,'project-toolbar');
    const address=projectNode('input');address.type='url';address.setAttribute('aria-label','Local preview URL');address.required=true;
    const submit=projectNode('button','Preview');submit.className='btn sm';
    const interval=projectNode('select');interval.setAttribute('aria-label','Refresh interval');
    for(const [ms,label] of [[0,'Manual refresh'],[3000,'Every 3 seconds'],[10000,'Every 10 seconds']])interval.add(new Option(label,ms));
    const frame=projectNode('iframe');frame.title='Local application preview';frame.className='workspace-live-frame';
    frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';
    form.append(address,interval,submit);panel.append(form,frame);
    form.onsubmit=event=>{event.preventDefault();this.run(async()=>{
      const url=new URL(address.value);
      if(!['http:','https:'].includes(url.protocol)||!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||!url.port||url.username||url.password||url.origin===location.origin||url.port===location.port)
        throw new Error('Enter a loopback development URL with a separate port.');
      this.stop();frame.src=url.href;
      if(Number(interval.value))this.timer=setInterval(()=>{if(frame.isConnected)frame.src=url.href;else this.stop();},Number(interval.value));
    });};
    panel.append(projectButton('Inspect served HTML',()=>this.run(async()=>{
      const result=await this.api('inspect_html',{url:address.value});
      this.inspect(result.text);
    })));
    panel.append(projectButton('Inspect project HTML',()=>this.fieldForm('workspace-inspect-file','Inspect a project HTML file',[
      ['path','Project-relative HTML file']
    ],async fields=>{
      if(!/\.html?$/i.test(fields.path))throw new Error('Choose an HTML file.');
      const {files}=await this.changes('read',{paths:[fields.path]});
      if(files[fields.path]===null)throw new Error('The HTML file does not exist.');
      this.inspect(files[fields.path]);
    })));
  }
  inspect(source) {
    const documentText=new DOMParser().parseFromString(source,'text/html');
    for(const node of documentText.querySelectorAll('script,iframe,object,embed,link,base,meta'))node.remove();
    for(const node of documentText.querySelectorAll('*')){
      for(const attribute of [...node.attributes])if(attribute.name.startsWith('on')||['src','srcset','href','action','formaction','ping','background'].includes(attribute.name))node.removeAttribute(attribute.name);
    }
    const dialog=overlay('workspace-inspector','<header class="knowledge-head"><h2>Visual HTML inspector</h2><button class="btn sm" data-close>Close</button></header><iframe class="workspace-live-frame" sandbox="allow-same-origin" title="Inspectable document"></iframe><pre class="workspace-extra-log" aria-live="polite"></pre>','project-editor');
    const frame=dialog.querySelector('iframe'), output=dialog.querySelector('pre');
    const restriction=documentText.createElement('meta');
    restriction.httpEquiv='Content-Security-Policy';restriction.content="default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'";
    documentText.head.prepend(restriction);
    frame.onload=()=>{
      let selected,outline;
      frame.contentDocument?.addEventListener('click',event=>{
        event.preventDefault();event.stopPropagation();
        const node=event.target;
        if(selected)selected.style.outline=outline;
        selected=node;outline=node.style.outline;node.style.outline='2px solid #528abc';
        const style=frame.contentWindow.getComputedStyle(node), box=node.getBoundingClientRect();
        output.textContent=node.tagName.toLowerCase()+' '+node.className+'\n'+Math.round(box.width)+' × '+Math.round(box.height)+' px\n'+
          ['display','position','color','font-size','margin','padding','grid-template-columns','flex-direction'].map(key=>key+': '+style.getPropertyValue(key)).join('\n');
      },true);
    };
    frame.srcdoc='<!doctype html>'+documentText.documentElement.outerHTML;
    dialog.querySelector('[data-close]').onclick=dialog.close;
  }
  async mocks() {
    const panel=this.panel;
    const [items,running]=await Promise.all([this.mock('list'),this.mock('status')]);
    const edit=row=>this.fieldForm('workspace-mock-config','Configure mock endpoints',[
      ['name','Configuration name'],['routes','Routes as JSON (method, path, status, delay, headers, body)','textarea']
    ],async fields=>{await this.mock('save',{name:fields.name,routes:JSON.parse(fields.routes)});await this.screen('mock');},
    {name:row?.name||'',routes:row?JSON.stringify(row.routes,null,2):''});
    panel.append(projectButton('New endpoint configuration',()=>edit()));
    if(running.url)panel.append(projectNode('p','Running at '+running.url),
      projectButton('Copy authorization header',()=>this.run(()=>WorkspacePlatform.clipboard.write('Authorization: Bearer '+running.token))),
      projectButton('Stop mock server',()=>this.run(async()=>{await this.mock('stop');await this.screen('mock');})));
    for(const row of items){
      const card=projectNode('section',null,'workspace-extra-card');
      card.append(projectNode('span',row.name+' · '+row.routes.length+' routes'),projectButton('Edit',()=>edit(row)),
        projectButton('Start mock server',()=>this.run(async()=>{await this.mock('start',{name:row.name,port:0});await this.screen('mock');})));
      panel.append(card);
    }
  }
}
