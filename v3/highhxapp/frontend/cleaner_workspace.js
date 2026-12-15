/* Owner-only controls inside the existing disk workspace. */
class CleanerWorkspace {
  constructor(disk,host){
    this.disk=disk;
    this.host=host;
    this.active='';
    this.content=highhElement('section',{className:'hh-cleaner-content'});
    this.nav=highhElement('div',{className:'project-toolbar'});
    this.host.append(this.nav,this.content);
    this.tab('Storage',()=>this.storage());
    this.tab('Uninstall',()=>this.applications('apps'));
    this.tab('Startup & login',()=>this.applications('login'));
    this.tab('Running apps',()=>this.applications('running'));
    this.tab('Background tools',()=>this.applications('tools'));
    this.tab('Trash & schedules',()=>this.history());
    this.storage();
  }
  api(action,fields={}){return api('/api/cleaner',{action,...fields});}
  tab(title,render){
    const button=highhButton(title,()=>{
      this.active=title;
      for(const item of this.nav.children)item.setAttribute('aria-pressed',item===button);
      this.content.replaceChildren();
      render();
    },{pressed:!this.nav.childElementCount});
    this.nav.append(button);
  }
  storage(){
    const shortcuts=highhElement('div',{className:'project-toolbar'});
    for(const [name,path] of Object.entries(this.disk.locations)){
      shortcuts.append(highhButton(name,()=>{this.disk.path.value=path;this.disk.run.focus();}));
    }
    const volumes=highhElement('div',{className:'hh-disk-list',attrs:{'aria-label':'Storage volumes'}});
    volumes.textContent='Reading disk capacity…';
    this.api('volumes').then(rows=>{
      volumes.replaceChildren(...rows.map(row=>highhElement('div',{className:'hh-disk-row',children:[
        highhElement('strong',{text:row.name}),
        highhElement('span',{text:sizeStr(row.used)+' used · '+sizeStr(row.free)+' available'}),
        highhButton(row.name==='Home volume'?'Analyze home folder':'Analyze volume',()=>{
          this.disk.path.value=row.path;this.disk.scan();
        }),
        highhElement('meter',{attrs:{min:0,max:row.total,value:row.used,'aria-label':row.name+' used'}})
      ]})));
      if(!rows.length)volumes.textContent='No accessible storage volumes.';
    }).catch(error=>volumes.textContent=error.message);
    this.content.append(volumes,shortcuts,highhElement('small',{text:'Select a location and scan. Cleanup requires individual approval. Temporary files must be at least 24 hours old.'}));
  }
  applications(mode){
    const query=highhElement('input',{attrs:{type:'search',placeholder:'Filter applications','aria-label':'Filter applications'}});
    const status=highhElement('p',{attrs:{role:'status'}});
    const list=highhElement('div',{className:'hh-disk-list'});
    const detail=highhElement('section',{className:'hh-app-review'});
    const rows=highhElement('div',{className:'project-toolbar'});
    const login=mode==='login',tools=mode==='tools',running=mode==='running'||tools;
    const refresh=highhButton('Refresh',()=>load());
    const help=highhElement('p',{text:login?
      'Read and change conventional Login Items with System Events. macOS may request Automation permission. Manage protected helpers in System Settings.':
      tools?'Shows your noninteractive tools in ~/bin, ~/.local/bin, /usr/local and /opt/homebrew. Stop sends SIGTERM. Save pending work first.':
      running?'Only installed third-party applications are listed. Quit requests are graceful and can be declined by the app.':
      'Review a third-party app in Applications. Uninstall moves only its bundle to Trash. Matching data may be shared with other apps.'});
    rows.append(query,refresh);
    let apps=[],logins=null,version=0;
    const identify=app=>({path:app.path,stamp:app.stamp});
    const perform=async(button,work)=>{
      button.disabled=true;status.textContent='Waiting for macOS…';
      try{await work();}
      catch(error){status.textContent=error.message;}
      finally{button.disabled=false;}
    };
    const manage=async(app,operation,label,warning,button)=>{
      if(!await confirmBox(warning+'\n'+app.path,label,true))return;
      await perform(button,async()=>{
        await this.api(operation,{...identify(app),token:app.token,confirm:true});
        if(!list.isConnected)return;
        if(operation==='quit'||operation==='stop-tool'){
          status.textContent='Quit requested. Save any pending changes in the app and refresh to check its status.';
          return;
        }
        await load();
        if(operation==='uninstall')status.textContent='Bundle moved to Trash. Restore from Trash & schedules. Application data was retained.';
      });
    };
    const review=async(app,button)=>{
      const current=++version;
      detail.replaceChildren();
      await perform(button,async()=>{
        const matches=await this.api('review-app',identify(app));
        if(version!==current)return;
        status.textContent=app.identifier+' · '+app.version;
        const uninstall=highhButton('Move app to Trash…',event=>manage(app,'uninstall','Uninstall',
          'Move this application bundle and everything inside it to Trash? Quit it first. Separate support files will stay in place.',event.currentTarget));
        detail.replaceChildren(highhElement('h3',{text:app.path}),uninstall,
          highhElement('strong',{text:matches.length+' possible leftovers'}),
          highhElement('small',{text:'Matches use the bundle identifier or exact app name. Check ownership before removing any data.'}));
        for(const match of matches){
          const row=highhElement('div',{className:'hh-disk-row',children:[
            highhElement('span',{text:match.path}),
            highhButton('Reveal',event=>perform(event.currentTarget,async()=>{
              await this.api('reveal-leftover',{...identify(app),item:match.path});
              status.textContent='Revealed in Finder.';
            }))]});
          if(match.scan)row.append(highhButton('Scan',()=>{
            this.disk.path.value=match.path;this.disk.scan();
          }));
          detail.append(row);
        }
        detail.scrollIntoView({block:'nearest'});
      });
    };
    const render=()=>{
      const term=query.value.trim().toLowerCase();
      const found=apps.filter(app=>(app.name+' '+app.path+' '+(app.pid||'')).toLowerCase().includes(term));
      list.replaceChildren();
      for(const app of found){
        const enabled=logins?.includes(app.path);
        const action=tools?highhButton('Request stop…',event=>manage(app,'stop-tool','Request stop',
          'Send SIGTERM to PID '+app.pid+'? Unsaved changes could be lost.',event.currentTarget)):
          running?highhButton('Request quit…',event=>manage(app,'quit','Request quit',
          'Ask '+app.name+' (PID '+app.pid+') to quit? Save your work first.',event.currentTarget)):
          login?highhButton(enabled?'Remove from login…':'Start at login…',event=>manage(app,enabled?'login-remove':'login-add',
            enabled?'Remove':'Add',enabled?'Remove this app from Login Items?':'Launch this app each time you sign in?',event.currentTarget)):
          highhButton('Review',event=>review(app,event.currentTarget));
        if(login&&!logins)action.disabled=true;
        list.append(highhElement('div',{className:'hh-disk-row',children:[
          highhElement('span',{text:app.name}),
          highhElement('small',{text:running?(app.background?'Background':'Regular')+' · PID '+app.pid:
            login?(logins?(enabled?'At login':'Off'):'Unread'):app.version}),action]}));
      }
      if(!found.length)list.append(highhElement('p',{text:'No matching third-party applications.'}));
      if(login&&logins){
        for(const path of logins.filter(path=>!apps.some(app=>app.path===path)&&path.toLowerCase().includes(term))){
          list.append(highhElement('small',{text:path+' · Manage in System Settings'}));
        }
      }
    };
    const load=async()=>{
      ++version;detail.replaceChildren();list.replaceChildren();refresh.disabled=true;
      status.textContent='Reading applications…';
      try{
        apps=await this.api(running?mode:'apps');
        if(login)logins=await this.api('login-list');
        status.textContent=apps.length+' eligible applications.';
        render();
      }catch(error){
        apps=[];logins=null;list.replaceChildren();
        status.textContent=error.message;
      }finally{refresh.disabled=false;}
    };
    query.oninput=render;
    this.content.replaceChildren(help,rows,status,list,detail);
    if(login){
      refresh.textContent='Read Login Items';
      rows.append(highhButton('Open Login Items settings',event=>perform(event.currentTarget,async()=>{
        await this.api('login-settings');status.textContent='Check Login Items in System Settings.';
      })));
    }else load();
  }
  async history(){
    const box=highhElement('div',{className:'hh-disk-list'});
    const status=highhElement('p',{text:'Loading cleanup records…',attrs:{role:'status'}});
    this.content.replaceChildren(highhElement('div',{className:'project-toolbar',children:[
      highhButton('Refresh',()=>this.history()),
      highhButton('Open Finder Trash',async()=>{try{await this.api('open-trash');}catch(error){status.textContent=error.message;}})
    ]}),status,box);
    try{
      const rows=await this.api('history');
      status.textContent=rows.length?'Scheduled moves run while HIGHHXAPP is open or on the next launch. Restore requires Trash access. Finder can also Put Back items.':'No cleanup records yet.';
      for(const row of rows){
        const action=row.state==='scheduled'?'cancel':row.state==='trashed'?'restore':'';
        const title=action==='cancel'?'Cancel schedule':'Restore';
        const entry=highhElement('div',{className:'hh-disk-row',children:[
          highhElement('span',{text:row.original}),
          highhElement('small',{text:row.state+' · '+new Date(1000*(row.state==='scheduled'?row.due:row.updated)).toLocaleString()+' '+row.message})
        ]});
        if(action)entry.append(highhButton(title,async event=>{
          const button=event.currentTarget;
          if(!await confirmBox(title+' for '+row.original+'?',title))return;
          button.disabled=true;
          try{await this.api(action,{id:row.id,confirm:true});if(box.isConnected)this.history();}
          catch(error){status.textContent=error.message;button.disabled=false;}
        }));
        box.append(entry);
      }
    }catch(error){status.textContent=error.message;}
  }
  review(id,report){
    const box=highhElement('details',{className:'hh-cleaner-review'});
    const term=highhElement('input',{attrs:{type:'search',placeholder:'Filter by path','aria-label':'Filter cleanup files'}});
    const days=highhElement('select',{attrs:{'aria-label':'Minimum file age'}});
    for(const n of [0,1,7,30,90,180])days.add(new Option(n?n+' days or older':'Any age',n));
    const list=highhElement('div',{className:'hh-disk-list'});
    const status=highhElement('p',{attrs:{role:'status'}});
    const estimate=highhElement('output');
    const when=highhElement('input',{attrs:{type:'datetime-local','aria-label':'Schedule cleanup in local time'}});
    const selected=new Map();
    let offset=0,request=0,busy=false,timer;
    const back=highhButton('Previous',()=>load(offset-50));
    const next=highhButton('Next',()=>load(offset+50));
    const run=highhButton('Review selection',async()=>{
      const due=when.value?when.valueAsNumber&&new Date(when.value).getTime()/1000:null;
      if(when.validity.badInput||due!==null&&!(due>Date.now()/1000)){
        status.textContent='Choose a future time or clear the schedule.';return;
      }
      const paths=[...selected.keys()];
      const timing=due?' on '+new Date(due*1000).toLocaleString()+' or when the app next opens':' now';
      const message='Move these files to Trash'+timing+'? Close apps using them first. '+estimate.textContent+'\n'+
        paths.map(path=>report.root+'/'+path).join('\n');
      if(!await confirmBox(message,due?'Schedule move':'Move to Trash',true))return;
      busy=true;update();status.textContent=due?'Saving schedule…':'Moving reviewed files…';
      try{
        const {results}=await this.api('submit',{id,paths,due,confirm:true});
        const failed=results.filter(row=>!row.ok);
        selected.clear();list.querySelectorAll('input').forEach(input=>input.checked=false);
        status.textContent=(results.length-failed.length)+(due?' scheduled.':' moved. Rescan to update sizes.')+
          failed.map(row=>' '+row.path+' · '+row.error).join('');
      }catch(error){status.textContent=error.message;}
      finally{busy=false;update();}
    });
    const update=()=>{
      const bytes=[...selected.values()].reduce((a,b)=>a+b,0);
      estimate.textContent=selected.size+' selected · up to '+sizeStr(bytes)+' after emptying Trash.';
      run.disabled=!selected.size||busy;
      for(const node of [term,days,when,...list.querySelectorAll('input')])node.disabled=busy;
    };
    const load=async start=>{
      if(busy)return;
      const version=++request;
      back.disabled=next.disabled=true;status.textContent='Loading files…';
      try{
        const page=await this.api('page',{id,offset:start,query:term.value,days:+days.value});
        if(request!==version)return;
        offset=start;
        list.replaceChildren();
        for(const item of page.items){
          const check=highhElement('input',{attrs:{type:'checkbox'}});
          check.checked=selected.has(item.path);
          check.onchange=()=>{
            if(check.checked&&selected.size>=50){
              check.checked=false;status.textContent='Review at most 50 files at once.';return;
            }
            if(check.checked)selected.set(item.path,item.size);else selected.delete(item.path);
            update();
          };
          list.append(highhElement('label',{className:'hh-disk-row',children:[
            highhElement('span',{children:[check,document.createTextNode(' '+item.path)]}),
            highhElement('small',{text:new Date(item.modified*1000).toLocaleDateString()}),
            highhElement('strong',{text:sizeStr(item.size)})]}));
        }
        status.textContent=page.total?(start+1)+'–'+(start+page.items.length)+' of '+page.total:'No matching files.';
        back.disabled=start===0;next.disabled=start+page.items.length>=page.total;
        update();
      }catch(error){status.textContent=error.message;}
    };
    term.oninput=days.onchange=()=>{clearTimeout(timer);timer=setTimeout(()=>load(0),200);};
    box.append(highhElement('summary',{text:'Review all scanned files for cleanup'}),
      highhElement('div',{className:'project-toolbar',children:[term,days,back,next]}),status,list,
      highhElement('div',{className:'project-toolbar',children:[estimate,
        highhElement('label',{text:'Optional schedule ',children:[when]}),run]}),
      highhElement('small',{text:'Schedules use local time and run while the app is open or on next launch. Review or cancel under Trash & schedules.'}));
    box.ontoggle=()=>{if(box.open)load(0);};
    update();
    return box;
  }
}
