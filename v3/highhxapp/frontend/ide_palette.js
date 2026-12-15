const IDE_ACTIONS=[
  ['open','Open project folder',()=>ideOpenFolder()],
  ['file','Go to file',()=>ideQuick()],
  ['search','Search project',()=>ideMode('search')],
  ['git','Open source control',()=>ideMode('git')],
  ['save','Save current file',()=>ideWrite(curTab(),true)],
  ['split','Toggle split editor',()=>ideSplit()],
  ['terminal','Toggle terminal',()=>ideToggleTerm()],
  ['debug','Open debugger',()=>launchWorkspace('debugger')],
  ['language','Open language tools',()=>openLanguageWorkspace()],
  ['format','Format using language server',()=>openLanguageWorkspace('format')],
  ['definition','Go to definition using language server',()=>openLanguageWorkspace('definition')],
  ['outline','Show document symbols',()=>CM.hooks.symbols(curPane()?.view)],
  ['processes','Open development tools',()=>launchWorkspace('development')],
  ['docker','Open Docker',()=>launchWorkspace('docker')],
  ['ssh','Open SSH development',()=>launchWorkspace('ssh')],
  ['minimap','Toggle minimap',()=>{store.set('ide-minimap',!store.get('ide-minimap',false));ideLayout();}]
];
const IDE_DEFAULT_KEYS={palette:'Mod+Shift+P'};
const ideShortcutMap=()=>({...IDE_DEFAULT_KEYS,...store.get('ide-shortcuts',{})});

function ideChord(event){
  const mods=[];
  if(event.metaKey||event.ctrlKey)mods.push('Mod');
  if(event.altKey)mods.push('Alt');
  if(event.shiftKey)mods.push('Shift');
  if(['Control','Meta','Shift','Alt'].includes(event.key))return '';
  const key=event.code==='Space'?'Space':event.key.length===1?event.key.toUpperCase():event.key;
  return [...mods,key].join('+');
}

function openIDECommands(){
  if($('#ide-command-palette')||view!=='ide')return;
  const dialog=overlay('ide-command-palette',`
    <header class="knowledge-head"><h2>Commands</h2><button class="btn sm" data-keys>Keyboard shortcuts</button><button class="btn sm" data-close>Close</button></header>
    <label>Filter commands <input data-search autocomplete="off"></label><div aria-label="Matching commands" data-results></div>`,'ide-palette-dialog');
  const frame=dialog.querySelector('.dlg');
  frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','IDE commands');
  const search=dialog.querySelector('[data-search]'),results=dialog.querySelector('[data-results]');
  const render=()=>{
    const keys=ideShortcutMap(),query=search.value.toLowerCase().trim();
    const rows=IDE_ACTIONS.filter(([,label])=>query.split(/\s+/).every(word=>label.toLowerCase().includes(word)));
    results.replaceChildren(...rows.map(([id,label,run])=>{
      const button=projectButton(label,()=>{dialog.close();Promise.resolve().then(run).catch(error=>toast(error.message));});
      if(keys[id])button.append(projectNode('kbd',keys[id]));return button;
    }));
    if(!rows.length)results.append(projectNode('p','No matching commands.'));
  };
  search.oninput=render;
  dialog.onkeydown=event=>{
    const items=Array.from(results.querySelectorAll('button'));
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault();
      const index=items.indexOf(document.activeElement);
      items[Math.max(0,Math.min(items.length-1,index+(event.key==='ArrowDown'?1:-1)))]?.focus();
    }else if(event.target===search&&event.key==='Enter')items[0]?.click();
    else if(event.key==='Escape')dialog.close();
  };
  dialog.querySelector('[data-close]').onclick=dialog.close;
  dialog.querySelector('[data-keys]').onclick=()=>{dialog.close();editIDEShortcuts();};
  render();search.focus();
}

function editIDEShortcuts(){
  const forms=new ProjectEditor(null),setup=forms.form('ide-shortcuts','IDE keyboard shortcuts',`
    <p>Click a field and press a key combination. Use Delete to clear a shortcut.</p><div data-bindings></div>`);
  const bindings=setup.form.querySelector('[data-bindings]'),keys=ideShortcutMap();
  const controls=[];
  for(const [id,label] of [['palette','Open command palette'],...IDE_ACTIONS]){
    const input=projectNode('input'),field=projectNode('label',label);
    input.value=keys[id]||'';input.readOnly=true;
    input.onkeydown=event=>{
      if(event.key==='Tab'||event.key==='Escape')return;
      event.preventDefault();event.stopImmediatePropagation();
      if(['Backspace','Delete'].includes(event.key)&&!event.altKey&&!event.ctrlKey&&!event.metaKey){input.value='';return;}
      const shortcut=ideChord(event);
      if(shortcut&&(event.ctrlKey||event.metaKey||event.altKey||/^F\d+$/.test(event.key)))input.value=shortcut;
    };
    controls.push([id,input]);field.append(input);bindings.append(field);
  }
  forms.submit(setup,async()=>{
    const slots=new Set();
    for(const [,field] of controls){
      if(field.value&&slots.has(field.value))throw new Error('Each command must have a distinct shortcut.');
      if(field.value)slots.add(field.value);
    }
    store.set('ide-shortcuts',Object.fromEntries(controls.map(([id,input])=>[id,input.value])));
    toast('IDE shortcuts saved.');
  });
}

function routeIDEShortcut(event){
  if(view!=='ide'||document.querySelector('.overlay'))return false;
  const chord=ideChord(event);
  if(!chord)return false;
  const key=Object.entries(ideShortcutMap()).find(([,value])=>value===chord)?.[0];
  if(!key)return false;
  const run=key==='palette'?openIDECommands:IDE_ACTIONS.find(([id])=>id===key)?.[2];
  if(!run)return false;
  event.preventDefault();event.stopImmediatePropagation();
  Promise.resolve().then(run).catch(error=>toast(error.message));return true;
}

class IDEMinimap {
  constructor(pane){
    this.pane=pane;this.view=pane.view;
    this.canvas=projectNode('canvas',null,'ide-minimap');
    this.canvas.tabIndex=0;this.canvas.setAttribute('aria-label','Editor minimap. Use the arrow keys to move through the file.');
    pane.body.classList.add('has-minimap');pane.body.append(this.canvas);
    this.canvas.onpointerdown=event=>{
      const bounds=this.canvas.getBoundingClientRect();
      this.jump((event.clientY-bounds.top)/bounds.height);
      this.canvas.setPointerCapture(event.pointerId);
    };
    this.canvas.onpointermove=event=>{
      if(!this.canvas.hasPointerCapture(event.pointerId))return;
      const bounds=this.canvas.getBoundingClientRect();this.jump((event.clientY-bounds.top)/bounds.height);
    };
    this.canvas.onkeydown=event=>{
      if(!['ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(event.key))return;
      event.preventDefault();event.stopPropagation();
      const fraction=this.view.state.doc.lineAt(this.view.state.selection.main.head).number/this.view.state.doc.lines;
      const offsets={ArrowUp:-.025,ArrowDown:.025,PageUp:-.15,PageDown:.15};
      this.jump(event.key==='Home'?0:event.key==='End'?1:fraction+offsets[event.key]);
    };
    this.scroll=()=>this.draw();
    this.view.scrollDOM.addEventListener('scroll',this.scroll,{passive:true});
    this.observer=new ResizeObserver(()=>this.draw());
    this.observer.observe(this.canvas);this.draw();
  }
  jump(ratio){
    const doc=this.view.state.doc;
    const line=doc.line(Math.max(1,Math.min(doc.lines,1+Math.round((doc.lines-1)*ratio))));
    this.view.dispatch({selection:{anchor:line.from},scrollIntoView:true});this.draw();
  }
  destroy(){
    this.observer.disconnect();this.view.scrollDOM.removeEventListener('scroll',this.scroll);this.canvas.remove();
    this.pane.body.classList.remove('has-minimap');
  }
  draw(){
    const canvas=this.canvas,width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    const ratio=Math.min(2,devicePixelRatio||1);canvas.width=width*ratio;canvas.height=height*ratio;
    const context=canvas.getContext('2d'),doc=this.view.state.doc;
    context.scale(ratio,ratio);
    const style=getComputedStyle(canvas);
    context.fillStyle=style.color;
    const stride=Math.max(1,Math.ceil(doc.lines/Math.ceil(height)));
    for(let n=1;n<=doc.lines;n+=stride){
      const text=doc.line(n).text.slice(0,180),trimmed=text.trim();
      if(!trimmed)continue;
      const indent=text.length-text.trimStart().length;
      const x=Math.min(width-8,4+indent*.6);
      context.globalAlpha=.48;
      context.fillRect(x,(n-1)*height/doc.lines,Math.min(width-x-5,trimmed.length*.49),Math.max(1,height/doc.lines*.62));
    }
    const state=this.view;
    const top=doc.lineAt(state.viewport.from).number,bottom=doc.lineAt(state.viewport.to).number;
    context.globalAlpha=.23;context.fillStyle=style.borderLeftColor;
    context.fillRect(0,(top-1)*height/doc.lines,width,Math.max(4,(bottom-top+1)*height/doc.lines));
  }
}
