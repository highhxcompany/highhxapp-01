const LanguageEditor = {
  sessions:new Map(),
  commandGroup(language){return language.command[0];},
  key(root,language){return root+'\0'+this.commandGroup(language);},
  language(tab){
    if(!tab||tab.kind!=='file')return null;
    return this.languages?.find(item=>item.extensions.includes(ideExt(tab.path).toLowerCase()));
  },
  session(tab){
    const language=this.language(tab);
    return language&&this.sessions.get(this.key(ide.root,language));
  },
  request(root,language,action,fields={}){
    return api('/api/language_workspace',{root,language:language.key,action,...fields});
  },
  position(view,offset){
    const line=view.state.doc.lineAt(offset);
    return {line:line.number-1,character:offset-line.from};
  },
  offset(doc,position){
    if(!Number.isInteger(position?.line)||!Number.isInteger(position?.character)||position.line<0||position.character<0||position.line>=doc.lines){
      throw new Error('Language server returned a position outside the document.');
    }
    const line=doc.line(position.line+1);
    if(position.character>line.length)throw new Error('Language server returned a column outside the document.');
    return line.from+position.character;
  },
  schedule(tab,saved=false){
    const session=this.session(tab);
    if(!session)return;
    clearTimeout(tab.lspTimer);
    tab.lspSaved ||= saved;
    tab.lspTimer=setTimeout(async()=>{
      if(this.session(tab)!==session||!ide.tabs.includes(tab))return;
      const text=tabText(tab),path=tab.path,wasSaved=Boolean(tab.lspSaved);
      tab.lspSaved=false;
      try{
        await this.request(session.root,this.language(tab),'sync',{path,text,saved:wasSaved});
        this.poll(tab,session,text,Boolean(session.capabilities.diagnosticProvider),2);
      }catch(error){if(session.lastError!==error.message){session.lastError=error.message;toast(error.message,4500);}}
    },300);
  },
  async poll(tab,session,text,pull,count){
    if(this.session(tab)!==session||!ide.tabs.includes(tab)||tabText(tab)!==text)return;
    try{
      const result=await this.request(session.root,this.language(tab),'diagnostics',{path:tab.path,text,pull});
      if(tabText(tab)!==text||this.session(tab)!==session)return;
      tab.lspDiagnostics=result.items;
      ideProblemsUpdate();
      if(!pull&&count>0)setTimeout(()=>this.poll(tab,session,text,false,count-1),700);
    }catch(error){
      if(session.lastError!==error.message){session.lastError=error.message;toast(error.message,4000);}
    }
  },
  close(tab,path=tab.path){
    clearTimeout(tab.lspTimer);
    const session=this.session(tab);
    if(session)this.request(session.root,this.language(tab),'close',{path}).catch(error=>{
      if(session.lastError!==error.message){session.lastError=error.message;toast(error.message);}
    });
  },
  diagnostics(pane){
    const tab=pane.t;
    if(!this.session(tab)||!tab.lspDiagnostics)return [];
    return tab.lspDiagnostics.flatMap(issue=>{
      const start=issue.range?.start;
      if(!start||start.line>=pane.view.state.doc.lines)return [];
      try{
        const from=this.offset(pane.view.state.doc,start);
        return [{t:tab,line:start.line+1,col:start.character+1,from,
          to:this.offset(pane.view.state.doc,issue.range.end),
          sev:issue.severity===1?'error':'warning',msg:issue.message}];
      }catch{return [];}
    });
  },
  changes(doc,edits){
    if(!Array.isArray(edits)||edits.length>10000)throw new Error('Invalid or oversized language server edit.');
    const changes=edits.map(edit=>({from:this.offset(doc,edit.range.start),to:this.offset(doc,edit.range.end),insert:edit.newText}));
    changes.sort((a,b)=>a.from-b.from||a.to-b.to);
    for(const [index,change] of changes.entries()){
      if(change.to<change.from||typeof change.insert!=='string'||(index&&changes[index-1].to>change.from)){
        throw new Error('Language server returned overlapping or invalid edits.');
      }
    }
    return changes;
  },
  apply(view,edits,snapshot){
    if(view.state.doc.toString()!==snapshot)throw new Error('The document changed. Request fresh edits.');
    const changes=this.changes(view.state.doc,edits);
    if(changes.length)view.dispatch({changes});
  },
  async applyWorkspace(session,language,edit,verifyCurrent){
    const documents=new Map(Object.entries(edit.changes||{}));
    for(const change of edit.documentChanges||[]){
      if(change.kind||!change.textDocument)throw new Error('This action includes file creation, renaming, or deletion. Save its text changes separately.');
      if(documents.has(change.textDocument.uri))throw new Error('The server returned duplicate workspace edits.');
      documents.set(change.textDocument.uri,change.edits);
    }
    if(!documents.size)return;
    if(documents.size>40)throw new Error('Workspace edit exceeds the 40-document limit.');
    const prepared=[];
    for(const [uri,edits] of documents){
      const {path}=await this.request(session.root,language,'location',{uri});
      const tab=ide.tabs.find(item=>item.kind==='file'&&item.path===path);
      const text=tab?tabText(tab):(await api('/api/fs_read',{path})).text;
      const state=tab?.state||CM.make(text,path);
      prepared.push({path,text,changes:this.changes(state.doc,edits)});
    }
    if(!await confirmBox('Apply language server edits to '+prepared.length+' document(s) in the code editor?', 'Apply edits'))return;
    if(!verifyCurrent())throw new Error('The original document changed. Request this action again.');
    for(const target of prepared){
      const tab=ide.tabs.find(item=>item.kind==='file'&&item.path===target.path);
      const actual=tab?tabText(tab):(await api('/api/fs_read',{path:target.path})).text;
      if(actual!==target.text)throw new Error('A document changed. Request the workspace edit again.');
    }
    for(const target of prepared){
      await ideOpenFile(target.path);
      const pane=curPane();
      if(pane?.t?.path!==target.path||!pane.view||tabText(pane.t)!==target.text)throw new Error('Could not access an edited file: '+target.path);
      pane.view.dispatch({changes:target.changes});
    }
  }
};

function languageMarkup(value){
  if(typeof value==='string')return value;
  if(Array.isArray(value))return value.map(languageMarkup).filter(Boolean).join('\n\n');
  return value?.value||'';
}

function languagePositions(result){
  return (Array.isArray(result)?result:result?[result]:[]).map(item=>({
    uri:item.targetUri||item.uri||item.location?.uri,range:item.targetSelectionRange||item.range||item.location?.range,
    name:item.name
  })).filter(location=>location.uri);
}

async function jumpLanguage(session,language,location){
  const {path}=await LanguageEditor.request(session.root,language,'location',{uri:location.uri});
  await ideOpenFile(path);
  const pane=curPane();
  if(!pane?.view||pane.t.path!==path||!location.range)return;
  const position=LanguageEditor.offset(pane.view.state.doc,location.range.start);
  pane.view.dispatch({selection:{anchor:position},scrollIntoView:true});
  pane.view.focus();
}

function languageTokenPreview(text,result){
  const output=projectNode('pre',null,'lsp-semantic');
  const lines=text.split('\n');
  const tokens=new Map();
  let line=0,col=0;
  for(let index=0;index+4<result.data.length&&index<25000;index+=5){
    const [row,delta,length,type]=result.data.slice(index,index+4);
    if(![row,delta,length,type].every(value=>Number.isInteger(value)&&value>=0))continue;
    line+=row;col=row?delta:col+delta;
    if(!tokens.has(line))tokens.set(line,[]);
    tokens.get(line).push({col,length,type:result.legend.tokenTypes[type]});
  }
  for(const [index,line] of lines.slice(0,2000).entries()){
    let offset=0;
    for(const token of tokens.get(index)||[]){
      if(token.col<offset||token.col+token.length>line.length)continue;
      output.append(document.createTextNode(line.slice(offset,token.col)));
      const span=projectNode('span',line.slice(token.col,token.col+token.length));
      span.dataset.token=(token.type||'').replace(/[^A-Za-z]/g,'');output.append(span);
      offset=token.col+token.length;
    }
    output.append(document.createTextNode(line.slice(offset)+'\n'));
  }
  return output;
}
