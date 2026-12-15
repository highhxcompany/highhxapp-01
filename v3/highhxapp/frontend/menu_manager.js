const MenuManager=(()=>{
  const key='status-profiles';
  const widgets=['CPU','RAM','Battery','Network'];
  let profiles=store.get(key,{'*':[]}),timer,previous,revision=0,display=null;
  window.__highhMenuTool=({id})=>workspaceShell.openFeature(id);
  const apply=()=>{
    if(!nat)return;
    const version=++revision;
    post({type:'statusProfiles',profiles});
    clearTimeout(timer);
    const selected=widgets.filter(label=>Object.values(profiles).flat().some(row=>row.id==='meter:'+label));
    if(!selected.length)return;
    async function collect(){
      try{
        const now=await api('/api/menu_readings',{widgets:selected});
        if(version!==revision)return;
        const values={};
        for(const label of selected){
          let text='—';
          if(label==='CPU'&&now.CPU){
            if(previous?.CPU){
              const sum=rows=>rows.reduce(([total,idle],[a,b])=>[total+a,idle+b],[0,0]);
              const [a,b]=sum(now.CPU),[c,d]=sum(previous.CPU);
              if(a>c&&b>=d&&b-d<=a-c)text=Math.round((1-(b-d)/(a-c))*100)+'%';
            }else text='…';
          }
          if(label==='RAM'&&now.RAM?.available!=null)text=sizeStr(now.RAM.available)+' free';
          if(label==='Battery'&&now.Battery)text=now.Battery.percent+'%';
          if(label==='Network'&&now.Network){
            if(previous?.Network&&now.time>previous.time){
              text=now.Network.map((value,i)=>(i?'↑':'↓')+sizeStr(Math.max(0,Math.round((value-previous.Network[i])/(now.time-previous.time))))+'/s').join(' ');
            }else text='…';
          }
          values['meter:'+label]=label+' '+text;
        }
        previous=now;
        post({type:'statusReadings',values});
        if(display?.isConnected)display.textContent=[...Object.values(values),...Object.values(now.errors)].join(' · ');
      }catch(error){if(display?.isConnected)display.textContent=error.message;}
      finally{if(version===revision)timer=setTimeout(collect,15000);}
    }
    collect();
  };
  async function open(){
    if($('#hh-menubar'))return;
    const {body}=WorkspaceSupport.dialog('hh-menubar','Menu bar manager');
    const el=highhElement,button=highhButton;
    const toolbar=(...children)=>el('div',{className:'project-toolbar',children});
    const profile=el('select',{attrs:{'aria-label':'Active app profile'}});
    const filter=el('input',{attrs:{type:'search',placeholder:'Search tools and menu items','aria-label':'Search menu items'}});
    const add=el('select',{attrs:{'aria-label':'Tool or widget'}});
    const rows=el('div',{className:'hh-disk-list'});
    const status=el('p',{attrs:{role:'status'}});
    display=el('p');
    const extras=el('div',{className:'hh-disk-list'});
    let discovered=[];
    function render(){
      rows.replaceChildren();
      const items=profiles[profile.value]||[];
      items.forEach((entry,index)=>{
        const scope=el('select',{attrs:{'aria-label':'Placement for '+entry.title}});
        scope.add(new Option(entry.id.startsWith('meter:')?'Always visible':'Main menu','always'));
        scope.add(new Option('More submenu','more'));scope.value=entry.group;
        scope.onchange=()=>save(items.map((row,i)=>i===index?{...row,group:scope.value}:row));
        const up=button('Earlier',()=>{
          const order=items.slice();
          [order[index-1],order[index]]=[order[index],order[index-1]];save(order);
        });
        up.disabled=!index;
        rows.append(el('div',{className:'hh-disk-row',children:[el('span',{text:entry.title}),scope,
          toolbar(up,button('Remove',()=>save(items.filter((_,i)=>i!==index))))]}));
      });
      if(!items.length)rows.textContent='Default menu only. Add a tool or widget below.';
    }
    function refresh(id){
      profile.replaceChildren(...Object.keys(profiles).map(bundle=>new Option(bundle==='*'?'Default':bundle,bundle)));
      profile.value=id;render();
    }
    function commit(next,id){
      try{store.setRequired(key,next);profiles=next;refresh(id);apply();status.textContent='Profile saved.';display.textContent='';}
      catch(error){status.textContent=error.message;}
    }
    function save(items){commit({...profiles,[profile.value]:items},profile.value);}
    function search(){
      const term=filter.value.toLowerCase();
      const options=[...widgets.map(title=>({name:title,id:'meter:'+title})),...FeatureCatalog.entries()];
      add.replaceChildren(...options.filter(item=>item.name.toLowerCase().includes(term)).map(item=>new Option(item.name,item.id)));
      extras.replaceChildren(...discovered.filter(text=>text.toLowerCase().includes(term)).map(text=>el('p',{text})));
    }
    filter.oninput=search;profile.onchange=render;
    const create=button('App profile',async()=>{
      const id=await promptBox('Bundle identifier, e.g. com.apple.Safari');
      if(!id)return;
      if(!/^[\w.-]+\.[\w.-]+$/.test(id)||Object.hasOwn(profiles,id)){status.textContent='Use a unique bundle identifier.';return;}
      commit({...profiles,[id]:profiles['*'].slice()},id);
    });
    const remove=button('Delete profile',async()=>{
      const id=profile.value;
      if(id==='*'){status.textContent='The default profile is always available.';return;}
      if(!await confirmBox('Delete the profile for '+id+'?','Delete',true))return;
      const next={...profiles};delete next[id];commit(next,'*');
    });
    const insert=button('Add to menu',()=>{
      const items=profiles[profile.value];
      if(!add.value||items.length>=24||items.some(entry=>entry.id===add.value)){
        status.textContent='Choose a new item. Each profile supports up to 24 items.';return;
      }
      save([...items,{id:add.value,title:add.selectedOptions[0].text,group:'always'}]);
    });
    body.append(el('p',{text:nat?'Widgets refresh every 15 seconds when configured. Use ⌘⌥K for menu search. Other apps’ status items are read-only.':'Edit profiles here. Display and discovery require the macOS desktop app.'}),
      toolbar(profile,create,remove),rows,toolbar(filter,add,insert),display,status);
    if(nat){
      window.__highhExtras=result=>{
        discovered=result.items||[];search();
        status.textContent=result.error||discovered.length+' accessible menu items.';
      };
      body.append(toolbar(button('Discover accessible items',()=>{
        status.textContent='Reading menu descriptions…';post({type:'discoverStatusItems'});
      }),button('Review Accessibility',()=>post({type:'inputPermission'}))),extras);
    }
    refresh('*');search();
    await FeatureCatalog.tools();search();
  }
  return {open,apply};
})();
