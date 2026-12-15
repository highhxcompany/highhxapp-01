/* One result model for local commands, workflows, bookmarks, shelf entries and Spotlight. */
class LauncherActions {
  constructor(){
    this.commands=store.get('launcher-commands',[]);
    this.bookmarks=store.get('launcher-bookmarks',[]);
  }
  url(value){
    const url=new URL(value);
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||
        [...url.searchParams.keys()].some(key=>/token|password|api[_-]?key|secret|signature/i.test(key)))
      throw Error('Use a web address without credentials.');
    return url.href;
  }
  link(value){
    const url=this.url(value);
    window.open(url,'_blank','noopener,noreferrer');
    return true;
  }
  async execute(command,argument){
    const outcome=await MacroEngine.run(this,command,argument);
    return outcome===true;
  }
  builtins(){
    const rows=[];
    const add=(key,label,hint,handler,preview='')=>rows.push({key,label,hint,preview,action:async()=>{
      const outcome=await handler();return outcome!==false;
    }});
    add('quick','Floating quick note','Notes',()=>WorkspacePlatform.window.quick());
    if(cur&&view==='note'){
      const target=cur;
      const check=()=>{if(cur!==target||view!=='note')throw Error('The current note changed.');};
      add('copy-path','Copy current note path','Current note',()=>{check();return WorkspacePlatform.clipboard.write(target.path);},target.path);
      add('copy-markdown','Copy current note as Markdown','Current note',()=>{check();return WorkspacePlatform.clipboard.write(fullText());},target.path);
      add('share-note','Share current note','Current note',async()=>{
        check();if(!await confirmBox('Share '+target.path+'?','Share'))return false;
        check();await WorkspacePlatform.window.share(fullText());
      });
    }
    if(navigator.clipboard?.readText&&navigator.clipboard?.writeText){
      for(const [kind,transform] of [['uppercase',s=>s.toUpperCase()],['lowercase',s=>s.toLowerCase()],['trim whitespace',s=>s.trim()]]){
        add('clipboard-'+kind,'Clipboard · '+kind,'Transform text',async()=>{
          if(!await confirmBox('Replace current clipboard contents with transformed plain text?','Replace'))return false;
          const value=await WorkspacePlatform.clipboard.read();
          if(!value)throw Error('No text on the clipboard.');
          await WorkspacePlatform.clipboard.write(transform(value));
        });
      }
    }
    if(nat){
      for(const [key,label] of Object.entries({left:'Snap left',right:'Snap right',center:'Center',zoom:'Zoom',minimize:'Minimize',fullscreen:'Toggle fullscreen'})){
        add('window-'+key,label+' HIGHHXAPP window','Window',()=>post({type:'launcherWindow',operation:key}));
      }
      for(const [key,label] of Object.entries({mute:'Mute system audio',unmute:'Unmute system audio',up:'Raise system volume',down:'Lower system volume'})){
        add('system-'+key,label,'System',()=>api('/api/launcher',{action:'volume',operation:key}));
      }
    }
    for(const plugin of PackageExtensions.entries){
      for(const command of plugin.commands){
        if(command.event||!command.surfaces?.some(surface=>surface==='menu'||surface==='palette'||(surface==='editor'&&cur&&view==='note')))continue;
        if(['append','word-count','report','export-text'].includes(command.operation)&&(!cur||view!=='note'))continue;
        add('pkg-'+plugin.id+'-'+command.id,command.label,'Extension · '+plugin.id,async()=>{
          if(nat)post({type:'launcherMain'});
          await PackageExtensions.run(plugin.id,command);
        },command.operation);
      }
    }
    return rows;
  }
  track(row){
    const key=row.key||(row.item?'tool:'+row.item.id:null);
    if(!key)return;
    const entries=store.get('command-history',[]);
    store.set('command-history',[{key,time:Date.now()},...entries].slice(0,80));
  }
  history(){
    const rows=[...this.builtins(),...this.commands.map(command=>this.commandRow(command,''))];
    return store.get('command-history',[]).flatMap(entry=>{
      const item=entry.key.startsWith('tool:')?FeatureCatalog.get(entry.key.slice(5)):null;
      const row=item?{item,label:item.name}:rows.find(row=>row.key===entry.key);
      return row?[{...row,hint:new Date(entry.time).toLocaleString()}]:[];
    });
  }
  commandRow(command,arg){
    return {key:'custom:'+command.alias,label:command.name,hint:command.alias,
      preview:command.steps.map(step=>step.kind).join(' → '),action:()=>this.execute(command,arg)};
  }
  local(query){
    const text=query.toLowerCase();
    if(text.startsWith('clip ')){
      const days=Number(store.get('clipboard-shelf-retention','7'));
      return store.get('clipboard-shelf',[]).filter(entry=>(entry.pinned||entry.time>=Date.now()-days*86400000)&&
        (entry.text+' '+entry.category).toLowerCase().includes(text.slice(5))).slice(-12).reverse().map(entry=>({
        label:entry.text.slice(0,75),hint:'Copy saved text',preview:entry.text.slice(0,400),
        action:async()=>{await WorkspacePlatform.clipboard.write(entry.text);return true;}
      }));
    }
    const rows=[];
    if(text==='history')return this.history();
    if(text==='favorites')return [...this.builtins(),...this.commands.map(item=>this.commandRow(item,''))]
      .filter(row=>store.get('command-stars',[]).includes(row.key));
    const builtins=this.builtins().filter(row=>(row.label+' '+row.hint).toLowerCase().includes(text));
    for(const command of this.commands){
      const exact=text.split(/\s/)[0]===command.alias;
      if(!exact&&!(command.name+' '+command.alias).toLowerCase().includes(text))continue;
      const arg=exact?query.slice(command.alias.length).trim():'';
      const row=this.commandRow(command,arg);
      if(exact)rows.unshift(row);else rows.push(row);
    }
    rows.push(...builtins);
    const term=text.replace(/^bookmark\s+/,'');
    if(term.length>=2)for(const item of this.bookmarks){
      if((item.name+' '+item.url).toLowerCase().includes(term)){
        rows.push({label:item.name,hint:'Bookmark',preview:item.url,action:()=>this.link(item.url)});
        if(rows.length>=12)break;
      }
    }
    return rows;
  }
  async files(mode,query){
    const results=await api('/api/launcher',{action:'search',mode,query});
    return results.map(item=>{
      const execute=async action=>{
        if(action==='open'&&!await confirmBox('Open '+item.path+' with its default application?','Open'))return false;
        await api('/api/launcher',{action,key:item.key,confirm:true});return true;
      };
      return {label:item.name,hint:mode,preview:[item.path,item.size==null?'':sizeStr(item.size),
        new Date(item.modified*1000).toLocaleString(),'Enter to open · Shift Enter to reveal · Alt Enter to copy path'].join(' · '),
        action:()=>execute('open'),reveal:()=>execute('reveal'),copy:async()=>{
          await WorkspacePlatform.clipboard.write(item.path);return true;
        }};
    });
  }
  setup(refresh){
    if($('#launcher-settings'))return;
    const {body,panel}=WorkspaceSupport.dialog('launcher-settings','Launcher commands');
    const status=highhElement('p',{attrs:{role:'status'}});
    const picker=highhElement('select',{attrs:{'aria-label':'Saved workflow'}});
    const name=highhElement('input',{attrs:{placeholder:'Command name','aria-label':'Command name',maxlength:60}});
    const alias=highhElement('input',{attrs:{placeholder:'Keyword','aria-label':'Command keyword',maxlength:24}});
    const group=highhElement('input',{attrs:{placeholder:'Group','aria-label':'Macro group',maxlength:48}});
    const trigger=highhElement('select',{attrs:{'aria-label':'Macro trigger'}});
    for(const [value,title] of Object.entries({manual:'Manual',schedule:'Once at local time',file:'File changes',...(nat?{app:'App activated'}:{})}))
      trigger.add(new Option(title,value));
    const match=highhElement('input',{attrs:{'aria-label':'Trigger value'}});
    trigger.onchange=()=>{
      match.hidden=trigger.value==='manual';
      match.type=trigger.value==='schedule'?'datetime-local':'text';
      match.placeholder=trigger.value==='app'?'Bundle identifier':'Absolute file path';
    };
    const triggerBox=highhElement('div',{className:'project-toolbar',children:[group,trigger,match]});
    const template=highhElement('select',{attrs:{'aria-label':'Macro template'}});
    template.add(new Option('Insert template',''));
    const examples={
      'Copy repeated text':[{kind:'set',value:'word=Hello'},{kind:'copy',value:'{word} {iteration}',times:3}],
      'Wait and open a tool':[{kind:'wait',value:'500'},{kind:'tool',value:'system-monitor'}],
      'Python standard input':[{kind:'python',value:'import sys\nprint(sys.stdin.read())'}]
    };
    Object.keys(examples).forEach(label=>template.add(new Option(label,label)));
    template.onchange=()=>{if(template.value){examples[template.value].forEach(add);template.value='';}};
    const steps=highhElement('div',{className:'hh-flow-steps'});
    const apps=highhElement('datalist',{attrs:{id:'hh-launcher-apps'}});
    api('/api/desktop_apps',{}).then(rows=>apps.append(...rows.map(app=>new Option(app.name,app.path)))).catch(error=>status.textContent=error.message);
    const add=(item={kind:'link',value:''})=>{
      const row=highhElement('div',{className:'hh-flow-step'});
      const kind=highhElement('select',{attrs:{'aria-label':'Action type'}});
      for(const [key,title] of Object.entries(MacroEngine.kinds))kind.add(new Option(title,key));
      if(!Object.hasOwn(MacroEngine.kinds,item.kind))kind.add(new Option(item.kind+' (native only)',item.kind));
      kind.value=item.kind;
      const value=highhElement('textarea',{attrs:{rows:3,'aria-label':'Action value',spellcheck:false}});
      const app=highhElement('input',{attrs:{list:apps.id,'aria-label':'Installed app path',placeholder:'Select an app'}});
      if(item.kind==='application')app.value=item.value;else value.value=item.value;
      kind.onchange=()=>{
        app.hidden=kind.value!=='application';value.hidden=!app.hidden;
        value.placeholder=MacroEngine.hints[kind.value]||'Script source. Arguments arrive on standard input.';
      };
      kind.onchange();
      row.append(kind,value,app,highhButton('Move up',()=>{if(row.previousElementSibling)steps.insertBefore(row,row.previousElementSibling);}),
        highhButton('Remove',()=>row.remove()));
      const numeric=(label,min,max,initial)=>{
        const control=highhElement('input',{attrs:{type:'number',min,max,value:initial,'aria-label':label}});
        return control;
      };
      const times=numeric('Repeat',1,50,item.times??1),retries=numeric('Retries',0,3,item.retries??0);
      const when=highhElement('input',{attrs:{placeholder:'Optional condition · name=value','aria-label':'Run if'}});
      when.value=item.when||'';
      row.append(highhElement('div',{className:'project-toolbar hh-macro-options',children:[
        highhElement('label',{text:'Repeat ',children:[times]}),highhElement('label',{text:'Retries ',children:[retries]}),when]}));
      row.read=()=>({kind:kind.value,value:(app.hidden?value:app).value,times:MacroEngine.checked(times.value,1,50),
        retries:MacroEngine.checked(retries.value,0,3),when:when.value.trim()});
      steps.append(row);
    };
    const fill=()=>{
      const current=this.commands.find(c=>c.alias===picker.value);
      name.value=current?.name||'';alias.value=current?.alias||'';
      group.value=current?.group||'';
      trigger.value=current?.trigger||'manual';trigger.onchange();match.value=current?.match||'';
      steps.replaceChildren();if(current)current.steps.forEach(add);else add();
    };
    const update=(selected='')=>{
      picker.replaceChildren(new Option('New command',''),...this.commands.map(c=>new Option((c.group?c.group+' · ':'')+c.name,c.alias)));
      picker.value=selected;fill();refresh();
    };
    picker.onchange=fill;
    const persist=(commands,key)=>{
      store.setRequired('launcher-commands',commands);
      this.commands=commands;update(key);MacroEngine.arm();
    };
    const save=highhButton('Save command',()=>{
      try{
        const key=alias.value.trim().toLowerCase();
        if(!name.value.trim()||!/^[a-z][a-z0-9_-]{0,23}$/.test(key)||['file','content','app','folder','clip','snip','bookmark','history','favorites'].includes(key))
          throw Error('Enter a name and a unique keyword beginning with a letter. Avoid built-in search prefixes.');
        const rest=this.commands.filter(entry=>entry.alias!==picker.value);
        if(rest.some(entry=>entry.alias===key))throw Error('Keyword already in use.');
        const actions=[...steps.children].map(row=>row.read());
        if(!actions.length||actions.length>20)throw Error('Add 1–20 steps.');
        for(const step of actions){
          if(!step.value.trim())throw Error('Complete every step.');
          if(step.kind==='link')this.url(step.value);
          if(/(?:password|token|api[_-]?key|secret)\s*[:=]\s*\S+|BEGIN .*PRIVATE KEY/i.test(step.value))throw Error('Do not save credentials in commands.');
        }
        if(trigger.value==='schedule'&&!(Date.parse(match.value)>Date.now()))throw Error('Choose a future date and time.');
        if(trigger.value==='file'&&!match.value.startsWith('/'))throw Error('Choose an absolute file path.');
        if(trigger.value==='app'&&!/^[\w.-]+\.[\w.-]+$/.test(match.value))throw Error('Enter a bundle identifier.');
        persist([...rest,{name:name.value.trim(),alias:key,steps:actions,trigger:trigger.value,match:match.value,group:group.value.trim()}],key);
        status.textContent='Saved. Enter '+key+' followed by any search terms in the palette.';
      }catch(error){status.textContent=error.message;}
    });
    const remove=highhButton('Delete command',async()=>{
      if(!picker.value||!await confirmBox('Delete this command?','Delete',true))return;
      try{persist(this.commands.filter(entry=>entry.alias!==picker.value),'');status.textContent='Deleted.';}
      catch(error){status.textContent=error.message;}
    });
    const bookmarks=highhElement('input',{attrs:{type:'file',accept:'.html,.htm','aria-label':'Import browser bookmarks'}});
    bookmarks.onchange=async()=>{
      try{
        const file=bookmarks.files[0];if(!file)return;
        if(file.size>4*1024*1024)throw Error('Choose a bookmark export under 4 MiB.');
        const template=document.createElement('template');
        template.innerHTML=await file.text();
        const entries=new Map(this.bookmarks.map(entry=>[entry.url,entry]));
        for(const a of template.content.querySelectorAll('a[href]')){
          try{
            const url=this.url(a.getAttribute('href'));
            entries.set(url,{url,name:(a.textContent.trim()||url).slice(0,180)});
          }catch{}
        }
        const next=[...entries.values()];
        store.setRequired('launcher-bookmarks',next);this.bookmarks=next;
        status.textContent=next.length+' bookmarks available.';refresh();
      }catch(error){status.textContent=error.message;}
      finally{bookmarks.value='';}
    };
    const record=highhButton(nat?'Record tools & app shortcuts':'Record tool actions',()=>{
      MacroEngine.record(panel,items=>{
        if(items.length){
          if(steps.childElementCount===1&&!steps.firstChild.read().value)steps.replaceChildren();
          items.forEach(add);status.textContent=items.length+' actions recorded. Review before saving.';
        }
      });
    });
    const play=highhButton('Play saved macro',async()=>{
      const cmd=this.commands.find(entry=>entry.alias===picker.value);
      if(!cmd){status.textContent='Save or select a command first.';return;}
      try{await this.execute(cmd,'');}catch(error){status.textContent=error.message;}
    });
    const history=highhButton('Execution history',()=>{
      const {body}=WorkspaceSupport.dialog('macro-history','Execution history');
      const logs=store.get('macro-log',[]);
      body.append(...logs.map(log=>highhElement('p',{text:new Date(log.started).toLocaleString()+' · '+log.name+' · '+log.outcome+' · '+log.duration+' ms'})));
      if(!logs.length)body.textContent='No approved runs yet.';
    });
    body.append(highhElement('div',{className:'project-toolbar',children:[
      highhButton('Clear command history',()=>{store.setRequired('command-history',[]);refresh();status.textContent='History cleared.';})
    ]}),highhElement('p',{text:'Use file, folder, app or content with search terms for Spotlight. Use clip to search saved clipboard text. Use bookmark for imported bookmarks.'}),
      highhElement('p',{text:'Commands and bookmarks stay in unencrypted local preferences. Keep secrets out of scripts and URLs. Each workflow asks before running.'}),
      picker,apps,highhElement('div',{className:'project-toolbar',children:[name,alias]}),triggerBox,
      highhElement('small',{text:'Triggers prompt before running while HIGHHXAPP is open. Use {iteration} or {name} in actions. Keyboard and mouse steps require Accessibility and the named app in front. Add a Wait first to switch apps.'}),
      highhElement('div',{className:'project-toolbar',children:[template,record,play,history]}),steps,
      highhElement('div',{className:'project-toolbar',children:[highhButton('Add step',()=>add()),save,remove]}),
      highhElement('h3',{text:'Browser bookmark export · HTML'}),bookmarks,
      highhButton('Clear imported bookmarks',async()=>{
        if(!await confirmBox('Clear imported bookmarks?','Clear',true))return;
        store.setRequired('launcher-bookmarks',[]);this.bookmarks=[];refresh();status.textContent='Bookmarks cleared.';
      }),status);
    update();
    panel.querySelector('[data-close]').onclick=()=>{panel.close();refresh();};
  }
}
