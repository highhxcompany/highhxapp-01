class SQLiteRecordEditor {
  constructor(file,table,workspace){
    this.file=file;this.table=table;this.workspace=workspace;this.changes=new Map();this.page=null;
  }
  request(action,props={}){return api('/api/sqlite_mutations',{action,file:this.file,table:this.table,...props});}
  async open(){
    const dialog=overlay('sqlite-record-editor',`
      <header class="knowledge-head"><h2></h2><button data-close class="btn sm">Close</button></header>
      <div class="project-toolbar"><button class="btn sm" data-new>Insert record</button><button class="btn sm" data-prev>Previous page</button>
        <button class="btn sm" data-next>Next page</button><button class="btn sm" data-import>Append CSV</button>
        <button class="btn pri" data-apply>Commit staged changes</button><button class="btn sm" data-discard>Discard staged changes</button></div>
      <p data-status aria-live="polite"></p><div class="sqlite-results" data-table></div><ol data-staged></ol>`,'sqlite-dialog');
    this.dialog=dialog;this.forms=new ProjectEditor(this);this.busy=false;
    const frame=dialog.querySelector('.dlg');
    const title='Edit SQLite table '+this.table;
    frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label',title);
    dialog.querySelector('h2').textContent=title;
    const dismiss=dialog.close;
    dialog.close=()=>{
      if(this.busy)return;
      if(!this.changes.size||confirm('Discard the staged database changes?'))dismiss();
    };
    const buttons={
      close:dialog.close,new:()=>this.edit(null,null),prev:()=>this.load(this.page.offset-50),next:()=>this.load(this.page.offset+50),
      import:()=>this.import(),apply:()=>this.apply(),discard:()=>{this.changes.clear();this.render();}
    };
    for(const [name,handler] of Object.entries(buttons))this.find(name).onclick=()=>this.call(handler);
    await this.call(()=>this.load(0));
  }
  find(name){return this.dialog.querySelector('[data-'+name+']');}
  async call(handler){
    if(this.busy)return;
    try{await handler();}
    catch(error){this.find('status').textContent=error.message;}
  }
  async load(offset){
    this.busy=true;
    try{this.page=await this.request('rows',{offset});this.render();}
    finally{this.busy=false;}
  }
  render(){
    const page=this.page;
    const table=projectNode('table'),header=table.createTHead().insertRow();
    for(const name of [...page.columns,'Actions'])header.append(projectNode('th',name));
    const body=table.createTBody();
    for(const wire of page.rows){
      const values=Object.fromEntries(wire.map((value,index)=>[page.columns[index],value]));
      const key=JSON.stringify(page.primary.map(name=>values[name]));
      const truncated=wire.some(value=>value&&typeof value==='object'&&('bytes' in value||'characters' in value));
      const row=body.insertRow();
      const action=this.changes.get(key);
      for(const name of page.columns){
        const value=action?.values&&name in action.values?action.values[name]:values[name];
        row.insertCell().textContent=value===null?'NULL':typeof value==='object'?JSON.stringify(value):String(value);
      }
      const commands=row.insertCell();
      if(page.primary.length&&!truncated){
        if(action?.kind!=='delete')commands.append(
          projectButton('Edit',()=>this.edit(key,values)),
          projectButton('Stage deletion',()=>{this.changes.set(key,{kind:'delete',original:values});this.render();})
        );
        if(action)commands.append(projectButton('Unstage',()=>{this.changes.delete(key);this.render();}));
      }else commands.textContent=truncated?'Large value · read-only':'No primary key';
    }
    this.find('table').replaceChildren(table);
    const staged=this.find('staged');
    staged.replaceChildren();
    for(const [key,change] of this.changes){
      const item=projectNode('li',change.kind+(change.kind==='insert'?'':' '+key)+' ');
      item.append(projectButton('Unstage',()=>{this.changes.delete(key);this.render();}));staged.append(item);
    }
    this.find('status').textContent=`${page.rows.length} records on this page · ${this.changes.size} staged changes`;
    this.find('prev').disabled=!page.offset;this.find('next').disabled=!page.more;
    this.find('apply').disabled=!this.changes.size;this.find('discard').disabled=!this.changes.size;
  }
  edit(key,original){
    if(!this.page)return;
    const setup=this.forms.form('sqlite-row-editor',original?'Edit record':'Insert record',`
      <p>Use JSON values, including quoted text, numbers, and null. Blank inputs ${original?'keep their stored values':'use the column default'}.</p>
      <div data-values></div>`,original?'Stage edit':'Stage insert');
    const visible=setup.form.querySelector('[data-values]'),fields=[];
    const draft=this.changes.get(key)?.values||{};
    for(const field of this.page.columns){
      const label=projectNode('label',field),input=projectNode('input');
      input.placeholder=original?JSON.stringify(original[field]):'Database default';
      input.value=Object.hasOwn(draft,field)?JSON.stringify(draft[field]):'';
      label.append(input);visible.append(label);fields.push([field,input]);
    }
    this.forms.submit(setup,async()=>{
      const values=Object.fromEntries(fields.filter(([,input])=>input.value.trim()).map(([name,input])=>[name,JSON.parse(input.value)]));
      if(original&&!Object.keys(values).length)throw new Error('Enter at least one changed value.');
      this.changes.set(original?key:crypto.randomUUID(),original?{kind:'update',original,values}:{kind:'insert',values});
      this.render();
    });
  }
  async apply(){
    if(!this.changes.size||!confirm(`Commit ${this.changes.size} staged changes to ${this.file} in one transaction?`))return;
    this.busy=true;
    try{
      await this.request('mutate',{changes:[...this.changes.values()],confirmed:true});this.changes.clear();
    }finally{this.busy=false;}
    await this.load(this.page.offset);
  }
  import(){
    const setup=this.forms.form('sqlite-csv-import','Append CSV records',`
      <label>CSV file <input name="file" type="file" accept=".csv,text/csv" required></label>
      <p>Column headers must match the table. Up to 500 rows are appended in one transaction.</p>`,'Append records');
    this.forms.submit(setup,async fields=>{
      const file=fields.get('file');
      if(file.size>2*1024*1024)throw new Error('CSV import is limited to 2 MiB.');
      if(this.changes.size)throw new Error('Commit or discard your staged edits before importing.');
      if(!confirm('Append these records to the selected SQLite table?'))throw new Error('Import cancelled.');
      await this.request('import_csv',{source:await file.text(),confirmed:true});await this.load(0);
    });
  }

  static async export(file){
    const result=await api('/api/sqlite_mutations',{action:'export_database',file});
    downloadCanvasFile(new Blob([Uint8Array.from(atob(result.base64),char=>char.charCodeAt(0))],{type:'application/vnd.sqlite3'}),result.filename);
  }

  static import(onImport){
    const forms=new ProjectEditor(null);
    const setup=forms.form('sqlite-database-import','Import SQLite database',`
      <label>Database file <input name="file" type="file" accept=".sqlite,.sqlite3,.db,.db3" required></label>
      <label>New vault path <input name="name" placeholder="Projects/example.sqlite3" required></label>`,'Import database');
    setup.form.elements.file.onchange=()=>{
      if(!setup.form.elements.name.value)setup.form.elements.name.value=setup.form.elements.file.files[0]?.name||'';
    };
    forms.submit(setup,async fields=>{
      const file=fields.get('file');
      if(file.size>12*1024*1024)throw new Error('SQLite import is limited to 12 MiB.');
      const encoded=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(String(reader.result).split(',',2)[1]);
        reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file);
      });
      const result=await api('/api/sqlite_mutations',{action:'import_database',name:fields.get('name'),base64:encoded});
      onImport(result.file);
    });
  }

  static async diagram(file,content){
    const {tables,links}=await api('/api/sqlite_mutations',{action:'relationships',file});
    const columns=3,width=790,height=Math.max(90,Math.ceil(tables.length/columns)*82);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.setAttribute('width',width);
    svg.setAttribute('role','img');svg.setAttribute('aria-label','SQLite entity relationship diagram');
    function shape(tag,attributes,text){
      const element=document.createElementNS(svg.namespaceURI,tag);
      for(const [key,value] of Object.entries(attributes))element.setAttribute(key,value);
      if(text)element.textContent=text;
      svg.append(element);return element;
    }
    const positions=new Map(tables.map((name,index)=>[name,[(index%columns)*260+20,Math.floor(index/columns)*82+20]]));
    for(const edge of links){
      const [x1,y1]=positions.get(edge.source),[x2,y2]=positions.get(edge.target);
      const line=shape('path',{d:x1===x2&&y1===y2?`M${x1+10} ${y1+30} q90 48 180 0`:`M${x1+100} ${y1+34} C${x1+100} ${y1+55} ${x2+100} ${y2-12} ${x2+100} ${y2+3}`,fill:'none',stroke:'currentColor',opacity:.6});
      const title=document.createElementNS(svg.namespaceURI,'title');title.textContent=`${edge.source}.${edge.from} → ${edge.target}.${edge.to||'(primary key)'}`;line.append(title);
    }
    for(const [name,[x,y]] of positions){
      shape('rect',{x,y,width:220,height:35,rx:6,fill:'var(--bg,white)',stroke:'currentColor'});
      shape('text',{x:x+10,y:y+22,fill:'currentColor','font-size':13},name.length>27?name.slice(0,26)+'…':name);
    }
    const relations=projectNode('ul');
    for(const edge of links)relations.append(projectNode('li',`${edge.source}.${edge.from} → ${edge.target}.${edge.to||'(primary key)'}`));
    content.replaceChildren(projectNode('h3','Entity relationships'),svg,relations);
  }
}
