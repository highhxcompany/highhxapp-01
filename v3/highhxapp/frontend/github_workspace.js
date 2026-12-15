function openGitHubWorkspace(){
  if($('#github-repository')||!ide.root)return;
  const root=ide.root;
  const dialog=overlay('github-repository',`
    <header class="knowledge-head"><h2>GitHub</h2><button class="btn sm" data-connect>Connect token</button>
      <button class="btn sm" data-close>Close</button></header>
    <div class="project-toolbar">
      <label>Remote <select aria-label="Remote" data-remote></select></label>
      <label>Type <select aria-label="Item type" data-kind><option value="pulls">Pull requests</option><option value="issues">Issues</option></select></label>
      <label>State <select aria-label="Item state" data-state><option value="open">Open</option><option value="closed">Closed</option><option value="all">All</option></select></label>
      <button class="btn sm" data-create>New</button>
    </div>
    <div class="git-repository-content" data-results></div><p aria-live="polite" data-status></p>`,'git-repository-dialog');
  const frame=dialog.querySelector('.dlg');frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');
  frame.setAttribute('aria-label','GitHub requests and issues');
  const get=name=>dialog.querySelector('[data-'+name+']'),destination=get('remote');
  const remotes=Object.keys(ide.gst?.remotes||{});remotes.forEach(remote=>destination.add(new Option(remote)));
  if(remotes.includes('origin'))destination.value='origin';
  const result=get('results'),status=get('status'),forms=new ProjectEditor({});
  let page=1,current=null,generation=0;
  const request=(action,fields={})=>api('/api/git_repository_host',{
    root,remote:destination.value||'origin',kind:get('kind').value,action,...fields,
  });
  get('close').onclick=dialog.close;
  get('connect').onclick=async()=>{if(await ideGitToken())list();};
  function itemForm(row,kind){
    const pr=kind==='pulls';
    const setup=forms.form('gh-item-editor',row?'Edit on GitHub':pr?'New pull request':'New issue',
      '<label>Title <input name="title" maxlength="256" required></label>'
      +'<label>Description <textarea name="body" maxlength="65000"></textarea></label>'
      +(row?'<label>State <select name="state"><option>open</option><option>closed</option></select></label>'
        :pr?'<label>Head branch <input name="head" maxlength="200" required></label>'
          +'<label>Base branch <input name="base" maxlength="200" required></label><label><input type="checkbox" name="draft"> Draft</label>':''),
      row?'Save to GitHub':'Create on GitHub');
    const fields=setup.form.elements;
    fields.title.value=row?.title||'';fields.body.value=row?.body||'';
    if(row)fields.state.value=row.state;
    else if(pr){fields.head.value=ide.gst?.branch||'';}
    forms.submit(setup,async data=>{
      const response=await request(row?'edit':'create',{...Object.fromEntries(data),number:row?.number,draft:data.has('draft')});
      await detail(response.number);
    });
  }
  function compose(row,type,file){
    const names={comment:'Add GitHub comment',review:'Submit GitHub review',inline:'Comment on a diff line'};
    const setup=forms.form('gh-message',names[type],
      (type==='review'?'<label>Decision <select name="event"><option value="COMMENT">Comment</option>'
        +'<option value="APPROVE">Approve</option><option value="REQUEST_CHANGES">Request changes</option></select></label>':'')
      +(type==='inline'?'<label>Line number in the diff <input name="line" type="number" min="1" required></label>'
        +'<label>Side <select name="side"><option value="RIGHT">New file</option><option value="LEFT">Old file</option></select></label>':'')
      +'<label>Message <textarea name="body" maxlength="65000"></textarea></label>','Submit to GitHub');
    forms.submit(setup,async data=>{
      await request(type,{...Object.fromEntries(data),number:row.number,sha:row.sha,path:file,
        line:Number(data.get('line'))||undefined});
      await detail(row.number);
    });
  }
  function comments(container,title,rows){
    if(!rows?.length)return;
    const section=projectNode('section',null,'productivity-card');
    section.append(projectNode('h3',title));
    for(const reply of rows){
      const card=projectNode('article');
      card.append(projectNode('small',[reply.by,reply.state,reply.path,reply.line,reply.at&&projectTimestamp(reply.at)].filter(Boolean).join(' · ')),
        projectNode('p',reply.body));section.append(card);
    }
    container.append(section);
  }
  async function detail(number){
    const id=++generation;current=number;status.textContent='Loading GitHub item…';
    try{
      const data=await request('open',{number});if(id!==generation||!dialog.isConnected)return;
      const row=data.item,kind=get('kind').value,pr=kind==='pulls';
      const bar=projectNode('div',null,'project-toolbar');
      bar.append(projectButton('Back to list',list),projectButton('Edit',()=>itemForm(row,kind)),
        projectButton('Comment',()=>compose(row,'comment')));
      if(pr){
        bar.append(projectButton('Review',()=>compose(row,'review')));
        if(row.state==='open'&&!row.draft){
          const mode=projectNode('select');mode.setAttribute('aria-label','GitHub merge method');
          for(const [value,label] of [['merge','Merge commit'],['squash','Squash'],['rebase','Rebase']])mode.add(new Option(label,value));
          bar.append(mode,projectButton('Merge pull request',async()=>{
            if(!await confirmBox('Merge pull request #'+row.number+' on GitHub using '+mode.value+'?', 'Merge on GitHub',true))return;
            try{await request('merge',{number:row.number,mode:mode.value,sha:row.sha,confirmed:true});await detail(row.number);}
            catch(error){status.textContent=error.message;}
          }));
        }
      }
      result.replaceChildren(bar,projectNode('h3','#'+row.number+' '+row.title),
        projectNode('p',[row.state,row.draft?'draft':'',row.merged?'merged':'',row.by,
          row.head&&row.base?row.head+' → '+row.base:''].filter(Boolean).join(' · ')),
        projectNode('p',row.body,'gh-user-text'));
      if(row.labels.length)result.append(projectNode('small',row.labels.join(', ')));
      comments(result,'Conversation',data.comments);
      comments(result,'Reviews',data.reviews);
      comments(result,'Diff comments',data.inline);
      for(const file of data.files||[]){
        const panel=projectNode('details');
        panel.append(projectNode('summary',file.status+' · '+file.name));
        if(file.patch){
          panel.append(projectNode('pre',file.patch,'git-command-output'),
            projectButton('Comment on a diff line',()=>compose(row,'inline',file.name)));
        }else panel.append(projectNode('p','GitHub did not return a text diff for this file.'));
        result.append(panel);
      }
      status.textContent='';
    }catch(error){if(id===generation)status.textContent=error.message;}
  }
  async function list(){
    const id=++generation;current=null;status.textContent='Loading GitHub records…';
    try{
      const data=await request('list',{page,state:get('state').value});if(id!==generation||!dialog.isConnected)return;
      result.replaceChildren(projectNode('h3',data.repo));
      for(const row of data.items){
        const item=projectNode('div',null,'project-task-row');
        item.append(projectButton('#'+row.number+' '+row.title,()=>detail(row.number),'project-task-link'),
          projectNode('small',[row.by,row.state,row.draft?'draft':''].filter(Boolean).join(' · ')));result.append(item);
      }
      if(!data.items.length)result.append(projectNode('p','No matching records on this page.'));
      const control=projectNode('div',null,'project-toolbar');
      const back=projectButton('Previous page',()=>{page--;list();});
      const next=projectButton('Next page',()=>{page++;list();});
      back.disabled=page<=1;next.disabled=!data.more;
      control.append(back,projectNode('small','Page '+page),next);result.append(control);status.textContent='';
    }catch(error){if(id===generation)status.textContent=error.message;}
  }
  for(const control of [destination,get('kind'),get('state')])control.onchange=()=>{page=1;list();};
  get('create').onclick=()=>itemForm(null,get('kind').value);
  list();
}
