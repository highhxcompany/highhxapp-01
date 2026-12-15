/* Registry metadata is bundled offline. Existing toolbox definitions register through their own catalogue. */
const FeatureCatalog = (() => {
  const base=HIGHH_FEATURE_DATA;
  let extras=[];
  let loading;
  const role=()=>D.role||'owner';
  const visible=entry=>entry.permissions==='reader'||role()==='owner';
  function entries(){return [...base.features,...extras].filter(visible);}
  function get(id){return entries().find(item=>item.id===id);}
  function groups(){return base.groups;}
  function tools(){
    if(role()!=='owner')return Promise.resolve();
    if(!loading){
      synchronize();
      loading=window.HighhToolboxCatalog.load().then(()=>{
        synchronize();
      }).catch(error=>{
        loading=null;
        document.dispatchEvent(new CustomEvent('highhx:registry-error',{detail:error.message}));
      });
    }
    return loading;
  }
  function synchronize(){
    const category={Developer:'development',Text:'knowledge',Business:'freelance',Data:'data',
      Security:'settings',Social:'productivity'};
    extras=window.HighhToolboxCatalog.items().map(tool=>({
      id:'utility-'+tool.id,name:tool.name,description:tool.desc,category:category[tool.cat]||'creative',
      subcategory:tool.cat,icon:tool.cat==='Developer'?'code':'shapes',
      destination:{kind:'toolbox',value:tool.id},permissions:'owner',platform:'desktop',
      dependencies:tool.kind==='file'&&tool.t?.need?.length?['Conversion tools may depend on installed system packages.']:[],
      availability:'available',keywords:[tool.cat,tool.words||''],requirements:[]
    }));
    document.dispatchEvent(new Event('highhx:registry'));
  }
  function search(query,category=''){
    const bindings=store.get('shell-bindings',{});
    const tokens=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return entries().filter(item=>{
      if(category&&item.category!==category)return false;
      const haystack=[bindings[item.id]?.alias,item.name,item.description,item.category,item.subcategory,...(item.utilityAreas||[]),...item.keywords].join(' ').toLowerCase();
      return tokens.every(token=>haystack.includes(token));
    }).sort((a,b)=>{
      if(!tokens.length)return 0;
      const term=tokens.join(' ');
      const exact=Number(bindings[b.id]?.alias===term)-Number(bindings[a.id]?.alias===term);
      return exact||Number(b.name.toLowerCase().startsWith(term))-Number(a.name.toLowerCase().startsWith(term));
    });
  }
  return {entries,get,groups,tools,search};
})();

const WorkspaceRoutes = (() => {
  const calls={
    textExpansion:()=>Expansion.open(),
    openTransfers:()=>openTransfers(),
    openNetworkActivity:()=>openNetworkActivity(),
    openImageStudio:()=>openImageStudio(),
    openAudioStudio:()=>openAudioStudio(),
    windowLayouts:()=>InputProfiles.layouts(),
    menuManager:()=>MenuManager.open(),
    organizeFiles:()=>openOrganizer(),
    macros:()=>new LauncherActions().setup(()=>{}),
    inputProfiles:()=>InputProfiles.open(),
    commandCenter:()=>workspaceShell.openPalette(),
    focusSessions:()=>{
      const plugin=Jot.plugins().find(entry=>entry.id==='pomodoro');
      if(!plugin?.active)throw Error('Enable Pomodoro timer in Plugins to start a focus session.');
      return plugin.def.openFocus();
    },
    switcher:()=>switcher(), newNote:()=>newNote(),openSplitNotes:()=>openSplitNotes(),
    openIde:()=>openIde(),allRecords:()=>openDb('*'),openToolbox:()=>openToolbox(),
    openStorageHealth:()=>openStorageHealth(),openBackgroundQueue:()=>openBackgroundQueue(),
    openSecurityAudit:()=>openSecurityAudit(), collections:()=>openNoteCollections(),
    codeRunner:()=>WorkspaceSupport.runner(),searchIndex:()=>WorkspaceSupport.index(),
    diagnostics:()=>WorkspaceSupport.diagnostics(),mobileSetup:()=>WorkspaceSupport.mobile(), diskInventory:()=>openDiskWorkspace(),
    systemMonitor:()=>openSystemWorkspace(), calculations:()=>openCalculationWorkspace(), clipboardShelf:()=>openClipboardShelf()
  };
  async function ideTool(mode){
    await openIde();
    if(!ide.root){await ideOpenFolder(()=>openIdeTool(mode));return;}
    return openIdeTool(mode);
  }
  async function openIdeTool(mode){
    if(mode==='terminal'){if(!ide.termOn)ideToggleTerm();return;}
    if(mode==='git'){ideMode('git');return;}
    if(mode==='github'){openGitHubWorkspace();return;}
    if(mode==='language'){await openLanguageWorkspace();return;}
    await openWorkspace(mode);
  }
  async function run(item){
    const {kind,value}=item.destination;
    if(kind==='view'){
      await flush();
      if(dirty||cur?.hold)throw new Error('Resolve the pending note change before leaving.');
      if(value==='home')showMain('empty');
      else{workspaceShell.selectCategory('knowledge');workspaceShell.collapse(false);if(cur)showMain('note');$('#q').focus();}
    }else if(kind==='click'||kind.startsWith('note')){
      const activate=()=>{
        if(kind==='note-action'&&value==='aliases')return editNoteAliases();
        const button=kind==='note-plugin'?_btn(value):document.getElementById(value);
        if(kind==='note-plugin'&&!button)throw new Error('Enable '+value+' in Plugin Studio to use this action.');
        if(!button||button.disabled)throw new Error('This tool is unavailable in the current workspace.');
        button.click();
      };
      if(kind.startsWith('note')&&view!=='note'){
        if(cur){
          await openNote(cur.path);
          if(view==='note'){activate();return;}
        }
        switcher({onNote:()=>{try{activate();}catch(error){toast(error.message);}}});
        toast('Choose a note to use '+item.name+'.');
        return;
      }
      activate();
    }else if(kind==='call'){
      if(!calls[value])throw new Error('This tool has no registered action.');
      return calls[value]();
    }else if(kind==='lazy'){
      if(value==='api-websocket')return openWorkspace('api','websocket');
      return openWorkspace(value);
    }else if(kind==='extra')return openExtraWorkspace(value);
    else if(kind==='settings')return openSettings(value);
    else if(kind==='ide')return ideTool(value);
    else if(kind==='toolbox')return openToolbox({tool:value});
    else if(kind==='period')return openPeriodic(value);
    else if(kind==='project')return openProjectWorkspace({view:value});
    else if(kind==='finance')return openFinanceWorkspace({view:value});
    else if(kind==='productivity')return openProductivity(value);
    else if(kind==='crm')return openCRM(value);
    else throw new Error('This tool has no registered route.');
  }
  return {run};
})();
