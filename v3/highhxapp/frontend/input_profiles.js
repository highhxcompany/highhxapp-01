const InputProfiles=(()=>{
  const key='input-profiles-v1';
  const events=new Map([['swipe-left','Swipe left'],['swipe-right','Swipe right'],['swipe-up','Swipe up'],['swipe-down','Swipe down'],
    ['pinch','Pinch'],['expand','Spread'],['rotate-left','Rotate left'],['rotate-right','Rotate right']]);
  for(let button=2;button<=8;button++)events.set('mouse-'+button,button===2?'Middle click':'Mouse button '+(button+1));
  [29,18,19,20,21,23,22,26,28,25].forEach((code,index)=>events.set('chord-'+code,'Control Option Shift '+index));
  const presets=['left','right','top','bottom','top left','top right','bottom left','bottom right','first third','middle third','last third','center','maximize','restore','next display'];
  const actions=new Map([['palette','Command palette'],['quick','Quick note'],...presets.map(side=>[side,'Window · '+side]),
    ['clipboard','Clipboard shelf'],['capture','Screen capture'],['focus','Focus sessions']]);
  let data=store.get(key,{enabled:false,current:0,profiles:[{name:'Default',rules:[]}]});
  let state={},working=false,feedback=null;
  const profile=()=>data.profiles[data.current];
  const choices=()=>{
    const available=new Map(actions);
    for(const cmd of store.get('launcher-commands',[]))available.set('workflow:'+cmd.alias,'Workflow · '+cmd.name);
    return available;
  };
  const info=text=>{if(feedback?.isConnected)feedback.textContent=text;else toast(text);};
  const apply=()=>{
    if(nat)post({type:'inputProfile',rules:data.enabled?profile().rules.map(({id,scope,app,sequence})=>({id,scope,app,sequence})):[]});
  };
  const commit=next=>{
    try{store.setRequired(key,next);data=next;apply();return true;}
    catch(error){info(error.message);return false;}
  };
  window.__highhInputState=value=>{
    state=value;
    if(feedback?.isConnected)feedback.textContent=!data.enabled?'Custom input disabled.':
      [state.local?'App monitor active':'No active app bindings',state.global?'Global gesture monitor active':'Global monitor off',
       state.accessibility?'Accessibility allowed':'Global key chords and snapping require Accessibility'].join(' · ');
  };
  window.__highhInputPermission=()=>apply();
  window.__highhInputError=event=>info(event.message);
  window.__highhInput=async event=>{
    if(!nat||!data.enabled||working)return;
    const rule=profile().rules.find(row=>row.id===event.id);
    if(!rule||rule.scope==='app'&&rule.app!==event.app)return;
    if(rule.when==='note'&&(!cur||view!=='note')||rule.when==='idle'&&document.querySelector('.overlay'))return;
    working=true;
    try{
      for(const action of rule.actions){
        if(!data.enabled||!profile().rules.includes(rule))break;
        if(presets.includes(action)){post({type:'inputSnap',app:event.app,side:action});continue;}
        if(action==='quick'){WorkspacePlatform.window.quick();continue;}
        post({type:'launcherMain'});
        if(action==='palette'){workspaceShell.openPalette();continue;}
        if(action.startsWith('workflow:')){
          const launcher=new LauncherActions();
          const command=launcher.commands.find(item=>'workflow:'+item.alias===action);
          if(!command)throw Error('The linked workflow is no longer available.');
          const completed=await MacroEngine.run(launcher,command,'');
          if(completed===false)break;
        }else if(['focus','capture','clipboard'].includes(action)){
          await workspaceShell.openFeature(({focus:'focus-sessions',capture:'capture',clipboard:'clipboard-shelf'})[action]);
        }
      }
    }catch(error){info(error.message);}
    finally{working=false;}
  };
  function validate(row){
    if(!row||!['global','local','app'].includes(row.scope)||!['always','idle','note'].includes(row.when)||
       typeof row.app!=='string'||row.app.length>200||row.scope==='app'&&!/^[\w.-]+\.[\w.-]+$/.test(row.app)||
       !Array.isArray(row.sequence)||!row.sequence.length||row.sequence.length>4||!row.sequence.every(code=>events.has(code))||
       !Array.isArray(row.actions)||!row.actions.length||row.actions.length>10||!row.actions.every(action=>choices().has(action)))
      throw Error('Check the app identifier, trigger sequence and linked workflows.');
    return {id:crypto.randomUUID(),scope:row.scope,when:row.when,app:row.app,sequence:row.sequence,actions:row.actions};
  }
  function open(){
    if($('#hh-input'))return;
    const {body}=WorkspaceSupport.dialog('hh-input','Gestures and shortcuts');
    const el=highhElement,button=highhButton;
    const toolbar=(...children)=>el('div',{className:'project-toolbar',children});
    const select=(label,items)=>{
      const control=el('select',{attrs:{'aria-label':label}});
      for(const [value,title] of items)control.add(new Option(title,value));
      return control;
    };
    const enabled=el('input',{attrs:{type:'checkbox'}});
    enabled.checked=data.enabled&&nat;enabled.disabled=!nat;
    feedback=el('p',{attrs:{role:'status'}});
    const picker=select('Gesture profile',data.profiles.map((item,i)=>[i,item.name]));
    picker.value=String(data.current);
    const rules=el('div',{className:'hh-disk-list'});
    const scope=select('Scope',[['local','HIGHHXAPP only'],['app','Specific app'],['global','All apps']]);
    const app=el('input',{attrs:{placeholder:'com.example.app','aria-label':'Application bundle identifier'}});
    app.hidden=true;scope.onchange=()=>{app.hidden=scope.value!=='app';};
    const condition=select('Condition',[['always','Always'],['note','While editing a note'],['idle','No open dialog']]);
    const sequence=el('div',{className:'project-toolbar'}),steps=el('div',{className:'project-toolbar'});
    const add=(box,values,label,initial)=>{
      const control=select(label,values);
      if(initial)control.value=initial;
      const wrap=el('span',{children:[control,button('×',()=>wrap.remove())]});
      box.append(wrap);
    };
    let editing;
    const reset=rule=>{
      editing=rule?.id;
      scope.value=rule?.scope||'local';scope.onchange();condition.value=rule?.when||'always';app.value=rule?.app||'';
      sequence.replaceChildren();steps.replaceChildren();
      for(const value of rule?.sequence||['mouse-2'])add(sequence,events,'Input event',value);
      for(const value of rule?.actions||['palette'])add(steps,choices(),'Triggered action',value);
    };
    const replace=rows=>{
      const next=structuredClone(data);
      next.profiles[next.current].rules=rows;
      if(commit(next)){render();reset();}
    };
    const render=()=>{
      rules.replaceChildren();
      for(const rule of profile().rules){
        const summary=rule.sequence.map(code=>events.get(code)).join(' → ')+' · '+(rule.app||rule.scope)+' · '+rule.when+
          ' → '+rule.actions.map(value=>choices().get(value)||'Missing workflow').join(' → ');
        rules.append(el('div',{className:'hh-disk-row',children:[el('span',{text:summary}),
          button('Edit',()=>reset(rule)),button('Remove',()=>replace(profile().rules.filter(item=>item!==rule)))]}));
      }
      if(!profile().rules.length)rules.append(el('p',{text:'No triggers in this profile.'}));
    };
    const save=button('Save binding',()=>{
      const values=box=>Array.from(box.querySelectorAll('select'),control=>control.value);
      try{
        const next=validate({scope:scope.value,when:condition.value,app:scope.value==='app'?app.value.trim():'',
          sequence:values(sequence),actions:values(steps)});
        const rows=profile().rules.filter(rule=>rule.id!==editing);
        if(rows.length>=80)throw Error('Use up to 80 bindings per profile.');
        if(rows.some(rule=>rule.scope===next.scope&&rule.app===next.app&&rule.when===next.when&&rule.sequence.join()===next.sequence.join()))
          throw Error('Edit the existing binding to add another action.');
        replace([...rows,next]);info('Binding saved.');
      }catch(error){info(error.message);}
    });
    const switchProfile=index=>{
      if(commit({...data,current:index,enabled:false})){picker.value=String(index);enabled.checked=false;reset();render();}
    };
    picker.onchange=()=>switchProfile(+picker.value);
    const createProfile=(name,rows)=>{
      if(!name?.trim()||name.length>60||data.profiles.some(item=>item.name===name.trim()))throw Error('Choose a unique profile name up to 60 characters.');
      const index=data.profiles.length;
      if(commit({...data,profiles:[...data.profiles,{name:name.trim(),rules:rows}],current:index,enabled:false})){
        picker.add(new Option(name.trim(),index));picker.value=String(index);enabled.checked=false;reset();render();
      }
    };
    const create=button('New profile',async()=>{
      const name=await promptBox('Profile name');
      try{if(name)createProfile(name,[]);}catch(error){info(error.message);}
    });
    const importer=el('input',{attrs:{type:'file',accept:'.json','aria-label':'Import gesture profile'}});
    importer.onchange=async()=>{
      try{
        const file=importer.files[0];if(!file)return;
        if(file.size>128000)throw Error('Choose a profile under 128 KB.');
        const input=JSON.parse(await file.text());
        if(input.version!==1||!Array.isArray(input.rules)||input.rules.length>80)throw Error('Unsupported profile.');
        const name=await promptBox('Name the imported profile',input.name);
        if(name)createProfile(name,input.rules.map(validate));
      }catch(error){info(error.message);}finally{importer.value='';}
    };
    enabled.onchange=async()=>{
      if(enabled.checked&&!await confirmBox('Enable this profile? Global gestures observe supported events in other apps. Standard system gestures still run.','Enable')){
        enabled.checked=false;return;
      }
      if(!enabled.checked){data.enabled=false;apply();}
      if(!commit({...data,enabled:enabled.checked}))enabled.checked=data.enabled;
    };
    const permissions=button('Review Accessibility access',()=>post({type:'inputPermission'}));
    permissions.hidden=!nat;
    body.append(toolbar(picker,create,button('Export profile',()=>workspaceDownload(JSON.stringify({version:1,...profile()},null,2),'gestures.json','application/json'))),
      el('label',{text:'Import profile ',children:[importer]}),
      toolbar(el('label',{children:[enabled,document.createTextNode(' Enable custom input')]}),permissions),feedback,
      el('small',{text:nat?'Sequence timeout is 1.5 seconds. AppKit observes supported gestures without suppressing their standard behavior. Global key chords and window snapping require Accessibility.':'Profiles can be edited here. Running gestures requires the native macOS shell.'}),
      rules,el('h3',{text:'When'}),toolbar(scope,app,condition),sequence,
      button('Add event',()=>add(sequence,events,'Input event')),el('h3',{text:'Run in order'}),steps,
      toolbar(button('Add action',()=>add(steps,choices(),'Triggered action')),save,button('Reset editor',()=>reset())),
      el('small',{text:'Create script workflows in Commands & bookmarks. Execution always asks for confirmation. Imported profiles start disabled.'}));
    reset();render();apply();
  }
  return {open,apply};
})();

InputProfiles.layouts=()=>{
  if($('#window-layouts'))return;
  const {body}=WorkspaceSupport.dialog('window-layouts','Window manager');
  body.append(highhElement('p',{text:nat?'Allow Accessibility in System Settings, then open the floating controls. Switch to an app to target its focused window. Save apps under the same desk name to restore them together. Closing the controls stops edge snapping.':'Window controls require the macOS application and Accessibility permission.'}));
  if(nat)body.append(highhButton('Open floating controls',()=>post({type:'windowLayouts'})),highhButton('Configure keyboard shortcuts',()=>InputProfiles.open()));
};
