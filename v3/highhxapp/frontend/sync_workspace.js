async function openLocalSync() {
  if ($('#sync-workspace') || (D.role && D.role !== 'owner')) return;
  const dialog = overlay('sync-workspace', `
    <header class="knowledge-head"><h2>Vault synchronization</h2><button class="btn sm" data-close>Close</button></header>
    <form class="sync-form">
      <label>Provider <select name="provider"><option value="filesystem">Local folder</option><option value="icloud">iCloud Drive folder</option>
        <option value="git">Git worktree</option><option value="webdav">WebDAV encrypted snapshot</option><option value="peer">Direct HIGHHXAPP peer</option></select></label>
      <label data-local>Absolute path to destination folder <input name="folder" placeholder="/path/to/folder"></label>
      <fieldset data-remote hidden><legend>Encrypted snapshot settings</legend>
        <label>HTTPS snapshot URL <input name="url" placeholder="https://peer.example/sync-snapshot"></label>
        <label data-webdav-user>WebDAV username <input name="user"></label>
        <label>WebDAV password or peer bearer token <input name="secret" type="password" autocomplete="off"></label>
        <label>Shared encryption key <input name="key" type="password" autocomplete="off"></label>
        <label><input name="remember" type="checkbox"> Store credentials in macOS Keychain</label>
        <button type="button" class="btn sm" data-generate>Generate encryption key</button>
        <output data-generated></output></fieldset>
      <fieldset><legend>Include</legend>
        <label><input type="checkbox" name="kinds" value="notes" checked> Markdown</label>
        <label><input type="checkbox" name="kinds" value="attachments" checked> Attachments</label>
        <label><input type="checkbox" name="kinds" value="canvases" checked> Canvases</label>
      </fieldset>
      <label><input type="checkbox" name="auto"> Sync automatically while the app is running</label>
      <label><input type="checkbox" name="deletions"> Propagate deletes with recoverable copies</label>
      <div class="project-toolbar">
        <button type="submit" class="btn">Save destination</button>
        <button type="button" class="btn pri" data-run>Sync now</button>
        <button type="button" class="btn sm" data-refresh>Refresh status</button>
        <button type="button" class="btn sm" data-publish hidden>Commit and push Git changes</button>
        <button type="button" class="btn sm" data-disconnect>Disconnect</button>
      </div>
    </form>
    <p aria-live="polite" data-status></p><div class="sync-results"></div>`, 'sync-dialog');
  const frame = dialog.querySelector('.dlg'), form = dialog.querySelector('form');
  frame.setAttribute('role','dialog'); frame.setAttribute('aria-modal','true');
  frame.setAttribute('aria-label','Vault synchronization');
  const result = dialog.querySelector('.sync-results'), status = dialog.querySelector('[data-status]');
  let configuration = null, busy = false;
  const send = (action, data={}) => api('/api/local_sync',{action,...data});
  const control = name => dialog.querySelector('[data-'+name+']');
  const dismiss = dialog.close;
  dialog.close=()=>{if(!busy){form.elements.key.value='';form.elements.secret.value='';dismiss();$('#fSync').focus();}};
  control('close').onclick=dialog.close;

  function update() {
    const mode=form.elements.provider.value,remote=['webdav','peer'].includes(mode);
    control('remote').hidden=!remote;control('local').hidden=remote;control('webdav-user').hidden=mode!=='webdav';
    control('publish').hidden=configuration?.provider!=='git';
    if(mode==='icloud')form.elements.folder.placeholder='~/Library/Mobile Documents/com~apple~CloudDocs/Notes';
    else form.elements.folder.placeholder='/path/to/folder';
    form.querySelectorAll('button').forEach(button=>{button.disabled=busy;});
    control('run').disabled ||= !configuration;
    control('disconnect').disabled ||= !configuration;
  }

  function render(snapshot, fill) {
    configuration=snapshot.configuration;
    if(fill){
      form.elements.folder.value=configuration?.folder||'';
      form.elements.provider.value=configuration?.provider||'filesystem';
      form.elements.url.value=configuration?.url||'';
      form.elements.user.value=configuration?.user||'';
      form.elements.auto.checked=Boolean(configuration?.auto);
      form.elements.deletions.checked=Boolean(configuration?.deletions);
      for(const checkbox of form.querySelectorAll('[name="kinds"]')) checkbox.checked=!configuration||configuration.kinds.includes(checkbox.value);
    }
    result.replaceChildren();
    if(!configuration)return;
    const conflicts=projectNode('section',null,'productivity-card');
    conflicts.append(projectNode('h3','Conflicts · '+snapshot.conflicts.length));
    for(const conflict of snapshot.conflicts){
      const row=projectNode('article',null,'sync-record');
      row.append(projectNode('b',conflict.path),
        projectNode('small',(conflict.local?'Workspace version present':'Missing in workspace')+' · '
          +(conflict.remote?'Destination version present':'Missing at destination')));
      if(conflict.copy)row.append(projectNode('span','Conflict copy: '+conflict.copy));
      for(const [choice,label] of [['local','Keep workspace'],['remote','Keep destination']]){
        row.append(projectButton(label,async()=>{
          if(!await confirmBox('Keep this version and preserve the other file as a recovery copy?','Resolve conflict'))return;
          execute('resolve',{path:conflict.path,choice});
        }));
      }
      conflicts.append(row);
    }
    if(!snapshot.conflicts.length)conflicts.append(projectNode('small','No conflicts.'));
    const history=projectNode('section',null,'productivity-card');
    history.append(projectNode('h3','History'));
    if(snapshot.device)history.append(projectNode('small','Workspace device '+snapshot.device.slice(0,12)));
    for(const record of snapshot.history){
      const details=projectNode('details');
      const when=new Date(record.at*1000).toLocaleString();
      const summary=record.resolved ? when+' · Resolved '+record.resolved :
        when+' · '+record.uploaded+' sent · '+record.downloaded+' received · '
        +record.deletions+' recovered deletions · '+record.conflicts+' conflicts';
      details.append(projectNode('summary',summary));
      for(const error of record.errors||[])details.append(projectNode('p',error.path+' · '+error.message));
      if(record.versions?.length) {
        const nested=projectNode('details');
        nested.append(projectNode('summary','Recorded file versions'));
        for(const version of record.versions)nested.append(projectNode('p',version.path+' · '+(version.digest||'Deleted')));
        details.append(nested);
      }
      const recoveries=record.recovered||[];
      if(record.recovery)recoveries.push({path:record.resolved,copy:record.recovery,
        side:record.choice==='local'?'uploaded':'downloaded'});
      for(const recovered of recoveries){
        const row=projectNode('div',null,'sync-record');
        row.append(projectNode('span',recovered.path),projectButton('Restore as workspace copy',()=>
          execute('restore',{path:recovered.path,copy:recovered.copy,
            side:recovered.side==='uploaded'?'remote':'local'})));
        details.append(row);
      }
      history.append(details);
    }
    if(!snapshot.history.length)history.append(projectNode('small','No sync runs yet.'));
    result.append(conflicts,history);
  }

  async function execute(action,data={}) {
    if(busy)return;
    busy=true;update();status.textContent=action==='run'?'Comparing and copying vault files…':'Working…';
    try{
      if(action==='run'||action==='resolve'){
        await flush();
        if(dirty||cur?.hold)throw new Error('Save or resolve the open note before synchronizing.');
      }
      if(['run','resolve','restore'].includes(action)){
        data={...data,key:form.elements.key.value.trim(),secret:form.elements.secret.value};
      }
      const response=await send(action,data);
      if(action==='publish'){status.textContent=`Git synchronization published · ${response.published} file changes.`;return;}
      if(action==='generate_key'){
        form.elements.key.value=response.key;control('generated').textContent=response.key;
        status.textContent='Copy the key into the peer settings and keep a private backup.';return;
      }
      if(action==='restore'){
        status.textContent='Restored '+response.restored;
        await loadTree();
        return;
      }
      render(response,['status','configure','disconnect'].includes(action));
      status.textContent=response.configuration
        ? (action==='run'?'Sync finished. Review history for warnings.':'Destination: '+(response.configuration.url||response.configuration.folder))
        : 'No destination connected.';
      if(action==='run'||action==='resolve')await loadTree();
    }catch(error){status.textContent=error.message;}
    finally{busy=false;update();}
  }

  form.onsubmit=event=>{
    event.preventDefault();
    const fields=new FormData(form);
    execute('configure',{folder:fields.get('folder'),provider:fields.get('provider'),url:fields.get('url'),user:fields.get('user'),
      secret:fields.has('remember')?fields.get('secret'):'',key:fields.has('remember')?fields.get('key'):'',kinds:fields.getAll('kinds'),
      auto:fields.has('auto'),deletions:fields.has('deletions')});
  };
  form.elements.provider.onchange=update;
  control('generate').onclick=()=>execute('generate_key');
  control('publish').onclick=async()=>{
    if(await confirmBox('Commit the latest sync changes and push the configured branch without rewriting history?','Publish Git sync'))execute('publish',{confirmed:true});
  };
  control('run').onclick=()=>execute('run');
  control('refresh').onclick=()=>execute('status');
  control('disconnect').onclick=()=>execute('disconnect');
  await execute('status');
}
$('#fSync').onclick=openLocalSync;
