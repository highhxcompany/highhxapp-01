/* Professional workflows are built from saved projects, time entries and invoices. */
class WorkspaceProfessionalUI {
  constructor(work) { this.work=work; }
  api(action,data={}) { return api('/api/professional_workspace',{action,...data}); }
  run(fn) { return this.work.run(fn); }
  choices(rows,key='id',label='name'){
    return rows.map(item=>[String(item[key]),item[label]]);
  }
  async panel(mode) {
    const target=this.work.target;target.replaceChildren(projectNode('h3',workspaceLabel(mode)));
    if(mode==='timesheets'||mode==='billing')await this.timesheets(target,mode==='billing');
    else if(mode==='payments')await this.payments(target);
    else if(mode==='quotation')this.quotation(target);
    else if(mode==='portal'||mode==='standup')await this.projectDocument(target,mode);
    else if(mode==='report_builder')this.report(target);
  }
  async projectDocument(target,mode) {
    const response=await this.api('projects');
    if(!response.projects.length){target.append(projectNode('p','Create a project from Projects to generate its document.'));return;}
    const primary=mode==='portal'?'Prepare client portal':'Generate standup';
    target.append(projectButton(primary,()=>workspaceForm('professional-project-document',primary,[
      ['project','Project','select',this.choices(response.projects)],['date','Standup date','date']
    ],async fields=>{
      const data=await this.api(mode,{project:Number(fields.project),date:fields.date});
      if(mode==='standup'){
        await this.work.tab('journal');
        this.work.edit(null,{title:'Standup · '+fields.date,date:fields.date,body:data.body});
      }else this.portalDraft(data.body);
    },{date:workspaceDate()})));
  }
  portalDraft(body) {
    workspaceForm('professional-portal-draft','Publish client portal',[
      ['title','Client portal title'],['body','Progress, milestones and notes (Markdown)','textarea'],
      ['paths','Vault-relative deliverable paths, one per line','textarea']
    ],async fields=>{
      const data=await this.api('publish',{...fields,paths:fields.paths.split('\n').map(path=>path.trim()).filter(Boolean)});
      await promptBox('Private viewer invitation link',data.url,'Done');
    },{title:'Project updates',body:body+'\n\n## Deliverables\n'});
  }
  async timesheets(target,billing) {
    const [{projects},accounts]=await Promise.all([this.api('projects'),billing?this.api('accounts'):Promise.resolve([])]);
    const start=[['from','From','date'],['to','Until (exclusive)','date'],
      ['project','Project','select',[['','All projects'],...this.choices(projects)]]];
    const fields=billing?start.concat([
      ['rate','Hourly rate'],['sender','Sender'],['customer','Customer'],['due','Due date','date'],
      ['currency','Invoice currency','select',[...new Set(accounts.map(item=>item.currency))].map(value=>[value,value])]
    ]):start;
    if(billing&&!accounts.length){
      target.append(projectNode('p','Create a finance account in the invoice currency to continue.'));
      return;
    }
    target.append(projectButton(billing?'Create invoice for time':'Open timesheet report',()=>workspaceForm('professional-time-range',billing?'Bill tracked hours':'Timesheet period',fields,async input=>{
      const period={from:input.from+'T00:00:00Z',to:input.to+'T00:00:00Z',project:input.project?Number(input.project):null};
      if(billing){
        const created=await this.api('hourly_invoice',{...period,rate:input.rate,invoice:{
          sender:input.sender,customer:input.customer,currency:input.currency,issued:workspaceDate(),due:input.due
        }});
        this.work.status.textContent='Invoice created. Open payments to review invoice '+created.id+'.';
      }else this.renderTimesheet(await this.api('timesheet',period),target);
    },{from:workspaceDate(),to:new Date(Date.now()+86400000).toISOString().slice(0,10),due:workspaceDate()})));
  }
  renderTimesheet(result,target){
    target.querySelector('[data-timesheet-result]')?.remove();
    const panel=projectNode('section');panel.dataset.timesheetResult='';
    const table=projectNode('table');
    const head=table.insertRow();
    for(const key of ['Activity','Project','Task','Minutes'])head.append(projectNode('th',key));
    for(const entry of result.rows){
      const row=table.insertRow();
      for(const value of [entry.title,entry.project_name,entry.task_name,(entry.seconds/60).toFixed(1)])row.append(projectNode('td',String(value)));
    }
    const csvCell=value=>'"'+String(value).replaceAll('"','""')+'"';
    panel.append(projectNode('p',(result.seconds/3600).toFixed(2)+' total hours'),table,
      projectButton('Download CSV',()=>workspaceDownload('Activity,Project,Task,Seconds\n'+result.rows.map(entry=>
        [entry.title,entry.project_name,entry.task_name,entry.seconds].map(value=>csvCell(/^[=+@-]/.test(String(value))?"'"+value:value)).join(',')).join('\n'),
        'timesheet.csv','text/csv')));
    target.append(panel);
  }
  async payments(target) {
    const [result,accounts]=await Promise.all([this.api('invoice_list'),this.api('accounts')]);
    const filter=projectNode('select');filter.setAttribute('aria-label','Payment status');
    for(const value of ['All','Pending','Partially paid','Overdue','Received'])filter.add(new Option(value,value));
    const listing=projectNode('div');target.append(filter,listing);
    const draw=()=>{
      listing.replaceChildren();
      for(const invoice of result.invoices){
        const overdue=invoice.due<workspaceDate()&&invoice.outstanding>0;
        const status=!invoice.outstanding?'Received':invoice.paid>0?'Partially paid':overdue?'Overdue':'Pending';
        if(filter.value!=='All'&&filter.value!==status&&!(filter.value==='Overdue'&&overdue))continue;
        const amount=minor=>invoice.currency+' '+(minor/10**invoice.scale).toFixed(invoice.scale);
        const row=projectNode('section',null,'workspace-extra-card');
        row.append(projectNode('h4',invoice.number+' · '+invoice.customer),
          projectNode('p',status+(overdue&&status!=='Overdue'?' · Overdue':'')+' · Due '+invoice.due+
            ' · Paid '+amount(invoice.paid)+' · Outstanding '+amount(invoice.outstanding)));
        if(invoice.outstanding>0){
          const eligible=accounts.filter(ref=>ref.currency===invoice.currency);
          if(eligible.length)row.append(projectButton('Record payment',()=>workspaceForm('professional-payment','Record payment',[
            ['account','Receiving account','select',this.choices(eligible)],['day','Payment date','date'],['amount','Amount']
          ],async values=>{
            await this.api('payment',{id:invoice.id,account:Number(values.account),day:values.day,amount:values.amount});
            await this.panel('payments');
          },{day:workspaceDate()})));
        }
        listing.append(row);
      }
      if(!listing.childElementCount)listing.append(projectNode('p','No invoices match this payment filter.'));
    };
    filter.onchange=draw;draw();
  }
  quotation(target){
    target.append(projectButton('Calculate quotation',()=>workspaceForm('professional-quotation','Project quotation',[
      ['hours','Estimated hours'],['rate','Hourly cost'],['complexity','Complexity multiplier'],['expenses','Expenses'],['margin','Profit margin percent']
    ],async values=>{
      const result=await this.api('quote',values);
      target.querySelector('[data-quotation-result]')?.remove();
      const output=projectNode('section',null,'workspace-extra-card');output.dataset.quotationResult='';
      output.append(projectNode('p','Estimated cost '+result.cost+' · Quoted price '+result.price),
        projectButton('Prepare proposal',()=>this.run(async()=>{
          await this.work.tab('proposals');
          this.work.edit(null,{kind:'Proposal',title:'Project proposal',body:'## Scope\n\n## Quotation\n\nEstimated price: '+result.price});
        })));target.append(output);
    },{complexity:'1',expenses:'0',margin:'0'})));
  }
  report(target) {
    target.append(projectButton('Generate report',()=>workspaceForm('professional-report-form','Professional report',[
      ['period','Period','select',[['daily','Daily'],['weekly','Weekly'],['monthly','Monthly']]],
      ['date','Reference date','date'],['template','Optional Markdown template; use {{report}} for time totals','textarea']
    ],async fields=>{
      const output=await this.api('report',fields);
      const text=fields.template ? fields.template.includes('{{report}}')?fields.template.replaceAll('{{report}}',output.body):fields.template+'\n\n'+output.body : output.body;
      await this.work.tab('reports');
      this.work.edit(null,{title:workspaceLabel(fields.period)+' report · '+fields.date,period:fields.period,date:fields.date,template:fields.template,body:text});
    },{date:workspaceDate()})));
  }
}

async function openExtraWorkspace(initial = '') {
  if(D.role&&D.role!=='owner')return;
  const existing=$('#extra-workspace');
  if(existing){
    await existing.workspaceReady;
    if(existing.isConnected&&initial)await existing.openSection?.(initial);
    return;
  }

  const dialog=overlay('extra-workspace',
    '<header class="knowledge-head"><h2>Workspaces</h2><button class="btn sm" data-close>Close</button></header>'+
    '<div class="workspace-extra-layout"><nav aria-label="Workspace sections"></nav><main><div class="project-toolbar" data-workspace-tools>'+
    '<input data-workspace-search aria-label="Search workspace records" placeholder="Search records">'+
    '<button class="btn sm" data-add>New record</button><button class="btn sm" data-import>Import JSON</button><button class="btn sm" data-export>Export JSON</button><input hidden type="file" accept=".json,application/json">'+
    '</div><p data-workspace-status aria-live="polite"></p><div data-workspace-items></div></main></div>','workspace-extra-dialog');
  const frame=dialog.querySelector('.dlg');
  frame.setAttribute('role','dialog');frame.setAttribute('aria-label','Workspaces');frame.setAttribute('aria-modal','true');
  const status=dialog.querySelector('[data-workspace-status]');
  const tools=dialog.querySelector('[data-workspace-tools]');
  dialog.querySelector('[data-close]').onclick=dialog.close;
  tools.hidden=true;status.textContent='Loading workspace…';
  dialog.workspaceReady=api('/api/workspace_records',{action:'types'});
  let types;
  try{types=await dialog.workspaceReady;}
  catch(error){
    if(dialog.isConnected)dialog.close();
    throw error;
  }
  if(!dialog.isConnected)return;
  const work=new WorkspaceRecordsUI(dialog,types), developer=new WorkspaceDeveloperUI(work), professional=new WorkspaceProfessionalUI(work);
  const nav=dialog.querySelector('nav');
  status.textContent='';
  const title=dialog.querySelector('h2');
  const developerModes=new Set(['launcher','environment','processes','logs','mock','deployments','health','changes','preview']);
  const close=dialog.close;
  dialog.close=()=>{clearTimeout(searchTimer);developer.stop();close();};
  dialog.querySelector('[data-close]').onclick=dialog.close;
  dialog.openSection=async destination=>{
    clearTimeout(searchTimer);
    const [mode,subsection]=destination.split('-');
    const items=FeatureCatalog.entries().filter(entry=>entry.destination.kind==='extra');
    const item=items.find(entry=>entry.destination.value===destination);
    title.textContent=item?.name||'Workspaces';
    frame.setAttribute('aria-label', title.textContent);
    for(const button of nav.querySelectorAll('[data-destination]'))
      button.setAttribute('aria-current',String(button.dataset.destination===destination));
    developer.stop();
    if(mode in types){await work.tab(mode);return;}
    work.seq++;tools.hidden=true;work.status.textContent='';
    if(developerModes.has(mode))await developer.screen(mode,subsection);
    else await professional.panel(mode);
  };
  if(initial)frame.classList.add('workspace-direct');
  if(!initial){
    const groups=FeatureCatalog.groups();
    for(const group of groups){
      const entries=FeatureCatalog.entries().filter(entry=>entry.category===group.id&&entry.destination.kind==='extra');
      if(!entries.length)continue;
      const section=projectNode('details');section.open=true;section.append(projectNode('summary',group.label));
      for(const item of entries){
        const button=projectButton(item.name,()=>work.run(()=>dialog.openSection(item.destination.value)));
        button.dataset.destination=item.destination.value;section.append(button);
      }
      nav.append(section);
    }
  }else nav.hidden=true;
  let searchTimer;
  work.search.oninput=()=>{clearTimeout(searchTimer);work.offset=0;searchTimer=setTimeout(()=>work.run(()=>work.load()),150);};
  dialog.querySelector('[data-add]').onclick=()=>work.edit(null);
  const file=dialog.querySelector('[type=file]');
  dialog.querySelector('[data-import]').onclick=()=>file.click();
  file.onchange=()=>work.run(async()=>{
    const selected=file.files[0];file.value='';
    if(!selected||selected.size>8*1024*1024)throw new Error('Choose a JSON export up to 8 MiB.');
    const data=JSON.parse(await selected.text());
    await work.api('import',{items:data.items});await work.load();
  });
  dialog.querySelector('[data-export]').onclick=()=>work.run(async()=>{
    const items=[];let offset=0;
    for(;;){
      const result=await work.api('export',{query:work.search.value,offset});
      items.push(...result.items);
      if(!result.more)break;
      offset+=500;if(offset>=5000)throw new Error('Narrow the search before exporting more than 5,000 records.');
    }
    workspaceDownload(JSON.stringify({items},null,2),work.kind+'.json','application/json');
  });
  await dialog.openSection(initial||'snippets');
  if(!initial){title.textContent='Workspaces';frame.setAttribute('aria-label','Workspaces');}
}
$('#fMoreWorkspaces').onclick=()=>openExtraWorkspace().catch(error=>toast(error.message));
