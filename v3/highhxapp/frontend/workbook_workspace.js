class WorkbookWorkspace{
  constructor(dialog){
    this.dialog=dialog;this.id=null;this.document=null;this.values={};this.revision=0;this.status=dialog.querySelector('[data-workbook-status]');
    this.picker=dialog.querySelector('[data-workbook-picker]');this.formula=dialog.querySelector('[data-sheet-formula]');
    this.jump=dialog.querySelector('[data-sheet-address]');this.functions=dialog.querySelector('#sheet-function-list');
    this.grid=new SheetGrid(dialog.querySelector('[data-sheet-grid]'),this);
    this.tools=new SheetTools(this);this.epoch=0;this.dirty=false;this.busy=false;
    this.saving=null;this.catalog=[];
  }
  get sheet(){return this.document?.sheets.find(sheet=>sheet.id===this.sheetId)||this.document?.sheets[0];}
  request(action,body={}){return api('/api/workbooks',{action,id:this.id,...body});}
  async list(){
    const result=await this.request('list');this.catalog=result.items;
    this.picker.replaceChildren(new Option('Choose a workbook',''));
    for(const row of this.catalog)this.picker.add(new Option(row.name,row.id));
    this.picker.value=this.id||'';
  }
  receive(state){
    this.id=state.id;this.name=state.name;this.revision=state.revision;this.document=state.document;
    this.sheetId=state.sheet;this.values=state.values;this.dirty=false;this.epoch++;
    this.functions.replaceChildren(...state.functions.map(command=>new Option('='+command+'(')));
    store.set('lastWorkbook',this.id);this.render();
  }
  async open(action,body={}){
    if(this.busy||!await this.flush()){this.picker.value=this.id||'';return;}
    this.busy=true;
    try{
      const state=await this.request(action,body);
      this.grid.anchor=this.grid.end=[1,1];this.grid.filter=null;
      this.grid.element.scrollTop=this.grid.element.scrollLeft=0;
      this.receive(state);await this.list();this.status.textContent='Saved locally';
    }catch(error){this.status.textContent=error.message;this.picker.value=this.id||'';}
    finally{this.busy=false;}
  }
  render(){
    const nav=this.dialog.querySelector('[data-sheet-tabs]');nav.replaceChildren();
    for(const sheet of this.document?.sheets||[]){
      const tab=projectButton(sheet.name,()=>this.switch(sheet.id));
      tab.setAttribute('aria-pressed',String(sheet.id===this.sheet?.id));nav.append(tab);
    }
    for(const control of this.dialog.querySelectorAll('[data-needs-sheet]'))control.disabled=!this.sheet;
    this.dialog.querySelector('[data-sheet-empty]').hidden=Boolean(this.sheet);
    this.grid.draw();this.selectionChanged();
  }
  async switch(id){
    if(this.busy||id===this.sheetId||!await this.flush())return;
    this.sheetId=id;this.grid.anchor=this.grid.end=[1,1];this.grid.filter=null;
    this.grid.element.scrollTop=this.grid.element.scrollLeft=0;
    await this.calculate();
    this.render();
  }
  selectionChanged(){
    if(!this.sheet){this.formula.value='';this.jump.value='';return;}
    const address=sheetAddress(...this.grid.anchor);
    this.jump.value=this.grid.reference();
    if(document.activeElement!==this.formula)this.formula.value=this.sheet.cells[address]?.input||'';
    const data=this.values[address];
    this.formula.setAttribute('aria-invalid',String(Boolean(data?.error)));
    if(data?.error)this.status.textContent=data.validation?'This cell does not satisfy its validation rule.':address+' · '+data.value;
  }
  applyCells(fn){
    const [r,c,endRow,endCol]=this.grid.bounds();
    if((endRow-r+1)*(endCol-c+1)>10000)throw new Error('Select up to 10,000 cells to apply this change.');
    for(let row=r;row<=endRow;row++)for(let col=c;col<=endCol;col++){
      const address=sheetAddress(row,col),cell={...this.sheet.cells[address]};
      fn(cell);
      if(Object.keys(cell).length)this.sheet.cells[address]=cell;
      else delete this.sheet.cells[address];
    }
    this.changed();
  }
  formulaStart(){
    this.editing={sheet:this.sheet.id,address:sheetAddress(...this.grid.anchor)};
  }
  editFormula(initial){
    this.formulaStart();this.formula.focus();
    if(initial!==undefined)this.formula.value=initial;
    else this.formula.select();
  }
  formulaCommit(){
    const active=this.editing;
    this.editing=null;
    if(!active||!this.sheet||active.sheet!==this.sheet.id)return;
    const prior=this.sheet.cells[active.address]||{};
    if((prior.input||'')===this.formula.value)return;
    if(this.formula.value.length>8000){this.status.textContent='Cell text exceeds 8,000 characters.';return;}
    if(this.formula.value)this.sheet.cells[active.address]={...prior,input:this.formula.value};
    else{
      delete prior.input;
      if(!Object.keys(prior).length)delete this.sheet.cells[active.address];
    }
    this.changed();
  }
  changed(){
    this.epoch++;this.dirty=true;this.status.textContent='Unsaved changes';
    clearTimeout(this.timer);this.timer=setTimeout(()=>this.flush(),450);
    this.grid.draw();
  }
  async calculate(){
    const generation=++this.epoch;
    try{
      const state=await this.request('calculate',{document:this.document,sheet:this.sheetId});
      if(generation===this.epoch){this.values=state.values;this.grid.draw();this.selectionChanged();}
    }catch(error){this.status.textContent=error.message;}
  }
  async flush(){
    clearTimeout(this.timer);
    if(this.saving){if(!(await this.saving))return false;return this.flush();}
    if(!this.id||!this.dirty)return true;
    const epoch=this.epoch;
    this.saving=(async()=>{
      try{
        const saved=await this.request('save',{document:this.document,sheet:this.sheetId,
          revision:this.revision,name:this.name});
        this.revision=saved.revision;
        if(this.epoch===epoch){
          this.dirty=false;this.values=saved.values;this.grid.draw();this.selectionChanged();
          this.status.textContent='Saved locally';
        }
        return true;
      }catch(error){this.status.textContent=error.message;return false;}
      finally{this.saving=null;}
    })();
    return this.saving;
  }
  conditional(row,col,data){
    if(!data||data.error)return '';
    for(const rule of [...this.sheet.rules].reverse()){
      const grid=sheetRange(rule.range);
      if(!grid||row<grid[0]||col<grid[1]||row>grid[2]||col>grid[3])continue;
      const a=data.numeric&&rule.value!==''&&!Number.isNaN(Number(rule.value))?Number(data.value):String(data.value).toLowerCase();
      const b=typeof a==='number'?Number(rule.value):String(rule.value).toLowerCase();
      const real=({'=':a===b,'<>':a!==b,'<':a<b,'>':a>b,'<=':a<=b,'>=':a>=b,contains:String(a).includes(String(b))})[rule.op];
      if(real)return rule.color;
    }
    return '';
  }
  addSheet(label){
    if(this.document.sheets.length>=40)throw new Error('This workbook already has 40 sheets.');
    const names=new Set(this.document.sheets.map(sheet=>sheet.name.toLowerCase()));
    label=label.trim().slice(0,31)||'Sheet';
    let name=label,step=2;
    while(names.has(name.toLowerCase())){name=label.slice(0,27)+' '+step++;}
    const sheet={id:crypto.randomUUID().replaceAll('-',''),name,cells:{},freeze:[0,0],merges:[],rules:[],charts:[]};
    this.document.sheets.push(sheet);this.sheetId=sheet.id;this.grid.anchor=this.grid.end=[1,1];this.grid.filter=null;
    this.values={};this.render();this.changed();return sheet;
  }
  async renameSheet(){
    const old=this.sheet.name,value=await promptBox('Worksheet name',old,'Rename');
    if(!value||value===old)return;
    if(value.length>31||/[:\\/?*\[\]]/.test(value)||this.document.sheets.some(sheet=>sheet.name.toLowerCase()===value.toLowerCase())){
      toast('Use a distinct Excel-compatible name up to 31 characters');return;
    }
    const quote=name=>"'"+name.replaceAll("'","''")+"'";
    const escape=target=>target.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const pattern=new RegExp('(^|[^A-Za-z0-9_.])(?:'+escape(quote(old))+'|'+escape(old)+')!','gi');
    for(const sheet of this.document.sheets)for(const cell of Object.values(sheet.cells)){
      if(cell.input?.startsWith('='))cell.input=cell.input.split(/("(?:[^"]|"")*")/).map(
        (piece,index)=>index%2?piece:piece.replace(pattern,(_,prefix)=>prefix+quote(value)+'!')
      ).join('');
    }
    this.sheet.name=value;this.render();this.changed();
  }
  merge(){
    const bounds=this.grid.bounds(),range=this.grid.reference();
    const existing=this.sheet.merges.findIndex(value=>value===range||(()=>{
      const box=sheetRange(value);return box&&bounds[0]===bounds[2]&&bounds[1]===bounds[3]&&bounds[0]>=box[0]&&bounds[0]<=box[2]&&bounds[1]>=box[1]&&bounds[1]<=box[3];
    })());
    if(existing>=0){this.sheet.merges.splice(existing,1);this.changed();return;}
    if(!range.includes(':'))return toast('Select a cell range to merge.');
    if(this.sheet.merges.some(value=>{
      const box=sheetRange(value);
      return box&&bounds[0]<=box[2]&&bounds[2]>=box[0]&&bounds[1]<=box[3]&&bounds[3]>=box[1];
    }))return toast('The selection overlaps an existing merged range.');
    this.sheet.merges.push(range);this.changed();
  }
  async filter(){
    const query=await promptBox('Keep rows containing text in the selected column',this.grid.filter?.[1]||'','Apply',true);
    if(query===null)return;
    this.grid.filter=query?[this.grid.anchor[1],query.toLowerCase()]:null;this.grid.draw();
  }
  async import(file){
    if(!file)return;
    const name=await promptBox('Name for imported workbook',file.name.replace(/\.[^.]+$/,''),'Import');
    if(!name)return;
    try{
      if(file.name.toLowerCase().endsWith('.xlsx')){
        if(file.size>7*1024*1024)throw new Error('XLSX import is limited to 7 MiB.');
        const bytes=new Uint8Array(await file.arrayBuffer());let binary='';
        for(let offset=0;offset<bytes.length;offset+=8192)binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
        await this.open('import_xlsx',{name,data:btoa(binary)});
      }else{
        if(file.size>4*1024*1024)throw new Error('CSV import is limited to 4 MiB.');
        await this.open('import_csv',{name,text:await file.text()});
      }
    }catch(error){this.status.textContent=error.message;}
  }
  async export(mode){
    if(!await this.flush())return;
    try{
      const result=await fetch('/api/workbook_export?'+new URLSearchParams({id:this.id,sheet:this.sheetId,format:mode}));
      if(!result.ok)throw new Error((await result.json()).error||'Export failed');
      downloadCanvasFile(await result.blob(),this.name.replace(/[<>:"/\\|?*]/g,'-')+'.'+mode);
    }catch(error){this.status.textContent=error.message;}
  }
}

async function openWorkbooks(){
  if($('#workbook-workspace')||(D.role&&D.role!=='owner'))return;
  const dialog=overlay('workbook-workspace',`
    <header class="knowledge-head"><h2>Spreadsheets</h2><label>Workbook <select aria-label="Workbook" data-workbook-picker></select></label>
      <button class="btn sm" data-action="new">New workbook</button><button class="btn sm" data-action="import">Import CSV/XLSX</button>
      <button class="btn sm" data-action="close">Close</button></header>
    <div class="project-toolbar" data-command-row>
      <button class="btn sm" data-action="newSheet" data-needs-sheet>Add sheet</button><button class="btn sm" data-action="rename" data-needs-sheet>Rename sheet</button>
      <button class="btn sm" data-action="format" data-needs-sheet>Format</button><button class="btn sm" data-action="validation" data-needs-sheet>Validation</button>
      <button class="btn sm" data-action="rules" data-needs-sheet>Conditional format</button><button class="btn sm" data-action="freeze" data-needs-sheet>Freeze</button>
      <button class="btn sm" data-action="merge" data-needs-sheet>Merge / unmerge</button><button class="btn sm" data-action="filter" data-needs-sheet>Filter column</button>
      <button class="btn sm" data-action="sort" data-needs-sheet>Sort</button><button class="btn sm" data-action="chart" data-needs-sheet>New chart</button>
      <button class="btn sm" data-action="charts" data-needs-sheet>Charts</button><button class="btn sm" data-action="pivot" data-needs-sheet>Pivot</button>
      <button class="btn sm" data-action="csv" data-needs-sheet>CSV</button><button class="btn sm" data-action="xlsx" data-needs-sheet>XLSX</button>
      <button class="btn sm" data-action="copy" data-needs-sheet>Save copy</button>
    </div>
    <div class="sheet-formula-bar"><label>Cell or range <input data-sheet-address data-needs-sheet></label>
      <label>Formula or value <input aria-label="Formula or value" data-sheet-formula data-needs-sheet list="sheet-function-list" maxlength="8000" autocomplete="off"></label>
      <datalist id="sheet-function-list"></datalist></div>
    <div class="sheet-grid" data-sheet-grid tabindex="0" role="grid" aria-label="Worksheet cells"></div>
    <p data-sheet-empty>Open or create a workbook to start editing.</p>
    <nav class="project-toolbar" data-sheet-tabs aria-label="Worksheets"></nav><p aria-live="polite" data-workbook-status></p>
    <input type="file" accept=".csv,.xlsx" hidden>`,'workbook-dialog');
  const frame=dialog.querySelector('.dlg'),work=new WorkbookWorkspace(dialog),dismiss=dialog.close;
  frame.setAttribute('role','dialog');frame.setAttribute('aria-label','Spreadsheets');frame.setAttribute('aria-modal','true');
  dialog.close=async()=>{
    work.formulaCommit();
    if(!work.busy&&await work.flush()){work.grid.observer.disconnect();dismiss();$('#fWorkbooks').focus();}
  };
  const choose=dialog.querySelector('[type="file"]');
  const commands={
    close:()=>dialog.close(),new:async()=>{const name=await promptBox('New workbook name');if(name)work.open('create',{name});},
    import:()=>choose.click(),newSheet:async()=>{
      const name=await promptBox('Worksheet name');
      if(name)try{work.addSheet(name);}catch(error){work.status.textContent=error.message;}
    },
    rename:()=>work.renameSheet(),format:()=>work.tools.format(),validation:()=>work.tools.validation(),rules:()=>work.tools.rules(),
    freeze:()=>work.tools.freeze(),merge:()=>work.merge(),filter:()=>work.filter(),
    sort:button=>{const rect=button.getBoundingClientRect();menu(rect.left,rect.bottom,[{label:'Ascending',run:()=>work.tools.sort(false)},
      {label:'Descending',run:()=>work.tools.sort(true)}]);},
    chart:()=>work.tools.chart(),charts:()=>work.tools.charts(),pivot:()=>work.tools.pivot(),csv:()=>work.export('csv'),xlsx:()=>work.export('xlsx'),
    copy:async()=>{
      const name=await promptBox('Name for the workbook copy',work.name+' copy','Save copy');
      if(!name)return;
      try{await work.request('copy',{name,document:work.document});await work.list();work.status.textContent='Workbook copy saved';}
      catch(error){work.status.textContent=error.message;}
    },
  };
  dialog.onclick=event=>{const button=event.target.closest('[data-action]');if(button&&!button.disabled)commands[button.dataset.action]?.(button);};
  choose.onchange=()=>{work.import(choose.files[0]);choose.value='';};
  work.picker.onchange=()=>{if(work.picker.value)work.open('load',{id:work.picker.value});else work.picker.value=work.id||'';};
  work.formula.onfocus=()=>{if(work.sheet)work.formulaStart();};
  work.formula.onchange=()=>work.formulaCommit();
  work.formula.onkeydown=event=>{
    if(event.key==='Enter'){event.preventDefault();work.formulaCommit();work.grid.element.focus();}
  };
  work.jump.onkeydown=event=>{
    if(event.key!=='Enter')return;
    event.preventDefault();const value=sheetRange(work.jump.value);
    if(!value)return toast('Enter a cell or range such as A1:C4.');
    work.grid.select(value[0],value[1]);work.grid.select(value[2],value[3],true);
  };
  work.render();
  try{await work.list();const last=store.get('lastWorkbook');if(work.catalog.some(row=>row.id===last))await work.open('load',{id:last});}
  catch(error){work.status.textContent=error.message;}
}
$('#fWorkbooks').onclick=openWorkbooks;

async function hydrateWorkbookChart(node,reference){
  const match=reference.match(/^workbook:([a-f0-9]{32})#([a-f0-9]{32})#([a-f0-9]{32})$/);
  const body=node.querySelector('.note-embed-body');
  if(!match){body.textContent='Invalid workbook chart reference.';return;}
  try{
    const state=await api('/api/workbooks',{action:'load',id:match[1],sheet:match[2]});
    if(!node.isConnected)return;
    const sheet=state.document.sheets.find(sheet=>sheet.id===match[2]);
    const chart=sheet?.charts.find(chart=>chart.id===match[3]);
    if(!chart)throw new Error('The worksheet chart is missing.');
    node.querySelector('a').textContent=chart.title||'Spreadsheet chart';
    node.querySelector('a').removeAttribute('href');
    const canvas=projectNode('canvas');canvas.width=620;canvas.height=290;canvas.className='note-workbook-chart';
    canvas.setAttribute('aria-label',chart.title||chart.type+' spreadsheet chart');
    body.replaceChildren(canvas);workbookChart(canvas,chart,state.values);
  }catch(error){body.textContent=error.message;}
}
