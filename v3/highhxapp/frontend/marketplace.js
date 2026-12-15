const MARKET_KINDS=['plugin','theme','workflow','template'];

class Marketplace {
  constructor(dialog){this.dialog=dialog;this.forms=new ProjectEditor(this);this.items=[];this.current=null;}
  find(name){return this.dialog.querySelector('[data-'+name+']');}
  request(action,data={}){return PackageExtensions.request(action,data);}
  status(value){this.find('status').textContent=value;}
  async work(action){try{await action();}catch(error){this.status(error.message);}}
  async catalog(){
    this.items=await this.request('catalog');
    const options=this.find('category'),choice=options.value;
    options.replaceChildren(new Option('All categories',''),...[...new Set(this.items.map(item=>item.category||'General'))].sort().map(value=>new Option(value,value)));
    if(Array.from(options.options).some(option=>option.value===choice))options.value=choice;
    this.render();
  }
  render(){
    const query=this.find('search').value.trim().toLowerCase(),category=this.find('category').value;
    const kind=this.find('kind').value,filter=this.find('filter').value,groups=new Map();
    for(const item of this.items){
      if(kind&&item.kind!==kind||category&&(item.category||'General')!==category)continue;
      if(filter==='installed'&&!item.installed||filter==='compatible'&&!item.compatible||filter==='signed'&&!item.signed)continue;
      if(query&&![item.name,item.description||'',item.publisher,item.id].join(' ').toLowerCase().includes(query))continue;
      if(!groups.has(item.id))groups.set(item.id,[]);
      groups.get(item.id).push(item);
    }
    const list=this.find('catalog');list.replaceChildren();
    for(const versions of groups.values()){
      const [latest]=versions,selected=versions.find(item=>item.version===item.installed?.version)||latest;
      const row=projectNode('article',null,'market-row');
      row.append(projectButton(selected.name,()=>this.work(()=>this.details(selected,versions))),
        projectNode('small',`${selected.kind} · ${selected.publisher} · ${selected.version}`),
        projectNode('p',selected.description||''));
      if(selected.installed&&latest.version!==selected.installed.version)row.append(projectNode('span','Update available: '+latest.version));
      list.append(row);
    }
    if(!list.children.length)list.append(projectNode('p',this.items.length?'No packages match the filters.':'The local registry is empty. Import an artifact or load a configured registry.'));
  }
  async details(item,versions=this.items.filter(value=>value.id===item.id)){
    this.current=item;
    const data=await this.request('package',{id:item.id,version:item.version});
    if(this.current!==item)return;
    const out=this.find('details'),toolbar=projectNode('div',null,'project-toolbar'),version=projectNode('select');
    version.setAttribute('aria-label','Package version');
    for(const entry of versions)version.add(new Option(entry.version,entry.version));
    version.value=item.version;version.onchange=()=>this.work(()=>this.details(versions.find(entry=>entry.version===version.value),versions));
    toolbar.append(version);
    const selected=item.installed?.version===item.version;
    if(!selected&&item.compatible)toolbar.append(projectButton(item.installed?(item.version===versions[0].version?'Update package':'Install selected version'):'Install',()=>this.work(()=>this.install(item))));
    if(selected){
      toolbar.append(projectButton(item.installed.enabled?'Deactivate and unload':'Activate',()=>this.work(()=>this.toggle(item,!item.installed.enabled))),
        projectButton('Configure',()=>this.work(()=>this.configure(item))),
        projectButton('Uninstall',()=>this.work(()=>this.uninstall(item))));
    }
    toolbar.append(projectButton('Report problem',()=>this.report(item)));
    out.replaceChildren(projectNode('h3',item.name),toolbar,
      projectNode('p',data.signed?'Signature verified against a pinned publisher key.':'Local package without a verified publisher signature.'),
      projectNode('p',item.compatible?'Compatible with this application version.':'Incompatible with this application version.'),
      projectNode('p',item.description||''),projectNode('small','SHA-256 '+data.digest));
    for(const message of data.warnings)out.append(projectNode('p',message));
    for(const shot of data.screenshots){
      const image=projectNode('img');image.alt=shot.name;image.src='data:image/png;base64,'+shot.png;out.append(image);
    }
    const dependencies=Object.entries(item.dependencies||{});
    if(dependencies.length){
      const list=projectNode('ul');
      for(const [name,spec] of dependencies)list.append(projectNode('li',name+' · '+(spec.min||'any')+' through '+(spec.max||'any')));
      out.append(projectNode('h4','Dependencies'),list);
    }
    if(selected&&item.installed.enabled){
      const actions=projectNode('div',null,'project-toolbar');
      for(const command of data.commands.filter(command=>!command.event))actions.append(PackageExtensions.button(item,command));
      out.append(actions);
    }
  }
  async install(item){
    const plan=await this.request('plan',{id:item.id,version:item.version});
    const summary=plan.map(({manifest,signed})=>`${manifest.name} ${manifest.version} · ${signed?'pinned signature':'unsigned'} · ${manifest.permissions?.join(', ')||'no permissions'}`).join('\n');
    if(!await confirmBox('Install the following packages and approve their declared permissions?\n\n'+summary,'Install'))return;
    const approved=Object.fromEntries(plan.map(row=>[row.manifest.id,row.sha256]));
    await this.request('install',{id:item.id,version:item.version,approved});
    await this.catalog();await PackageExtensions.refresh();
    this.status('Package version installed.');
    await this.details(this.items.find(row=>row.id===item.id&&row.version===item.version));
  }
  async toggle(item,enabled){
    const result=await this.request('enabled',{id:item.id,enabled});
    await this.catalog();await PackageExtensions.refresh();
    for(const effect of result.effects)await PackageExtensions.effect(effect,item.name);
    this.status(enabled?'Package enabled.':'Package deactivated and unloaded.');
    await this.details(this.items.find(row=>row.id===item.id&&row.version===item.version));
  }
  async uninstall(item){
    if(!await confirmBox('Uninstall '+item.name+' and remove its local settings?', 'Uninstall',true))return;
    await this.request('uninstall',{id:item.id});await this.catalog();await PackageExtensions.refresh();
    this.find('details').replaceChildren();this.status('Package uninstalled. Its versions remain available in the registry.');
  }
  async configure(item){
    const data=await this.request('settings',{id:item.id});
    const setup=this.forms.form('market-settings','Configure '+item.name,'<div data-fields></div>');
    if(!Object.keys(data.fields).length)setup.form.querySelector('[data-fields]').append(projectNode('p','This package has no configurable fields.'));
    for(const [key,field] of Object.entries(data.fields)){
      const label=projectNode('label',field.label),input=projectNode('input');
      input.name=key;input.value=data.values[key]??field.default??'';input.maxLength=2000;
      label.append(input);setup.form.querySelector('[data-fields]').append(label);
    }
    this.forms.submit(setup,async fields=>{
      await this.request('configure',{id:item.id,values:Object.fromEntries(fields)});
      this.status('Package settings saved.');
    });
  }
  report(item){
    const setup=this.forms.form('market-report','Report '+item.name,
      '<label>Describe the issue <textarea name="message" maxlength="4000" required></textarea></label>','Save report');
    this.forms.submit(setup,async fields=>{
      await this.request('report',{id:item.id,version:item.version,message:fields.get('message')});
      this.status('Report stored locally.');
    });
  }
  async reports(){
    const records=await this.request('reports'),out=this.find('details');
    out.replaceChildren(projectNode('h3','Local package reports'));
    for(const row of records)out.append(projectNode('h4',row.package+' '+row.version),projectNode('p',row.message),projectNode('small',row.time));
    if(!records.length)out.append(projectNode('p','No package reports.'));
    else out.append(projectButton('Export reports',()=>downloadCanvasFile(new Blob([JSON.stringify(records,null,2)],{type:'application/json'}),'package-reports.json')));
  }
  async publishers(){
    const rows=await this.request('publishers'),out=this.find('details');
    out.replaceChildren(projectNode('h3','Pinned publisher profiles'));
    for(const row of rows){
      out.append(projectNode('h4',row.name),projectNode('p',row.description||''),
        projectNode('small',row.id+' · SHA-256 '+row.fingerprint));
    }
    if(!rows.length)out.append(projectNode('p','No verified publisher keys are pinned locally.'));
  }
  pin(){
    const setup=this.forms.form('market-pin','Pin publisher key',`
      <label>Publisher ID <input name="id" required></label><label>Name <input name="name" required></label>
      <label>Description <textarea name="description"></textarea></label><label>PEM public key <textarea name="key" rows="5" required></textarea></label>
      <label>SHA-256 fingerprint confirmed with publisher <input name="fingerprint" required></label>`,'Verify and pin');
    this.forms.submit(setup,async fields=>{
      await this.request('pin',Object.fromEntries(fields));await this.publishers();this.status('Publisher key fingerprint verified and pinned.');
    });
  }
  remote(){
    const setup=this.forms.form('market-remote','Import from HTTPS registry',
      '<label>Registry URL <input name="url" type="url" required></label><p>Remote artifacts must be signed by a publisher whose key is already pinned.</p>','Load registry');
    this.forms.submit(setup,async fields=>{
      const result=await this.request('remote',{url:fields.get('url')});
      await this.catalog();this.status(`Imported ${result.count} signed artifacts.`);
    });
  }
  import(file){return this.work(async()=>{
    if(file.size>5*1024*1024)throw new Error('Package files are limited to 5 MiB.');
    const artifact=await file.text(),parsed=JSON.parse(artifact);
    await this.request('import',{envelope:typeof parsed.artifact==='string'?parsed:{artifact}});
    await this.catalog();this.status('Artifact added to the local registry.');
  });}
  validate(){
    const setup=this.forms.form('market-validate','Package development validator',`
      <label>Declarative artifact JSON <textarea name="artifact" rows="11" required></textarea></label>
      <button class="btn sm" type="button" data-example>Load starter package</button>`,'Validate artifact');
    setup.form.querySelector('[data-example]').onclick=()=>{
      setup.form.elements.artifact.value=JSON.stringify({schema:1,manifest:{id:'local.word-count',publisher:'local.developer',name:'Word count',
        kind:'plugin',version:'1.0.0',category:'Writing',description:'Count words in the current note.',permissions:['note:read']},
        commands:[{id:'count',label:'Count current note words',operation:'word-count',surfaces:['menu','editor']}]},null,2);
    };
    this.forms.submit(setup,async fields=>{
      const result=await this.request('validate',{artifact:fields.get('artifact')});
      const output=this.find('details');
      output.replaceChildren(projectNode('h3','Artifact passed the declarative schema checks'),
        projectNode('p',`${result.manifest.name} · ${result.commands.length} command(s)`));
      for(const warning of result.warnings)output.append(projectNode('p',warning));
    });
  }
}

async function openMarketplace(){
  if($('#marketplace')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('marketplace',`
    <header class="knowledge-head"><h2>Marketplace</h2><button class="btn sm" data-close>Close</button></header>
    <div class="project-toolbar"><label>Search <input data-search></label>
      <label>Package type <select data-kind><option value="">All types</option>${MARKET_KINDS.map(kind=>'<option>'+kind+'</option>').join('')}</select></label>
      <label>Category <select data-category></select></label><label>Show <select data-filter><option value="">All packages</option>
        <option value="installed">Installed</option><option value="compatible">Compatible</option><option value="signed">Verified signature</option></select></label></div>
    <div class="project-toolbar"><label>Import package <input type="file" data-import accept=".json"></label>
      <button class="btn sm" data-remote>Load registry</button><button class="btn sm" data-publishers>Publishers</button>
      <button class="btn sm" data-pin>Pin publisher</button><button class="btn sm" data-reports>Local reports</button>
      <button class="btn sm" data-validate>Validate artifact</button><button class="btn sm" data-commands>Package commands</button></div>
    <p data-status aria-live="polite"></p>
    <div class="market-grid"><section data-catalog aria-label="Packages"></section><section data-details aria-label="Package details"></section></div>
    <aside data-panels aria-label="Package sidebar commands"></aside>`,'package-dialog');
  const frame=dialog.querySelector('.dlg'),work=new Marketplace(dialog);
  frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','Marketplace');
  const actions={close:dialog.close,remote:()=>work.remote(),publishers:()=>work.publishers(),pin:()=>work.pin(),
    reports:()=>work.reports(),validate:()=>work.validate(),commands:packageLaunchSurface};
  for(const [name,handle] of Object.entries(actions))work.find(name).onclick=()=>work.work(handle);
  for(const name of ['search','kind','category','filter'])work.find(name).oninput=()=>work.render();
  work.find('import').onchange=()=>{
    const file=work.find('import').files[0];
    if(file)work.import(file);
    work.find('import').value='';
  };
  await work.work(async()=>{await work.catalog();await PackageExtensions.refresh();PackageExtensions.surfaces('sidebar',work.find('panels'));});
}
$('#fMarket').onclick=openMarketplace;
setTimeout(()=>PackageExtensions.refresh().catch(error=>{if(!D.role||D.role==='owner')toast(error.message);}),600);
