const RoomUI={
  node(tag,text){const out=document.createElement(tag);if(text!==undefined)out.textContent=text;return out;},
  button(label,run){const button=this.node('button',label);button.type='button';button.className='btn sm';button.onclick=run;return button;},
  storage(key,value){
    if(arguments.length===1){try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}}
    if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(value));
  },
  download(content){
    const url=URL.createObjectURL(new Blob([content],{type:'text/markdown'})),anchor=this.node('a');
    anchor.href=url;anchor.download='shared-note.md';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
};

class SharedRoomClient {
  constructor(container,send,namespace='owner'){
    this.container=container;this.send=send;this.namespace=namespace;this.room=null;this.head=null;
    this.timer=null;this.pending=null;this.busy=false;this.closed=false;this.revisionText='';this.stalled=false;
    this.membersKey='';this.role='';
    container.innerHTML=`
      <h2 data-room-title></h2><p data-room-role></p>
      <div class="room-actions"><label>Workspace documents <select data-room-documents></select></label>
      <button type="button" data-room-new-document hidden>New shared note</button></div><p data-room-status role="status"></p>
      <label>Shared Markdown <textarea data-room-text rows="14" spellcheck="false" readonly></textarea></label>
      <div class="room-actions"><button type="button" data-room-retry>Reconnect / retry</button>
        <button type="button" data-room-download>Export current Markdown</button></div>
      <details data-room-deliverables hidden open><summary>Shared files</summary><div data-room-files></div></details>
      <details open><summary>Presence and cursors</summary><ul data-room-presence></ul></details>
      <details><summary>Comments</summary><label>Comment <textarea data-room-comment rows="3"></textarea></label>
        <button type="button" data-room-add-comment>Add comment at cursor</button><div data-room-comments></div></details>
      <details><summary>Review and approval history</summary><label>Review details <textarea data-room-review rows="2"></textarea></label>
        <div data-room-decisions class="room-actions"></div><div data-room-reviews></div></details>
      <details><summary>Activity</summary><ul data-room-activity></ul></details>
      <details data-room-management hidden><summary>Manage room access</summary>
        <label>Invitation role <select data-room-invite-role></select></label>
        <label>Access scope <select data-room-invite-scope><option value="room">This note</option><option value="workspace">Workspace documents</option></select></label><button type="button" data-room-invite>Create one-time invitation</button>
        <output data-room-code></output><div data-room-members></div></details>`;
    this.editor=this.element('text');
    this.editor.oninput=()=>this.changed();
    this.element('retry').onclick=()=>{this.stalled=false;this.schedule(0);};
    this.element('download').onclick=()=>RoomUI.download(this.editor.value);
    this.element('documents').onchange=async()=>{
      const select=this.element('documents');
      if(this.pending&&!confirm('Switch documents? The unsent draft stays on this device.')){select.value=this.room;return;}
      await this.open(select.value);
    };
    this.element('new-document').onclick=async()=>{
      const title=prompt('Name this shared note','');
      if(!title?.trim())return;
      try{
        const created=await this.request('new_document',{title:title.trim()});
        await this.open(created.id);
      }catch(error){this.status(error.message);}
    };
    this.element('add-comment').onclick=()=>this.mutate('comment',{body:this.element('comment').value,position:this.editor.selectionStart},'comment');
  }
  element(name){return this.container.querySelector('[data-room-'+name+']');}
  status(value){this.element('status').textContent=value;}
  key(){return 'highhx-room-draft:'+this.namespace+':'+this.room;}
  request(action,data={}){return this.send({action,room:this.room,...data});}
  async open(id){
    this.pause();this.closed=false;this.room=id;this.head=null;this.pending=RoomUI.storage(this.key());
    this.revisionText='';this.role='';this.editor.value=this.pending?.markdown||'';this.editor.readOnly=true;this.stalled=false;
    await this.tick();
  }
  pause(){
    this.closed=true;clearTimeout(this.timer);
  }
  schedule(delay){
    clearTimeout(this.timer);
    if(!this.closed)this.timer=setTimeout(()=>this.tick(),delay);
  }
  changed(){
    if(!this.room||this.head==null)return;
    if(this.editor.value===this.revisionText&&!this.pending)return;
    // Keep the base passed to the first edit while this draft accumulates offline changes.
    const previous=this.pending;
    this.pending={key:!previous||previous.submitted?crypto.randomUUID():previous.key,base:previous?.base??this.head,
      markdown:this.editor.value};
    try{RoomUI.storage(this.key(),this.pending);}
    catch{this.status('Offline storage is full. Export your draft before closing this room.');}
    if(!this.stalled)this.schedule(550);
  }
  async tick(){
    if(this.busy||this.closed)return;
    this.busy=true;
    const room=this.room;
    let retry=1400;
    try{
      if(this.pending&&!this.stalled){
        if(!this.role){
          const state=await this.request('state');
          if(this.room!==room||this.closed)return;
          this.render(state,true);
        }
        if(this.canEdit()){
          this.pending.submitted=true;
          try{RoomUI.storage(this.key(),this.pending);}catch{}
          const outgoing=this.pending;
          this.editor.readOnly=true;
          const reply=await this.request('edit',outgoing);
          if(this.room!==room||this.closed)return;
          this.pending=null;RoomUI.storage(this.key(),null);this.render(reply);
        }
      }else{
        const result=await this.request('state',{after:this.head,cursor:this.editor.selectionStart,selection:this.editor.selectionEnd});
        if(this.room!==room||this.closed)return;
        this.render(result,Boolean(this.pending));
      }
      if(!this.stalled)this.status(`Connected · revision ${this.head}`);
    }catch(error){
      if(this.room!==room||this.closed)return;
      retry=3000;
      if(this.pending&&(/expired|cannot edit|storage limit/.test(error.message))){
        this.stalled=true;
        this.status(error.message+' Export your retained draft before replacing it.');
      }else this.status(error.message+(this.pending?' · local draft retained.':' · reconnecting.'));
    }finally{
      this.busy=false;
      if(this.room===room&&!this.closed){
        this.editor.readOnly=!this.canEdit();
        this.schedule(retry);
      }else if(!this.closed)this.schedule(0);
    }
  }
  canEdit(){return ['owner','admin','editor'].includes(this.role);}
  render(state,keepDraft=false){
    this.head=state.head;this.role=state.role;this.actor=state.user;
    if(this.documentSpace!==state.space||this.documentRoom!==this.room){
      this.documentSpace=state.space;this.documentRoom=this.room;
      const requested=this.room;
      this.request('documents').then(items=>{
        if(requested!==this.room||this.closed)return;
        const picker=this.element('documents');
        picker.replaceChildren(...items.map(item=>new Option(item.title,item.id)));
        picker.value=this.room;
      }).catch(error=>this.status(error.message));
    }
    this.element('new-document').hidden=state.scope!=='workspace'||!['owner','admin'].includes(state.role);
    this.element('title').textContent=state.title;this.element('role').textContent='Role: '+state.role;
    if(typeof state.markdown==='string'&&!keepDraft){
      const same=this.editor.value===state.markdown;
      this.revisionText=state.markdown;
      if(!same){
        const cursor=this.editor.selectionStart,selection=this.editor.selectionEnd;
        this.editor.value=state.markdown;
        this.editor.setSelectionRange(Math.min(cursor,state.markdown.length),Math.min(selection,state.markdown.length));
      }
    }
    const files=state.files||[], fileKey=JSON.stringify(files);
    this.element('deliverables').hidden=!files.length;
    if(fileKey!==this.fileKey){
      this.fileKey=fileKey;
      this.element('files').replaceChildren(...files.map(file=>RoomUI.button(file.name,async()=>{
        try{
          const result=await this.request('download_file',{file:file.id});
          const bytes=Uint8Array.from(atob(result.data),character=>character.charCodeAt(0));
          const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
          const link=RoomUI.node('a');link.href=url;link.download=result.name;link.click();
          setTimeout(()=>URL.revokeObjectURL(url),1000);
        }catch(error){this.status(error.message);}
      })));
    }
    this.element('presence').replaceChildren(...state.presence.filter(person=>person.id!==state.user).map(person=>{
      const item=RoomUI.node('li');
      const cursor=RoomUI.button(`${person.name} · ${person.role} · position ${person.cursor+1}`,()=>{
        this.editor.setSelectionRange(person.cursor,person.selection);this.editor.focus();
      });
      item.append(cursor);return item;
    }));
    if(!this.element('presence').children.length)this.element('presence').append(RoomUI.node('li','No other active members.'));
    this.element('comments').replaceChildren(...state.comments.map(note=>{
      const card=RoomUI.node('article');
      card.append(RoomUI.button(note.actor+' · position '+(note.position+1),()=>{
        this.editor.setSelectionRange(note.position,note.position);this.editor.focus();
      }),RoomUI.node('p',note.body));
      return card;
    }));
    this.element('reviews').replaceChildren(...state.reviews.map(review=>{
      const card=RoomUI.node('article');
      card.append(RoomUI.node('strong',`${review.actor} · ${review.decision} · revision ${review.revision}`),RoomUI.node('p',review.body));
      return card;
    }));
    this.element('activity').replaceChildren(...state.activity.map(log=>
      RoomUI.node('li',`${new Date(log.time*1000).toLocaleString()} · ${log.actor} · ${log.action}`)));
    this.element('add-comment').disabled=!['owner','admin','editor','commenter'].includes(state.role);
    const admins=['owner','admin'].includes(state.role);
    this.element('management').hidden=!admins;
    const keys=JSON.stringify([state.role,state.members]);
    if(keys!==this.membersKey){
      this.membersKey=keys;
      this.element('decisions').replaceChildren();
      for(const [decision,label] of [['requested','Request review'],['approved','Approve revision'],['changes requested','Request changes']]){
        if(decision==='requested'?this.canEdit():admins)this.element('decisions').append(RoomUI.button(label,()=>this.mutate('review',{
          decision,body:this.element('review').value,base:this.head
        },'review')));
      }
      if(admins)this.management(state.members,state.scope);
    }
    this.onstate?.(state);
  }
  management(members,scope){
    const options=['editor','commenter','viewer',...(this.role==='owner'?['admin']:[])];
    const inviteRole=this.element('invite-role');inviteRole.replaceChildren(...options.map(role=>new Option(role,role)));
    const inviteScope=this.element('invite-scope');
    inviteScope.options[1].disabled=scope!=='workspace';
    if(scope!=='workspace')inviteScope.value='room';
    this.element('invite').onclick=async()=>{
      try{
        const result=await this.request('invite',{role:inviteRole.value,scope:inviteScope.value});
        this.oninvite?.(result.invitation);
      }catch(error){this.status(error.message);}
    };
    this.element('members').replaceChildren();
    for(const member of members){
      const row=RoomUI.node('div');
      row.append(RoomUI.node('span',member.name+' · '+member.role+' '));
      if(member.role!=='admin'||this.role==='owner'){
        const picker=RoomUI.node('select');picker.setAttribute('aria-label','Role for '+member.name);
        picker.add(new Option('Select access change',''));
        for(const role of [...options,'revoke'])picker.add(new Option(role,role));
        row.append(picker,RoomUI.button('Apply',()=>{
          if(!picker.value||picker.value==='revoke'&&!confirm('Revoke access for '+member.name+'?'))return;
          this.mutate('member',{user:member.id,role:picker.value});
        }));
      }
      this.element('members').append(row);
    }
  }
  async mutate(action,data,clear){
    try{
      await this.request(action,data);
      if(clear)this.element(clear).value='';
      this.schedule(0);
    }catch(error){this.status(error.message);}
  }
}
