async function openCollaboration(){
  if($('#collaboration-workspace')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('collaboration-workspace',`
    <header class="knowledge-head"><h2>Collaboration</h2><button class="btn sm" data-close>Close</button></header>
    <div class="project-toolbar"><label>Room <select data-rooms></select></label><button class="btn sm" data-new>New room</button>
      <button class="btn sm" data-publish disabled>Publish to linked note</button></div>
    <p aria-live="polite" data-status></p><div data-client hidden></div>`,'collab-dialog');
  const frame=dialog.querySelector('.dlg'),choose=dialog.querySelector('[data-rooms]'),status=dialog.querySelector('[data-status]'),
    region=dialog.querySelector('[data-client]'),publish=dialog.querySelector('[data-publish]');
  frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','Collaboration');
  const send=data=>api('/api/collaboration',data),client=new SharedRoomClient(region,send);
  const transport=await send({action:'transport'});
  status.textContent=transport.error||(!transport.origin?'Configure the HTTPS collaboration listener to invite another browser.':'');
  client.onstate=state=>{publish.disabled=!state.source;};
  client.oninvite=code=>{client.element('code').textContent=transport.origin?transport.origin+'/#'+code:code;};
  const close=dialog.close;
  dialog.close=()=>{client.pause();close();$('#fCollaborate').focus();};
  dialog.querySelector('[data-close]').onclick=dialog.close;
  const select=async id=>{
    if(client.pending&&!confirm('Switch rooms? Your unsent draft remains on this device.')){choose.value=client.room;return;}
    region.hidden=!id;publish.disabled=true;
    if(id)await client.open(id);
    else client.pause();
  };
  const refresh=async id=>{
    const rooms=await send({action:'list'});
    choose.replaceChildren(new Option('Choose a room',''),...rooms.map(room=>new Option(room.workspace+' / '+room.title,room.id)));
    choose.value=id||'';
  };
  choose.onchange=()=>select(choose.value).catch(error=>{status.textContent=error.message;});
  publish.onclick=async()=>{
    try{
      if(client.pending)throw new Error('Wait for shared changes to sync before publishing.');
      if(!await confirmBox('Publish this room’s Markdown to the linked vault note?','Publish'))return;
      await flush();
      await client.request('publish');await loadTree();
      if(cur&&view==='note')await openNote(cur.path);
      status.textContent='Shared Markdown published.';
    }catch(error){status.textContent=error.message;}
  };
  dialog.querySelector('[data-new]').onclick=async()=>{
    const setup=new ProjectEditor(null).form('new-collaboration-room','New collaboration room',`
      <label>Room title <input name="title" required maxlength="150"></label><label>Workspace <select name="space"><option value="">Create a workspace</option></select></label><label>New workspace name <input name="workspace" maxlength="150"></label>
      <label>Initial note <select name="path"></select></label>`,'Create room');
    const picker=setup.form.elements.path,spaces=setup.form.elements.space;
    try{
      const rooms=await send({action:'list'});
      for(const [id,title] of new Map(rooms.map(room=>[room.space,room.workspace])))spaces.add(new Option(title,id));
    }catch(error){setup.error.textContent=error.message;}
    spaces.onchange=()=>{setup.form.elements.workspace.closest('label').hidden=Boolean(spaces.value);};
    picker.replaceChildren(new Option('Blank shared note',''),...allNotes().slice(0,1000).map(note=>new Option(note.title,note.path)));
    if(cur){picker.value=cur.path;setup.form.elements.title.value=$('#title')?.value||'';}
    new ProjectEditor(null).submit(setup,async fields=>{
      await flush();
      const room=await send({action:'create',...Object.fromEntries(fields)});
      await refresh(room.id);await select(room.id);
    });
  };
  try{await refresh();}
  catch(error){status.textContent=error.message;}
}
$('#fCollaborate').onclick=()=>openCollaboration().catch(error=>toast(error.message,4500));
