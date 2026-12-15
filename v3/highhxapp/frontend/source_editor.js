/* Edit the stored Markdown directly, with the same renderer used by note blocks. */
async function openMarkdownSource() {
  if (!cur || view !== 'note' || $('#markdown-source') || openMarkdownSource.loading) return;
  const current = cur;
  openMarkdownSource.loading = true;
  try {
    await flush();
    if (cur !== current || dirty || cur.hold) return;
    const path = cur.path;
    const original = await api('/api/note?raw=1&path=' + encodeURIComponent(path));
    if (cur !== current) return;
    const dialog = overlay('markdown-source', `
      <header class="knowledge-head"><h2 id="markdown-source-title">Markdown source</h2>
        <button class="btn sm" data-close>Close</button></header>
      <div class="source-panes">
        <label>Source<textarea spellcheck="false"></textarea></label>
        <section aria-label="Markdown preview" class="source-preview md"></section>
      </div>
      <footer><p aria-live="polite" data-status></p><button class="btn pri" data-save>Save Markdown</button></footer>`, 'source-dialog');
    const frame = dialog.querySelector('.dlg');
    frame.setAttribute('role', 'dialog');
    frame.setAttribute('aria-modal', 'true');
    frame.setAttribute('aria-labelledby', 'markdown-source-title');
    const source = dialog.querySelector('textarea');
    const preview = dialog.querySelector('.source-preview');
    enablePreviewFootnotes(preview);
    const saveButton = dialog.querySelector('[data-save]');
    const status = dialog.querySelector('[data-status]');
    const trigger = document.activeElement;
    let savingSource = false, timer;
    source.value = original.content;
    source.readOnly = D.role === 'view';
    saveButton.hidden = source.readOnly;
    const tools=highhElement('div',{className:'project-toolbar'}),stats=highhElement('small');
    const theme=highhElement('select',{attrs:{'aria-label':'Document theme'}}),paper=highhElement('select',{attrs:{'aria-label':'Print layout'}});
    const localKey='source-style-'+path;
    for(const t of ['System','Book','Journal','Mono'])theme.add(new Option(t,t));
    for(const t of ['A4','Letter','A5'])paper.add(new Option(t,t));
    const css=highhElement('textarea',{attrs:{rows:3,'aria-label':'Document CSS',placeholder:'h1 { color: teal; } p { line-height: 1.6; }'}});
    const style=highhElement('style'),settings=store.get(localKey,{});
    theme.value=settings.theme||'System';paper.value=settings.paper||'A4';css.value=settings.css||'';
    const typewriter=highhElement('input',{attrs:{type:'checkbox'}});
    typewriter.checked=store.get('source-center',false);
    const center=()=>{
      if(!typewriter.checked)return;
      const mirror=highhElement('div',{text:source.value.slice(0,source.selectionStart)+'\u200b'});
      const computed=getComputedStyle(source);
      Object.assign(mirror.style,{position:'fixed',visibility:'hidden',font:computed.font,lineHeight:computed.lineHeight,
        whiteSpace:'pre-wrap',overflowWrap:'break-word',width:(source.clientWidth-parseFloat(computed.paddingLeft)-parseFloat(computed.paddingRight))+'px'});
      frame.append(mirror);source.scrollTop=mirror.offsetHeight-source.clientHeight/2;mirror.remove();
    };
    typewriter.onchange=()=>{store.set('source-center',typewriter.checked);center();};
    for(const event of ['input','keyup','click'])source.addEventListener(event,center);
    function rules(){
      const base=({Book:'font:18px/1.65 Georgia,serif',Journal:'font:17px/1.7 system-ui',Mono:'font:15px/1.65 monospace'})[theme.value]||'';
      const result=['article{'+base+'}'];
      const sheet=new CSSStyleSheet();sheet.replaceSync(css.value);
      for(const rule of sheet.cssRules){
        if(!/^(article|h[1-6]|p|a|pre|code|blockquote|table|th|td|li|ul|ol|strong|em)$/.test(rule.selectorText))throw Error('Use one document element selector per CSS rule.');
        for(const prop of rule.style){
          if(!/^(color|background-color|font-family|font-weight|font-style|font-size|line-height|letter-spacing|text-align|text-indent|margin(-bottom|-top)?|padding|border(-bottom)?|text-decoration)$/.test(prop)||/[<>\\]|url\s*\(/i.test(rule.style.getPropertyValue(prop)))throw Error('Unsupported document CSS property or value: '+prop);
        }
        result.push(rule.selectorText+'{'+rule.style.cssText+'}');
      }
      return result;
    }
    function update(){
      try{
        style.textContent=rules().map(rule=>'#markdown-source .source-preview'+(rule.startsWith('article{')?rule.slice(7):' '+rule)).join('\n')+'@page{size:'+paper.value+';margin:18mm}';
        store.set(localKey,{css:css.value,theme:theme.value,paper:paper.value});status.textContent='';
      }catch(e){status.textContent=e.message;}
    }
    theme.onchange=paper.onchange=css.onchange=update;
    const insert=text=>{
      if(source.readOnly)return;
      source.setRangeText('\n'+text+'\n',source.selectionStart,source.selectionEnd,'end');
      source.dispatchEvent(new Event('input'));source.focus();
    };
    const formats=highhElement('select',{attrs:{'aria-label':'Insert Markdown'}});
    const examples={Table:'| Topic | Value |\n| --- | ---: |\n| Total | 0 |',Code:'```js\nconst result = 42;\n```',Equation:'$$\n\\frac{x^2}{2}\n$$',Mermaid:'```mermaid\nflowchart LR\nA[Start] --> B[Finish]\n```'};
    for(const name in examples)formats.add(new Option(name,name));
    const exportDoc=async kind=>{
      try{
        clearTimeout(timer);
        const draft=source.value;
        await render();
        if(!dialog.isConnected||draft!==source.value)throw Error('Draft changed during rendering. Export again.');
        update();
        if(kind==='docx'){
          const result=await api('/api/markdown_docx',{path,text:source.value});
          workspaceDownload(Uint8Array.from(atob(result.bytes),c=>c.charCodeAt(0)),'document.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document');
          status.textContent=result.warnings.join(' · ');return;
        }
        if(kind==='print'){if(nat)post({type:'printMarkdown'});else window.print();return;}
        const doc=preview.cloneNode(true);
        doc.querySelectorAll('button,iframe,script').forEach(node=>node.remove());
        for(const img of doc.querySelectorAll('img')){
          if(!img.getAttribute('src')?.startsWith('/api/'))continue;
          const response=await fetch(img.src);
          if(!response.ok)continue;
          const blob=await response.blob();
          if(!/^image\/(png|jpeg|webp|gif)$/.test(blob.type))continue;
          img.src=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);});
        }
        const html='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><title>Document</title><style>article{margin:auto;max-width:48rem}img,svg{max-width:100%}table{border-collapse:collapse}td,th{padding:.4em;border:1px solid}.tk{color:#7263ac}.ts{color:#21824d}'+rules().join('')+'</style><article>'+doc.innerHTML+'</article>';
        workspaceDownload(html,'document.html','text/html');
      }catch(e){status.textContent=e.message;}
    };
    tools.append(highhElement('label',{text:'Typewriter ',children:[typewriter]}),theme,paper,
      ...(source.readOnly?[]:[formats,highhButton('Insert',()=>insert(examples[formats.value]))]),
      highhButton('Print / PDF',()=>exportDoc('print')),highhButton('HTML',()=>exportDoc('html')),highhButton('DOCX',()=>exportDoc('docx')));
    frame.querySelector('.source-panes').before(tools,highhElement('details',{children:[highhElement('summary',{text:'Custom document CSS · element typography, colors and spacing'}),css]}),stats,style);
    update();
    const render = () => {
      const words=source.value.match(/[\p{L}\p{N}]+/gu)?.length||0;
      stats.textContent=words+' words · '+source.value.length+' characters · '+source.value.split('\n').length+' lines · '+Math.ceil(words/220)+' min read';
      preview.innerHTML = MD.render(source.value.replace(/^---[ \t]*\r?\n[\s\S]*?^---[ \t]*(?:\r?\n|$)/m,matched=>source.value.startsWith(matched)?'':matched), { resolve: wikiResolve, embeds: true });
      return Promise.all([hydrateNoteDiagrams(preview),hydrateNoteEmbeds(preview,path)]);
    };
    const close = dialog.close;
    dialog.close = async () => {
      if (savingSource) return;
      if (source.value !== original.content &&
          !(await confirmBox('Discard unsaved Markdown changes?', 'Discard', true))) return;
      clearTimeout(timer);
      close();
      trigger?.focus();
    };
    dialog.querySelector('[data-close]').onclick = dialog.close;
    source.oninput = () => { clearTimeout(timer); timer = setTimeout(render, 100); };
    saveButton.onclick = async () => {
      if (savingSource) return;
      if (source.value === original.content) return dialog.close();
      savingSource = true;
      saveButton.disabled = true;
      source.readOnly = true;
      status.textContent = 'Saving…';
      try {
        const result = await api('/api/save', { path, content: source.value, base: original.mtime, raw: true });
        if (result.conflict) {
          status.textContent = 'This note changed on disk. Copy this draft before closing and reopening the note.';
          return;
        }
        clearTimeout(timer);
        close();
        trigger?.focus();
        if (cur === current) {
          cur = null;
          await openNote(result.path);
        }
        await loadTree();
      } catch (error) {
        if (dialog.isConnected) status.textContent = error.message;
        else toast(error.message);
      } finally {
        savingSource = false;
        saveButton.disabled = false;
        source.readOnly = false;
      }
    };
    render();
    source.focus();
  } catch (error) {
    toast(error.message);
  } finally {
    openMarkdownSource.loading = false;
  }
}

$('#bSource').onclick = openMarkdownSource;
