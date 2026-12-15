class CRMWorkspace {
  constructor(dialog) {
    this.dialog=dialog;this.state=null;this.view=store.get('crmView','pipeline');this.focus=null;
    this.editor=new CRMEditor(this);this.busy=false;
    this.content=dialog.querySelector('[data-crm-content]');this.status=dialog.querySelector('[data-crm-status]');
    this.search=dialog.querySelector('[data-crm-query]');
  }

  request(action,values={}) {return api('/api/crm',{action,...values});}
  records(kind){const rows=this.state.records.filter(row=>row.kind===kind);
    return kind==='stage'?rows.sort((a,b)=>a.order-b.order||a.name.localeCompare(b.name))
      : rows.sort((a,b)=>a.name.localeCompare(b.name));}
  async reload(){this.state=await this.request('list');this.render();}
  async mutate(action,values,propagate=false){
    if(this.busy){if(propagate)throw new Error('Wait for the current CRM change.');return;}
    this.busy=true;this.status.textContent='Saving…';
    try{
      const result=await this.request(action,values);await this.reload();
      this.status.textContent=result.imported===undefined?'Saved':result.imported+' records imported'
        +(result.externalLinksOmitted?' · Other-vault project and invoice links omitted':'');
    }catch(error){this.status.textContent=error.message;if(propagate)throw error;}
    finally{this.busy=false;}
  }
  save(kind,fields,row,owner){return this.mutate('save',{
    kind,fields,id:row?.id,revision:row?.revision,owner:row?.owner||owner,
  },true);}
  get(id){return this.state.records.find(row=>row.id===id);}
  show(row){this.focus=row.id;this.search.value='';this.render();}
  go(view){this.view=view;this.focus=null;this.search.value='';store.set('crmView',view);this.render();}

  card(row){
    const card=projectNode('article',null,'crm-card');
    card.append(projectButton(row.name,()=>this.show(row),'project-task-link'));
    const data=[row.role,row.email,row.industry,row.deal_type,
      row.kind==='deal'?financeMoney(row.amount,row.currency,row.scale):'',row.company&&this.get(row.company)?.name,
      row.client&&this.get(row.client)?.name].filter(Boolean);
    if(data.length)card.append(projectNode('small',data.join(' · ')));
    return card;
  }

  changeStage(row,stage){
    if(row.stage===stage)return;
    const fields={...row,stage,amount:financeDecimal(row.amount,row.scale)};
    if(this.get(stage)?.outcome==='won'&&!row.close_date)fields.close_date=projectDate();
    return this.save('deal',fields,row).catch(error=>{this.status.textContent=error.message;});
  }

  pipeline(){
    const result=projectNode('div'), toolbar=projectNode('div',null,'project-toolbar'), board=projectNode('div',null,'crm-pipeline');
    toolbar.append(projectButton('New lead or deal',()=>this.editor.form('deal')),
      projectButton('Manage stages',()=>this.go('stages')));
    result.append(toolbar,board);
    for(const stage of this.records('stage')){
      const lane=projectNode('section',null,'project-lane'), rows=this.records('deal').filter(row=>row.stage===stage.id);
      lane.append(projectNode('h3',stage.name+' · '+rows.length),
        projectButton('Add here',()=>this.editor.form('deal',null,null,{stage:stage.id})));
      for(const row of rows){
        const card=this.card(row);card.draggable=true;
        card.ondragstart=event=>event.dataTransfer.setData('text/highhx-crm',row.id);
        lane.append(card);
      }
      lane.ondragover=event=>{if(event.dataTransfer.types.includes('text/highhx-crm'))event.preventDefault();};
      lane.ondrop=event=>{
        const row=this.get(event.dataTransfer.getData('text/highhx-crm'));
        if(row?.kind==='deal'){event.preventDefault();this.changeStage(row,stage.id);}
      };
      board.append(lane);
    }
    return result;
  }

  collection(){
    const kind=({clients:'client',contacts:'contact',companies:'company',stages:'stage'})[this.view];
    const root=projectNode('div',null,'crm-records');
    root.append(projectButton('New '+crmNames[kind].toLowerCase(),()=>this.editor.form(kind)));
    for(const row of this.records(kind)){
      if(kind==='stage')root.append(projectButton(row.order+' · '+row.name+' · '+row.outcome,()=>this.editor.form(kind,row)));
      else root.append(this.card(row));
    }
    return root;
  }

  details(row){
    const root=projectNode('div',null,'crm-records');
    const top=projectNode('header',null,'knowledge-head');
    top.append(projectButton('Back to '+this.view,()=>{this.focus=null;this.render();}),
      projectNode('h3',row.name),projectButton('Edit',()=>this.editor.form(row.kind,row)));
    if(row.kind==='deal'&&row.deal_type==='lead')top.append(projectButton('Convert to deal',async()=>{
      try{await this.save('deal',{...row,deal_type:'deal',amount:financeDecimal(row.amount,row.scale)},row);}
      catch(error){this.status.textContent=error.message;}
    }));
    root.append(top);
    const profile=projectNode('section',null,'productivity-card');
    for(const [field,type] of Object.entries(this.state.schema[row.kind])){
      if(field==='name'||row[field]===''||row[field]===null||row[field]===undefined)continue;
      const value=this.state.schema[type] ? this.get(row[field])?.name : type==='money'
        ? financeMoney(row[field],row.currency,row.scale):row[field];
      if(value!==undefined)profile.append(projectNode('p',crmLabel(field)+' · '+value));
    }
    root.append(profile);
    const linked=this.state.records.filter(item=>item.id!==row.id&&
      Object.entries(this.state.schema[item.kind]).some(([field,type])=>type===row.kind&&item[field]===row.id));
    if(linked.length){
      const links=projectNode('section',null,'productivity-card');links.append(projectNode('h3','Linked profiles'));
      linked.forEach(item=>links.append(projectButton(item.name,()=>this.show(item))));
      root.append(links);
    }
    const children=this.state.records.filter(item=>item.owner===row.id);
    for(const type of this.state.related){
      const segment=projectNode('section',null,'productivity-card');
      const head=projectNode('header',null,'knowledge-head');
      head.append(projectNode('h3',crmNames[type]),projectButton('Add',()=>this.editor.form(type,null,row.id)));
      segment.append(head);
      for(const item of children.filter(value=>value.kind===type)){
        const line=projectNode('article',null,'crm-item');
        line.append(projectButton(item.name,()=>this.editor.form(type,item),'project-task-link'));
        if(item.body)line.append(projectNode('p',item.body));
        if(item.date)line.append(projectNode('small',item.date+(item.channel?' · '+item.channel:'')));
        if(['followup','task'].includes(type)){
          const done=projectNode('input');done.type='checkbox';done.checked=Boolean(item.done);
          done.setAttribute('aria-label','Complete '+item.name);
          done.onchange=async()=>{try{await this.save(type,{...item,done:done.checked},item);}
            catch(error){this.status.textContent=error.message;done.checked=Boolean(item.done);}};
          line.append(done,projectNode('small',item.done?'Completed':'Open'));
        }
        if(item.file){
          const file=projectNode('a',item.file);file.href='/asset/'+encodeURIComponent(item.file);file.download=item.file;line.append(file);
        }
        for(const other of ['project','invoice']){
          if(item[other]){
            const association=this.state.external[other].find(entry=>entry.id===item[other]);
            if(association)line.append(projectButton(association.name,()=>{
              this.dialog.close();
              if(other==='project')openProjectWorkspace({project:association.id});
              else openFinanceWorkspace({invoice:association.id});
            }));
            else line.append(projectNode('small','Linked '+other+' unavailable'));
          }
        }
        segment.append(line);
      }
      root.append(segment);
    }
    return root;
  }

  report(){
    const root=projectNode('div',null,'crm-records'), stages=this.records('stage'), deals=this.records('deal');
    const metrics=new Map();
    const today=projectDate(), overdue=this.records('followup').filter(row=>!row.done&&row.date<=today);
    const lead=deals.filter(row=>row.deal_type==='lead').length;
    const leadBox=projectNode('section',null,'productivity-card');
    leadBox.append(projectNode('h3','Pipeline dashboard'),
      projectNode('p',lead+' leads · '+(deals.length-lead)+' deals · '+overdue.length+' due follow-ups'));
    for(const stage of stages){
      const rows=deals.filter(row=>row.stage===stage.id);
      leadBox.append(projectNode('p',stage.name+' · '+rows.length+' records'));
      for(const row of rows){
        if(row.deal_type!=='deal' || stage.outcome==='lost')continue;
        const key=row.currency+':'+row.scale;
        const current=metrics.get(key)||{currency:row.currency,scale:row.scale,open:0n,won:0n};
        current[stage.outcome]+=BigInt(row.amount);metrics.set(key,current);
      }
    }
    const cash=projectNode('section',null,'productivity-card');
    cash.append(projectNode('h3','Deal value by currency'));
    for(const row of metrics.values())cash.append(projectNode('p','Open '+financeMoney(row.open,row.currency,row.scale)
      +' · Won '+financeMoney(row.won,row.currency,row.scale)));
    cash.append(projectButton('Export pipeline report',()=>{
      const data={date:today,records:deals.map(row=>({name:row.name,stage:this.get(row.stage)?.name,
        type:row.deal_type,currency:row.currency,value:financeDecimal(row.amount,row.scale),closeDate:row.close_date})),
        totals:[...metrics.values()].map(row=>({currency:row.currency,open:financeDecimal(row.open,row.scale),won:financeDecimal(row.won,row.scale)}))};
      downloadCanvasFile(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'pipeline-'+today+'.json');
    }));
    const follow=projectNode('section',null,'productivity-card');
    follow.append(projectNode('h3','Due follow-ups'));
    for(const item of overdue)follow.append(projectButton(item.date+' · '+item.name,()=>this.editor.form('followup',item)));
    root.append(leadBox,cash,follow);
    return root;
  }

  render(){
    if(!this.state||!this.dialog.isConnected)return;
    this.dialog.querySelectorAll('[data-crm-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.crmView===this.view)));
    const query=this.search.value.trim().toLowerCase();
    if(query){
      const results=projectNode('div',null,'crm-records');
      for(const row of this.state.records.filter(row=>Object.keys(this.state.schema[row.kind]).some(key=>
        String(row[key]??'').toLowerCase().includes(query))).slice(0,200)){
        const owner=this.get(row.owner);
        results.append(projectButton(crmNames[row.kind]+' · '+row.name,()=>{
          this.search.value='';
          if(row.kind==='stage')this.editor.form('stage',row);
          else if(row.owner){if(owner)this.show(owner);this.editor.form(row.kind,row);}
          else this.show(row);
        }));
      }
      if(!results.childNodes.length)results.append(projectNode('p','No matching records.'));
      this.content.replaceChildren(results);return;
    }
    const row=this.get(this.focus);
    this.content.replaceChildren(row?this.details(row):this.view==='pipeline'?this.pipeline():this.view==='reports'?this.report():this.collection());
  }
}

async function openCRM(initial){
  if(D.role&&D.role!=='owner')return;
  if($('#crm-workspace')){
    for(const button of $('#crm-workspace').querySelectorAll('[data-crm-view]'))
      if(button.dataset.crmView===initial)button.click();
    return;
  }
  const dialog=overlay('crm-workspace',`
    <header class="knowledge-head"><h2>CRM</h2><button class="btn sm" data-import>Import JSON</button>
      <button class="btn sm" data-export>Export JSON</button><button class="btn sm" data-close>Close</button></header>
    <nav class="project-toolbar" aria-label="CRM views">
      <button class="btn sm" data-crm-view="pipeline">Pipeline</button>
      <button class="btn sm" data-crm-view="clients">Clients</button>
      <button class="btn sm" data-crm-view="contacts">Contacts</button>
      <button class="btn sm" data-crm-view="companies">Companies</button>
      <button class="btn sm" data-crm-view="stages">Stages</button>
      <button class="btn sm" data-crm-view="reports">Reports</button>
      <label>Search CRM <input data-crm-query></label>
    </nav>
    <div data-crm-content></div><p data-crm-status aria-live="polite"></p><input type="file" accept=".json" hidden>`,
    'crm-dialog');
  const frame=dialog.querySelector('.dlg'), work=new CRMWorkspace(dialog), close=dialog.close;
  frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','CRM');
  dialog.close=()=>{if(!work.busy){close();$('#fCRM').focus();}};
  dialog.querySelector('[data-close]').onclick=dialog.close;
  for(const button of dialog.querySelectorAll('[data-crm-view]'))button.onclick=()=>work.go(button.dataset.crmView);
  work.search.oninput=()=>work.render();
  dialog.querySelector('[data-export]').onclick=async()=>{
    try{const document=await work.request('export');downloadCanvasFile(new Blob([JSON.stringify(document,null,2)],{type:'application/json'}),'crm.json');}
    catch(error){work.status.textContent=error.message;}
  };
  const file=dialog.querySelector('[type="file"]');
  dialog.querySelector('[data-import]').onclick=()=>file.click();
  file.onchange=async()=>{
    const selected=file.files[0];file.value='';
    if(!selected)return;
    try{if(selected.size>10000000)throw new Error('CSV or JSON file exceeds 10 MB');
      await work.mutate('import',{document:JSON.parse(await selected.text())});
    }catch(error){work.status.textContent=error.message;}
  };
  if(typeof initial==='string')work.view=initial;
  try{await work.reload();}catch(error){work.status.textContent=error.message;}
}
$('#fCRM').onclick=openCRM;
