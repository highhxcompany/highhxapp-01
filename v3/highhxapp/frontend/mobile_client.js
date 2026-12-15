const find=id=>document.getElementById(id);
function node(tag,text){
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  return el;
}
const status=text=>{find('status').textContent=text;};
const textEncoder=new TextEncoder();

class MobileCache {
  constructor(){
    this.database=new Promise((resolve,reject)=>{
      const request=indexedDB.open('highhx-mobile-vault',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('values');
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
  }
  async run(key,value,write){
    const database=await this.database;
    return new Promise((resolve,reject)=>{
      const transaction=database.transaction('values',write?'readwrite':'readonly');
      const table=transaction.objectStore('values');
      const request=write?table.put(value,key):table.get(key);
      transaction.oncomplete=()=>resolve(request.result);
      transaction.onerror=()=>reject(transaction.error);
      transaction.onabort=()=>reject(transaction.error||new Error('Offline storage operation aborted.'));
    });
  }
  get(key){return this.run(key,null,false);}
  set(key,value){return this.run(key,value,true);}
}

class MobileWorkspace {
  constructor(){
    this.cache=new MobileCache();this.record={notes:{},index:[]};
    this.current=null;this.token='';this.accessId='';this.syncing=false;this.saveTimer=null;
  }
  async request(action,data={}){
    const response=await fetch('/mobile-api',{
      method:'POST',headers:{'Content-Type':'application/json','X-HIGHHX-Mobile':'1',Authorization:'Bearer '+this.token},
      body:JSON.stringify({action,...data}),signal:AbortSignal.timeout(6000)
    });
    const result=await response.json();
    if(!response.ok){
      const error=new Error(result.error||'The server could not complete this request.');
      error.http=response.status;throw error;
    }
    return result;
  }
  async fingerprint(token){
    const bits=await crypto.subtle.digest('SHA-256',textEncoder.encode(token));
    return Array.from(new Uint8Array(bits),byte=>byte.toString(16).padStart(2,'0')).join('');
  }
  async unlock(token){
    this.token=token.trim();
    if(this.token.length<32)throw new Error('Enter the workspace access token.');
    this.accessId=await this.fingerprint(this.token);
    const secret=await crypto.subtle.importKey('raw',textEncoder.encode(this.token),'HKDF',false,['deriveKey']);
    this.key=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:textEncoder.encode(location.origin),info:textEncoder.encode('HIGHHXAPP private offline vault v1')},secret,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    await this.queue?.catch(()=>{});
    let saved=await this.cache.get(this.accessId);
    if(saved?.encrypted){
      try{
        const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:saved.iv,additionalData:textEncoder.encode(this.accessId)},this.key,saved.encrypted);
        saved=JSON.parse(new TextDecoder().decode(plain));
      }catch{this.lock();throw Error('Unable to authenticate this offline cache. The saved copy is unchanged.');}
    }
    let online;
    try{online=await this.request('list');}
    catch(error){
      if(error.http||!saved){
        this.token='';this.accessId='';throw error;
      }
    }
    this.record=saved||{notes:{},index:[]};
    if(online)this.record.index=online.notes;
    await this.keep();
    find('access').hidden=true;find('workspace').hidden=false;find('access').reset();
    this.list();
    status(online?'Workspace unlocked.':'Cached workspace unlocked offline.');
    if(online)await this.sync();
  }
  lock(){
    clearTimeout(this.saveTimer);
    this.key=null;find('search').value='';find('title').textContent='';
    this.token='';this.accessId='';this.current=null;
    this.record={notes:{},index:[]};find('body').value='';
    for(const id of ['notes','tasklist','preview','attachments','conflict'])find(id).replaceChildren();
    find('editor').hidden=true;find('workspace').hidden=true;find('access').hidden=false;status('Workspace locked.');
  }
  keep(){
    if(!this.accessId)return Promise.resolve();
    const id=this.accessId,key=this.key,plain=textEncoder.encode(JSON.stringify(this.record));
    const save=async()=>{
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:textEncoder.encode(id)},key,plain);
      await this.cache.set(id,{iv,encrypted});
    };
    this.queue=(this.queue||Promise.resolve()).then(save,save);
    return this.queue;
  }
  index(){
    const result=new Map(this.record.index.map(item=>[item.path,item]));
    for(const [path,note] of Object.entries(this.record.notes)){
      if(note.pending||note.newKey)result.set(path,{path,title:note.content.split('\n',1)[0],updated:note.updated});
    }
    return [...result.values()].sort((a,b)=>(b.updated||0)-(a.updated||0));
  }
  list(){
    const query=find('search').value.trim().toLowerCase();
    const index=this.index().filter(row=>(row.title+' '+(this.record.notes[row.path]?.content||'')).toLowerCase().includes(query));
    find('notes').replaceChildren();
    for(const item of index.slice(0,250)){
      const row=node('li'),button=node('button',item.title||item.path);
      button.onclick=()=>run(()=>this.open(item.path));row.append(button);
      if(this.record.notes[item.path]?.pending)row.append(node('small',' · local changes'));
      find('notes').append(row);
    }
    if(!find('notes').children.length)find('notes').append(node('li','No matching notes.'));
  }
  async open(path){
    const session=this.accessId;
    let note=this.record.notes[path];
    if(!note||!note.pending&&!note.newKey){
      try{
        const result=await this.request('read',{path});
        if(this.accessId!==session)return;
        note=this.record.notes[path]={...result,updated:Date.now()/1000};
        await this.keep();
      }catch(error){if(!note)throw error;}
    }
    if(!note)throw new Error('This note has not been cached on this device.');
    if(this.accessId!==session)return;
    this.current=path;find('editor').hidden=false;
    this.renderNote();
  }
  renderNote(){
    const note=this.record.notes[this.current];
    if(!note)return;
    find('title').textContent=note.content.split('\n',1)[0]||'Untitled';
    find('body').value=note.content;
    this.attachments(note);this.showConflict(note);
    if(!find('preview').hidden)this.preview();
  }
  async create(imported){
    const title=imported?.title||prompt('Quick note title','');
    if(!title?.trim())return;
    if(title.trim().length>160)throw new Error('Note titles are limited to 160 characters.');
    const key=crypto.randomUUID().replaceAll('-',''),path='draft:'+key;
    this.record.notes[path]={content:imported?.text??(title.trim()+'\n'),title:title.trim(),newKey:key,pending:true,updated:Date.now()/1000};
    this.current=path;find('editor').hidden=false;
    await this.keep();this.list();this.renderNote();find('body').focus();this.schedule();
  }
  async changed(){
    const note=this.record.notes[this.current];
    if(!note)return;
    note.content=find('body').value;note.updated=Date.now()/1000;note.pending=true;
    await this.keep();
    if(!find('preview').hidden)this.preview();
    this.schedule();status('Draft saved on this device.');
  }
  schedule(){
    clearTimeout(this.saveTimer);
    if(!navigator.onLine&&navigator.serviceWorker)navigator.serviceWorker.ready.then(reg=>reg.sync?.register('workspace-sync')).catch(()=>{});
    if(navigator.onLine)this.saveTimer=setTimeout(()=>run(()=>this.sync()),850);
  }
  async sync(){
    if(this.syncing||!this.token)return;
    this.syncing=true;
    let completed=0,conflicts=0;
    const session=this.accessId;
    try{
      for(const [path,note] of Object.entries(this.record.notes)){
        if(!note.pending||note.conflict)continue;
        let target=path;
        if(note.newKey){
          const created=await this.request('new',{key:note.newKey,title:note.title});
          if(this.accessId!==session)return;
          delete this.record.notes[path];
          target=created.path;this.record.notes[target]=note;
          note.revision=created.revision;delete note.newKey;
          if(this.current===path)this.current=target;
          await this.keep();
        }
        const content=note.content;
        const result=await this.request('save',{path:target,content,revision:note.revision});
        if(this.accessId!==session)return;
        if(result.conflict){note.conflict={content:result.content,revision:result.revision};conflicts++;}
        else{note.revision=result.revision;note.pending=note.content!==content;completed++;}
        await this.keep();
      }
      const listing=await this.request('list');
      if(this.accessId!==session)return;
      this.record.index=listing.notes;
      await this.keep();this.list();
      if(this.current)this.showConflict(this.record.notes[this.current]);
      status(conflicts?`${conflicts} conflicting notes require a choice.`:`Synced · ${completed} local changes sent.`);
    }catch(error){
      if(this.accessId===session)status(error.message+' Cached edits remain on this device.');
    }finally{this.syncing=false;}
  }
  showConflict(note){
    const out=find('conflict');
    out.hidden=!note?.conflict;out.replaceChildren();
    if(!note?.conflict)return;
    const latest=node('textarea',note.conflict.content);
    latest.readOnly=true;latest.setAttribute('aria-label','Version from server');
    const remote=node('button','Use server version'),local=node('button','Keep local edit');
    out.append(node('h3','Resolve sync conflict'),latest,remote,local);
    remote.onclick=()=>run(async()=>{
      if(!confirm('Use the server copy and replace the local draft?'))return;
      note.content=note.conflict.content;note.revision=note.conflict.revision;
      delete note.conflict;note.pending=false;
      await this.keep();this.renderNote();
    });
    local.onclick=()=>run(async()=>{
      if(!confirm('Publish the local draft over the reviewed server version?'))return;
      note.revision=note.conflict.revision;delete note.conflict;await this.keep();
      out.hidden=true;await this.sync();
    });
  }
  preview(){
    const target=find('preview'),source=find('body').value;
    target.replaceChildren();
    let fence=false,code=null;
    for(const line of source.split('\n')){
      if(/^\s*```/.test(line)){fence=!fence;if(fence){code=node('pre');target.append(code);}continue;}
      if(fence){code.textContent+=line+'\n';continue;}
      const heading=line.match(/^(#{1,6})\s+(.*)$/);
      if(heading){target.append(node('h'+heading[1].length,heading[2]));continue;}
      if(!line.trim()){target.append(node('br'));continue;}
      const p=node('p');
      const parts=line.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)]+\))/g);
      for(const part of parts){
        if(part.startsWith('`')&&part.endsWith('`'))p.append(node('code',part.slice(1,-1)));
        else if(part.startsWith('**')&&part.endsWith('**'))p.append(node('strong',part.slice(2,-2)));
        else{
          const link=part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
          if(link){const anchor=node('a',link[1]);anchor.href=link[2];anchor.rel='noopener';anchor.target='_blank';p.append(anchor);}
          else p.append(document.createTextNode(part));
        }
      }
      target.append(p);
    }
  }
  tasks(){
    const list=find('tasklist');list.hidden=!list.hidden;list.replaceChildren();
    for(const [path,note] of Object.entries(this.record.notes)){
      for(const [line,content] of note.content.split('\n').entries()){
        const task=content.match(/^\s*[-*+]\s+\[ \]\s+(.*)$/);
        if(!task)continue;
        const row=node('li'),button=node('button','Complete: '+task[1]);
        button.onclick=()=>run(async()=>{
          const lines=note.content.split('\n');
          if(lines[line]!==content)throw new Error('This task moved. Refresh the task list.');
          lines[line]=lines[line].replace('[ ]','[x]');
          note.content=lines.join('\n');note.pending=true;
          await this.keep();
          if(this.current===path)this.renderNote();
          row.remove();this.schedule();
        });
        row.append(button);list.append(row);
      }
    }
    if(!list.children.length)list.append(node('li','No open tasks in cached notes.'));
  }
  attachments(note){
    const target=find('attachments');target.replaceChildren();
    const regex=/\]\((?:\.\.\/)*_assets\/([a-zA-Z0-9_.-]+)\)/g,path=this.current;
    for(const name of new Set(Array.from(note.content.matchAll(regex),match=>match[1]))){
      const row=node('li'),button=node('button',name);
      button.onclick=()=>run(async()=>{
        const record=await this.request('attachment',{path,name});
        const bytes=Uint8Array.from(atob(record.data),character=>character.charCodeAt(0));
        const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
        const download=node('a');download.href=url;download.download=record.name;download.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      });
      row.append(button);target.append(row);
    }
  }
  async attach(file){
    const path=this.current,note=this.record.notes[path];
    if(!file||!note)return;
    if(note.pending||note.conflict)throw new Error('Sync the current note before adding attachments.');
    if(file.size>2*1024*1024)throw new Error('Mobile attachments are limited to 2 MiB.');
    const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',',2)[1]);
      reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file);
    });
    const result=await this.request('attach',{path,revision:note.revision,name:file.name,data});
    this.record.notes[path]={...note,...result};await this.keep();
    if(this.current===path)this.renderNote();status('Attachment saved.');
  }
}

const workspace=new MobileWorkspace();
async function run(command){try{await command();}catch(error){status(error.message);}}
find('access').onsubmit=event=>{event.preventDefault();run(()=>workspace.unlock(find('access').elements.token.value));};
find('signout').onclick=()=>workspace.lock();
find('sync').onclick=()=>run(()=>workspace.sync());
find('search').oninput=()=>workspace.list();
find('new').onclick=()=>run(()=>workspace.create());
find('tasks').onclick=()=>workspace.tasks();
find('body').oninput=()=>run(()=>workspace.changed());
find('attachment').onchange=event=>run(async()=>{const file=event.target.files[0];if(file)await workspace.attach(file);event.target.value='';});
find('preview-button').onclick=()=>{
  find('preview').hidden=!find('preview').hidden;
  if(!find('preview').hidden)workspace.preview();
};
window.addEventListener('online',()=>run(()=>workspace.sync()));
if('serviceWorker' in navigator)navigator.serviceWorker.register('/mobile-sw.js').catch(error=>status(error.message));

navigator.serviceWorker?.addEventListener('message',event=>{
  if(event.data==='workspace-sync'&&workspace.token)run(()=>workspace.sync());
});
find('import').onchange=e=>run(async()=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  if(file.size>750000)throw Error('Import up to 750 KB of Markdown or text.');
  const session=workspace.accessId,text=await file.text();
  if(session&&session===workspace.accessId)await workspace.create({title:file.name.slice(0,150),text});
});
find('export').onclick=()=>{
  const note=workspace.record.notes[workspace.current];
  if(!note)return;
  const url=URL.createObjectURL(new Blob([note.content],{type:'text/markdown'}));
  const a=node('a');a.download='HIGHHXAPP.md';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
};
if('Notification' in window&&navigator.serviceWorker){
  find('alerts').hidden=false;
  find('alerts').onclick=()=>run(async()=>{
    if(await Notification.requestPermission()!=='granted')throw Error('Notifications are disabled by the browser.');
    const reg=await navigator.serviceWorker.ready;
    await reg.showNotification('HIGHHXAPP',{body:'Offline sync notifications enabled.'});
  });
}
