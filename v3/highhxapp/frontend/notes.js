/* ───────── highhxapp UI ───────── */
const $ = s => document.querySelector(s);
const sv = (d, p) => '<svg width="' + (d.w || 15) + '" height="' + (d.w || 15) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
const I = {
  doc: sv({ w: 14 }, '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>'),
  search: sv({ w: 14 }, '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
  folder: sv({ w: 16 }, '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  note: sv({ w: 14 }, '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
  chev: sv({ w: 11 }, '<path d="M9 6l6 6-6 6"/>'),
  plus: sv({ w: 13 }, '<path d="M12 5v14M5 12h14"/>'),
  pin: sv({ w: 15 }, '<path d="M12 17v5M9 3h6l-1 6 3 3v2H7v-2l3-3z"/>'),
  trash: sv({ w: 15 }, '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  clip: sv({ w: 16 }, '<path d="M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L15 7"/>'),
  hist: sv({ w: 16 }, '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>'),
  gear: sv({ w: 14 }, '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  sun: sv({ w: 14 }, '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>'),
  bolt: sv({ w: 14 }, '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'),
  fplus: sv({ w: 14 }, '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 10v6M9 13h6"/>'),
  speaker: sv({ w: 15 }, '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>'),
  mic: sv({ w: 16 }, '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  table: sv({ w: 14 }, '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/>'),
  tag: sv({ w: 12 }, '<path d="M20 12l-8 8-9-9V3h8z"/><circle cx="7.5" cy="7.5" r="1"/>')
};
const KINDS = {
  image: 'png jpg jpeg gif webp heic heif svg bmp tif tiff avif', video: 'mp4 mov m4v webm mkv avi',
  audio: 'mp3 m4a wav aac ogg flac aiff', pdf: 'pdf', sheet: 'xlsx xlsm xls csv tsv ods numbers'
};
const kindOf = n => { const e = (n.split('.').pop() || '').toLowerCase(); for (const k in KINDS) if (KINDS[k].split(' ').includes(e)) return k; return 'file'; };
const extOf = n => (n.split('.').pop() || '').toUpperCase().slice(0, 4);
const sizeStr = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(2) + ' GB';
const esc = MD.esc;
const nat = !!(window.webkit && webkit.messageHandlers && webkit.messageHandlers.jot);
const post = m => { try { webkit.messageHandlers.jot.postMessage(m); } catch (e) {} };

/* ---------- storage (per viewer, best effort) ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('jot.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k,v) {
    try{store.setRequired(k,v);return true;}
    catch(error){
      if(!store.lastWarning||Date.now()-store.lastWarning>10000){
        store.lastWarning=Date.now();
        setTimeout(()=>{if(document.getElementById('toast'))toast('Local storage unavailable. Recent changes may be lost on reload.',6000);},0);
      }
      return false;
    }
  },
  setRequired(k,v) { localStorage.setItem('jot.' + k, JSON.stringify(v)); }
};
const S = { theme: store.get('theme', 'auto'), fs: store.get('fs', 15), ew: store.get('ew', 760), w: store.get('w', 260) };
function applySettings() {
  const r = document.documentElement;
  if (S.theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', S.theme);
  r.style.setProperty('--fs', S.fs + 'px'); r.style.setProperty('--ew', S.ew + 'px');
  $('#side').style.setProperty('--w', S.w + 'px');
  document.querySelectorAll('#blocks textarea').forEach(fit);
}

/* ---------- api ---------- */
let apiActivity=0,apiTimer=null;
function setWorkspaceBusy(active){
  const bar=$('#workspaceProgress');
  if(!bar)return;
  clearTimeout(apiTimer);
  if(active)apiTimer=setTimeout(()=>{bar.hidden=false;},180);
  else bar.hidden=true;
}
async function api(path, data) {
  if(++apiActivity===1)setWorkspaceBusy(true);
  try{
    const r = await fetch(path, data === undefined ? {} : { method: 'POST', headers: { 'X-Notes': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    let j;
    try{j=await r.json();}
    catch(error){throw new Error(r.ok?'The application returned an unreadable response.':('Request failed (HTTP '+r.status+').'),{cause:error});}
    if (!r.ok || j?.error) throw new Error(j?.error || ('Request failed (HTTP '+r.status+').'));
    return j;
  }finally{
    if(--apiActivity===0)setWorkspaceBusy(false);
  }
}

let toastT;
function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT);
  if (ms) toastT = setTimeout(() => t.classList.remove('on'), ms);
}
const openFile = n => api('/api/open', { name: n }).then(r => { if (!r.ok) toast('Opening files works in the Mac app'); }).catch(e => toast(e.message));
const revealFile = n => api('/api/reveal', { name: n }).then(r => { if (!r.ok) toast('Works in the Mac app'); }).catch(e => toast(e.message));

/* ---------- dialogs ---------- */
function overlay(id, html, cls) {
  const previous=document.activeElement;
  const o = document.createElement('div'); o.className = 'overlay'; o.id = id;
  o.innerHTML = '<div class="dlg ' + (cls || '') + '">' + html + '</div>';
  const panel=o.firstElementChild;
  panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.tabIndex=-1;
  const heading=panel.querySelector('h1,h2,h3,.sth');
  if(heading?.textContent.trim())panel.setAttribute('aria-label',heading.textContent.trim().slice(0,120));
  document.body.appendChild(o);
  o.close = () => { o.remove(); if(previous?.isConnected)previous.focus({preventScroll:true}); };
  o.addEventListener('mousedown', e => { if (e.target === o) o.close(); });
  o.addEventListener('keydown',event=>{
    if(event.key!=='Tab'||Array.from(document.querySelectorAll('.overlay')).at(-1)!==o)return;
    const selectable=[...panel.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')]
      .filter(item=>item.getClientRects().length&&item.tabIndex>=0&&!item.closest('[hidden]'));
    if(!selectable.length){event.preventDefault();panel.focus();return;}
    const index=selectable.indexOf(document.activeElement);
    if(event.shiftKey&&index<=0){event.preventDefault();selectable.at(-1).focus();}
    else if(!event.shiftKey&&(index===-1||index===selectable.length-1)){event.preventDefault();selectable[0].focus();}
  });
  requestAnimationFrame(()=>{if(o.isConnected&&!o.contains(document.activeElement))panel.focus({preventScroll:true});});
  return o;
}

function confirmBox(msg, ok = 'OK', danger = false) {
  return new Promise(res => {
    const o = overlay('md', '<p class="hh-confirm-message">' + esc(msg) + '</p><div class="btns"><button class="btn" data-a="0">Cancel</button><button class="btn ' + (danger ? 'danger' : 'pri') + '" data-a="1">' + esc(ok) + '</button></div>');
    const dismiss = o.close;
    o.firstElementChild.setAttribute('aria-label', msg);
    const done = v => { dismiss(); res(v); };
    o.close = () => done(false);
    o.onclick = e => { const b = e.target.closest('button'); if (b) done(b.dataset.a === '1'); };
    o.querySelector(danger ? '[data-a="0"]' : '[data-a="1"]').focus();
  });
}
function promptBox(msg, val = '', ok = 'Create', allowEmpty = false) {
  return new Promise(res => {
    const o = overlay('md', '<p>' + esc(msg) + '</p><input class="inl" style="width:100%;height:30px;margin-bottom:14px"><div class="btns"><button class="btn" data-a="0">Cancel</button><button class="btn pri" data-a="1">' + esc(ok) + '</button></div>');
    const inp = o.querySelector('input'); inp.value = val; inp.focus(); inp.select();
    const dismiss = o.close;
    o.firstElementChild.setAttribute('aria-label', msg);
    inp.setAttribute('aria-label',msg);
    const done = v => { dismiss(); res(v); };
    o.close = () => done(null);
    const value = () => allowEmpty ? inp.value.trim() : inp.value.trim() || null;
    o.onclick = e => { const b = e.target.closest('button'); if (b) done(b.dataset.a === '1' ? value() : null); };
    inp.onkeydown = e => { if (e.key === 'Enter') done(value()); };
  });
}
/* context menu */
function menu(x, y, items) {
  closeMenu();
  const previous=document.activeElement;
  const m=highhElement('div',{attrs:{id:'ctx',role:'menu','aria-label':'Context actions'}});
  const controls=[];
  for(const item of items){
    if(item==='-'){m.append(highhElement('div',{className:'sep',attrs:{role:'separator'}}));continue;}
    if(item.head){m.append(highhElement('div',{className:'mi head',text:item.head,attrs:{role:'presentation'}}));continue;}
    const meta=highhElement('span',{className:item.sl?'sl':'ck',text:item.sl||(item.on?'✓':''),attrs:{'aria-hidden':'true'}});
    const button=highhElement('button',{className:'mi'+(item.danger?' danger':''),attrs:{type:'button',role:'menuitem',tabindex:-1},children:[meta,document.createTextNode(item.label)]});
    if(item.hint)button.append(highhElement('small',{text:item.hint}));
    button.onclick=()=>{closeMenu(true);item.run();};
    controls.push(button);m.append(button);
  }
  m.restoreFocus=()=>{if(previous?.isConnected)previous.focus({preventScroll:true});};
  document.body.appendChild(m);
  const bounds=m.getBoundingClientRect();
  m.style.left=Math.max(0,Math.min(x,innerWidth-bounds.width-8))+'px';
  m.style.top=Math.max(0,Math.min(y,innerHeight-bounds.height-8))+'px';
  m.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeMenu(true);return;}
    if(event.key==='Tab'){closeMenu(true);return;}
    const movement={ArrowDown:1,ArrowUp:-1,Home:0,End:0};
    if(!controls.length||!Object.hasOwn(movement,event.key))return;
    const current=controls.indexOf(document.activeElement);
    const next=event.key==='Home'?0:event.key==='End'?controls.length-1:
      (current+movement[event.key]+controls.length)%controls.length;
    event.preventDefault();controls[next].focus();
  });
  controls[0]?.focus({preventScroll:true});
}
const closeMenu = (restore=false) => {
  const m=$('#ctx');
  if(!m)return;
  m.remove();
  if(restore===true)m.restoreFocus();
};
document.addEventListener('mousedown', e => { if (!e.target.closest('#ctx')) closeMenu(); }, true);
window.addEventListener('blur', closeMenu);

/* ---------- state ---------- */
let D = { folders: [], pins: [], trash: 0, root: '', build: '' };
let cur = null;            // {path, folder, fresh}
let blocks = [];
let dirty = false, saveT = null, saving = Promise.resolve();
let query = '', tagF = '';
let openF = new Set(store.get('open', ['Inbox', 'Daily']));
let recents = store.get('recents', []);
let SCH = {}, dbF = null, dbMonth = new Date(), dbQ = '', rec = null;
let hk = null, lastFocus = { i: -1, pos: 0 }, view = 'note';

const parentFolder = path => path.slice(0, Math.max(0, path.lastIndexOf('/')));
const leafName = path => path.slice(path.lastIndexOf('/') + 1);
function expandFolder(path) {
  for (let name = path; name; name = parentFolder(name)) openF.add(name);
  store.set('open', [...openF]);
}
const allNotes = () => D.folders.flatMap(f => f.notes.map(n => Object.assign({ folder: f.name }, n)));
const noteBy = p => allNotes().find(n => n.path === p);
const isDaily = () => cur && cur.folder === 'Daily';
const wikiResolve = title => Boolean(resolveNoteReference(title, cur?.path || "").note);

/* ---------- sidebar ---------- */
async function loadTree() {
  const d = await api('/api/tree');
  D = d; document.dispatchEvent(new Event('highhx:vault')); ['#fVaults', '#fCollaborate', '#fMarket', '#fCapture', '#fNotebooks', '#fHTTP', '#fSqlite', '#fCanvas', '#fProjects', '#fProductivity', '#fFinance', '#fSync', '#fCRM', '#fBooks', '#fWorkbooks', '#fDiagrams'].forEach(selector => { $(selector).hidden = Boolean(D.role && D.role !== 'owner'); }); renderNoteTabs(); renderTree(); renderFoot(); if (cur && view === 'note') renderLinks();
  if (view === 'db' && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#dbv'))) renderDb();
}
function renderFoot() {
  $('#fTrash').innerHTML = I.trash + ' Recently Deleted' + (D.trash ? ' <span class="dot">' + D.trash + '</span>' : '');
}
function noteRow(n, folder, extra) {
  const sel = cur && cur.path === n.path ? ' sel' : '';
  return '<div class="row note' + sel + '" draggable="true" data-p="' + esc(n.path) + '">' + ((n.props && n.props.icon) ? '<span class="ei">' + esc(n.props.icon) + '</span>' : I.note) + '<span class="nm">' + esc(n.title) + '</span>' + (extra ? '<span class="cnt">' + esc(extra) + '</span>' : '') + '</div>';
}
function renderTree() {
  const t = $('#tree'), keep = t.scrollTop, all = allNotes();
  let h = '';
  const q = query.trim().toLowerCase();
  $('#sclear').classList.toggle('hide', !(q || tagF));
  if (q || tagF) {
    const toks = q.split(/\s+/).filter(Boolean);
    const res = all.filter(n => (!tagF || (n.tags || []).map(x => x.replace('#', '')).includes(tagF)) && toks.every(k => (n.title.toLowerCase() + ' ' + n.text).includes(k))).slice(0, 120);
    h = '<div class="swh" style="padding-left:8px">' + res.length + (res.length === 1 ? ' result' : ' results') + (tagF ? ' for #' + esc(tagF) : '') + '</div>' +
      (res.map(n => noteRow(n, n.folder, n.folder)).join('') || '<div class="row none">Nothing found</div>');
  } else {
    const pins = D.pins.map(noteBy).filter(Boolean);
    h += '<div class="row allrow' + (view === 'db' && dbF === '*' ? ' sel' : '') + '" id="allrow"><span class="fi">' + I.table + '</span><span class="nm">All notes</span><span class="cnt">' + all.length + '</span></div>';
    if (pins.length) h += '<div class="grp pins open"><div class="row folder" style="cursor:default"><span class="fi" style="color:var(--acc)">' + I.pin + '</span><span class="nm">Pinned</span></div><div class="kids"><div class="inner">' + pins.map(n => noteRow(n, n.folder, n.folder)).join('') + '</div></div></div>';
    const children = new Map();
    for (const folder of D.folders) {
      const parent = parentFolder(folder.name);
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(folder);
    }
    const folderRows = (parent = '') => (children.get(parent) || []).map(f => {
      const open = openF.has(f.name);
      return '<div class="grp' + (open ? ' open' : '') + '" data-f="' + esc(f.name) + '"><div class="row folder' + (cur && cur.folder === f.name ? ' cur' : '') + '"><span class="chev">' + I.chev + '</span><span class="fi">' + (f.name === 'Daily' ? I.sun : I.folder) + '</span><span class="nm">' + esc(leafName(f.name)) + '</span>' +
        (f.todo ? '<span class="tdo" title="Open to-dos in the latest daily note">' + f.todo + '</span>' : '') + '<span class="cnt">' + f.notes.length + '</span><span class="plus tbl" title="Open as table">' + I.table + '</span><span class="plus" title="New note here">' + I.plus + '</span></div>' +
        '<div class="kids"><div class="inner">' + (treeRows(f.notes, f.name) + folderRows(f.name) || '<div class="row none">No notes</div>') + '</div></div></div>';
    }).join('');
    h += folderRows();
    // tags
    const tc = {};
    all.forEach(n => (n.tags || []).forEach(x => { x = x.replace('#', ''); tc[x] = (tc[x] || 0) + 1; }));
    const tags = Object.keys(tc).sort((a, b) => tc[b] - tc[a] || a.localeCompare(b)).slice(0, 24);
    if (tags.length) h += '<div class="tagbox"><h6 id="tagh">' + I.tag + ' Tags</h6><div class="chips">' + tags.map(x => '<button class="chip" data-tag="' + esc(x) + '">#' + esc(x) + '<small>' + tc[x] + '</small></button>').join('') + '</div></div>';
  }
  t.innerHTML = h; t.scrollTop = keep;
}
$('#tree').addEventListener('click', e => {
  const note = e.target.closest('.row.note');
  if (note) return openNote(note.dataset.p);
  const chip = e.target.closest('.chip');
  if (chip) { tagF = tagF === chip.dataset.tag ? '' : chip.dataset.tag; query = ''; $('#q').value = ''; return renderTree(); }
  if (e.target.closest('#allrow')) return openDb('*');
  const plus = e.target.closest('.plus');
  const g = e.target.closest('.grp[data-f]');
  if (plus && g) { e.stopPropagation(); return plus.classList.contains('tbl') ? openDb(g.dataset.f) : newNote(g.dataset.f); }
  if (g && e.target.closest('.folder')) {
    const n = g.dataset.f;
    if (openF.has(n)) openF.delete(n); else openF.add(n);
    store.set('open', [...openF]); g.classList.toggle('open'); showMain('note');
  }
});
$('#tree').addEventListener('contextmenu', e => {
  e.preventDefault();
  const note = e.target.closest('.row.note'), g = e.target.closest('.grp[data-f]');
  if (note) {
    const p = note.dataset.p, pinned = D.pins.includes(p);
    menu(e.clientX, e.clientY, [
      { label: pinned ? 'Unpin' : 'Pin to top', run: () => pinNote(p, !pinned) }, { label: 'Add sub-page', run: () => addSub(p) }, ...(((noteBy(p) || {}).props || {}).parent ? [{ label: 'Move out of parent page', run: () => unnestNote(p) }] : []), { label: 'Duplicate', run: () => dupNote(noteBy(p)) }, '-',
      { head: 'Move to' }, ...D.folders.filter(f => f.name !== parentFolder(p)).map(f => ({ label: f.name, run: () => moveNote(p, f.name) })), '-',
      { label: 'Delete', danger: true, run: () => deleteNote(p) }]);
  } else if (g) {
    const n = g.dataset.f, fixed = n === 'Inbox' || n === 'Daily';
    menu(e.clientX, e.clientY, [{ label: 'New note', run: () => newNote(n) }, { label: 'Clip a web page…', run: () => clipDialog(n) }, { head: 'New from template' }, ...TEMPLATES.map(t => ({ label: t.icon + '  ' + t.name, run: () => createNote(n, { tpl: t }) })), '-', { label: 'Open as table', run: () => openDb(n) }, { label: 'New subfolder…', run: () => newFolder(n) }, '-',
      ...(fixed ? [] : [{ label: 'Rename…', run: () => renameFolder(n) }, { label: 'Delete folder…', danger: true, run: () => deleteFolder(n) }])]);
  } else menu(e.clientX, e.clientY, [{ label: 'New folder…', run: newFolder }]);
});
/* drag a note onto a folder */
$('#tree').addEventListener('dragstart', e => { const n = e.target.closest('.row.note'); if (n) { e.dataTransfer.setData('text/jot', n.dataset.p); e.dataTransfer.effectAllowed = 'move'; } });
$('#tree').addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/jot')) { const g = e.target.closest('.grp[data-f]'); document.querySelectorAll('.grp.drop').forEach(x => x.classList.remove('drop')); if (g) { e.preventDefault(); g.classList.add('drop'); } } });
$('#tree').addEventListener('dragleave', e => { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('#tree')) document.querySelectorAll('.grp.drop').forEach(x => x.classList.remove('drop')); });
$('#tree').addEventListener('drop', e => {
  document.querySelectorAll('.grp.drop').forEach(x => x.classList.remove('drop'));
  const p = e.dataTransfer.getData('text/jot'), g = e.target.closest('.grp[data-f]');
  if (p && g) { e.preventDefault(); e.stopPropagation(); moveNote(p, g.dataset.f); }
});
$('#q').addEventListener('input', e => { query = e.target.value; tagF = ''; $('#sclear').classList.toggle('hide', !query); renderTree(); });
$('#sclear').onclick = () => { $('#q').value = ''; query = ''; tagF = ''; $('#sclear').classList.add('hide'); renderTree(); };
$('#q').addEventListener('keydown', e => {
  if (e.key === 'Escape') { $('#sclear').click(); e.target.blur(); }
  if (e.key === 'Enter') { const r = $('#tree .row.note'); if (r) openNote(r.dataset.p); }
});
(() => { // resizable sidebar
  const g = $('#grip'); let on = false;
  g.addEventListener('mousedown', e => { on = true; e.preventDefault(); document.body.style.cursor = 'col-resize'; });
  addEventListener('mousemove', e => { if (on) { S.w = Math.max(190, Math.min(460, e.clientX)); $('#side').style.setProperty('--w', S.w + 'px'); } });
  addEventListener('mouseup', () => { if (on) { on = false; document.body.style.cursor = ''; store.set('w', S.w); } });
})();

/* ---------- folder / note actions ---------- */
async function newFolder(parent = "") {
  const n = await promptBox('Name for the new folder'); if (!n) return;
  try { const r = await api('/api/new_folder', { name: n, parent }); expandFolder(r.name); await loadTree(); } catch (e) { toast(e.message); }
}
async function renameFolder(name) {
  const n = await promptBox('Rename folder', leafName(name), 'Rename'); if (!n || n === leafName(name)) return;
  try { await flush(); const r = await api('/api/rename_folder', { name, new: n }); for (const folder of [...openF]) if (folder === name || folder.startsWith(name + '/')) {
    openF.delete(folder); openF.add(r.name + folder.slice(name.length));
  } store.set('open', [...openF]);
  if (cur && cur.path.startsWith(name + '/')) {
    cur.path = r.name + cur.path.slice(name.length); cur.folder = parentFolder(cur.path);
  }
  remapNoteTabs(path => path.startsWith(name + '/') ? r.name + path.slice(name.length) : path);
  await loadTree(); syncBar(); } catch (e) { toast(e.message); }
}
async function deleteFolder(name) {
  if (!await confirmBox('Delete the folder "' + name + '" and its ' + D.folders.filter(row => row.name === name || row.name.startsWith(name + '/')).reduce((count, row) => count + row.notes.length, 0) + ' notes? You can bring it back from Recently Deleted for 30 days.', 'Delete', true)) return;
  try { await flush(); await api('/api/delete_folder', { name }); remapNoteTabs(path => path.startsWith(name + '/') ? null : path); if (cur && cur.path.startsWith(name + '/')) { cur = null; showMain('empty'); } await loadTree(); toast('Moved to Recently Deleted'); } catch (e) { toast(e.message); }
}
async function newNote(folder) {
  folder = folder || (cur && cur.folder) || 'Inbox';
  try { await flush(); const r = await api('/api/new_note', { folder }); expandFolder(folder); await loadTree(); await openNote(r.path, { fresh: true }); $('#title').focus(); } catch (e) { toast(e.message); }
}
async function pinNote(p, pinned) { try { await api('/api/pin', { path: p, pinned }); await loadTree(); syncBar(); toast(pinned ? 'Pinned' : 'Unpinned'); } catch (e) { toast(e.message); } }
async function moveNote(p, folder) {
  try { await flush(); const r = await api('/api/move', { path: p, folder }); replaceNoteTab(p, r.path); if (cur && cur.path === p) { cur.path = r.path; cur.folder = folder; } expandFolder(folder); await loadTree(); syncBar(); toast('Moved to ' + folder); } catch (e) { toast(e.message); }
}
async function deleteNote(p) {
  try {
    if (cur && cur.path === p) { clearTimeout(saveT); dirty = false; }
    await api('/api/delete_note', { path: p });
    remapNoteTabs(path => path === p ? null : path);
    if (cur && cur.path === p) { cur = null; showMain('empty'); }
    await loadTree(); toast('Moved to Recently Deleted');
  } catch (e) { toast(e.message); }
}
async function openDaily() { try { await flush(); const r = await api('/api/daily', {}); openF.add('Daily'); store.set('open', [...openF]); await loadTree(); await openNote(r.path); } catch (e) { toast(e.message); } }

/* ---------- note model ---------- */
const ATT_IMG = /^!\[[^\]]*\]\((?:\.\.\/)*_assets\/([^)\s]+)\)\s*$/, ATT_FILE = /^\[([^\]]*)\]\((?:\.\.\/)*_assets\/([^)\s]+)\)\s*$/, TODO = /^- \[( |x|X)\] ?(.*)$/;
function parseBody(body, daily) {
  const out = []; let buf = null;
  const flushT = () => { if (buf) { out.push({ t: 'text', text: buf.join('\n') }); buf = null; } };
  let fence = false;
  for (const line of body.split('\n')) {
    let m;
    if (/^```/.test(line)) fence = !fence;
    if (!fence && /^#{1,6}\s+\S/.test(line) && !(daily && TODO.test(line))) { flushT(); out.push({ t: 'text', text: line }); continue; }   // each heading is its own block, so only the line you edit shows raw marks
    if ((m = line.match(ATT_IMG))) { flushT(); out.push({ t: 'att', name: m[1], display: m[1], kind: kindOf(m[1]) }); }
    else if ((m = line.match(ATT_FILE))) { flushT(); out.push({ t: 'att', name: m[2], display: m[1] || m[2], kind: kindOf(m[2]) }); }
    else if (daily && (m = line.match(TODO))) { flushT(); out.push({ t: 'todo', text: m[2], done: m[1] !== ' ' }); }
    else (buf = buf || []).push(line);
  }
  flushT();
  if (!out.length || out[out.length - 1].t !== 'text') out.push({ t: 'text', text: '' });
  return out;
}
function serialize() {
  const depth = cur ? (cur.folder ? cur.folder.split('/').length : 0) : 1;
  const assets = '../'.repeat(depth) + '_assets/';
  return blocks.map(b => b.t === 'att' ? (b.kind === 'image' ? '![](' + assets + b.name + ')' : '[' + b.display.replace(/[\[\]\n]/g, ' ') + '](' + assets + b.name + ')')
    : b.t === 'todo' ? '- [' + (b.done ? 'x' : ' ') + '] ' + b.text : b.text).join('\n');
}
const fullText = () => { const body = serialize(); return body === '' ? $('#title').value : $('#title').value + '\n' + body; };

/* ---------- open / save ---------- */
async function openNote(path, opts = {}) {
  if (cur && cur.path === path && view === 'note') return;
  dbF = null;
  await flush(); if (dirty || cur?.hold) return; await leaveCurrent();
  try {
    const r = await api('/api/note?path=' + encodeURIComponent(path));
    const folder = parentFolder(path);
    cur = { path, folder, fresh: !!opts.fresh, props: r.props || {}, mtime: r.mtime };
    const nl = r.content.indexOf('\n'), title = nl < 0 ? r.content : r.content.slice(0, nl), body = nl < 0 ? '' : r.content.slice(nl + 1);
    $('#title').value = title; blocks = parseBody(body, folder === 'Daily'); lastFocus = { i: -1, pos: 0 };
    recents = [path, ...recents.filter(x => x !== path)].slice(0, 12); store.set('recents', recents);
    rememberNoteTab(path);
    showMain('note'); renderBlocks(); renderTree(); syncBar(); renderLinks(); renderProps(); try { Jot.emit('open', { path, title }); } catch (e) {}
    $('#scroll').scrollTop = 0;
    WorkspaceDrafts.offer(cur,r.content).catch(error=>toast(error.message));
    if (opts.focusEnd) focusBlock(blocks.length - 1, 1e9);
  } catch (e) { toast(e.message); }
}
async function leaveCurrent() {
  if (cur && cur.fresh && !$('#title').value.trim() && !serialize().trim()) { try { await api('/api/discard', { path: cur.path }); } catch (e) {} await loadTree(); }
}
function markDirty() {
  dirty = true; if(cur)WorkspaceDrafts.persist(cur.path,fullText(),cur.mtime); setStatus('Editing…'); clearTimeout(saveT); saveT = setTimeout(flush, 600);
}
function setStatus(s) { const e = $('#status'); e.setAttribute('role','status'); e.textContent = s; e.classList.add('on'); clearTimeout(setStatus.t); if (s === 'Saved') setStatus.t = setTimeout(() => e.classList.remove('on'), 1400); }
function flush() {
  clearTimeout(saveT);
  if (!dirty || !cur || cur.hold) return saving;
  dirty = false; const path = cur.path, content = fullText();
  saving = saving.then(async () => {
    try {
      setStatus('Saving…');
      const r = await api('/api/save', { path, content, base: cur && cur.path === path ? cur.mtime : undefined });
      if (r.conflict) { dirty = true; setStatus('Needs a choice'); showConflict(path, r); return; }
      WorkspaceDrafts.clean(path,content);
      if (cur && cur.path === path && r.mtime) cur.mtime = r.mtime;
      if (cur && cur.path === path && r.path !== path) { replaceNoteTab(path, r.path); cur.path = r.path; cur.folder = parentFolder(r.path); }
      cur && (cur.fresh = cur.fresh && !content.trim());
      setStatus('Saved'); await loadTree(); syncBar(); try { Jot.emit('save', { path, title: $('#title').value }); } catch (e) {}
    } catch (e) { dirty = true; setStatus('Not saved'); toast('Could not save: ' + e.message); if (/renamed or removed/.test(e.message)) { dirty = false; cur = null; showMain('empty'); loadTree(); } }
  });
  return saving;
}
addEventListener('beforeunload', () => { if (dirty && cur) { try { fetch('/api/save', { method: 'POST', keepalive: true, headers: { 'X-Notes': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ path: cur.path, content: fullText(), base: cur.mtime }) }); } catch (e) {} } });
addEventListener('focus', () => { if (!dirty) loadTree().catch(() => {}); });

function showMain(v) {
  view = v === 'note' && !cur ? 'empty' : v;
  renderNoteTabs();
  $('#doc').classList.toggle('hide', view !== 'note');
  $('#empty').classList.toggle('hide', view !== 'empty');
  $('#trashv').classList.toggle('hide', view !== 'trash');
  $('#dbv').classList.toggle('hide', view !== 'db'); $('#agv').classList.toggle('hide', view !== 'agenda'); $('#mlv').classList.toggle('hide', view !== 'mail'); $('#pgv').classList.toggle('hide', view !== 'plug'); $('#idv').classList.toggle('hide', view !== 'ide');
  if (view !== 'db') dbF = null;
  document.querySelectorAll('.pbtn').forEach(b => b.classList.toggle('hide', !(view === 'note' || view === 'empty')));
  if (view === 'empty') setTimeout(() => { if (view === 'empty' && typeof renderHome === 'function') renderHome(); }, 0);
  ['#bAtt', '#bCal', '#bListen', '#bMic', '#bSource', '#bSplitNote', '#bPresent', '#bGraph', '#bHist', '#bPin', '#bDel'].forEach(s => $(s).classList.toggle('hide', view !== 'note'));
  if (view === 'agenda') $('#bct').textContent = 'Calendar'; if (view === 'mail') $('#bct').textContent = 'Email'; if (view === 'plug') $('#bct').textContent = 'Plugin Studio'; if (view === 'ide') $('#bct').textContent = 'Code';
  $('#bcf').classList.toggle('hide', view !== 'note'); $('#bcs').classList.toggle('hide', view !== 'note');
  if (view === 'trash') { $('#bct').textContent = 'Recently Deleted'; }
  if (view === 'empty') $('#bct').textContent = '';
  $('#tool-directory').classList.toggle('hide', view !== 'tools');
  document.dispatchEvent(new CustomEvent('highhx:view', {detail:{view,path:view==='note'?cur?.path:''}}));
  const hp = $('.hvp'); if (hp) hp.remove(); const hv = $('.hv'); if (hv) hv.remove();
}
function syncBar() {
  if (!cur || view !== 'note') return;
  $('#bcf').textContent = cur.folder;
  $('#bct').textContent = $('#title').value || 'Untitled';
  renderCrumbs(); $('#bPin').classList.toggle('on', D.pins.includes(cur.path));
  $('#bPin').title = D.pins.includes(cur.path) ? 'Unpin' : 'Pin to top';
}
$('#title').addEventListener('input', () => { markDirty(); $('#bct').textContent = $('#title').value || 'Untitled'; });
$('#title').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); focusBlock(0, 0); } });
$('#bcf').onclick = () => { if (cur) { expandFolder(cur.folder); renderTree(); } };
$('#bPin').onclick = () => cur && pinNote(cur.path, !D.pins.includes(cur.path));
$('#bDel').onclick = async () => { if (cur && await confirmBox('Move this note to Recently Deleted?', 'Delete', true)) deleteNote(cur.path); };
$('#bAtt').onclick = () => $('#file').click();
$('#bHist').onclick = openHistory;
$('#fToday').innerHTML = I.sun + ' Today'; $('#fQuick').innerHTML = I.bolt + ' Quick'; $('#fFolder').innerHTML = I.fplus + ' Folder';
$('#fToday').onclick = openDaily; $('#fQuick').onclick = () => WorkspacePlatform.window.quick(); $('#fFolder').onclick = () => newFolder();
$('#fTrash').onclick = openTrash; $('#fSet').innerHTML = I.gear; $('#fSet').onclick = openSettings;
$('#bListen').innerHTML = I.speaker; $('#bListen').onclick = listenToNote; $('#fRead').innerHTML = I.speaker + ' Listen'; $('#fRead').onclick = () => openReader(''); $('#bMic').innerHTML = I.mic; $('#bMic').onclick = toggleVoice; $('#sico').innerHTML = I.search; $('#bAtt').innerHTML = I.clip; $('#bHist').innerHTML = I.hist; $('#bPin').innerHTML = I.pin; $('#bDel').innerHTML = I.trash;
$('#eico').innerHTML = sv({ w: 46 }, '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>');

/* ---------- block editor ---------- */
const fit = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
function renderBlocks() {
  const host = $('#blocks'); host.innerHTML = '';
  blocks.forEach((b, i) => { const e = mkBlock(b, i); decorateBlock(e, i); host.appendChild(e); });
  statAtts(); applyRO();
}
function renderMd(el, b) {
  el.innerHTML = MD.render(b.text, { resolve: wikiResolve, embeds: true });
  hydrateNoteDiagrams(el);
  if (cur) hydrateNoteEmbeds(el, cur.path);
  hydrateCards(el); try { hydrateCode(el, b); } catch (e) {}
}
function mkBlock(b, i) {
  const el = document.createElement('div'); el.dataset.i = i;
  if (b.t === 'att') return mkAtt(b, i, el);
  el.className = 'blk ' + b.t + (b.t === 'todo' && b.done ? ' done' : '');
  const ta = document.createElement('textarea'); ta.rows = 1; ta.spellcheck = true; ta.value = b.text;
  if (b.t === 'todo') { const cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'cb'; cb.checked = b.done; cb.onchange = () => { b.done = cb.checked; el.classList.toggle('done', b.done); markDirty(); loadTreeSoon(); }; el.appendChild(cb); }
  el.appendChild(ta);
  let md = null;
  if (b.t === 'text') {
    md = document.createElement('div'); md.className = 'md'; el.appendChild(md);
    if (b.text.trim()) { el.classList.add('rendered'); renderMd(md, b); }
    md.addEventListener('click', e => {
      if (e.target.closest('.cbar') || (e.target.closest('pre') && e.offsetY < 26 && e.target.tagName === 'PRE')) return;
      const a = e.target.closest('a');
      if (a) { e.preventDefault(); e.stopPropagation(); return mdLink(a); }
      if (e.target.closest('summary, .note-embed')) return;
      const off = MD.caretOffset(md, b.text, e.clientX, e.clientY);
      el.classList.remove('rendered'); ta.focus(); ta.setSelectionRange(off, off); fit(ta);
    });
  }
  const dsel = () => ({ i: +el.dataset.i });
  ta.addEventListener('focus', () => { el.classList.remove('rendered'); fit(ta); lastFocus.i = +el.dataset.i; });
  ta.addEventListener('blur', () => {
    lastFocus.pos = ta.selectionStart;
    if (b.t === 'text' && md && b.text.trim()) { renderMd(md, b); el.classList.add('rendered'); }
    if (b.t === 'text' && isDaily()) splitTodos(+el.dataset.i);
  });
  ta.addEventListener('keyup', () => { lastFocus.pos = ta.selectionStart; });
  ta.addEventListener('click', () => { lastFocus.pos = ta.selectionStart; });
  ta.addEventListener('input', () => {
    if (b.t === 'todo') ta.value = ta.value.replace(/\n/g, ' ');
    b.text = ta.value; fit(ta); lastFocus.pos = ta.selectionStart; markDirty();
    if (b.t === 'text' && isDaily() && /(^|\n)- \[[ xX]\] /.test(ta.value)) splitTodos(+el.dataset.i, true);
    if (b.t === 'text' && !wikiSuggest(ta)) slashSuggest(ta);
  });
  ta.addEventListener('keydown', e => blockKey(e, +el.dataset.i, ta));
  ta.addEventListener('paste', e => { if (e.clipboardData && e.clipboardData.files && e.clipboardData.files.length) return; });
  requestAnimationFrame(() => fit(ta));
  return el;
}
function mdLink(a) {
  if (a.classList.contains('footnote-ref')) {
    followNoteFootnote(a, $('#blocks'));
    return;
  }
  if (a.classList.contains('wl')) return openByTitle(a.dataset.t);
  if (a.classList.contains('tag')) { tagF = a.dataset.tag; query = ''; $('#q').value = ''; renderTree(); return; }
  if (a.classList.contains('asset')) { const n = a.dataset.n; return kindOf(n) === 'sheet' ? Sheet.open(n, a.textContent) : openFile(n); }
  if (a.href) post_open(a.href);
}
function post_open(u) { if (nat) window.open(u); else window.open(u, '_blank', 'noopener'); }
async function openByTitle(t) {
  const { note, name, anchor } = resolveNoteReference(t, cur?.path || '');
  if (note) return jumpToNoteAnchor(note.path, anchor);
  if (!name || anchor) return toast('Referenced note was not found');
  if (!await confirmBox('There is no note called "' + t + '". Create it?', 'Create')) return;
  try { const r = await api('/api/quick', { text: t }); await loadTree(); openNote(r.path, { focusEnd: true }); } catch (e) { toast(e.message); }
}
let tTree; const loadTreeSoon = () => { clearTimeout(tTree); tTree = setTimeout(() => { if (!dirty) loadTree().catch(() => {}); else flush(); }, 700); };

/* split a text block into todo blocks (Daily notes only) */
function splitTodos(i, typing) {
  const b = blocks[i]; if (!b || b.t !== 'text' || !/(^|\n)- \[[ xX]\] ?/.test(b.text)) return;
  const ta = document.querySelector('#blocks .blk[data-i="' + i + '"] textarea');
  const caret = ta ? ta.selectionStart : 0, before = b.text.slice(0, caret);
  const parts = parseBody(b.text, true);
  if (parts.length === 1 && parts[0].t === 'text') return;
  // find where the caret lands
  let focusI = -1;
  if (typing) { const lines = before.split('\n').length - 1; let n = 0; parts.forEach((p, k) => { const c = p.t === 'text' ? p.text.split('\n').length : 1; if (focusI < 0 && lines < n + c) focusI = k; n += c; }); }
  blocks.splice(i, 1, ...parts);
  if (blocks[blocks.length - 1].t !== 'text') blocks.push({ t: 'text', text: '' });
  renderBlocks(); markDirty();
  if (typing) focusBlock(i + Math.max(0, focusI), 1e9);
}
function focusBlock(i, pos) {
  i = Math.max(0, Math.min(blocks.length - 1, i));
  const el = document.querySelector('#blocks .blk[data-i="' + i + '"]'); if (!el) return;
  const ta = el.querySelector('textarea');
  if (!ta) { // attachment: try the next editable block
    return focusBlock(i + (pos === 1e9 ? -1 : 1), pos);
  }
  el.classList.remove('rendered'); ta.focus(); fit(ta);
  const p = Math.min(pos, ta.value.length); ta.setSelectionRange(p, p);
  el.scrollIntoView({ block: 'nearest' });
}
function blockKey(e, i, ta) {
  const b = blocks[i], v = ta.value, s = ta.selectionStart, end = ta.selectionEnd;
  if (e.metaKey || e.ctrlKey) return;
  if (b.t === 'todo') {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!v.trim()) { b.t = 'text'; b.text = ''; delete b.done; renderBlocks(); focusBlock(i, 0); markDirty(); return; }
      blocks.splice(i + 1, 0, { t: 'todo', text: v.slice(s), done: false }); b.text = v.slice(0, s);
      renderBlocks(); focusBlock(i + 1, 0); markDirty(); return;
    }
    if (e.key === 'Backspace' && s === 0 && end === 0) {
      e.preventDefault(); b.t = 'text'; delete b.done; renderBlocks(); focusBlock(i, 0); markDirty(); return;
    }
  }
  if (b.t === 'text' && e.key === 'Backspace' && s === 0 && end === 0 && i > 0) {
    const p = blocks[i - 1];
    if (p.t === 'text' || p.t === 'todo') {
      e.preventDefault(); const at = p.text.length; p.text += v; blocks.splice(i, 1); renderBlocks(); focusBlock(i - 1, at); markDirty(); return;
    }
  }
  if (e.key === 'ArrowUp' && !v.slice(0, s).includes('\n') && !e.shiftKey) { if (i > 0) { e.preventDefault(); focusBlock(i - 1, 1e9); } else { e.preventDefault(); $('#title').focus(); } }
  if (e.key === 'ArrowDown' && !v.slice(end).includes('\n') && !e.shiftKey && i < blocks.length - 1) { e.preventDefault(); focusBlock(i + 1, 0); }
  if (e.key === 'Tab' && b.t === 'text') { e.preventDefault(); document.execCommand('insertText', false, '  '); }
  if (b.t === 'text' && e.key === 'Enter') { // continue lists
    const ls = v.lastIndexOf('\n', s - 1) + 1, line = v.slice(ls, s), m = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (m && s === end) {
      e.preventDefault();
      if (!m[3].trim()) { ta.setSelectionRange(ls, s); document.execCommand('delete'); document.execCommand('insertText', false, '\n'); return; }
      const nx = /\d/.test(m[2]) ? (parseInt(m[2]) + 1) + m[2].slice(-1) : m[2];
      document.execCommand('insertText', false, '\n' + m[1] + nx + ' ');
    }
  }
}
/* click below the text → edit the last block */
$('#scroll').addEventListener('mousedown', e => {
  if (e.target.id === 'scroll' || e.target.classList.contains('wrap') || e.target.id === 'blocks' || e.target.id === 'subs' || e.target.id === 'cmts' || e.target.id === 'links') {
    const last = blocks.length - 1; if (last >= 0 && blocks[last].t === 'text') { e.preventDefault(); focusBlock(last, 1e9); }
  }
});

/* ---------- [[ wiki-link and / block menus ---------- */
let wk = null;
function wikiSuggest(ta) {
  const s = ta.selectionStart, m = ta.value.slice(0, s).match(/\[\[([^\]\n|]*)$/);
  if (!m) { if (wk && wk.kind === 'wiki') wikiClose(); return false; }
  const q = m[1].toLowerCase(), list = allNotes().filter(n => (!cur || n.path !== cur.path) && n.title.toLowerCase().includes(q)).slice(0, 7);
  if (!list.length) { wikiClose(); return true; }
  const r = ta.getBoundingClientRect();
  wk = { kind: 'wiki', ta, start: s - m[1].length, end: s, list, pick: n => { wk = null; ta.focus(); ta.setSelectionRange(s - m[1].length, s); document.execCommand('insertText', false, n.title + ']]'); } };
  menu(r.left + 20, Math.min(r.bottom, innerHeight - 220), list.map(n => ({ label: n.title, hint: n.folder, run: () => wk && wk.pick(n) })));
  const first = $('#ctx .mi'); if (first) first.classList.add('act');
  return true;
}
function wikiClose() { wk = null; closeMenu(); }
const SLASH = [
  { l: 'Text', s: 'Aa', ins: '' }, { l: 'Heading 1', s: 'H1', ins: '# ' }, { l: 'Heading 2', s: 'H2', ins: '## ' }, { l: 'Heading 3', s: 'H3', ins: '### ' },
  { l: 'Bulleted list', s: '•', ins: '- ' }, { l: 'Numbered list', s: '1.', ins: '1. ' }, { l: 'To-do', s: '☑', ins: '- [ ] ', daily: true },
  { l: 'Quote', s: '❝', ins: '> ' }, { l: 'Callout', s: '💡', ins: '> [!NOTE] ' }, { l: 'Toggle', s: '▸', ins: '<details><summary>Toggle title</summary>\n\n</details>', back: 22, sel: 12 },
  { l: 'Code block', s: '</>', ins: '```\n\n```', back: 4 }, { l: 'Divider', s: '—', ins: '---\n' },
  { l: 'Table', s: '▦', ins: '| Column | Column |\n| --- | --- |\n|  |  |\n' }, { l: "Today's date", s: '📅', fn: () => dkey(new Date()) },
  { l: 'Current time', s: '🕒', fn: () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) }, { l: 'Link to a note', s: '[[', ins: '[[' },
  { l: 'Image or file', s: '📎', act: () => $('#file').click() }, { l: 'Voice note', s: '🎙', act: () => startVoice() },
  { l: 'Sub-page', s: '📄', act: () => cur && addSub(cur.path) }, { l: 'Bookmark', s: '🔖', ins: '[bookmark](https://)', back: 1, sel: 8 }, { l: 'Embed (YouTube, Maps…)', s: '▶', ins: '[embed](https://)', back: 1, sel: 8 },
  { l: '2 columns', s: '◫', ins: ':::columns\nLeft side\n|||\nRight side\n:::\n' }, { l: '3 columns', s: '▥', ins: ':::columns\nOne\n|||\nTwo\n|||\nThree\n:::\n' }
];
function slashSuggest(ta) {
  const s = ta.selectionStart, m = ta.value.slice(0, s).match(/(^|\s)\/([A-Za-z0-9 ]{0,18})$/);
  if (!m) { if (wk && wk.kind === 'slash') wikiClose(); return false; }
  const q = m[2].toLowerCase(), list = SLASH.filter(x => (!x.daily || isDaily()) && x.l.toLowerCase().includes(q)).slice(0, 12);
  if (!list.length) { wikiClose(); return true; }
  const start = s - m[2].length - 1, r = ta.getBoundingClientRect();
  wk = { kind: 'slash', ta, list, pick: it => {
    wk = null; ta.focus(); ta.setSelectionRange(start, s); document.execCommand('delete');
    if (it.act) return it.act();
    const txt = it.fn ? it.fn() : it.ins; if (!txt) return;
    document.execCommand('insertText', false, txt);
    if (it.back) { const p = ta.selectionStart - it.back; ta.setSelectionRange(it.sel ? p - it.sel : p, p); }
  } };
  menu(r.left + 20, Math.min(r.bottom, innerHeight - 300), list.map(it => ({ label: it.l, sl: it.s, run: () => wk && wk.pick(it) })));
  const first = $('#ctx .mi'); if (first) first.classList.add('act');
  return true;
}
document.addEventListener('keydown', e => {
  if (!wk || !$('#ctx')) return;
  const items = [...document.querySelectorAll('#ctx .mi[data-i]')]; let a = items.findIndex(x => x.classList.contains('act')); if (a < 0) a = 0;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); items[a].classList.remove('act'); a = (a + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items[a].classList.add('act'); }
  else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); const it = wk.list[+items[a].dataset.i], w = wk; closeMenu(); w.pick(it); }
  else if (e.key === 'Escape') { e.stopPropagation(); wikiClose(); }
}, true);

/* ---------- attachments ---------- */
function mkAtt(b, i, el) {
  el.className = 'blk att';
  const url = '/asset/' + encodeURIComponent(b.name);
  const x = '<button class="x" title="Remove from note">✕</button>';
  if (b.kind === 'image') el.innerHTML = x + '<img src="' + url + '" alt="">';
  else if (b.kind === 'video') el.innerHTML = x + '<video controls preload="metadata" src="' + url + '"></video>';
  else if (b.kind === 'audio') el.innerHTML = x + '<div class="card"><div class="ico audio">♪</div><div class="meta"><div class="fn">' + esc(b.display) + '</div><div class="sub">Audio</div></div></div><audio controls preload="metadata" src="' + url + '" style="margin-top:6px"></audio>';
  else if (b.kind === 'sheet' && ['xlsx', 'xlsm', 'csv', 'tsv'].includes(b.name.split('.').pop().toLowerCase()))
    el.innerHTML = x + '<div class="card sheetcard"><div class="head"><div class="ico sheet">' + extOf(b.name) + '</div><div class="meta"><div class="fn">' + esc(b.display) + '</div><div class="sub">Spreadsheet</div></div><div class="acts"><button class="btn sm" data-a="view">Open</button><button class="btn sm" data-a="xl">Excel</button></div></div><div class="wrapx"></div></div>';
  else el.innerHTML = x + '<div class="card"><div class="ico ' + (b.kind === 'pdf' ? 'pdf' : b.kind === 'sheet' ? 'sheet' : 'file') + '">' + extOf(b.name) + '</div><div class="meta"><div class="fn">' + esc(b.display) + '</div><div class="sub">' + (b.kind === 'pdf' ? 'PDF' : b.kind === 'sheet' ? 'Spreadsheet' : 'File') + '</div></div><div class="acts">' +
    (b.kind === 'pdf' ? '<button class="btn sm" data-a="pdf">Preview</button>' : '') + (/\.(pdf|docx|txt|md|rtf|html?)$/i.test(b.name) ? '<button class="btn sm" data-a="listen">Listen</button>' : '') + '<button class="btn sm" data-a="convert">Convert</button>' + '<button class="btn sm" data-a="open">Open</button><button class="btn sm" data-a="rev">Show</button></div></div>';
  el.querySelector('.x').onclick = e => { e.stopPropagation(); const k = +el.dataset.i; blocks.splice(k, 1); if (!blocks.length || blocks[blocks.length - 1].t !== 'text') blocks.push({ t: 'text', text: '' }); renderBlocks(); markDirty(); };
  el.addEventListener('click', e => {
    const a = e.target.closest('button[data-a]'), act = a && a.dataset.a;
    if (e.target.tagName === 'IMG') return lightbox(url);
    if (act === 'open' || act === 'xl') return openFile(b.name);
    if (act === 'rev') return revealFile(b.name);
    if (act === 'pdf') return pdfView(b);
    if (act === 'listen') return listenToAsset(b.name, b.display);
    if (act === 'convert') return openConverter({ asset: b.name });
    if (act === 'view' || (e.target.closest('.sheetcard') && !e.target.closest('.x'))) return Sheet.open(b.name, b.display);
  });
  if (b.kind === 'sheet' && el.querySelector('.wrapx')) {
    const host = el.querySelector('.wrapx');
    Sheet.mini(b.name, host, d => { if (d && d.error) host.innerHTML = ''; else if (d && d.total_rows > 6) { const m = document.createElement('div'); m.className = 'more'; m.textContent = 'Open to see all ' + d.total_rows.toLocaleString() + ' rows' + (d.sheets && d.sheets.length > 1 ? ' · ' + d.sheets.length + ' sheets' : ''); el.querySelector('.sheetcard').appendChild(m); } });
  }
  return el;
}
async function statAtts() {
  const names = [...new Set(blocks.filter(b => b.t === 'att').map(b => b.name))]; if (!names.length) return;
  try {
    const st = await api('/api/stat', { names });
    document.querySelectorAll('#blocks .blk.att').forEach(el => {
      const b = blocks[+el.dataset.i]; if (!b) return; const s = st[b.name]; if (!s) return;
      if (s.missing) { el.innerHTML = '<div class="card missing"><div class="ico file">?</div><div class="meta"><div class="fn">' + esc(b.display) + '</div><div class="sub">File is missing from your Notes folder</div></div></div><button class="x" style="opacity:1">✕</button>'; el.querySelector('.x').onclick = () => { blocks.splice(+el.dataset.i, 1); renderBlocks(); markDirty(); }; }
      else { const sub = el.querySelector('.sub'); if (sub && b.kind !== 'audio' && !sub.dataset.s) { sub.dataset.s = 1; sub.textContent = sub.textContent + ' · ' + sizeStr(s.size); } }
    });
  } catch (e) {}
}
function lightbox(url) {
  const o = document.createElement('div'); o.className = 'overlay'; o.id = 'lb'; o.innerHTML = '<img src="' + url + '">';
  o.onclick = () => o.remove(); document.body.appendChild(o);
}
function pdfView(b) {
  const o = overlay('pv', '<div class="dh"><b>' + esc(b.display) + '</b><button class="btn sm" id="pvo">Open in Preview</button><button class="ib" id="pvx">✕</button></div><iframe src="/asset/' + encodeURIComponent(b.name) + '"></iframe>');
  o.querySelector('.dlg').id = 'pvbox'; o.querySelector('#pvx').onclick = o.close; o.querySelector('#pvo').onclick = () => openFile(b.name);
}
function upload(file, onp) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest(); x.open('POST', '/api/upload?name=' + encodeURIComponent(file.name || 'file'));
    x.setRequestHeader('X-Notes', '1');
    x.upload.onprogress = e => { if (e.lengthComputable && onp) onp(e.loaded / e.total); };
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch (e) {} x.status === 200 ? res(j) : rej(new Error(j.error || 'Upload failed')); };
    x.onerror = () => rej(new Error('Upload failed')); x.send(file);
  });
}
async function addFiles(files) {
  files = [...files]; if (!files.length || !cur || view !== 'note') return;
  let n = 0;
  for (const f of files) {
    try {
      n++; const tag = files.length > 1 ? ' (' + n + '/' + files.length + ')' : '';
      toast('Adding ' + (f.name || 'image') + tag + '…', 0);
      const r = await upload(f, p => toast('Adding ' + (f.name || 'image') + tag + ' — ' + Math.round(p * 100) + '%', 0));
      insertAtt({ t: 'att', name: r.name, display: r.display || r.name, kind: r.kind || kindOf(r.name) });
    } catch (e) { toast(e.message, 3500); return; }
  }
  toast(files.length > 1 ? files.length + ' files added' : 'Added');
}
function insertAtt(att) {
  let i = lastFocus.i; if (i < 0 || i >= blocks.length) i = blocks.length - 1;
  const b = blocks[i];
  if (b && b.t === 'text') {
    const pos = Math.min(lastFocus.pos, b.text.length), before = b.text.slice(0, pos), after = b.text.slice(pos);
    blocks.splice(i, 1, ...(before ? [{ t: 'text', text: before }] : []), att, { t: 'text', text: after });
    i = i + (before ? 2 : 1);
  } else { blocks.splice(i + 1, 0, att); if (!blocks[i + 2] || blocks[i + 2].t === 'att') blocks.splice(i + 2, 0, { t: 'text', text: '' }); i = i + 2; }
  if (blocks[blocks.length - 1].t !== 'text') blocks.push({ t: 'text', text: '' });
  renderBlocks(); markDirty(); lastFocus = { i: Math.min(i, blocks.length - 1), pos: 0 };
  focusBlock(lastFocus.i, 0);
}
$('#file').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
document.addEventListener('paste', e => { const f = e.clipboardData && e.clipboardData.files; if (f && f.length && cur && view === 'note') { e.preventDefault(); addFiles(f); } });
['dragenter', 'dragover'].forEach(ev => $('#main').addEventListener(ev, e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); $('#main').style.outline = '2px dashed var(--acc)'; $('#main').style.outlineOffset = '-6px'; } }));
['dragleave', 'drop'].forEach(ev => $('#main').addEventListener(ev, e => { $('#main').style.outline = ''; }));
$('#main').addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } });
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => e.preventDefault());

/* ---------- backlinks ---------- */
function renderLinks() {
  renderSubs(); renderCrumbs(); renderComments();
  const h = $('#links'); if (!cur) { h.innerHTML = ''; return; }
  const relations = noteRelations();
  const notes = relations.notes;
  const links = relations.edges;
  const outgoing = new Set(links.filter(([from]) => from === cur.path).map(([, to]) => to));
  const incoming = new Set(links.filter(([, to]) => to === cur.path).map(([from]) => from));
  const mentions = unlinkedMentions(notes, cur.path, ($('#title').value || '').trim());
  const section = (title, matches) => matches.length
    ? '<h6>' + title + '</h6><div class="chips">' + matches.map(n =>
      '<button class="chip" data-p="' + esc(n.path) + '" title="' + esc(n.path) + '">' +
      esc(n.title) + '</button>').join('') + '</div>' : '';
  h.innerHTML = section('Linked from', notes.filter(n => incoming.has(n.path)))
    + section('Outgoing links', notes.filter(n => outgoing.has(n.path)))
    + section('Unlinked mentions', mentions)
    + (D.role === 'view' ? '' : '<button class="btn sm aliases" data-edit-aliases>Edit aliases</button>');
  if(document.documentElement.dataset.shell==='true')workspaceShell.updateInspector();
}
$('#links').addEventListener('click', e => {
  if (e.target.closest('[data-edit-aliases]')) return editNoteAliases();
  const chip = e.target.closest('.chip');
  if (chip) openNote(chip.dataset.p);
});

/* ---------- history ---------- */
async function openHistory() {
  const old = $('.hv'); if (old) { old.remove(); return; }
  if (!cur) return; await flush();
  try {
    const r = await api('/api/history?path=' + encodeURIComponent(cur.path));
    const m = document.createElement('div'); m.className = 'hv dlg';
    m.innerHTML = '<h5>Earlier versions</h5>' + (r.items.map(it => '<div class="swr" data-id="' + it.id + '"><span><b style="font-weight:600">' + new Date(it.ts * 1000).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '</b></span><small>' + esc(it.preview || '(title only)') + '</small></div>').join('') || '<div class="swr"><small>No earlier versions yet. They are kept automatically as you write.</small></div>');
    $('#main').appendChild(m);
    m.onclick = e => { const row = e.target.closest('.swr[data-id]'); if (row) { m.remove(); previewVersion(row.dataset.id); } };
    setTimeout(() => document.addEventListener('mousedown', function f(e) { if (!e.target.closest('.hv') && !e.target.closest('#bHist')) { m.remove(); document.removeEventListener('mousedown', f, true); } }, true), 0);
  } catch (e) { toast(e.message); }
}
async function previewVersion(id) {
  try {
    const path = cur.path;
    const r = await api('/api/history_get?path=' + encodeURIComponent(path) + '&id=' + id), nl = r.content.indexOf('\n');
    const title = nl < 0 ? r.content : r.content.slice(0, nl), body = nl < 0 ? '' : r.content.slice(nl + 1);
    const p = document.createElement('div'); p.className = 'hvp';
    p.innerHTML = '<div class="top"><b>Version from ' + esc(id.replace(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d).*/, '$1-$2-$3 $4:$5')) + '</b><button class="btn" id="hvc">Close</button><button class="btn" id="hvd">Compare</button><button class="btn pri" id="hvr">Restore this version</button></div><div class="body"><div class="wrap"><div style="font:700 28px/1.25 -apple-system,sans-serif;margin-bottom:8px">' + esc(title) + '</div><div class="md">' + MD.render(body, { resolve: wikiResolve }) + '</div></div></div>';
    $('#main').appendChild(p);
    p.querySelector('#hvc').onclick = () => p.remove();
    p.querySelector('#hvr').hidden = D.role === 'view';
    p.querySelector('#hvd').onclick = async () => {
      try {
        const latest = await api('/api/note?path=' + encodeURIComponent(path));
        if (p.isConnected) openVersionComparison(r.content, latest.content);
      } catch (error) { toast(error.message); }
    };
    p.querySelector('#hvr').onclick = () => {
      $('#title').value = title; blocks = parseBody(body, isDaily()); renderBlocks(); markDirty(); p.remove(); toast('Version restored');
    };
  } catch (e) { toast(e.message); }
}

/* ---------- Recently Deleted ---------- */
async function openTrash() {
  await flush(); if (dirty || cur?.hold) return; await leaveCurrent(); cur = null; renderTree();
  try {
    const r = await api('/api/trash'); showMain('trash');
    const v = $('#trashv');
    v.innerHTML = '<div class="wrap"><h2>Recently Deleted</h2><p class="hint">Items stay here for ' + r.days + ' days, then are removed for good.</p>' +
      (r.items.length ? '<div style="margin-bottom:10px"><button class="btn danger sm" id="tEmpty">Empty Recently Deleted</button></div>' : '') +
      (r.items.map(it => '<div class="trow" data-id="' + it.id + '">' + (it.kind === 'folder' ? I.folder : I.note) + '<div class="meta"><div class="fn">' + esc(it.title) + '</div><div class="sub">' + (it.kind === 'folder' ? 'Folder · ' + it.count + ' notes' : 'Note' + (it.from ? ' · from ' + esc(it.from) : '')) + ' · deleted ' + new Date(it.ts * 1000).toLocaleDateString([], { month: 'short', day: 'numeric' }) + '</div></div><button class="btn sm" data-a="r">Restore</button><button class="btn sm" data-a="p">Delete forever</button></div>').join('') || '<div class="row none" style="padding:30px 0;justify-content:center;height:auto">Nothing here</div>') + '</div>';
    v.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      try {
        if (b.id === 'tEmpty') { if (await confirmBox('Permanently delete everything in Recently Deleted?', 'Delete all', true)) { await api('/api/empty_trash', {}); await loadTree(); openTrash(); } return; }
        const id = b.closest('.trow').dataset.id;
        if (b.dataset.a === 'r') { await api('/api/restore', { id }); toast('Restored'); }
        else if (await confirmBox('Delete this permanently? This can\'t be undone.', 'Delete forever', true)) await api('/api/purge', { id }); else return;
        await loadTree(); openTrash();
      } catch (er) { toast(er.message); }
    };
  } catch (e) { toast(e.message); }
}

/* ---------- switcher (⌘P) and quick capture (⌘K) ---------- */
function switcher(options = {}) {
  if ($('#sw')) return $('#sw').close();
  const selecting = typeof options.onNote === 'function';
  const o = overlay('sw', '<input id="swi" aria-label="Find notes" placeholder="Search notes…" spellcheck="false" autocomplete="off"><div id="swl" aria-live="polite"></div>', '');
  o.querySelector('.dlg').id = 'swbox';
  const inp = $('#swi'), list = $('#swl');
  const filters = document.createElement('div');
  filters.className = 'search-filters';
  filters.innerHTML = '<label>Folder <select aria-label="Search folder"><option value="">All</option></select></label>'
    + '<label>File type <select name="filetype"><option value="notes">Notes</option><option value="all">All indexed files</option><option value="attachments">Attachments</option><option value="txt">Text files</option><option value="csv">CSV</option><option value="json">JSON</option><option value="html">HTML</option></select></label>'
    + '<label>Modified from <input name="after" type="date"></label>'
    + '<label>Through <input name="before" type="date"></label>'
    + '<details class="search-maintenance"><summary>Index</summary>'
    + '<button type="button" class="btn sm" data-index="check">Check</button>'
    + '<button type="button" class="btn sm" data-index="rebuild">Rebuild</button>'
    + '<small aria-live="polite"></small></details>';
  filters.addEventListener('click', async event => {
    const button = event.target.closest('button[data-index]');
    if (!button) return;
    const status = filters.querySelector('details small');
    const buttons = [...filters.querySelectorAll('button[data-index]')];
    for (const item of buttons) item.disabled = true;
    status.textContent = 'Working…';
    try {
      const result = await api('/api/search_' + button.dataset.index, {});
      status.textContent = button.dataset.index === 'check'
        ? result.documents + ' indexed documents checked.' : 'Index rebuilt.';
      if (button.dataset.index === 'rebuild') draw();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      for (const item of buttons) item.disabled = false;
    }
  });
  const folder = filters.querySelector('select');
  for (const row of D.folders) folder.add(new Option(row.name, row.name));
  if (selecting) {
    filters.querySelector('[name="filetype"]').closest('label').hidden = true;
    filters.querySelector('.search-maintenance').hidden = true;
  }
  if (!D.role || D.role === 'owner') list.before(filters);
  let items = [], a = 0, timer, generation = 0, offset = 0, next = null;
  const render = (label = '') => {
    list.innerHTML = (label ? '<div class="swh">' + esc(label) + '</div>' : '')
      + items.map((n, i) => '<div class="swr' + (i === a ? ' act' : '') + '" data-i="' + i + '">'
        + I.note + '<span class="nm">' + esc(n.title) + (n.excerpt?.length
          ? '<small class="search-excerpt">' + n.excerpt.map((part, index) =>
            index % 2 ? '<mark>' + esc(part) + '</mark>' : esc(part)).join('') + '</small>'
          : '') + '</span><small>' + esc(n.folder) + '</small></div>').join('');
    if (offset || next !== null) {
      const pages = document.createElement('div');
      pages.className = 'swh';
      for (const [label, target] of [['Previous', offset ? Math.max(0, offset - 30) : null], ['Next', next]]) {
        const button = document.createElement('button');
        button.className = 'btn sm';
        button.textContent = label;
        button.disabled = target === null;
        button.onclick = () => { offset = target; draw(false); };
        pages.append(button);
      }
      list.append(pages);
    }
    list.querySelector('.act')?.scrollIntoView({ block: 'nearest' });
  };
  const draw = (reset = true) => {
    if (reset) offset = 0;
    next = null;
    const query = inp.value.trim();
    const request = ++generation;
    clearTimeout(timer);
    items = []; a = 0;
    if (!query) {
      const recent = recents.map(noteBy).filter(Boolean);
      items = recent.length ? recent : allNotes().slice().sort((x, y) => y.mtime - x.mtime).slice(0, 12);
      render('Recent');
      return;
    }
    if (D.role && D.role !== 'owner') {
      const terms = query.toLowerCase().split(/\s+/);
      items = allNotes().filter(n => terms.every(term => (n.title.toLowerCase() + ' ' + n.text).includes(term))).slice(0, 30);
      render(items.length ? '' : 'No matches');
      return;
    }
    render('Searching…');
    timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q: query, offset, folder: folder.value, after: filters.querySelector('[name="after"]').value,
          before: filters.querySelector('[name="before"]').value, type: filters.querySelector('[name="filetype"]').value,
        });
        const result = await api('/api/search?' + params);
        if (request !== generation || !o.isConnected) return;
        items = result.items;
        next = result.next;
        render(items.length ? '' : 'No matches');
      } catch (error) {
        if (request === generation && o.isConnected) render(error.message);
      }
    }, 150);
  };
  const openResult = async item => {
    o.close();
    if(item.attachment){
      const link=document.createElement('a');link.href='/asset/'+encodeURIComponent(item.attachment);link.target='_blank';link.rel='noopener';link.click();
    }else {
      await openNote(item.path);
      if (selecting && cur?.path === item.path && view === 'note') options.onNote();
    }
  };
  inp.oninput = draw;
  filters.onchange = draw;
  inp.onkeydown = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); a = Math.min(items.length - 1, a + 1); render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); a = Math.max(0, a - 1); render(); }
    else if (e.key === 'Enter' && items[a]) { openResult(items[a]); }
  };
  list.onclick = e => { const r = e.target.closest('.swr[data-i]'); if (r) { openResult(items[+r.dataset.i]); } };
  draw(); inp.focus();
}
function quickCapture() {
  if ($('#qw')) return;
  const o = overlay('qw', '<label>Quick capture → Inbox</label><input id="qi" placeholder="Type an idea, press Enter" spellcheck="false" autocomplete="off">', ''); o.querySelector('.dlg').id = 'qbox';
  const i = $('#qi'); i.focus();
  i.onkeydown = async e => {
    if (e.key === 'Enter' && i.value.trim()) { try { await api('/api/quick', { text: i.value }); o.close(); toast('Saved to Inbox'); loadTree(); } catch (er) { toast(er.message); } }
  };
}

/* ---------- settings ---------- */
const MAC = { KeyA: 0, KeyS: 1, KeyD: 2, KeyF: 3, KeyH: 4, KeyG: 5, KeyZ: 6, KeyX: 7, KeyC: 8, KeyV: 9, KeyB: 11, KeyQ: 12, KeyW: 13, KeyE: 14, KeyR: 15, KeyY: 16, KeyT: 17, Digit1: 18, Digit2: 19, Digit3: 20, Digit4: 21, Digit6: 22, Digit5: 23, Equal: 24, Digit9: 25, Digit7: 26, Minus: 27, Digit8: 28, Digit0: 29, BracketRight: 30, KeyO: 31, KeyU: 32, BracketLeft: 33, KeyI: 34, KeyP: 35, KeyL: 37, KeyJ: 38, Quote: 39, KeyK: 40, Semicolon: 41, Backslash: 42, Comma: 43, Slash: 44, KeyN: 45, KeyM: 46, Period: 47, Space: 49, Backquote: 50 };
const KEYNAME = {}; for (const c in MAC) KEYNAME[MAC[c]] = c.startsWith('Key') ? c.slice(3) : c.startsWith('Digit') ? c.slice(5) : ({ Equal: '=', Minus: '-', BracketRight: ']', BracketLeft: '[', Quote: "'", Semicolon: ';', Backslash: '\\', Comma: ',', Slash: '/', Period: '.', Space: 'Space', Backquote: '`' })[c];
const hkName = (k, m) => ((m & 1 ? '⌃' : '') + (m & 2 ? '⌥' : '') + (m & 8 ? '⇧' : '') + (m & 4 ? '⌘' : '') + (KEYNAME[k] || '?'));
const PRESETS = [[38, 3], [49, 3], [45, 3], [34, 3], [45, 6]];
window.__hotkey = s => { hk = s; if ($('#st')) drawHotkey(); };
window.__hotkeyFired = () => { const p = $('#hkp'); if (p) { p.className = 'pill flash'; p.textContent = '● Shortcut works!'; setTimeout(drawHotkey, 1800); } };
function drawHotkey() {
  const p = $('#hkp'), r = $('#hkrec'); if (!p || !hk) return;
  r.textContent = hkName(hk.key, hk.mods);
  if (hk.ok) { p.className = 'pill ok'; p.textContent = '● Active' + (hk.fallback ? ' (extra method on)' : ''); }
  else { p.className = 'pill bad'; p.textContent = '● Not registered' + (hk.err ? ' — ' + hk.err : ''); }
  const t = $('#hkt'); if (t) t.classList.toggle('on', !!hk.fallback);
  const tr = $('#hktrust'); if (tr) tr.textContent = hk.fallback ? (hk.trusted ? 'Accessibility access: granted' : 'Accessibility access needed — System Settings → Privacy & Security → Accessibility → turn on highhxapp') : '';
  document.querySelectorAll('#hkpre button').forEach(b => b.classList.toggle('on', +b.dataset.k === hk.key && +b.dataset.m === hk.mods));
}
async function openSettings(initial) {
  if ($('#st')) {
    if(typeof initial==='string')$('#st')._show?.(initial);
    return;
  }
  if (D.role && D.role !== 'owner') return remoteSettings();
  let storage = null; try { storage = await api('/api/storage'); } catch (e) {}
  let rc = null; try { rc = await api('/api/config'); } catch (e) {}
  let sh = null; try { sh = await api('/api/share'); } catch (e) {}
  let intg = null; try { intg = await api('/api/integrations'); } catch (e) {}
  const seg = (id, opts, val) => '<div class="seg" id="' + id + '">' + opts.map(([l, v]) => '<button data-v="' + v + '" class="' + (String(v) === String(val) ? 'on' : '') + '">' + l + '</button>').join('') + '</div>';
  const o = overlay('st', '<div class="sth">Settings<span class="sp"></span><button class="ib" id="stx">✕</button></div><div class="stb">' +
    (nat ? '<section><h4>Quick-capture shortcut</h4><p class="hint" style="margin-bottom:10px">Works from any app, even when highhxapp is in the background. Click the box, then press the keys you want.</p>' +
      '<div class="srow"><label>Shortcut</label><button class="rec" id="hkrec">…</button><span class="pill" id="hkp">…</span></div>' +
      '<div class="srow"><label>Quick picks</label><div class="seg" id="hkpre">' + PRESETS.map(([k, m]) => '<button data-k="' + k + '" data-m="' + m + '">' + hkName(k, m) + '</button>').join('') + '</div></div>' +
      '<div class="srow"><label>Press your shortcut now to test it<br><small>It should light up above. If not, try a different one.</small></label></div>' +
      '<div class="srow"><label>Also use the backup method<br><small id="hktrust">Needed only if the shortcut never fires. Requires Accessibility permission.</small></label><button class="sw2" id="hkt"></button></div></section>' : '') +
    (rc ? '<section><h4>Reminders &amp; phone</h4><p class="hint" style="margin-bottom:10px">Write <b>@tomorrow 9am</b> (or <b>@in 2h</b>, <b>@fri 14:00</b>, <b>@2026-12-01</b>) on an open to-do and highhxapp alerts you then, on your phone too.</p>' +
      '<div class="srow"><label>Your phone code<br><small>Anyone who knows it can read your reminders, so keep it private.</small></label><b id="rcTopic" style="user-select:text">' + esc(rc.config.ntfy_topic) + '</b></div>' +
      '<div class="srow"><label><small>On Android: install the free <b>ntfy</b> app, tap +, choose Subscribe to topic, and type the code above.</small></label></div>' +
      '<div class="srow"><label>Also alert on this Mac</label><button class="sw2' + (rc.config.mac ? ' on' : '') + '" id="rcMac"></button></div>' +
      '<div class="srow"><label>' + (rc.upcoming.length ? '<small>Next: ' + rc.upcoming.slice(0, 3).map(u => esc(u.text) + ' — ' + new Date(u.due * 1000).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })).join(' · ') + '</small>' : '<small>No reminders waiting.</small>') + '</label><button class="btn sm" id="rcNew">New code</button><button class="btn sm pri" id="rcTest">Send test</button></div></section>' : '') +
    shareSection(sh) + clipperSection() + connectSection(intg) + pluginsSection() +
    '<section><h4>Notes on your phone</h4><p class="hint">Your notes are plain .md files. Install <b>Syncthing</b> (free) on this Mac and on your Android phone, share the Notes folder between them, then read and edit the notes with <b>Markor</b> or <b>Obsidian</b>. Pictures and files come along.</p></section>' +
    (nat ? '<section><h4>Voice notes</h4><p class="hint" style="margin-bottom:10px">Press the microphone button in a note, talk, press Stop. highhxapp attaches the recording and writes out what you said. The first time, macOS asks for microphone and speech permission — click Allow.</p>' +
      '<div class="srow"><label>Language you speak</label>' + seg('sVl', [['English (India)', 'en-IN'], ['English (US)', 'en-US'], ['Hindi', 'hi-IN']], store.get('vlang', 'en-IN')) + '</div>' +
      '<div class="srow"><label>Write out what I say</label><button class="sw2' + (store.get('vtrans', true) ? ' on' : '') + '" id="sVt"></button></div></section>' : '') +
    '<section><h4>Appearance</h4><div class="srow"><label>Theme</label>' + seg('sTheme', [['Auto', 'auto'], ['Light', 'light'], ['Dark', 'dark']], S.theme) + '</div>' +
    '<div class="srow"><label>Text size</label>' + seg('sFs', [['Small', 14], ['Medium', 15], ['Large', 17], ['XL', 19]], S.fs) + '</div>' +
    '<div class="srow"><label>Page width</label>' + seg('sEw', [['Narrow', 640], ['Normal', 760], ['Wide', 980]], S.ew) + '</div><div class="srow"><label>Workspace layout <select id="workspaceLayout"><option value="standard">Standard</option><option value="compact">Compact</option><option value="focus">Focus</option></select></label><label><input type="checkbox" id="workspaceMotion"> Reduce motion</label></div></section>' +
    '<section><h4>Storage</h4>' + (storage ? '<div class="srow"><label>' + storage.count + ' attachments · ' + sizeStr(storage.size) + '<br><small>' + (storage.orphans.length ? storage.orphans.length + ' unused (' + sizeStr(storage.orphan_size) + ') — not in any note' : 'Everything is used by a note') + '</small></label>' + (storage.orphans.length ? '<button class="btn sm" id="stClean">Clean up</button>' : '') + '</div>' : '') +
    '<div class="srow"><label>Notes folder<br><small>' + esc(D.root) + '</small></label><button class="btn sm" id="stReveal">Show in Finder</button><button class="btn sm" id="storageHealth">Database integrity</button><button class="btn sm" id="backgroundQueue">Background jobs</button><button class="btn sm" id="securityEvents">Security activity</button><button class="btn sm" id="lockWorkspace">Lock workspace</button></div></section>' +
    '<section><h4>Shortcuts</h4><div class="keys"><span>⌘D</span><span>Today\'s note</span><span>⌘N / ⇧⌘N</span><span>New note / folder</span><span>⌘P</span><span>Jump to a note</span><span>⌘K</span><span>Quick capture</span><span>⌘F</span><span>Search</span><span>⌘,</span><span>Settings</span><span>[[</span><span>Link to another note</span><span>#tag</span><span>Tag a note</span><span>- [ ]</span><span>Checkbox (Daily notes)</span><span>⌘V / drop</span><span>Add image, video, PDF, spreadsheet</span><span>@tomorrow 9am</span><span>Reminder on a to-do</span><span>⇧⌘R</span><span>Read aloud</span><span>/</span><span>Block menu (headings, callout, toggle, code…)</span></div></section>' +
    backupSection() + aboutSection() + '</div>', ''); o.querySelector('.dlg').id = 'stbox'; try { tabifySettings(o); } catch (e) { console.warn(e); }
  o.querySelector('#stx').onclick = o.close;
  bindWorkspacePreferences(o);
  if(typeof initial==='string')o._show?.(initial);
  o.querySelector('#lockWorkspace').onclick = () => WorkspacePlatform.auth.lock().catch(error => toast(error.message));
  bindShare(o, sh); bindConnect(o, intg); try { bindPlugins(o); } catch (e) {} try { bindAbout(o); } catch (e) { console.warn(e); }
  const cn = o.querySelector('#clipNow'); if (cn) cn.onclick = () => { o.close(); clipDialog(); };
  const bind = (id, key, num) => { const el = o.querySelector('#' + id); el.onclick = e => { const b = e.target.closest('button'); if (!b) return; S[key] = num ? +b.dataset.v : b.dataset.v; store.set(key, S[key]); el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); applySettings(); }; };
  bind('sTheme', 'theme'); bind('sFs', 'fs', true); bind('sEw', 'ew', true);
  if (rc) {
    o.querySelector('#rcMac').onclick = async e => { const on = !e.currentTarget.classList.contains('on'); await api('/api/config', { mac: on }); e.currentTarget.classList.toggle('on', on); };
    o.querySelector('#rcNew').onclick = async () => { if (await confirmBox('Make a new phone code? You will need to subscribe to it again in the ntfy app.', 'Make new')) { const r = await api('/api/config', { ntfy_topic: 'new' }); o.querySelector('#rcTopic').textContent = r.config.ntfy_topic; } };
    o.querySelector('#rcTest').onclick = async () => { try { const r = await api('/api/notify_test', {}); toast(r.phone === true ? 'Sent — check your phone' : 'Could not reach ntfy: ' + (r.phone || 'unknown'), 3500); } catch (e) { toast(e.message); } };
  }
  if (nat) {
    o.querySelector('#sVl').onclick = e => { const b = e.target.closest('button'); if (b) { store.set('vlang', b.dataset.v); o.querySelectorAll('#sVl button').forEach(x => x.classList.toggle('on', x === b)); } };
    o.querySelector('#sVt').onclick = e => { const on = !e.currentTarget.classList.contains('on'); store.set('vtrans', on); e.currentTarget.classList.toggle('on', on); };
  }
  const cl = o.querySelector('#stClean'); if (cl) cl.onclick = async () => { const r = await api('/api/clean_orphans', {}); toast('Freed ' + sizeStr(r.freed)); o.close(); };
  o.querySelector('#stReveal').onclick = () => api('/api/reveal_root', {}).then(r => { if (!r.ok) toast('Works in the Mac app'); });
  if (nat) {
    const rec = o.querySelector('#hkrec'); let listening = false;
    rec.onclick = () => { listening = true; rec.classList.add('listen'); rec.textContent = 'Press keys…'; };
    o.addEventListener('keydown', e => {
      if (!listening) return;
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') { listening = false; rec.classList.remove('listen'); return drawHotkey(); }
      const k = MAC[e.code]; if (k === undefined) return;
      const m = (e.ctrlKey ? 1 : 0) | (e.altKey ? 2 : 0) | (e.metaKey ? 4 : 0) | (e.shiftKey ? 8 : 0);
      if (!(m & 7)) { rec.textContent = 'Add ⌃, ⌥ or ⌘'; return; }
      listening = false; rec.classList.remove('listen'); WorkspacePlatform.shortcuts.set(k,m);
    }, true);
    o.querySelector('#hkpre').onclick = e => { const b = e.target.closest('button'); if (b) WorkspacePlatform.shortcuts.set(+b.dataset.k,+b.dataset.m); };
    o.querySelector('#hkt').onclick = () => WorkspacePlatform.shortcuts.fallback(!(hk&&hk.fallback));
    WorkspacePlatform.shortcuts.refresh();
    if (hk) drawHotkey();
  }
}
window.openSettings = openSettings;

/* ---------- global keys ---------- */
document.addEventListener('keydown', e => {
  const m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  if (e.key === 'Escape') {
    if ($('#ctx')) return closeMenu();
    const ov = [...document.querySelectorAll('.overlay')].pop();
    if (ov && ov.id !== 'sv') { ov.close ? ov.close() : ov.remove(); e.preventDefault(); return; }
    const hp = $('.hvp'); if (hp) hp.remove();
  }
  if (!m || document.querySelector('.overlay#sv')) return;
  if (k === 'd' && !e.shiftKey) { e.preventDefault(); openDaily(); }
  else if (k === 'n') { e.preventDefault(); e.shiftKey ? newFolder() : newNote(); }
  else if (k === 'p') { e.preventDefault(); switcher(); }
  else if (k === 'k') { e.preventDefault(); quickCapture(); }
  else if (k === 'r' && e.shiftKey) { e.preventDefault(); listenToNote(); }
  else if (k === 'f' && !e.shiftKey) {
    e.preventDefault();
    if(document.documentElement.dataset.shell==='true'){
      workspaceShell.collapse(false);workspaceShell.selectCategory('knowledge');
    }
    $('#q').focus();$('#q').select();
  }
  else if (k === ',') { e.preventDefault(); openSettings(); }
  else if (k === 's') { e.preventDefault(); flush(); }
});
document.addEventListener('contextmenu', e => { if (!e.target.closest('#tree') && !e.target.closest('textarea,input')) e.preventDefault(); });

/* ---------- boot ---------- */
window.loadTree = loadTree;
queueMicrotask(async function boot() {
  applySettings(); showMain('empty');
  try { await Promise.all([loadSchema(), loadTree()]); } catch (e) { toast('Could not reach the highhxapp server'); return; }
  if (nat) post({ type: 'getHotkey' });
  if (store.get('last') && noteBy(store.get('last'))) openNote(store.get('last'));
});
addEventListener('beforeunload', () => { if (cur) store.set('last', cur.path); });


window.__highhxReceiveShare = async item => {
  try {
    await api('/api/share_inbox', item);
    post({type: 'shareImported', id: item.id});
    await loadTree();
    toast('Shared item saved to Inbox');
  } catch (error) { toast(error.message); }
};
