class NetworkDatabaseExplorer {
  constructor(dialog){
    this.dialog=dialog;this.forms=new ProjectEditor(this);this.profiles=[];this.current=null;this.result=null;
    this.key=null;this.generation=0;this.statement='';this.columns=[];this.tables=[];this.schemas=[];
  }
  find(name){return this.dialog.querySelector('[data-'+name+']');}
  async work(action){
    try{await action();}
    catch(error){this.find('status').textContent=error.message;}
  }
  request(action,data={}){
    return api('/api/network_databases',{action,id:this.current?.id,password:this.find('password').value,...data});
  }
  async list(id=this.current?.id){
    this.profiles=await this.request('list');
    const input=this.find('profiles');
    input.replaceChildren(new Option('Choose a connection',''),...this.profiles.map(item=>new Option(item.name,item.id)));
    input.value=id||'';this.select();
  }
  select(){
    this.generation++;
    this.current=this.profiles.find(item=>item.id===this.find('profiles').value)||null;
    this.find('password').value='';this.result=null;this.columns=[];this.tables=[];this.schemas=[];
    this.find('schema').replaceChildren(new Option('Select a schema',''));
    this.find('tables').replaceChildren(new Option('Select a table',''));
    this.find('results').replaceChildren();this.find('sql').value='';
    this.find('status').textContent=this.current?`${this.current.kind==='postgres'?'PostgreSQL':'MySQL'} · ${this.current.host}:${this.current.port} · read-only`:'Create a connection profile to browse your database.';
    this.restoreHistory();
    this.controls();
  }
  controls(){
    for(const name of ['connect','edit','remove','run','explain','export-json','export-csv','history','save-query','prev','next'])this.find(name).disabled=!this.current||!!this.key;
    this.find('prev').disabled||=!this.result?.offset;
    this.find('next').disabled||=!this.result?.more;
    this.find('export-json').disabled||=!this.result;
    this.find('export-csv').disabled||=!this.result;
    this.find('cancel').disabled=!this.key;
    this.find('profiles').disabled=!!this.key;
  }
  profile(edit=false){
    const old=edit?this.current:null;
    const setup=this.forms.form('network-db-profile',edit?'Edit database profile':'New database profile',`
      <label>Name <input name="name" maxlength="150" required></label>
      <label>Engine <select name="kind"><option value="postgres">PostgreSQL</option><option value="mysql">MySQL</option></select></label>
      <label>Host <input name="host" required></label><label>Port <input name="port" type="number" min="1" max="65535"></label>
      <label>Database <input name="database" required></label><label>Username <input name="user" required></label>
      <label>CA file path <input name="ca" placeholder="Use the driver's trusted authorities"></label>
      <label>Save password to macOS Keychain <input type="password" name="password" autocomplete="new-password"></label>
      <label><input type="checkbox" name="forget"> Remove previously saved password</label>
      <p>Connections verify the server certificate and hostname.</p>`);
    for(const key of ['name','kind','host','port','database','user','ca'])if(old)setup.form.elements[key].value=old[key];
    this.forms.submit(setup,async data=>{
      const saved=await this.request('save',{...Object.fromEntries(data),id:old?.id||'',forget:data.has('forget')});
      await this.list(saved.id);
    });
  }
  async remove(){
    if(!confirm('Remove this database profile and its saved password?'))return;
    await this.request('remove');await this.list('');
  }
  async catalog(){
    const generation=this.generation;
    const schemas=await this.request('schemas');
    if(generation!==this.generation)return;
    this.schemas=schemas;
    const selector=this.find('schema');
    selector.replaceChildren(new Option('Select a schema',''),...schemas.map(name=>new Option(name,name)));
    const choice=schemas.includes(this.current.database)?this.current.database:schemas.includes('public')?'public':schemas[0];
    if(choice){selector.value=choice;await this.loadTables();}
    this.find('status').textContent=`Connected · ${schemas.length} visible schemas`;
  }
  async loadTables(){
    const schema=this.find('schema').value,generation=this.generation;
    const tables=schema?await this.request('tables',{schema}):[];
    if(generation!==this.generation||schema!==this.find('schema').value)return;
    this.tables=tables.map(item=>item.name);this.columns=[];
    this.find('tables').replaceChildren(new Option('Select a table',''),...tables.map(item=>new Option(item.name+' · '+item.type,item.name)));
  }
  quote(name){
    const delimiter=this.current.kind==='mysql'?String.fromCharCode(96):'"';
    return delimiter+name.replaceAll(delimiter,delimiter+delimiter)+delimiter;
  }
  async describe(){
    const table=this.find('tables').value,schema=this.find('schema').value,generation=this.generation;
    if(!table||!schema)return;
    const result=await this.request('describe',{table,schema});
    if(generation!==this.generation||table!==this.find('tables').value)return;
    this.result=null;this.columns=result.columns.rows.map(row=>row[0]);this.controls();
    this.find('sql').value='SELECT * FROM '+this.quote(schema)+'.'+this.quote(table);
    const content=this.find('results');content.replaceChildren();
    for(const [key,value] of Object.entries(result))content.append(projectNode('h3',key),this.table(value.columns,value.rows));
    this.find('status').textContent=`${schema}.${table}`;
  }
  table(columns,rows){
    const result=projectNode('table'),head=result.createTHead().insertRow(),body=result.createTBody();
    for(const heading of columns)head.append(projectNode('th',heading));
    for(const row of rows){
      const line=body.insertRow();
      for(const value of row)line.insertCell().textContent=value===null?'NULL':typeof value==='object'?JSON.stringify(value):String(value);
    }
    return result;
  }
  queryHistory(){
    return store.get('networkQueries:'+this.current?.id,{saved:[],recent:[]});
  }
  restoreHistory(){
    const selector=this.find('history');
    selector.replaceChildren(new Option('Saved and recent queries',''));
    if(!this.current)return;
    const history=this.queryHistory();
    for(const [label,items] of [['Saved',history.saved],['Recent',history.recent]]){
      const group=projectNode('optgroup');group.label=label;
      for(const item of items)group.append(new Option(item.name,item.sql));
      selector.append(group);
    }
  }
  async saveQuery(){
    const sql=this.find('sql').value.trim();
    if(!sql)throw new Error('Enter a query first.');
    const title=await promptBox('Name this query','','Save');
    if(!title)return;
    const history=this.queryHistory();
    history.saved=[{name:title,sql},...history.saved.filter(item=>item.name!==title)].slice(0,50);
    store.set('networkQueries:'+this.current.id,history);this.restoreHistory();
  }
  async run(paginate=false,offset=0,explain=false){
    if(this.key)return;
    const text=paginate?this.statement:(explain?'EXPLAIN ':'')+this.find('sql').value.trim();
    const key=crypto.randomUUID();
    this.statement=text;this.key=key;this.controls();this.find('status').textContent='Query running…';
    try{
      const data=await this.request('query',{key,sql:text,offset});
      this.result=data;
      this.find('results').replaceChildren(this.table(data.columns,data.rows));
      this.find('status').textContent=data.rows.length?`Rows ${data.offset+1}–${data.offset+data.rows.length}`:'No rows returned.';
      if(!paginate){
        const history=this.queryHistory(),sql=this.find('sql').value.trim();
        history.recent=[{name:sql.slice(0,100),sql},...history.recent.filter(item=>item.sql!==sql)].slice(0,20);
        store.set('networkQueries:'+this.current.id,history);this.restoreHistory();
      }
    }finally{this.key=null;this.controls();}
  }
  export(csv){
    const {columns,rows}=this.result;
    const cell=value=>{
      let text=value==null?'':typeof value==='object'?JSON.stringify(value):String(value);
      if(typeof value==='string'&&/^[=+@\-\t\r]/.test(text))text="'"+text;
      return '"'+text.replaceAll('"','""')+'"';
    };
    const content=csv?[columns,...rows].map(row=>row.map(cell).join(',')).join('\r\n'):JSON.stringify({columns,rows},null,2);
    downloadCanvasFile(new Blob([content],{type:csv?'text/csv':'application/json'}),csv?'database-results.csv':'database-results.json');
  }
  complete(event){
    if(!(event.ctrlKey&&event.code==='Space')||!this.current)return;
    event.preventDefault();
    const editor=event.target,position=editor.selectionStart;
    const prefix=editor.value.slice(0,position).match(/[a-z_][a-z_0-9]*$/i)?.[0]||'';
    const keywords=['SELECT','FROM','WHERE','JOIN','GROUP BY','ORDER BY','LIMIT','OFFSET','COUNT','EXPLAIN'];
    const items=[...keywords.map(word=>[word,word]),...[...new Set([...this.schemas,...this.tables,...this.columns])].map(name=>[name,this.quote(name)])]
      .filter(([name])=>name.toLowerCase().startsWith(prefix.toLowerCase())).slice(0,30);
    if(!items.length)return;
    const choices=this.find('complete');
    choices.hidden=false;choices.replaceChildren(new Option('Select a completion',''),...items.map(item=>new Option(...item)));choices.focus();
    choices.onchange=()=>{
      if(choices.value)editor.setRangeText(choices.value,position-prefix.length,position,'end');
      choices.hidden=true;editor.focus();
    };
  }
}

async function openNetworkDatabases(){
  if($('#network-database-explorer')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('network-database-explorer',`
    <header class="knowledge-head"><h2>PostgreSQL and MySQL</h2><button class="btn sm" data-close>Close</button></header>
    <div class="sqlite-toolbar"><label>Connection profile <select data-profiles></select></label>
      <button class="btn sm" data-new>New profile</button><button class="btn sm" data-edit>Edit profile</button><button class="btn sm" data-remove>Remove profile</button>
      <label>Session password <input type="password" data-password autocomplete="off"></label><button class="btn pri" data-connect>Connect</button></div>
    <div class="sqlite-toolbar"><label>Schema <select data-schema></select></label><label>Table or view <select data-tables></select></label></div>
    <label>SQL<textarea spellcheck="false" data-sql rows="5"></textarea></label><select data-complete hidden aria-label="SQL completions"></select>
    <div class="sqlite-toolbar"><button class="btn pri" data-run>Run query</button><button class="btn sm" data-explain>Explain plan</button>
      <button class="btn sm" data-cancel disabled>Cancel</button><button class="btn sm" data-prev>Previous page</button><button class="btn sm" data-next>Next page</button>
      <button class="btn sm" data-save-query>Save query</button><select data-history aria-label="Saved and recent queries"></select>
      <button class="btn sm" data-export-json>Export JSON page</button><button class="btn sm" data-export-csv>Export CSV page</button></div>
    <p data-status aria-live="polite"></p><div data-results class="sqlite-results"></div>`,'sqlite-dialog');
  const frame=dialog.querySelector('.dlg'),workspace=new NetworkDatabaseExplorer(dialog);
  frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','PostgreSQL and MySQL');
  const dismiss=dialog.close;
  dialog.close=()=>{if(!workspace.key)dismiss();};
  const actions={close:dialog.close,new:()=>workspace.profile(),edit:()=>workspace.profile(true),remove:()=>workspace.remove(),
    connect:()=>workspace.catalog(),run:()=>workspace.run(),explain:()=>workspace.run(false,0,true),
    cancel:()=>workspace.request('cancel',{key:workspace.key}),prev:()=>workspace.run(true,Math.max(0,workspace.result.offset-50)),
    next:()=>workspace.run(true,workspace.result.offset+50),'export-json':()=>workspace.export(false),'export-csv':()=>workspace.export(true),
    'save-query':()=>workspace.saveQuery()};
  for(const [name,handler] of Object.entries(actions))workspace.find(name).onclick=()=>workspace.work(handler);
  workspace.find('history').onchange=event=>{
    if(event.target.value)workspace.find('sql').value=event.target.value;
    event.target.selectedIndex=0;
  };
  workspace.find('profiles').onchange=()=>workspace.select();
  workspace.find('schema').onchange=()=>workspace.work(()=>workspace.loadTables());
  workspace.find('tables').onchange=()=>workspace.work(()=>workspace.describe());
  workspace.find('sql').onkeydown=event=>workspace.complete(event);
  workspace.controls();await workspace.work(()=>workspace.list());
}
