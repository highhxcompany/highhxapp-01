function openTransfers(){
  if($('#file-transfers'))return;
  const {panel,body}=WorkspaceSupport.dialog('file-transfers','File transfers');
  const el=highhElement,status=el('p',{attrs:{role:'status'}});
  const field=(label,type='text')=>el('input',{attrs:{type,placeholder:label,'aria-label':label,autocomplete:'off'}});
  const bar=(...children)=>el('div',{className:'project-toolbar',children});
  const btn=(label,fn)=>highhButton(label,async e=>{
    const control=e.currentTarget;control.disabled=true;status.textContent='Working…';
    try{await fn();if(status.textContent==='Working…')status.textContent='Done';}
    catch(error){status.textContent=error.message;}
    finally{control.disabled=false;}
  });
  const profile=el('select',{attrs:{'aria-label':'Transfer profile'}}),protocol=el('select',{attrs:{'aria-label':'Protocol'}});
  for(const name of ['sftp','scp','ftps','webdav','s3','ftp'])protocol.add(new Option(name==='ftp'?'FTP · insecure':name.toUpperCase(),name));
  const host=field('Hostname'),port=field('Port','number'),user=field('Account or access key ID'),password=field('Keychain password or secret','password'),region=field('AWS region');
  region.value='us-east-1';
  protocol.onchange=()=>{password.hidden=['sftp','scp'].includes(protocol.value);region.hidden=protocol.value!=='s3';password.value='';};protocol.onchange();
  const limit=field('KiB/s · blank for unlimited','number'),insecure=field('Allow unencrypted FTP','checkbox');
  const local=field('Local folder'),remote=field('Remote folder'),left=el('div'),right=el('div'),jobs=el('section');
  remote.value='/';
  let profiles=[],timer;
  const current=()=>profiles.find(p=>p.id===profile.value);
  const run=(action,fields={})=>api('/api/transfers',{action,profile:profile.value,limit:limit.value,insecure:insecure.checked,...fields});
  const join=(base,name)=>base.replace(/\/+$/,'')+'/'+name;
  const change=()=>{insecure.checked=false;insecure.parentElement.hidden=current()?.protocol!=='ftp';right.replaceChildren();remote.value='/';};
  const poll=async(selected)=>{
    clearTimeout(timer);
    try{
      const state=await run('state');
      if(!panel.isConnected)return;
      if(selected!==undefined||JSON.stringify(state.profiles)!==JSON.stringify(profiles)){
        const value=selected||profile.value;
        profiles=state.profiles;
        profile.replaceChildren(...profiles.map(p=>new Option(p.protocol+' · '+p.user+'@'+p.host+':'+p.port,p.id)));
        if(profiles.some(p=>p.id===value))profile.value=value;
        change();
      }
      jobs.replaceChildren(...[...state.active,...state.history].map(j=>{
        const row=bar(el('span',{text:[j.action,j.host,j.remote,j.paused?'Paused':j.stage,j.error||'',sizeStr(j.bytes),j.time?new Date(j.time*1000).toLocaleString():''].join(' · ')}));
        if(!j.time){
          row.append(el('progress',{attrs:j.total?{value:j.bytes,max:j.total}:{}}));
          row.append(btn('Cancel',async()=>{
            if(await confirmBox('Stop transfer? An interrupted upload may leave partial data on the server.','Stop',true)){
              await run('cancel',{job:j.id});await poll();
            }
          }));
          if(j.running)row.append(btn(j.paused?'Resume':'Pause',async()=>{await run(j.paused?'resume':'pause',{job:j.id});await poll();}));
        }
        return row;
      }));
      if(!jobs.children.length)jobs.textContent='No transfers yet.';
      if(state.active.length)timer=setTimeout(()=>poll(),1200);
    }catch(e){status.textContent=e.message;}
  };
  const queue=async(upload,name,other=name)=>{
    await run(upload?'upload':'download',{confirm:true,remote:join(remote.value,upload?other:name),local:join(local.value,upload?name:other)});
  };
  const edit=async path=>{
    const id=profile.value,doc=await run('edit',{remote:path});
    const view=WorkspaceSupport.dialog('transfer-edit',path);
    const content=el('textarea',{attrs:{rows:20,'aria-label':'Remote text'}});content.value=doc.text;content.style.width='100%';
    const message=el('p',{attrs:{role:'status'}});
    view.body.append(content,highhButton('Save remote file',async()=>{
      if(id!==profile.value){message.textContent='Connection changed.';return;}
      if(!await confirmBox('Replace remote text at '+path+'?','Replace',true))return;
      try{await run('write',{profile:id,remote:path,text:content.value,confirm:true,version:doc.version});view.panel.close();}
      catch(e){message.textContent=e.message;}
    }),message);
  };
  async function browse(upload){
    const input=upload?local:remote,tree=upload?left:right,base=input.value,id=profile.value;
    const result=await run(upload?'local':'browse',{path:base,remote:base});
    if(input.value!==base||id!==profile.value)return;
    if(upload)input.value=result.path;
    tree.replaceChildren(...result.items.map(item=>{
      const path=join(input.value,item.name);
      if(item.directory)return btn('▸ '+item.name,async()=>{input.value=path;tree.replaceChildren();await browse(upload);});
      const row=bar(el('span',{text:item.name+' · '+sizeStr(item.size)}),btn(upload?'Upload →':'← Download',async()=>{
        const other=await promptBox('Destination filename · choose a new name if one exists',item.name,'Queue');
        if(!other)return;
        if(other.includes('/')||['.','..'].includes(other))throw Error('Enter a filename only.');
        if(!await confirmBox('Transfer '+path+' to '+join(upload?remote.value:local.value,other)+' using '+profile.selectedOptions[0]?.text+'? FTP and SSH servers may overwrite concurrent changes.','Transfer'))return;
        await queue(upload,item.name,other);await poll();
      }));
      if(!upload){
        if(item.size<=500000)row.append(btn('Edit',()=>edit(path)));
        if(!['webdav','s3'].includes(current()?.protocol))row.append(btn('Permissions',async()=>{
          const mode=await promptBox('New octal permissions for '+path,'','Set');
          if(mode&&await confirmBox('Change '+path+' to '+mode+'?','Apply',true))await run('chmod',{remote:path,mode,confirm:true});
        }));
      }
      return row;
    }));
    if(!tree.children.length)tree.textContent='No supported entries.';
  }
  const sync=async upload=>{
    const id=profile.value,root=remote.value,source=await run('local',{path:local.value});
    local.value=source.path;
    const assertCurrent=()=>{
      if(id!==profile.value||remote.value!==root||source.path!==local.value||!panel.isConnected)throw Error('Source or destination changed. Preview again.');
    };
    const names=[],folders=[],skipped=[];
    let visited=0;
    async function walk(relative,missing){
      if(++visited>100||relative.split('/').length>16)throw Error('Choose a smaller directory for synchronization.');
      assertCurrent();
      const sub=relative?relative+'/':'';
      const localItems=missing&&!upload?[]:(relative?(await run('local',{path:join(source.path,relative)})).items:source.items);
      const remoteItems=missing&&upload?[]:(await run('browse',{remote:join(root,relative)})).items;
      const [from,to]=upload?[localItems,remoteItems]:[remoteItems,localItems];
      const targets=new Map(to.map(v=>[v.name,v]));
      for(const file of from){
        const path=sub+file.name,prior=targets.get(file.name);
        if(prior&&(!file.directory||!prior.directory)){skipped.push(path);continue;}
        if(file.directory){
          if(!prior)folders.push(path);
          await walk(path,!prior);
        }else names.push(path);
        if(names.length>100)throw Error('Preview exceeds the 100 file queue limit. Select a subfolder.');
      }
    }
    await walk('',false);assertCurrent();
    if(!names.length&&!folders.length){status.textContent='No missing entries. Skipped '+skipped.length+' existing names.';return;}
    const detail=[upload?'Upload missing entries':'Download missing entries',source.path,profile.selectedOptions[0]?.text+' '+root,
      'Create '+folders.length+' folders and copy '+names.length+' files. Existing names skipped: '+skipped.length,...folders.map(v=>v+'/'),...names].join('\n');
    if(!await confirmBox(detail,'Queue'))return;
    try{
      for(const path of folders){
        assertCurrent();
        if(upload)await run('mkdir',{remote:join(root,path),confirm:true});
        else await run('local-folder',{path:join(source.path,path),confirm:true});
      }
      for(const name of names){assertCurrent();await queue(upload,name);}
    }finally{await poll();}
  };
  profile.onchange=change;remote.oninput=()=>right.replaceChildren();local.oninput=()=>left.replaceChildren();
  const pane=(input,tree,upload)=>{
    tree.className='hh-disk-list';
    return el('section',{children:[bar(input,btn('Up',async()=>{input.value=input.value.replace(/\/?[^/]+\/?$/,'')||'/';tree.replaceChildren();await browse(upload);}),btn('Browse',()=>browse(upload))),tree]});
  };
  body.append(el('details',{children:[el('summary',{text:'New connection'}),el('p',{text:'SFTP and legacy SCP use OpenSSH keys and previously trusted hosts. SCP browsing needs SFTP. Use explicit TLS for FTPS and HTTPS for WebDAV and S3. FTP exposes your credentials and data.'}),
    bar(protocol,host,port,user,password,region,btn('Save profile',async()=>{
      const secret=password.value;password.value='';
      const p=await run('save',{protocol:protocol.value,host:host.value,port:port.value,user:user.value,password:secret,region:region.value});
      await poll(p.id);
    }))]}),bar(profile,limit,btn('Forget profile',async()=>{if(await confirmBox('Remove this profile and its saved credential?','Remove',true)){await run('forget',{confirm:true});await poll('');}})),
    el('label',{text:'Allow insecure FTP for this connection ',children:[insecure]}),status,
    el('div',{className:'hh-transfer-panes',children:[pane(local,left,true),pane(remote,right,false)]}),
    bar(btn('Upload missing',()=>sync(true)),btn('Download missing',()=>sync(false)),btn('Create remote folder',async()=>{
      const name=await promptBox('New directory in '+remote.value,'','Create');
      if(name&&!name.includes('/')){await run('mkdir',{remote:join(remote.value,name),confirm:true});await browse(false);}
    }),btn('Refresh queue',()=>poll())),el('h3',{text:'Queue and verification history'}),jobs);
  change();poll('');
  const close=panel.close;panel.close=()=>{clearTimeout(timer);password.value='';close();};
}
