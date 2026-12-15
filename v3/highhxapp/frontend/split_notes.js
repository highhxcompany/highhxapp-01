class SplitNotes {
  constructor(dialog,notes){
    this.dialog=dialog;this.notes=notes;this.panes=[];this.busy=false;
  }
  setup(host,selected){
    const picker=host.querySelector('select'),source=host.querySelector('textarea'),status=host.querySelector('[role="status"]');
    const pane={host,picker,source,status,path:'',revision:null,original:'',generation:0};
    picker.replaceChildren(new Option('Choose a note',''),...this.notes.map(note=>new Option(note.title+' · '+note.folder,note.path)));
    host.querySelector('button').onclick=()=>this.save(pane);
    picker.onchange=()=>this.load(pane,picker.value);
    source.oninput=()=>{status.textContent='Unsaved changes';};
    this.panes.push(pane);
    return this.load(pane,selected);
  }
  async load(pane,path){
    if(this.busy)return;
    const other=this.panes.find(item=>item!==pane);
    if(other?.path===path&&path){
      pane.picker.value=pane.path;pane.status.textContent='Choose a different note for this pane.';return;
    }
    if(pane.source.value!==pane.original&&!await confirmBox('Discard this pane’s unsaved edits?','Discard',true)){
      pane.picker.value=pane.path;return;
    }
    const generation=++pane.generation;
    pane.picker.value=path;pane.status.textContent='Opening…';pane.source.disabled=true;
    try{
      const loaded=path?await api('/api/note?raw=1&path='+encodeURIComponent(path)):null;
      if(generation!==pane.generation)return;
      pane.path=path;pane.revision=loaded?.mtime;pane.original=pane.source.value=loaded?.content||'';
      pane.status.textContent=path?'Ready':'Choose a note.';
    }catch(error){pane.status.textContent=error.message;pane.picker.value=pane.path;}
    finally{if(generation===pane.generation)pane.source.disabled=!pane.path;}
  }
  async save(pane){
    if(this.busy||!pane.path||pane.source.value===pane.original)return;
    this.busy=true;pane.status.textContent='Saving…';pane.source.readOnly=true;
    try{
      const updated=await api('/api/save',{path:pane.path,content:pane.source.value,base:pane.revision,raw:true});
      if(updated.conflict)throw new Error('This note changed externally. Copy your draft and reopen the note.');
      const old=pane.path;
      pane.path=updated.path;pane.revision=updated.mtime;pane.original=pane.source.value;
      for(const view of this.panes){
        const option=Array.from(view.picker.options).find(option=>option.value===old);
        if(option){option.value=updated.path;option.textContent=updated.path;}
        view.picker.value=view.path;
      }
      if(cur?.path===old)cur=null;
      await loadTree();
      pane.status.textContent='Saved';
    }catch(error){pane.status.textContent=error.message;}
    finally{pane.source.readOnly=false;this.busy=false;}
  }
  async close(dismiss){
    if(this.busy)return;
    if(this.panes.some(pane=>pane.source.value!==pane.original)&&!await confirmBox('Discard unsaved split-pane edits?','Discard',true))return;
    const selection=this.panes[0].path;
    dismiss();
    if(!cur&&selection)await openNote(selection);
    $('#bSplitNote')?.focus();
  }
}

async function openSplitNotes(){
  if($('#split-notes')||(D.role&&D.role!=='owner'))return;
  await flush();if(dirty||cur?.hold)return;
  const pane=label=>`<section aria-label="${label}"><label>${label}<select></select></label><textarea spellcheck="false" aria-label="${label} Markdown"></textarea><footer><small role="status"></small><button class="btn sm">Save pane</button></footer></section>`;
  const dialog=overlay('split-notes',`
    <header class="knowledge-head"><h2>Split note editor</h2><button class="btn sm" data-close>Close</button></header>
    <div class="split-note-panes">${pane('Left note')}${pane('Right note')}</div>`,'split-note-dialog');
  const frame=dialog.querySelector('.dlg');frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','Split note editor');
  const work=new SplitNotes(dialog,allNotes().slice(0,2000)),close=dialog.close;
  dialog.close=()=>work.close(close);
  dialog.querySelector('[data-close]').onclick=dialog.close;
  const [left,right]=dialog.querySelectorAll('.split-note-panes section');
  await work.setup(left,cur?.path||'');await work.setup(right,'');
}
$('#bSplitNote').onclick=()=>openSplitNotes().catch(error=>toast(error.message));

function wireSyncedBlock(node,origin){
  const {note,anchor}=resolveNoteReference(node.dataset.ref,origin);
  const body=node.querySelector('.note-embed-body');
  if(!note||!anchor.startsWith('^')){body.textContent='This synced block reference is unavailable.';return;}
  const options={path:note.path,id:anchor.slice(1)};
  const controls=projectNode('div',null,'project-toolbar');
  let current=null;
  const render=async()=>{
    try{
      current=await api('/api/synced_block',{action:'load',...options});
      body.innerHTML=MD.render(current.content,{resolve:wikiResolve,embeds:false});
      hydrateNoteDiagrams(body);
    }catch(error){body.textContent=error.message;}
  };
  const edit=projectButton('Edit synced block',async()=>{
    if(!current)return;
    const forms=new ProjectEditor(null),setup=forms.form('edit-synced-block','Edit synced block','<label>Shared Markdown <textarea name="content" rows="8"></textarea></label>');
    setup.form.elements.content.value=current.content;
    forms.submit(setup,async fields=>{
      if(cur?.path===note.path){
        await flush();
        if(dirty||cur?.hold)throw new Error('Resolve the open source note before editing its synced block.');
      }
      const result=await api('/api/synced_block',{action:'save',...options,content:fields.get('content'),revision:current.revision});
      if(cur?.path===note.path){cur=null;await openNote(note.path);}
      for(const item of document.querySelectorAll('.note-embed[data-sync][data-ref]')){
        const target=resolveNoteReference(item.dataset.ref,origin);
        if(target.note?.path===note.path&&target.anchor===anchor)item.dispatchEvent(new Event('highhx-sync-block-updated'));
      }
      current=result;await render();
    });
  });
  if(!D.role||D.role==='owner')controls.append(edit);
  controls.append(projectButton('Refresh block',render));
  node.querySelector('a').onclick=event=>{event.preventDefault();jumpToNoteAnchor(note.path,anchor);};
  node.addEventListener('highhx-sync-block-updated',render);
  node.append(controls);render();
}
