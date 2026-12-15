const PackageExtensions={
  entries:[],
  request(action,data={}){return api('/api/package_registry',{action,...data});},
  async refresh(){
    if(D.role&&D.role!=='owner')return;
    this.entries=await this.request('extensions');
    this.editor();
    if(view==='empty')renderHome();
  },
  button(plugin,command){
    return projectButton(command.label,()=>this.run(plugin.id,command).catch(error=>toast(error.message,5000)));
  },
  editor(){
    document.querySelectorAll('[data-package-editor]').forEach(node=>node.remove());
    const anchor=$('#bListen');
    if(!anchor)return;
    for(const plugin of this.entries){
      for(const command of plugin.commands){
        if(command.event||!command.surfaces?.includes('editor'))continue;
        const button=this.button(plugin,command);
        button.className='btn sm pbtn'+(['note','empty'].includes(view)?'':' hide');
        button.dataset.packageEditor='1';anchor.before(button);
      }
    }
  },
  cards(host){
    for(const plugin of this.entries){
      for(const command of plugin.commands.filter(item=>item.surfaces?.includes('dashboard')&&!item.event)){
        const node=projectNode('section',null,'hcard');
        node.append(projectNode('h4',command.label),this.button(plugin,command));
        host.append(node);
      }
    }
  },
  surfaces(surface,parent){
    for(const plugin of this.entries){
      for(const command of plugin.commands.filter(item=>!item.event&&item.surfaces?.includes(surface))){
        parent.append(this.button(plugin,command));
      }
    }
  },
  async fields(command){
    if(command.operation==='import-text'){
      return await new Promise((resolve,reject)=>{
        const setup=new ProjectEditor(null).form('package-import-text','Import text using '+command.label,
          '<label>Text file <input name="file" type="file" accept=".md,.txt,.csv,.json" required></label>','Import text');
        const dismiss=setup.dialog.close;
        const close=()=>{dismiss();resolve(null);};
        setup.dialog.close=close;setup.dialog.querySelector('[data-close]').onclick=close;
        setup.form.onsubmit=async event=>{
          event.preventDefault();
          const file=setup.form.elements.file.files[0];
          if(!file||file.size>400000){setup.error.textContent='Choose a text file up to 400 KB.';return;}
          try{const text=await file.text();dismiss();resolve({text});}catch(error){dismiss();reject(error);}
        };
      });
    }
    if(['report','word-count','export-text'].includes(command.operation)){
      if(!cur||view!=='note')throw new Error('Open a note to run this command.');
      return {text:fullText()};
    }
    return {};
  },
  async run(id,command){
    const input=await this.fields(command);
    if(!input)return;
    const effect=await this.request('invoke',{id,command:command.id,input});
    await this.effect(effect,command.label);
  },
  async effect(effect,title,quiet=false){
    if(effect.operation==='message'){if(!quiet)toast(effect.text);return;}
    if(effect.operation==='report'||effect.operation==='panel'){
      if(quiet)return;
      const panel=overlay('package-panel','<header class="knowledge-head"><h2></h2><button class="btn sm">Close</button></header><pre></pre>','package-dialog');
      panel.querySelector('h2').textContent=title;panel.querySelector('pre').textContent=effect.text;
      panel.querySelector('button').onclick=panel.close;return;
    }
    if(effect.operation==='download'){
      downloadCanvasFile(new Blob([effect.text],{type:'text/plain;charset=utf-8'}),'note-export.'+effect.extension);return;
    }
    if(effect.operation==='theme'){
      S.theme=effect.mode==='system'?'auto':effect.mode;
      store.set('theme',S.theme);store.set('accent',effect.accent);
      applySettings();applyAccent();toast('Theme applied.');return;
    }
    if(effect.operation==='database-view'){
      const folder=D.folders.find(item=>item.name===effect.folder);
      if(!folder)throw new Error('This package database folder is unavailable.');
      const rows=allNotes().filter(note=>note.folder===folder.name);
      rows.sort(effect.sort==='date'?(a,b)=>(b.mtime||0)-(a.mtime||0):(a,b)=>a.title.localeCompare(b.title));
      const listing=overlay('package-database-view','<header class="knowledge-head"><h2></h2><button class="btn sm" data-close>Close</button></header><div data-results></div>','package-dialog');
      listing.querySelector('h2').textContent=title;
      listing.querySelector('[data-close]').onclick=listing.close;
      const results=listing.querySelector('[data-results]');
      results.append(projectButton('Open full database',()=>{listing.close();openDb(folder.name);}));
      for(const note of rows.slice(0,250))results.append(projectButton(note.title,()=>{listing.close();openNote(note.path);}));
      if(!rows.length)results.append(projectNode('p','No records in this folder.'));
      return;
    }
    if(effect.operation==='canvas-card'){
      const name=await promptBox('New canvas for '+title,title,'Create canvas');
      if(!name)return;
      const response=await api('/api/canvas',{action:'create',title:name,document:{nodes:[
        {id:crypto.randomUUID().replaceAll('-',''),type:'text',x:32,y:32,width:360,height:200,text:effect.text}
      ],edges:[]}});
      store.set('lastCanvas',response.name);await openCanvasWorkspace();return;
    }
    if(effect.operation==='template'){
      const former=cur;
      const folder=cur?.folder||'Inbox';
      if(!await confirmBox('Create a note from '+title+'?', 'Create note'))return;
      await newNote(folder);
      if(!cur||cur===former||view!=='note')throw new Error('Could not open the new note.');
      Jot.insert(effect.text);await flush();return;
    }
    if(effect.operation==='append'){
      if(!cur||view!=='note')throw new Error('Open a note before appending content.');
      const note=cur;
      if(await confirmBox('Append content from '+title+' to the current note?', 'Append')&&cur===note){
        Jot.insert(effect.text);await flush();
      }
    }
  },
  async event(name,details){
    if(D.role&&D.role!=='owner')return;
    for(const plugin of this.entries){
      for(const command of plugin.commands.filter(item=>item.event===name)){
        try{
          const input=await this.fields(command);
          const effect=await this.request('invoke',{id:plugin.id,command:command.id,input});
          // Keep passive events within the application and show feedback only for the active note.
          if(cur?.path===details?.path&&effect.text)toast(command.label+' · '+effect.text.split('\n').find(Boolean));
        }catch(error){toast(command.label+': '+error.message,4500);}
      }
    }
  }
};
function packageLaunchSurface(){
  const panel=overlay('package-surfaces','<header class="knowledge-head"><h2>Package commands</h2><button class="btn sm">Close</button></header><div data-actions></div>','package-dialog');
  panel.querySelector('button').onclick=panel.close;
  const group=panel.querySelector('[data-actions]');
  PackageExtensions.surfaces('menu',group);
  if(!group.children.length)group.append(projectNode('p','No installed package contributes a menu command.'));
}
document.addEventListener('keydown',event=>{
  if(D.role&&D.role!=='owner'||document.querySelector('.overlay')||!event.altKey||!(event.metaKey||event.ctrlKey))return;
  const key=ideChord(event);
  const matches=PackageExtensions.entries.flatMap(plugin=>plugin.commands.filter(command=>!command.event&&command.shortcut===key).map(command=>[plugin,command]));
  if(matches.length===1){
    event.preventDefault();
    const [plugin,command]=matches[0];
    PackageExtensions.run(plugin.id,command).catch(error=>toast(error.message,4500));
  }
});
Jot.on('save',details=>PackageExtensions.event('note-saved',details));
