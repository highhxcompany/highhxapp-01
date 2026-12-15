function openOrganizer(){
  if($('#hh-organizer'))return;
  const {body}=WorkspaceSupport.dialog('hh-organizer','File organizer');
  const el=highhElement,button=highhButton;
  const toolbar=(...children)=>el('div',{className:'project-toolbar',children});
  const apiCall=(action,fields={})=>api('/api/organizer',{action,...fields});
  const draft=store.get('organization-rules',{root:'',rules:[{}]});
  const input=(name,value='',type='text')=>el('input',{attrs:{type,value,'aria-label':name,placeholder:name}});
  const root=input('Folder path',draft.root);
  const status=el('p',{attrs:{role:'status'}});
  const rules=el('div',{className:'hh-flow-steps'});
  const preview=el('div',{className:'hh-disk-list'});
  const history=el('div',{className:'hh-disk-list'});
  const schedules=el('div',{className:'hh-disk-list'});
  const interval=el('select',{attrs:{'aria-label':'Organization interval'}});
  for(const [text,seconds] of [['Monitor every minute',60],['Hourly',3600],['Daily',86400]])interval.add(new Option(text,seconds));
  let token,version=0,busy=false;
  const invalidate=()=>{
    version++;token=null;apply.disabled=schedule.disabled=true;preview.replaceChildren();
  };
  const perform=async task=>{
    if(busy)return;
    busy=true;status.textContent='Working…';body.setAttribute('aria-busy','true');
    try{await task();}
    catch(error){status.textContent=error.message;}
    finally{body.removeAttribute('aria-busy');busy=false;}
  };
  function add(saved={}){
    const row=el('fieldset',{className:'hh-organization-rule'});
    const fields={};
    const entries=[['pattern','Filename pattern'],['days','Minimum days'],['minimum','Minimum bytes'],['content','Text contains'],['tag','Existing Finder tag']];
    for(const [key,label] of entries){
      const control=fields[key]=input(label,saved[key]??'',key==='days'||key==='minimum'?'number':'text');
      if(control.type==='number')control.min='0';
      row.append(el('label',{text:label,children:[control]}));
    }
    const kind=fields.kind=el('select',{attrs:{'aria-label':'File action'}});
    for(const [id,title] of Object.entries({move:'Move to folder',copy:'Copy to folder',rename:'Rename',tag:'Add Finder tag',archive:'ZIP into folder'}))
      kind.add(new Option(title,id));
    kind.value=saved.kind||'move';
    const target=fields.target=input('Name or template',saved.target??'{type}');
    row.append(el('label',{text:'Action',children:[kind]}),el('label',{text:'Folder, filename or tag',children:[target]}));
    for(const [key,label] of [['duplicate','Only duplicate copies'],['chain','Continue with next rule']]){
      fields[key]=input(label,'','checkbox');fields[key].checked=Boolean(saved[key]);
      row.append(el('label',{children:[fields[key],document.createTextNode(label)]}));
    }
    row.append(toolbar(button('Higher priority',()=>{if(row.previousElementSibling)rules.insertBefore(row,row.previousElementSibling);invalidate();}),
      button('Remove',()=>{row.remove();invalidate();})));
    row.read=()=>Object.fromEntries(Object.entries(fields).map(([key,c])=>[key,c.type==='checkbox'?c.checked:c.value]));
    rules.append(row);invalidate();
  }
  async function refresh(){
    const [jobs,log]=await Promise.all([apiCall('schedules'),apiCall('history')]);
    schedules.replaceChildren(...jobs.map(job=>toolbar(el('span',{text:job.root+' · '+job.interval/60+' min · '+job.detail}),
      button('Edit rules',()=>{
        root.value=job.root;rules.replaceChildren();JSON.parse(job.rules).forEach(add);
        status.textContent='The previous schedule stays active until you replace or stop it.';
      }),button('Stop schedule',()=>perform(async()=>{
        await apiCall('stop',{root:job.root,confirm:true});await refresh();status.textContent='Stopped.';
      })))));
    if(!jobs.length)schedules.textContent='No monitored folders.';
    history.replaceChildren(...log.map(row=>{
      const undo=button('Undo',()=>perform(async()=>{
        const detail=['copy','archive'].includes(row.kind)?'Move generated file to Trash?':'Restore the previous file state?';
        if(!await confirmBox(detail+'\n'+row.after,'Undo',true)){status.textContent='Cancelled.';return;}
        await apiCall('undo',{id:row.id,confirm:true});invalidate();await refresh();status.textContent='Previous state restored.';
      }));
      undo.disabled=Boolean(row.undone);
      return el('div',{className:'hh-disk-row',children:[el('span',{text:row.kind+' · '+row.before+' → '+row.after}),
        el('small',{text:new Date(row.created*1000).toLocaleString()}),undo]});
    }));
    if(!log.length)history.textContent='No organization history.';
  }
  const dry=button('Preview · dry run',()=>perform(async()=>{
    invalidate();const request=version;
    if(!root.value.trim())throw Error('Choose a folder.');
    const config={root:root.value.trim(),rules:[...rules.children].map(row=>row.read())};
    store.setRequired('organization-rules',config);
    const result=await apiCall('preview',config);
    if(version!==request){status.textContent='Rules changed. Preview again.';return;}
    token=result.id;
    for(const item of result.plans){
      preview.append(el('p',{text:item.source+' → '+item.steps.map(step=>step.kind+' '+(step.tag||step.path)).join(' → ')}));
    }
    status.textContent=result.plans.length+' matching files in this batch · '+result.skipped+' unavailable or conflicting. No files changed.';
    apply.disabled=!result.plans.length;schedule.disabled=false;
  }));
  const apply=button('Apply preview',()=>perform(async()=>{
    if(!token||!await confirmBox('Apply the reviewed operations? Existing destinations will never be overwritten.','Apply',true)){status.textContent='Cancelled.';return;}
    const result=await apiCall('apply',{id:token,confirm:true});invalidate();
    await refresh();status.textContent=result.applied+' completed. '+result.errors.join(' · ');
  }));
  const schedule=button('Enable schedule',()=>perform(async()=>{
    if(!token||!await confirmBox('Run these rules on current and future matching files in '+root.value+' while HIGHHXAPP is running? This replaces the schedule for this folder.','Enable',true)){
      status.textContent='Cancelled.';return;
    }
    await apiCall('schedule',{id:token,interval:+interval.value,confirm:true});await refresh();status.textContent='Schedule saved.';
  }));
  rules.oninput=root.oninput=invalidate;
  const choose=button('Choose folder',()=>perform(async()=>{
    const result=await api('/api/fs_pick',{});
    if(result.path){root.value=result.path;invalidate();}status.textContent='';
  }));
  body.append(toolbar(root,choose),el('small',{text:'Rules run top to bottom on direct, non-hidden files. Use *.pdf or *.jpg and {type}, {date}, {stem}, {ext}. Chained conditions use original metadata. Content searches the first 2 MiB of text.'}),
    rules,toolbar(button('Add rule',()=>add()),dry,apply),status,preview,
    el('small',{text:'Up to 100 matching files per run. Existing destinations and unchanged processed files are skipped. ZIP and copy retain the source. Undo recent actions in reverse order.'}),
    toolbar(interval,schedule),schedules,toolbar(el('h3',{text:'Organization history'}),button('Refresh',()=>perform(async()=>{await refresh();status.textContent='Updated.';}))),history);
  draft.rules.forEach(add);
  perform(async()=>{await refresh();status.textContent='Preview your rules to begin.';});
}
