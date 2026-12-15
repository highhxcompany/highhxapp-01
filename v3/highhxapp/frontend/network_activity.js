function openNetworkActivity(){
  if($('#network-activity'))return;
  const {panel,body}=WorkspaceSupport.dialog('network-activity','Network activity');
  const el=highhElement,btn=highhButton,bar=(...children)=>el('div',{className:'project-toolbar',children});
  const field=label=>el('input',{attrs:{placeholder:label,'aria-label':label}});
  const status=el('p',{attrs:{role:'status'}}),notice=el('strong',{attrs:{role:'alert'}});
  const host=field('IP or hostname'),lookup=el('output'),filter=field('Filter by IP, hostname or app');
  const app=field('Process name or signing ID'),domain=field('IP or domain'),profile=field('Profile'),minutes=field('Minutes · blank for permanent');
  profile.value=store.get('net-profile','Default');
  const profiles=el('datalist',{attrs:{id:'network-profiles'}});
  profile.setAttribute('list',profiles.id);
  const feedback=el('output',{attrs:{role:'status'}});
  const pager=bar();
  let page=0;
  const pageSize=75;
  const action=el('select',{attrs:{'aria-label':'Rule policy'}});
  for(const label of ['Deny','Allow'])action.add(new Option(label,label));
  const rulesBox=el('div'),rows=el('div',{className:'hh-disk-list'}),apps=el('div',{className:'hh-disk-list'});
  const chart=el('canvas',{attrs:{width:800,height:90,'aria-label':'Received and sent bytes per second'}});chart.style.width='100%';
  const summary=el('p'),mode=el('select',{attrs:{'aria-label':'Current or recent connections'}});
  for(const label of ['Active','History','Policy matches'])mode.add(new Option(label,label));
  const alerts=el('input',{attrs:{type:'checkbox'}});
  alerts.checked=store.get('net-alert',false);alerts.onchange=()=>store.set('net-alert',alerts.checked);
  const names=new Map(),history=[],samples=[];
  let authorized=false;
  let rules=store.get('net-rules',[]),latest,timer,busy=false;
  const call=fields=>api('/api/network_activity',fields);
  function endpoint(value){
    const normalized=value.toLowerCase().replace(/[.]$/,'');
    if(!normalized.includes(':'))return normalized;
    try{return new URL('https://['+normalized+']/').hostname;}catch{return normalized;}
  }
  function match(c){
    return rules.find(r=>r.profile===profile.value&&(!r.expiry||r.expiry>Date.now())&&(!r.app||c.app===r.app)&&
      (!r.domain||endpoint(r.domain)===endpoint(c.ip)||names.get(c.ip)?.some(n=>endpoint(n)===endpoint(r.domain)||endpoint(n).endsWith('.'+endpoint(r.domain)))));
  }
  function draw(){
    const term=filter.value.trim().toLowerCase();
    const found=(mode.value==='History'?history:latest?.connections||[]).filter(c=>
      (mode.value!=='Policy matches'||match(c))&&[c.app,c.ip,c.local,c.pid,...names.get(c.ip)||[]].join(' ').toLowerCase().includes(term));
    const pages=Math.max(1,Math.ceil(found.length/pageSize));
    page=Math.min(page,pages-1);
    pager.replaceChildren();
    if(pages>1){
      const prev=btn('Previous',()=>{page--;draw();rows.scrollTop=0;});
      const next=btn('Next',()=>{page++;draw();rows.scrollTop=0;});
      prev.disabled=page===0;next.disabled=page===pages-1;
      pager.append(prev,el('span',{text:(page+1)+' / '+pages+' · '+found.length+' connections'}),next);
    }
    rows.replaceChildren(...found.slice(page*pageSize,(page+1)*pageSize).map(c=>{
      const policy=match(c);
      return bar(el('b',{text:c.app+' · '+c.pid}),el('span',{text:c.local+' → '+c.ip+':'+c.port+' '+(names.get(c.ip)||[]).join(', ')}),
        el('small',{text:(c.time?new Date(c.time*1000).toLocaleTimeString()+' · ':'')+(policy?policy.action+' rule · preview only':'No match')}),
        btn('DNS',()=>resolve(c.ip)),btn('Use in rule',()=>{app.value=c.app;domain.value=c.ip;if(authorized)feedback.textContent='Process names are for preview. Choose the signed app before adding this rule to a macOS profile.';}));
    }));
    if(!found.length)rows.textContent='No matching connected sockets reported.';
  }
  function drawRules(){
    profiles.replaceChildren(...[...new Set(rules.map(r=>r.profile))].map(name=>new Option(name,name)));
    rulesBox.replaceChildren(...rules.map((r,i)=>bar(el('span',{text:[r.profile,r.action,r.app||'All apps',r.domain||'All destinations',r.expiry?new Date(r.expiry).toLocaleString():'Permanent'].join(' · ')}),
      ...(i?[btn('Move up',()=>changeOrder(i,-1))]:[]),...(i+1<rules.length?[btn('Move down',()=>changeOrder(i,1))]:[]),btn('Remove',()=>{try{save(rules.filter(v=>v!==r));}catch(e){policy.textContent=e.message;}}))));
  }
  async function resolve(name){
    try{
      lookup.textContent='Resolving…';
      const {answers}=await call({action:'dns',name});lookup.textContent=name+' · '+answers.join(', ');
      if(/^[0-9.]+$/.test(name)||name.includes(':'))names.set(name,answers.map(s=>s.toLowerCase()));
      else for(const ip of answers)names.set(ip,[name.toLowerCase()]);
      draw();
    }catch(e){lookup.textContent=e.message;}
  }
  function changeOrder(i,delta){
    const next=rules.slice();
    [next[i],next[i+delta]]=[next[i+delta],next[i]];
    try{save(next);}catch(e){policy.textContent=e.message;}
  }
  function save(next){
    if(!Array.isArray(next)||next.length>250||next.some(r=>!r||!['Allow','Deny'].includes(r.action)||
      !r.profile||(!r.domain&&!r.app)||!Number.isSafeInteger(r.expiry)||r.expiry<0||r.expiry>8640000000000000||
      ['domain','profile','app'].some(k=>typeof r[k]!=='string'||r[k].length>255)))throw Error('Invalid policy document.');
    const clean=next.map(({profile,action,app,domain,expiry})=>{
      if(!profile.trim()||(!app.trim()&&!domain.trim())||[profile,app,domain].some(v=>/[\u0000-\u001f\u007f]/.test(v)))throw Error('Invalid rule text.');
      return {profile:profile.trim(),action,app:app.trim(),domain:domain.trim().toLowerCase(),expiry};
    });
    store.setRequired('net-rules',clean);rules=clean;drawRules();draw();
    feedback.textContent='Saved '+rules.length+' local rules.';
    if(authorized)policy.textContent='Local rules changed. Apply the profile to update macOS.';
  }
  const key=c=>JSON.stringify([c.pid,c.local,c.ip,c.port]);
  async function refresh(){
    if(busy)return;
    if(!latest)status.textContent="Reading local sockets…";
    busy=true;clearTimeout(timer);
    try{
      const data=await call({});
      if(!panel.isConnected)return;
      if(data.errors.length&&!data.connections.length&&!data.usage.length){
        status.textContent='Refresh failed. '+data.errors.join(' · ')+(latest?' Showing the last reading.':'');
        return;
      }
      const previous=new Set(latest?.connections.map(key));
      const fresh=data.connections.filter(c=>!previous.has(key(c)));
      if(latest&&alerts.checked){
        const warnings=fresh.filter(c=>match(c)?.action!=='Allow');
        if(warnings.length)notice.textContent=warnings.length+' new connection(s) outside allow rules · '+warnings[0].app+' → '+warnings[0].ip;
      }
      history.unshift(...fresh.map(c=>({...c,time:data.time})));history.splice(1000);
      const old=new Map(latest?.usage.map(r=>[r.pid+"|"+r.app,r]));
      const span=data.time-latest?.time;
      let down=0,up=0,valid=false;
      for(const item of data.usage){
        const prior=old.get(item.pid+"|"+item.app);
        if(!prior||!(span>0))continue;
        item.down=Math.max(0,(item.received-prior.received)/span);
        item.up=Math.max(0,(item.sent-prior.sent)/span);
        down+=item.down;up+=item.up;valid=true;
      }
      apps.replaceChildren(...data.usage.sort((a,b)=>(b.down||0)+(b.up||0)-(a.down||0)-(a.up||0)).map(a=>bar(el('b',{text:a.app+' '+a.pid}),
        el('span',{text:'↓ '+sizeStr(a.received)+' · ↑ '+sizeStr(a.sent)+(a.down==null?'':' · ↓ '+sizeStr(Math.round(a.down))+'/s ↑ '+sizeStr(Math.round(a.up))+'/s')}))));
      if(valid){samples.push({time:data.time,down,up});if(samples.length>100)samples.shift();}
      summary.textContent=valid?'↓ '+sizeStr(Math.round(down))+'/s · ↑ '+sizeStr(Math.round(up))+'/s · reporting processes':'Waiting for comparable application readings';
      const ctx=chart.getContext('2d'),max=Math.max(1,...samples.flatMap(p=>[p.down,p.up]));
      ctx.clearRect(0,0,800,90);
      samples.forEach((p,i)=>{ctx.fillStyle='#3988c5';ctx.fillRect(i*8,90,4,-p.down/max*90);ctx.fillStyle='#be8844';ctx.fillRect(i*8+4,90,4,-p.up/max*90);});
      latest=data;status.textContent=data.errors.join(' · ')||'Updated '+new Date().toLocaleTimeString();draw();
    }catch(e){status.textContent=e.message;}
    finally{busy=false;if(panel.isConnected)timer=setTimeout(refresh,5000);}
  }
  const file=el('input',{attrs:{type:'file',accept:'.json','aria-label':'Import rules'}});
  file.onchange=async()=>{try{if(!file.files.length)return;if(file.files[0].size>1048576)throw Error('Rules file exceeds 1 MB.');const incoming=JSON.parse(await file.files[0].text());if(!Array.isArray(incoming))throw Error('Choose a JSON rule array.');if(await confirmBox('Append imported preview rules?','Import'))save([...rules,...incoming]);}catch(e){feedback.textContent=e.message;}finally{file.value='';}};
  filter.oninput=mode.onchange=()=>{page=0;draw();rows.scrollTop=0;};
  profile.onchange=()=>{
    profile.value=profile.value.trim()||'Default';
    try{store.setRequired('net-profile',profile.value);}
    catch(error){feedback.textContent=error.message;}
    page=0;draw();
    if(authorized)policy.textContent='Previewing '+profile.value+'. Apply to change the macOS policy.';
  };
  const download=(data,file)=>workspaceDownload(JSON.stringify(data,null,2),file+'.json','application/json');
  const policy=el('strong',{attrs:{role:'status'},text:'Observation only · no enforcement confirmed.'});
  const policyControls=bar();
  if(nat){
    window.__networkApplication=({identifier})=>{app.value=identifier;app.focus();};
    window.__networkPolicy=result=>{
      authorized=result.bundled;
      policy.textContent=result.message;
      policyControls.replaceChildren();
      if(result.bundled)policyControls.append(el('small',{text:'Preview uses process names. For the native filter use signing identifiers. Only hostnames provided by macOS are available to the filter. Apply again after changing rules.'}),
        btn('Choose signed app…',()=>post({type:'networkPolicy',action:'choose'})),
        btn('Check macOS status',()=>post({type:'networkPolicy',action:'status'})),
        btn('Apply profile to macOS…',()=>post({type:'networkPolicy',action:'apply',profile:profile.value,rules:rules.filter(r=>r.profile===profile.value&&(!r.expiry||r.expiry>Date.now()))})),
        btn('Disable macOS filter…',()=>post({type:'networkPolicy',action:'disable'})),
        btn('Remove extension…',()=>post({type:'networkPolicy',action:'remove'})));
    };
    post({type:'networkPolicy',action:'status'});
  }
  body.append(policy,policyControls,status,notice,summary,chart,apps,
    bar(filter,mode,btn('Refresh',refresh),el('label',{text:'Connection alerts ',children:[alerts]}),btn('Dismiss',()=>notice.textContent='')),rows,
    pager,bar(host,btn('Resolve DNS',()=>resolve(host.value)),lookup),el('p',{text:'Domain matches use manual DNS results. Rules are evaluated in order for the named profile. Allow matches silence alerts. Deny matches remain visible.'}),
    profiles,feedback,bar(profile,action,app,domain,minutes,btn('Add rule',()=>{try{
      if(minutes.value&&(!Number.isFinite(+minutes.value)||Math.round(+minutes.value*60000)<1))throw Error('Enter positive minutes.');
      save([{profile:profile.value,action:action.value,app:app.value.trim(),domain:domain.value.trim().toLowerCase(),expiry:minutes.value?Date.now()+Math.round(+minutes.value*60000):0},...rules]);
    }catch(e){feedback.textContent=e.message;}})),rulesBox,bar(file,btn('Export rules',()=>download(rules,'policy')),btn('Export activity',()=>download({latest,history,samples,names:[...names]},'network'))));
  const close=panel.close;panel.close=()=>{window.__networkApplication=null;window.__networkPolicy=null;clearTimeout(timer);close();};drawRules();draw();refresh();
}
