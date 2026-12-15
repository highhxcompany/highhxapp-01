class BookWorkspace {
  constructor(dialog){
    this.dialog=dialog;this.project=null;this.busy=false;this.catalog=[];this.generation=0;
    this.content=dialog.querySelector('[data-book-content]');this.status=dialog.querySelector('[data-book-status]');
    this.picker=dialog.querySelector('[data-book-picker]');this.forms=new ProjectEditor(this);
  }
  request(action,body={}){return api('/api/books',{action,...body});}
  async list(){
    const result=await this.request('list');this.catalog=result.books;
    this.picker.replaceChildren(new Option('Choose a book',''));
    for(const book of this.catalog)this.picker.add(new Option(book.title,book.id));
    this.picker.value=this.project?.id||'';
  }
  async open(id){
    const epoch=++this.generation;
    const loaded=id?await this.request('load',{id}):null;
    if(epoch!==this.generation)return;
    this.project=loaded;this.picker.value=id||'';
    if(id)store.set('lastBook',id);
    this.render();
  }
  async save(book){
    if(this.busy)throw new Error('Wait for the current book change.');
    this.busy=true;this.status.textContent='Saving…';
    try{
      this.project=await this.request('save',book);
      await this.list();store.set('lastBook',this.project.id);this.render();this.status.textContent='Saved';
    }catch(error){this.status.textContent=error.message;throw error;}
    finally{this.busy=false;}
  }
  async remove(){
    if(this.busy||!this.project)return;
    this.busy=true;
    try{
      await this.request('delete',{id:this.project.id});this.project=null;
      await this.list();await this.open(this.catalog[0]?.id);
      this.status.textContent='Book project deleted. Chapter notes remain in the vault.';
    }finally{this.busy=false;}
  }
  edit(book){
    const setup=this.forms.form('book-editor',book?'Edit book details':'New book',`
      <label>Title <input name="title" maxlength="200" required></label>
      <label>Author <input name="author" maxlength="200"></label>
      <label>Language tag <input name="language" maxlength="35" required></label>
      <label>Book description <textarea name="description" maxlength="3000"></textarea></label>
      <label>Typography <select name="style"><option value="classic">Classic serif</option>
          <option value="modern">Modern sans serif</option><option value="large">Large type</option></select></label>
      <label>Cover image <input name="cover" type="file" accept="image/png,image/jpeg,image/gif,image/webp"></label>
      <label><input name="clear_cover" type="checkbox"> Remove saved cover</label>
      <label>Bibliography <textarea name="bibliography" maxlength="30000" placeholder="key | Citation text"></textarea></label>`);
    const fields=setup.form.elements;
    for(const name of ['title','author','language','description','style','bibliography']){
      fields[name].value=book?.[name]??({language:'en',style:'classic'}[name]||'');
    }
    fields.clear_cover.disabled=!book?.cover;
    if(book?.cover)fields.cover.after(projectNode('small','Current cover: '+book.cover));
    this.forms.submit(setup,async data=>{
      const result={...book,...Object.fromEntries(data),cover:data.has('clear_cover')?'':book?.cover||''};
      if(fields.cover.files[0]){
        if(fields.cover.files[0].size>12*1024*1024)throw new Error('Cover images are limited to 12 MiB.');
        result.cover=(await upload(fields.cover.files[0])).name;
      }
      await this.save({...result,chapters:book?.chapters||[]});
    });
    if(book)this.forms.deleteButton(setup,'Delete book','Delete this book project? The original Markdown notes will stay in the vault.',
      ()=>this.remove());
  }
  chaptersEdit(chapter,index){
    const title=chapter?'Edit chapter':'Add chapter';
    const setup=this.forms.form('book-chapter-editor',title,
      '<label>Vault Markdown path <input name="source" required list="book-note-paths"></label>'
      +'<datalist id="book-note-paths"></datalist><label>Chapter title <input name="title" maxlength="200"></label>');
    const list=setup.form.querySelector('datalist');
    for(const note of allNotes())list.append(new Option(note.path));
    setup.form.elements.source.value=chapter?.source||'';setup.form.elements.title.value=chapter?.title||'';
    this.forms.submit(setup,async data=>{
      const chapters=[...this.project.chapters];
      const source=data.get('source'),title=data.get('title');
      if(index===undefined)chapters.push({source,title});
      else chapters[index]={source,title};
      await this.save({...this.project,chapters});
    });
  }
  async reorder(index,delta){
    const chapters=[...this.project.chapters];
    if(index+delta<0||index+delta>=chapters.length)return;
    [chapters[index],chapters[index+delta]]=[chapters[index+delta],chapters[index]];
    try{await this.save({...this.project,chapters});}catch(error){this.status.textContent=error.message;}
  }
  url(format){return '/api/book_export?'+new URLSearchParams({id:this.project.id,format});}
  preview(){
    const panel=overlay('book-preview','<header class="knowledge-head"><h2>Book preview</h2>'
      +'<button class="btn sm" data-print>Print</button><button class="btn sm" data-close>Close</button></header>'
      +'<iframe title="Book export preview" sandbox="allow-same-origin allow-modals"></iframe>','book-preview-dialog');
    const iframe=panel.querySelector('iframe');
    iframe.src=this.url('preview');
    panel.querySelector('[data-print]').onclick=()=>{iframe.contentWindow.focus();iframe.contentWindow.print();};
    panel.querySelector('[data-close]').onclick=panel.close;
  }
  async export(format){
    const suffix={epub:'.epub',docx:'.docx',html:'.html',slides:'.slides.html',markdown:'.md'}[format];
    this.status.textContent='Rendering…';
    try{
      const result=await fetch(this.url(format));
      if(!result.ok)throw new Error((await result.json()).error||'Book export failed');
      const filename=this.project.title.replace(/[<>:"/\\|?*]/g,'-').slice(0,80);
      downloadCanvasFile(await result.blob(),filename+suffix);this.status.textContent='Exported '+format;
    }catch(error){this.status.textContent=error.message;}
  }
  async check(){
    this.status.textContent='Checking EPUB package…';
    try{
      const report=await api(this.url('check'));
      const panel=overlay('book-epub-check','<h2>EPUB structural check</h2><div class="canvas-list"></div>'
        +'<button class="btn sm" data-close>Close</button>','canvas-detail');
      const list=panel.querySelector('.canvas-list');
      list.append(projectNode('p',report.entries+' ZIP entries · '+report.chapters+' reading-order items · '
        +report.xhtml+' XHTML documents'));
      for(const warning of report.warnings)list.append(projectNode('p',warning));
      if(!report.warnings.length)list.append(projectNode('p','No embedded-image warnings.'));
      panel.querySelector('[data-close]').onclick=panel.close;
      this.status.textContent='EPUB structure checked';
    }catch(error){this.status.textContent=error.message;}
  }
  render(){
    const book=this.project;this.content.replaceChildren();
    if(!book){this.content.append(projectNode('p','Create a book to organize and publish vault notes.'));return;}
    const title=projectNode('header',null,'knowledge-head');
    title.append(projectNode('h2',book.title),projectButton('Edit details',()=>this.edit(book)),
      projectButton('Add chapter',()=>this.chaptersEdit(null)));
    this.content.append(title);
    if(book.author)this.content.append(projectNode('p','By '+book.author));
    if(book.description)this.content.append(projectNode('p',book.description));
    if(book.cover){
      const image=new Image();image.src='/asset/'+encodeURIComponent(book.cover);image.alt='Book cover';image.className='book-cover-thumb';
      this.content.append(image);
    }
    const list=projectNode('ol',null,'book-chapters');
    for(const [index,item] of book.chapters.entries()){
      const row=projectNode('li');
      row.append(projectButton(item.title,()=>this.chaptersEdit(item,index),'project-task-link'),projectNode('small',item.source));
      const up=projectButton('Move up',()=>this.reorder(index,-1)),down=projectButton('Move down',()=>this.reorder(index,1));
      up.disabled=index===0;down.disabled=index===book.chapters.length-1;
      row.append(up,down,projectButton('Remove chapter',async()=>{
        try{await this.save({...book,chapters:book.chapters.filter((_,position)=>position!==index)});}
        catch(error){this.status.textContent=error.message;}
      }));
      list.append(row);
    }
    if(!book.chapters.length)this.content.append(projectNode('p','Add at least one chapter to enable publishing.'));
    else{
      this.content.append(list);
      const exports=projectNode('div',null,'project-toolbar');
      exports.append(projectButton('Preview',()=>this.preview()),projectButton('Check EPUB',()=>this.check()));
      for(const [kind,label] of [['epub','EPUB'],['docx','Word'],['html','HTML'],['markdown','Markdown'],['slides','Presentation']]){
        exports.append(projectButton(label,()=>this.export(kind)));
      }
      this.content.append(exports);
    }
  }
}

async function openBooks(){
  if($('#book-workspace')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('book-workspace',`
    <header class="knowledge-head"><h2>Books</h2><label>Book <select data-book-picker aria-label="Book project"></select></label>
      <button class="btn sm" data-new>New book</button><button class="btn sm" data-close>Close</button></header>
    <div data-book-content></div><p data-book-status aria-live="polite"></p>`,'book-dialog');
  const frame=dialog.querySelector('.dlg'),work=new BookWorkspace(dialog),close=dialog.close;
  frame.setAttribute('role','dialog');frame.setAttribute('aria-label','Books');frame.setAttribute('aria-modal','true');
  dialog.close=()=>{if(!work.busy){close();$('#fBooks').focus();}};
  dialog.querySelector('[data-close]').onclick=dialog.close;
  dialog.querySelector('[data-new]').onclick=()=>work.edit(null);
  work.picker.onchange=async()=>{
    if(work.busy){work.picker.value=work.project?.id||'';return;}
    try{await work.open(work.picker.value);}catch(error){work.status.textContent=error.message;}
  };
  try{
    await work.list();const previous=store.get('lastBook');
    await work.open(work.catalog.find(book=>book.id===previous)?.id||work.catalog[0]?.id);
  }catch(error){work.status.textContent=error.message;}
}
$('#fBooks').onclick=openBooks;
