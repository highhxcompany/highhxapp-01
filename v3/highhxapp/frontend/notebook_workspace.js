function notebookText(value){return Array.isArray(value)?value.join(''):String(value??'');}

class NotebookOutput {
  static render(outputs){
    const container=projectNode('div',null,'notebook-output');
    for(const output of outputs||[]){
      if(!output||typeof output!=='object'){
        container.append(projectNode('p','An invalid notebook output could not be displayed.'));
        continue;
      }
      if(output.output_type==='stream'){
        const stream=projectNode('pre',notebookText(output.text),output.name==='stderr'?'notebook-stderr':'');
        stream.setAttribute('aria-label',output.name==='stderr'?'Standard error':'Standard output');
        container.append(stream);
      }else if(output.output_type==='error'){
        container.append(projectNode('pre',notebookText((Array.isArray(output.traceback)?output.traceback.join('\n'):output.traceback)||output.evalue).replace(/\x1b\[[0-9;]*m/g,''),'notebook-stderr'));
      }else if(output.data){
        const data=output.data;
        const figure=this.chart(data['application/vnd.plotly.v1+json']);
        const raster=['image/png','image/jpeg','image/gif','image/webp'].find(kind=>data[kind]);
        const html=notebookText(data['text/html']);
        const table=html?this.table(html):null;
        if(figure)container.append(figure);
        else if(raster){
          const image=projectNode('img');
          image.alt=notebookText(data['text/plain'])||'Notebook image';
          const payload=notebookText(data[raster]).replace(/\s/g,'');
          if(/^[a-zA-Z0-9+/=]+$/.test(payload))image.src='data:'+raster+';base64,'+payload;
          container.append(image);
        }else if(table)container.append(table);
        else if(data['application/json'])container.append(projectNode('pre',JSON.stringify(data['application/json'],null,2)));
        else container.append(projectNode('pre',notebookText(data['text/plain']??html)));
      }
    }
    return container;
  }

  static chart(spec){
    if(!spec||!Array.isArray(spec.data))return null;
    const first=spec.data[0];
    if(!first)return null;
    const supported=['bar','scatter','pie'];
    const kind=first.type||'scatter';
    if(!supported.includes(kind))return null;
    const traces=(kind==='pie'?[first]:spec.data.filter(item=>(item.type||'scatter')===kind)).slice(0,6);
    if(!traces.length)return null;
    const values={A1:{value:'Label'}};
    let length=0;
    for(const [index,trace] of traces.entries()){
      const xs=trace.x||trace.labels,ys=trace.y||trace.values;
      if(!Array.isArray(ys))continue;
      length=Math.max(length,Math.min(180,ys.length));
      values[sheetAddress(1,index+2)]={value:trace.name||'Series '+(index+1)};
      for(let row=0;row<Math.min(180,ys.length);row++){
        const value=ys[row],label=Array.isArray(xs)?xs[row]:row+1;
        if(index===0)values[sheetAddress(row+2,1)]={value:String(label??row+1)};
        if(typeof value==='number'&&Number.isFinite(value))values[sheetAddress(row+2,index+2)]={value,numeric:true};
      }
    }
    if(!length)return null;
    const wrapper=projectNode('figure',null,'notebook-chart'),chart=projectNode('canvas');
    chart.width=620;chart.height=300;
    const title=spec.layout?.title?.text||'Notebook chart';
    chart.setAttribute('role','img');chart.setAttribute('aria-label',notebookText(title));
    const chartType=kind==='scatter'?(first.mode?.includes('lines')?'line':'scatter'):kind;
    wrapper.append(projectNode('figcaption',notebookText(title)),chart,projectNode('p',null,'sheet-chart-caption'));
    requestAnimationFrame(()=>{
      if(wrapper.isConnected)workbookChart(chart,{range:'A1:'+sheetAddress(length+1,traces.length+1),type:chartType},values);
    });
    return wrapper;
  }

  static table(html){
    const detached=document.createElement('template');detached.innerHTML=html;
    const original=detached.content.querySelector('table');
    if(!original)return null;
    const table=projectNode('table');
    for(const row of Array.from(original.rows).slice(0,300)){
      const output=table.insertRow();
      for(const cell of Array.from(row.cells).slice(0,100))output.append(projectNode(cell.localName==='th'?'th':'td',cell.textContent));
    }
    return table;
  }
}

class NotebookWorkbench {
  constructor(dialog){
    this.dialog=dialog;
    this.status=dialog.querySelector('[data-status]');
    this.files=dialog.querySelector('[data-files]');
    this.kernels=dialog.querySelector('[data-kernels]');
    this.region=dialog.querySelector('[data-notebook]');
    this.forms=new ProjectEditor(this);
    this.selected=new Set();
    this.timer=null;this.sequence=0;this.savedSequence=0;
    this.current=null;this.path='';this.activeKernel='';this.running=false;this.busy=false;
  }
  request(action,data={}){return api('/api/notebooks',{action,path:this.path,...data});}
  async call(action){
    try{await action();}
    catch(error){this.status.textContent=error.message;}
  }
  async catalog(path=this.path){
    const files=await this.request('list');
    this.files.replaceChildren(new Option('Select a notebook',''),...files.map(name=>new Option(name,name)));
    this.files.value=path;
  }
  async discover(){
    const result=await this.request('kernels');
    const choices=result.kernels.map(kernel=>{
      const option=new Option(kernel.display,kernel.name);
      option.dataset.language=kernel.language||'';
      return option;
    });
    this.kernels.replaceChildren(new Option('Select a kernel',''),...choices);
    if(result.error)this.status.textContent=result.error;
    else if(!result.kernels.length)this.status.textContent='No Jupyter kernels are installed. Install a kernelspec in this Python environment.';
  }
  async open(path){
    if(this.running||this.busy)throw new Error('Wait for the active notebook operation.');
    await this.flush();
    if(this.activeKernel)await this.stop();
    const current=path?await this.request('load',{path}):null;
    this.path=path;this.current=current;this.selected.clear();this.savedSequence=this.sequence;
    this.files.value=path;
    if(current)this.kernels.value=current.notebook.metadata.kernelspec?.name||this.kernels.value;
    this.render();
  }
  changed(){
    this.sequence++;
    this.status.textContent='Unsaved notebook changes.';
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>this.call(()=>this.flush()),800);
  }
  async flush(){
    clearTimeout(this.timer);
    if(this.saving)return this.saving;
    if(!this.current||this.sequence===this.savedSequence)return;
    const data=this.current;
    this.saving=(async()=>{
      while(this.current===data&&this.savedSequence!==this.sequence){
        const sequence=this.sequence;
        const result=await this.request('save',{notebook:structuredClone(data.notebook),revision:data.revision});
        data.revision=result.revision;
        this.savedSequence=sequence;
      }
      if(!this.running)this.status.textContent='Notebook saved.';
    })();
    try{await this.saving;}
    finally{this.saving=null;}
  }
  async stop(){
    await this.request('stop');
    this.activeKernel='';
  }
  async start(restart=false){
    if(!this.current||this.running||this.busy)throw new Error('Select an idle notebook first.');
    const option=this.kernels.selectedOptions[0];
    if(!option?.value)throw new Error('Choose an installed kernel.');
    if(!this.activeKernel&&!confirm('Trust this notebook? Running a cell executes code with your local user permissions. Review every cell before running it.'))return false;
    this.busy=true;this.status.textContent=restart?'Restarting kernel…':'Starting kernel…';
    try{
      await this.request(restart?'restart':'start',{kernel:option.value,trusted:true});
      this.activeKernel=option.value;
      this.current.notebook.metadata.kernelspec={...this.current.notebook.metadata.kernelspec,name:option.value,display_name:option.text,language:option.dataset.language};
      this.changed();this.status.textContent=option.text+' is ready.';
      return true;
    }catch(error){this.activeKernel='';throw error;}
    finally{this.busy=false;this.updateControls();}
  }
  async execute(cells){
    if(this.running||this.busy)throw new Error('A notebook operation is already running.');
    if(!cells.length)throw new Error('Select one or more code cells.');
    if(this.activeKernel!==this.kernels.value&&!await this.start())return;
    this.running=true;this.updateControls();
    try{
      for(const cell of cells){
        this.status.textContent='Executing cell…';
        const result=await this.request('run',{source:notebookText(cell.source)});
        cell.outputs=result.outputs;cell.execution_count=result.execution_count;
        this.changed();this.render();
        if(!result.ok){this.status.textContent='Execution stopped at a cell error.';return;}
      }
      this.status.textContent='Execution finished.';
    }finally{
      this.running=false;this.updateControls();await this.flush();
    }
  }
  async variables(){
    if(this.running||this.busy)throw new Error('Wait for execution to finish.');
    const result=await this.request('variables');
    this.dialog.querySelector('[data-variables]').replaceChildren(projectNode('h3','Python namespace'),NotebookOutput.render(result.outputs));
  }
  async checkpoint(restore=false){
    if(this.running||this.busy)throw new Error('Wait for execution to finish.');
    if(restore&&!confirm('Restore the saved checkpoint over this notebook?'))return;
    await this.flush();
    const out=await this.request(restore?'restore':'checkpoint',{revision:this.current.revision});
    if(restore){this.current=out;this.selected.clear();this.render();}
    this.status.textContent=restore?'Checkpoint restored.':'Checkpoint saved.';
  }
  creation(importing=false){
    const setup=this.forms.form('notebook-file-editor',importing?'Import notebook':'New notebook',`
      <label>Vault path <input name="path" placeholder="Research/Notes.ipynb" maxlength="1024" required></label>
      ${importing?'<label>Notebook file <input name="file" type="file" accept=".ipynb,application/json" required></label>':''}`);
    if(importing)setup.form.elements.file.onchange=()=>{
      if(!setup.form.elements.path.value)setup.form.elements.path.value=setup.form.elements.file.files[0]?.name||'';
    };
    this.forms.submit(setup,async fd=>{
      if(this.running||this.busy)throw new Error('Wait for execution to finish.');
      const path=String(fd.get('path')).trim(),file=setup.form.elements.file?.files[0];
      if(file?.size>12*1024*1024)throw new Error('Notebook files are limited to 12 MiB.');
      await this.flush();
      await this.request(importing?'import':'create',{path,notebook:file?JSON.parse(await file.text()):null});
      await this.catalog(path);await this.open(path);
    });
  }
  export(){
    const content=JSON.stringify(this.current.notebook,null,1)+'\n';
    downloadCanvasFile(new Blob([content],{type:'application/x-ipynb+json'}),this.path.split('/').pop());
  }
  updateControls(){
    const available=Boolean(this.current);
    for(const name of ['runall','selection','restart','checkpoint','restore','export','add']){
      this.dialog.querySelector('[data-'+name+']').disabled=!available||this.running||this.busy;
    }
    this.dialog.querySelector('[data-interrupt]').disabled=!this.running||!this.activeKernel;
    this.dialog.querySelector('[data-inspect]').disabled=!this.activeKernel||this.running||this.busy;
    this.kernels.disabled=this.running||this.busy;
    this.files.disabled=this.running||this.busy;
    for(const field of this.region.querySelectorAll('textarea,[data-cell-edit]'))field.disabled=this.running||this.busy;
  }
  add(){
    this.current.notebook.cells.push({id:crypto.randomUUID().replaceAll('-',''),cell_type:'code',metadata:{},source:[],outputs:[],execution_count:null});
    this.changed();this.render();this.region.querySelector('article:last-child textarea')?.focus();
  }
  render(){
    this.region.replaceChildren();
    const cells=this.current?.notebook.cells||[];
    for(const [index,cell] of cells.entries()){
      const article=projectNode('article',null,'notebook-cell');
      const toolbar=projectNode('div',null,'project-toolbar'),kind=projectNode('select');
      for(const type of ['code','markdown','raw'])kind.add(new Option(type,type));
      kind.value=cell.cell_type;kind.setAttribute('aria-label','Cell type '+(index+1));kind.dataset.cellEdit='1';
      kind.onchange=()=>{
        cell.cell_type=kind.value;
        if(kind.value==='code'){cell.outputs=[];cell.execution_count=null;delete cell.attachments;}
        else{delete cell.outputs;delete cell.execution_count;}
        this.changed();this.render();
      };
      const check=projectNode('input');check.type='checkbox';check.checked=this.selected.has(cell);
      check.setAttribute('aria-label','Select cell '+(index+1));check.onchange=()=>check.checked?this.selected.add(cell):this.selected.delete(cell);
      toolbar.append(check,kind);
      if(cell.cell_type==='code'){
        toolbar.append(projectNode('span',cell.execution_count==null?'Unexecuted':'['+cell.execution_count+']'));
        const run=projectButton('Run cell',()=>this.call(()=>this.execute([cell])));run.dataset.cellEdit='1';toolbar.append(run);
      }
      for(const [direction,label] of [[-1,'Move up'],[1,'Move down']]){
        if(!cells[index+direction])continue;
        const move=projectButton(label,()=>{
          const dest=index+direction;
          [cells[index],cells[dest]]=[cells[dest],cells[index]];this.changed();this.render();
        });move.dataset.cellEdit='1';toolbar.append(move);
      }
      const remove=projectButton('Delete cell',()=>{
        if(notebookText(cell.source)&&!confirm('Delete this notebook cell?'))return;
        cells.splice(index,1);this.selected.delete(cell);this.changed();this.render();
      });remove.dataset.cellEdit='1';toolbar.append(remove);article.append(toolbar);
      const source=projectNode('textarea');
      source.rows=Math.min(16,Math.max(3,notebookText(cell.source).split('\n').length+1));
      source.value=notebookText(cell.source);source.setAttribute('aria-label','Cell '+(index+1)+' source');
      article.append(source);
      if(cell.cell_type==='markdown'){
        const preview=projectNode('div',null,'notebook-markdown rendered');
        const renderMarkdown=()=>{
          const parsed=document.createElement('template');
          parsed.innerHTML=MD.render(source.value);
          for(const element of parsed.content.querySelectorAll('img,iframe,video,audio,object,embed'))element.remove();
          preview.replaceChildren(parsed.content);
        };
        source.oninput=()=>{cell.source=source.value;this.changed();renderMarkdown();};
        renderMarkdown();article.append(preview);
      }else{
        source.oninput=()=>{cell.source=source.value;this.changed();};
        if(cell.cell_type==='code')article.append(NotebookOutput.render(cell.outputs));
      }
      this.region.append(article);
    }
    if(!this.current)this.region.append(projectNode('p','Open, import, or create a notebook.'));
    this.updateControls();
  }
}

async function openNotebookWorkbench(){
  if($('#notebook-workspace')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('notebook-workspace',`
    <header class="knowledge-head"><h2>Notebooks</h2><button class="btn sm" data-close>Close</button></header>
    <div class="project-toolbar">
      <label>Notebook <select aria-label="Notebook" data-files></select></label><button class="btn sm" data-new>New notebook</button>
      <button class="btn sm" data-import>Import IPYNB</button><button class="btn sm" data-export>Export IPYNB</button>
    </div>
    <div class="project-toolbar">
      <label>Kernel <select aria-label="Kernel" data-kernels></select></label><button class="btn sm" data-restart>Start / restart</button>
      <button class="btn sm" data-interrupt>Interrupt</button><button class="btn sm" data-inspect>Inspect variables</button>
      <button class="btn sm" data-runall>Run all</button><button class="btn sm" data-selection>Run selected</button>
    </div>
    <div class="project-toolbar"><button class="btn sm" data-add>Add cell</button>
      <button class="btn sm" data-checkpoint>Create checkpoint</button><button class="btn sm" data-restore>Restore checkpoint</button></div>
    <p data-status aria-live="polite"></p><div data-notebook></div><div data-variables></div>`,'notebook-dialog');
  const work=new NotebookWorkbench(dialog),frame=dialog.querySelector('.dlg'),dismiss=dialog.close;
  frame.setAttribute('role','dialog');frame.setAttribute('aria-label','Notebooks');frame.setAttribute('aria-modal','true');
  dialog.close=()=>work.call(async()=>{
    if(work.running||work.busy)throw new Error('Wait or interrupt execution before closing.');
    await work.flush();if(work.activeKernel)await work.stop();
    dismiss();$('#fNotebooks').focus();
  });
  const action=(name,handler)=>{dialog.querySelector('[data-'+name+']').onclick=()=>work.call(handler);};
  action('close',dialog.close);action('new',()=>work.creation());action('import',()=>work.creation(true));action('export',()=>work.export());
  action('restart',()=>work.start(Boolean(work.activeKernel)));action('interrupt',()=>work.request('interrupt'));
  action('inspect',()=>work.variables());action('add',()=>work.add());action('checkpoint',()=>work.checkpoint());action('restore',()=>work.checkpoint(true));
  action('runall',()=>work.execute(work.current.notebook.cells.filter(cell=>cell.cell_type==='code')));
  action('selection',()=>work.execute(work.current.notebook.cells.filter(cell=>cell.cell_type==='code'&&work.selected.has(cell))));
  work.files.onchange=()=>work.call(async()=>{
    try{await work.open(work.files.value);}
    finally{work.files.value=work.path;}
  });
  work.render();await work.call(()=>work.catalog());await work.call(()=>work.discover());
}
$('#fNotebooks').onclick=openNotebookWorkbench;
