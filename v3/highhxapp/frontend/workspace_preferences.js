const WorkspaceDrafts={
  key(path){return 'recovery-note:'+D.root+':'+path;},
  persist(path,content,mtime){
    if(D.role&&D.role!=='owner')return;
    if(content.length>350000)return;
    try{localStorage.setItem(this.key(path),JSON.stringify({content,mtime,at:Date.now()}));}
    catch(error){if(!this.notified){this.notified=true;toast('Draft recovery storage is full. Keep this note open until it saves.');}}
  },
  clean(path,content){
    const key=this.key(path),draft=this.get(path);
    if(draft?.content===content)localStorage.removeItem(key);
  },
  get(path){
    try{return JSON.parse(localStorage.getItem(this.key(path))||'null');}
    catch{return null;}
  },
  async offer(note,content){
    const draft=this.get(note.path);
    if(!draft||D.role&&D.role!=='owner')return;
    if(draft.content===content){this.clean(note.path,content);return;}
    if(cur!==note)return;
    const message=draft.mtime===note.mtime?'Restore recovered unsaved edits?':'A recovered draft and a changed file are both available. Open the draft for comparison before saving.';
    const open=await confirmBox(message,'Review draft');
    if(!open||cur!==note)return;
    const dialog=overlay('recovered-note','<header class="knowledge-head"><h2>Recovered note draft</h2><button class="btn sm" data-close>Close</button></header><div class="source-panes"><label>Saved Markdown<textarea readonly data-saved></textarea></label><label>Recovered Markdown<textarea data-draft></textarea></label></div><div class="project-toolbar"><button class="btn sm" data-export>Export recovered Markdown</button><button class="btn pri" data-use>Use draft in editor</button><button class="btn sm" data-discard>Discard recovered copy</button></div>','source-dialog');
    dialog.querySelector('[data-saved]').value=content;
    const input=dialog.querySelector('[data-draft]');input.value=draft.content;
    dialog.querySelector('[data-close]').onclick=dialog.close;
    dialog.querySelector('[data-export]').onclick=()=>downloadCanvasFile(new Blob([input.value],{type:'text/markdown'}),'recovered-note.md');
    dialog.querySelector('[data-discard]').onclick=async()=>{
      if(await confirmBox('Discard this recovered draft permanently?','Discard',true)){this.clean(note.path,draft.content);dialog.close();}
    };
    dialog.querySelector('[data-use]').onclick=()=>{
      if(cur!==note||dirty)return toast('Return to the original note before applying its draft.');
      const [title,...body]=input.value.split('\n');$('#title').value=title;
      blocks=parseBody(body.join('\n'),note.folder==='Daily');renderBlocks();markDirty();dialog.close();
    };
  }
};

async function openStorageHealth(){
  const dialog=overlay('storage-health','<header class="knowledge-head"><h2>Database integrity and migrations</h2><button class="btn sm">Close</button></header><p role="status">Checking…</p><section></section>','project-editor');
  dialog.querySelector('button').onclick=dialog.close;
  const status=dialog.querySelector('[role="status"]'),region=dialog.querySelector('section');
  try{
    const result=await api('/api/database_health',{});
    status.textContent=result.databases.length?`${result.databases.length} databases inspected.`:'No structured vault databases yet.';
    for(const database of result.databases){
      const card=projectNode('details');
      card.append(projectNode('summary',database.name+' · '+(database.error?'Integrity issue':'Schema '+database.schema)));
      if(database.error)card.append(projectNode('p',database.error));
      else for(const step of database.history)card.append(projectNode('p',`Schema ${step.version} · ${step.kind} · ${step.time}${step.backup?' · Backup '+step.backup:''}`));
      region.append(card);
    }
  }catch(error){status.textContent=error.message;}
}

function applyWorkspaceLayout(){
  const layout=store.get('workspace-layout','standard');
  document.documentElement.dataset.workspaceLayout=layout;
  document.documentElement.dataset.reducedMotion=String(store.get('force-reduced-motion',false));
}

function bindWorkspacePreferences(dialog){
  applyWorkspaceLayout();
  const body=dialog.querySelector('.stl')||dialog.querySelector('.stb');
  if(!body)return;
  const search=projectNode('input');
  search.type='search';search.placeholder='Search settings';search.className='settings-search';
  search.setAttribute('aria-label','Search settings');
  dialog.querySelector('.sth').after(search);
  const sections=Array.from(body.querySelectorAll('section'));
  const visible=body.querySelector('.stc')||body;
  const status=highhElement('p',{className:'hh-settings-no-results',attrs:{role:'status'}});
  search.after(status);
  status.hidden=true;
  let previous=null;
  search.oninput=()=>{
    const query=search.value.toLowerCase().trim();
    if(query){
      if(previous===null)previous=store.get('sttab','Appearance');
      for(const section of sections)visible.append(section);
      body.classList.add('settings-searching');
      let matching=0;
      const terms=query.split(/\s+/);
      for(const section of sections){
        const text=section.textContent.toLowerCase();
        const match=terms.every(word=>text.includes(word));
        section.classList.toggle('settings-search-hidden',!match);
        if(match)matching++;
      }
      status.textContent='No matching settings.';
      status.hidden=matching>0;
    }else{
      status.hidden=true;
      body.classList.remove('settings-searching');
      for(const section of sections)section.classList.remove('settings-search-hidden');
      if(previous!==null&&dialog._show)dialog._show(previous);
      previous=null;
    }
  };
  const nav=body.querySelector('nav');
  if(nav)nav.addEventListener('click',event=>{
    if(!search.value||!event.target.closest('button'))return;
    search.value='';search.oninput();
  },true);
  const layout=dialog.querySelector('#workspaceLayout'),motion=dialog.querySelector('#workspaceMotion');
  if(!layout||!motion)return;
  layout.value=store.get('workspace-layout','standard');motion.checked=store.get('force-reduced-motion',false);
  layout.onchange=()=>{store.set('workspace-layout',layout.value);applyWorkspaceLayout();};
  motion.onchange=()=>{store.set('force-reduced-motion',motion.checked);applyWorkspaceLayout();};
  dialog.querySelector('#storageHealth').onclick=openStorageHealth;
  dialog.querySelector('#backgroundQueue').onclick=openBackgroundQueue;
  dialog.querySelector('#securityEvents').onclick=openSecurityAudit;
  HighhTheme.bind(dialog);
}
applyWorkspaceLayout();

window.__highhxOpenNote = async ({path})=>{
  try{await loadTree();await openNote(path);}
  catch(error){toast(error.message);}
};

function nativeWorkspaceActions(){
  if(!nat)return;
  const share=projectButton('Share note',()=>{
    if(!cur||view!=='note'){toast('Open a note first.');return;}
    Promise.resolve(WorkspacePlatform.window.share(fullText())).catch(error=>toast(error.message));
  });
  share.className='btn sm pbtn'+(['note','empty'].includes(view)?'':' hide');
  $('#bListen')?.before(share);
}
nativeWorkspaceActions();

function openBackgroundQueue(){
  if($('#background-jobs')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('background-jobs',`
    <header class="knowledge-head"><h2>Background jobs</h2><button class="btn sm" data-close>Close</button></header>
    <div class="project-toolbar"><label>Job <select data-kind><option value="search-rebuild">Rebuild search index</option>
      <option value="backup">Create vault backup</option><option value="sync">Synchronize vault files</option></select></label>
    <label>Priority <select data-priority><option value="0">Normal</option><option value="8">High</option><option value="-5">Low</option></select></label>
    <button class="btn sm" data-start>Add to queue</button></div><p role="status"></p><section data-jobs></section>`,'package-dialog');
  const status=dialog.querySelector('[role="status"]'),section=dialog.querySelector('[data-jobs]'),base=dialog.close;
  let timer=null,busy=false;
  const apiJob=(action,params={})=>api('/api/background_jobs',{action,...params});
  dialog.close=()=>{clearTimeout(timer);base();};
  const render=async()=>{
    if(busy||!dialog.isConnected)return;
    busy=true;
    try{
      const rows=await apiJob('list'),elements=[];
      for(const item of rows){
        const entry=projectNode('article',null,'market-row');
        entry.append(projectNode('strong',item.kind.replaceAll('-',' ')),projectNode('p',item.state+' · '+item.detail));
        if(item.state==='running'||item.state==='cancelling'){
          const progress=projectNode('progress');progress.max=100;progress.value=item.progress;progress.setAttribute('aria-label','Job progress');entry.append(progress);
        }
        if(['running','queued'].includes(item.state))entry.append(projectButton('Cancel',()=>mutate('cancel',{id:item.id})));
        if(['failed','cancelled'].includes(item.state))entry.append(projectButton('Retry',()=>mutate('retry',{id:item.id})));
        if(item.result?.summary)entry.append(projectNode('p',item.result.summary));
        for(const error of item.result?.errors||[])entry.append(projectNode('p',error.path+' · '+error.message));
        elements.push(entry);
      }
      section.replaceChildren(...(elements.length?elements:[projectNode('p','No background jobs.')]));
    }catch(error){status.textContent=error.message;}
    finally{busy=false;if(dialog.isConnected)timer=setTimeout(render,1500);}
  };
  const mutate=async(job,fields)=>{
    try{await apiJob(job,fields);clearTimeout(timer);await render();}
    catch(error){status.textContent=error.message;}
  };
  dialog.querySelector('[data-close]').onclick=dialog.close;
  dialog.querySelector('[data-start]').onclick=()=>mutate('enqueue',{
    kind:dialog.querySelector('[data-kind]').value,priority:Number(dialog.querySelector('[data-priority]').value)
  });
  render();
}

class VirtualRows {
  constructor(container,options={}){
    this.container=container;this.height=options.height||44;this.buffer=options.buffer||5;
    this.spacer=projectNode('div');this.spacer.className='virtual-row-spacer';
    this.viewport=projectNode('div');this.viewport.className='virtual-row-window';
    this.spacer.append(this.viewport);container.replaceChildren(this.spacer);
    container.classList.add('virtual-row-container');
    this.onScroll=()=>{if(!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=null;this.draw();});};
    container.addEventListener('scroll',this.onScroll,{passive:true});
    this.resize=new ResizeObserver(this.onScroll);this.resize.observe(container);
  }
  set(rows,render){
    this.rows=rows;this.render=render;this.spacer.style.height=rows.length*this.height+'px';
    this.container.scrollTop=0;this.draw();
  }
  draw(){
    if(!this.rows)return;
    const height=this.container.clientHeight||350;
    const from=Math.max(0,Math.floor(this.container.scrollTop/this.height)-this.buffer);
    const to=Math.min(this.rows.length,from+Math.ceil(height/this.height)+this.buffer*2);
    this.viewport.style.top=from*this.height+'px';
    const visible=this.rows.slice(from,to).map((item,index)=>{
      const result=this.render(item,from+index);
      result.setAttribute('aria-posinset',from+index+1);result.setAttribute('aria-setsize',this.rows.length);
      result.style.height=this.height+'px';return result;
    });
    this.viewport.replaceChildren(...visible);
  }
  close(){
    if(this.frame)cancelAnimationFrame(this.frame);
    this.container.removeEventListener('scroll',this.onScroll);this.resize.disconnect();
  }
}

async function openSecurityAudit(){
  const dialog=overlay('security-audit','<header class="knowledge-head"><h2>Local security activity</h2><button class="btn sm">Close</button></header><p role="status">Loading…</p><div role="list"></div>','package-dialog');
  const result=await api('/api/security_audit',{}).catch(error=>({error:error.message}));
  const status=dialog.querySelector('[role="status"]'),dismiss=dialog.close;
  let virtual=null;
  dialog.close=()=>{virtual?.close();dismiss();};
  dialog.querySelector('button').onclick=dialog.close;
  if(result.error){status.textContent=result.error;return;}
  status.textContent=result.events.length?`${result.events.length} recent events`:'No security events recorded.';
  if(!result.events.length)return;
  const list=dialog.querySelector('[role="list"]');
  virtual=new VirtualRows(list,{height:45});
  virtual.set(result.events,event=>{
    const row=projectNode('div',null,'security-audit-row');row.setAttribute('role','listitem');
    row.append(projectNode('time',new Date(event.time*1000).toLocaleString()),
      projectNode('span',event.route.replace('/api/','')+' '+(event.operation||'')),
      projectNode('span',event.role+' · HTTP '+event.status));
    return row;
  });
}
