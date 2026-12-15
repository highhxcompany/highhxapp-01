async function openVaultWorkspace(){
  if($('#vault-workspace')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('vault-workspace',`
    <header class="knowledge-head"><h2>Vaults and workspaces</h2><button class="btn sm" data-close>Close</button></header>
    <div class="project-toolbar"><button class="btn sm" data-new>Add vault profile</button>
      <button class="btn sm" data-import>Import Obsidian ZIP</button><button class="btn sm" data-export>Export Obsidian ZIP</button></div>
    <p data-status aria-live="polite"></p><section data-vaults aria-label="Vault profiles"></section>`,'project-editor');
  const frame=dialog.querySelector('.dlg');frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','Vaults and workspaces');
  const status=dialog.querySelector('[data-status]'),list=dialog.querySelector('[data-vaults]'),forms=new ProjectEditor(null);
  const message=text=>{status.textContent=text;};
  const request=(action,data={})=>api('/api/vault_profiles',{action,...data});
  const action=async handler=>{try{await handler();}catch(error){message(error.message);}};
  async function refresh(){
    list.replaceChildren();
    for(const profile of await request('list')){
      const row=projectNode('div',null,'project-toolbar');
      row.append(projectNode('strong',profile.name),projectNode('small',profile.folder));
      row.append(projectButton('Open workspace',()=>action(async()=>{
        const result=await request('open',{id:profile.id});
        const destination=result.url+'#layout='+encodeURIComponent(result.layout);
        const link=projectNode('a','Open '+profile.name);
        link.href=destination;link.target='_blank';link.rel='noopener';
        status.replaceChildren(link);link.click();
      })),projectButton('Edit profile',()=>edit(profile)),projectButton('Stop vault service',()=>action(async()=>{
        if(!await confirmBox('Stop the other vault after saving edits in that window?','Stop'))return;
        await request('close',{id:profile.id});message('Vault service stopped.');
      })),projectButton('Remove profile',()=>action(async()=>{
        if(!await confirmBox('Remove this profile from the launcher?','Remove'))return;
        await request('remove',{id:profile.id});await refresh();
      })));
      list.append(row);
    }
    if(!list.children.length)list.append(projectNode('p','Add a profile for another local Markdown vault.'));
  }
  function edit(profile){
    const setup=forms.form('vault-profile-editor',profile?'Edit vault profile':'Add vault profile',`
      <label>Name <input name="name" required maxlength="120"></label><label>Existing vault folder <input name="folder" required></label>
      <label>Layout <select name="layout"><option value="standard">Standard</option><option value="compact">Compact</option><option value="focus">Focus</option></select></label>`);
    if(profile)for(const field of ['name','folder','layout'])setup.form.elements[field].value=profile[field];
    forms.submit(setup,async fields=>{await request('save',Object.fromEntries(fields));await refresh();message('Vault profile saved.');});
  }
  dialog.querySelector('[data-close]').onclick=dialog.close;
  dialog.querySelector('[data-new]').onclick=()=>edit();
  dialog.querySelector('[data-import]').onclick=()=>{
    const setup=forms.form('obsidian-import','Import Obsidian vault',
      '<label>Vault ZIP <input type="file" name="file" accept=".zip" required></label><label>New folder name <input name="folder" required maxlength="80"></label>','Import vault');
    forms.submit(setup,async fields=>{
      const file=fields.get('file');
      if(file.size>18*1024*1024)throw new Error('Vault ZIP files are limited to 18 MiB.');
      const encoded=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(String(reader.result).split(',',2)[1]);reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(file);
      });
      const output=await api('/api/portable_vault_import',{folder:fields.get('folder'),base64:encoded});
      await loadTree();message(`Imported ${output.notes} notes and ${output.attachments} attachments into ${output.folder}.`);
    });
  };
  dialog.querySelector('[data-export]').onclick=()=>action(async()=>{
    await flush();
    if(dirty||cur?.hold)throw new Error('Save the current note before exporting.');
    const link=projectNode('a');link.href='/api/portable_vault_export';link.download='HIGHHXAPP-Obsidian.zip';link.click();
    message('Preparing the Obsidian ZIP.');
  });
  await action(refresh);
}
$('#fVaults').onclick=openVaultWorkspace;
const initialLayout=location.hash.match(/^#layout=(standard|compact|focus)$/);
if(initialLayout){
  store.set('workspace-layout',initialLayout[1]);applyWorkspaceLayout();
  history.replaceState(null,'',location.pathname+location.search);
}
