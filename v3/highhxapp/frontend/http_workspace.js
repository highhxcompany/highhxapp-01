function httpValues(value){
  return value.split('\n').filter(line=>line.trim()).map(line=>{
    const index=line.indexOf(':');
    if(index<1)throw new Error('Use one name: value pair per line.');
    return [line.slice(0,index).trim(),line.slice(index+1).trimStart()];
  });
}

function httpValueLines(values){return (values||[]).map(([key,value])=>key+': '+value).join('\n');}

async function httpFile(file){
  if(file.size>8*1024*1024)throw new Error('Uploads are limited to 8 MiB.');
  return await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(',',2)[1]);
    reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file);
  });
}

class HttpWorkBench {
  constructor(dialog){
    this.dialog=dialog;this.form=dialog.querySelector('form');this.fields=this.form.elements;
    this.status=dialog.querySelector('[data-http-status]');this.response=dialog.querySelector('[data-response]');
    this.records=[];this.secretValues=[];this.active=null;this.running=false;this.stopRun=false;
    this.fields.mode.onchange=()=>this.refreshBody();
    this.fields.auth_mode.onchange=()=>this.refreshAuth();
    this.form.onsubmit=event=>{event.preventDefault();this.perform(()=>this.send());};
  }
  request(action,data={}){return api('/api/http_workspace',{action,...data});}
  async perform(work){
    try{await work();}
    catch(error){this.status.textContent=error.message;}
  }
  async catalog(){
    const result=await this.request('list');
    this.records=result.requests;
    const record=this.fields.saved.value,env=this.fields.environment.value;
    this.fields.saved.replaceChildren(new Option('New request',''));
    for(const item of this.records)this.fields.saved.add(new Option([item.collection,item.folder,item.name].filter(Boolean).join(' / '),item.id));
    this.fields.saved.value=record;
    const collections=[...new Set(this.records.map(row=>row.collection))];
    this.dialog.querySelector('datalist').replaceChildren(...collections.map(name=>projectNode('option',name)));
    this.fields.environment.replaceChildren(new Option('No environment',''));
    for(const name of result.environments)this.fields.environment.add(new Option(name,name));
    if(result.environments.includes(env))this.fields.environment.value=env;
    this.dialog.querySelector('[data-delete]').disabled=!this.id;
  }
  fill(req={}){
    this.id=req.id||null;this.savedUpload=null;
    const auth=req.auth||{};
    const formMode=req.mode||'none';
    for(const [key,value] of Object.entries({
      name:req.name||'',collection:req.collection||this.fields.collection.value,folder:req.folder||'',
      method:req.method||'GET',url:req.url||'',headers:httpValueLines(req.headers),query:httpValueLines(req.query),
      assertions:httpValueLines(req.assertions),timeout:req.timeout||20,mode:formMode,body:req.body||'',
      auth_mode:auth.mode||'none',auth_user:auth.user||'',auth_value:auth.value||'',auth_location:auth.location||'header'
    }))this.fields[key].value=value;
    this.fields.upload.value='';
    if(formMode==='form')this.fields.body.value=httpValueLines(JSON.parse(req.body||'[]'));
    if(formMode==='multipart'){
      const fields=JSON.parse(req.body||'[]');this.savedUpload=fields.filter(row=>row.filename);
      this.fields.body.value=httpValueLines(fields.filter(row=>!row.filename).map(row=>[row.name,row.value]));
    }
    if(formMode==='binary'){this.savedUpload=req.body;this.fields.body.value='';}
    if(formMode==='graphql'){
      const data=JSON.parse(req.body||'{}');
      this.fields.body.value=data.query||'';this.fields.variables.value=JSON.stringify(data.variables||{},null,2);
    }
    this.refreshBody();this.refreshAuth();
    this.dialog.querySelector('[data-delete]').disabled=!this.id;
  }
  refreshBody(){
    const mode=this.fields.mode.value;
    this.fields.body.closest('label').hidden=['none','binary'].includes(mode);
    this.fields.variables.closest('label').hidden=mode!=='graphql';
    this.fields.upload.closest('label').hidden=!['binary','multipart'].includes(mode);
    this.fields.upload.multiple=mode==='multipart';
    this.fields.body.placeholder=['multipart','form'].includes(mode)?'name: value':'';
    this.dialog.querySelector('[data-clear-upload]').hidden=!['binary','multipart'].includes(mode)||!this.savedUpload?.length;
  }
  refreshAuth(){
    const mode=this.fields.auth_mode.value;
    this.fields.auth_user.closest('label').hidden=!['basic','key'].includes(mode);
    this.fields.auth_value.closest('label').hidden=mode==='none';
    this.fields.auth_location.closest('label').hidden=mode!=='key';
  }
  async draft(){
    const f=this.fields,value=key=>f[key].value;
    const mode=value('mode');let body=value('body');
    const files=Array.from(f.upload.files);
    if(files.reduce((total,file)=>total+file.size,0)>8*1024*1024)throw new Error('Combined upload size exceeds 8 MiB.');
    if(mode==='binary'){
      body=files[0]?await httpFile(files[0]):typeof this.savedUpload==='string'?this.savedUpload:'';
    }else if(mode==='multipart'){
      const fields=httpValues(body).map(([name,value])=>({name,value}));
      const uploads=files.length?await Promise.all(files.map(async file=>({name:f.upload_name.value.trim()||'file',filename:file.name,value:await httpFile(file)}))):Array.isArray(this.savedUpload)?this.savedUpload:[];
      body=JSON.stringify([...fields,...uploads]);
    }else if(mode==='form')body=JSON.stringify(httpValues(body));
    else if(mode==='graphql')body=JSON.stringify({query:body,variables:JSON.parse(value('variables')||'{}')});
    return {id:this.id,name:value('name'),folder:value('folder'),method:value('method'),url:value('url').trim(),
      headers:httpValues(value('headers')),query:httpValues(value('query')),assertions:httpValues(value('assertions')),
      timeout:Number(value('timeout')),mode,body,auth:{mode:value('auth_mode'),user:value('auth_user'),
      value:value('auth_value'),location:value('auth_location')}};
  }
  async save(){
    const request=await this.draft();
    const saved=await this.request('save',{request,collection:this.fields.collection.value});
    this.id=saved.id;await this.catalog();this.fields.saved.value=this.id;
    this.status.textContent='Request saved. Literal authentication values stay out of saved requests.';
  }
  async send(request=null){
    if(this.active)throw new Error('A request is already running.');
    if(!request)request=await this.draft();
    const key=crypto.randomUUID();this.active=key;this.status.textContent='Sending request…';
    this.dialog.querySelector('[data-cancel]').disabled=false;
    try{
      const result=await this.request('send',{key,request,environment:this.fields.environment.value,secrets:this.secretValues,cookies:this.fields.cookies.checked});
      this.render(result);return result;
    }finally{
      this.active=null;this.dialog.querySelector('[data-cancel]').disabled=!this.running;
    }
  }
  render(result){
    this.status.textContent=`HTTP ${result.status} ${result.reason} · ${result.time_ms} ms · ${result.size.toLocaleString()} bytes`;
    let content=result.text;
    try{content=JSON.stringify(JSON.parse(content),null,2);}catch(error){if(!(error instanceof SyntaxError))throw error;}
    const details=projectNode('details'),summary=projectNode('summary','Response headers');
    details.append(summary,projectNode('pre',httpValueLines(result.headers)));
    this.response.replaceChildren(details);
    if(result.assertions.length){
      const list=projectNode('ul');
      for(const check of result.assertions)list.append(projectNode('li',(check.passed?'Pass':'Fail')+' · '+check.field));
      this.response.append(list);
    }
    if(result.binary)this.response.append(projectButton('Download response body',()=>{
      const bytes=Uint8Array.from(atob(result.binary),char=>char.charCodeAt(0));
      downloadCanvasFile(new Blob([bytes],{type:'application/octet-stream'}),'response.bin');
    }));
    else this.response.append(projectNode('pre',content||'No response body.'));
  }
  async run(){
    if(this.active||this.running)throw new Error('Wait for the active request.');
    const requests=await this.request('collection',{collection:this.fields.collection.value});
    if(!requests.length)throw new Error('Choose a saved collection to run.');
    this.running=true;this.stopRun=false;
    const summary=projectNode('ul');
    try{
      for(const request of requests){
        if(this.stopRun)break;
        try{
          const result=await this.send(request);
          const count=result.assertions.filter(value=>value.passed).length;
          summary.append(projectNode('li',`${request.method} ${request.name} · HTTP ${result.status} · ${result.time_ms} ms · ${count}/${result.assertions.length} assertions passed`));
        }catch(error){summary.append(projectNode('li',request.name+' · '+error.message));}
      }
      this.response.replaceChildren(summary);
      this.status.textContent=this.stopRun?'Collection run cancelled.':'Collection run finished.';
    }finally{
      this.running=false;this.dialog.querySelector('[data-cancel]').disabled=true;
    }
  }
  async cancel(){
    this.stopRun=true;
    if(this.active)await this.request('cancel',{key:this.active});
  }
}

class HttpWorkbenchTools {
  constructor(work){this.work=work;this.forms=new ProjectEditor(work);}
  async environment(){
    const w=this.work,f=w.fields,name=f.environment.value;
    const data=name?await w.request('environment',{name}):{};
    const setup=this.forms.form('http-var-editor','Environment variables',`
      <label>Environment name <input name="name" maxlength="150" required></label>
      <label>Saved variables <textarea name="values" rows="5" placeholder="base_url: https://localhost:9000"></textarea></label>
      <p>Use {{name}} in request fields. Saved variables are stored with the vault.</p>
      <button type="button" class="btn sm" data-new>New environment</button>
      <button type="button" class="btn sm" data-remove>Delete environment</button>`);
    const fields=setup.form.elements;fields.name.value=name;fields.values.value=httpValueLines(Object.entries(data));
    setup.form.querySelector('[data-new]').onclick=()=>{fields.name.value='';fields.values.value='';fields.name.focus();};
    const remove=setup.form.querySelector('[data-remove]');remove.disabled=!name;
    remove.onclick=()=>w.perform(async()=>{
      if(!confirm('Delete this environment and its saved variables?'))return;
      await w.request('delete_environment',{name});await w.catalog();setup.dialog.close();
    });
    this.forms.submit(setup,async fd=>{
      const name=String(fd.get('name')).trim();
      await w.request('save_environment',{name,values:httpValues(String(fd.get('values')))});
      await w.catalog();f.environment.value=name;w.status.textContent='Environment saved.';
    });
  }
  secret(){
    const w=this.work;
    const setup=this.forms.form('http-secret-editor','Session secret',`
      <label>Variable name <input name="name" pattern="[A-Za-z_][A-Za-z0-9_.-]*" required></label>
      <label>Secret value <input type="password" name="value" autocomplete="off" required></label>
      <p>Reference it with {{name}}. Closing the API workspace clears session secrets.</p>`);
    this.forms.submit(setup,async fd=>{
      const name=String(fd.get('name'));w.secretValues=w.secretValues.filter(row=>row[0]!==name);
      w.secretValues.push([name,String(fd.get('value'))]);w.status.textContent='Session secret set for '+name+'.';
    });
  }
  oauth(){
    const w=this.work;
    const setup=this.forms.form('http-oauth-editor','OAuth client credentials',`
      <label>HTTPS token endpoint <input name="url" type="url" required></label>
      <label>Client ID <input name="client_id" required></label>
      <label>Client secret <input name="client_secret" type="password" autocomplete="off" required></label>
      <label>Scope <input name="scope"></label>
      <label>Token variable name <input name="name" pattern="[A-Za-z_][A-Za-z0-9_.-]*" value="access_token" required></label>`);
    this.forms.submit(setup,async fd=>{
      const config=Object.fromEntries(fd);
      const result=await w.request('oauth',{key:crypto.randomUUID(),...config});
      w.secretValues=w.secretValues.filter(row=>row[0]!==config.name);
      w.secretValues.push([config.name,result.access_token]);
      w.fields.auth_mode.value='bearer';w.fields.auth_value.value='{{'+config.name+'}}';w.refreshAuth();
      w.status.textContent='OAuth access token is available for this session.';
    });
  }
  async history(){
    const w=this.work;
    const records=await w.request('history'),list=projectNode('ul');
    for(const row of records)list.append(projectNode('li',`${new Date(row.time).toLocaleString()} · ${row.method} ${row.name||'Unsaved request'} · HTTP ${row.status} · ${row.duration} ms · ${row.size} bytes`));
    const clear=projectButton('Clear history',()=>w.perform(async()=>{
      if(!confirm('Clear API request history?'))return;
      await w.request('clear_history');await this.history();
    }));
    w.response.replaceChildren(projectNode('h3','Request history'),clear,list);
    if(!records.length)list.append(projectNode('li','No saved executions.'));
  }
  async cookies(){
    const w=this.work,list=projectNode('ul');
    for(const item of await w.request('cookies'))list.append(projectNode('li',`${item.name} · ${item.domain}${item.path}${item.secure?' · secure':''}`));
    if(!list.children.length)list.append(projectNode('li','No session cookies.'));
    const clear=projectButton('Clear cookies',()=>w.perform(async()=>{await w.request('clear_cookies');await this.cookies();}));
    w.response.replaceChildren(projectNode('h3','Session cookies'),clear,list);
  }
  interchange(){
    const w=this.work;
    const setup=this.forms.form('http-transfer-editor','Import and export requests',`
      <label>Operation <select name="operation"><option value="curl_import">Import cURL</option><option value="postman_import">Import Postman JSON</option>
        <option value="openapi_import">Import OpenAPI 3 JSON</option><option value="curl_export">Export cURL</option>
        <option value="postman_export">Export Postman JSON</option></select></label>
      <label>Destination collection <input name="collection" maxlength="150"></label>
      <label>Import source <textarea name="text" rows="8"></textarea></label>
      <label>Or choose a source file <input name="file" type="file" accept=".json,.txt,.sh"></label>`);
    setup.form.elements.collection.value=w.fields.collection.value;
    this.forms.submit(setup,async fd=>{
      const action=fd.get('operation'),collection=String(fd.get('collection')).trim();
      const file=setup.form.elements.file.files[0];
      if(file?.size>8*1024*1024)throw new Error('Import file exceeds 8 MiB.');
      if(action==='curl_import'){
        const request=await w.request(action,{text:file?await file.text():fd.get('text')});w.fill(request);w.fields.saved.value='';
        w.status.textContent='cURL imported into the request editor.';
      }else if(action==='curl_export'||action==='postman_export'){
        if(!confirm('Review URL, parameters, headers and body for secrets before exporting. Continue?'))throw new Error('Export cancelled.');
        const result=await w.request(action,action==='curl_export'?{request:await w.draft()}:{collection});
        const isCurl=action==='curl_export',body=isCurl?result.command:JSON.stringify(result,null,2);
        downloadCanvasFile(new Blob([body],{type:isCurl?'text/plain':'application/json'}),isCurl?'request-curl.txt':'postman-collection.json');
      }else{
        if(!collection)throw new Error('Enter a destination collection name.');
        const result=await w.request(action,{collection,text:file?await file.text():fd.get('text')});
        w.fields.collection.value=collection;await w.catalog();w.status.textContent=`Imported ${result.count} requests.`;
      }
    });
  }
  async schema(){
    const w=this.work;
    if(w.fields.mode.value!=='graphql')throw new Error('Select GraphQL body mode first.');
    const request=await w.draft();
    request.body=JSON.stringify({query:'query WorkspaceSchema { __schema { queryType { name } mutationType { name } subscriptionType { name } types { kind name fields { name type { kind name ofType { name } } args { name type { name ofType { name } } } } } } }'});
    const result=await w.send(request),schema=JSON.parse(result.text).data?.__schema;
    if(!schema)throw new Error('The server did not return an introspection schema.');
    const filter=projectNode('input'),list=projectNode('div');
    filter.placeholder='Filter GraphQL types';filter.setAttribute('aria-label','Filter GraphQL types');
    const render=()=>{
      list.replaceChildren();
      const names=schema.types.filter(type=>type.name.toLowerCase().includes(filter.value.trim().toLowerCase()));
      for(const type of names){
        const group=projectNode('details');group.append(projectNode('summary',type.kind+' '+type.name));
        for(const field of type.fields||[])group.append(projectNode('div',field.name+'('+field.args.map(arg=>arg.name+': '+(arg.type.name||arg.type.ofType?.name||arg.type.kind||'')).join(', ')+'): '+(field.type.name||field.type.ofType?.name||field.type.kind)));
        list.append(group);
      }
    };
    filter.oninput=render;render();w.response.replaceChildren(projectNode('h3','GraphQL schema'),filter,list);
  }
}

async function openHttpWorkbench(initial){
  if(D.role&&D.role!=='owner')return;
  if($('#http-workspace')){
    if(initial==='websocket')$('#http-workspace [data-websocket]')?.click();
    return;
  }
  const dialog=overlay('http-workspace',`
    <header class="knowledge-head"><h2>API workspace</h2><button class="btn sm" data-close>Close</button></header>
    <form class="http-form">
      <div class="project-toolbar"><label>Saved request <select name="saved"></select></label><label>Collection <input name="collection" list="http-collections" maxlength="150"></label>
        <datalist id="http-collections"></datalist><label>Folder <input name="folder" maxlength="150" placeholder="Parent/Child"></label><label>Request name <input name="name" maxlength="150"></label>
        <button class="btn sm" type="button" data-save>Save</button><button class="btn sm" type="button" data-delete disabled>Delete</button></div>
      <div class="project-toolbar"><label>Method <select name="method">${['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'].map(method=>'<option>'+method+'</option>').join('')}</select></label>
        <label class="http-url">URL <input name="url" autocomplete="off" required></label><label>Timeout (seconds) <input name="timeout" type="number" min="0.2" max="120" step="0.1" value="20"></label>
        <button class="btn sm pri" type="submit">Send</button><button class="btn sm" type="button" data-cancel disabled>Cancel</button></div>
      <details><summary>Parameters and headers</summary><div class="http-columns">
        <label>Query parameters <textarea name="query" rows="3" placeholder="name: value"></textarea></label>
        <label>Request headers <textarea name="headers" rows="3" placeholder="Content-Type: application/json"></textarea></label></div></details>
      <details><summary>Authentication and variables</summary><div class="project-toolbar">
        <label>Authentication <select name="auth_mode"><option value="none">None</option><option value="basic">Basic</option><option value="bearer">Bearer</option><option value="key">API key</option></select></label>
        <label>Username / key name <input name="auth_user" autocomplete="off"></label><label>Password / token / key <input type="password" name="auth_value" autocomplete="off"></label>
        <label>Key location <select name="auth_location"><option value="header">Header</option><option value="query">Query</option></select></label>
        <button class="btn sm" type="button" data-oauth>OAuth token</button></div><div class="project-toolbar">
        <label>Environment <select name="environment"></select></label><button class="btn sm" type="button" data-environment>Edit environment</button>
        <button class="btn sm" type="button" data-secret>Set session secret</button><label><input type="checkbox" name="cookies"> Use session cookies</label><button class="btn sm" type="button" data-cookies>Cookies</button></div></details>
      <div class="project-toolbar"><label>Body type <select name="mode"><option value="none">None</option><option value="json">JSON</option><option value="text">Text</option>
        <option value="form">URL-encoded form</option><option value="multipart">Multipart form</option><option value="binary">Binary file</option><option value="graphql">GraphQL</option></select></label>
        <label hidden>Upload field <input name="upload_name" placeholder="file"> Files <input name="upload" type="file"></label>
        <button class="btn sm" type="button" data-clear-upload hidden>Clear saved upload</button></div>
      <label hidden>Body or GraphQL operation <textarea name="body" rows="5"></textarea></label>
      <label hidden>GraphQL variables (JSON) <textarea name="variables" rows="3">{}</textarea></label>
      <details><summary>Response assertions</summary><label>Checks <textarea name="assertions" rows="3" placeholder="status: 200&#10;json result.ok: true&#10;body contains: expected text"></textarea></label></details>
      <div class="project-toolbar"><button class="btn sm" type="button" data-run>Run collection</button><button class="btn sm" type="button" data-history>History</button>
        <button class="btn sm" type="button" data-transfer>Import / export</button><button class="btn sm" type="button" data-schema>GraphQL schema</button><button class="btn sm" type="button" data-websocket>WebSocket</button></div>
    </form><p data-http-status aria-live="polite"></p><section data-response aria-label="API response"></section>`,'http-dialog');
  const frame=dialog.querySelector('.dlg'),work=new HttpWorkBench(dialog),tools=new HttpWorkbenchTools(work),close=dialog.close;
  frame.setAttribute('role','dialog');frame.setAttribute('aria-label','API workspace');frame.setAttribute('aria-modal','true');
  dialog.close=()=>{
    if(work.active||work.running){work.status.textContent='Cancel the active request or run before closing.';return;}
    work.secretValues=[];close();$('#fHTTP').focus();
  };
  const action=(name,handler)=>{dialog.querySelector('[data-'+name+']').onclick=()=>work.perform(handler);};
  action('close',dialog.close);action('save',()=>work.save());action('cancel',()=>work.cancel());action('run',()=>work.run());
  action('history',()=>tools.history());action('environment',()=>tools.environment());action('secret',()=>tools.secret());
  action('cookies',()=>tools.cookies());action('transfer',()=>tools.interchange());action('schema',()=>tools.schema());action('oauth',()=>tools.oauth());
  action('websocket',()=>new HttpWebSocket(work).open());
  action('clear-upload',()=>{work.savedUpload=null;work.fields.upload.value='';work.refreshBody();});
  action('delete',async()=>{
    if(!work.id||!confirm('Delete the saved API request?'))return;
    await work.request('delete',{id:work.id});work.fill();await work.catalog();work.status.textContent='Request deleted.';
  });
  work.fields.saved.onchange=()=>work.perform(async()=>{
    const id=work.fields.saved.value;
    work.fill(id?await work.request('load',{id}):{});
  });
  work.fill();
  await work.perform(()=>work.catalog());
  if(initial==='websocket'&&dialog.isConnected)dialog.querySelector('[data-websocket]').click();
}
$('#fHTTP').onclick=openHttpWorkbench;
