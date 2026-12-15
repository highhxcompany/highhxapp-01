/* Disk inventory uses the existing durable job queue and owner session. */
class DiskWorkspace {
  constructor(panel,body){
    this.panel=panel;
    this.body=body;
    this.job=null;
    this.report=null;
    this.timer=null;
    this.request=0;
    this.settings=store.get('disk-inventory-settings',{});
  }
  api(action,fields={}){return api('/api/background_jobs',{action,...fields});}
  mount(){
    const input=(name,attrs)=>highhElement('input',{attrs:{'aria-label':name,...attrs}});
    this.path=input('Folder path',{type:'text',placeholder:'Select or enter a folder'});
    this.path.value=this.settings.root||'';
    this.exclude=input('Excluded names',{type:'text',placeholder:'Names separated by commas'});
    this.exclude.value=this.settings.exclude||'';
    this.hidden=input('Include hidden files',{type:'checkbox'});
    this.duplicates=input('Check for duplicates',{type:'checkbox'});
    this.hidden.checked=Boolean(this.settings.hidden);
    this.duplicates.checked=Boolean(this.settings.duplicates);
    const labelled=(control,label)=>highhElement('label',{children:[control,document.createTextNode(label)]});
    this.run=highhButton('Scan folder',()=>this.scan(),{icon:'search'});
    this.cancel=highhButton('Cancel scan',()=>this.stop(),{icon:'close'});
    this.cancel.disabled=true;
    this.progress=highhElement('progress',{attrs:{'aria-label':'Scan progress'}});
    this.progress.hidden=true;
    this.status=highhElement('p',{attrs:{role:'status'},text:'Choose a folder to inspect its storage usage.'});
    this.results=highhElement('div',{className:'hh-disk-results'});
    this.comparison=highhElement('p',{attrs:{role:'status'}});
    this.baseline=highhElement('select',{attrs:{'aria-label':'Compare with earlier scan'}});
    this.baseline.onchange=()=>this.compare();

    this.past=highhElement('select',{attrs:{'aria-label':'Scan history'}});
    this.past.onchange=()=>this.load(this.past.value);
    const choose=highhButton('Choose folder',async()=>{
      try{const selected=await api('/api/fs_pick',{});if(selected.path)this.path.value=selected.path;}
      catch(error){this.status.textContent=error.message;}
    },{icon:'book'});
    this.locations={};
    const shortcuts=highhElement('div',{className:'project-toolbar'});
    api('/api/disk_locations',{}).then(locations=>{
      this.locations=locations;
      if(Object.keys(locations).length){
        shortcuts.className='hh-cleaner';
        this.cleaner=new CleanerWorkspace(this,shortcuts);
      }
      if(this.report)this.render(this.report);
    }).catch(error=>this.status.textContent=error.message);
    this.log=highhElement('details');
    this.showLog();
    this.body.append(shortcuts,this.log,
      highhElement('div',{className:'hh-disk-form',children:[this.path,choose,this.exclude,
        labelled(this.hidden,'Include hidden files'),labelled(this.duplicates,'Check for duplicates')]}),
      highhElement('div',{className:'project-toolbar',children:[this.run,this.cancel,this.past]}),
      this.progress,this.status,this.results);
    const dismiss=this.panel.close;
    this.panel.close=()=>{clearTimeout(this.timer);this.request++;dismiss();};
    this.history();
  }
  showLog(){
    const entries=store.get('disk-trash-history',[]);
    this.log.hidden=!entries.length;
    this.log.replaceChildren(highhElement('summary',{text:'Cleanup history · '+entries.length}),
      highhElement('p',{text:'Restore with Put Back in Finder Trash before emptying it.'}),
      ...entries.map(item=>highhElement('p',{text:new Date(item.at).toLocaleString()+' · '+item.path})),
      highhButton('Clear local history',()=>{store.set('disk-trash-history',[]);this.showLog();}));
  }
  async trash(id,report,path,size,button){
    if(!await confirmBox('Move '+report.root+'/'+path+' to Trash? Up to '+sizeStr(size)+
      ' may be reclaimed after emptying Trash. Close any app using this file first.','Move to Trash',true))return;
    button.disabled=true;
    try{
      await api('/api/disk_trash',{id,path,confirm:true});
      this.status.textContent='Moved to Trash. Use Finder to restore or scan again to refresh.';
      if(this.cleaner?.active==='Trash & schedules')this.cleaner.history();
    }catch(error){this.status.textContent=error.message;button.disabled=false;}
  }
  async history(){
    try{
      const jobs=await this.api('history',{kind:'disk-inventory'});
      if(!this.panel.isConnected)return;
      this.past.replaceChildren(new Option('Scan history',''),...jobs.map(job=>new Option(
        new Date(job.created*1000).toLocaleString()+' · '+job.state,job.id)));
      this.past.value=this.job||'';
      const selected=this.baseline.value;
      this.baseline.replaceChildren(new Option('Compare with earlier scan',''),...jobs.filter(job=>
        job.state==='completed'&&job.id!==this.job).map(job=>new Option(new Date(job.created*1000).toLocaleString(),job.id)));
      this.baseline.value=[...this.baseline.options].some(option=>option.value===selected)?selected:'';

    }catch(error){this.status.textContent=error.message;}
  }
  async scan(){
    if(!this.path.value.trim()){this.status.textContent='Enter a folder to scan.';this.path.focus();return;}
    this.run.disabled=true;
    try{
      const options={root:this.path.value.trim(),exclude:this.exclude.value,hidden:this.hidden.checked,duplicates:this.duplicates.checked};
      const {id}=await this.api('enqueue',{kind:'disk-inventory',attempts:1,payload:{
        ...options,exclude:options.exclude.split(',').map(name=>name.trim()).filter(Boolean)
      }});
      store.set('disk-inventory-settings',options);
      this.load(id);this.history();
    }catch(error){this.status.textContent=error.message;this.run.disabled=false;}
  }
  load(id){
    if(!id)return;
    clearTimeout(this.timer);
    this.job=id;this.results.replaceChildren();this.progress.hidden=false;this.progress.removeAttribute('value');
    this.poll(id,++this.request);
  }
  async poll(id,generation){
    try{
      const job=await this.api('get',{id});
      if(generation!==this.request||!this.panel.isConnected)return;
      const active=['queued','running','cancelling'].includes(job.state);
      this.status.textContent=job.detail;
      this.run.disabled=active;this.cancel.disabled=!active||job.state==='cancelling';
      this.progress.hidden=!active;
      if(active)this.timer=setTimeout(()=>this.poll(id,generation),650);
      else{
        if(job.result)this.render(job.result);
        this.history();
      }
    }catch(error){
      if(generation!==this.request||!this.panel.isConnected)return;
      this.status.textContent=error.message;this.progress.hidden=true;
      this.run.disabled=true;this.cancel.disabled=false;
    }
  }
  async stop(){
    if(!this.job)return;
    try{await this.api('cancel',{id:this.job});this.poll(this.job,this.request);}
    catch(error){this.status.textContent=error.message;}
  }
  async compare(){
    const id=this.baseline.value,report=this.report;
    this.comparison.textContent='';
    if(!id||!report)return;
    try{
      const job=await this.api('get',{id});
      if(this.report!==report||this.baseline.value!==id)return;
      if(job.result?.root!==report.root){
        this.comparison.textContent='Choose a scan of the same folder.';return;
      }
      const delta=report.bytes-job.result.bytes;
      const message=delta===0?'No size change.':sizeStr(Math.abs(delta))+(delta>0?' more':' less')+' than the selected scan.';
      this.comparison.textContent=message+' Differences in exclusions, limits, or access can affect comparison.';
    }catch(error){this.comparison.textContent=error.message;}
  }
  sunburst(report){
    const box=highhElement('div',{className:'hh-sunburst'});
    const ns='http://www.w3.org/2000/svg';
    const chart=document.createElementNS(ns,'svg');
    chart.setAttribute('viewBox','-110 -110 220 220');
    chart.setAttribute('aria-label','Storage by folder and file type');
    const detail=highhElement('output',{text:'Inner ring · folders. Outer ring · file types within each folder.'});
    box.append(chart,detail);
    const point=(radius,a)=>[radius*Math.sin(a),-radius*Math.cos(a)].join(' ');
    const arc=(start,end,inner,outer,color,label,click)=>{
      if(end<=start)return;
      const path=document.createElementNS(ns,'path');
      const large=end-start>Math.PI?1:0;
      path.setAttribute('d',`M ${point(inner,start)} L ${point(outer,start)} A ${outer} ${outer} 0 ${large} 1 ${point(outer,end)} L ${point(inner,end)} A ${inner} ${inner} 0 ${large} 0 ${point(inner,start)} Z`);
      path.setAttribute('fill',color);
      path.setAttribute('aria-label',label);
      path.onmouseenter=path.onfocus=()=>{detail.textContent=label;};
      if(click){
        path.setAttribute('role','button');path.setAttribute('tabindex','0');
        path.onclick=click;
        path.onkeydown=event=>{
          if(['Enter',' '].includes(event.key)){event.preventDefault();click();}
        };
      }
      chart.append(path);
    };
    let position=0;
    const full=2*Math.PI-.00001,scale=full/report.bytes;
    report.folders.slice(0,18).forEach(([name,size],index)=>{
      const hue=(index*137+35)%360;
      const end=position+size*scale;
      const select=()=>this.searchFolders(name);
      arc(position,end,32,70,`hsl(${hue} 32% 47%)`,name+' · '+sizeStr(size),select);
      let offset=position;
      (report.breakdown[index]||[]).forEach(([type,count],i)=>{
        const next=offset+count*scale;
        arc(offset,next,71,104,`hsl(${hue} 36% ${58+i*4}%)`,name+' / '+type+' · '+sizeStr(count),select);
        offset=next;
      });
      arc(offset,end,71,104,'var(--mute)',name+' / Other types · '+sizeStr(Math.round((end-offset)/scale)),select);
      position=end;
    });
    arc(position,full,32,104,'var(--mute)','Remaining folders · '+sizeStr(Math.round((full-position)/scale)));
    return box;
  }
  treemap(list){
    const palette=['#8c681f','#516a4d','#657d9c','#966c60','#78658b','#8c734f'];
    const tiles=list.filter(([,size])=>size>0).slice(0,18);
    const root=highhElement('div',{className:'hh-disk-map',attrs:{role:'group','aria-label':'Folder size treemap'}});
    const partition=(items,depth)=>{
      if(items.length===1){
        const [label,value]=items[0];
        const color=palette[depth%palette.length];
        const tile=highhButton(label,()=>this.searchFolders(label),{className:'hh-disk-tile'});
        tile.setAttribute('aria-label',label+', '+sizeStr(value));
        tile.style.setProperty('--hh-tile',color);
        return tile;
      }
      const total=items.reduce((size,item)=>size+item[1],0);
      let cut=1,sum=items[0][1];
      while(cut<items.length-1&&sum+items[cut][1]<total/2)sum+=items[cut++][1];
      const node=highhElement('div',{className:'hh-disk-split'+(depth%2?' vertical':'')});
      const left=partition(items.slice(0,cut),depth+1),right=partition(items.slice(cut),depth+2);
      left.style.flexGrow=String(sum);right.style.flexGrow=String(total-sum);
      node.append(left,right);
      return node;
    };
    if(tiles.length)root.append(partition(tiles,0));
    return root;
  }
  render(report){
    this.report=report;
    this.comparison.textContent='';
    const bytes=value=>sizeStr(value);
    const heading=highhElement('h3',{text:bytes(report.bytes)+' · '+report.files.toLocaleString()+' files'});
    const notices=[report.root];
    const duplicateBytes=report.duplicates.reduce((total,group)=>total+(group.count-1)*group.size,0);
    const aged=report.oldest.filter(item=>item.modified<report.created-180*86400&&item.size>0);
    const advice=highhElement('div',{className:'project-toolbar'});
    const recommend=(text,key)=>advice.append(highhButton(text,()=>{
      view.value=key;query.value='';draw();list.scrollTop=0;
    }));
    if(duplicateBytes)recommend('Review duplicates · up to '+bytes(duplicateBytes)+' beyond one copy per group','duplicates');
    if(aged.length)recommend('Review oldest · '+aged.length+' entries over 180 days old','oldest');
    if(report.largest[0]?.size>=100*1024**2)recommend('Largest file · '+bytes(report.largest[0].size),'largest');
    if(advice.childElementCount)notices.push('Estimates use reported file sizes. Check each copy before moving it to Trash.');
    if(report.available!==null)notices.push(bytes(report.available)+' available of '+bytes(report.capacity));
    if(report.errors)notices.push(report.errors+' inaccessible or changed entries');
    if(report.truncated)notices.push('Scan reached the 100,000-entry limit');
    if(report.duplicate_limit)notices.push('Duplicate hashing reached the 2 GiB scan budget');
    const view=highhElement('select',{attrs:{'aria-label':'Storage report view'}});
    const views=[['folders','Folders'],['types','File types'],['categories','Storage categories'],['largest','Largest files'],['oldest','Oldest files']];
    if(report.duplicates_checked)views.push(['duplicates','Duplicates']);
    for(const [value,label] of views)view.add(new Option(label,value));
    const query=highhElement('input',{attrs:{type:'search','aria-label':'Filter storage results',placeholder:'Filter results…'}});
    const list=highhElement('div',{className:'hh-disk-list'});
    const reportId=this.job;
    const reveal=(label,preview=false)=>async()=>{
      try{await api('/api/disk_reveal',{id:reportId,path:label,preview});}
      catch(error){this.status.textContent=error.message;}
    };
    const eligible=label=>Object.values(this.locations).some(base=>(report.root+'/'+label).startsWith(base+'/'));
    const row=(label,value,modified)=>highhElement('div',{className:'hh-disk-row',children:[
      highhElement('span',{text:label}),highhElement('strong',{text:bytes(value)}),
      ...(modified!==undefined?[highhElement('time',{text:new Date(modified*1000).toLocaleDateString()}),
        highhElement('div',{className:'project-toolbar',children:[
            ...(nat?[highhButton('Quick Look',reveal(label,true))]:[]),highhButton('Reveal '+label,reveal(label),{icon:'arrow',iconOnly:true}),
            ...(eligible(label)?[highhButton('Trash…',event=>this.trash(reportId,report,label,value,event.currentTarget))]:[])
          ]})]:[])
    ]});
    const draw=()=>{
      const key=view.value,term=query.value.trim().toLowerCase(),nodes=[];
      if(key==='folders'||key==='types'||key==='categories'){
        for(const [name,size] of (report[key]||[])){
          if(!name.toLowerCase().includes(term))continue;
          const node=row(name,size);
          const bar=highhElement('meter',{attrs:{min:0,max:Math.max(1,report.bytes),value:size,'aria-label':name+' share of scanned bytes'}});
          node.append(bar);nodes.push(node);
        }
      }else if(key==='duplicates'){
        for(const group of report.duplicates){
          if(!group.files.some(file=>file.path.toLowerCase().includes(term)))continue;
          nodes.push(highhElement('section',{children:[
            highhElement('h4',{text:group.count+' copies · '+bytes(group.size)+' each'}),
            ...group.files.map(file=>row(file.path,file.size,file.modified))
          ]}));
        }
      }else for(const item of (report[key]||[])){
        if(item.path.toLowerCase().includes(term))nodes.push(row(item.path,item.size,item.modified));
      }
      list.replaceChildren(...(nodes.length?nodes:[highhEmpty('No matching results','Choose a different view or clear the filter.')]));
    };
    this.searchFolders=label=>{view.value='folders';query.value=label;draw();query.focus();};
    view.onchange=query.oninput=draw;
    const exportButton=highhButton('Export report',()=>workspaceDownload(JSON.stringify(report,null,2),'highhx-storage.json','application/json'));
    const chart=highhElement('div',{children:[this.treemap(report.folders)]});
    const toggle=highhButton('Sunburst',()=>{
      const ring=toggle.textContent==='Sunburst';
      chart.replaceChildren(ring?this.sunburst(report):this.treemap(report.folders));
      toggle.textContent=ring?'Treemap':'Sunburst';
    });
    toggle.hidden=!report.breakdown||!report.bytes;
    this.results.replaceChildren(heading,...(this.cleaner&&report.cleanup?[this.cleaner.review(reportId,report)]:[]),highhElement('p',{text:notices.join(' · ')}),
      highhElement('div',{className:'project-toolbar',children:[view,query,toggle,exportButton,this.baseline]}),
      this.comparison,advice,chart,list);
    draw();
  }
}
function openDiskWorkspace(){
  if($('#disk-inventory'))return;
  const {panel,body}=WorkspaceSupport.dialog('disk-inventory','Disk analyzer');
  new DiskWorkspace(panel,body).mount();
}
