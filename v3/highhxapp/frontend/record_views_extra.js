function recordDate(value){
  if(typeof value==='number')return Number.isFinite(value)?new Date(value*1000):null;
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}/.test(value))return null;
  const date=new Date(value.length===10?value+'T12:00:00':value);
  return Number.isFinite(date.getTime())?date:null;
}
function dbTimeline(host,rows,columns,properties){
  const setting=sch(dbF),start=setting.timelineStart||properties.find(item=>item.type==='date')?.name||'Created';
  const end=setting.timelineEnd||start, schedule=[];
  let earliest=Infinity,latest=-Infinity;
  for(const note of rows){
    const first=recordDate(valOf(note,start)),last=recordDate(valOf(note,end))||first;
    if(!first||!last)continue;
    const a=first.getTime(),b=Math.max(a,last.getTime())+86400000;
    earliest=Math.min(earliest,a);latest=Math.max(latest,b);schedule.push({note,first,last,a,b});
  }
  if(!schedule.length){host.append(projectNode('p','No rows have dates in this view.'));return;}
  const span=Math.max(86400000,latest-earliest), header=projectNode('header',null,'knowledge-head');
  header.append(projectNode('h3','Timeline'),projectNode('span',projectDate(new Date(earliest))+' through '+projectDate(new Date(latest-86400000))));
  host.append(header);
  schedule.sort((a,b)=>a.a-b.a);
  for(const row of schedule){
    const item=projectNode('div',null,'project-time-row'),label=projectButton(row.note.title,()=>openNote(row.note.path),'project-task-link');
    const track=projectNode('div',null,'project-time-track'), range=projectNode('span');
    range.style.left=((row.a-earliest)*100/span)+'%';range.style.width=((row.b-row.a)*100/span)+'%';
    range.title=projectDate(row.first)+' through '+projectDate(row.last);range.setAttribute('aria-label',range.title);
    track.append(range);item.append(label,track);host.append(item);
  }
}
async function copyDatabaseEmbed(folder,id){
  const text='![[database:'+encodeURIComponent(folder)+'#'+id+']]';
  try{await navigator.clipboard.writeText(text);toast('Database view embed copied');}
  catch{promptBox('Copy this Markdown to your note',text,'Done');}
}
function hydrateDatabaseEmbed(node,reference){
  const body=node.querySelector('.note-embed-body'),link=node.querySelector('a');
  try{
    const [raw,id]=reference.slice(9).split('#'),folder=decodeURIComponent(raw);
    if(folder!==FK&&!D.folders.some(row=>row.name===folder))throw new Error('The database folder is missing.');
    const schema=sch(folder),view=viewsOf(schema).find(value=>value.id===id);
    if(!view)throw new Error('The saved database view is missing.');
    const settings=structuredClone(schema.av===id?schema:view.cfg);
    const rows=dbRows(folder,settings,''),head=projectNode('header',null,'knowledge-head');
    link.removeAttribute('href');link.textContent=view.name;
    const open=projectButton('Open view',async()=>{
      await flush();if(dirty||cur?.hold)return;
      if(folder!==dbF){
        await leaveCurrent();cur=null;dbF=folder;showMain('db');renderTree();
      }
      switchView(folder,id);
    });
    head.append(projectNode('span',rows.length+' records'),open);
    body.replaceChildren(head);
    const table=projectNode('table'),columns=['Name',...propsFor(folder).map(prop=>prop.name)
      .filter(name=>!settings.hidden?.includes(name)).slice(0,5)];
    const header=table.createTHead().insertRow();
    for(const column of columns)header.append(projectNode('th',column));
    const main=table.createTBody();
    for(const note of rows.slice(0,40)){
      const record=main.insertRow();
      record.insertCell().append(projectButton(note.title,()=>openNote(note.path),'project-task-link'));
      for(const column of columns.slice(1))record.insertCell().textContent=fmtVal(valOf(note,column));
    }
    if(rows.length)body.append(table);
    else body.append(projectNode('p','No records match the saved view.'));
    if(rows.length>40)body.append(projectNode('small','Showing the first 40. Open the view to see all records.'));
  }catch(error){link.removeAttribute('href');body.textContent=error.message;}
}
async function hydrateQueryEmbed(node,reference){
  const body=node.querySelector('.note-embed-body'),link=node.querySelector('a');
  link.removeAttribute('href');link.textContent='Note collection';
  let query=reference.slice(6).trim(),folder='';
  if(query.startsWith('?')){
    const fields=new URLSearchParams(query.slice(1));query=fields.get('q')||'';folder=fields.get('folder')||'';
  }
  if(!query){body.textContent='Enter a query after query:.';return;}
  try{
    const result=await api('/api/search?'+new URLSearchParams({q:query,folder}));
    if(!node.isConnected)return;
    body.replaceChildren();
    const list=projectNode('div',null,'query-note-list');
    for(const item of result.items){
      const record=projectNode('article');record.append(projectButton(item.title,()=>openNote(item.path),'project-task-link'));
      if(item.snippet)record.append(projectNode('small',item.snippet));
      list.append(record);
    }
    body.append(list);
    if(!result.items.length)body.append(projectNode('p','No matching notes.'));
  }catch(error){body.textContent=error.message;}
}
