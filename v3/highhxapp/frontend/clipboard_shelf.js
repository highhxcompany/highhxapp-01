let clipboardListener=null;
window.__highhClipboard=state=>{
  let indicator=$('#hh-clipboard-active');
  if(!state.enabled)indicator?.remove();
  else if(!indicator){
    indicator=highhButton('Clipboard monitoring · Stop',()=>post({type:'clipboardSession',action:'stop'}));
    indicator.id='hh-clipboard-active';
    document.body.append(indicator);
  }
  clipboardListener?.(state);
};
async function mergeShelf(folder,passphrase,entries,sensitive,days,combine=null,collection=combine?"snippets":"clipboard"){
  if(!crypto.subtle||passphrase.length<14)throw Error('Use a passphrase of at least 14 characters.');
  const maximum=({focus:500,tasks:1500,clipboard:100,snippets:100})[collection];
  const remote=await api('/api/clipboard_sync',{action:'read',collection,folder});
  const utf=new TextEncoder();
  const material=await crypto.subtle.importKey('raw',utf.encode(passphrase),'PBKDF2',false,['deriveKey']);
  const derive=salt=>crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  let incoming=[];
  if(remote.payload){
    const bytes=Uint8Array.from(atob(remote.payload),c=>c.charCodeAt(0));
    try{
      const key=await derive(bytes.slice(0,16));
      const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28)},key,bytes.slice(28));
      incoming=JSON.parse(new TextDecoder().decode(raw));
    }catch{throw Error('Incorrect passphrase or altered shelf. No changes made.');}
  }
  if(!Array.isArray(incoming)||incoming.length>maximum)throw Error('Invalid shelf contents.');
  let merged;
  if(combine)merged=await combine(incoming,entries);else{
  const unique=new Map();
  for(const entry of [...incoming,...entries]){
    if(!entry||typeof entry.text!=='string'||entry.text.length>20000||typeof entry.category!=='string'||
      entry.category.length>60||!Number.isFinite(entry.time)||entry.time>Date.now()+300000||
      sensitive.test(entry.text)||sensitive.test(entry.category))continue;
    if(entry.pinned!==true&&entry.time<Date.now()-days*86400000)continue;
    const old=unique.get(entry.text);
    if(!old||old.time<=entry.time)unique.set(entry.text,{text:entry.text,category:entry.category,time:entry.time,pinned:entry.pinned===true});
  }
  merged=[...unique.values()];
  }
  if(merged.length>maximum)throw Error('This collection can hold '+maximum+' items.');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await derive(salt),utf.encode(JSON.stringify(merged))));
  if(cipher.length>3749800)throw Error('Encrypted collection exceeds the 5 MB encoded file limit. Reduce the collection before merging.');
  const packet=new Uint8Array(28+cipher.length);packet.set(salt);packet.set(iv,16);packet.set(cipher,28);
  let raw='';
  for(let i=0;i<packet.length;i+=16384)raw+=String.fromCharCode(...packet.subarray(i,i+16384));
  await api('/api/clipboard_sync',{action:'merge',collection,folder,payload:btoa(raw),confirm:true,version:remote.version});
  return merged;
}
/* Clipboard entries are saved only when the user explicitly copies them into the shelf. */
function openClipboardShelf(){
  if($('#clipboard-shelf'))return;
  const {panel,body}=WorkspaceSupport.dialog('clipboard-shelf','Clipboard shelf');
  const key='clipboard-shelf';
  let entries=store.get(key,[]),selected;
  const status=highhElement('p',{attrs:{role:'status'}});
  const query=highhElement('input',{attrs:{type:'search','aria-label':'Search clipboard shelf',placeholder:'Search saved text…'}});
  const category=highhElement('input',{attrs:{'aria-label':'Collection',placeholder:'Collection (optional)',maxlength:60}});
  const expiry=highhElement('select',{attrs:{'aria-label':'Clipboard retention'}});
  for(const [days,label] of [[1,'1 day'],[7,'7 days'],[30,'30 days']])expiry.add(new Option(label,days));
  expiry.value=store.get('clipboard-shelf-retention','7');
  const list=highhElement('div',{className:'hh-disk-list'});
  const preview=highhElement('pre',{className:'hh-support-output',attrs:{'aria-label':'Selected clipboard text'}});
  const write=next=>{
    try{store.setRequired(key,next);}
    catch(error){status.textContent='Unable to update the clipboard shelf: '+error.message;return false;}
    entries=next;render();return true;
  };
  const sensitive=/(?:^\s*\d{4,8}\s*$|^(?=.*[A-Z])(?=.*\d)(?=.*[^\w\s])\S{10,}$|-----BEGIN (?:[^-]+ )?PRIVATE KEY-----|\b(?:password|passwd|secret|token|api[_ -]?key)\s*[:=]\s*\S+|\bBearer\s+[a-z0-9_.=-]+|\b(?:ghp_|github_pat_|sk_live_|sk-proj-|AKIA)[a-z0-9_-]{12,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+)/i;
  const clean=()=>{
    const cutoff=Date.now()-Number(expiry.value)*86400000;
    const kept=entries.filter(item=>item.pinned||item.time>=cutoff);
    if(kept.length!==entries.length){
      entries=kept;
      try{store.setRequired(key,entries);}
      catch(error){status.textContent='Unable to persist clipboard retention: '+error.message;}
    }
  };
  const render=()=>{
    clean();
    const term=query.value.toLowerCase().trim();
    const matches=entries.filter(item=>(['all','text','saved'].includes(filter.value)||filter.value==='pinned'&&item.pinned)&&(item.text+' '+item.category).toLowerCase().includes(term))
      .sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.time-a.time);
    list.replaceChildren();
    for(const item of matches){
      const open=highhButton(item.text.replace(/\s+/g,' ').slice(0,70),()=>{
        selected=item;preview.textContent=item.text;
        paste.disabled=pasteFormat.disabled=transform.disabled=false;copy.disabled=false;upper.disabled=false;remove.disabled=false;
      },{className:'hh-side-link'});
      const pin=highhButton(item.pinned?'Unpin':'Pin',()=>{
        const updated={...item,pinned:!item.pinned};
        const previous=selected;
        if(selected===item)selected=updated;
        if(!write(entries.map(row=>row===item?updated:row)))selected=previous;
      },{pressed:item.pinned});
      list.append(highhElement('div',{className:'hh-disk-row',children:[open,
        highhElement('small',{text:item.category}),pin]}));
    }
    if(!matches.length)list.append(highhEmpty('No saved clipboard entries','Save text from the clipboard or clear the search.'));
    if(!entries.includes(selected)){selected=null;preview.textContent='';}
    paste.disabled=pasteFormat.disabled=transform.disabled=copy.disabled=upper.disabled=remove.disabled=!selected;
  };
  const saveText=text=>{
    try{
      if(!text.trim())throw new Error('The clipboard contains no text.');
      if(text.length>20000)throw new Error('The clipboard text exceeds the 20,000-character limit.');
      if(sensitive.test(text)||sensitive.test(category.value))throw new Error('This text resembles a credential and was not saved.');
      const old=entries.find(item=>item.text===text);
      const item={text,pinned:old?.pinned||false,time:Date.now(),category:category.value.trim()||old?.category||''};
      let next=entries.filter(row=>row!==old);
      if(!old&&entries.length>=100){
        const removable=entries.filter(row=>!row.pinned).sort((a,b)=>a.time-b.time)[0];
        if(!removable)throw new Error('Unpin or remove an entry before adding another.');
        next=next.filter(row=>row!==removable);
      }
      next.push(item);
      const previous=selected;selected=item;
      if(!write(next)){selected=previous;return;}
      preview.textContent=text;status.textContent='Saved clipboard text.';
    }catch(error){status.textContent=error.message;}
  };
  let pendingCapture,timeout;
  const endCapture=()=>{
    clearTimeout(timeout);pendingCapture=null;capture.disabled=false;
  };
  if(nat)window.__highhSaveClipboard=result=>{
    if(!pendingCapture||pendingCapture!==result.token||!panel.isConnected)return;
    endCapture();
    if(result.error){status.textContent=result.error;return;}
    saveText(result.text);
  };
  const capture=highhButton('Save current clipboard',async()=>{
    if(nat){
      pendingCapture=crypto.randomUUID();capture.disabled=true;
      timeout=setTimeout(()=>{endCapture();status.textContent='No response from the native clipboard.';},5000);
      post({type:'clipboardSession',action:'saveText',token:pendingCapture});
      return;
    }
    try{saveText(await WorkspacePlatform.clipboard.read());}catch(error){status.textContent=error.message;}
  });
  const send=async transform=>{
    if(!selected)return;
    try{await WorkspacePlatform.clipboard.write(transform(selected.text));status.textContent='Copied plain text.';}
    catch(error){status.textContent=error.message;}
  };
  const copy=highhButton('Copy plain text',()=>send(value=>value));
  const upper=highhButton('Copy uppercase',()=>send(value=>value.toUpperCase()));
  const format=highhElement('select',{attrs:{'aria-label':'Text transformation'}});
  const formats={'Lowercase':value=>value.toLowerCase(),'Trim whitespace':value=>value.trim(),
    'Single line':value=>value.trim().replace(/\s+/g,' '),'URL encode':encodeURIComponent,
    'Unique lines':value=>[...new Set(value.split(/\r?\n/))].join('\n')};
  for(const label of Object.keys(formats))format.add(new Option(label,label));
  const transform=highhButton('Copy transformed',()=>send(formats[format.value]));
  const remove=highhButton('Remove entry',async()=>{
    if(!selected||!await confirmBox('Remove this saved clipboard entry?','Remove',true))return;
    if(write(entries.filter(item=>item!==selected)))status.textContent='Removed clipboard entry.';
  });
  const filter=highhElement('select',{attrs:{'aria-label':'Clipboard category'}});
  for(const name of ['All','Pinned','Session','Saved','Text','Image','File','Rich text'])filter.add(new Option(name,name.toLowerCase()));
  const sessionBox=highhElement('section');
  const sessionRows=highhElement('div',{className:'hh-disk-list'});
  const nativeStatus=highhElement('p',{attrs:{role:'status'}});
  const allow=highhElement('input',{attrs:{'aria-label':'Allowed bundle identifiers',placeholder:'Allowed app IDs, comma-separated'}});
  const deny=highhElement('input',{attrs:{'aria-label':'Excluded bundle identifiers',placeholder:'Excluded app IDs, comma-separated'}});
  allow.value=store.get('clipboard-allow','');deny.value=store.get('clipboard-deny','');
  const ids=control=>control.value.split(',').map(value=>value.trim()).filter(Boolean);
  const native=(action,fields={})=>post({type:'clipboardSession',action,...fields});
  const start=highhButton('Start monitoring',async()=>{
    if(!ids(allow).length||[...ids(allow),...ids(deny)].some(id=>!/^[\w.-]+\.[\w.-]+$/.test(id))){
      nativeStatus.textContent='Check allowed and excluded bundle identifiers, e.g. com.apple.TextEdit.';return;
    }
    if(!await confirmBox('Monitor changes while the listed apps are in front? App attribution and secret detection are best effort. Keep private apps excluded.','Start monitoring'))return;
    try{store.setRequired('clipboard-deny',deny.value);store.setRequired('clipboard-allow',allow.value);}
    catch{nativeStatus.textContent='Cannot save the exclusions and allowed apps. Monitoring remains off.';return;}
    native('start',{allow:ids(allow),deny:ids(deny)});
  });
  const stop=highhButton('Stop and clear session',()=>native('stop'));
  const paste=highhButton('Paste plain text',()=>{if(selected)native('paste',{text:selected.text});});
  const pasteFormat=highhButton('Paste transformed',()=>{if(selected)native('paste',{text:formats[format.value](selected.text)});});
  paste.hidden=pasteFormat.hidden=true;
  let session=[];
  const sessionRender=()=>{
    const type=filter.value,term=query.value.toLowerCase();
    const matches=session.filter(row=>row.expires*1000>Date.now()&&['all','session',row.kind].includes(type)&&row.text.toLowerCase().includes(term));
    sessionRows.replaceChildren(...matches.map(row=>{
      const node=highhElement('div',{className:'hh-disk-row',children:[highhElement('span',{text:row.text.slice(0,200)}),
        highhElement('small',{text:row.kind+' · expires '+new Date(row.expires*1000).toLocaleTimeString()}),
        highhButton('Copy',()=>native('copy',{id:row.id}))]});
      if(row.preview)node.prepend(highhElement('img',{attrs:{alt:'Clipboard thumbnail',src:'data:image/png;base64,'+row.preview}}));
      if(row.kind==='text'||row.kind==='rich text')node.append(highhButton('Save text',()=>saveText(row.text)));
      return node;
    }));
  };
  if(nat){
    clipboardListener=state=>{
      session=state.items;sessionRender();
      allow.disabled=deny.disabled=start.disabled=state.enabled;
      paste.hidden=pasteFormat.hidden=!state.target;
      nativeStatus.textContent=(state.enabled?'Monitoring on · ':'Monitoring off · ')+(state.shortcut?'⌘⌥V opens shelf':'Global shortcut unavailable')+
        (state.target?' · Paste target '+state.target:'')+' · '+state.message;
    };
    sessionBox.append(nativeStatus,highhElement('small',{text:'Opt-in session items expire after ten minutes. Only text saved explicitly enters local storage. Manual capture supports rich text, images and file references. Registration uses foreground app IDs and can miss rapid app switches.'}),
      highhElement('div',{className:'project-toolbar',children:[allow,deny,start,stop,highhButton('Capture in memory',()=>native('read'))]}),sessionRows);
    native('state');
  }
  const sync=highhElement('details');
  const phrase=highhElement('input',{attrs:{type:'password',autocomplete:'off','aria-label':'Shelf passphrase',placeholder:'Passphrase · 14+ characters'}});
  const path=highhElement('input',{attrs:{'aria-label':'Encrypted shelf folder',placeholder:'Shared folder'}});
  path.value=store.get('clipboard-sync-path','');
  const merge=highhButton('Merge encrypted shelf',async()=>{
    if(!await confirmBox('Merge saved text with highhx-clipboard.enc in this folder? Remote items will be stored locally unencrypted. Deletions are not propagated.','Merge'))return;
    const password=phrase.value;phrase.value='';merge.disabled=true;
    status.textContent='Encrypting and merging…';
    try{
      const prior=entries;
      const result=await mergeShelf(path.value,password,prior,sensitive,+expiry.value);
      if(prior!==entries)throw Error('Local clipboard changed during sync. Merge again.');
      if(write(result)){store.set('clipboard-sync-path',path.value);status.textContent='Synced '+result.length+' saved text items.';}
    }catch(error){status.textContent=error.message;}
    finally{merge.disabled=false;}
  });
  sync.append(highhElement('summary',{text:'Optional encrypted folder sync'}),
    highhElement('p',{text:'Use the same synced folder and passphrase on each device. AES-GCM protects the shared file. The passphrase is never saved. Session items are excluded.'}),
    path,highhButton('Choose folder',async()=>{try{const picked=await api('/api/fs_pick',{});if(picked.path)path.value=picked.path;}catch(error){status.textContent=error.message;}}),phrase,merge);
  filter.onchange=query.oninput=()=>{render();sessionRender();};
  body.append(filter,sessionBox,sync);

  expiry.onchange=()=>{store.set('clipboard-shelf-retention',expiry.value);render();};
  body.append(highhElement('p',{text:'Save clipboard text on demand. Local preferences are unencrypted. Avoid saving secrets. Pinned items remain until removed.'}),
    highhElement('div',{className:'project-toolbar',children:[capture,category,
      highhElement('label',{children:[document.createTextNode('Retention '),expiry]})]}),
    query,list,preview,highhElement('div',{className:'project-toolbar',children:[copy,upper,format,transform,paste,pasteFormat,remove]}),status);
  const interval=setInterval(()=>{
    if(!panel.isConnected){clearInterval(interval);return;}
    if(entries.some(item=>!item.pinned&&Date.now()-item.time>Number(expiry.value)*86400000))render();
  },60000);
  const close=panel.close;
  panel.close=()=>{endCapture();window.__highhSaveClipboard=null;clearInterval(interval);clipboardListener=null;session=[];sessionRows.replaceChildren();phrase.value="";close();};
  render();
}
