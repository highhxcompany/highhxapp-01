/* Owns the workspace chrome, tool directory and global command palette. */
class ApplicationShell {
  constructor(){
    this.category='home';
    this.directoryCategory='';
    this.history=[];
    this.position=-1;
    this.replaying=false;
    this.routing=false;
    this.favorites=new Set(store.get('shell-favorites',[]));
    this.pins=new Set(store.get('shell-pins',[]));
    this.recents=store.get('shell-recents',[]);
    this.bindings=store.get('shell-bindings',{});
    this.frequency=store.get('shell-frequency',{});
    this.rail=$('#activity-rail');
    this.context=$('#shell-context');
    this.sidebarHead=$('#shell-sidebar-head');
    this.header=$('#shell-header');
    this.footer=$('#shell-status');
    this.directory=$('#tool-directory');
    this.tabs=$('#shell-tabs');
    this.workspaceTabs=store.get('shell-workspace-tabs',[]);
    this.inspector=$('#shell-inspector');
  }
  start(){
    if(D.role&&D.role!=='owner')return;
    document.documentElement.dataset.shell='true';
    for(const element of [this.rail,this.context,this.sidebarHead,this.header,this.footer])element.hidden=false;
    this.build();
    InputProfiles.apply();
    MacroEngine.arm();
    MenuManager.apply();
    this.selectCategory('home');
    document.documentElement.dataset.shellView=view;
    this.record({type:'view',value:'empty'});
    this.collapse(store.get('shell-sidebar-collapsed',false),false);
    this.updateStatus();
    this.renderTabs();
    this.decorateHome();
    if(view==='empty')renderHome();
    document.addEventListener('highhx:vault',()=>{
      this.updateStatus();
      if(view==='empty')this.renderSidebar();
    });
    document.addEventListener('highhx:view',event=>this.viewChanged(event.detail));
    document.addEventListener('highhx:registry',()=>{
      this.renderSidebar();if(view==='tools')this.renderDirectoryResults();
    });
    document.addEventListener('highhx:registry-error',event=>{
      if(view==='tools'&&this.directoryStatus)this.directoryStatus.textContent='Some file tools could not load. '+event.detail;
    });
    document.addEventListener('keydown',event=>{
      if(event.isComposing||event.getModifierState('AltGraph'))return;
      if((event.metaKey||event.ctrlKey)&&event.altKey&&event.shiftKey&&!event.repeat&&
         event.code==='Key'+store.get('capture-shortcut','')){
        event.preventDefault();event.stopImmediatePropagation();
        const shoot=()=>document.querySelector('#capture-workspace [data-shot]')?.click();
        if($('#capture-workspace'))shoot();else openWorkspace('capture').then(shoot).catch(error=>toast(error.message));
        return;
      }
      if((event.metaKey||event.ctrlKey)&&event.altKey&&!event.shiftKey&&!event.repeat&&/^Digit[0-9]$/.test(event.code)){
        const id=Object.keys(this.bindings).find(key=>this.bindings[key].digit===event.code.slice(-1));
        if(id&&FeatureCatalog.get(id)){
          event.preventDefault();event.stopImmediatePropagation();this.openFeature(id);return;
        }
      }
      if((event.metaKey||event.ctrlKey)&&event.altKey&&!event.shiftKey&&event.code==='KeyK'){
        event.preventDefault();event.stopImmediatePropagation();this.openPalette();
      }
    },true);
    window.addEventListener('online',()=>this.updateStatus());
    window.addEventListener('offline',()=>this.updateStatus());
    document.addEventListener('fullscreenchange',()=>this.fullscreen.setAttribute('aria-pressed',Boolean(document.fullscreenElement)));
  }
  build(){
    this.rail.append(highhButton('Home',()=>this.activateCategory('home'),{icon:'home',iconOnly:true,className:'hh-brand'}));
    const railItems=highhElement('div',{className:'hh-rail-items'});
    for(const item of FeatureCatalog.groups().filter(item=>item.id!=='home')){
      const button=highhButton(item.label,()=>this.activateCategory(item.id),{icon:item.icon,iconOnly:true,className:'hh-rail-button',size:19});
      button.dataset.railCategory=item.id;
      railItems.append(button);
    }
    this.rail.append(railItems,highhButton('All tools',()=>this.openDirectory(),{icon:'grid',iconOnly:true,className:'hh-rail-button'}));
    const heading=highhElement('div',{className:'hh-sidebar-brand',children:[
      highhElement('strong',{text:'HIGHHXAPP'}),highhElement('span',{className:'hh-sidebar-title'})
    ]});
    this.sidebarTitle=heading.lastElementChild;
    this.sidebarHead.append(heading);
    this.back=highhButton('Back',()=>this.move(-1),{icon:'left',iconOnly:true});
    this.forward=highhButton('Forward',()=>this.move(1),{icon:'right',iconOnly:true});
    this.collapseButton=highhButton('Toggle sidebar',()=>this.collapse(!this.collapsed),{icon:'panel',iconOnly:true,pressed:false});
    this.breadcrumb=highhElement('div',{className:'hh-crumb',attrs:{'aria-label':'Current workspace'}});
    this.searchButton=highhButton('Find tools and notes',()=>this.openPalette(),{icon:'search',className:'hh-search-button'});
    this.searchButton.append(highhElement('kbd',{text:navigator.platform.includes('Mac')?'⌘⌥K':'Ctrl Alt K'}));
    const all=highhButton('All tools',()=>this.openDirectory(),{icon:'grid',className:'hh-all-button'});
    this.fullscreen=highhButton('Toggle fullscreen',()=>this.toggleFullscreen(),{icon:'expand',iconOnly:true,pressed:false});
    const controls=highhElement('div',{className:'hh-header-nav',children:[this.back,this.forward,this.collapseButton,this.breadcrumb]});
    this.inspectButton=highhButton('Toggle note inspector',()=>this.toggleInspector(),{icon:'panel',iconOnly:true,pressed:false});
    this.inspectButton.hidden=true;
    controls.append(this.inspectButton);
    this.header.append(controls,this.searchButton,all,this.fullscreen);
    this.inspectorEnabled=store.get('shell-inspector',false);
    const grip=$('#grip');
    grip.tabIndex=0;grip.setAttribute('role','separator');grip.setAttribute('aria-orientation','vertical');
    grip.setAttribute('aria-label','Resize workspace sidebar');
    grip.setAttribute('aria-valuemin','190');grip.setAttribute('aria-valuemax','460');
    grip.setAttribute('aria-valuenow',S.w);
    grip.addEventListener('keydown',event=>{
      if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
      event.preventDefault();S.w=Math.min(460,Math.max(190,S.w+(event.key==='ArrowLeft'?-16:16)));
      store.set('w',S.w);applySettings();grip.setAttribute('aria-valuenow',S.w);
    });
    this.footer.append(highhElement('span',{className:'hh-status-vault'}),highhElement('span',{className:'hh-status-store'}));
    this.footer.lastElementChild.append(highhElement('i',{className:'hh-status-dot'}),highhElement('span'));
  }
  collapse(enabled,persist=true){
    this.collapsed=enabled;
    document.documentElement.dataset.sidebarCollapsed=String(enabled);
    this.collapseButton?.setAttribute('aria-pressed',enabled);
    if(persist)store.set('shell-sidebar-collapsed',enabled);
  }
  async toggleFullscreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(document.fullscreenEnabled)await $('#app').requestFullscreen();
      else if(nat)post({type:'toggleFullscreen'});
      else toast('Fullscreen is unavailable in this window.');
    }catch(error){toast(error.message);}
  }
  updateStatus(){
    if(!this.footer.firstElementChild)return;
    const notes=allNotes();
    this.footer.firstElementChild.textContent=(D.root?.split('/').filter(Boolean).at(-1)||'Current vault')+' · '+notes.length+' '+(notes.length===1?'note':'notes');
    this.footer.lastElementChild.lastElementChild.textContent=navigator.onLine?'Local workspace':'Working offline';
  }
  group(id){return FeatureCatalog.groups().find(item=>item.id===id);}
  selectCategory(id){
    if(!this.group(id))return;
    this.category=id;
    document.documentElement.dataset.shellCategory=id;
    this.sidebarTitle.textContent=this.group(id).label;
    this.breadcrumb.textContent=this.group(id).label;
    for(const button of this.rail.querySelectorAll('[data-rail-category]')){
      if(button.dataset.railCategory===id)button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
    this.renderSidebar();
  }
  activateCategory(id){
    if(id==='home')return this.openFeature('overview');
    this.openDirectory(id);
  }
  renderSidebar(){
    const items=FeatureCatalog.entries(),group=this.group(this.category);
    const entries=this.category==='home'?items.filter(item=>item.quick):items.filter(item=>item.category===this.category&&!item.id.startsWith('utility-'));
    const pinned=items.filter(item=>this.pins.has(item.id));
    const row=item=>highhButton(item.name,()=>this.openFeature(item.id),{icon:item.icon,size:15,className:'hh-side-link'});
    const title=text=>highhElement('p',{className:'hh-section-label',text});
    const children=[title(this.category==='home'?'Quick access':group.label)];
    children.push(...entries.map(row));
    if(pinned.length)children.push(title('Pinned'),...pinned.map(row));
    if(this.category==='home'){
      const latest=this.recents.map(id=>FeatureCatalog.get(id)).filter(Boolean).slice(0,4);
      if(latest.length)children.push(title('Recently used'),...latest.map(row));
      const notes=recents.map(noteBy).filter(Boolean).slice(0,4);
      if(notes.length)children.push(title('Recent notes'),...notes.map(note=>highhButton(note.title,()=>openNote(note.path),{icon:'book',size:15,className:'hh-side-link'})));
    }
    const active=document.activeElement?.dataset.shellItem;
    for(const button of children.filter(node=>node.nodeName==='BUTTON'))
      button.dataset.shellItem=button.textContent;
    this.context.replaceChildren(...children);
    [...this.context.querySelectorAll('button')].find(button=>button.dataset.shellItem===active)?.focus({preventScroll:true});
  }
  record(item){
    if(this.replaying)return;
    const current=this.history[this.position];
    if(current?.type===item.type&&current.value===item.value)return;
    this.history.splice(this.position+1);
    this.history.push(item);
    if(this.history.length>50)this.history.shift();
    this.position=this.history.length-1;
    this.historyControls();
  }
  historyControls(){
    if(!this.back)return;
    this.back.disabled=this.position<1;
    this.forward.disabled=this.position>=this.history.length-1;
  }
  async move(step){
    const next=this.position+step, item=this.history[next];
    if(!item||this.routing)return;
    this.replaying=true;
    try{
      await flush();
      if(dirty||cur?.hold)return;
      const modal=[...document.querySelectorAll('.overlay')].at(-1);
      if(modal){modal.close?.();if(modal.isConnected)return;}
      if(item.type==='note')await openNote(item.value);
      if(item.type==='feature')await this.openFeature(item.value);
      if(item.type==='directory')await this.openDirectory(item.value);
      if(item.type==='view')showMain(item.value);
      this.position=next;
    }finally{this.replaying=false;this.historyControls();}
  }
  viewChanged(detail){
    document.documentElement.dataset.shellView=detail.view;
    const destination={ide:'development',note:'knowledge',db:'data',agenda:'productivity',mail:'freelance',plug:'extensions',trash:'settings'};
    if(detail.view==='empty')this.selectCategory('home');
    else if(destination[detail.view])this.selectCategory(destination[detail.view]);
    this.inspectButton.hidden=detail.view!=='note';
    this.inspector.hidden=!(this.inspectorEnabled&&detail.view==='note');
    this.inspectButton.setAttribute('aria-pressed',!this.inspector.hidden);
    if(detail.view==='note'&&detail.path){
      this.record({type:'note',value:detail.path});
      queueMicrotask(()=>this.updateInspector());
    }
    if(detail.view==='empty')setTimeout(()=>this.decorateHome(),10);
  }
  async openFeature(id){
    if(this.routing)return;
    const item=FeatureCatalog.get(id);if(!item)return;
    this.routing=true;
    try{
      await WorkspaceRoutes.run(item);
      if(!['command-center','macros'].includes(id))MacroEngine.capture({kind:'tool',value:id});
      if(item.id!=='search-notes'&&item.id!=='quick-note'){
        this.recents=[id,...this.recents.filter(key=>key!==id)].slice(0,14);
        store.set('shell-recents',this.recents);
        this.frequency[id]=(this.frequency[id]||0)+1;
        store.set('shell-frequency',this.frequency);
      }
      this.record({type:'feature',value:id});
      this.rememberTab(item);
      this.renderSidebar();
      if(view==='empty')this.decorateHome();
    }catch(error){toast(error.message);}
    finally{this.routing=false;}
  }
  rememberTab(item){
    if(!['lazy','extra','project','ide','productivity','finance','crm'].includes(item.destination.kind))return;
    if(!this.workspaceTabs.includes(item.id))this.workspaceTabs=[...this.workspaceTabs,item.id].slice(-12);
    this.activeTab=item.id;
    store.set('shell-workspace-tabs',this.workspaceTabs);this.renderTabs();
  }
  moveTab(id,at){
    const index=this.workspaceTabs.indexOf(id);
    if(index===-1||at<0||at>=this.workspaceTabs.length||index===at)return;
    this.workspaceTabs.splice(index,1);
    this.workspaceTabs.splice(at,0,id);
    store.set('shell-workspace-tabs',this.workspaceTabs);
    this.renderTabs();
    [...this.tabs.querySelectorAll('.hh-workspace-tab-open')].find(button=>button.dataset.feature===id)?.focus();
  }
  renderTabs(){
    const items=this.workspaceTabs.map(id=>FeatureCatalog.get(id)).filter(Boolean);
    this.tabs.hidden=!items.length;
    this.tabs.replaceChildren(...items.map(item=>{
      const group=highhElement('div',{className:'hh-workspace-tab'});
      group.draggable=true;
      const format='application/x-highhx-workspace-tab';
      group.ondragstart=event=>event.dataTransfer.setData(format,item.id);
      group.ondragover=event=>{if(event.dataTransfer.types.includes(format))event.preventDefault();};
      group.ondrop=event=>{
        if(!event.dataTransfer.types.includes(format))return;
        event.preventDefault();
        const id=event.dataTransfer.getData(format);
        if(!this.workspaceTabs.includes(id)||id===item.id)return;
        this.moveTab(id,this.workspaceTabs.indexOf(item.id));
      };
      const open=highhButton(item.name,()=>this.openFeature(item.id),{icon:item.icon,size:14,className:'hh-workspace-tab-open'});
      open.dataset.feature=item.id;
      open.onkeydown=event=>{
        if(!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
        event.preventDefault();
        this.moveTab(item.id,this.workspaceTabs.indexOf(item.id)+(event.key==='ArrowRight'?1:-1));
      };
      if(this.activeTab===item.id)open.setAttribute('aria-current','page');
      const remove=highhButton('Close '+item.name+' tab',()=>{
        this.workspaceTabs=this.workspaceTabs.filter(key=>key!==item.id);
        store.set('shell-workspace-tabs',this.workspaceTabs);this.renderTabs();
        (this.tabs.querySelector('button')||this.searchButton).focus();
      },{icon:'close',iconOnly:true,size:13,className:'hh-workspace-tab-close'});
      group.append(open,remove);return group;
    }));
  }
  toggleInspector(){
    this.inspectorEnabled=!this.inspectorEnabled;
    store.set('shell-inspector',this.inspectorEnabled);
    this.inspector.hidden=!this.inspectorEnabled||view!=='note';
    this.inspectButton.setAttribute('aria-pressed',!this.inspector.hidden);
    this.updateInspector();
  }
  updateInspector(){
    if(this.inspector.hidden||!cur||view!=='note')return;
    const title=highhElement('header',{className:'hh-inspector-title',children:[
      highhElement('h2',{text:'Note details'}),
      highhButton('Close note inspector',()=>this.toggleInspector(),{icon:'close',iconOnly:true,size:15})
    ]});
    const outline=highhElement('section',{children:[highhElement('h3',{text:'Outline'})]});
    const headings=[...$('#blocks').querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(node=>node.getClientRects().length);
    if(!headings.length)outline.append(highhElement('p',{text:'No headings in this note.'}));
    for(const node of headings.slice(0,100)){
      const button=highhButton(node.textContent,()=>node.scrollIntoView({block:'center'}),{className:'hh-side-link'});
      button.dataset.headingLevel=node.tagName.slice(1);outline.append(button);
    }
    const related=highhElement('section',{children:[highhElement('h3',{text:'Related notes'})]});
    const links=[...$('#links').querySelectorAll('button[data-p]')];
    if(!links.length)related.append(highhElement('p',{text:'No linked notes or mentions.'}));
    for(const link of links.slice(0,50))related.append(highhButton(link.textContent,
      ()=>openNote(link.dataset.p),{icon:'book',size:14,className:'hh-side-link'}));
    this.inspector.replaceChildren(title,outline,related);
  }
  async openDirectory(category=''){
    try{
      await flush();
      if(dirty||cur?.hold){toast('Resolve the pending note change before leaving.');return;}
      this.directoryCategory=category;
      this.directoryFilter='all';
      this.directoryLimit=30;
      this.selectCategory(category||'home');
      showMain('tools');
      this.breadcrumb.textContent=this.group(category)?.label||'All tools';
      this.record({type:'directory',value:category});
      this.renderDirectory();
      FeatureCatalog.tools();
    }catch(error){toast(error.message);}
  }
  renderDirectory(){
    const group=this.group(this.directoryCategory);
    const title=highhElement('header',{className:'hh-directory-heading',children:[
      highhElement('div',{className:'hh-kicker',text:'Tool library'}),
      highhElement('h1',{text:group?.label||'All tools'}),
      highhElement('p',{text:group?.description||'Find and open the tools in your workspace.'})
    ]});
    const controls=highhElement('div',{className:'hh-directory-controls'});
    this.directorySearch=highhElement('input',{attrs:{type:'search',placeholder:'Find a tool…','aria-label':'Filter tools'}});
    const filter=highhElement('select',{attrs:{'aria-label':'Tool category'}});
    filter.add(new Option('All categories',''));
    for(const category of FeatureCatalog.groups())filter.add(new Option(category.label,category.id));
    filter.value=this.directoryCategory;
    const tabs=highhElement('div',{className:'hh-view-tabs',attrs:{'aria-label':'Tool collections'}});
    for(const [key,label] of [['all','All'],['favorites','Favorites'],['pinned','Pinned'],['recent','Recents']]){
      const button=highhButton(label,()=>{
        this.directoryFilter=key;this.directoryLimit=30;
        for(const tab of tabs.children)tab.setAttribute('aria-pressed',tab===button);
        this.renderDirectoryResults();
      },{pressed:key===this.directoryFilter});
      tabs.append(button);
    }
    const input=highhElement('label',{className:'hh-field',children:[highhIcon('search',17),this.directorySearch]});
    const areas=highhElement('select',{attrs:{'aria-label':'Utility category'}});
    areas.add(new Option('All utility categories',''));
    const available=FeatureCatalog.entries().flatMap(entry=>entry.utilityAreas||[]);
    for(const label of [...new Set(available)].sort())areas.add(new Option(label,label));
    areas.hidden=!available.length;
    this.directoryArea=areas;
    controls.append(input,filter,areas,tabs);
    areas.onchange=()=>{
      if(areas.value&&filter.value){
        filter.value='';
        filter.onchange();
      }else{
        this.directoryLimit=30;
        this.renderDirectoryResults();
      }
    };
    filter.onchange=()=>{
      if(filter.value)areas.value='';
      this.directoryCategory=filter.value;this.directoryLimit=30;
      const category=this.group(filter.value);
      title.querySelector('h1').textContent=category?.label||'All tools';
      title.querySelector('p').textContent=category?.description||'Find and open the tools in your workspace.';
      this.selectCategory(filter.value||'home');this.breadcrumb.textContent=category?.label||'All tools';
      this.renderDirectoryResults();
    };
    let timeout;
    this.directorySearch.oninput=()=>{
      clearTimeout(timeout);timeout=setTimeout(()=>{
        this.directoryLimit=30;this.renderDirectoryResults();
      },100);
    };
    this.directoryStatus=highhElement('p',{className:'hh-directory-count',attrs:{role:'status'}});
    this.cards=highhElement('div',{className:'hh-tool-grid'});
    this.directory.replaceChildren(title,controls,this.directoryStatus,this.cards);
    this.renderDirectoryResults();
  }
  renderDirectoryResults(){
    if(!this.cards||!this.cards.isConnected)return;
    let items=FeatureCatalog.search(this.directorySearch.value,this.directoryCategory);
    if(this.directoryArea?.value)items=items.filter(item=>item.utilityAreas?.includes(this.directoryArea.value));
    if(this.directoryFilter==='pinned')items=items.filter(item=>this.pins.has(item.id));
    if(this.directoryFilter==='favorites')items=items.filter(item=>this.favorites.has(item.id));
    if(this.directoryFilter==='recent'){
      const matches=new Map(items.map(item=>[item.id,item]));
      items=this.recents.map(key=>matches.get(key)).filter(Boolean);
    }
    this.directoryStatus.textContent=items.length+' '+(items.length===1?'tool':'tools');
    this.cards.replaceChildren(...items.slice(0,this.directoryLimit).map(item=>this.card(item)));
    if(!items.length)this.cards.append(highhEmpty('No tools match','Try another search or clear your filters.'));
    if(items.length>this.directoryLimit)this.cards.append(highhButton('Show more tools',()=>{
      this.directoryLimit+=30;this.renderDirectoryResults();
    }));
  }
  card(item){
    const card=highhElement('article',{className:'hh-tool-card'});
    const icon=highhElement('span',{className:'hh-card-icon',children:[highhIcon(item.icon,19)]});
    const favorite=highhButton('Favorite '+item.name,()=>this.toggle(this.favorites,'shell-favorites',item.id,favorite),
      {icon:'star',iconOnly:true,pressed:this.favorites.has(item.id),className:'hh-icon-action'});
    const pin=highhButton('Pin '+item.name,()=>this.toggle(this.pins,'shell-pins',item.id,pin),
      {icon:'pin',iconOnly:true,pressed:this.pins.has(item.id),className:'hh-icon-action'});
    const header=highhElement('div',{className:'hh-card-top',children:[icon,favorite,pin]});
    const category=this.group(item.category);
    const open=highhButton('Open '+item.name,()=>this.openFeature(item.id),{icon:'arrow',iconOnly:true,className:'hh-card-open'});
    const foot=highhElement('div',{className:'hh-card-bottom',children:[highhElement('span',{text:category.label}),open]});
    foot.insertBefore(highhButton('Setup for '+item.name,()=>this.configuration(item),
      {icon:'info',iconOnly:true,className:'hh-icon-action'}),open);
    card.append(header,highhElement('h3',{text:item.name}),highhElement('p',{text:item.description}),foot);
    card.addEventListener('dblclick',event=>{if(!event.target.closest('button'))this.openFeature(item.id);});
    return card;
  }
  toggle(set,key,id,button){
    const next=new Set(set);
    if(next.has(id))next.delete(id);else next.add(id);
    store.setRequired(key,[...next]);
    if(next.has(id))set.add(id);else set.delete(id);
    button.setAttribute('aria-pressed',set.has(id));
    if(key==='shell-pins')this.renderSidebar();
    if(['favorites','pinned'].includes(this.directoryFilter)&&!set.has(id))this.renderDirectoryResults();
    if(view==='empty')this.decorateHome();
  }
  configuration(item){
    const popup=overlay('hh-configuration','<div class="hh-palette-heading"><h2></h2><button type="button" data-close>Close</button></div><div class="hh-configuration"></div>','hh-configuration-dialog');
    popup.querySelector('h2').textContent=item.name;
    popup.firstElementChild.setAttribute('aria-label',item.name+' setup');
    popup.querySelector('[data-close]').onclick=popup.close;
    const content=popup.querySelector('.hh-configuration');
    content.append(highhElement('p',{text:item.description}),highhElement('h3',{text:'Setup'}));
    for(const line of item.dependencies)content.append(highhElement('p',{text:line}));
    const alias=highhElement('input',{attrs:{'aria-label':'Search alias',placeholder:'Search alias',maxlength:50}});
    alias.value=this.bindings[item.id]?.alias||'';
    const digit=highhElement('select',{attrs:{'aria-label':'In-app keyboard shortcut'}});
    digit.add(new Option('No shortcut',''));
    for(let i=0;i<=9;i++)digit.add(new Option((navigator.platform.includes('Mac')?'⌘⌥':'Ctrl Alt ')+i,String(i)));
    digit.value=this.bindings[item.id]?.digit||'';
    const feedback=highhElement('p',{attrs:{role:'status'}});
    const save=highhButton('Save shortcuts',()=>{
      const name=alias.value.trim().toLowerCase();
      if(name.startsWith('=')){feedback.textContent='The = prefix is reserved for calculations.';return;}
      for(const [key,value] of Object.entries(this.bindings)){
        if(key!==item.id&&((name&&name===value.alias)||(digit.value&&digit.value===value.digit))){
          feedback.textContent='Already assigned to '+(FeatureCatalog.get(key)?.name||key);return;
        }
      }
      const next={...this.bindings,[item.id]:{alias:name,digit:digit.value}};
      try{store.setRequired('shell-bindings',next);this.bindings=next;feedback.textContent='Saved.';}
      catch(error){feedback.textContent=error.message;}
    });
    content.append(highhElement('h3',{text:'In-app shortcuts'}),alias,digit,save,feedback);
    content.append(highhButton('Open '+item.name,()=>{popup.close();this.openFeature(item.id);},{icon:'arrow'}));
  }
  openPalette(){
    if($('#hh-palette')){$('#hh-palette input').focus();return;}
    const dialog=overlay('hh-palette',
      '<div class="hh-palette-heading"><h2>Find tools and notes</h2><button type="button" data-close aria-label="Close search">Esc</button></div><div class="hh-palette-field"><input type="search" placeholder="Search tools or notes…" aria-label="Search tools or notes" autocomplete="off"></div><div class="hh-palette-results"></div>',
      'hh-palette');
    const field=dialog.querySelector('.hh-palette-field'), input=field.querySelector('input');
    const list=dialog.querySelector('.hh-palette-results');
    field.prepend(highhIcon('search',20));
    const launcher=new LauncherActions();
    const preview=highhElement('div',{className:'hh-launch-preview',attrs:{'aria-live':'polite'}});
    list.after(preview);
    const settings=highhButton('Commands & bookmarks',()=>launcher.setup(refresh));
    const preset=value=>{input.value=value;draw();input.focus();};
    dialog.querySelector('[data-close]').before(highhButton('History',()=>preset('history')),
      highhButton('Favorites',()=>preset('favorites')),settings);
    const help='Try = 15% of 240, file, folder, content, app, clip, snip or bookmark followed by a search term.';
    let results=[],active=0, generation=0,notesTimer,apps;
    input.placeholder='Tools, notes or = calculation';
    const close=()=>{
      clearTimeout(notesTimer);
      document.removeEventListener('highhx:registry',refresh);
      dialog.close();
    };
    const refresh=()=>{if(dialog.isConnected)draw();};
    const originalClose=dialog.close;
    dialog.close=()=>{
      clearTimeout(notesTimer);document.removeEventListener('highhx:registry',refresh);originalClose();
      if(nat)post({type:'launcherEnd'});
    };
    let executing=false;
    const run=async(row,event={})=>{
      if(executing)return;
      if(row.action){
        executing=true;
        const act=event.shiftKey&&row.reveal||event.altKey&&row.copy||row.action;
        try{if(await act()){launcher.track(row);close();}}
        catch(error){preview.textContent=error.message;}
        finally{executing=false;}
        return;
      }
      launcher.track(row);
      if(nat)post({type:'launcherMain'});
      close();
      if(row.note)openNote(row.note.path);
      else this.openFeature(row.item.id);
    };
    const render=()=>{
      if(!dialog.isConnected)return;
      list.replaceChildren(...results.map((row,index)=>{
        const button=highhButton(row.label,event=>run(row,event),{icon:row.action?'arrow':row.note?'book':row.item.icon,className:'hh-result'});
        button.append(highhElement('small',{text:row.hint||(row.note?row.note.folder:this.group(row.item.category).label)}));
        if(index===active)button.dataset.active='true';
        return button;
      }));
      const row=results[active];
      preview.replaceChildren(highhElement('span',{text:row?.preview||row?.item?.description||row?.note?.snippet||row?.note?.path||row?.hint||help}));
      if(row?.key){
        const stars=new Set(store.get('command-stars',[]));
        preview.append(highhButton(stars.has(row.key)?'Unfavorite':'Favorite',()=>{
          if(stars.has(row.key))stars.delete(row.key);else stars.add(row.key);
          store.set('command-stars',[...stars]);draw();
        },{pressed:stars.has(row.key)}));
      }
      if(row?.item?.id==='project-tasks')preview.append(highhButton('Open Planner',()=>{
        if(nat)post({type:'launcherMain'});
        close();
        return openProjectWorkspace({view:'planner'});
      }));
      if(row?.reveal)preview.append(highhButton('Reveal',()=>run(row,{shiftKey:true})),highhButton('Copy path',()=>run(row,{altKey:true})));
      if(!results.length)list.append(highhEmpty('No matches',help));
      list.querySelector('[data-active]')?.scrollIntoView({block:'nearest'});
    };
    const draw=()=>{
      clearTimeout(notesTimer);
      const query=input.value.trim(),request=++generation;
      preview.replaceChildren();
      const scoped=query.match(/^(app|file|folder|content)\s+(.+)$/i);
      if(scoped){
        results=[];active=0;
        list.textContent='Searching Spotlight…';
        notesTimer=setTimeout(async()=>{
          try{
            const rows=await launcher.files(scoped[1].toLowerCase(),scoped[2]);
            if(generation!==request||!dialog.isConnected)return;
            results=rows;render();
          }catch(error){if(generation===request)list.textContent=error.message;}
        },240);
        return;
      }
      if(/^snip\s/i.test(query)&&!launcher.commands.some(item=>item.alias==='snip')){
        results=Expansion.search(query.slice(5));active=0;render();return;
      }
      const local=query?launcher.local(query):[];
      if(['history','favorites'].includes(query.toLowerCase())){
        results=local;
        if(query.toLowerCase()==='favorites')for(const id of this.favorites){
          const item=FeatureCatalog.get(id);
          if(item&&id!=='command-center')results.push({item,label:item.name});
        }
        active=0;render();return;
      }
      if(/^(clip|bookmark)\s/i.test(query)||launcher.commands.some(entry=>query.toLowerCase().split(/\s/)[0]===entry.alias)){
        results=local;active=0;render();return;
      }
      if(query.startsWith('=')){
        results=[];active=0;
        try{
          const value=evaluateCalculationLine(query.slice(1).trim(),new Map(),'deg');
          results.push({label:value,hint:'Copy result',action:async()=>{
            await WorkspacePlatform.clipboard.write(value);return true;
          }});
          render();
        }catch(error){list.replaceChildren(highhElement('p',{text:error.message}));}
        return;
      }
      const items=query?FeatureCatalog.search(query).filter(item=>item.id!=='command-center').slice(0,12):[
        ...new Set([...Object.keys(this.frequency).sort((a,b)=>this.frequency[b]-this.frequency[a]).slice(0,3),
          ...this.recents,...FeatureCatalog.entries().filter(item=>item.quick).map(item=>item.id)])
      ].map(id=>FeatureCatalog.get(id)).filter(item=>item&&item.id!=='command-center').slice(0,9);
      results=[...local,...items.map(item=>({label:item.name,item,hint:this.bindings[item.id]?.alias}))];active=0;render();
      if(query&&(!D.role||D.role==='owner'))notesTimer=setTimeout(async()=>{
        try{
          apps??=api('/api/desktop_apps',{}).catch(error=>{
            if(dialog.isConnected)list.append(highhElement('p',{text:error.message}));
            return [];
          });
          apps.then(entries=>{
            if(request!==generation||!dialog.isConnected)return;
            if(entries.length)input.placeholder='Tools, notes, apps or = calculation';
            for(const app of entries.filter(entry=>entry.name.toLowerCase().includes(query.toLowerCase())).slice(0,6)){
              results.push({label:app.name,hint:'Application',preview:app.path,action:async()=>{
                if(!await confirmBox('Launch '+app.path+'?','Launch'))return false;
                await api('/api/desktop_apps',{launch:app.path,confirmed:true});return true;
              }});
            }
            render();
          });
          const {items}=await api('/api/search?'+new URLSearchParams({q:query}));
          if(request!==generation||!dialog.isConnected)return;
          results.push(...items.filter(note=>!note.attachment).slice(0,5).map(note=>({label:note.title,note})));render();
        }catch(error){
          if(request===generation&&dialog.isConnected)list.append(highhElement('p',{className:'hh-directory-count',text:error.message}));
        }
      },170);
    };
    input.oninput=draw;
    input.onkeydown=event=>{
      if(event.key==='ArrowDown'||event.key==='ArrowUp'){
        if(!results.length)return;
        event.preventDefault();active=(active+(event.key==='ArrowDown'?1:-1)+results.length)%results.length;render();
      }else if(event.key==='Enter'&&results[active]){
        event.preventDefault();run(results[active],event);
      }
    };
    dialog.querySelector('[data-close]').onclick=close;
    document.addEventListener('highhx:registry',refresh);
    draw();FeatureCatalog.tools();input.focus();
  }
  decorateHome(){
    const host=$('#home');
    if(!host||view!=='empty'||!host.querySelector('h1'))return;
    const greeting=host.querySelector('h1');
    if(!host.querySelector('.hh-home-hero')){
      const date=host.querySelector('.hsub'),actions=host.querySelector('.hbtns');
      const hero=highhElement('section',{className:'hh-home-hero'});
      const content=highhElement('div',{className:'hh-hero-content'});
      date.className='hsub hh-kicker';
      actions.removeAttribute('style');
      content.append(date,greeting,actions);
      actions.append(highhButton('All tools',()=>this.openDirectory(),{icon:'grid'}));
      const art=highhElement('div',{className:'hh-hero-art',attrs:{'aria-hidden':'true'},children:[
        highhElement('span'),highhElement('span'),highhElement('span')
      ]});
      hero.append(content,art);host.prepend(hero);
    }
    host.querySelector('.hh-home-launchers')?.remove();
    const items=FeatureCatalog.entries();
    const pinned=[...this.pins,...this.favorites].map(id=>FeatureCatalog.get(id)).filter(Boolean);
    const featured=(pinned.length?[...new Set(pinned)]:['notes','ide','projects','canvas'].map(id=>FeatureCatalog.get(id)).filter(Boolean)).slice(0,4);
    const row=highhElement('div',{className:'hh-quick-grid'});
    for(const item of featured){
      const button=highhButton(item.name,()=>this.openFeature(item.id),{icon:item.icon,className:'hh-launch-tile'});
      button.append(highhIcon('arrow',15));row.append(button);
    }
    const quick=highhElement('section',{className:'hh-home-launchers',children:[
      highhElement('h2',{text:pinned.length?'Pinned and favorite tools':'Open a workspace'}),row
    ]});
    if(items.length)host.querySelector('.hh-home-hero').after(quick);
  }
}

const workspaceShell=new ApplicationShell();
let highhStarted=false;
document.addEventListener('highhx:vault',()=>{
  if(!highhStarted){highhStarted=true;workspaceShell.start();}
});

// Resolve external links only to user-visible registry entries. Never accept action payloads.
window.__distribution=({mode})=>{window.highhxDistribution=mode;};
const ApplicationRoutes={
  aliases:new Map([['settings','preferences'],['notifications','reminder-preferences'],['permissions','security'],
    ['backup','storage'],['restore','storage'],['updates','storage'],['platform','diagnostics']]),
  async open(route){
    if(typeof route!=='string'||!/^[a-z0-9-]{1,80}$/.test(route))throw Error('Invalid application route.');
    if(!highhStarted){document.addEventListener('highhx:vault',()=>window.__highhxRoute({route}),{once:true});return;}
    if(route==='release-notes'){
      if($('#release-notes'))return;
      const {body}=WorkspaceSupport.dialog('release-notes','Release notes');
      body.textContent='Loading…';
      try{const data=await api('/api/release_notes');body.replaceChildren(highhElement('pre',{className:'hh-support-output',text:data.notes}));}
      catch(e){body.textContent=e.message;}
      return;
    }
    if(FeatureCatalog.groups().some(group=>group.id===route)&&!this.aliases.has(route))return workspaceShell.openDirectory(route);
    const id=this.aliases.get(route)||route;
    await FeatureCatalog.tools();
    const item=FeatureCatalog.get(id);
    if(!item)throw Error('This route is unavailable in your workspace.');
    if(!await confirmBox('Open '+item.name+' from an application link?','Open'))return;
    await workspaceShell.openFeature(id);
    if(['updates','backup','restore'].includes(route)){
      await openSettings('Storage & about');
      document.getElementById(route==='updates'?'abUpd':route==='backup'?'bkNow':'bkList')?.scrollIntoView({block:'center'});
    }
  }
};
window.__highhxRoute=({route})=>ApplicationRoutes.open(route).catch(error=>toast(error.message));
