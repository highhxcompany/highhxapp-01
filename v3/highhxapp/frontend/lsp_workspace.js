const LANGUAGE_TOOLS=[
  ['completion','Complete at cursor','completionProvider'],['hover','Hover information','hoverProvider'],
  ['signature','Signature help','signatureHelpProvider'],['definition','Go to definition','definitionProvider'],
  ['declaration','Go to declaration','declarationProvider'],['implementation','Go to implementation','implementationProvider'],
  ['references','Find references','referencesProvider'],['outline','Document symbols','documentSymbolProvider'],
  ['symbols','Workspace symbols','workspaceSymbolProvider'],['rename','Rename symbol','renameProvider'],
  ['actions','Code actions','codeActionProvider'],['format','Format document','documentFormattingProvider'],
  ['semantic','Semantic token preview','semanticTokensProvider']
];

class LanguageWorkbench {
  constructor(dialog){
    this.dialog=dialog;this.root=ide.root;this.tab=curTab();this.editor=curPane()?.view;
    this.language=null;this.busy=false;this.forms=new ProjectEditor(this);
  }
  find(name){return this.dialog.querySelector('[data-'+name+']');}
  async work(action){
    if(this.busy)return;
    this.busy=true;this.update();
    try{await action();}
    catch(error){this.find('status').textContent=error.message;}
    finally{this.busy=false;this.update();}
  }
  async detect(){
    if(!this.root){
      this.find('status').textContent='Open a code project to use language tools.';
      return;
    }
    const options=await api('/api/language_workspace',{root:this.root,action:'discover'});
    LanguageEditor.languages=options;
    const select=this.find('languages');
    select.replaceChildren(new Option('Choose a language',''),...options.map(item=>new Option(item.name+(item.installed?' · installed':''),item.key)));
    select.value=LanguageEditor.language(this.tab)?.key||'';
    this.switch();
  }
  get key(){return this.language&&LanguageEditor.key(this.root,this.language);}
  get active(){return this.key&&LanguageEditor.sessions.get(this.key);}
  settingsKey(){return 'lsp-command:'+this.root+':'+this.language.key;}
  request(action,data={}){return LanguageEditor.request(this.root,this.language,action,data);}
  switch(){
    this.language=LanguageEditor.languages?.find(item=>item.key===this.find('languages').value)||null;
    const lang=this.language;
    this.find('result').replaceChildren();this.find('install').textContent=lang?lang.install:'';
    this.find('command').value=lang?JSON.stringify(store.get(this.settingsKey(),lang.command)):'';
    this.find('status').textContent=lang?(this.active?'Language server is running.':lang.installed?'Ready to start.':'Install a language server or configure a local executable.'):'Choose a language.';
    this.update();
  }
  update(){
    const lang=this.language,session=this.active;
    for(const name of ['start','restart','stop','save-command'])this.find(name).disabled=this.busy||!lang||(name==='stop'&&!session);
    const actions=this.find('tools');
    actions.replaceChildren();
    const editorLanguage=LanguageEditor.language(this.tab);
    for(const [action,label,feature] of LANGUAGE_TOOLS){
      if(!session?.capabilities[feature]||(action==='semantic'&&!session.capabilities[feature].full))continue;
      if(action!=='symbols'&&(!this.editor||editorLanguage?.key!==lang.key))continue;
      const button=projectButton(label,()=>this.work(()=>this.feature(action)));
      button.disabled=this.busy;actions.append(button);
    }
    if(session){
      const diagnostics=projectButton('Diagnostics',()=>this.work(()=>this.diagnostics()));
      diagnostics.disabled=this.busy||!this.editor||editorLanguage?.key!==lang.key;actions.append(diagnostics);
    }
  }
  saveCommand(){
    const command=JSON.parse(this.find('command').value);
    if(!Array.isArray(command)||command.some(arg=>typeof arg!=='string'||!arg)||!command.length)throw new Error('Use an array of executable and argument strings.');
    store.set(this.settingsKey(),command);
    this.find('status').textContent='Command saved for this project.';
    return command;
  }
  async start(action){
    const command=this.saveCommand();
    this.find('status').textContent='Initializing language server…';
    try{
      const capabilities=await this.request(action,{command});
      LanguageEditor.sessions.set(this.key,{root:this.root,capabilities});
      for(const tab of ide.tabs)if(LanguageEditor.session(tab)===this.active)LanguageEditor.schedule(tab);
      this.find('status').textContent='Language server initialized.';
    }catch(error){
      if(action==='restart')LanguageEditor.sessions.delete(this.key);
      throw error;
    }
  }
  async stop(){
    await this.request('stop');
    LanguageEditor.sessions.delete(this.key);
    this.find('status').textContent='Language server stopped.';this.find('result').replaceChildren();
    ideProblemsUpdate();
  }
  async diagnostics(){
    const {editor,tab}=this;
    const result=await this.request('diagnostics',{path:tab.path,text:editor.state.doc.toString(),pull:Boolean(this.active.capabilities.diagnosticProvider)});
    tab.lspDiagnostics=result.items;ideProblemsUpdate();
    const nodes=result.items.map(issue=>projectButton(`${issue.range.start.line+1}:${issue.range.start.character+1} · ${issue.message}`,()=>{
      const index=LanguageEditor.offset(editor.state.doc,issue.range.start);
      this.dialog.close();editor.dispatch({selection:{anchor:index},scrollIntoView:true});editor.focus();
    }));
    this.show('Diagnostics',nodes);
  }
  show(title,nodes){
    const result=this.find('result');
    result.replaceChildren(projectNode('h3',title),...(nodes.length?nodes:[projectNode('p','No results.')]));
    this.find('status').textContent='';
  }
  async locations(title,symbols){
    const session=this.active,lang=this.language;
    const items=symbols.slice(0,250).map(symbol=>{
      const path=decodeURI(symbol.uri).split('/').pop();
      const label=(symbol.name?symbol.name+' · ':'')+path+(symbol.range?' · line '+(symbol.range.start.line+1):'');
      return projectButton(label,()=>this.work(async()=>{await jumpLanguage(session,lang,symbol);this.dialog.close();}));
    });
    this.show(title,items);
  }
  async feature(action){
    const {editor,tab}=this;
    const doc=editor?.state.doc,snapshot=doc?.toString();
    const selection=editor?.state.selection.main;
    const field=doc?{path:tab.path,text:snapshot,position:LanguageEditor.position(editor,selection.head)}:{};
    const current=()=>!editor||editor.state.doc.toString()===snapshot;
    if(action==='symbols'){
      const query=this.find('query').value.trim();
      return this.locations('Workspace symbols',languagePositions(await this.request(action,{query})));
    }
    if(action==='rename'){
      const name=await promptBox('New symbol name','','Rename');
      if(!name)return;
      field.newName=name.trim();if(!field.newName)return;
    }
    if(action==='actions'){
      field.range={start:LanguageEditor.position(editor,selection.from),end:LanguageEditor.position(editor,selection.to)};
      field.diagnostics=(tab.lspDiagnostics||[]).filter(item=>item.range.start.line<=field.range.end.line&&item.range.end.line>=field.range.start.line);
    }
    this.find('status').textContent='Requesting language server…';
    const result=await this.request(action,field);
    if(action==='completion'){
      const entries=Array.isArray(result)?result:result?.items||[];
      const buttons=entries.slice(0,180).map(item=>{
        const label=item.label+(item.detail?' · '+item.detail:'');
        const option=projectButton(label,()=>this.work(async()=>{
          if(item.insertTextFormat===2)throw new Error('This completion requires an unsupported snippet format.');
          const defaultStart=doc.sliceString(0,selection.head).match(/[\w$]+$/)?.[0].length||0;
          const main=item.textEdit?{range:item.textEdit.range||item.textEdit.replace,newText:item.textEdit.newText}:
            {range:{start:LanguageEditor.position(editor,selection.head-defaultStart),end:field.position},newText:item.insertText||item.label};
          LanguageEditor.apply(editor,[main,...(item.additionalTextEdits||[])],snapshot);this.dialog.close();editor.focus();
        }));
        if(item.documentation)option.title=languageMarkup(item.documentation).slice(0,800);
        return option;
      });
      return this.show('Completions',buttons);
    }
    if(action==='hover'||action==='signature'){
      const text=action==='hover'?languageMarkup(result?.contents):(result?.signatures||[]).map(item=>item.label+'\n'+languageMarkup(item.documentation)).join('\n\n');
      return this.show(action==='hover'?'Hover information':'Signature help',text?[projectNode('pre',text)]:[]);
    }
    if(action==='outline'){
      const uri='file://'+tab.path.split('/').map(encodeURIComponent).join('/');
      function flatten(items){
        return items.flatMap(item=>[{uri:item.location?.uri||uri,range:item.location?.range||item.selectionRange||item.range,name:item.name},...flatten(item.children||[])]);
      }
      return this.locations('Document symbols',flatten(result||[]));
    }
    if(['definition','declaration','implementation','references'].includes(action)){
      return this.locations(LANGUAGE_TOOLS.find(tool=>tool[0]===action)[1],languagePositions(result));
    }
    if(action==='format'){
      if(result?.length){
        LanguageEditor.apply(editor,result,snapshot);this.dialog.close();editor.focus();
      }else this.show('Document formatting',[]);
      return;
    }
    if(action==='rename'){
      if(result){await LanguageEditor.applyWorkspace(this.active,this.language,result,current);this.dialog.close();}
      else this.show('Rename symbol',[]);
      return;
    }
    if(action==='semantic'){
      return this.show('Semantic token preview',result.data.length?[languageTokenPreview(snapshot,result)]:[]);
    }
    if(action==='actions'){
      const options=(result||[]).slice(0,100).map(item=>{
        const button=projectButton(item.title,()=>this.work(async()=>{
          if(!current())throw new Error('The document changed. Request code actions again.');
          if(item.edit)await LanguageEditor.applyWorkspace(this.active,this.language,item.edit,current);
          const command=typeof item.command==='string'?item:item.command;
          if(command&&await confirmBox('Run the selected language server command?', 'Run')){
            const commandResult=await this.request('command',{command:command.command,arguments:command.arguments||[]});
            if(commandResult?.changes||commandResult?.documentChanges){
              await LanguageEditor.applyWorkspace(this.active,this.language,commandResult,()=>true);
            }
          }
          if(!item.edit&&!command)throw new Error('The server returned an unresolved code action.');
          this.dialog.close();
        }));
        if(item.disabled){button.disabled=true;button.title=item.disabled.reason;}
        return button;
      });
      return this.show('Code actions',options);
    }
  }
}

async function openLanguageWorkspace(initialAction){
  if($('#language-workspace')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('language-workspace',`
    <header class="knowledge-head"><h2>Language tools</h2><button class="btn sm" data-close>Close</button></header>
    <div class="project-toolbar"><label>Language <select data-languages></select></label>
      <button class="btn sm" data-start>Start server</button><button class="btn sm" data-restart>Restart server</button>
      <button class="btn sm" data-stop>Stop server</button></div>
    <details><summary>Server command and installation</summary><p data-install></p>
      <label>Executable and arguments (JSON array) <input data-command spellcheck="false"></label>
      <button class="btn sm" data-save-command>Save command</button></details>
    <label>Workspace symbol filter <input data-query></label>
    <div class="project-toolbar" data-tools></div><p data-status aria-live="polite"></p><div data-result></div>`,'language-dialog');
  const work=new LanguageWorkbench(dialog),frame=dialog.querySelector('.dlg');
  frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','Language tools');
  work.find('close').onclick=dialog.close;
  work.find('languages').onchange=()=>work.switch();
  const actions={start:()=>work.start('start'),restart:()=>work.start('restart'),stop:()=>work.stop(),'save-command':()=>work.saveCommand()};
  for(const [name,handler] of Object.entries(actions))work.find(name).onclick=()=>work.work(handler);
  await work.work(()=>work.detect());
  if(typeof initialAction==='string'&&work.active&&work.editor){
    const exists=LANGUAGE_TOOLS.find(tool=>tool[0]===initialAction);
    if(exists&&work.active.capabilities[exists[2]])await work.work(()=>work.feature(initialAction));
  }
}
