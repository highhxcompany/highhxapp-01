const Expansion=(()=>{
  const key='expansion-templates',stats='expansion-counts',el=highhElement,button=highhButton;
  let active=false,refresh;
  const all=()=>store.get(key,[]);
  const combine=(incoming,local)=>{
    const rows=new Map();
    for(const r of [...local,...incoming]){
      if(!r||['trigger','app','text','group','id'].some(k=>typeof r[k]!=='string')||
         !/^[^\s]{1,64}$/.test(r.trigger)||!r.text||r.text.length>10000||r.group.length>80||
         !/^[\w.-]{0,150}$/.test(r.app)||!/^[-a-f0-9]{36}$/.test(r.id)||!Number.isSafeInteger(r.time))throw Error('Invalid snippet. Check trigger, group, bundle ID and text.');
      const {trigger,app,text,group,id,time}=r;
      if(!rows.has(id)||rows.get(id).time<time)rows.set(id,{trigger,app,text,group,id,time});
    }
    const list=[...rows.values()];
    if(list.length>100||new Set(list.map(r=>JSON.stringify([r.app,r.trigger]))).size!==list.length)throw Error('Use unique app and trigger pairs, up to 100 templates.');
    return list;
  };
  window.__highhExpansion=state=>{
    active=state.active;
    if(state.used){
      const counts=store.get(stats,{});
      counts[state.used]=(counts[state.used]||0)+1;
      store.set(stats,counts);
    }
    $('#hh-expanding')?.remove();
    if(active){
      const stop=button('Text expansion · Stop',()=>post({type:'abbreviations'}));
      stop.id='hh-expanding';document.body.append(stop);
    }
    refresh?.();
  };
  function search(term){
    return all().filter(r=>[r.group,r.trigger,r.text].join(' ').toLowerCase().includes(term.toLowerCase()))
      .map(r=>({label:r.trigger,hint:r.group+' · Copy template',preview:r.text,action:async()=>{await WorkspacePlatform.clipboard.write(r.text);return true;}}));
  }
  function open(){
    if($('#text-expansion'))return;
    const {panel,body}=WorkspaceSupport.dialog('text-expansion','Text expansion');
    const field=(label,type='text')=>el('input',{attrs:{type,placeholder:label,'aria-label':label,autocomplete:'off'}});
    const bar=(...children)=>el('div',{className:'project-toolbar',children});
    const query=field('Search snippets','search'),group=field('Collection'),trigger=field('Abbreviation'),app=field('App bundle ID (optional)');
    const text=el('textarea',{attrs:{rows:7,'aria-label':'Template'}}),list=el('div',{className:'hh-disk-list'});
    const status=el('p',{attrs:{role:'status'}}),state=el('strong');
    let selected=null;
    const edit=(r={})=>{
      selected=r.id;trigger.value=r.trigger||'';group.value=r.group||'';app.value=r.app||'';text.value=r.text||'';trigger.focus();
    };
    const draw=()=>{
      const counts=store.get(stats,{});
      state.textContent=active?'Expansion on':'Expansion off';
      const rows=all().filter(r=>[r.group,r.trigger,r.text].join(' ').toLowerCase().includes(query.value.toLowerCase()));
      list.replaceChildren(...rows.map(r=>bar(button(r.trigger,()=>edit(r)),el('span',{text:[r.group,r.app||'All apps',(counts[r.id]||0)+' expansions'].join(' · ')}),
        button('Remove',async()=>{if(await confirmBox('Remove '+r.trigger+'?','Remove',true)){write(all().filter(x=>x.id!==r.id));if(selected===r.id)edit();}}))));
      if(!rows.length)list.append(el('p',{text:'No matching snippets. Create a template below.'}));
    };
    refresh=draw;query.oninput=draw;
    const write=rows=>{
      store.setRequired(key,rows);
      if(active)post({type:'abbreviations'});
      status.textContent='Saved locally. Enable expansion to apply the new collection.';draw();
    };
    const attempt=fn=>async()=>{try{await fn();}catch(e){status.textContent=e.message;}};
    const save=button('Save template',attempt(()=>{
      write(combine([{trigger:trigger.value,group:group.value,app:app.value.trim(),text:text.value,id:selected||crypto.randomUUID(),time:Date.now()}],all()));
      edit();
    }));
    const file=field('Import snippet JSON','file');
    file.onchange=attempt(async()=>{
      const source=file.files[0];if(!source)return;
      if(source.size>4000000)throw Error('File exceeds 4 MB.');
      const rows=combine(JSON.parse(await source.text()),all());
      if(await confirmBox('Merge templates by ID, keeping newer edits? Review before enabling.','Import'))write(rows);
    });
    const folder=field('Synced folder'),pass=field('Passphrase · 14+ characters','password');
    const merge=button('Merge encrypted templates',attempt(async()=>{
      if(!await confirmBox('Merge highhx-snippets.enc by latest edit per ID? Deletions do not sync. Local templates remain unencrypted.','Merge'))return;
      const secret=pass.value;pass.value='';
      const prior=all();merge.disabled=true;
      try{
        const rows=await mergeShelf(folder.value,secret,prior,null,null,combine);
        if(JSON.stringify(prior)!==JSON.stringify(all()))throw Error('Templates changed during sync. Merge again.');
        write(rows);
      }finally{merge.disabled=false;}
    }));
    body.append(el('p',{text:'Case-sensitive abbreviations expand after Space in compatible macOS text fields. Use ⌘⌥K and snip followed by a search term to copy raw templates. Keep secrets out of local templates.'}),state);
    if(nat)body.append(button('Enable for this session',async()=>{
      if(!all().length){status.textContent='Save a template first.';return;}
      if(await confirmBox('Use Accessibility to check up to 66 characters before the cursor on Space and replace matching triggers? Secure fields are skipped when detected.','Enable')){
        status.textContent='If inactive, allow Accessibility and enable again.';
        post({type:'abbreviations',rules:all().sort((a,b)=>b.app.length-a.app.length).map(({trigger,app,text,id})=>({trigger,app,text,id}))});
      }
    }));
    body.append(query,list,bar(button('New',()=>edit()),button('Email',()=>edit({trigger:';mail',group:'Email',text:'Hi {{ask:Name}},\n\n{{cursor}}\n\nBest,'})),
      button('Code',()=>edit({trigger:';fn',group:'Code',text:'function {{ask:Name}}() {\n  {{cursor}}\n}'}))),
      bar(group,trigger,app),text,bar(...['date','time','clipboard','ask:Name','cursor'].map(tag=>button(tag,()=>{text.setRangeText('{{'+tag+'}}',text.selectionStart,text.selectionEnd,'end');text.focus();})),save),status,
      el('details',{children:[el('summary',{text:'Import, export and encrypted sync'}),file,button('Export JSON',()=>workspaceDownload(JSON.stringify(all()),'snippets.json','application/json')),bar(folder,pass,merge)]}));
    const close=panel.close;panel.close=()=>{refresh=null;pass.value='';close();};draw();
  }
  return {open,search};
})();
