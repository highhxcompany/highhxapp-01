function openSystemWorkspace(){
  if($('#system-telemetry'))return;
  const {panel,body}=WorkspaceSupport.dialog('system-telemetry','System monitor');
  const readings=highhElement('div',{className:'hh-system-metrics'});
  const status=highhElement('p',{attrs:{role:'status'},text:'Reading local metrics…'});
  const query=highhElement('input',{attrs:{type:'search','aria-label':'Find processes',placeholder:'Name or PID'}});
  const sort=highhElement('select',{attrs:{'aria-label':'Sort processes'}});
  for(const [key,label] of [['cpu','CPU usage'],['rss','Resident memory'],['name','Name']])sort.add(new Option(label,key));
  const rate=highhElement('select',{attrs:{'aria-label':'Refresh interval'}});
  for(const seconds of [3,5,10,30])rate.add(new Option(seconds+' seconds',seconds));
  rate.value=store.get('system-refresh','5');
  const table=highhElement('table',{className:'hh-system-table',attrs:{'aria-label':'Running processes'}});
  table.append(highhElement('thead',{children:[highhElement('tr',{children:['Process','PID','CPU','Memory'].map(text=>
    highhElement('th',{text,attrs:{scope:'col'}}))})]}));
  const rows=highhElement('tbody');table.append(rows);
  let data,timer,busy=false;
  const samples=[];
  let lastSensors=0,sensors={};
  const metric=highhElement('select',{attrs:{'aria-label':'Historical chart'}});
  for(const item of ['cpu','memory','upload','download','read','write','gpu'])metric.add(new Option(item.toUpperCase(),item));
  const grouped=highhElement('input',{attrs:{type:'checkbox'}});
  const pressure=highhElement('select',{attrs:{'aria-label':'Memory warning threshold'}});
  for(const n of [0,70,85,95])pressure.add(new Option(n?'Warn at '+n+'% RAM':'RAM alerts off',n));
  pressure.value=store.get('memory-warning','0');
  pressure.onchange=()=>store.set('memory-warning',pressure.value);
  function manage(mode){
    const id='monitor-'+mode;
    if($('#'+id))return;
    const {body}=WorkspaceSupport.dialog(id,'Review eligible processes');
    const view=Object.create(CleanerWorkspace.prototype);
    view.content=body;view.applications(mode);
  }
  const trend=highhElement('canvas',{attrs:{width:900,height:92,'aria-label':'CPU utilization over the last 120 readings'}});
  trend.style.width='100%';
  const cores=highhElement('div',{className:'project-toolbar'});
  const threshold=highhElement('select',{attrs:{'aria-label':'CPU warning threshold'}});
  for(const level of [0,70,85,95])threshold.add(new Option(level?'Warn at '+level+'% CPU':'CPU alerts off',level));
  threshold.value=store.get('cpu-alert','0');
  threshold.onchange=()=>store.set('cpu-alert',threshold.value);
  const alert=highhElement('strong',{attrs:{role:'alert'}});
  function updateTrend(previous,values){
    const elapsed=data.time-previous?.time;
    if(data.battery)values.push(['Battery',data.battery.percent+'% · '+data.battery.status]);
    if(data.memory?.swap_total!=null&&data.memory.swap_free!=null)values.push(['Swap used',sizeStr(data.memory.swap_total-data.memory.swap_free)]);
    const sample={time:data.time};
    if(elapsed>0&&data.network&&previous.network){
      data.network.forEach((value,i)=>{
        const speed=(value-previous.network[i])/elapsed;
        if(speed>=0){
          sample[i?'upload':'download']=speed;
          values.push([i?'Upload':'Download',sizeStr(Math.round(speed))+'/s']);
        }
      });
    }
    const load=(data.ticks||[]).map(([total,idle],i)=>{
      const old=previous?.ticks?.[i],delta=total-old?.[0],rest=idle-old?.[1];
      return delta>0&&rest>=0&&rest<=delta?100*(1-rest/delta):null;
    });
    alert.textContent='';
    cores.replaceChildren();
    trend.hidden=true;
    if(load.length&&load.every(n=>n!=null)){
      sample.cpu=load.reduce((a,b)=>a+b,0)/load.length;
      values.unshift(['CPU usage',sample.cpu.toFixed(1)+'%']);
      if(+threshold.value&&sample.cpu>=+threshold.value)alert.textContent='High CPU usage · '+sample.cpu.toFixed(1)+'%';
      load.forEach((value,i)=>cores.append(highhElement('label',{text:'Core '+(i+1)+' · '+Math.round(value)+'%',
        children:[highhElement('meter',{attrs:{value,min:0,max:100}})]})));
      trend.hidden=false;
    }
    if(data.memory?.total&&data.memory.available!=null){
      const used=Math.max(0,data.memory.total-data.memory.available);
      sample.memory=100*used/data.memory.total;
      values.push(['Memory used (estimate)',sizeStr(used)+' · '+sample.memory.toFixed(1)+'%']);
      if(+pressure.value&&sample.memory>=+pressure.value)alert.textContent+=' High memory usage · '+sample.memory.toFixed(1)+'%';
    }
    if(data.sensors){sensors=data.sensors;lastSensors=Date.now();}
    values.push(...Object.entries(sensors));
    if(data.gpu?.length){sample.gpu=Math.max(...data.gpu);values.push(['GPU peak across devices',sample.gpu+'%']);}
    if(elapsed>0&&data.activity&&previous.activity){
      ['read','write'].forEach((key,i)=>{
        const speed=(data.activity[i]-previous.activity[i])/elapsed;
        if(speed>=0){sample[key]=speed;values.push(['Disk '+key,sizeStr(Math.round(speed))+'/s']);}
      });
    }
    samples.push(sample);
    if(samples.length>120)samples.shift();
    draw();
  }
  metric.onchange=draw;
  const scale=highhElement('small');
  function draw(){
    const key=metric.value;
    const points=samples.map(row=>row[key]).filter(Number.isFinite);
    const percent=['cpu','gpu','memory'].includes(key);
    const max=percent?100:Math.max(1,...points);
    trend.hidden=!points.length;
    scale.textContent=points.length?'Last '+points.length+' readings · scale 0–'+(percent?'100%':sizeStr(Math.ceil(max))+'/s'):'Waiting for supported '+key+' readings';
    trend.setAttribute('aria-label',key+' trend');
    const ctx=trend.getContext('2d');
    ctx.clearRect(0,0,900,92);
    ctx.fillStyle=getComputedStyle(status).color;
    samples.forEach((point,i)=>{
      if(point[key]!=null)ctx.fillRect(i*7.5,92,6,-Math.max(1,point[key]*92/max));
    });
  }
  const renderRows=()=>{
    const term=query.value.toLowerCase().trim();
    const compare=(a,b)=>sort.value==='name'?a.name.localeCompare(b.name):b[sort.value]-a[sort.value];
    let source=data?.processes||[];
    if(grouped.checked){
      const apps=new Map();
      for(const proc of source){
        const id=proc.app||proc.name;
        if(!apps.has(id))apps.set(id,{name:id.split('/').pop(),cpu:0,rss:0,pid:0});
        const group=apps.get(id);group.cpu+=proc.cpu;group.rss+=proc.rss;group.pid++;
      }
      source=[...apps.values()];
    }
    table.querySelectorAll('th')[1].textContent=grouped.checked?'Processes':'PID';
    const matches=source.filter(row=>row.name.toLowerCase().includes(term)||String(row.pid).includes(term)).sort(compare);
    rows.replaceChildren(...matches.slice(0,200).map(row=>highhElement('tr',{children:
      [row.name,row.pid,row.cpu.toFixed(1)+'%',sizeStr(row.rss)].map(text=>highhElement('td',{text}))})));
    if(!matches.length)rows.append(highhElement('tr',{children:[highhElement('td',{text:'No matching process readings.',attrs:{colspan:4}})]}));
  };
  grouped.onchange=query.oninput=sort.onchange=renderRows;
  const collect=async()=>{
    clearTimeout(timer);
    if(busy)return;
    busy=true;
    try{
      const previous=data;
      data=await api('/api/system_monitor',{sensors:Date.now()-lastSensors>30000});
      if(!panel.isConnected)return;
      const values=[
        ['CPU load (1 min)',data.load?.[0]?.toFixed(2)??'Unavailable'],
        ['Logical CPUs',data.logical_cpus??'Unavailable'],
        ['Available memory',data.memory?.available!=null?sizeStr(data.memory.available):'Unavailable'],
        ['Available disk',sizeStr(data.disk.free)],
        ['Uptime',data.uptime==null?'Unavailable':Math.floor(data.uptime/3600)+' h '+Math.floor(data.uptime%3600/60)+' min']
      ];
      updateTrend(previous,values);
      readings.replaceChildren(...values.map(([label,text])=>highhElement('div',{children:[
        highhElement('span',{text:label}),highhElement('strong',{text})]})));
      status.textContent=data.errors.length?data.errors.join(' · '):'Updated '+new Date(data.time*1000).toLocaleTimeString();
      renderRows();
    }catch(error){status.textContent=error.message;}
    finally{busy=false;if(panel.isConnected)timer=setTimeout(collect,Number(rate.value)*1000);}
  };
  rate.onchange=()=>{store.set('system-refresh',rate.value);collect();};
  const exportButton=highhButton('Export current reading',()=>{
    if(!data){status.textContent='Wait for the first reading.';return;}
    workspaceDownload(JSON.stringify({...data,samples},null,2),'highhx-system.json','application/json');
  });
  body.append(alert,readings,metric,scale,trend,cores,highhElement('div',{className:'project-toolbar',children:[query,sort,rate,threshold,pressure,exportButton,
      highhElement('label',{text:'Group by application ',children:[grouped]}),
      ...(nat?[highhButton('Quit application…',()=>manage('running')),highhButton('Stop background tool…',()=>manage('tools')),highhButton('Menu widgets',()=>MenuManager.open())]:[])]}),
    status,highhElement('div',{className:'hh-system-scroll',children:[table]}));
  const close=panel.close;
  panel.close=()=>{clearTimeout(timer);close();};
  collect();
}
