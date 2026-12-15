const ideRepositoryCall=(action,values={})=>api('/api/git_workspace',{root:ide.root,action,...values});
async function gitPairDialog(path,staged=false,commit){
  try{
    const data=await ideRepositoryCall('pair',{path,staged,commit});
    openVersionComparison(data.before,data.after,{title:'Compare Git file',
      left:commit?'Parent commit':staged?'HEAD':'Index',right:commit?'Selected commit':staged?'Index':'Working file'});
  }catch(error){toast(error.message,5000);}
}

async function gitConflictEditor(path,refresh){
  try{
    const version=await ideRepositoryCall('conflict',{path});
    const dialog=overlay('git-conflict-editor',`
      <header class="knowledge-head"><h2>Resolve Git conflict</h2><button class="btn sm" data-close>Close</button></header>
      <div class="git-conflict-sources"></div>
      <label>Resolution<textarea spellcheck="false"></textarea></label>
      <fieldset><legend>Apply changes</legend><label><input type="checkbox" data-stage> Stage this resolution</label></fieldset>
      <button class="btn pri" data-save>Save resolution</button><p data-message aria-live="polite"></p>`,'git-conflict-dialog');
    const editor=dialog.querySelector('textarea'),sources=dialog.querySelector('.git-conflict-sources');
    const filename=projectNode('p',path);sources.before(filename);
    editor.value=version.current;
    for(const [key,label] of [['base','Base'],['ours','Ours'],['theirs','Theirs']]){
      const details=projectNode('details');
      details.append(projectNode('summary',label),projectNode('pre',version[key]||'(no text at this stage)'),
        projectButton('Use '+label.toLowerCase(),()=>{editor.value=version[key];editor.focus();}));
      sources.append(details);
    }
    const data=dialog.querySelector('[data-save]');
    dialog.querySelector('[data-close]').onclick=dialog.close;
    data.onclick=async()=>{
      data.disabled=true;
      try{
        await ideRepositoryCall('resolve',{path,revision:version.revision,text:editor.value,
          stage:dialog.querySelector('[data-stage]').checked});
        dialog.close();await ideGitRefresh();await ideReloadOpen();refresh();
      }catch(error){dialog.querySelector('[data-message]').textContent=error.message;}
      finally{data.disabled=false;}
    };
  }catch(error){toast(error.message,5000);}
}

function openGitWorkspace(start='graph',file=''){
  if($('#git-repository-workspace')||!ide.root||!ide.gst?.repo)return;
  const dialog=overlay('git-repository-workspace',`
    <header class="knowledge-head"><h2>Repository tools</h2><button class="btn sm" data-close>Close</button></header>
    <nav class="project-toolbar" aria-label="Git tools">
      <button class="btn sm" data-git="graph">Commit graph</button><button class="btn sm" data-git="compare">Compare branches</button>
      <button class="btn sm" data-git="history">File history</button><button class="btn sm" data-git="blame">Blame</button>
      <button class="btn sm" data-git="tags">Tags</button><button class="btn sm" data-git="conflicts">Conflicts</button>
      <button class="btn sm" data-git="operations">History operations</button>
    </nav><div data-content class="git-repository-content"></div><p aria-live="polite" data-status></p>`,'git-repository-dialog');
  const frame=dialog.querySelector('.dlg');frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');
  frame.setAttribute('aria-label','Repository tools');
  const content=dialog.querySelector('[data-content]'),status=dialog.querySelector('[data-status]');
  const root=ide.root,call=(action,data={})=>api('/api/git_workspace',{root,action,...data});
  let tab=start,epoch=0,busy=false;
  const active=curTab();
  if(!file&&active?.kind==='file')file=active.path;
  const close=dialog.close;
  dialog.close=()=>{if(!busy)close();};
  dialog.querySelector('[data-close]').onclick=dialog.close;
  const dispatch=async(action,body,label)=>{
    if(busy)return;
    if(!await confirmBox(label,'Run Git command',true))return;
    if(ide.tabs.some(row=>row.kind==='file'&&row.dirty)){status.textContent='Save open files before changing repository history.';return;}
    busy=true;status.textContent='Running '+action.replaceAll('_',' ')+'…';
    try{
      const value=await call(action,{...body,confirmed:true});
      await ideGitRefresh();await ideReloadOpen();await show(tab);status.textContent=value.output?.trim()||'Git command completed.';
    }catch(error){status.textContent=error.message;await ideGitRefresh();}
    finally{busy=false;}
  };
  async function show(name){
    tab=name;const id=++epoch;content.replaceChildren();status.textContent='';
    for(const button of dialog.querySelectorAll('[data-git]'))button.setAttribute('aria-pressed',String(button.dataset.git===tab));
    try{
      if(name==='graph'){
        const result=await call('graph');if(id!==epoch)return;
        content.append(projectNode('pre',result.graph||'No commits yet.','git-command-output'));
      }else if(name==='compare'){
        const branches=(await api('/api/git_branches',{root})).branches;
        if(id!==epoch)return;
        const left=projectNode('select'),right=projectNode('select');
        left.setAttribute('aria-label','Left branch');right.setAttribute('aria-label','Right branch');
        for(const branch of branches){left.add(new Option(branch));right.add(new Option(branch));}
        left.value=ide.gst.branch||branches[0];right.value=branches.find(branch=>branch!==left.value)||left.value;
        const result=projectNode('div');
        content.append(left,right,projectButton('Compare',async()=>{
          try{
            const data=await call('compare',{left:left.value,right:right.value});
            if(id!==epoch)return;
            result.replaceChildren(projectNode('h3','Summary'),projectNode('pre',data.summary||'No file differences.','git-command-output'),
              projectNode('h3','Different commits'),projectNode('pre',data.commits||'Same history.','git-command-output'),
              projectNode('h3','Changed paths'),projectNode('pre',data.changes||'No changed paths.','git-command-output'));
          }catch(error){status.textContent=error.message;}
        }),result);
      }else if(name==='history'||name==='blame'){
        const path=projectNode('input');path.setAttribute('aria-label','Repository file');path.value=file;
        const output=projectNode('div',null,'git-file-records');
        const run=async()=>{
          try{
            file=path.value;const result=await call(name,{path:file});if(id!==epoch)return;
            output.replaceChildren();
            if(name==='history'){
              for(const [commit,author,when,title] of result.items){
                const item=projectNode('div',null,'project-task-row');
                item.append(projectButton(commit.slice(0,10),()=>gitPairDialog(file,false,commit)),
                  projectNode('span',title),projectNode('small',author+' · '+projectTimestamp(when)));
                output.append(item);
              }
            }else{
              for(const line of result.lines){
                const row=projectNode('div',null,'git-blame-row');
                row.title=line.summary||'';
                row.append(projectNode('small',line.line+' · '+line.commit.slice(0,9)+' · '+line.author),
                  projectNode('code',line.text));output.append(row);
              }
            }
            if(!output.childNodes.length)output.append(projectNode('p','No entries for this path.'));
          }catch(error){status.textContent=error.message;}
        };
        content.append(path,projectButton(name==='blame'?'Show blame':'Show file history',run),
          projectButton('Compare working file',()=>gitPairDialog(path.value)),output);
        if(file)run();
      }else if(name==='tags'){
        const result=await call('tags');if(id!==epoch)return;
        content.append(projectButton('Create local tag',async()=>{
          const values=await ideGitForm('Create local tag','<label>Tag <input data-f="name"></label>'
            +'<label>Revision <input data-f="revision" value="HEAD"></label><label>Annotation <input data-f="message"></label>','Create tag');
          if(values)try{await call('tag_create',values);await show('tags');}catch(error){status.textContent=error.message;}
        }));
        for(const [name,hash,message] of result.tags){
          const row=projectNode('div',null,'project-task-row');
          row.append(projectNode('b',name),projectNode('code',hash),projectNode('span',message),
            projectButton('Delete local tag',()=>dispatch('tag_delete',{name},'Delete the local tag '+name+'?')));
          content.append(row);
        }
      }else if(name==='conflicts'){
        const result=await call('conflicts');if(id!==epoch)return;
        if(!result.paths.length)content.append(projectNode('p','No unresolved conflicts.'));
        for(const path of result.paths)content.append(projectButton(path,()=>gitConflictEditor(path,()=>show('conflicts'))));
      }else if(name==='operations'){
        const revision=projectNode('input');revision.value='HEAD';revision.setAttribute('aria-label','Target branch or commit');
        content.append(revision);
        for(const [action,label] of [['merge','Merge'],['rebase','Rebase onto'],['cherry-pick','Cherry-pick']]){
          content.append(projectButton(label,()=>dispatch(action,{revision:revision.value},
            label+' '+revision.value+' into the current branch?')));
        }
        for(const [action,label] of [['rebase_continue','Continue rebase'],['rebase_abort','Abort rebase'],
          ['cherry_continue','Continue cherry-pick'],['cherry_abort','Abort cherry-pick'],['merge_abort','Abort merge']]){
          content.append(projectButton(label,()=>dispatch(action,{},label+' in this repository?')));
        }
      }
    }catch(error){if(id===epoch)status.textContent=error.message;}
  }
  for(const button of dialog.querySelectorAll('[data-git]'))button.onclick=()=>show(button.dataset.git);
  show(start);
}
