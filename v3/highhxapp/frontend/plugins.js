/* ═════════ Plugins: small tools that add buttons, / commands, code actions and Home cards ═════════ */
var Jot = (function () {
  const reg = [], listeners = {}; let off = new Set(), loadingFile = '';
  const J = {
    version: 1, api: (...a) => api(...a), toast: (...a) => toast(...a), openNote: p => openNote(p), esc: s => esc(s),
    notes: () => allNotes(), current: () => cur, text: () => (cur ? fullText() : ''), overlay: (h, c) => overlay('pdlg', h, c), menu: (x, y, i) => menu(x, y, i),
    insert(text) { if (!cur) return toast('Open a note first'); blocks.push({ t: 'text', text }); renderBlocks(); markDirty(); },
    async run(lang, code, stdin) { return api('/api/run', { lang, code, stdin: stdin || '' }); },
    store: { async get(id, dflt) { try { const r = await api('/api/pdata?id=' + encodeURIComponent(id)); return r.data == null ? dflt : r.data; } catch (e) { return dflt; } }, set(id, data) { return api('/api/pdata', { id, data }); } },
    on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    emit(ev, arg) { (listeners[ev] || []).forEach(fn => { try { fn(arg); } catch (e) { console.warn('plugin', e); } }); reg.forEach(p => { if (p.active && p.def['on' + ev[0].toUpperCase() + ev.slice(1)]) { try { p.def['on' + ev[0].toUpperCase() + ev.slice(1)](arg, J); } catch (e) { p.err = String(e.message || e); } } }); },
    plugins: () => reg,
    async reloadFile(file, src) {
      for (let i = reg.length - 1; i >= 0; i--) if (reg[i].file === file) { deactivate(reg[i]); reg.splice(i, 1); }
      let err = '';
      try { const defs=await PluginIsolation.load(file,src,J); loadingFile=file;defs.forEach(def=>J.plugin(def)); } catch (e) { err = String(e.message || e); }
      loadingFile = '';
      const mine = reg.filter(p=>p.file===file); if(!mine.length)PluginIsolation.stop(file); if (!mine.length) reg.push({ id: file, name: file, desc: '', file, active: false, err: err || 'This file did not call Jot.plugin({ … }), so nothing was added.', def: {}, undo: [] });
      else if (err) mine.forEach(m => { if (!m.err) m.err = err; });
      return reg.find(x => x.file === file);
    },
    removeFile(file) { PluginIsolation.stop(file); for (let i = reg.length - 1; i >= 0; i--) if (reg[i].file === file) { deactivate(reg[i]); reg.splice(i, 1); } },
    plugin(def) {
      const id = String(def.id || def.name || loadingFile || 'plugin').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 40);
      if (reg.some(p => p.id === id)) return;
      const p = { id, def, name: def.name || id, desc: def.desc || '', builtin: !loadingFile, file: loadingFile, active: false, err: '', undo: [] }; reg.push(p);
      if (!off.has(id)) activate(p);
    },
    async load() {
      let r = { user: [], off: [] }; try { r = await api('/api/plugins'); } catch (e) {}
      off = new Set(r.off || []); J.dir = r.dir || ''; BUILTIN.forEach(f => { try { f(J); } catch (e) { console.warn(e); } });
      await Promise.all(r.user.map(async u=>{
        if(u.trusted!==true){reg.push({id:u.file,name:u.file,desc:'Requires review',file:u.file,active:false,untrusted:true,sha:u.sha,src0:u.src,def:{},undo:[]});return;}
        const entry=await J.reloadFile(u.file,u.src);entry.src0=u.src;
      }));
      const nu = reg.filter(x => x.untrusted).length; if (nu) setTimeout(() => toast(nu + ' plugin' + (nu > 1 ? 's need' : ' needs') + ' your OK before ' + (nu > 1 ? 'they' : 'it') + ' can run. Open Code → Plugins to review.', 7000), 1800);
    },
    async setOn(id,on){
      const p=reg.find(x=>x.id===id);
      if(!p||p.untrusted){toast('Review the plugin before enabling it.');return;}
      const next=new Set(off);
      if(on)next.delete(id);else next.add(id);
      try{await api('/api/plugins_off',{off:[...next]});}
      catch(error){toast(error.message,5000);return;}
      off=next;
      if(p.active!==on)on?activate(p):deactivate(p);
    },
    isOn: id => !off.has(id),
    cards(host) { reg.forEach(p => { if (p.active && p.def.home) { const c = document.createElement('div'); c.className = 'hcard'; c.dataset.plugin = p.id; host.appendChild(c); try { p.def.home(c, J); } catch (e) { c.innerHTML = '<h4>' + esc(p.name) + '</h4><div class="hmuted">' + esc(e.message) + '</div>'; } } }); if(typeof PackageExtensions!=='undefined')PackageExtensions.cards(host); },
    codeActions(lang) { const out = []; reg.forEach(p => { if (p.active && p.def.code) p.def.code.forEach(a => { if (!a.when || a.when(lang)) out.push(a); }); }); return out; }
  };
  function activate(p) {
    const d = p.def; p.active = true; p.err = '';
    try {
      if (d.style) { const s = document.createElement('style'); s.textContent = d.style; document.head.appendChild(s); p.undo.push(() => s.remove()); }
      (d.slash || []).forEach(x => { const it = Object.assign({}, x, { _p: p.id }); SLASH.push(it); p.undo.push(() => { const i = SLASH.indexOf(it); if (i >= 0) SLASH.splice(i, 1); }); });
      (d.buttons || []).forEach(bt => { const b = document.createElement('button'); b.className = 'ib pbtn' + (view === 'note' || view === 'empty' ? '' : ' hide'); b.title = bt.title || p.name; b.innerHTML = bt.icon && bt.icon.startsWith('<') ? bt.icon : '<span style="font-size:13px;font-weight:700">' + esc(bt.icon || '◆') + '</span>'; b.onclick = () => { try { bt.onClick(J); } catch (e) { toast(p.name + ': ' + e.message); } }; $('#bListen').before(b); p.undo.push(() => b.remove()); });
      if (d.onLoad) { const r = d.onLoad(J); if (typeof r === 'function') p.undo.push(r); }
    } catch (e) { p.err = String(e.message || e); }
  }
  function deactivate(p) { p.active = false; p.undo.splice(0).forEach(f => { try { f(); } catch (e) {} }); try { p.def.onUnload && p.def.onUnload(J); } catch (e) {} }
  const BUILTIN = [];
  J._builtin = f => BUILTIN.push(f);
  return J;
})();

/* ----- code blocks: copy, language picker, plugin actions (Run) ----- */
const CODE_LANGS = ['python', 'javascript', 'typescript', 'bash', 'ruby', 'php', 'perl', 'lua', 'r', 'go', 'rust', 'c', 'cpp', 'swift', 'java', 'kotlin', 'dart', 'elixir', 'haskell', 'julia', 'scala', 'zig', 'nim', 'awk', 'sql', 'applescript', 'powershell', 'json', 'yaml', 'html', 'css', 'markdown', ''];
function setFenceLang(b, n, lang) {
  const ls = b.text.split('\n'); let open = true, k = -1;
  for (let i = 0; i < ls.length; i++) if (/^```/.test(ls[i])) { if (open) { k++; if (k === n) { ls[i] = '```' + lang; break; } } open = !open; }
  b.text = ls.join('\n');
}
function hydrateCode(el, b) {
  el.querySelectorAll('pre[data-lang]').forEach((pre, n) => {
    const lang = pre.dataset.lang || '', bar = document.createElement('div'); bar.className = 'cbar'; bar.contentEditable = 'false';
    const cp = document.createElement('button'); cp.className = 'cb-copy'; cp.onclick = e => { e.stopPropagation(); navigator.clipboard.writeText(pre.querySelector('code').textContent).then(() => { cp.classList.add('ok'); setTimeout(() => cp.classList.remove('ok'), 1200); }); };
    Jot.codeActions(lang).forEach(a => { const bt = document.createElement('button'); bt.className = 'cb-' + (a.id || 'x'); if (a.label) bt.dataset.t = a.label; bt.onclick = e => { e.stopPropagation(); try { a.run({ lang, code: pre.querySelector('code').textContent, pre, btn: bt, block: el.closest('.blk'), Jot }); } catch (er) { toast(er.message); } }; bar.appendChild(bt); });
    bar.appendChild(cp); pre.appendChild(bar);
    pre.addEventListener('click', e => { if (e.target === pre && e.offsetY < 26 && e.offsetX < 160) { e.stopPropagation(); const r = pre.getBoundingClientRect(); menu(r.left + 10, r.top + 26, CODE_LANGS.map(l => ({ label: l || 'plain text', on: l === lang, run: () => { setFenceLang(b, n, l); renderMd(el, b); markDirty(); } }))); } });
  });
}

/* ----- built-in plugin 1: Run code ----- */
Jot._builtin(J => J.plugin({
  id: 'run-code', name: 'Run code', desc: 'A Run button on code blocks. Works with Python, JavaScript, TypeScript, Bash, Go, Rust, C, C++, Java, Swift, Ruby, PHP, Perl, Lua, R, SQL, Kotlin, Dart, Elixir, Haskell, Julia and more. It uses what is installed on your Mac.',
  code: [{
    id: 'run', label: '▶ Run', when: l => !!l && /^(python|py|python3|javascript|js|jsx|mjs|node|typescript|ts|tsx|bash|sh|shell|zsh|ruby|rb|php|perl|pl|lua|r|go|golang|rust|rs|c|cpp|c\+\+|cc|cxx|swift|java|kotlin|kt|dart|elixir|ex|exs|haskell|hs|julia|jl|scala|zig|nim|awk|sql|sqlite|applescript|osascript|powershell|pwsh|ps1|console)$/.test(l),
    async run({ lang, code, btn, pre, Jot }) {
      btn.classList.add('busy');
      try {
        const r = await Jot.run(lang, code); const old = pre.nextElementSibling; if (old && old.classList.contains('cout')) old.remove();
        const d = document.createElement('div'); d.className = 'cout'; d.contentEditable = 'false';
        d.innerHTML = '<div class="ch"><b>Output</b><span>' + esc(r.lang || lang) + '</span><span>' + (r.ms >= 1000 ? (r.ms / 1000).toFixed(1) + ' s' : r.ms + ' ms') + '</span><span class="' + (r.ok ? 'good' : 'bad') + '">' + (r.ok ? 'finished' : r.missing ? 'not installed' : r.timeout ? 'stopped' : 'exit ' + r.code) + '</span><span class="sp"></span><button class="cx">✕</button></div>' + (r.out ? '<pre>' + esc(r.out) + '</pre>' : '') + (r.err ? '<pre class="er">' + esc(r.err) + '</pre>' : '') + (!r.out && !r.err ? '<pre style="color:var(--mute)">(no output)</pre>' : '');
        d.querySelector('.cx').onclick = e => { e.stopPropagation(); d.remove(); }; d.onclick = e => e.stopPropagation(); pre.after(d);
      } catch (e) { toast(e.message, 5000); } finally { btn.classList.remove('busy'); }
    }
  }]
}));

/* ----- built-in plugin 2: Snippets ----- */
const SNIP_DEFAULT = [
  { name: 'Standup', text: '## Standup {{date}}\n**Yesterday**\n- \n\n**Today**\n- \n\n**Blockers**\n- ' },
  { name: 'Bug report', text: '## Bug: \n**What happened**\n\n**What I expected**\n\n**Steps to reproduce**\n1. \n\n**Environment**\n- ' },
  { name: 'Pull request', text: '## What changed\n\n## Why\n\n## How to test\n- [ ] \n\n## Screenshots' },
  { name: 'Meeting', text: '## Meeting {{date}}\n**With:** \n\n## Agenda\n- \n\n## Notes\n\n## Action items\n- [ ] ' },
  { name: 'Weekly review', text: '## Week of {{date}}\n**Wins**\n- \n\n**What slipped**\n- \n\n**Next week**\n- [ ] ' },
  { name: 'Decision', text: '## Decision: \n**Context**\n\n**Options**\n1. \n\n**Decision**\n\n**Why**' }
];
Jot._builtin(J => {
  let list = null;
  const expand = t => t.replace(/\{\{date\}\}/g, dkey(new Date())).replace(/\{\{time\}\}/g, new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  const items = () => (list || []).map(s => ({ l: 'Snippet: ' + s.name, s: '📋', fn: () => expand(s.text), _p: 'snippets', _snip: 1 }));
  const sync = () => { for (let i = SLASH.length - 1; i >= 0; i--) if (SLASH[i]._snip) SLASH.splice(i, 1); if (J.isOn('snippets')) SLASH.push(...items()); };
  J.plugin({
    id: 'snippets', name: 'Snippets', desc: 'Saved templates. Type / and the snippet name (like /standup) to insert one. Use {{date}} and {{time}} inside.',
    async onLoad() { list = await J.store.get('snippets', null); if (!list) { list = SNIP_DEFAULT; J.store.set('snippets', list); } sync(); return () => { for (let i = SLASH.length - 1; i >= 0; i--) if (SLASH[i]._snip) SLASH.splice(i, 1); }; },
    settings(box) {
      const draw = () => {
        box.innerHTML = list.map((s, i) => '<div class="snp" data-i="' + i + '"><input class="inl" value="' + esc(s.name) + '" data-k="name"><textarea class="inl" rows="3" data-k="text">' + esc(s.text) + '</textarea><button class="btn sm" data-del="' + i + '">Delete</button></div>').join('') + '<button class="btn sm" id="snadd">+ New snippet</button>';
        box.querySelectorAll('[data-k]').forEach(f => f.onchange = () => { list[+f.closest('.snp').dataset.i][f.dataset.k] = f.value; J.store.set('snippets', list); sync(); });
        box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { list.splice(+b.dataset.del, 1); J.store.set('snippets', list); sync(); draw(); });
        box.querySelector('#snadd').onclick = () => { list.push({ name: 'New snippet', text: '' }); J.store.set('snippets', list); sync(); draw(); };
      }; draw();
    }
  });
});

/* ----- built-in plugin 3: Pomodoro focus timer ----- */
Jot._builtin(J => {
  let T = null, cfg = { focus: 25, rest: 5, long: 15, goal: 100, sessions: [] }; const pill = () => document.getElementById('pomo');
  let ready;
  const today=()=>cfg.sessions.filter(entry=>new Date(entry.at).toDateString()===new Date().toDateString());
  function settings(box){
    const progress=highhElement('progress',{attrs:{'aria-label':'Daily focus goal'}});
    const summary=highhElement('p');
    const refresh=()=>{
      const minutes=today().reduce((sum,row)=>sum+row.minutes,0);
      progress.max=cfg.goal;progress.value=minutes;
      summary.textContent=minutes+' of '+cfg.goal+' minutes today · '+today().length+' sessions';
    };
    const fields=highhElement('div',{className:'project-toolbar'});
    for(const [key,label,max] of [['focus','Focus',180],['rest','Short break',60],['long','Long break',90],['goal','Daily goal',1440]]){
      const input=highhElement('input',{attrs:{type:'number',min:1,max,required:'',value:cfg[key]}});
      input.onchange=async()=>{
        if(!input.reportValidity()){input.value=cfg[key];return;}
        cfg[key]=input.valueAsNumber;
        refresh();
        try{await J.store.set('pomodoro',cfg);}
        catch(error){toast('Focus settings could not be saved. '+error.message);}
      };
      fields.append(highhElement('label',{text:label+' (min) ',children:[input]}));
    }
    const history=highhElement('details',{children:[highhElement('summary',{text:'Completed sessions · '+cfg.sessions.length}),
      ...cfg.sessions.slice(0,50).map(row=>highhElement('p',{text:new Date(row.at).toLocaleString()+' · '+row.minutes+' min · '+row.title}))]});
    box.replaceChildren(fields,highhElement('p',{text:'Every fourth completed focus session today starts a long break.'}),progress,summary,history);
    refresh();
  }
  let plan=null,sound=null,scheduled=null;
  window.__focusWarning=event=>toast(event.message,5000);
  function updateFocus(){
    const active=T?.mode==='focus'&&!T.paused;
    if(nat)post({type:'focusTick',title:T?(T.paused?'Ⅱ ':T.mode==='focus'?'◉ ':'☕ ')+fmt(Math.max(0,T.left)):'',...(active&&plan?.enabled?plan.rules:{})});
    if(!active&&sound){sound.close();sound=null;}
    if(active&&plan?.sound&&plan.sound!=='Silent'&&!sound){
      sound=new AudioContext();
      const node=sound.createBufferSource(),track=sound.createBuffer(1,sound.sampleRate*5,sound.sampleRate);
      const samples=track.getChannelData(0);
      let previous=0;
      for(let i=0;i<samples.length;i++){
        const random=Math.random()*2-1;previous=.985*previous+.015*random;
        samples[i]=plan.sound==='Ocean'?previous*.52*(.7+.3*Math.cos(i*2*Math.PI/samples.length)):random*.028;
      }
      node.buffer=track;node.loop=true;node.connect(sound.destination);node.start();
    }
    if(!T)plan=null;
  }
  function focusTools(body,panel,title){
    const el=highhElement,btn=highhButton,bar=(...children)=>el('div',{className:'project-toolbar',children});
    const field=(name,type='text')=>el('input',{attrs:{type,placeholder:name,'aria-label':name}});
    const selector=(label,options)=>{
      const select=el('select',{attrs:{'aria-label':label}});
      options.forEach(v=>select.add(new Option(v,v)));return select;
    };
    const profile=field('Profile name'),apps=field('App bundle IDs, separated by commas'),sites=field('Domains, separated by commas');
    const appMode=selector('App policy',['Hide listed apps','Allow listed apps only']);
    const siteMode=selector('Site policy',['Hide listed sites','Allow listed sites only']);
    const enabled=field('Enable foreground restrictions','checkbox'),ambient=selector('Ambient audio',['Silent','Ocean','White noise']);
    const date=field('Schedule start','datetime-local'),projects=selector('Project',[]),tasks=selector('Task',[]);
    const info=el('p',{attrs:{role:'status'}}),picker=selector('Focus profiles',[]);
    const profiles=store.get('focus-profiles',[]);
    const refresh=()=>{picker.replaceChildren(new Option('Choose profile',''));profiles.forEach((v,i)=>picker.add(new Option(v.name,i)));};
    refresh();
    picker.onchange=()=>{
      const p=profiles[picker.value];if(!p)return;
      profile.value=p.name;apps.value=p.apps;sites.value=p.sites;appMode.selectedIndex=p.a;siteMode.selectedIndex=p.b;ambient.value=p.sound;
      enabled.checked=false;
    };
    const save=btn('Save profile',()=>{
      const name=profile.value.trim();if(!name){info.textContent='Name the profile.';return;}
      const p={name,apps:apps.value,sites:sites.value,a:appMode.selectedIndex,b:siteMode.selectedIndex,sound:ambient.value};
      const index=profiles.findIndex(v=>v.name===name);
      if(index<0)profiles.push(p);else profiles[index]=p;
      store.set('focus-profiles',profiles);refresh();picker.value=profiles.indexOf(p);info.textContent='Profile saved.';
    });
    projects.add(new Option('No project',''));tasks.add(new Option('No task',''));
    api('/api/projects',{action:'list'}).then(r=>r.projects.forEach(p=>projects.add(new Option(p.name,p.id)))).catch(e=>info.textContent=e.message);
    projects.onchange=async()=>{
      tasks.replaceChildren(new Option('No task',''));
      const id=projects.value;if(!id)return;
      try{
        const result=await api('/api/projects',{action:'planner',project:+id});
        if(id===projects.value)result.tasks.filter(t=>t.status!=='done').forEach(t=>tasks.add(new Option(t.title,t.id)));
      }catch(e){info.textContent=e.message;}
    };
    const ids=value=>value.split(',').map(v=>v.trim()).filter(Boolean);
    const run=async()=>{
      if(T||scheduled){info.textContent='Stop or cancel the current timer first.';return;}
      const rules={apps:ids(apps.value),sites:ids(sites.value.toLowerCase()),allowApps:!!appMode.selectedIndex,allowSites:!!siteMode.selectedIndex};
      if(enabled.checked){
        if(![...rules.apps,...rules.sites].length||[...rules.apps,...rules.sites].some(v=>!/^[-\w]+(?:\.[-\w]+)+$/.test(v))){info.textContent='Enter valid bundle IDs or domain names.';return;}
        if(!await confirmBox('Hide matching foreground apps during focus? Site rules read the active Safari or Chrome URL locally and hide that browser. Finder, Settings and HIGHHXAPP stay available. Pause or stop to disable.','Enable'))return;
      }
      const delay=date.value?new Date(date.value).getTime()-Date.now():0;
      if(delay<0||delay>2147483647){info.textContent='Choose a future time within 24 days.';return;}
      const opts={enabled:enabled.checked,rules,sound:ambient.value,project:+projects.value,task:+tasks.value};
      const name=title.value.trim()||(tasks.value?tasks.selectedOptions[0].text:projects.value?projects.selectedOptions[0].text:'Focus');
      const launch=()=>{scheduled=null;if(!T){plan=opts;start('focus',null,name);}};
      if(delay){scheduled=setTimeout(launch,delay);info.textContent='Scheduled while the application is open.';}
      else {launch();panel.close();}
    };
    const folder=field('Synced folder'),password=field('Passphrase · 14+ characters','password');
    const merge=btn('Sync completed sessions',async()=>{
      if(!await confirmBox('Merge completed sessions into highhx-focus.enc? Includes titles and times.','Merge'))return;
      const secret=password.value;password.value='';merge.disabled=true;
      try{
        const combine=(incoming,local)=>{
          const unique=new Map();
          for(const v of [...incoming,...local]){
            if(!Number.isSafeInteger(v.at)||typeof v.title!=='string'||!Number.isFinite(v.minutes)||v.minutes<1||v.minutes>180)throw Error('Invalid session.');
            unique.set(v.at,v);
          }
          return [...unique.values()].sort((a,b)=>b.at-a.at).slice(0,500);
        };
        const result=await mergeShelf(folder.value,secret,cfg.sessions,null,null,combine,'focus');
        cfg.sessions=combine(result,cfg.sessions);await J.store.set('pomodoro',cfg);info.textContent='Merged sessions. Reopen for updated statistics.';
      }catch(e){info.textContent=e.message;}finally{merge.disabled=false;}
    });
    const week=cfg.sessions.filter(v=>Date.now()-v.at<604800000);
    body.append(el('p',{text:'Last seven days · '+week.length+' sessions · '+week.reduce((n,v)=>n+v.minutes,0)+' minutes · '+new Set(week.map(v=>new Date(v.at).toDateString())).size+' active days'}),
      bar(projects,tasks,ambient),bar(picker,profile,save));
    if(nat)body.append(bar(appMode,apps,siteMode,sites),el('label',{text:'Restrict foreground access during focus · Safari and Chrome site checks require Automation ',children:[enabled]}));
    const begin=btn('Start focus',run);
    body.append(bar(date,begin,btn('Cancel schedule',()=>{clearTimeout(scheduled);scheduled=null;info.textContent='Schedule cleared.';}),
      btn('Disable restrictions',()=>{enabled.checked=false;if(plan)plan.enabled=false;updateFocus();info.textContent='Restrictions disabled.';})),
      el('details',{children:[el('summary',{text:'Encrypted focus history'}),bar(folder,password,merge)]}),info);
    date.oninput=()=>begin.textContent=date.value?"Schedule focus":"Start focus";
  }
  async function openFocus(){
    await ready;
    if($('#focus-sessions'))return;
    const {panel,body}=WorkspaceSupport.dialog('focus-sessions','Focus sessions');
    const options=highhElement('section');
    settings(options);
    const title=highhElement('input',{attrs:{placeholder:'Session name','aria-label':'Session name',maxlength:100}});
    body.append(options,title);
    focusTools(body,panel,title);
    if(T)body.append(highhElement('p',{text:'Use the floating timer to pause or stop '+T.title+'.'}));
  }
  const fmt = s => pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
  function paint() {
    updateFocus();
    let el = pill(); if (!T) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'pomo'; document.body.appendChild(el); el.onclick = e => { const a = e.target.closest('[data-a]'); if (!a) return; if (a.dataset.a === 'stop') { clearInterval(T.iv); T = null; paint(); } else { T.paused = !T.paused; if(!T.paused)T.end=Date.now()+T.left*1000; paint(); } }; }
    el.className = T.mode; el.innerHTML = '<span class="pt">' + (T.mode === 'focus' ? '🍅' : '☕') + ' <b>' + fmt(Math.max(0, T.left)) + '</b></span><span class="pn">' + esc(T.title) + '</span><button data-a="pause">' + (T.paused ? 'Resume' : 'Pause') + '</button><button data-a="stop">Stop</button>';
  }
  async function logDone(path, title, mins) {
    const line = '🍅 ' + mins + ' min focus · ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    try { if (cur && cur.path === path) { blocks.push({ t: 'text', text: line }); renderBlocks(); markDirty(); } else { const r = await api('/api/note?path=' + encodeURIComponent(path)); await api('/api/save', { path, content: r.content + (r.content.endsWith('\n') ? '' : '\n') + line, force: true }); } } catch (e) {}
  }
  function tick() {
    if (!T || T.paused) return; T.left=Math.ceil((T.end-Date.now())/1000); if (T.left > 0) return paint();
    const linked=plan;clearInterval(T.iv); const was = T; T = null; paint();
    if (was.mode === 'focus') {
      cfg.sessions.unshift({at:Date.now(),minutes:was.mins,title:was.title,project:linked?.project,task:linked?.task});
      cfg.sessions=cfg.sessions.slice(0,500);
      J.store.set('pomodoro',cfg).catch(error=>toast('Could not save focus history. '+error.message));
      if(was.path)logDone(was.path, was.title, was.mins);
      const duration=today().length%4===0?cfg.long:cfg.rest;
      J.api('/api/notify', {title:'Focus finished',body:was.title+' — take a '+duration+' minute break.'}).catch(()=>{});
      toast('Focus done. Break time.',5000);
      start('rest',was.path,was.title,duration);
    }
    else { J.api('/api/notify', { title: 'Break over', body: 'Back to ' + was.title }).catch(() => {}); toast('Break over', 4000); }
  }
  function start(mode, path, title, mins=cfg.focus) { if (T) clearInterval(T.iv); T = { end:Date.now()+mins*60000, mode, path, title, mins, left: mins * 60, paused: false, iv: setInterval(tick, 1000) }; paint(); }
  J.plugin({
    id: 'pomodoro', name: 'Pomodoro timer', desc: 'A focus timer tied to the note you are on. When a round ends you get a notification, a 🍅 line in the note, and a short break timer.',
    css: '', style: '#pomo{position:fixed;right:18px;bottom:18px;z-index:50;display:flex;align-items:center;gap:10px;padding:9px 14px;border-radius:14px;background:var(--panel);border:1px solid var(--line2);box-shadow:var(--shadow);font-size:13px}#pomo b{font-size:17px;font-variant-numeric:tabular-nums}#pomo.rest{border-color:#30b45a}#pomo .pn{max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--mute)}#pomo button{border:0;background:var(--hover);color:var(--text);border-radius:8px;padding:4px 9px;font-size:12px;cursor:pointer}',
    buttons: [{ icon: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 3h5"/></svg>', title: 'Start a focus timer for this note', onClick() { if (!cur) return toast('Open a note first'); if (T) return toast('A timer is already running'); start('focus', cur.path, $('#title').value.trim() || 'Untitled'); } }],
    openFocus,
    onLoad(){
      ready=J.store.get('pomodoro',null).then(saved=>{
        if(saved)Object.assign(cfg,saved);
        if(!Array.isArray(cfg.sessions))cfg.sessions=[];
      });
      return ()=>{
        clearTimeout(scheduled);scheduled=null;
        if(T)clearInterval(T.iv);
        T=null;paint();
        $('#focus-sessions')?.close();
      };
    },
    settings(box){ready.then(()=>settings(box));}
  });
});

/* ----- built-in plugin 4: GitHub ----- */
Jot._builtin(J => {
  let ghOn = false;
  const parseGh = u => { const m = String(u).trim().match(/github\.com\/([\w.-]+)\/([\w.-]+)\/(?:issues|pull)\/(\d+)/); return m ? { o: m[1], r: m[2], n: m[3] } : null; };
  async function makeNote(it) {   // it: GitHub issue/PR JSON
    const repo = (it.repository_url || '').split('/').slice(-2).join('/'), isPr = !!it.pull_request;
    if (!D.folders.some(f => f.name === 'GitHub')) await api('/api/new_folder', { name: 'GitHub' });
    const ex = allNotes().find(n => n.props && n.props.gh === it.html_url); if (ex) return openNote(ex.path);
    const r = await api('/api/new_note', { folder: 'GitHub' });
    const body = it.title + '\n> [!NOTE] ' + (isPr ? 'Pull request' : 'Issue') + ' ' + repo + '#' + it.number + ' · ' + it.state + (it.user ? ' · by ' + it.user.login : '') + '\n\n[Open on GitHub](' + it.html_url + ')\n' + ((it.labels || []).length ? '\n**Labels:** ' + it.labels.map(l => l.name).join(', ') + '\n' : '') + '\n' + (it.body || '').replace(/\r/g, '').slice(0, 4000) + '\n\n## My notes\n\n## To-do\n- [ ] ';
    const sv2 = await api('/api/save', { path: r.path, content: body }); await api('/api/props', { path: sv2.path, props: { icon: isPr ? '🔀' : '🐛', gh: it.html_url } });
    openF.add('GitHub'); store.set('open', [...openF]); await loadTree(); await openNote(sv2.path);
  }
  async function fromUrl() {
    const o = J.overlay('<p>Make a note from a GitHub issue or pull request</p><input class="inl" id="ghu" placeholder="https://github.com/owner/repo/issues/123" style="width:100%;height:32px;margin-bottom:12px"><div class="calbtns"><button class="btn pri" id="ghgo">Make note</button><button class="btn" id="ghx">Cancel</button></div>'); o.querySelector('#ghu').focus();
    o.querySelector('#ghx').onclick = () => o.close();
    o.querySelector('#ghgo').onclick = async () => { const g = parseGh(o.querySelector('#ghu').value); if (!g) return toast('Paste a GitHub issue or pull request link'); try { const it = await api('/api/gh?path=' + encodeURIComponent('/repos/' + g.o + '/' + g.r + '/issues/' + g.n)); o.close(); await makeNote(it); } catch (e) { toast(e.message, 5000); } };
  }
  J.plugin({
    id: 'github', name: 'GitHub', desc: 'See the issues and pull requests that need you on the Home screen, and turn any issue or PR into a note. Type /github to paste a link.',
    slash: [{ l: 'GitHub issue or PR', s: '🐙', act: () => fromUrl() }],
    home(card, J) {
      card.classList.add('wide'); card.innerHTML = '<h4>GitHub <span class="sp"></span><a id="ghl">Make note from link</a></h4><div class="hmuted">Loading…</div>'; card.querySelector('#ghl').onclick = fromUrl;
      api('/api/integrations').then(async c => {
        const body = card.querySelector('.hmuted');
        if (!c.gh || !c.gh.has_token) { body.innerHTML = 'Add a GitHub token in <b>Settings → Plugins → GitHub</b> to see your issues and review requests here.'; return; }
        const [a, b] = await Promise.all([api('/api/gh?path=' + encodeURIComponent('/search/issues?q=is:open+assignee:@me+archived:false&per_page=8')), api('/api/gh?path=' + encodeURIComponent('/search/issues?q=is:open+is:pr+review-requested:@me+archived:false&per_page=8'))]);
        const row = (it, tag) => '<div class="hrow" data-u="' + esc(it.html_url) + '"><span class="ht" style="min-width:74px">' + tag + '</span><span class="hx">' + esc(it.title) + '</span><small>' + esc((it.repository_url || '').split('/').slice(-2).join('/') + '#' + it.number) + '</small><small data-note="1" style="color:var(--acc);margin-left:8px">Note</small></div>';
        const all = [...a.items.map(i => ({ it: i, tag: i.pull_request ? 'PR for you' : 'Issue' })), ...b.items.filter(i => !a.items.some(x => x.id === i.id)).map(i => ({ it: i, tag: 'Review' }))];
        body.outerHTML = '<div id="ghb">' + (all.length ? all.map(x => row(x.it, x.tag)).join('') : '<div class="hmuted">Nothing assigned to you. 🎉</div>') + '</div>';
        card.querySelector('#ghb').onclick = e => { const r = e.target.closest('.hrow'); if (!r) return; const x = all.find(z => z.it.html_url === r.dataset.u); if (e.target.closest('[data-note]')) makeNote(x.it).catch(er => toast(er.message)); else window.open(r.dataset.u, '_blank'); };
      }).catch(e => { const m = card.querySelector('.hmuted'); if (m) m.textContent = e.message; });
    },
    settings(box) {
      api('/api/integrations').then(c => { const has = c.gh && c.gh.has_token, migration = c.gh?.legacy && c.gh.keychain_available;
        box.innerHTML = '<div class="srow"><label>Personal access token<br><small>github.com → Settings → Developer settings → Personal access tokens. Give it <b>repo</b> read access. It stays on this Mac.</small></label><input class="inl" id="ght" type="password" placeholder="' + (has ? 'Saved. Paste a new one to replace it' : 'ghp_…') + '" style="width:210px"></div><div class="srow"><label></label><span><button class="btn sm pri" id="ghs">Save</button> ' + (has ? '<button class="btn sm" id="ghr">Remove</button>' : '') + (migration ? ' <button class="btn sm" id="ghm">Move to Keychain</button>' : '') + '</span></div>';
        box.querySelector('#ghs').onclick = async () => { const t = box.querySelector('#ght').value.trim(); if (!t) return; try { await api('/api/integrations', { gh: { token: t } }); await api('/api/gh?path=/user'); toast('GitHub connected'); } catch (e) { toast(e.message, 5000); } INTG = null; };
        const migrate = box.querySelector('#ghm'); if (migrate) migrate.onclick = async () => { try { await api('/api/integrations', { gh: { migrate: true } }); migrate.remove(); INTG = null; toast('GitHub token moved to Keychain'); } catch (e) { toast(e.message, 5000); } };
        const rm = box.querySelector('#ghr'); if (rm) rm.onclick = async () => { try { await api('/api/integrations', { gh: { token: '' } }); toast('Token removed'); INTG = null; } catch (e) { toast(e.message, 5000); } };
      });
    }
  });
});

/* ----- Settings → Plugins (a list, and one page per plugin) ----- */
const PLG_ICON = { 'run-code': '▶', snippets: '📋', pomodoro: '🍅', github: '🐙', 'word-count': '🔢', contents: '☰', dates: '📅', generators: '🎲', 'focus-mode': '🎯', export: '📤', insights: '📈' };
function pluginsSection() {
  const ps = Jot.plugins();
  return '<section><h4>Plugins</h4><p class="hint" style="margin-bottom:12px">Small tools that add buttons, / commands and code actions.</p>' +
    '<div class="plcta"><div><b>Plugin Studio</b><br><small>Write, test and manage plugins in a separate tab with a built-in code editor.</small></div><button class="btn pri" id="plgstudio">Open Plugin Studio</button></div>' +
    ps.map(p => '<div class="plr" data-pid="' + esc(p.id) + '"><span class="plic">' + esc(PLG_ICON[p.id] || '🧩') + '</span><span class="plm"><b>' + esc(p.name) + '</b> <small>' + (p.builtin ? 'built in' : esc(p.file)) + '</small>' + (p.err ? '<br><small style="color:var(--danger)">Problem: ' + esc(p.err) + '</small>' : '') + '</span>' + (p.untrusted ? '<span class="plgo" style="color:#e5a50a;margin-right:6px">Needs your OK</span>' : '<label class="tg" data-stop="1"><input type="checkbox" data-on="' + esc(p.id) + '"' + (Jot.isOn(p.id) ? ' checked' : '') + '></label>') + '<span class="plgo">›</span></div>').join('') + '</section>';
}
function bindPlugins(o) {
  const b = o.querySelector('#plgstudio'); if (!b) return;
  o.querySelectorAll('[data-on]').forEach(c => { c.onclick = e => e.stopPropagation(); c.onchange = async () => { await Jot.setOn(c.dataset.on, c.checked); c.checked=Jot.isOn(c.dataset.on); }; });
  o.querySelectorAll('.plr').forEach(r => r.onclick = e => { if (e.target.closest('[data-stop]')) return; o.close(); openStudio(r.dataset.pid); });
  b.onclick = () => { o.close(); openStudio(); };
}

/* ═════════ Plugin Studio: its own tab with a code editor ═════════ */
I.plug = sv({ w: 14 }, '<path d="M9 3v3M15 3v3M7 6h10v5a5 5 0 0 1-10 0z"/><path d="M12 16v5"/>');
$('#fPlug').innerHTML = I.plug + ' Plugins'; $('#fPlug').onclick = () => openStudio();
var studio = { sel: null, drafts: {}, tab: 'code' };
const STU_TPL = [
  { k: 'slash', ic: '⚡', t: 'A / command', d: 'Type / in a note and pick it to insert text.', src: `// A / command: type /hello in any note
Jot.plugin({
  id: "hello",
  name: "Hello",
  desc: "Adds a /hello command that inserts a greeting.",
  slash: [{ l: "Hello", s: "👋", ins: "Hello from my plugin!" }],
});
` },
  { k: 'button', ic: '🔘', t: 'A toolbar button', d: 'A button at the top of every note that runs your code.', src: `// A toolbar button that counts the words in the open note
Jot.plugin({
  id: "wordcount",
  name: "Word count",
  desc: "A button that tells you how many words are in this note.",
  buttons: [{ title: "Count words", icon: "123", onClick() {
    const n = Jot.text().trim().split(/\\s+/).filter(Boolean).length;
    Jot.toast(n + " words in this note");
  } }],
});
` },
  { k: 'home', ic: '🏠', t: 'A Home card', d: 'Show your own panel on the Home screen.', src: `// A card on the Home screen
Jot.plugin({
  id: "quote",
  name: "Quote of the day",
  desc: "Shows a small card on the Home screen.",
  home(card, Jot) {
    const q = ["Small steps, every day.", "Done is better than perfect.", "Start where you are."];
    card.innerHTML = "<h4>Quote</h4><div>" + q[new Date().getDate() % q.length] + "</div>";
  },
});
` },
  { k: 'save', ic: '💾', t: 'React when a note is saved', d: 'Run code every time a note is saved or opened.', src: `// Runs when a note is saved
Jot.plugin({
  id: "on-save",
  name: "Save watcher",
  desc: "Shows a message each time you save a note.",
  onSave(note) { Jot.toast("Saved " + (note && note.title ? note.title : "note")); },
});
` },
  { k: 'menu', ic: '☰', t: 'A button with a menu', d: 'One button that opens a list of actions.', src: `// A toolbar button that opens a small menu
Jot.plugin({
  id: "my-menu",
  name: "My menu",
  desc: "A button with several actions.",
  buttons: [{ title: "My menu", icon: "★", onClick() {
    Jot.menu(0, 0, [
      { label: "Insert a divider", run: () => Jot.insert("---") },
      { label: "Insert today's date", run: () => Jot.insert(new Date().toDateString()) },
    ]);
  } }],
});
` },
  { k: 'remember', ic: '🧠', t: 'Remember something', d: 'Save a setting or a counter that is still there next time.', src: `// Saves a number between sessions with Jot.store
Jot.plugin({
  id: "counter",
  name: "Counter",
  desc: "Counts how many times you pressed its button.",
  buttons: [{ title: "Count", icon: "+1", async onClick() {
    const n = (await Jot.store.get("counter", 0)) + 1;
    await Jot.store.set("counter", n);
    Jot.toast("Pressed " + n + " times");
  } }],
});
` },
  { k: 'run', ic: '⚙️', t: 'Run code from a note', d: 'Run a snippet of Python or JavaScript and insert the answer.', src: `// Runs code on your Mac and inserts the result
Jot.plugin({
  id: "run-demo",
  name: "Run demo",
  desc: "Type /today in a note to insert the output of a tiny Python program.",
  slash: [{ l: "Python: today", s: "🐍", act: async () => {
    const r = await Jot.run("python", "import datetime; print(datetime.date.today().strftime('%A %d %B'))");
    Jot.insert(r.ok ? r.out.trim() : r.err);
  } }],
});
` },
  { k: 'blank', ic: '📄', t: 'Start blank', d: 'An empty plugin you fill in yourself.', src: `Jot.plugin({
  id: "my-plugin",
  name: "My plugin",
  desc: "What it does",
});
` }];
const STU_HELP = [['Jot.plugin({ … })', 'Registers your plugin. Needs an id and a name.'], ['slash: [{ l, s, ins }]', 'A / command. l = label, s = icon, ins = text to insert (or act() to run code).'], ['buttons: [{ title, icon, onClick }]', 'A button on the note toolbar.'], ['code: [{ label, run }]', 'An action on code blocks (like Run).'], ['home(card, Jot)', 'Draw your own card on the Home screen.'], ['settings(box, Jot)', 'Fill a Settings page for your plugin.'], ['onLoad / onSave / onOpen', 'Run when highhxapp starts, a note is saved, a note is opened.'],
  ['Jot.toast(msg)', 'Show a small message.'], ['Jot.text()', 'The text of the open note.'], ['Jot.insert(text)', 'Add text to the open note.'], ['Jot.notes()', 'All your notes.'], ['Jot.openNote(path)', 'Open a note.'], ['Jot.run(lang, code)', 'Run code in any language.'], ['Jot.store.get / set(id, data)', 'Save your plugin’s own data.']];
function stuPlugins() { return Jot.plugins(); }
function stuName(base) { const have = new Set(stuPlugins().filter(p => p.file).map(p => p.file)); let n = base + '.js', i = 2; while (have.has(n)) n = base + '-' + (i++) + '.js'; return n; }
async function openStudio(sel) {
  await flush(); await leaveCurrent(); cur = null; dbF = null; renderTree(); showMain('plug');
  if (sel) studio.sel = sel; renderStudio();
}
function renderStudio() {
  if (studio.view) { try { studio.view.destroy(); } catch (e) {} studio.view = null; }
  const v = $('#pgv'), ps = stuPlugins(), mine = ps.filter(p => !p.builtin), built = ps.filter(p => p.builtin);
  if (studio.sel && !ps.some(p => p.id === studio.sel) && studio.sel !== '@new') studio.sel = null;
  const row = p => '<div class="stu-row' + (studio.sel === p.id ? ' on' : '') + '" data-pid="' + esc(p.id) + '"><span class="plic">' + esc(PLG_ICON[p.id] || '🧩') + '</span><span class="stu-nm">' + esc(p.name) + (studio.drafts[p.file] != null && studio.drafts[p.file] !== p.src0 ? ' <i class="stu-dot">●</i>' : '') + '</span>' + (p.err || p.untrusted ? '<span class="stu-bad" title="' + esc(p.err || 'Needs your OK') + '">!</span>' : '') + '<span class="stu-sw' + (Jot.isOn(p.id) ? ' on' : '') + '"></span></div>';
  v.innerHTML = '<div class="stu"><aside class="stu-l"><div class="stu-t">Plugin Studio</div><button class="btn pri" id="stuNew">+ New plugin</button><div class="stu-sec">Mine</div>' +
    (mine.length ? mine.map(row).join('') : '<div class="stu-none">None yet. Make your first one.</div>') + '<div class="stu-sec">Built in</div>' + built.map(row).join('') + '<div class="stu-sec"></div><button class="btn sm" id="stuDir">Open in code editor</button></aside><section class="stu-r" id="stuR"></section></div>';
  v.querySelectorAll('.stu-row').forEach(r => r.onclick = e => { const id = r.dataset.pid; if (e.target.closest('.stu-sw')) { Jot.setOn(id, !Jot.isOn(id)).then(renderStudio); return; } studio.sel = id; studio.tab = 'code'; renderStudio(); });
  v.querySelector('#stuNew').onclick = () => { studio.sel = '@new'; renderStudio(); };
  v.querySelector('#stuDir').onclick = () => openIde({ root: Jot.dir });
  const R = v.querySelector('#stuR');
  if (studio.sel === '@new' || (!studio.sel)) return stuWelcome(R, !mine.length);
  stuDetail(R, ps.find(p => p.id === studio.sel));
}
function stuWelcome(R, first) {
  R.innerHTML = '<div class="stu-w"><h2>' + (first ? 'Make your first plugin' : 'New plugin') + '</h2><p class="hint">Pick what you want to make. You get a working example you can change and test right here. No other app needed.</p><div class="stu-tpl">' +
    STU_TPL.map(t => '<button class="stu-card" data-k="' + t.k + '"><span>' + t.ic + '</span><b>' + esc(t.t) + '</b><small>' + esc(t.d) + '</small></button>').join('') + '</div></div>';
  R.querySelectorAll('.stu-card').forEach(b => b.onclick = async () => {
    const t = STU_TPL.find(x => x.k === b.dataset.k), file = stuName(t.k === 'blank' ? 'my-plugin' : t.k);
    try { await api('/api/plugin_save', { file, src: t.src }); } catch (e) { return toast(e.message); }
    const p = await Jot.reloadFile(file, t.src); p.src0 = t.src; studio.sel = p.id; studio.tab = 'code'; toast('Created ' + file); renderStudio();
  });
}
function stuStatus(p) {
  if (!p) return '';
  if (p.err) return '<span class="stu-err">✗ Problem: ' + esc(p.err) + '</span>';
  const d = p.def || {}, bits = []; if ((d.slash || []).length) bits.push(d.slash.length + ' / command' + (d.slash.length > 1 ? 's' : '')); if ((d.buttons || []).length) bits.push(d.buttons.length + ' button' + (d.buttons.length > 1 ? 's' : '')); if (d.home) bits.push('a Home card'); if ((d.code || []).length) bits.push('code actions'); if (d.settings) bits.push('settings');
  return '<span class="stu-ok">✓ Running' + (bits.length ? ': ' + bits.join(', ') : '') + (p.active ? '' : ' (switched off)') + '</span>';
}
function stuDetail(R, p) {
  if (studio.view) { try { studio.view.destroy(); } catch (e) {} studio.view = null; }
  studio.save=null;
  if (p.untrusted) return stuReview(R, p);
  const user = !p.builtin, tabs = user ? [['code', 'Code'], ...(p.def && p.def.settings ? [['set', 'Settings']] : []), ['help', 'Help']] : [['set', 'Settings'], ['about', 'About']];
  if (!tabs.some(t => t[0] === studio.tab)) studio.tab = tabs[0][0];
  R.innerHTML = '<div class="stu-hd"><span class="plic big">' + esc(PLG_ICON[p.id] || '🧩') + '</span><div class="stu-hn"><h3>' + esc(p.name) + '</h3><small>' + (user ? esc(p.file) : 'Built in') + '</small></div><span class="sp"></span>' +
    (user ? '<button class="btn" id="stuDel">Delete</button><button class="btn pri" id="stuSave">Save &amp; run <kbd>⌘S</kbd></button>' : '') + '<label class="tg"><input type="checkbox" id="stuOn"' + (Jot.isOn(p.id) ? ' checked' : '') + '> <span>On</span></label></div>' +
    '<div class="stu-tabs">' + tabs.map(t => '<button data-t="' + t[0] + '"' + (studio.tab === t[0] ? ' class="on"' : '') + '>' + t[1] + '</button>').join('') + '</div><div class="stu-body" id="stuBody"></div>' + (user ? '<div class="stu-log" id="stuLog">' + stuStatus(p) + '</div>' : '');
  if(user){
    R.querySelector('#stuSave').hidden=studio.tab!=='code';
    R.querySelector('#stuDel').hidden=studio.tab!=='code';
    R.querySelector('#stuSave').disabled=true;
    R.querySelector('#stuDel').disabled=true;
    const revoke=highhButton('Revoke trust',async()=>{
      if(!await confirmBox('Stop loading '+p.file+'? Reload the app to clear any code already running. Your plugin file will be retained.','Revoke trust'))return;
      await api('/api/plugin_revoke',{file:p.file});
      Jot.removeFile(p.file);
      studio.sel=null;
      renderStudio();
      toast('Trust revoked. Reload to clear previously loaded code and review the plugin again.',6000);
    });
    R.querySelector('#stuDel').before(revoke);
  }
  R.querySelector('#stuOn').onchange = async e => { await Jot.setOn(p.id, e.target.checked); renderStudio(); };
  R.querySelectorAll('.stu-tabs button').forEach(b => b.onclick = () => { stuKeep(p); studio.tab = b.dataset.t; stuDetail(R, p); });
  const body = R.querySelector('#stuBody');
  if (studio.tab === 'set') { body.innerHTML = '<div class="stu-pad"><div class="pset"></div></div>'; try { p.def.settings(body.querySelector('.pset'), Jot); } catch (e) { body.textContent = e.message; } return; }
  if (studio.tab === 'about') { body.innerHTML = '<div class="stu-pad"><p>' + esc(p.desc) + '</p><p class="hint">Built-in plugins can be switched on or off. To make your own, press “+ New plugin”.</p></div>'; return; }
  if (studio.tab === 'help') { body.innerHTML = '<div class="stu-pad"><p class="hint">What your plugin can use. Everything is plain JavaScript.</p><table class="stu-help">' + STU_HELP.map(h => '<tr><td><code>' + esc(h[0]) + '</code></td><td>' + esc(h[1]) + '</td></tr>').join('') + '</table></div>'; return; }
  // code editor
  if (p.src0 == null) { api('/api/plugins').then(r => { const u = (r.user || []).find(x => x.file === p.file); p.src0 = u ? u.src : ''; if (studio.drafts[p.file] == null) { studio.drafts[p.file] = p.src0; } if (body.isConnected && studio.sel === p.id && studio.tab === 'code') stuDetail(R, p); }).catch(error=>{body.textContent=error.message;}); body.innerHTML = '<div class="stu-pad hint">Loading…</div>'; return; }
  const text = studio.drafts[p.file] != null ? studio.drafts[p.file] : p.src0;
  body.innerHTML = '<div class="stu-cm"></div>';
  studio.file = p.file; studio.state = CM.make(text, p.file); studio.view = new CM.EditorView({ state: studio.state, parent: body.firstChild }); studio.view.focus();
  const saveButton=R.querySelector('#stuSave'),deleteButton=R.querySelector('#stuDel');
  saveButton.disabled=deleteButton.disabled=false;
  async function save() {
    if(saveButton.disabled||!saveButton.isConnected||!studio.view)return;
    saveButton.disabled=deleteButton.disabled=true;
    const src = studio.view.state.doc.toString(), log = R.querySelector('#stuLog'); log.textContent = 'Saving…';
    try { await api('/api/plugin_save', { file: p.file, src }); } catch (e) {log.textContent=e.message;return;}
    finally{saveButton.disabled=deleteButton.disabled=false;}
    const np = await Jot.reloadFile(p.file, src); np.src0 = src; studio.drafts[p.file] = src; if(!saveButton.isConnected)return; studio.sel = np.id;
    log.innerHTML = stuStatus(np) + (np.err ? '' : ' <small>Saved. Try it in a note.</small>');
    R.querySelector('.stu-hn h3').textContent = np.name; v_refreshList();
  }
  const v_refreshList = () => renderStudioKeep();
  R.querySelector('#stuSave').onclick = save; studio.save = save;
  R.querySelector('#stuDel').onclick = async () => { if (!await confirmBox('Delete ' + p.file + '? This cannot be undone.', 'Delete', true)) return; try { await api('/api/plugin_delete', { file: p.file }); } catch (e) { return toast(e.message); } Jot.removeFile(p.file); delete studio.drafts[p.file]; studio.sel = null; toast('Deleted'); renderStudio(); };
}
function stuKeep(p) { /* drafts are kept live by the editor */ }
function renderStudioKeep() {
  // refresh just the left list without touching the editor
  const ps = stuPlugins(), mine = ps.filter(p => !p.builtin), built = ps.filter(p => p.builtin), l = $('#pgv .stu-l');
  const row = p => '<div class="stu-row' + (studio.sel === p.id ? ' on' : '') + '" data-pid="' + esc(p.id) + '"><span class="plic">' + esc(PLG_ICON[p.id] || '🧩') + '</span><span class="stu-nm">' + esc(p.name) + '</span>' + (p.err || p.untrusted ? '<span class="stu-bad" title="' + esc(p.err || 'Needs your OK') + '">!</span>' : '') + '<span class="stu-sw' + (Jot.isOn(p.id) ? ' on' : '') + '"></span></div>';
  l.innerHTML = '<div class="stu-t">Plugin Studio</div><button class="btn pri" id="stuNew">+ New plugin</button><div class="stu-sec">Mine</div>' + (mine.length ? mine.map(row).join('') : '<div class="stu-none">None yet. Make your first one.</div>') + '<div class="stu-sec">Built in</div>' + built.map(row).join('') + '<div class="stu-sec"></div><button class="btn sm" id="stuDir">Open in code editor</button>';
  l.querySelectorAll('.stu-row').forEach(r => r.onclick = e => { const id = r.dataset.pid; if (e.target.closest('.stu-sw')) { Jot.setOn(id, !Jot.isOn(id)).then(renderStudio); return; } studio.sel = id; studio.tab = 'code'; renderStudio(); });
  l.querySelector('#stuNew').onclick = () => { studio.sel = '@new'; renderStudio(); };
  l.querySelector('#stuDir').onclick = () => openIde({ root: Jot.dir });
}

/* ----- Settings window: a menu on the left, one page on the right ----- */
function tabifySettings(o) {
  const stb = o.querySelector('.stb'); if (!stb) return;
  const MAP = { 'Appearance': 'Appearance', 'Voice notes': 'Appearance', 'Quick-capture shortcut': 'Shortcuts', 'Shortcuts': 'Shortcuts', 'Reminders & phone': 'Reminders & phone', 'Notes on your phone': 'Reminders & phone',
    'Calendar & email': 'Calendar & email', 'Plugins': 'Plugins', 'Share with others': 'Sharing & clipper', 'Web clipper': 'Sharing & clipper', 'Storage': 'Storage & about', 'About': 'Storage & about' };
  const ORDER = ['Appearance', 'Calendar & email', 'Plugins', 'Reminders & phone', 'Shortcuts', 'Sharing & clipper', 'Storage & about'], ICON = { 'Appearance': 'settings', 'Calendar & email': 'clock', 'Plugins': 'package', 'Reminders & phone': 'clock', 'Shortcuts': 'code', 'Sharing & clipper': 'people', 'Storage & about': 'database' };
  const pages = {}; stb.querySelectorAll(':scope > section').forEach(s => { const t = MAP[s.querySelector('h4').textContent.trim()] || 'Storage & about'; (pages[t] = pages[t] || []).push(s); });
  const tabs = ORDER.filter(t => pages[t]); let cur0 = store.get('sttab', tabs[0]); if (!tabs.includes(cur0)) cur0 = tabs[0];
  const nav = document.createElement('nav'); nav.className = 'stn'; const content = document.createElement('div'); content.className = 'stc';
  const show = t => { store.set('sttab', t); nav.querySelectorAll('button').forEach(b => { const selected=b.dataset.t === t; b.classList.toggle('on',selected); if(selected)b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); }); content.innerHTML = ''; (pages[t] || []).forEach(s => content.appendChild(s)); content.scrollTop = 0; };
  nav.setAttribute('aria-label','Settings sections');
  for(const t of tabs){
    const button=highhButton(t,()=>o._show(t),{icon:ICON[t],size:16});
    button.dataset.t=t;
    nav.append(button);
  }
  const wrap = document.createElement('div'); wrap.className = 'stl'; wrap.append(nav, content); stb.replaceWith(wrap);
  o.querySelector('.dlg').classList.add('stwide'); o._show = show; show(cur0);
  // keep every control bound: pages that are not on screen live in a hidden holder
  const hold = document.createElement('div'); hold.className = 'hide'; hold.id = 'stholder'; wrap.appendChild(hold); Object.values(pages).flat().forEach(s => { if (!content.contains(s)) hold.appendChild(s); });
  const showHeld = show; o._show = t => { Object.values(pages).flat().forEach(s => hold.appendChild(s)); showHeld(t); };
}
Jot.load().then(() => { if (view === 'empty') renderHome(); });

function stuReview(R, p) {
  R.innerHTML = '<div class="stu-hd"><span class="plic big">🧩</span><div class="stu-hn"><h3>' + esc(p.name) + '</h3><small>' + esc(p.file) + '</small></div><span class="sp"></span><button class="btn" id="stuNo">Delete</button><button class="btn pri" id="stuOk">Allow this plugin</button></div>' +
    '<div class="stu-warn"><b>This plugin has not been approved yet.</b><br>A plugin is a program. Approved scripts run in isolated workers. They receive note titles and paths on open and save, and active text when you invoke a button or command. Edits and local code execution require separate approval. Only allow plugins you wrote yourself or got from someone you trust, and read the code first.</div><pre class="stu-src">' + esc(p.src0) + '</pre>';
  R.querySelector('#stuOk').onclick = async () => { try { await api('/api/plugin_trust', { file: p.file, sha: p.sha }); } catch (e) { return toast(e.message, 5000); } const np = await Jot.reloadFile(p.file, p.src0); np.src0 = p.src0; studio.sel = np.id; toast('Allowed ✓'); renderStudio(); };
  R.querySelector('#stuNo').onclick = async () => { if (!await confirmBox('Delete ' + p.file + '?', 'Delete', true)) return; try { await api('/api/plugin_delete', { file: p.file }); } catch (e) { return toast(e.message); } Jot.removeFile(p.file); studio.sel = null; renderStudio(); };
}

/* ═════════ more built-in plugins: word count, contents, dates, generators, focus, export, streak, revisit ═════════ */
const _bsvg = p => '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
const _btn = t => document.querySelector('.pbtn[title="' + t + '"]');
const _bAt = (t, items) => { const b = _btn(t), r = b ? b.getBoundingClientRect() : { left: innerWidth - 240, bottom: 50 }; menu(Math.max(8, r.left - 150), r.bottom + 6, items); };
const _addDays = (n, d) => { const x = new Date(d || Date.now()); x.setDate(x.getDate() + n); return x; };
const _long = d => d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const _week = d => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const n = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - n); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return { w: Math.ceil(((t - y0) / 864e5 + 1) / 7), y: t.getUTCFullYear() }; };

/* word count + reading time */
Jot._builtin(J => J.plugin({
  id: 'word-count', name: 'Words and reading time', desc: 'A button that shows the words, characters and reading time of the open note.',
  buttons: [{ title: 'Word count and reading time', icon: _bsvg('<path d="M4 7V5h16v2M12 5v14M9 19h6"/>'), onClick() {
    if (!J.current()) return J.toast('Open a note first');
    const t = J.text(), w = (t.match(/\S+/g) || []).length, m = Math.max(1, Math.round(w / 220));
    J.toast(w.toLocaleString() + ' words · ' + t.length.toLocaleString() + ' characters · ' + m + ' min read', 6000);
  } }]
}));

/* table of contents */
Jot._builtin(J => J.plugin({
  id: 'contents', name: 'Table of contents', desc: 'Type /contents to insert a list of this note’s headings.',
  slash: [{ l: 'Table of contents', s: '☰', fn: () => {
    let fence = false; const hs = [];
    J.text().split('\n').forEach((l, i) => { if (/^```/.test(l)) { fence = !fence; return; } const m = !fence && i > 0 && l.match(/^(#{1,3})\s+(.+?)\s*$/); if (m) hs.push(m); });
    return hs.length ? hs.map(m => '  '.repeat(m[1].length - 1) + '- ' + m[2]).join('\n') + '\n' : '(add some headings first)';
  } }]
}));

/* date shortcuts */
Jot._builtin(J => J.plugin({
  id: 'dates', name: 'Date shortcuts', desc: 'Type /tomorrow, /yesterday, /next monday, /long date or /week number to insert dates.',
  slash: [
    { l: 'Tomorrow', s: '📅', fn: () => dkey(_addDays(1)) }, { l: 'Yesterday', s: '📅', fn: () => dkey(_addDays(-1)) },
    { l: 'Next Monday', s: '📅', fn: () => { const d = new Date(); return dkey(_addDays(((8 - d.getDay()) % 7) || 7, d)); } },
    { l: 'In one week', s: '📅', fn: () => dkey(_addDays(7)) },
    { l: 'Long date', s: '🗓', fn: () => _long(new Date()) },
    { l: 'Week number', s: '#', fn: () => { const k = _week(new Date()); return 'Week ' + k.w + ', ' + k.y; } },
    { l: 'Date and time', s: '🕒', fn: () => dkey(new Date()) + ' ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }
  ]
}));

/* generators */
Jot._builtin(J => {
  const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.';
  const pw = n => { const cs = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*-_', a = new Uint32Array(n); crypto.getRandomValues(a); return [...a].map(x => cs[x % cs.length]).join(''); };
  J.plugin({
    id: 'generators', name: 'Generators', desc: 'Type /uuid, /password, /lorem or /timestamp to insert generated text.',
    slash: [
      { l: 'UUID', s: '🆔', fn: () => crypto.randomUUID() }, { l: 'Password', s: '🔑', fn: () => pw(20) },
      { l: 'Lorem ipsum', s: '¶', fn: () => LOREM + '\n' }, { l: 'Timestamp', s: '⏱', fn: () => new Date().toISOString() }
    ]
  });
});

/* focus mode */
Jot._builtin(J => {
  const off = e => { if (e.key === 'Escape' && document.body.classList.contains('hxfocus')) { document.body.classList.remove('hxfocus'); const b = _btn('Focus mode'); if (b) b.classList.remove('on'); } };
  J.plugin({
    id: 'focus-mode', name: 'Focus mode', desc: 'Hides the sidebar so only your note is on screen. Press Esc to come back.',
    style: 'body.hxfocus #side,body.hxfocus #grip{display:none}body.hxfocus #bar{opacity:.0;transition:opacity .2s}body.hxfocus #bar:hover{opacity:1}',
    onLoad() { document.addEventListener('keydown', off, true); return () => { document.removeEventListener('keydown', off, true); document.body.classList.remove('hxfocus'); }; },
    buttons: [{ title: 'Focus mode', icon: _bsvg('<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/>'), onClick() {
      if (!J.current()) return J.toast('Open a note first');
      const on = document.body.classList.toggle('hxfocus'); const b = _btn('Focus mode'); if (b) b.classList.toggle('on', on);
      if (on) J.toast('Focus mode. Press Esc to leave.', 3500);
    } }]
  });
});

/* copy and export */
Jot._builtin(J => {
  const dl = (name, mime, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
  const html = () => MD.render(J.text(), { resolve: () => null });
  const title = () => ((J.current() && J.current().title) || ($('#title') && $('#title').value) || 'note').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80);
  const copy = (t, ok) => navigator.clipboard.writeText(t).then(() => J.toast(ok), () => J.toast('Copy was blocked. Try the download instead.'));
  J.plugin({
    id: 'export', name: 'Copy and export', desc: 'A button to copy this note as Markdown, plain text or HTML, or download it as a .md or .html file.',
    buttons: [{ title: 'Copy or export this note', icon: _bsvg('<path d="M12 3v12M7 8l5-5 5 5M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>'), onClick() {
      if (!J.current()) return J.toast('Open a note first');
      _bAt('Copy or export this note', [
        { label: 'Copy as Markdown', run: () => copy(J.text(), 'Copied as Markdown') },
        { label: 'Copy as plain text', run: () => { const d = document.createElement('div'); d.innerHTML = html(); copy(d.innerText, 'Copied as plain text'); } },
        { label: 'Copy as HTML', run: () => copy(html(), 'Copied as HTML') }, { head: 'Download' },
        { label: 'Download as .md', run: () => dl(title() + '.md', 'text/markdown', J.text() + '\n') },
        { label: 'Download as .html', run: () => dl(title() + '.html', 'text/html', '<!doctype html><meta charset="utf-8"><title>' + J.esc(title()) + '</title><style>body{font:17px/1.7 -apple-system,Georgia,serif;max-width:720px;margin:48px auto;padding:0 20px;color:#1b1a17}pre,code{font-family:ui-monospace,Menlo,monospace;background:#f3f1ee;border-radius:6px}pre{padding:12px;overflow:auto}code{padding:.1em .3em}blockquote{border-left:3px solid #f59f00;margin:0;padding-left:1em;color:#6b675f}img{max-width:100%}</style><h1>' + J.esc(title()) + '</h1>' + html()) }
      ]);
    } }]
  });
});

/* Home: writing streak + revisit */
Jot._builtin(J => J.plugin({
  id: 'insights', name: 'Writing insights', desc: 'Home cards: your writing streak and an old note worth another look.',
  home(card) {
    const ns = J.notes(), days = new Set(ns.map(n => dkey(new Date(n.mtime * 1000))));
    let streak = 0; for (let d = new Date(); ; d = _addDays(-1, d)) { if (days.has(dkey(d))) streak++; else if (streak === 0 && dkey(d) === dkey(new Date())) { continue; } else break; if (streak > 3650) break; }
    const week = ns.filter(n => Date.now() / 1000 - n.mtime < 7 * 864e5).length, words = ns.reduce((a, n) => a + ((n.text || '').match(/\S+/g) || []).length, 0);
    const old = ns.filter(n => Date.now() / 1000 - n.mtime > 30 * 864e5 && (n.text || '').length > 80), pick = old.length ? old[Math.floor(Math.random() * old.length)] : null;
    card.classList.add('wide');
    card.innerHTML = '<h4>Writing</h4><div style="display:flex;gap:28px;flex-wrap:wrap;align-items:flex-end"><div><div style="font:600 30px/1 var(--serif)">' + streak + '</div><div class="hmuted">day streak</div></div><div><div style="font:600 30px/1 var(--serif)">' + week + '</div><div class="hmuted">notes touched this week</div></div><div><div style="font:600 30px/1 var(--serif)">' + words.toLocaleString() + '</div><div class="hmuted">words in total</div></div>' +
      (pick ? '<div style="margin-left:auto;max-width:320px"><div class="hmuted">Revisit</div><a class="rv" style="cursor:pointer;font-weight:600">' + J.esc(pick.title) + '</a><div class="hmuted">' + J.esc(pick.folder || '') + ' · last edited ' + new Date(pick.mtime * 1000).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) + '</div></div>' : '') + '</div>';
    const a = card.querySelector('.rv'); if (a) a.onclick = () => J.openNote(pick.path);
  }
}));

