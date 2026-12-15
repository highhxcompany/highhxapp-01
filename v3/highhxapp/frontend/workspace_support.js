/* Direct controls for cross-cutting capabilities that otherwise live in settings or editor plugins. */
const WorkspaceSupport={
  dialog(id,title){
    const panel=overlay(id,'<header class="knowledge-head"><h2></h2><button type="button" class="btn sm" data-close>Close</button></header><div class="hh-support-body"></div>','hh-support-dialog');
    panel.querySelector('h2').textContent=title;
    const frame=panel.firstElementChild;
    frame.setAttribute('aria-label',title);
    const key='panel-width-'+id;
    const width=store.get(key,0);
    const size=value=>{
      if(Number.isFinite(value)&&value>0)frame.style.width='min('+Math.round(value)+'px,94vw)';
      else frame.style.removeProperty('width');
    };
    size(width);
    const resize=highhButton('Resize',null,{icon:'expand',iconOnly:true});
    resize.title='Drag to resize, use arrow keys or press Enter to reset';
    resize.setAttribute('aria-label',resize.title);
    resize.classList.add('hh-panel-size');
    const setWidth=w=>{
      const next=Math.min(innerWidth*0.94,Math.max(360,w));
      size(next);
      return next;
    };
    let drag;
    resize.onpointerdown=e=>{
      if(e.button!==0)return;
      resize.setPointerCapture(e.pointerId);
      drag={start:e.clientX,width:frame.getBoundingClientRect().width};
    };
    resize.onpointermove=e=>{
      if(drag&&resize.hasPointerCapture(e.pointerId))drag.current=setWidth(drag.width+2*(e.clientX-drag.start));
    };
    resize.onlostpointercapture=()=>{
      if(drag?.current)store.set(key,drag.current);
      drag=null;
    };
    resize.onkeydown=e=>{
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();
        store.set(key,setWidth(frame.getBoundingClientRect().width+(e.key==='ArrowLeft'?-48:48)));
      }else if(e.key==='Enter'||e.key===' '){
        e.preventDefault();size(0);store.set(key,0);
      }
    };
    let moved=false;
    resize.addEventListener('pointerdown',()=>{moved=false;});
    resize.addEventListener('pointermove',e=>{if(drag&&Math.abs(e.clientX-drag.start)>3)moved=true;});
    resize.onclick=e=>{
      if(e.detail&&moved)return;
      const next=frame.getBoundingClientRect().width>=innerWidth*0.93?0:Math.round(innerWidth*0.94);
      size(next);store.set(key,next);
    };
    panel.querySelector('[data-close]').before(resize);
    panel.querySelector('[data-close]').onclick=()=>panel.close();
    return {panel,body:panel.querySelector('.hh-support-body')};
  },
  async runner(){
    if($('#support-runner'))return;
    const {panel,body}=this.dialog('support-runner','Run a code snippet');
    const select=highhElement('select',{attrs:{'aria-label':'Language runtime'}});
    const source=highhElement('textarea',{attrs:{rows:10,'aria-label':'Code',spellcheck:false,placeholder:'Enter code to run'}});
    const stdin=highhElement('textarea',{attrs:{rows:3,'aria-label':'Standard input'}});
    const output=highhElement('pre',{className:'hh-support-output',attrs:{'aria-label':'Execution output'}});
    const status=highhElement('p',{text:'Detecting local runtimes…',attrs:{role:'status'}});
    const run=highhButton('Run code',async()=>{
      if(!source.value.trim()){status.textContent='Enter code before running.';source.focus();return;}
      if(!await confirmBox('Run this code using your local user permissions?','Run code'))return;
      run.disabled=true;status.textContent='Running…';output.textContent='';
      try{
        const result=await api('/api/run',{lang:select.value,code:source.value,stdin:stdin.value});
        status.textContent=result.timeout?'Execution reached its time limit.':('Exit '+result.code+' · '+result.ms+' ms');
        output.textContent=[result.out,result.err].filter(Boolean).join('\n');
      }catch(error){status.textContent=error.message;}
      finally{run.disabled=false;}
    });
    run.disabled=true;
    const labelled=(label,input)=>highhElement('label',{children:[highhElement('span',{text:label}),input]});
    body.append(labelled('Runtime',select),labelled('Code',source),labelled('Standard input',stdin),run,status,output);
    try{
      const {langs}=await api('/api/run_langs');
      if(!panel.isConnected)return;
      for(const language of langs){
        const option=new Option(language.names[0]+(language.ok?'':' · install required'),language.id);
        option.disabled=!language.ok;select.add(option);
      }
      select.value=langs.find(item=>item.ok)?.id||'';
      run.disabled=!select.value;status.textContent=run.disabled?'Install a supported runtime and reopen this tool.':'Runs locally. Output is displayed below.';
      source.focus();
    }catch(error){status.textContent=error.message;}
  },
  index(){
    if($('#support-index'))return;
    const {body}=this.dialog('support-index','Search index maintenance');
    const status=highhElement('p',{attrs:{role:'status'}});
    const process=async action=>{
      if(action==='rebuild'&&!await confirmBox('Rebuild the derived index from vault files?','Rebuild'))return;
      check.disabled=rebuild.disabled=true;status.textContent=action==='check'?'Checking…':'Rebuilding…';
      try{
        const result=await api('/api/search_'+action,{});
        status.textContent=action==='check'?result.documents+' indexed documents checked.':'Search index rebuilt.';
      }catch(error){status.textContent=error.message;}
      finally{check.disabled=rebuild.disabled=false;}
    };
    const check=highhButton('Check index',()=>process('check')), rebuild=highhButton('Rebuild index',()=>process('rebuild'));
    body.append(highhElement('p',{text:'Check the search index or regenerate it from existing vault files.'}),
      highhElement('div',{className:'project-toolbar',children:[check,rebuild]}),status);
  },
  async diagnostics(){
    if($('#support-diagnostics'))return;
    const {body}=this.dialog('support-diagnostics','Application diagnostics');
    const status=highhElement('p',{text:'Reading diagnostics…',attrs:{role:'status'}});
    const output=highhElement('pre',{className:'hh-support-output'});
    body.append(status,output);
    try{
      const result=await api('/api/diagnostics');
      output.textContent=result.text;status.textContent='';
      body.append(highhButton('Download diagnostics',()=>workspaceDownload(result.text,'highhx-diagnostics.txt')));
    }catch(error){status.textContent=error.message;}
  },
  async mobile(){
    if($('#support-mobile'))return;
    const {body}=this.dialog('support-mobile','Mobile workspace');
    const status=highhElement('p',{text:'Checking the mobile listener…',attrs:{role:'status'}});
    body.append(status);
    try{
      const result=await api('/api/collaboration',{action:'transport'});
      if(result.mobile){
        status.textContent='The mobile listener is configured.';
        const link=highhElement('a',{text:'Open mobile workspace',attrs:{href:result.origin+'/mobile',target:'_blank',rel:'noopener noreferrer'}});
        body.append(link);
      }else{
        status.textContent=result.error||'The mobile workspace requires setup.';
        body.append(highhElement('p',{text:'The mobile browser can read and edit notes from a selected vault folder. Configure the HTTPS collaboration listener, then supply HIGHHX_MOBILE_FOLDER and HIGHHX_MOBILE_TOKEN to the desktop server.'}));
      }
    }catch(error){status.textContent=error.message;}
  }
};
