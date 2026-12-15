/* Personal and professional records share the existing editor, dialogs and navigation. */
const workspaceLabel = key => key.replaceAll('_',' ').replace(/^./,letter=>letter.toUpperCase());
const workspaceDate = () => new Date().toISOString().slice(0,10);
function workspaceDownload(text, name, type='text/plain') {
  downloadCanvasFile(new Blob([text], {type}), name);
}
function workspaceForm(id, title, fields, submit, initial={}) {
  const markup = fields.map(([key, label, type='text', choices=[]]) => {
    const attributes = ' name="' + esc(key) + '"';
    const control = type==='textarea' ? '<textarea'+attributes+' rows="7"></textarea>'
      : type==='select' ? '<select'+attributes+'>'+choices.map(([value,text])=>'<option value="'+esc(value)+'">'+esc(text)+'</option>').join('')+'</select>'
      : '<input'+attributes+' type="'+esc(type)+'"'+(type==='number'?' step="any"':'')+'>';
    return '<label>'+esc(label)+control+'</label>';
  }).join('');
  const editor = new ProjectEditor(null);
  const form = editor.form(id,title,markup);
  for(const [key, value] of Object.entries(initial)) {
    if(form.form.elements.namedItem(key)) form.form.elements.namedItem(key).value = value ?? '';
  }
  editor.submit(form, data=>submit(Object.fromEntries(data)));
  return form;
}

function workspacePrint(title, body, template='classic') {
  const dialog=overlay('workspace-print','<header class="knowledge-head"><h2>Print preview</h2><button class="btn sm" data-print>Print / Save PDF</button><button class="btn sm" data-close>Close</button></header><iframe title="Document preview" sandbox="allow-same-origin allow-modals"></iframe>','book-preview-dialog');
  const frame=dialog.querySelector('iframe');
  const documentText=new DOMParser().parseFromString(MD.render(body),'text/html');
  for(const node of documentText.querySelectorAll('img,iframe,video,audio,object,embed'))node.remove();
  const font=template==='simple'?'system-ui,sans-serif':'Georgia,serif';
  frame.srcdoc='<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>'+esc(title)+'</title><style>body{max-width:760px;margin:35px auto;padding:0 25px;font:15px/1.55 '+font+'}h1,h2{break-after:avoid}@page{margin:18mm}</style></head><body><h1>'+esc(title)+'</h1>'+documentText.body.innerHTML+'</body></html>';
  dialog.querySelector('[data-print]').onclick=()=>{frame.contentWindow.focus();frame.contentWindow.print();};
  dialog.querySelector('[data-close]').onclick=dialog.close;
}

const RECORD_CHOICES = {
  features:{status:['Planned','In progress','Complete','Blocked'], priority:['Normal','High','Urgent','Low']},
  proposals:{kind:['Proposal','Contract','NDA']},
  applications:{status:['Interested','Applied','Interviewing','Offer','Rejected','Withdrawn']},
  referrals:{status:['Planned','Requested','Accepted','Declined']},
  interviews:{category:['DSA','System design','Technical questions','Behavioral','Interview schedule'],status:['Planned','Ready','Complete']},
  practice:{platform:['LeetCode','Codeforces','GitHub','Other'],status:['Planned','Attempted','Solved'],difficulty:['Easy','Medium','Hard']},
  reports:{period:['daily','weekly','monthly']},
  resumes:{template:['simple','classic']}
};
const RECORD_DRAFTS = {
  resumes:'## Summary\n\n## Experience\n\n## Skills\n\n## Education',
  proposals:'## Scope\n\n## Deliverables\n\n## Schedule\n\n## Fees\n\n## Terms and signatures',
  portfolio:'## Project overview\n\n## Contributions\n\n## Outcomes',
  reports:'## Summary\n\n## Results\n\n## Risks and next steps'
};

class WorkspaceRecordsUI {
  constructor(dialog, types) {
    this.dialog=dialog;this.types=types;this.kind='snippets';this.offset=0;this.seq=0;
    this.target=dialog.querySelector('[data-workspace-items]');
    this.search=dialog.querySelector('[data-workspace-search]');
    this.status=dialog.querySelector('[data-workspace-status]');
  }
  api(action, data={}) { return api('/api/workspace_records',{action,kind:this.kind,...data}); }
  run(action) { return Promise.resolve().then(action).catch(error=>{this.status.textContent=error.message;}); }
  tab(kind) {
    this.kind=kind;this.offset=0;this.search.value='';
    this.dialog.querySelector('[data-workspace-tools]').hidden=false;
    return this.load();
  }
  async load() {
    const seq=++this.seq;
    const result=await this.api('list',{query:this.search.value,offset:this.offset});
    if(seq!==this.seq)return;
    this.target.replaceChildren(projectNode('h3',this.types[this.kind].label));
    if(this.kind==='portfolio')this.target.append(projectButton('Print portfolio',()=>this.run(async()=>{
      const portfolio=await this.api('export');
      if(portfolio.more)throw new Error('Narrow the portfolio to 500 records before printing.');
      const body=portfolio.items.map(item=>'## '+item.title+'\n\n'+(item.fields.body||'')).join('\n\n');
      workspacePrint('Portfolio',body,'simple');
    })));
    for(const item of result.items) {
      const row=projectNode('section',null,'workspace-extra-card');
      row.append(projectButton(item.title,()=>this.edit(item)));
      const details=Object.entries(item.fields).filter(([key,value])=>key!=='body'&&value)
        .map(([key,value])=>workspaceLabel(key)+' · '+value).slice(0,5);
      row.append(projectNode('small',details.join(' • ')));
      if(item.fields.link){
        try{
          const url=new URL(item.fields.link);
          if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password){
            const link=projectNode('a','Open link','btn sm');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';row.append(link);
          }
        }catch(error){row.append(projectNode('small','Enter a full HTTP or HTTPS link to open it.'));}
      }
      this.target.append(row);
    }
    if(!result.items.length)this.target.append(projectNode('p','No records match.'));
    const pages=projectNode('div',null,'project-toolbar');
    if(this.offset)pages.append(projectButton('Previous',()=>{this.offset-=100;this.run(()=>this.load());}));
    if(result.more)pages.append(projectButton('Next',()=>{this.offset+=100;this.run(()=>this.load());}));
    this.target.append(pages);
  }
  edit(item, initial={}) {
    const kind=this.kind, definition=this.types[kind];
    const fields=[['title','Title'],...definition.fields.map(key=>{
      const choices=RECORD_CHOICES[kind]?.[key];
      return [key,workspaceLabel(key),choices?'select':key==='date'||key==='deadline'?'date':key==='body'||['agenda','decisions','action_items','accomplishments','challenges'].includes(key)?'textarea':'text',choices?.map(value=>[value,value])];
    })];
    const form=workspaceForm('workspace-record-editor',item?'Edit '+definition.label:'New record',fields,async data=>{
      const {title,...values}=data;
      await api('/api/workspace_records',{kind,action:'save',id:item?.id,revision:item?.revision,title,fields:values});
      await this.load();
    },{body:RECORD_DRAFTS[kind]||'',...initial,title:item?.title||initial.title||'',...item?.fields});
    if(['snippets','prompts','resumes','reports','portfolio','proposals','knowledge'].includes(kind)) {
      const block=projectNode('div',null,'workspace-extra-preview');
      form.form.querySelector('.project-form-fields').append(block);
      const body=form.form.elements.body;
      const update=()=>{
        if(kind==='snippets'){
          const code=projectNode('code');code.innerHTML=MD.highlight(body.value,form.form.elements.language.value);
          const pre=projectNode('pre');pre.append(code);block.replaceChildren(pre);
        }else if(kind!=='prompts'){
          const fragment=new DOMParser().parseFromString(MD.render(body.value),'text/html');
          for(const node of fragment.querySelectorAll('img,iframe,video,audio,object,embed'))node.remove();
          block.replaceChildren(...fragment.body.childNodes);
        }
      };
      body.addEventListener('input',update);form.form.elements.language?.addEventListener('input',update);update();
      const actions=projectNode('div',null,'project-toolbar');
      actions.append(projectButton('Copy text',()=>this.run(()=>WorkspacePlatform.clipboard.write(body.value))),
        projectButton('Download text',()=>workspaceDownload(body.value,kind+(kind==='snippets'?'.txt':'.md'))));
      if(['resumes','reports','portfolio','proposals'].includes(kind))
        actions.append(projectButton('Print / PDF',()=>workspacePrint(form.form.elements.title.value,body.value,form.form.elements.template?.value)));
      if(kind==='knowledge') actions.append(projectButton('Publish read-only',()=>this.run(async()=>{
        const value=await api('/api/professional_workspace',{action:'publish',title:form.form.elements.title.value,body:body.value});
        await promptBox('Viewer invitation link',value.url,'Done');
      })));
      if(kind==='proposals')actions.append(projectButton('Insert document outline',()=>this.run(async()=>{
        if(body.value.trim()&&!await confirmBox('Replace the current document text with the selected outline?','Replace'))return;
        const outline={
          Proposal:RECORD_DRAFTS.proposals,
          Contract:'## Parties\n\n## Scope of work\n\n## Deliverables and acceptance\n\n## Payment terms\n\n## Signatures',
          NDA:'## Parties\n\n## Purpose\n\n## Confidential information\n\n## Exceptions and duration\n\n## Signatures'
        };
        body.value=outline[form.form.elements.kind.value]||outline.Proposal;
        body.dispatchEvent(new Event('input'));
      })));
      form.form.querySelector('.project-form-fields').append(actions);
    }
    if(item) {
      const controls=projectNode('div',null,'project-toolbar');
      controls.append(projectButton('Versions',()=>this.run(async()=>{
        const versions=await api('/api/workspace_records',{kind,action:'history',id:item.id});
        const panel=overlay('workspace-versions','<header class="knowledge-head"><h2>Record versions</h2><button class="btn sm" data-close>Close</button></header><div class="workspace-version-list"></div>','project-editor');
        panel.querySelector('[data-close]').onclick=panel.close;
        const list=panel.querySelector('.workspace-version-list');
        if(!versions.length)list.append(projectNode('p','No earlier versions.'));
        for(const version of versions){
          const row=projectNode('details');row.append(projectNode('summary','Version '+version.revision+' · '+version.updated),
            projectNode('pre',version.fields.body||JSON.stringify(version.fields,null,2)),
            projectNode('h4','Current version'),projectNode('pre',item.fields.body||JSON.stringify(item.fields,null,2)),
            projectButton('Use this version',()=>{
              for(const key of definition.fields)form.form.elements.namedItem(key).value=version.fields[key]||'';
              form.form.elements.title.value=version.title;form.form.elements.body?.dispatchEvent(new Event('input'));panel.close();
            }));
          list.append(row);
        }
      })),projectButton('Delete record',()=>this.run(async()=>{
        if(await confirmBox('Delete this record and its saved versions?','Delete')) {
          await api('/api/workspace_records',{kind,action:'delete',id:item.id,confirmed:true});form.dialog.close();await this.load();
        }
      })));
      form.form.querySelector('.project-form-fields').append(controls);
    }
  }
}
