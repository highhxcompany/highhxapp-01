/* Saved FTS queries are local preferences; results always come from the active vault index. */
class NoteCollections {
  constructor(panel,body){
    this.panel=panel;
    this.body=body;
    this.key='note-collections:'+D.root;
    this.items=store.get(this.key,[]);
    this.generation=0;
    this.selection=highhElement('select',{attrs:{'aria-label':'Saved collection'}});
    this.results=highhElement('div',{className:'hh-collection-results'});
    this.status=highhElement('p',{attrs:{role:'status'}});
    this.paging=highhElement('div',{className:'project-toolbar'});
  }
  open(){
    this.selection.onchange=()=>this.show(0);
    this.editButton=highhButton('Edit collection',()=>this.edit(this.current()));
    this.deleteButton=highhButton('Delete collection',()=>this.remove());
    this.body.append(highhElement('div',{className:'project-toolbar',children:[
      this.selection,highhButton('New collection',()=>this.edit()),this.editButton,this.deleteButton
    ]}),this.status,this.results,this.paging);
    this.refresh(this.items[0]?.id);
  }
  current(){return this.items.find(item=>item.id===this.selection.value);}
  refresh(id){
    this.selection.replaceChildren(new Option('Choose a collection',''),
      ...this.items.map(item=>new Option(item.name,item.id)));
    this.selection.value=id||'';
    this.show(0);
  }
  async show(offset){
    const generation=++this.generation;
    const item=this.current();
    this.editButton.disabled=this.deleteButton.disabled=!item;
    this.results.replaceChildren();this.paging.replaceChildren();
    if(!item){this.status.textContent='Save a search query to create a collection that updates with the vault.';return;}
    this.status.textContent='Searching…';
    try{
      const params=new URLSearchParams({q:item.query,folder:item.folder,type:'notes',offset});
      const data=await api('/api/search?'+params);
      if(!this.panel.isConnected||generation!==this.generation)return;
      this.status.textContent=data.items.length?item.name+' · '+item.query:'No notes match this collection.';
      for(const note of data.items){
        const button=highhButton(note.title,()=>{this.panel.close();openNote(note.path);},{icon:'book',className:'hh-side-link'});
        if(note.folder)button.append(highhElement('small',{text:note.folder}));
        this.results.append(button);
      }
      if(offset||data.next!==null){
        const previous=highhButton('Previous page',()=>this.show(Math.max(0,offset-30)));
        const next=highhButton('Next page',()=>this.show(data.next));
        previous.disabled=offset===0;next.disabled=data.next===null;
        this.paging.append(previous,next);
      }
    }catch(error){
      if(this.panel.isConnected&&generation===this.generation)this.status.textContent=error.message;
    }
  }
  edit(item){
    const folders=[['','All folders'],...D.folders.map(folder=>[folder.name,folder.name])];
    if(item?.folder&&!folders.some(([path])=>path===item.folder))folders.push([item.folder,item.folder+' (missing)']);
    workspaceForm('collection-editor',item?'Edit collection':'New collection',[
      ['name','Collection name'],['query','Note search query'],['folder','Folder','select',folders]
    ],async fields=>{
      const name=fields.name.trim(),query=fields.query.trim();
      if(!name||!query)throw new Error('Enter a name and search query.');
      if(name.length>100||query.length>500)throw new Error('Use at most 100 characters for the name and 500 for the query.');
      await api('/api/search?'+new URLSearchParams({q:query,folder:fields.folder,type:'notes'}));
      const value={id:item?.id||crypto.randomUUID(),name,query,folder:fields.folder};
      this.items=[...this.items.filter(row=>row.id!==value.id),value].sort((a,b)=>a.name.localeCompare(b.name));
      store.set(this.key,this.items);this.refresh(value.id);
    },item);
  }
  async remove(){
    const item=this.current();
    if(!item||!await confirmBox('Delete the collection “'+item.name+'”? This leaves its notes in the vault.','Delete collection',true))return;
    this.items=this.items.filter(row=>row.id!==item.id);
    store.set(this.key,this.items);this.refresh(this.items[0]?.id);
  }
}

function openNoteCollections(){
  if($('#note-collections'))return;
  const {panel,body}=WorkspaceSupport.dialog('note-collections','Note collections');
  new NoteCollections(panel,body).open();
}
