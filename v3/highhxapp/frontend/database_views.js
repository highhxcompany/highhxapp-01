/* ───────── databases: table / board / gallery / calendar, properties, icons, templates, voice notes ───────── */
const PTYPES = [['text', 'Text'], ['number', 'Number'], ['select', 'Select'], ['date', 'Date'], ['checkbox', 'Checkbox'], ['url', 'Link'], ['formula', 'Formula'], ['relation', 'Relation'], ['rollup', 'Rollup']];
const OPTCOL = ['#e5484d', '#ff9f0a', '#f5c518', '#30b45a', '#2f9bd1', '#6e6bd8', '#b05fc9', '#8a8a90'];
const EMOJIS = '📌 ⭐ 💡 📝 📚 📖 🎯 ✅ 📅 💼 🏠 🛒 💰 ✈️ 🍽️ 🎬 🎧 💻 🧠 🔥 ❤️ 🌱 🔧 🎨 📷 🧾 📞 ✉️ 🚀 🎓 ⚡ 🏃 🧘 🍎 ☕ 🎁 🔑 📦 🗂️ 🔒 🧩 🌍 🌙 ☀️ 🐶 🐱 🎵 🏆'.split(' ');
const TEMPLATES = [
  { name: 'Meeting notes', icon: '🗓️', title: 'Meeting – ', body: '## Attendees\n\n## Agenda\n- \n\n## Notes\n\n## Action items\n- ' },
  { name: 'Project', icon: '🎯', title: 'Project – ', body: '## Goal\n\n## Plan\n- \n\n## Links & files\n\n## Next steps\n- ' },
  { name: 'Journal', icon: '📔', title: '', body: '## How I feel\n\n## Highlights\n- \n\n## Grateful for\n- \n\n## Tomorrow\n- ' },
  { name: 'Reading note', icon: '📖', title: 'Reading – ', body: '## Source\n\n## Key ideas\n- \n\n## Quotes\n> \n\n## My take\n' },
  { name: 'Idea', icon: '💡', title: 'Idea – ', body: '## The idea\n\n## Why it matters\n\n## First step\n- ' }
];
const dkey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const tsKey = ts => dkey(new Date(ts * 1000));
const fmtDay = ts => new Date(ts * 1000).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const FK = '*';

async function loadSchema() { try { SCH = await api('/api/schema'); } catch (e) {} }
const sch = f => (SCH[f] = SCH[f] || { props: [], view: 'table' });
let schT = {};
function saveSchema(f) { if (SCH[f]) syncActive(SCH[f]); clearTimeout(schT[f]); schT[f] = setTimeout(() => api('/api/schema', { folder: f, schema: SCH[f] }).catch(() => {}), 250); }
function propsFor(f) {
  if (f !== FK) return sch(f).props;
  const seen = {}, out = [];
  Object.keys(SCH).forEach(k => k !== FK && (SCH[k].props || []).forEach(p => { if (!seen[p.name]) { seen[p.name] = 1; out.push(p); } }));
  return out;
}
const propDef = (f, name) => propsFor(f).find(p => p.name === name);
const optColor = (p, v) => OPTCOL[Math.max(0, (p.options || []).indexOf(v)) % OPTCOL.length];
const iconOf = n => (n.props && n.props.icon) || '';

/* ---------- editors shared by the table and the note's property panel ---------- */
function mkEditor(p, val, onSet, nn) {
  let el;
  if (p.type === 'formula' || p.type === 'rollup') { el = document.createElement('div'); el.className = 'calc'; el.title = p.type === 'formula' ? p.expr : 'Rollup'; const v = nn ? computeProp(nn, p) : ''; el.textContent = fmtVal(v) || '—'; return el; }
  if (p.type === 'relation') return relEditor(p, val, onSet);
  if (p.type === 'checkbox') { el = document.createElement('input'); el.type = 'checkbox'; el.checked = !!val; el.onchange = () => onSet(el.checked ? true : ''); }
  else if (p.type === 'select') {
    el = document.createElement('select'); el.className = 'psel';
    const fill = () => {
      el.innerHTML = '<option value="">—</option>' + (p.options || []).map(o => '<option' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '<option value="\u0000new">＋ New option…</option>';
      el.style.background = val ? optColor(p, val) + '33' : ''; el.style.color = '';
    };
    fill();
    el.onchange = async () => {
      if (el.value === '\u0000new') {
        const n = await promptBox('New option for ' + p.name, '', 'Add');
        if (n) { (p.options = p.options || []).includes(n) || p.options.push(n); persistProp(p); val = n; onSet(n); } else { el.value = val || ''; }
        fill(); return;
      }
      val = el.value; fill(); onSet(el.value);
    };
  } else {
    el = document.createElement('input'); el.className = 'pin';
    el.type = p.type === 'number' ? 'number' : p.type === 'date' ? 'date' : 'text';
    el.value = val == null ? '' : val; if (p.type === 'url') el.placeholder = 'https://';
    el.onchange = () => onSet(p.type === 'number' && el.value !== '' ? Number(el.value) : el.value);
    el.onkeydown = e => { if (e.key === 'Enter') el.blur(); e.stopPropagation(); };
  }
  return el;
}
function persistProp(p) { Object.keys(SCH).forEach(f => { const q = (SCH[f].props || []).find(x => x.name === p.name); if (q && q !== p) q.options = p.options; if (q) saveSchema(f); }); }
async function setProp(path, col, val) {
  const n = noteBy(path); if (n) { n.props = n.props || {}; if (val === '' || val == null) delete n.props[col]; else n.props[col] = val; }
  if (cur && cur.path === path) { cur.props = cur.props || {}; if (val === '' || val == null) delete cur.props[col]; else cur.props[col] = val; }
  try { const r = await api('/api/props', { path, props: { [col]: val === '' ? null : val } }); if (cur && cur.path === path && r.mtime) cur.mtime = r.mtime; } catch (e) { toast(e.message); }
}
function addPropDialog(folder, then) {
  const o = overlay('md', '<p>New property</p><input class="inl" id="pnm" placeholder="Name (e.g. Status, Due, Priority)" style="width:100%;height:30px;margin-bottom:10px"><div class="seg" id="ptp" style="margin-bottom:14px">' +
    PTYPES.map(([v, l], i) => '<button data-v="' + v + '" class="' + (i === 2 ? 'on' : '') + '">' + l + '</button>').join('') + '</div><div id="pcfg" style="margin:-4px 0 14px"></div><div class="btns"><button class="btn" data-a="0">Cancel</button><button class="btn pri" data-a="1">Add</button></div>');
  let type = 'select'; const inp = o.querySelector('#pnm'); inp.focus();
  const f0 = folder === FK ? 'Inbox' : folder, cfgEl = o.querySelector('#pcfg'); let cfg = {};
  const drawCfg = () => {
    const relProps = sch(f0).props.filter(q => q.type === 'relation'), fl = D.folders.map(x => x.name);
    if (type === 'formula') cfgEl.innerHTML = '<input class="inl" id="cf" placeholder=\'e.g.  prop("Price") * prop("Qty")\' style="width:100%;height:30px"><small style="color:var(--mute)">Use prop("Name") for a column. Functions: if, round, min, max, concat, length, contains, empty, today, dateBetween…</small>';
    else if (type === 'relation') cfgEl.innerHTML = '<label class="tsel" style="margin:0">Link to notes in <select id="cr" style="flex:1">' + fl.map(x => '<option>' + esc(x) + '</option>').join('') + '</select></label>';
    else if (type === 'rollup') cfgEl.innerHTML = relProps.length ? '<div class="frow" style="display:flex;gap:6px"><select id="cr" style="flex:1">' + relProps.map(q => '<option>' + esc(q.name) + '</option>').join('') + '</select><select id="cp" style="flex:1"></select><select id="cn">' + ROLLFN.map(([v, l]) => '<option value="' + v + '">' + l + '</option>').join('') + '</select></div><small style="color:var(--mute)">Pick a relation, which property to read from the linked notes, and how to combine it.</small>' : '<small style="color:var(--mute)">Add a Relation property first, then a Rollup can read from it.</small>';
    else cfgEl.innerHTML = '';
    const cr = cfgEl.querySelector('#cr'), cp = cfgEl.querySelector('#cp');
    if (type === 'rollup' && cr && cp) { const fill = () => { const rp = relProps.find(q => q.name === cr.value), tf = rp ? rp.target : f0; cp.innerHTML = ['Name', ...sch(tf).props.filter(q => q.type !== 'relation').map(q => q.name)].map(x => '<option>' + esc(x) + '</option>').join(''); }; cr.onchange = fill; fill(); }
  };
  o.querySelector('#ptp').onclick = e => { const b = e.target.closest('button'); if (b) { type = b.dataset.v; o.querySelectorAll('#ptp button').forEach(x => x.classList.toggle('on', x === b)); drawCfg(); } };
  const go = () => {
    const name = inp.value.trim(); if (!name) return;
    if (BUILTIN_COLS.includes(name) || name === 'icon' || propsFor(folder).some(p => p.name.toLowerCase() === name.toLowerCase())) { toast('That name is already used'); return; }
    const p = { name, type }; if (type === 'select') p.options = /status/i.test(name) ? ['Todo', 'Doing', 'Done'] : [];
    if (type === 'formula') { p.expr = (cfgEl.querySelector('#cf') || {}).value || ''; if (!p.expr.trim()) { toast('Type a formula'); return; } }
    if (type === 'relation') p.target = cfgEl.querySelector('#cr').value;
    if (type === 'rollup') { const cr = cfgEl.querySelector('#cr'); if (!cr) { toast('Add a Relation property first'); return; } p.rel = cr.value; p.prop = cfgEl.querySelector('#cp').value; p.fn = cfgEl.querySelector('#cn').value; }
    const f = folder === FK ? 'Inbox' : folder; sch(f).props.push(p); saveSchema(f); o.remove(); then && then(p);
  };
  o.onclick = e => { const b = e.target.closest('button[data-a]'); if (b) { if (b.dataset.a === '1') go(); else o.remove(); } };
  inp.onkeydown = e => { if (e.key === 'Enter') go(); };
}
const BUILTIN_COLS = ['Name', 'Folder', 'Tags', 'Created', 'Edited'];

/* ---------- property panel + icon on the open note ---------- */
function renderProps() {
  const host = $('#props'), pi = $('#pico'); if (!cur || !host) return;
  const ic = (cur.props && cur.props.icon) || '';
  pi.innerHTML = ic ? '<span class="big">' + ic + '</span>' : '<span class="add">☺ Add icon</span>';
  const defs = sch(cur.folder).props; host.innerHTML = '';
  defs.forEach(p => {
    const r = document.createElement('div'); r.className = 'prow';
    r.innerHTML = '<span class="pl">' + esc(p.name) + '</span>'; r.appendChild(mkEditor(p, cur.props && cur.props[p.name], v => setProp(cur.path, p.name, v).then(() => { loadTreeSoon(); if (p.type === 'relation') renderProps(); }), noteBy(cur.path) || cur));
    host.appendChild(r);
  });
  const add = document.createElement('button'); add.className = 'padd'; add.textContent = '＋ Add property';
  add.onclick = () => addPropDialog(cur.folder, () => renderProps()); host.appendChild(add);
}
$('#pico').onclick = e => {
  closeMenu(); const r = e.currentTarget.getBoundingClientRect();
  const m = document.createElement('div'); m.id = 'ctx'; m.className = 'emo';
  m.innerHTML = EMOJIS.map(x => '<button>' + x + '</button>').join('') + '<button class="rm" data-rm="1">Remove icon</button>';
  document.body.appendChild(m); m.style.left = Math.min(r.left, innerWidth - 300) + 'px'; m.style.top = Math.min(r.bottom + 4, innerHeight - 260) + 'px';
  m.onclick = async ev => {
    const b = ev.target.closest('button'); if (!b) return; closeMenu();
    const v = b.dataset.rm ? '' : b.textContent; await setProp(cur.path, 'icon', v); renderProps(); loadTree();
  };
};

/* ---------- database view ---------- */
function openDb(folder) {
  Promise.resolve(flush()).then(leaveCurrent).then(() => { cur = null; dbF = folder; showMain('db'); renderDb(); renderTree(); });
}
const OPS = [['contains', 'contains'], ['is', 'is'], ['isnt', 'is not'], ['empty', 'is empty'], ['nempty', 'is not empty']];
const TIC = { formula: 'ƒ', relation: '↗', rollup: 'Σ', Name: 'Aa', Folder: '▤', Tags: '#', Created: '◷', Edited: '◷', text: 'Aa', number: '#', select: '◉', date: '▦', checkbox: '☑', url: '↗' };
const VIC = {
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/>',
  board: '<rect x="3" y="4" width="5" height="14" rx="1"/><rect x="10" y="4" width="5" height="9" rx="1"/><rect x="17" y="4" width="4" height="12" rx="1"/>',
  gallery: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  timeline: '<path d="M3 4v16M3 7h14M7 12h13M12 17h9"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'
};
function filtersOf(s) {
  if (!s.filters) { s.filters = s.filter && s.filter.val ? [{ col: s.filter.col || '*', op: 'contains', val: s.filter.val }] : []; delete s.filter; }
  return s.filters;
}
function cellStr(n, col) {
  if (col === '*' || !col) return (n.title + ' ' + (n.tags || []).join(' ') + ' ' + Object.values(n.props || {}).join(' ')).toLowerCase();
  const v = valOf(n, col);
  if (v == null || v === '' || v === false) return '';
  if (col === 'Created' || col === 'Edited') return fmtDay(v).toLowerCase();
  return String(v).toLowerCase();
}
function dbRows(f = dbF, s = sch(f), filterText = dbQ) {
  const all = allNotes().filter(n => f === FK || n.folder === f || (s.nested && n.folder.startsWith(f + '/')));
  const fl = filtersOf(s), q = filterText.trim().toLowerCase();
  let rows = all.filter(n => {
    if (q && !(n.title.toLowerCase() + ' ' + n.text).includes(q)) return false;
    return fl.every(r => {
      const v = cellStr(n, r.col), x = String(r.val || '').toLowerCase();
      if (r.op === 'empty') return v === '';
      if (r.op === 'nempty') return v !== '';
      if (!x) return true;
      if (r.op === 'is') return v === x;
      if (r.op === 'isnt') return v !== x;
      return v.includes(x);
    });
  });
  const so = s.sort || { col: 'Edited', dir: -1 };
  rows.sort((a, b) => {
    const x = valOf(a, so.col), y = valOf(b, so.col);
    const ex = v => v === '' || v == null;
    if (ex(x) || ex(y)) return ex(x) ? (ex(y) ? 0 : 1) : -1;
    const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' });
    return (so.dir || 1) * r;
  });
  return rows;
}
function valOf(n, col) {
  { const d = ((SCH[n.folder] || {}).props || []).find(x => x.name === col); if (d && (d.type === 'formula' || d.type === 'rollup' || d.type === 'relation')) return computeProp(n, d, true); }
  if (col === 'Name') return n.title; if (col === 'Folder') return n.folder; if (col === 'Tags') return (n.tags || []).join(', ');
  if (col === 'Created') return n.created; if (col === 'Edited') return n.mtime; return (n.props || {})[col];
}
function dbCols() {
  const f = dbF, s = sch(f), props = propsFor(f), hid = s.hidden || [];
  const all = [...(f === FK ? ['Name', 'Folder'] : ['Name']), 'Tags', ...props.map(p => p.name), 'Created', 'Edited'];
  return { all, cols: all.filter(c => c === 'Name' || !hid.includes(c)), props };
}
function colIcon(c) { const p = propDef(dbF, c); return TIC[p ? p.type : c] || 'Aa'; }

/* small floating panel under a toolbar button */
function pop(anchor, html, bind) {
  const old = document.getElementById('dpop'); if (old) { const same = old.dataset.for === anchor.id; old.remove(); if (same) return; }
  const m = document.createElement('div'); m.id = 'dpop'; m.dataset.for = anchor.id; m.innerHTML = html; document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  m.style.top = (r.bottom + 6) + 'px'; m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 12)) + 'px';
  m.reposition = () => { const w = m.offsetWidth; m.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 12)) + 'px'; };
  bind(m); m.reposition();
  setTimeout(() => { const off = e => { if (!m.contains(e.target) && !anchor.contains(e.target)) { m.remove(); document.removeEventListener('mousedown', off, true); } }; document.addEventListener('mousedown', off, true); }, 0);
}
const closePop = () => { const p = document.getElementById('dpop'); if (p) p.remove(); };
const colOpts = (all, sel, any) => (any ? '<option value="*">Anything</option>' : '') + all.map(c => '<option' + (c === sel ? ' selected' : '') + '>' + esc(c) + '</option>').join('');

function renderChips() {
  const s = sch(dbF), host = document.querySelector('#dbv .dbchips'); if (!host) return;
  const fl = filtersOf(s);
  host.innerHTML = fl.map((r, i) => '<span class="fchip" data-i="' + i + '"><b>' + esc(r.col === '*' ? 'Anything' : r.col) + '</b> ' + esc((OPS.find(o => o[0] === r.op) || [0, 'contains'])[1]) + (r.op === 'empty' || r.op === 'nempty' ? '' : ' <i>' + esc(r.val || '…') + '</i>') + '<button title="Remove">✕</button></span>').join('');
  host.classList.toggle('hide', !fl.length);
  const tb = document.querySelector('#tbF'); if (tb) { tb.classList.toggle('on', fl.length > 0); tb.querySelector('span').textContent = fl.length ? 'Filter · ' + fl.length : 'Filter'; }
  host.onclick = e => { const c = e.target.closest('.fchip'); if (c && e.target.tagName === 'BUTTON') { fl.splice(+c.dataset.i, 1); saveSchema(dbF); renderChips(); renderDbBody(); } };
}
function renderDb() {
  const host = $('#dbv'), f = dbF, s = sch(f), view = s.view || 'table';
  const { all, props } = dbCols(), selCols = props.filter(p => p.type === 'select'), so = s.sort || { col: 'Edited', dir: -1 };
  const dateCols = [...props.filter(p => p.type === 'date').map(p => p.name), 'Created', 'Edited'];
  $('#bct').textContent = f === FK ? 'All notes' : f;
  const svg = k => '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + VIC[k] + '</svg>';
  host.innerHTML = '<div class="dbh"><div class="dbt1"><span class="dbico">' + (f === 'Daily' ? '📅' : '▦') + '</span><h2>' + (f === FK ? 'All notes' : esc(f)) + '</h2></div>' +
    '<div class="dbt2"><div class="views">' + viewsOf(s).map(v => '<button data-id="' + v.id + '" class="' + (v.id === s.av ? 'on' : '') + '">' + svg(v.id === s.av ? view : (v.cfg.view || 'table')) + esc(v.name) + '</button>').join('') + '<button class="vadd" title="Add a view">＋</button></div><span class="sp"></span>' +
    (view === 'board' ? '<label class="tsel">Group by <select id="dgb">' + selCols.map(p => '<option' + (p.name === s.group ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' : '') +
    (view === 'table' && selCols.length ? '<label class="tsel">Group by <select id="dtg"><option value="">None</option>' + selCols.map(p => '<option' + (p.name === s.tgroup ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' : '') +
    (view === 'calendar' ? '<label class="tsel">Show by <select id="ddc">' + dateCols.map(c => '<option' + (c === (s.dateProp || dateCols[0]) ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></label>' : '') +
    (view === 'timeline' ? '<label class="tsel">Start <select id="dts">' + dateCols.map(c => '<option'
      + (c === (s.timelineStart || dateCols[0]) ? ' selected' : '') + '>' + esc(c) + '</option>').join('')
      + '</select></label><label class="tsel">End <select id="dte"><option value="">Same day</option>'
      + dateCols.map(c => '<option' + (c === s.timelineEnd ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></label>' : '') +
    (f === FK ? '' : '<label class="tsel"><input id="dbNested" type="checkbox"' + (s.nested ? ' checked' : '') + '> Include subfolders</label>') +
    '<button class="tb" id="tbF"><span>Filter</span></button><button class="tb" id="tbS"><span>Sort' + (so.col !== 'Edited' || so.dir !== -1 ? ' · ' + esc(so.col) : '') + '</span></button>' +
    '<span class="sbox"><button class="tb ic" id="tbQ" title="Search">' + I.search + '</button><input id="dbq" placeholder="Search" value="' + esc(dbQ) + '" class="' + (dbQ ? '' : 'hide') + '"></span>' +
    '<button class="tb ic" id="tbP" title="Properties"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg></button>' +
    '<span class="splitb"><button class="btn sm pri" id="dnew">New</button><button class="btn sm pri" id="dtpl" title="New from a template">▾</button></span></div><div class="dbchips hide"></div></div><div class="dbb"></div>';
  const body = host.querySelector('.dbb'), { cols } = dbCols();
  ({ table: dbTable, board: dbBoard, gallery: dbGallery, calendar: dbCalendar, timeline: dbTimeline })[view](body, dbRows(), cols, props);
  renderChips();
  host.querySelector('.views').onclick = e => viewTabClick(e, f);
  const q = host.querySelector('#dbq'); q.oninput = e => { dbQ = e.target.value; renderDbBody(); };
  host.querySelector('#tbQ').onclick = () => { q.classList.toggle('hide'); if (!q.classList.contains('hide')) q.focus(); else { dbQ = ''; q.value = ''; renderDbBody(); } };
  q.onblur = () => { if (!q.value) q.classList.add('hide'); };
  host.querySelector('#tbF').onclick = e => filterPop(e.currentTarget, all);
  host.querySelector('#tbS').onclick = e => sortPop(e.currentTarget, all);
  host.querySelector('#tbP').onclick = e => propsPop(e.currentTarget, all);
  const gb = host.querySelector('#dgb'); if (gb) gb.onchange = e => { s.group = e.target.value; saveSchema(f); renderDb(); };
  const tg = host.querySelector('#dtg'); if (tg) tg.onchange = e => { s.tgroup = e.target.value; saveSchema(f); renderDb(); };
  const dc = host.querySelector('#ddc'); if (dc) dc.onchange = e => { s.dateProp = e.target.value; saveSchema(f); renderDb(); };
  const starts = host.querySelector('#dts'), ends = host.querySelector('#dte'), nested = host.querySelector('#dbNested');
  if (starts) starts.onchange = () => { s.timelineStart = starts.value; saveSchema(f); renderDb(); };
  if (ends) ends.onchange = () => { s.timelineEnd = ends.value; saveSchema(f); renderDb(); };
  if (nested) nested.onchange = () => { s.nested = nested.checked; saveSchema(f); renderDb(); };
  host.querySelector('#dnew').onclick = () => createNote(f === FK ? 'Inbox' : f);
  host.querySelector('#dtpl').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); menu(r.right - 190, r.bottom + 4, TEMPLATES.map(t => ({ label: t.icon + '  ' + t.name, run: () => createNote(f === FK ? 'Inbox' : f, { tpl: t }) }))); };
}
function filterPop(anchor, all) {
  const s = sch(dbF), fl = filtersOf(s);
  const draw = m => {
    m.innerHTML = '<div class="ph">Filter</div>' + (fl.length ? fl.map((r, i) => '<div class="frow" data-i="' + i + '"><select class="fc">' + colOpts(all, r.col, true) + '</select><select class="fo">' + OPS.map(([v, l]) => '<option value="' + v + '"' + (r.op === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
      (r.op === 'empty' || r.op === 'nempty' ? '<span class="fv"></span>' : '<input class="fv" placeholder="value" value="' + esc(r.val || '') + '">') + '<button class="ib fx" title="Remove">✕</button></div>').join('') : '<div class="pe">No filters yet. Show only the notes you want.</div>') +
      '<button class="padd" id="fadd">＋ Add filter</button>' + (fl.length ? '<button class="padd dng" id="fclr">Delete all filters</button>' : '');
    m.reposition && m.reposition();
    m.querySelector('#fadd').onclick = () => { fl.push({ col: '*', op: 'contains', val: '' }); saveSchema(dbF); draw(m); renderChips(); const v = m.querySelectorAll('.fv'); v[v.length - 1] && v[v.length - 1].focus && v[v.length - 1].focus(); };
    const c = m.querySelector('#fclr'); if (c) c.onclick = () => { fl.length = 0; saveSchema(dbF); draw(m); renderChips(); renderDbBody(); };
    m.querySelectorAll('.frow').forEach(row => {
      const r = fl[+row.dataset.i];
      row.querySelector('.fc').onchange = e => { r.col = e.target.value; saveSchema(dbF); renderChips(); renderDbBody(); };
      row.querySelector('.fo').onchange = e => { r.op = e.target.value; saveSchema(dbF); draw(m); renderChips(); renderDbBody(); };
      const v = row.querySelector('input.fv'); if (v) v.oninput = e => { r.val = e.target.value; saveSchema(dbF); renderChips(); renderDbBody(); };
      row.querySelector('.fx').onclick = () => { fl.splice(+row.dataset.i, 1); saveSchema(dbF); draw(m); renderChips(); renderDbBody(); };
    });
  };
  pop(anchor, '', draw);
}
function sortPop(anchor, all) {
  const s = sch(dbF);
  const draw = m => {
    const so = s.sort || { col: 'Edited', dir: -1 };
    m.innerHTML = '<div class="ph">Sort</div><div class="frow"><select id="sc">' + colOpts(all, so.col) + '</select><span class="seg" id="sd"><button data-d="1" class="' + (so.dir === 1 ? 'on' : '') + '">A → Z</button><button data-d="-1" class="' + (so.dir !== 1 ? 'on' : '') + '">Z → A</button></span></div><button class="padd dng" id="sr">Reset to newest first</button>';
    const set = o => { s.sort = o; saveSchema(dbF); renderDb(); draw(m); };
    m.querySelector('#sc').onchange = e => set({ col: e.target.value, dir: so.dir || -1 });
    m.querySelector('#sd').onclick = e => { const b = e.target.closest('button'); if (b) set({ col: so.col, dir: +b.dataset.d }); };
    m.querySelector('#sr').onclick = () => set({ col: 'Edited', dir: -1 });
  };
  pop(anchor, '', draw);
}
function propsPop(anchor, all) {
  const s = sch(dbF), hid = s.hidden = s.hidden || [];
  const draw = m => {
    m.innerHTML = '<div class="ph">Properties</div>' + all.map(c => '<label class="prw' + (c === 'Name' ? ' dis' : '') + '"><span class="pi">' + colIcon(c) + '</span><span class="pn">' + esc(c) + '</span><input type="checkbox" data-c="' + esc(c) + '" ' + (hid.includes(c) ? '' : 'checked') + (c === 'Name' ? ' disabled' : '') + '></label>').join('') + '<button class="padd" id="pnew">＋ New property</button>';
    m.onchange = e => { const c = e.target.dataset.c; if (!c) return; const i = hid.indexOf(c); if (e.target.checked && i >= 0) hid.splice(i, 1); else if (!e.target.checked && i < 0) hid.push(c); saveSchema(dbF); renderDbBody(); };
    m.querySelector('#pnew').onclick = () => { closePop(); addPropDialog(dbF, () => renderDb()); };
  };
  pop(anchor, '', draw);
}
function renderDbBody() {
  const host = $('#dbv'), f = dbF, s = sch(f), view = s.view || 'table';
  const { cols, props } = dbCols(), body = host.querySelector('.dbb'); body.innerHTML = '';
  ({ table: dbTable, board: dbBoard, gallery: dbGallery, calendar: dbCalendar, timeline: dbTimeline })[view](body, dbRows(), cols, props);
}
function ensureDateProp(folder) {
  const f = sch(folder); let p = f.props.find(x => x.type === 'date');
  if (!p) {
    let name = 'Date', k = 2; while (f.props.some(x => x.name === name) || BUILTIN_COLS.includes(name)) name = 'Date ' + k++;
    p = { name, type: 'date' }; f.props.push(p); saveSchema(folder);
  }
  return p.name;
}
async function dupNote(n) {
  try {
    await flush();
    const r = await api('/api/note?path=' + encodeURIComponent(n.path)), nn = await api('/api/new_note', { folder: n.folder }), lines = r.content.split('\n');
    lines[0] = (lines[0] || 'Untitled') + ' (copy)';
    const sv = await api('/api/save', { path: nn.path, content: lines.join('\n') });
    if (r.props && Object.keys(r.props).length) await api('/api/props', { path: sv.path, props: r.props });
    await loadTree(); toast('Duplicated'); if (dbF) renderDb();
  } catch (e) { toast(e.message); }
}
function rowMenu(e, n) {
  e.preventDefault(); const pinned = D.pins.includes(n.path);
  menu(e.clientX, e.clientY, [
    { label: 'Open', run: () => openNote(n.path) }, { label: 'Duplicate', run: () => dupNote(n) },
    { label: pinned ? 'Unpin' : 'Pin to top', run: () => pinNote(n.path, !pinned) }, '-',
    { label: 'Delete', danger: true, run: async () => { await deleteNote(n.path); if (dbF) renderDb(); } }]);
}
async function createNote(folder, o = {}) {
  try {
    await flush(); const r = await api('/api/new_note', { folder }); let path = r.path;
    if (o.tpl) { const sv2 = await api('/api/save', { path, content: (o.tpl.title || '') + '\n' + o.tpl.body }); path = sv2.path; }
    if (o.props) await api('/api/props', { path, props: o.props });
    if (o.tpl && o.tpl.icon) await api('/api/props', { path, props: { icon: o.tpl.icon } });
    openF.add(folder); store.set('open', [...openF]); await loadTree(); dbF = null;
    await openNote(path, { fresh: !o.tpl }); $('#title').focus();
  } catch (e) { toast(e.message); }
}
function noteLink(n, cls) { const a = document.createElement('a'); a.className = cls || 'nl'; a.innerHTML = (iconOf(n) ? '<span class="ei">' + esc(iconOf(n)) + '</span>' : '') + esc(n.title || 'Untitled'); a.onclick = () => openNote(n.path); return a; }

const COLW = { Name: 300, Folder: 140, Tags: 190, Created: 130, Edited: 130 };
function selPill(p, v) { return v ? '<span class="pill" style="background:' + optColor(p, v) + '2e;--pc:' + optColor(p, v) + '"><i style="background:' + optColor(p, v) + '"></i>' + esc(v) + '</span>' : '<span class="pill empty">Empty</span>'; }
function dbTable(body, rows, cols, props) {
  const s = sch(dbF), so = s.sort || { col: 'Edited', dir: -1 }, W = s.widths = s.widths || {};
  const wOf = c => W[c] || (propDef(dbF, c) && propDef(dbF, c).type === 'checkbox' ? 110 : COLW[c] || 170);
  const t = document.createElement('table'); t.className = 'dbt';
  t.innerHTML = '<colgroup>' + cols.map(c => '<col data-c="' + esc(c) + '" style="width:' + wOf(c) + 'px">').join('') + '<col style="width:44px"></colgroup><thead><tr>' +
    cols.map(c => '<th data-c="' + esc(c) + '"><span class="ti">' + colIcon(c) + '</span><span class="tn">' + esc(c) + '</span>' + (so.col === c ? '<span class="arr">' + (so.dir === 1 ? '↑' : '↓') + '</span>' : '') + '<i class="rz"></i></th>').join('') +
    '<th class="addc" title="Add a property">＋</th></tr></thead><tbody></tbody>';
  t.style.width = cols.reduce((a, c) => a + wOf(c), 44) + 'px';
  const tb = t.querySelector('tbody');
  const cellFor = (n, c, td) => {
    const p = propDef(dbF, c); td.innerHTML = '';
    if (c === 'Name') { const d = document.createElement('div'); d.className = 'nm'; d.innerHTML = (iconOf(n) ? '<span class="ei">' + esc(iconOf(n)) + '</span>' : '<span class="ei doc">' + I.doc + '</span>') + '<span class="nt">' + esc(n.title || 'Untitled') + '</span><button class="opn">OPEN</button>'; d.onclick = () => openNote(n.path); td.appendChild(d); }
    else if (c === 'Folder') td.textContent = n.folder;
    else if (c === 'Tags') td.innerHTML = (n.tags || []).map(x => '<span class="chip">' + esc(x) + '</span>').join(' ');
    else if (c === 'Created') td.textContent = fmtDay(n.created);
    else if (c === 'Edited') td.textContent = fmtDay(n.mtime);
    else if (p) {
      const def = (SCH[n.folder] && SCH[n.folder].props.find(x => x.name === c)) || p, val = (n.props || {})[c];
      if (def.type === 'select') {
        const d = document.createElement('div'); d.className = 'selc'; d.innerHTML = selPill(def, val);
        d.onclick = () => {
          const r = d.getBoundingClientRect(), opts = def.options || [], pick = async o => { await setProp(n.path, c, o); cellFor(n, c, td); };
          const items = opts.map(o => ({ label: o, on: o === val, run: () => pick(o) }));
          if (opts.length) items.push('-');
          if (val) items.push({ label: 'Clear', run: () => pick('') });
          items.push({ label: '＋ New option…', run: async () => { const o = await promptBox('New option for ' + c, '', 'Add'); if (o) { opts.includes(o) || (def.options = opts).push(o); persistProp(def); pick(o); } } });
          menu(r.left, r.bottom + 4, items);
        };
        td.appendChild(d);
      } else if (def.type === 'date') {
        const d = document.createElement('div'); d.className = 'datec'; d.textContent = val ? new Date(val + 'T00:00').toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : 'Empty'; if (!val) d.classList.add('mt');
        d.onclick = () => { const i = document.createElement('input'); i.type = 'date'; i.className = 'pin'; i.value = val || ''; td.innerHTML = ''; td.appendChild(i); i.focus(); try { i.showPicker && i.showPicker(); } catch (er) {} i.onchange = async () => { await setProp(n.path, c, i.value); cellFor(n, c, td); }; i.onblur = () => setTimeout(() => td.contains(i) && cellFor(n, c, td), 150); };
        td.appendChild(d);
      } else td.appendChild(mkEditor(def, val, v => setProp(n.path, c, v), n));
      if (def.type === 'checkbox') td.classList.add('ckc');
    }
  };
  const addRow = n => { const tr = document.createElement('tr'); tr.oncontextmenu = e => rowMenu(e, n); cols.forEach(c => { const td = document.createElement('td'); cellFor(n, c, td); tr.appendChild(td); }); tr.appendChild(document.createElement('td')); tb.appendChild(tr); };
  const gp = props.find(p => p.type === 'select' && p.name === s.tgroup), col = s.collapsed = s.collapsed || [];
  if (gp) {
    [...(gp.options || []), null].forEach(opt => {
      const items = rows.filter(n => opt === null ? !(gp.options || []).includes((n.props || {})[gp.name]) : (n.props || {})[gp.name] === opt);
      if (!items.length && opt === null) return;
      const key = gp.name + ':' + (opt || ''), shut = col.includes(key), hr = document.createElement('tr'); hr.className = 'ghead';
      hr.innerHTML = '<td colspan="' + (cols.length + 1) + '"><span class="car">' + (shut ? '▸' : '▾') + '</span>' + (opt === null ? '<span class="pill empty" style="opacity:1">No ' + esc(gp.name.toLowerCase()) + '</span>' : selPill(gp, opt)) + '<span class="gcnt">' + items.length + '</span></td>';
      hr.onclick = () => { const i = col.indexOf(key); if (i >= 0) col.splice(i, 1); else col.push(key); saveSchema(dbF); renderDbBody(); };
      tb.appendChild(hr); if (!shut) items.forEach(addRow);
    });
  } else rows.forEach(addRow);
  const nr = document.createElement('tr'); nr.className = 'newrow'; nr.innerHTML = '<td colspan="' + (cols.length + 1) + '">＋ New</td>'; nr.onclick = () => createNote(dbF === FK ? 'Inbox' : dbF); tb.appendChild(nr);
  body.appendChild(t);
  const cnt = document.createElement('div'); cnt.className = 'dbcount'; cnt.textContent = rows.length + (rows.length === 1 ? ' note' : ' notes'); body.appendChild(cnt);
  t.querySelectorAll('.rz').forEach(h => {
    h.onmousedown = e => {
      e.preventDefault(); e.stopPropagation();
      const c = h.parentNode.dataset.c, x0 = e.clientX, w0 = wOf(c), col = t.querySelector('col[data-c="' + CSS.escape(c) + '"]'), tw0 = parseFloat(t.style.width);
      const mv = ev => { const w = Math.max(70, w0 + ev.clientX - x0); col.style.width = w + 'px'; t.style.width = (tw0 + w - w0) + 'px'; W[c] = w; };
      const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); saveSchema(dbF); };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    };
  });
  t.querySelector('thead').onclick = e => {
    const th = e.target.closest('th'); if (!th || e.target.classList.contains('rz')) return;
    if (th.classList.contains('addc')) return addPropDialog(dbF, () => renderDb());
    const name = th.dataset.c, r = th.getBoundingClientRect();
    const f2 = dbF === FK ? Object.keys(SCH).find(k => k !== FK && SCH[k].props.some(p => p.name === name)) : dbF, p = f2 && SCH[f2].props.find(x => x.name === name);
    const setSort = d => { s.sort = { col: name, dir: d }; saveSchema(dbF); renderDb(); };
    menu(r.left, r.bottom + 2, [
      { label: 'Sort ascending', on: so.col === name && so.dir === 1, run: () => setSort(1) },
      { label: 'Sort descending', on: so.col === name && so.dir !== 1, run: () => setSort(-1) },
      ...(name !== 'Name' ? [{ label: 'Hide column', run: () => { (s.hidden = s.hidden || []).push(name); saveSchema(dbF); renderDb(); } }] : []),
      ...(p ? ['-',
        ...(p.type === 'formula' ? [{ label: 'Edit formula…', run: async () => { const v = await promptBox('Formula', p.expr, 'Save'); if (v !== null && v.trim()) { p.expr = v.trim(); saveSchema(f2); renderDb(); } } }] : []),
        ...(p.type === 'select' ? [{ label: 'Edit options…', run: async () => { const v = await promptBox('Options, separated by commas', (p.options || []).join(', '), 'Save'); if (v !== null) { p.options = v.split(',').map(x => x.trim()).filter(Boolean); persistProp(p); saveSchema(f2); renderDb(); } } }] : []),
        { label: 'Rename…', run: async () => { const v = await promptBox('Rename property', name, 'Rename'); if (v && v !== name) renameProp(f2, name, v); } },
        { label: 'Delete property', danger: true, run: async () => { if (await confirmBox('Delete the property "' + name + '"? The values stay hidden in your notes.', 'Delete', true)) { SCH[f2].props = SCH[f2].props.filter(x => x !== p); saveSchema(f2); renderDb(); } } }] : [])]);
  };
}
async function renameProp(folder, from, to) {
  if (propsFor(folder).some(p => p.name.toLowerCase() === to.toLowerCase()) || BUILTIN_COLS.includes(to)) return toast('That name is already used');
  sch(folder).props.find(p => p.name === from).name = to; saveSchema(folder);
  const notes = allNotes().filter(n => n.folder === folder && n.props && n.props[from] !== undefined);
  for (const n of notes) { const v = n.props[from]; await api('/api/props', { path: n.path, props: { [to]: v, [from]: null } }); n.props[to] = v; delete n.props[from]; }
  const s = sch(folder); if (s.sort && s.sort.col === from) s.sort.col = to; if (s.group === from) s.group = to; saveSchema(folder); renderDb();
}

function dbBoard(body, rows, cols, props) {
  const s = sch(dbF), sels = props.filter(p => p.type === 'select');
  if (!sels.length) {
    body.innerHTML = '<div class="dbmsg"><div style="font-size:15px;color:var(--text);margin-bottom:6px">A board needs a Status-style property</div><div style="margin-bottom:14px">Notes are grouped into columns like To do / Doing / Done. Drag cards between columns.</div><button class="btn pri" id="mkst">Add a Status property</button></div>';
    body.querySelector('#mkst').onclick = () => { const f = dbF === FK ? 'Inbox' : dbF; sch(f).props.push({ name: 'Status', type: 'select', options: ['Todo', 'Doing', 'Done'] }); sch(f).group = 'Status'; saveSchema(f); if (dbF === FK) { sch(FK).view = 'board'; saveSchema(FK); } renderDb(); };
    return;
  }
  const g = sels.find(p => p.name === s.group) || sels[0];
  const colsDef = [...(g.options || []), null];
  const wrap = document.createElement('div'); wrap.className = 'board';
  colsDef.forEach(opt => {
    const items = rows.filter(n => ((n.props || {})[g.name] || null) === opt || (opt === null && !(g.options || []).includes((n.props || {})[g.name])));
    const col = document.createElement('div'); col.className = 'bcol'; col.dataset.o = opt === null ? '' : opt;
    col.innerHTML = '<div class="bh"><span class="dot" style="background:' + (opt === null ? 'var(--mute)' : optColor(g, opt)) + '"></span><b>' + esc(opt === null ? 'No ' + g.name.toLowerCase() : opt) + '</b><span class="cnt">' + items.length + '</span><button class="ib bplus" title="New note here">＋</button></div><div class="bcards"></div>';
    const cards = col.querySelector('.bcards');
    items.forEach(n => {
      const c = document.createElement('div'); c.className = 'bcard'; c.draggable = true; c.dataset.p = n.path;
      c.innerHTML = '<div class="bt">' + (iconOf(n) ? '<span class="ei">' + esc(iconOf(n)) + '</span>' : '') + esc(n.title || 'Untitled') + '</div>' +
        ((n.snip) ? '<div class="bs">' + esc(n.snip.slice(0, 90)) + '</div>' : '') +
        '<div class="bm">' + (dbF === FK ? '<span>' + esc(n.folder) + '</span>' : '') + props.filter(p => p !== g && p.type !== 'checkbox' && (n.props || {})[p.name] !== undefined).slice(0, 2).map(p => '<span>' + esc(String(n.props[p.name])) + '</span>').join('') + '</div>';
      c.onclick = () => openNote(n.path); c.oncontextmenu = e => rowMenu(e, n);
      c.ondragstart = e => { e.dataTransfer.setData('text/jotcard', n.path); e.dataTransfer.effectAllowed = 'move'; c.classList.add('drag'); };
      c.ondragend = () => c.classList.remove('drag');
      cards.appendChild(c);
    });
    col.ondragover = e => { if (e.dataTransfer.types.includes('text/jotcard')) { e.preventDefault(); col.classList.add('over'); } };
    col.ondragleave = () => col.classList.remove('over');
    col.ondrop = async e => { e.preventDefault(); col.classList.remove('over'); const p = e.dataTransfer.getData('text/jotcard'); if (p) { await setProp(p, g.name, opt === null ? '' : opt); renderDb(); } };
    col.querySelector('.bplus').onclick = () => createNote(dbF === FK ? 'Inbox' : dbF, opt === null ? {} : { props: { [g.name]: opt } });
    wrap.appendChild(col);
  });
  const add = document.createElement('button'); add.className = 'bcol badd'; add.textContent = '＋ Add column';
  add.onclick = async () => { const v = await promptBox('New column for ' + g.name, '', 'Add'); if (v) { (g.options = g.options || []).push(v); persistProp(g); renderDb(); } };
  wrap.appendChild(add); body.appendChild(wrap);
}

function dbGallery(body, rows) {
  const g = document.createElement('div'); g.className = 'gallery';
  rows.forEach(n => {
    const c = document.createElement('div'); c.className = 'gcard';
    c.innerHTML = '<div class="gcover">' + (n.cover ? '<img loading="lazy" src="/asset/' + encodeURIComponent(n.cover) + '">' : '<span class="big">' + esc(iconOf(n) || '📝') + '</span>') + '</div><div class="gb"><div class="bt">' + (iconOf(n) && n.cover ? '<span class="ei">' + esc(iconOf(n)) + '</span>' : '') + esc(n.title || 'Untitled') + '</div><div class="bs">' + esc(n.snip || '') + '</div><div class="bm">' + (n.tags || []).slice(0, 3).map(x => '<span>#' + esc(x) + '</span>').join('') + '<span>' + fmtDay(n.mtime) + '</span></div></div>';
    c.onclick = () => openNote(n.path); c.oncontextmenu = e => rowMenu(e, n); g.appendChild(c);
  });
  if (!rows.length) g.innerHTML = '<div class="dbmsg">No notes yet.</div>';
  body.appendChild(g);
}

function dbCalendar(body, rows) {
  const s = sch(dbF), props = propsFor(dbF), dateCols = [...props.filter(p => p.type === 'date').map(p => p.name), 'Created', 'Edited'], dc = s.dateProp && dateCols.includes(s.dateProp) ? s.dateProp : dateCols[0];
  const y = dbMonth.getFullYear(), m = dbMonth.getMonth(), first = new Date(y, m, 1), off = (first.getDay() + 6) % 7;
  const byDay = {};
  rows.forEach(n => { const v = valOf(n, dc); const k = !v ? null : typeof v === 'number' ? tsKey(v) : String(v).slice(0, 10); if (k) (byDay[k] = byDay[k] || []).push(n); });
  const wrap = document.createElement('div'); wrap.className = 'cal';
  wrap.innerHTML = '<div class="calh"><button class="ib" id="cpv">‹</button><b>' + first.toLocaleDateString([], { month: 'long', year: 'numeric' }) + '</b><button class="ib" id="cnx">›</button><button class="btn sm" id="ctd">Today</button></div><div class="calg"></div>';
  const g = wrap.querySelector('.calg'), today = dkey(new Date());
  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach(d => g.insertAdjacentHTML('beforeend', '<div class="dow">' + d + '</div>'));
  const canAdd = true, builtinDc = dc === 'Created' || dc === 'Edited';
  for (let i = 0; i < 42; i++) {
    const d = new Date(y, m, 1 - off + i), k = dkey(d), cell = document.createElement('div');
    cell.className = 'day' + (d.getMonth() !== m ? ' other' : '') + (k === today ? ' today' : ''); cell.dataset.k = k;
    cell.innerHTML = '<div class="dn"><span>' + d.getDate() + '</span>' + '<button class="ib dadd" title="New note on this day">＋</button>' + '</div>';
    (byDay[k] || []).slice(0, 4).forEach(n => { const a = noteLink(n, 'dchip'); a.draggable = true; a.ondragstart = e => { e.dataTransfer.setData('text/jotnote', n.path); e.dataTransfer.effectAllowed = 'move'; }; cell.appendChild(a); });
    cell.ondragover = e => { if (e.dataTransfer.types.includes('text/jotnote')) { e.preventDefault(); cell.classList.add('over'); } };
    cell.ondragleave = () => cell.classList.remove('over');
    cell.ondrop = async e => {
      e.preventDefault(); cell.classList.remove('over'); const path = e.dataTransfer.getData('text/jotnote'), n = path && noteBy(path); if (!n) return;
      const nm = builtinDc ? ensureDateProp(n.folder) : dc; if (builtinDc) { s.dateProp = nm; saveSchema(dbF); }
      await setProp(path, nm, k); renderDb();
    };
    if ((byDay[k] || []).length > 4) cell.insertAdjacentHTML('beforeend', '<div class="more">+' + (byDay[k].length - 4) + ' more</div>');
    const add = cell.querySelector('.dadd'); if (add) add.onclick = () => { const fo = dbF === FK ? 'Inbox' : dbF, nm = builtinDc ? ensureDateProp(fo) : dc; if (builtinDc) { s.dateProp = nm; saveSchema(dbF); } createNote(fo, { props: { [nm]: k } }); };
    g.appendChild(cell);
  }
  wrap.querySelector('#cpv').onclick = () => { dbMonth = new Date(y, m - 1, 1); renderDb(); };
  wrap.querySelector('#cnx').onclick = () => { dbMonth = new Date(y, m + 1, 1); renderDb(); };
  wrap.querySelector('#ctd').onclick = () => { dbMonth = new Date(); renderDb(); };
  body.appendChild(wrap); addExtEvents(wrap, new Date(y, m, 1 - off), new Date(y, m, 1 - off + 41));
}

/* ---------- voice notes ---------- */
function recPill(on) {
  let p = $('#recpill');
  if (!on) { if (p) p.remove(); return; }
  if (!p) { p = document.createElement('div'); p.id = 'recpill'; p.innerHTML = '<span class="rd"></span><b id="rt">0:00</b><button id="rstop">Stop</button><button id="rcancel" title="Discard">✕</button>'; document.body.appendChild(p); }
  p.querySelector('#rstop').onclick = stopVoice; p.querySelector('#rcancel').onclick = () => cancelVoice();
}
function tickRec() { const t = $('#rt'); if (t && rec) { const s = Math.floor((Date.now() - rec.t0) / 1000); t.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); } }
function toggleVoice() { rec ? stopVoice() : startVoice(); }
async function startVoice() {
  if (rec) return;
  if (!cur || view !== 'note') return toast('Open a note first, then record');
  if (nat) { rec = { t0: Date.now(), native: true, starting: true }; post({ type: 'recStart' }); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'], mt = types.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
    const mr = new MediaRecorder(stream, mt ? { mimeType: mt } : undefined), chunks = [];
    mr.ondataavailable = e => e.data.size && chunks.push(e.data);
    mr.onstop = () => { stream.getTracks().forEach(t => t.stop()); if (rec && rec.cancel) return; const ext = (mr.mimeType || '').includes('mp4') ? 'm4a' : 'weba'; const stamp = new Date(); const f = new File(chunks, 'voice-' + dkey(stamp).replace(/-/g, '') + '-' + String(stamp.getHours()).padStart(2, '0') + String(stamp.getMinutes()).padStart(2, '0') + String(stamp.getSeconds()).padStart(2, '0') + '.' + ext, { type: mr.mimeType }); addFiles([f]); };
    mr.start(); rec = { t0: Date.now(), mr, timer: setInterval(tickRec, 500) }; recPill(true);
  } catch (e) { rec = null; toast('Could not use the microphone'); }
}
function stopVoice() {
  if (!rec) return;
  if (rec.native) { toast('Saving voice note…', 0); post({ type: 'recStop', transcribe: store.get('vtrans', true), lang: store.get('vlang', 'en-IN') }); }
  else { rec.mr.stop(); }
  clearInterval(rec.timer); recPill(false); rec = null;
}
function cancelVoice() {
  if (!rec) return;
  if (rec.native) post({ type: 'recStop', discard: true }); else { rec.cancel = true; rec.mr.stop(); }
  clearInterval(rec.timer); recPill(false); rec = null; toast('Recording discarded');
}
window.__rec = s => {
  if (!rec) return;
  if (s.state === 'started') { rec.starting = false; rec.timer = setInterval(tickRec, 500); recPill(true); }
  else { rec = null; recPill(false); toast(s.msg || 'Could not record', 4500); }
};
window.__voice = r => {
  toast(r.error && !r.name ? r.error : (r.text ? 'Voice note added' : (r.error ? 'Saved the audio. ' + r.error : 'Voice note added')), 4000);
  if (!r.name || !cur) return;
  const d = new Date(); insertAtt({ t: 'att', name: r.name, display: 'Voice note ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'), kind: 'audio' });
  if (r.text) { const b = blocks[lastFocus.i]; if (b && b.t === 'text') { b.text = (b.text ? b.text + '\n' : '') + '> [!VOICE] ' + r.text.replace(/\n+/g, ' '); renderBlocks(); markDirty(); focusBlock(lastFocus.i, 1e9); } }
};

/* ───────── Reader: read any text or file aloud, line by line ───────── */
const RD = { units: [], i: 0, state: 'stopped', gen: 0, timer: null, wd: null, title: '', raw: '', voices: [], el: null, edit: false };
const rset = { rate: store.get('rrate', 1), gap: store.get('rgap2', 0.1), para: store.get('rpara2', 0.4), mode: store.get('rmode', 'line'), voice: store.get('rvoice2', '') };
const rsave = () => { store.set('rrate', rset.rate); store.set('rgap2', rset.gap); store.set('rpara2', rset.para); store.set('rmode', rset.mode); store.set('rvoice2', rset.voice); };
const synth = () => window.speechSynthesis;
RD.native = false; RD.nv = null; RD.au = null; RD.pre = null;
async function initNative() {   // the Mac's own voices through `say` (clearer, no gaps); falls back to the browser voice
  if (RD.nv !== null) return;
  RD.nv = [];
  try { const r = await api('/api/voices'); RD.nv = r.voices || []; } catch (e) {}
  RD.native = RD.nv.length > 0;
}
const sayUrl = u => { const v = pickVoice(); return '/api/say?t=' + encodeURIComponent(u.say) + '&v=' + encodeURIComponent(v ? v.name : '') + '&r=' + Math.round(185 * rset.rate); };
function stopAudio() { if (RD.au) { RD.au.onended = RD.au.onerror = null; try { RD.au.pause(); } catch (e) {} RD.au = null; } }
function killAudio() { stopAudio(); RD.pre = null; }
function nativeSpeak(i, g, next) {
  const u = RD.units[i], url = sayUrl(u);
  const a = RD.pre && RD.pre.url === url ? RD.pre.a : new Audio(url);
  RD.pre = null; RD.au = a;
  const nx = RD.units[i + 1];
  if (nx) { const nu = sayUrl(nx), b = new Audio(nu); b.preload = 'auto'; try { b.load(); } catch (e) {} RD.pre = { url: nu, a: b }; }
  a.onended = next;
  a.onerror = () => { if (g !== RD.gen) return; RD.native = false; RD.nv = []; loadVoices(); toast('Mac voice failed, using the basic voice'); rdSpeak(i); };
  a.play().catch(() => { if (g === RD.gen) a.onerror(); });
}

function speakClean(line) {
  let s = line;
  if (/^\s*```/.test(s)) return '';
  if (/^\s*!\[[^\]]*\]\(\.\.\/_assets\//.test(s)) return '';
  s = s.replace(/^\s*\[([^\]]*)\]\(\.\.\/_assets\/[^)]*\)\s*$/, (m, t) => t ? 'Attachment: ' + t : '');
  if (/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(s) && s.includes('-')) return '';
  s = s.replace(/^\s*>\s?\[!(\w+)\]\s*/, (m, k) => k.toUpperCase() === 'VOICE' ? '' : k[0] + k.slice(1).toLowerCase() + ': ');
  s = s.replace(/^\s*- \[ \]\s*/, 'To-do: ').replace(/^\s*- \[[xX]\]\s*/, 'Done: ');
  s = s.replace(/<\/?(details|summary)>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/^\s*#{1,6}\s+/, '').replace(/^\s*>\s?/, '').replace(/^\s*([-*+]|\d+[.)])\s+/, '');
  s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (m, a, b) => b || a);
  s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, 'link');
  s = s.replace(/(\*\*|__|~~|`)/g, '').replace(/(^|\s)[*_]([^*_\n]+)[*_](?=\s|$|[.,;:!?])/g, '$1$2');
  if (s.includes('|') && /^\s*\|/.test(s)) s = s.replace(/^\s*\||\|\s*$/g, '').split('|').map(x => x.trim()).filter(Boolean).join(', ');
  return s.replace(/\s+/g, ' ').trim();
}
function buildUnits(text, mode) {
  const units = []; let para = false;
  const chunk = (t, show, flag) => {
    // very long pieces are split so the voice never cuts off
    const parts = t.length <= 260 ? [t] : t.split(/(?<=[.!?।॥;:,])\s+/).reduce((a, p) => { if (a.length && (a[a.length - 1] + ' ' + p).length < 240) a[a.length - 1] += ' ' + p; else a.push(p); return a; }, []);
    parts.forEach((p, k) => units.push({ say: p, show: k === 0 ? show : p, br: false, flag }));
  };
  const lines = text.replace(/\r/g, '').split('\n');
  lines.forEach(raw => {
    const sp = speakClean(raw);
    if (!raw.trim()) { if (units.length) units[units.length - 1].br = true; return; }
    if (!sp) return;
    if (mode === 'sentence') {
      const sents = sp.split(/(?<=[.!?।॥])\s+/).filter(Boolean);
      sents.forEach((x, k) => chunk(x, k === 0 ? raw.trim() : x, false));
    } else chunk(sp, raw.trim(), false);
  });
  // heading lines get a longer pause after them
  units.forEach(u => { if (/^\s*#{1,6}\s/.test(u.show)) u.br = true; });
  return units;
}
const GOOD = /samantha|daniel|karen|moira|rishi|veena|tessa|serena|oliver|kate|ava|allison|susan|zoe|tom|nicky|aaron/i;
function vScore(v) {
  let s = 0;
  if (/^en[-_](IN|US|GB)/i.test(v.lang)) s += 50; else if (/^en/i.test(v.lang)) s += 40;
  if (/premium|enhanced|siri|neural|natural/i.test(v.name + ' ' + (v.voiceURI || ''))) s += 30;
  if (GOOD.test(v.name)) s += 15;
  if (/compact|novelty|bad news|bells|boing|cellos|good news|jester|organ|whisper|zarvox|trinoids|albert|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley||bubbles|superstar|wobble|fred|junior|ralph|kathy/i.test(v.name)) s -= 100;
  return s;
}
function loadVoices() {
  RD.voices = (RD.native ? RD.nv : synth() ? synth().getVoices() : []).slice().sort((a, b) => vScore(b) - vScore(a) || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
  return RD.voices;
}
function pickVoice() {
  const v = RD.voices; if (!v.length) return null;
  const sample = RD.raw.slice(0, 600), want = /[\u0900-\u097F]/.test(sample) ? /^hi/ : /[\u0980-\u09FF]/.test(sample) ? /^bn/ : null;
  if (want) { const w = v.find(x => want.test(x.lang)); if (w) return w; }
  return v.find(x => x.name === rset.voice) || v[0];
}
function rdSpeak(i) {
  const s = synth(), u = RD.units[i]; RD.gen++; const g = RD.gen;
  clearTimeout(RD.timer); clearTimeout(RD.wd); if (s) s.cancel(); stopAudio();
  if (!u) return rdFinish();
  RD.i = i; RD.state = 'playing'; rdPaint();
  const ut = RD.native ? null : new SpeechSynthesisUtterance(u.say), v = pickVoice();
  if (!RD.native && !s) return toast('This window cannot speak.');
  const next = () => {
    if (g !== RD.gen || RD.state !== 'playing') return;
    clearTimeout(RD.wd);
    const wait = (rset.gap + (u.br ? rset.para : 0)) * 1000;
    RD.timer = setTimeout(() => { if (g === RD.gen && RD.state === 'playing') rdSpeak(i + 1); }, wait);
  };
  if (RD.native) return nativeSpeak(i, g, next);
  const rv = v && synth().getVoices().find(x => x.name === v.name); if (rv) { ut.voice = rv; ut.lang = rv.lang; }
  ut.rate = rset.rate; ut.pitch = 1;
  ut.onend = next;
  ut.onerror = e => { if (e.error === 'interrupted' || e.error === 'canceled') return; next(); };
  RD.wd = setTimeout(() => { if (g === RD.gen && RD.state === 'playing') { s.cancel(); next(); } }, Math.max(5000, u.say.length * 140 / rset.rate + 4000));
  setTimeout(() => { if (g === RD.gen) s.speak(ut); }, 30);   // small delay: avoids a WebKit glitch right after cancel()
}
function rdFinish() { RD.state = 'stopped'; RD.i = 0; rdPaint(); }
function rdPlay(i) { if (!RD.units.length) return; if (!RD.native && !synth()) return toast('This window cannot speak. Use the highhxapp app.'); rdSpeak(i == null ? (RD.state === 'paused' ? RD.i : (RD.i >= RD.units.length ? 0 : RD.i)) : i); }
function rdPause() { RD.gen++; clearTimeout(RD.timer); clearTimeout(RD.wd); killAudio(); if (synth()) synth().cancel(); RD.state = 'paused'; rdPaint(); }
function rdStop() { RD.gen++; clearTimeout(RD.timer); clearTimeout(RD.wd); killAudio(); if (synth()) synth().cancel(); RD.state = 'stopped'; RD.i = 0; rdPaint(); }
function rdStep(d) { const n = Math.max(0, Math.min(RD.units.length - 1, RD.i + d)); if (RD.state === 'playing') rdSpeak(n); else { RD.i = n; rdPaint(); } }
function rdToggle() { RD.state === 'playing' ? rdPause() : rdPlay(); }

function rdPaint() {
  const o = RD.el; if (!o) return;
  const q = s => o.querySelector(s);
  q('#rdPlay').textContent = RD.state === 'playing' ? '⏸' : '▶';
  q('#rdPos').textContent = RD.units.length ? (RD.i + 1) + ' / ' + RD.units.length : '';
  o.querySelectorAll('.ru.cur').forEach(e => e.classList.remove('cur'));
  const cur = o.querySelector('.ru[data-i="' + RD.i + '"]');
  if (cur && RD.units.length) { cur.classList.add('cur'); if (RD.state !== 'stopped') cur.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  const words = RD.units.reduce((a, u) => a + u.say.split(/\s+/).length, 0);
  const mins = words / (170 * rset.rate) + RD.units.length * (rset.gap) / 60;
  q('#rdEta').textContent = words ? '≈ ' + (mins < 1 ? '<1' : Math.round(mins)) + ' min · ' + words.toLocaleString() + ' words' : '';
}
function rdRebuild(keepPos) {
  const was = RD.state; rdStop();
  RD.units = buildUnits(RD.raw, rset.mode);
  const list = RD.el.querySelector('#rdList');
  list.innerHTML = RD.units.map((u, i) => '<div class="ru' + (u.br ? ' br' : '') + '" data-i="' + i + '">' + esc(u.show) + '</div>').join('') || '<div class="rdempty">Nothing to read yet. Open a file, paste some text, or read the note you have open.</div>';
  RD.i = 0; rdPaint();
  if (was === 'playing' && keepPos) rdPlay(0);
}
function rdSetText(text, title) {
  RD.raw = text; RD.title = title || 'Reading';
  if (!RD.el) return;
  RD.el.querySelector('#rdTitle').textContent = RD.title;
  RD.el.querySelector('#rdTxt').value = text;
  rdRebuild();
}
async function openReader(text, title) {
  await initNative();
  if (RD.el) { rdSetText(text != null ? text : RD.raw, title || RD.title); return; }
  const o = overlay('rdr', '<div class="rdh"><b id="rdTitle">Reader</b><span class="sp"></span><button class="btn sm" id="rdThis">This note</button><button class="btn sm" id="rdFile">Open file…</button><button class="btn sm" id="rdEdit">Paste / edit text</button><button class="ib" id="rdX" title="Close (Esc)">✕</button></div>' +
    '<div class="rdc"><button class="ib big" id="rdPrev" title="Previous line (←)">⏮</button><button class="ib big pri" id="rdPlay" title="Play / pause (Space)">▶</button><button class="ib big" id="rdNext" title="Next line (→)">⏭</button><button class="ib big" id="rdStop" title="Stop">⏹</button><span id="rdPos"></span><span class="sp"></span><span id="rdEta"></span></div>' +
    '<div class="rds"><label>Voice<select id="rdVoice"></select></label>' +
    '<label>Speed <b id="rdRv"></b><input type="range" id="rdRate" min="0.5" max="2.5" step="0.1"></label>' +
    '<label>Pause after each line <b id="rdGv"></b><input type="range" id="rdGap" min="0" max="2" step="0.05"></label>' +
    '<label>Extra pause at breaks &amp; headings <b id="rdPv"></b><input type="range" id="rdPar" min="0" max="4" step="0.1"></label>' +
    '<label>Read by<span class="seg" id="rdMode"><button data-v="line">Lines</button><button data-v="sentence">Sentences</button></span></label></div>' +
    '<div id="rdList"></div><textarea id="rdTxt" class="hide" placeholder="Paste or type the text you want read aloud…"></textarea>' +
    '<div class="rdf"><small>Space = play/pause · ← → = previous / next · click any line to start there</small><span class="sp"></span><button class="btn sm" id="rdSave">Save text as a note</button></div>' +
    '<input type="file" id="rdFi" class="hide" accept=".txt,.md,.markdown,.pdf,.docx,.rtf,.html,.htm,.csv,.srt,.vtt,.log">', 'rdbox');
  RD.el = o; o.querySelector('.dlg').id = 'rdbox';
  const q = s => o.querySelector(s);
  const close = () => { rdStop(); RD.el = null; o.remove(); document.removeEventListener('keydown', onKey, true); };
  o.close = close; q('#rdX').onclick = close;
  const onKey = e => {
    if (!RD.el) return;
    if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') { if (e.key === 'Escape') { e.stopPropagation(); close(); } return; }
    if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); rdToggle(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); rdStep(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); rdStep(-1); }
    else if (e.key === 'Escape') { e.stopPropagation(); close(); }
  };
  document.addEventListener('keydown', onKey, true);
  const fillVoices = () => {
    const v = loadVoices(), sel = q('#rdVoice'); if (!sel) return;
    sel.innerHTML = v.length ? v.map(x => '<option value="' + esc(x.name) + '">' + esc(x.name) + ' · ' + esc(x.lang) + '</option>').join('') : '<option>No voices found</option>';
    const p = pickVoice(); if (p) sel.value = p.name;
    if (!v.length) toast('No voices found. On the Mac: System Settings → Accessibility → Spoken Content → System voice → Manage voices.', 6000);
  };
  fillVoices(); if (synth() && !RD.native) synth().onvoiceschanged = fillVoices;
  const sync = () => {
    q('#rdRate').value = rset.rate; q('#rdGap').value = rset.gap; q('#rdPar').value = rset.para;
    q('#rdRv').textContent = rset.rate.toFixed(1) + '×'; q('#rdGv').textContent = rset.gap.toFixed(2) + ' s'; q('#rdPv').textContent = rset.para.toFixed(1) + ' s';
    q('#rdMode').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === rset.mode));
  };
  sync();
  let rt; const restart = () => { clearTimeout(rt); rt = setTimeout(() => { if (RD.state === 'playing') rdSpeak(RD.i); }, 250); };
  q('#rdRate').oninput = e => { rset.rate = +e.target.value; rsave(); sync(); rdPaint(); restart(); };
  q('#rdGap').oninput = e => { rset.gap = +e.target.value; rsave(); sync(); rdPaint(); };
  q('#rdPar').oninput = e => { rset.para = +e.target.value; rsave(); sync(); };
  q('#rdVoice').onchange = e => { rset.voice = e.target.value; rsave(); restart(); };
  q('#rdMode').onclick = e => { const b = e.target.closest('button'); if (b) { rset.mode = b.dataset.v; rsave(); sync(); rdRebuild(); } };
  q('#rdPlay').onclick = rdToggle; q('#rdStop').onclick = rdStop; q('#rdPrev').onclick = () => rdStep(-1); q('#rdNext').onclick = () => rdStep(1);
  q('#rdList').onclick = e => { const r = e.target.closest('.ru'); if (r) rdPlay(+r.dataset.i); };
  q('#rdThis').onclick = () => { if (!cur) return toast('Open a note first'); rdSetText(fullText(), $('#title').value || 'This note'); };
  q('#rdFile').onclick = () => q('#rdFi').click();
  q('#rdFi').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    toast('Reading ' + f.name + '…', 0);
    try { const r = await fetch('/api/extract?name=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'X-Notes': '1' }, body: f }); const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || 'Could not read it'); toast('Ready — press play'); setEdit(false); rdSetText(j.text, j.title || f.name); }
    catch (er) { toast(er.message, 5000); }
  };
  const setEdit = on => { RD.edit = on; q('#rdTxt').classList.toggle('hide', !on); q('#rdList').classList.toggle('hide', on); q('#rdEdit').textContent = on ? 'Done — read this' : 'Paste / edit text'; if (on) { rdStop(); q('#rdTxt').value = RD.raw; q('#rdTxt').focus(); } else { RD.raw = q('#rdTxt').value; if (!RD.title || RD.title === 'Reading') RD.title = 'Pasted text'; q('#rdTitle').textContent = RD.title; rdRebuild(); } };
  q('#rdEdit').onclick = () => setEdit(!RD.edit);
  q('#rdSave').onclick = async () => { const t = (RD.edit ? q('#rdTxt').value : RD.raw).trim(); if (!t) return toast('Nothing to save'); await createNote('Inbox', { tpl: { title: RD.title === 'Reading' ? 'Saved text' : RD.title, body: t, icon: '🔊' } }); close(); };
  rdSetText(text || '', title || 'Reader');
  if (!text) setEdit(true);
}
function listenToNote() {
  const ta = document.activeElement && document.activeElement.tagName === 'TEXTAREA' ? document.activeElement : null;
  const sel = ta && ta.selectionEnd > ta.selectionStart ? ta.value.slice(ta.selectionStart, ta.selectionEnd) : (window.getSelection().toString() || '');
  if (sel.trim().length > 1) return openReader(sel, 'Selected text');
  if (!cur) return openReader('', 'Reader');
  openReader(fullText(), $('#title').value || 'This note');
}
async function listenToAsset(name, display) {
  toast('Reading ' + display + '…', 0);
  try { const r = await api('/api/extract?asset=' + encodeURIComponent(name)); toast('Ready — press play'); openReader(r.text, r.title || display); }
  catch (e) { toast(e.message, 5000); }
}

/* ───────── sub-pages ───────── */
let openN = new Set(store.get('openn', []));
const nid = n => n && n.props && n.props.id;
function idMap() { const m = {}; allNotes().forEach(n => { if (nid(n)) m[nid(n)] = n; }); return m; }
function parentOf(n, byId) { const pid = n.props && n.props.parent; const p = pid && byId[pid]; return p && p !== n ? p : null; }
function treeRows(notes, folder) {
  const all = allNotes(), byId = idMap(), kids = {};
  all.forEach(n => { const p = parentOf(n, byId); if (p) (kids[nid(p)] = kids[nid(p)] || []).push(n); });
  const out = [];
  const walk = (n, d, seen) => {
    const ks = (kids[nid(n)] || []).filter(k => !seen.has(k.path)), open = ks.length && openN.has(nid(n));
    const sel = cur && cur.path === n.path ? ' sel' : '';
    out.push('<div class="row note' + sel + '" draggable="true" data-p="' + esc(n.path) + '" style="margin-left:' + (d * 14) + 'px">' +
      (ks.length ? '<span class="tw' + (open ? ' o' : '') + '" data-id="' + esc(nid(n)) + '">▸</span>' : (d ? '<span class="tw"></span>' : '')) +
      ((n.props && n.props.icon) ? '<span class="ei">' + esc(n.props.icon) + '</span>' : I.note) + '<span class="nm">' + esc(n.title) + '</span>' +
      (ks.length ? '<span class="cnt">' + ks.length + '</span>' : '') + '</div>');
    if (open && d < 6) { const s2 = new Set(seen).add(n.path); ks.forEach(k => walk(k, d + 1, s2)); }
  };
  notes.filter(n => !parentOf(n, byId)).forEach(n => walk(n, 0, new Set([n.path])));
  return out.join('');
}
async function ensureId(path) {
  const n = noteBy(path); if (n && nid(n)) return nid(n);
  const id = Math.random().toString(36).slice(2, 10); await setProp(path, 'id', id); return id;
}
async function addSub(parentPath) {
  const par = noteBy(parentPath); if (!par) return;
  try { await flush(); const id = await ensureId(parentPath); openN.add(id); store.set('openn', [...openN]); await createNote(par.folder, { props: { parent: id } }); } catch (e) { toast(e.message); }
}
async function nestNote(path, parentPath) {
  if (path === parentPath) return;
  const par = noteBy(parentPath), me = noteBy(path); if (!par || !me) return;
  const byId = idMap(); let a = par; for (let i = 0; a && i < 20; i++) { if (a.path === path) return toast('A page cannot go inside its own sub-page'); a = parentOf(a, byId); }
  const id = await ensureId(parentPath); openN.add(id); store.set('openn', [...openN]);
  await setProp(path, 'parent', id); if (me.folder !== par.folder) await moveNote(path, par.folder); await loadTree(); toast('Moved inside “' + par.title + '”');
}
async function unnestNote(path) { await setProp(path, 'parent', ''); await loadTree(); }
function renderSubs() {
  const h = $('#subs'); if (!h) return;
  if (!cur || view !== 'note') { h.innerHTML = ''; return; }
  const me = noteBy(cur.path), id = nid(me);
  const ks = id ? allNotes().filter(n => n.props && n.props.parent === id) : [];
  h.innerHTML = (ks.length ? '<h6>Sub-pages</h6><div class="skids">' + ks.map(n => '<a class="sk" data-p="' + esc(n.path) + '">' + ((n.props && n.props.icon) ? '<span class="ei">' + esc(n.props.icon) + '</span>' : '<span class="ei doc">' + I.doc + '</span>') + esc(n.title || 'Untitled') + '</a>').join('') + '</div>' : '') +
    '<button class="padd sadd">＋ Add sub-page</button>';
  h.querySelector('.sadd').onclick = () => addSub(cur.path);
  h.onclick = e => { const a = e.target.closest('.sk'); if (a) openNote(a.dataset.p); };
}
function renderCrumbs() {
  const el = $('#bcpar'); if (!el) return;
  if (!cur || view !== 'note') { el.innerHTML = ''; return; }
  const byId = idMap(), chain = []; let a = noteBy(cur.path); a = a && parentOf(a, byId);
  for (let i = 0; a && i < 6; i++) { chain.unshift(a); a = parentOf(a, byId); }
  el.innerHTML = chain.map(p => '<a data-p="' + esc(p.path) + '">' + esc(p.title || 'Untitled') + '</a><span class="bsl">/</span>').join('');
  el.onclick = e => { const x = e.target.closest('a'); if (x) openNote(x.dataset.p); };
}
$('#tree').addEventListener('click', e => {
  const tw = e.target.closest('.tw[data-id]'); if (!tw) return;
  e.stopPropagation(); e.preventDefault(); const id = tw.dataset.id; if (openN.has(id)) openN.delete(id); else openN.add(id); store.set('openn', [...openN]); renderTree();
}, true);
/* drop a note onto another note = make it a sub-page */
$('#tree').addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/jot') && e.target.closest('.row.note')) { e.preventDefault(); e.stopPropagation(); document.querySelectorAll('.row.note.nest').forEach(x => x.classList.remove('nest')); e.target.closest('.row.note').classList.add('nest'); } }, true);
$('#tree').addEventListener('dragleave', e => { const r = e.target.closest && e.target.closest('.row.note'); if (r) r.classList.remove('nest'); }, true);
$('#tree').addEventListener('drop', e => {
  document.querySelectorAll('.row.note.nest').forEach(x => x.classList.remove('nest'));
  const row = e.target.closest('.row.note'), p = e.dataTransfer.getData('text/jot'); if (!row || !p) return;
  e.preventDefault(); e.stopPropagation(); nestNote(p, row.dataset.p);
}, true);

/* ───────── several saved views per folder ───────── */
const VCFG = ['view', 'filters', 'sort', 'hidden', 'group', 'tgroup', 'dateProp', 'collapsed', 'widths', 'timelineStart', 'timelineEnd', 'nested'];
const VNAME = { table: 'Table', board: 'Board', gallery: 'Gallery', calendar: 'Calendar', timeline: 'Timeline' };
const snapView = s => { const o = {}; VCFG.forEach(k => { if (s[k] !== undefined) o[k] = JSON.parse(JSON.stringify(s[k])); }); return o; };
function viewsOf(s) {
  if (!s.views || !s.views.length) { s.views = [{ id: 'v1', name: VNAME[s.view || 'table'], cfg: snapView(s) }]; s.av = 'v1'; }
  if (!s.views.some(v => v.id === s.av)) s.av = s.views[0].id;
  return s.views;
}
function syncActive(s) { const vs = viewsOf(s), a = vs.find(v => v.id === s.av); if (a) a.cfg = snapView(s); }
function loadView(s, v) { VCFG.forEach(k => delete s[k]); Object.assign(s, JSON.parse(JSON.stringify(v.cfg || {}))); s.av = v.id; }
function switchView(f, id) {
  const s = sch(f); syncActive(s); const t = s.views.find(v => v.id === id); if (!t) return;
  loadView(s, t); saveSchema(f); renderDb();
}
function addView(f, layout) {
  const s = sch(f); syncActive(s);
  const id = 'v' + Date.now().toString(36); s.views.push({ id, name: VNAME[layout] + (s.views.some(v => v.name === VNAME[layout]) ? ' ' + (s.views.length + 1) : ''), cfg: { view: layout } });
  switchView(f, id);
}
function viewTabClick(e, f) {
  const b = e.target.closest('button'); if (!b) return; closePop();
  const s = sch(f), r = b.getBoundingClientRect();
  if (b.classList.contains('vadd')) return menu(r.left, r.bottom + 4, [{ head: 'New view' }, ...Object.entries(VNAME).map(([k, l]) => ({ label: l, run: () => addView(f, k) }))]);
  const id = b.dataset.id; if (id !== s.av) return switchView(f, id);
  const v = s.views.find(x => x.id === id);
  menu(r.left, r.bottom + 4, [
    { label: 'Rename…', run: async () => { const n = await promptBox('View name', v.name, 'Rename'); if (n) { v.name = n; saveSchema(f); renderDb(); } } },
    { head: 'Layout' }, ...Object.entries(VNAME).map(([k, l]) => ({ label: l, on: s.view === k, run: () => { s.view = k; saveSchema(f); renderDb(); } })), '-',
    { label: 'Copy note embed', run: () => copyDatabaseEmbed(f, v.id) },
    { label: 'Duplicate view', run: () => { syncActive(s); const nid2 = 'v' + Date.now().toString(36); s.views.push({ id: nid2, name: v.name + ' copy', cfg: JSON.parse(JSON.stringify(v.cfg)) }); switchView(f, nid2); } },
    ...(s.views.length > 1 ? [{ label: 'Delete view', danger: true, run: async () => { if (await confirmBox('Delete the view "' + v.name + '"? Your notes are not touched.', 'Delete', true)) { s.views = s.views.filter(x => x !== v); switchView(f, s.views[0].id); } } }] : [])]);
}

/* ───────── formula · relation · rollup ───────── */
const ROLLFN = [['count', 'Count'], ['values', 'Count not empty'], ['sum', 'Sum'], ['avg', 'Average'], ['min', 'Min'], ['max', 'Max'], ['list', 'List'], ['pct', '% checked']];
function fmtVal(v) {
  if (v == null || v === '') return ''; if (typeof v === 'boolean') return v ? '✓' : '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(Math.round(v * 1e6) / 1e6) : '⚠'; return String(v);
}
function rawProp(n, name, depth) {
  if (name === 'Name') return n.title; if (name === 'Folder') return n.folder; if (name === 'Created') return n.created; if (name === 'Edited') return n.mtime;
  const d = ((SCH[n.folder] || {}).props || []).find(q => q.name === name);
  if (d && (d.type === 'formula' || d.type === 'rollup' || d.type === 'relation')) return computeProp(n, d, true, depth + 1);
  const v = (n.props || {})[name]; if (v == null) return d && d.type === 'number' ? 0 : '';
  return v;
}
function computeProp(n, d, plain, depth = 0) {
  if (depth > 6) return '⚠ loop';
  try {
    if (d.type === 'relation') { const m = idMap(), ids = (n.props || {})[d.name] || []; return (Array.isArray(ids) ? ids : []).map(i => m[i] && m[i].title).filter(Boolean).join(', '); }
    if (d.type === 'formula') return evalFormula(d.expr || '', name => rawProp(n, name, depth));
    if (d.type === 'rollup') {
      const m = idMap(), ids = (n.props || {})[d.rel] || [], notes = (Array.isArray(ids) ? ids : []).map(i => m[i]).filter(Boolean);
      const vals = notes.map(k => d.prop === 'Name' ? k.title : rawProp(k, d.prop, depth + 1));
      const nums = vals.map(Number).filter(x => !isNaN(x) && x !== '');
      switch (d.fn) {
        case 'count': return notes.length; case 'values': return vals.filter(v => v !== '' && v != null && v !== false).length;
        case 'sum': return nums.reduce((a, b) => a + b, 0); case 'avg': return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : '';
        case 'min': return nums.length ? Math.min(...nums) : ''; case 'max': return nums.length ? Math.max(...nums) : '';
        case 'pct': return notes.length ? Math.round(100 * vals.filter(v => v === true).length / notes.length) + '%' : '';
        default: return vals.map(fmtVal).filter(Boolean).join(', ');
      }
    }
  } catch (e) { return '⚠ ' + (e.message || 'error'); }
  return '';
}
/* small safe formula language (no eval) */
function evalFormula(src, getProp) {
  const T = []; const re = /\s*(?:(\d+\.?\d*)|"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([A-Za-z_][A-Za-z0-9_]*)|(==|!=|<=|>=|&&|\|\||[-+*/%<>(),!]))/y; re.lastIndex = 0;
  let m, pos = 0;
  while (pos < src.length && /\S/.test(src.slice(pos))) { re.lastIndex = pos; m = re.exec(src); if (!m) throw new Error('Unexpected "' + src.slice(pos).trim()[0] + '"'); pos = re.lastIndex; T.push(m[1] != null ? { n: +m[1] } : m[2] != null ? { s: m[2].replace(/\\(.)/g, '$1') } : m[3] != null ? { s: m[3].replace(/\\(.)/g, '$1') } : m[4] != null ? { id: m[4] } : { op: m[5] }); }
  let i = 0; const peek = () => T[i], eat = () => T[i++], isOp = o => T[i] && T[i].op === o;
  const num = v => { const x = typeof v === 'number' ? v : v === '' || v == null ? 0 : v === true ? 1 : v === false ? 0 : Number(v); if (isNaN(x)) throw new Error('not a number'); return x; };
  const truthy = v => !(v === '' || v === 0 || v === false || v == null);
  const day = v => { const d = new Date(String(v).slice(0, 10) + 'T00:00:00'); if (isNaN(d)) throw new Error('bad date'); return d; };
  const F = {
    prop: a => getProp(String(a[0])), if: a => truthy(a[0]) ? a[1] : a[2], concat: a => a.map(fmtVal).join(''), round: a => { const k = Math.pow(10, a[1] == null ? 0 : num(a[1])); return Math.round(num(a[0]) * k) / k; },
    floor: a => Math.floor(num(a[0])), ceil: a => Math.ceil(num(a[0])), abs: a => Math.abs(num(a[0])), sqrt: a => Math.sqrt(num(a[0])), min: a => Math.min(...a.map(num)), max: a => Math.max(...a.map(num)), sum: a => a.map(num).reduce((x, y) => x + y, 0),
    length: a => String(a[0]).length, upper: a => String(a[0]).toUpperCase(), lower: a => String(a[0]).toLowerCase(), contains: a => String(a[0]).toLowerCase().includes(String(a[1]).toLowerCase()), empty: a => !truthy(a[0]),
    replace: a => String(a[0]).split(String(a[1])).join(String(a[2])), number: a => num(a[0]), today: () => new Date().toISOString().slice(0, 10), now: () => new Date().toISOString().slice(0, 16).replace('T', ' '),
    dateBetween: a => { const ms = day(a[0]) - day(a[1]), u = String(a[2] || 'days'); return Math.round(ms / ({ weeks: 6048e5, hours: 36e5 }[u] || 864e5)); },
    year: a => day(a[0]).getFullYear(), month: a => day(a[0]).getMonth() + 1, dayOfMonth: a => day(a[0]).getDate(),
    dateAdd: a => { const d = day(a[0]); d.setDate(d.getDate() + num(a[1]) * ({ weeks: 7 }[a[2]] || 1)); return d.toISOString().slice(0, 10); }
  };
  const prim = () => {
    const t = eat(); if (!t) throw new Error('formula ends too early');
    if (t.n != null) return t.n; if (t.s != null) return t.s;
    if (t.id) {
      if (t.id === 'true') return true; if (t.id === 'false') return false;
      if (!isOp('(')) throw new Error('Unknown word "' + t.id + '". Use prop("Name") for a column.');
      eat(); const args = []; if (!isOp(')')) { do { args.push(or()); } while (isOp(',') && eat()); }
      if (!isOp(')')) throw new Error('Missing )'); eat();
      const f = F[t.id]; if (!f) throw new Error('Unknown function ' + t.id); return f(args);
    }
    if (t.op === '(') { const v = or(); if (!isOp(')')) throw new Error('Missing )'); eat(); return v; }
    throw new Error('Unexpected "' + t.op + '"');
  };
  const un = () => { if (isOp('-')) { eat(); return -num(un()); } if (isOp('!')) { eat(); return !truthy(un()); } return prim(); };
  const mul = () => { let a = un(); while (isOp('*') || isOp('/') || isOp('%')) { const o = eat().op, b = un(); a = o === '*' ? num(a) * num(b) : o === '/' ? (num(b) === 0 ? NaN : num(a) / num(b)) : num(a) % num(b); } return a; };
  const add = () => { let a = mul(); while (isOp('+') || isOp('-')) { const o = eat().op, b = mul(); a = o === '-' ? num(a) - num(b) : (typeof a === 'string' || typeof b === 'string' ? fmtVal(a) + fmtVal(b) : num(a) + num(b)); } return a; };
  const cmp = () => { let a = add(); while (T[i] && ['==', '!=', '<', '>', '<=', '>='].includes(T[i].op)) { const o = eat().op, b = add(), x = typeof a === 'number' && typeof b === 'number' ? [a, b] : [String(a), String(b)]; a = o === '==' ? String(a) === String(b) : o === '!=' ? String(a) !== String(b) : o === '<' ? x[0] < x[1] : o === '>' ? x[0] > x[1] : o === '<=' ? x[0] <= x[1] : x[0] >= x[1]; } return a; };
  const and = () => { let a = cmp(); while (isOp('&&')) { eat(); const b = cmp(); a = truthy(a) && truthy(b); } return a; };
  function or() { let a = and(); while (isOp('||')) { eat(); const b = and(); a = truthy(a) || truthy(b); } return a; }
  if (!T.length) return ''; const v = or(); if (i < T.length) throw new Error('Unexpected "' + (T[i].op || T[i].id || T[i].n) + '"'); return v;
}
function relEditor(p, val, onSet) {
  const ids = Array.isArray(val) ? val.slice() : [], m = idMap(), el = document.createElement('div'); el.className = 'rel';
  const draw = () => {
    el.innerHTML = ids.map(i => m[i] ? '<span class="chip rc" data-i="' + esc(i) + '">' + esc(m[i].title || 'Untitled') + '</span>' : '').join('') + '<button class="relb" title="Link a note">＋</button>';
  };
  draw();
  el.onclick = e => {
    const rc = e.target.closest('.rc'); if (rc && !e.target.closest('.relb')) { const n = m[rc.dataset.i]; if (n && e.altKey) return openNote(n.path); }
    const r = el.getBoundingClientRect(), cand = allNotes().filter(n => n.folder === p.target && !(cur && n.path === cur.path)).slice(0, 60);
    if (!cand.length) return toast('No notes in "' + p.target + '" yet');
    menu(r.left, r.bottom + 4, cand.map(n => ({ label: (n.props && n.props.icon ? n.props.icon + '  ' : '') + (n.title || 'Untitled'), on: ids.includes(nid(n)), run: async () => {
      const id = await ensureId(n.path); m[id] = noteBy(n.path) || n; const k = ids.indexOf(id); if (k >= 0) ids.splice(k, 1); else ids.push(id);
      draw(); onSet(ids.length ? ids.slice() : '');
    } })));
  };
  return el;
}

/* ───────── block handle: drag to reorder · turn into · duplicate · delete ───────── */
const PFX = /^(#{1,6}\s+|[-*+]\s+(\[[ xX]\]\s+)?|\d+[.)]\s+|>\s?(\[!\w+\]\s?)?)/;
function turnInto(i, kind) {
  const b = blocks[i]; if (!b || b.t === 'att') return;
  const lines = (b.text || '').split('\n'); let first = lines[0].replace(PFX, '');
  if (kind === 'code') { const t = lines.join('\n').replace(/^```\w*\n?|\n?```$/g, ''); b.text = '```\n' + t + '\n```'; }
  else {
    const pre = { text: '', h1: '# ', h2: '## ', h3: '### ', ul: '- ', ol: '1. ', quote: '> ', callout: '> [!NOTE] ', toggle: '' }[kind];
    if (kind === 'toggle') { b.text = '<details><summary>' + first + '</summary>\n' + lines.slice(1).join('\n') + '\n</details>'; }
    else { lines[0] = pre + first; b.text = lines.join('\n'); }
  }
  if (b.t === 'todo') { b.t = 'text'; delete b.done; }
  renderBlocks(); markDirty();
}
function decorateBlock(el, i) {
  const h = document.createElement('span'); h.className = 'bh'; h.draggable = true; h.title = 'Drag to move · click for options'; h.textContent = '⠿'; el.prepend(h);
  h.addEventListener('dragstart', e => { e.dataTransfer.setData('text/jotblock', String(i)); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setDragImage(el, 0, 0); } catch (er) {} el.classList.add('dragging'); });
  h.addEventListener('dragend', () => { el.classList.remove('dragging'); document.querySelectorAll('.blk.dabove,.blk.dbelow').forEach(x => x.classList.remove('dabove', 'dbelow')); });
  h.addEventListener('click', e => {
    e.stopPropagation(); const r = h.getBoundingClientRect(), b = blocks[i], isTxt = b && b.t !== 'att';
    menu(r.left, r.bottom + 4, [
      ...(isTxt ? [{ head: 'Turn into' }, ...[['text', 'Text'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'], ['ul', 'Bulleted list'], ['ol', 'Numbered list'], ['quote', 'Quote'], ['callout', 'Callout'], ['toggle', 'Toggle'], ['code', 'Code']].map(([k, l]) => ({ label: l, run: () => turnInto(i, k) })), '-'] : []),
      { label: 'Move up', run: () => moveBlock(i, i - 1) }, { label: 'Move down', run: () => moveBlock(i, i + 2) },
      { label: 'Duplicate', run: () => { blocks.splice(i + 1, 0, JSON.parse(JSON.stringify(blocks[i]))); renderBlocks(); markDirty(); } },
      { label: 'Delete', danger: true, run: () => { blocks.splice(i, 1); if (!blocks.length) blocks.push({ t: 'text', text: '' }); renderBlocks(); markDirty(); } }]);
  });
}
function moveBlock(from, to) {   // `to` is an insertion index in the current list
  if (from < 0 || to < 0 || to > blocks.length) return; const [b] = blocks.splice(from, 1); blocks.splice(to > from ? to - 1 : to, 0, b); renderBlocks(); markDirty();
}
$('#blocks').addEventListener('dragover', e => {
  if (!e.dataTransfer.types.includes('text/jotblock')) return;
  e.preventDefault(); const el = e.target.closest('.blk'); document.querySelectorAll('.blk.dabove,.blk.dbelow').forEach(x => x.classList.remove('dabove', 'dbelow'));
  if (el) { const r = el.getBoundingClientRect(); el.classList.add(e.clientY < r.top + r.height / 2 ? 'dabove' : 'dbelow'); }
});
$('#blocks').addEventListener('drop', e => {
  if (!e.dataTransfer.types.includes('text/jotblock')) return;
  e.preventDefault(); e.stopPropagation(); const el = e.target.closest('.blk'), from = +e.dataTransfer.getData('text/jotblock');
  document.querySelectorAll('.blk.dabove,.blk.dbelow').forEach(x => x.classList.remove('dabove', 'dbelow'));
  if (!el) return; const r = el.getBoundingClientRect(), i = +el.dataset.i, to = e.clientY < r.top + r.height / 2 ? i : i + 1;
  if (to !== from && to !== from + 1) moveBlock(from, to);
});

/* ───────── bookmark cards fill in their title / picture ───────── */
const LINFO = {};
function hydrateCards(root) {
  root.querySelectorAll('a.bm[data-u]').forEach(a => {
    const u = a.dataset.u, fill = i => {
      if (!i) return; a.querySelector('.bmt').textContent = i.title || a.querySelector('.bmt').textContent; a.querySelector('.bmd').textContent = i.desc || '';
      const im = a.querySelector('.bmi'); if (i.image) { im.src = i.image; im.hidden = false; im.onerror = () => { im.hidden = true; }; }
    };
    if (LINFO[u]) return fill(LINFO[u]);
    api('/api/linkinfo?url=' + encodeURIComponent(u)).then(i => { LINFO[u] = i; fill(i); }).catch(() => { LINFO[u] = { title: '' }; });
  });
}

/* ───────── web clipper ───────── */
function clipDialog(folder) {
  const o = overlay('md', '<p>Clip a web page</p><input class="inl" id="cu" placeholder="Paste the page address (https://…)" style="width:100%;height:32px;margin-bottom:8px"><label class="tsel" style="margin-bottom:14px">Save into <select id="cf">' + D.folders.filter(f => f.name !== 'Daily').map(f => '<option' + (f.name === (folder || 'Inbox') ? ' selected' : '') + '>' + esc(f.name) + '</option>').join('') + '</select></label><div class="btns"><button class="btn" data-a="0">Cancel</button><button class="btn pri" data-a="1">Clip it</button></div>');
  const inp = o.querySelector('#cu'); inp.focus();
  navigator.clipboard && navigator.clipboard.readText && navigator.clipboard.readText().then(t => { if (/^https?:\/\/\S+$/.test((t || '').trim()) && !inp.value) { inp.value = t.trim(); inp.select(); } }).catch(() => {});
  const go = async () => {
    const url = inp.value.trim(); if (!url) return;
    const b = o.querySelector('[data-a="1"]'); b.disabled = true; b.textContent = 'Clipping…';
    try {
      const c = await api('/api/clip', { url }), f = o.querySelector('#cf').value, host = (() => { try { return new URL(c.url).hostname.replace(/^www\./, ''); } catch (e) { return 'link'; } })();
      o.remove(); await flush();
      const r = await api('/api/new_note', { folder: f }), sv = await api('/api/save', { path: r.path, content: c.title + '\n> Source: [' + host + '](' + c.url + ')\n\n' + c.text });
      openF.add(f); store.set('open', [...openF]); await loadTree(); await openNote(sv.path); toast('Clipped');
    } catch (e) { b.disabled = false; b.textContent = 'Clip it'; toast(e.message, 5000); }
  };
  o.onclick = e => { const b = e.target.closest('button[data-a]'); if (b) { if (b.dataset.a === '1') go(); else o.remove(); } };
  inp.onkeydown = e => { if (e.key === 'Enter') go(); };
}
function clipperSection() {
  const base = location.origin, js = "javascript:(()=>{var s=String(getSelection()).slice(0,1800);window.open('" + base + "/clip?k=" + (window.__clipKey || '') + "&u='+encodeURIComponent(location.href)+'&t='+encodeURIComponent(document.title)+'&s='+encodeURIComponent(s),'jotclip','width=470,height=600')})()";
  return '<section><h4>Web clipper</h4><p class="hint" style="margin-bottom:10px">Save any web page into highhxapp. Drag the button below to your browser\'s bookmarks bar. Then on any page press it, pick a folder, and save. Select text first to save only that part. highhxapp needs to be open.</p>' +
    '<div class="srow"><label><a id="clipBm" href="' + esc(js) + '" class="btn pri sm" style="text-decoration:none;display:inline-block;cursor:grab" onclick="return false">＋ Clip to highhxapp</a></label><button class="btn sm" id="clipNow">Clip a page by address…</button></div></section>';
}

/* ───────── comments ───────── */
const WHO = () => store.get('who', 'Me');
const initials = w => (w || '?').trim().split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase();
const hue = w => { let h = 0; for (const c of w || '') h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const ago = ts => { const s = Date.now() / 1000 - ts; return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : new Date(ts * 1000).toLocaleDateString([], { day: 'numeric', month: 'short' }); };
let cmBusy = false;
async function renderComments() {
  const h = $('#cmts'); if (!h) return;
  if (!cur || view !== 'note') { h.innerHTML = ''; return; }
  if (h.contains(document.activeElement) && document.activeElement.value) return;   // don't interrupt typing
  const me = noteBy(cur.path), id = nid(me); let items = [];
  if (id) { try { items = (await api('/api/comments?id=' + encodeURIComponent(id))).items; } catch (e) {} }
  const open = items.filter(c => !c.done).length;
  h.innerHTML = (items.length ? '<h6>Comments' + (open ? ' · ' + open + ' open' : '') + '</h6>' : '') + items.map(c =>
    '<div class="cm' + (c.done ? ' done' : '') + '" data-c="' + c.id + '"><span class="av" style="background:hsl(' + hue(c.who) + ',55%,50%)">' + esc(initials(c.who)) + '</span><div class="cb"><div class="ch"><b>' + esc(c.who) + '</b><small>' + ago(c.ts) + '</small><span class="sp"></span><button data-a="done">' + (c.done ? 'Reopen' : '✓ Resolve') + '</button><button data-a="del">✕</button></div><div class="ct">' + esc(c.text) + '</div></div></div>').join('') +
    '<div class="cmnew"><span class="av" style="background:hsl(' + hue(WHO()) + ',55%,50%)">' + esc(initials(WHO())) + '</span><input id="cmin" placeholder="Add a comment…" autocomplete="off"></div>';
  const inp = h.querySelector('#cmin');
  inp.onkeydown = async e => {
    e.stopPropagation(); if (e.key !== 'Enter' || !inp.value.trim() || cmBusy) return; cmBusy = true;
    try { const nid2 = await ensureId(cur.path); await api('/api/comment', { id: nid2, text: inp.value, who: WHO() }); inp.value = ''; cmBusy = false; renderComments(); setTimeout(() => $('#cmin') && $('#cmin').focus(), 50); } catch (er) { cmBusy = false; toast(er.message); }
  };
  h.onclick = async e => {
    const b = e.target.closest('button[data-a]'); if (!b) return; const c = b.closest('.cm').dataset.c, cm = items.find(x => x.id === c);
    try { await api('/api/comment', b.dataset.a === 'del' ? { id, cid: c, del: true } : { id, cid: c, done: !cm.done }); renderComments(); } catch (er) { toast(er.message); }
  };
}

/* ───────── live updates · who is here · conflicts ───────── */
const CID = Math.random().toString(36).slice(2);
let pulseStamp = null, hereList = [], lastCm = null;
const isRO = () => D && D.role === 'view';
function applyRO() {
  document.body.classList.toggle('ro', !!isRO()); if (!isRO()) return;
  document.querySelectorAll('#blocks textarea').forEach(t => { t.readOnly = true; }); const ti = $('#title'); if (ti) ti.readOnly = true;
}
function paintPresence() {
  const el = $('#pres'); if (!el) return;
  const same = hereList.filter(p => cur && p.path === cur.path), others = hereList.filter(p => !(cur && p.path === cur.path));
  el.innerHTML = same.map(p => '<span class="av sm" title="' + esc(p.who) + (p.role === 'view' ? ' is reading this' : ' is in this note') + '" style="background:hsl(' + hue(p.who) + ',55%,50%)">' + esc(initials(p.who)) + '</span>').join('') +
    (others.length ? '<span class="pmore" title="' + esc(others.map(p => p.who).join(', ')) + ' online">+' + others.length + '</span>' : '');
}
async function refreshCurrent() {
  if (!cur || dirty || cur.hold) return;
  try {
    const path = cur.path, r = await api('/api/note?path=' + encodeURIComponent(path)); if (!cur || cur.path !== path || dirty) return;
    cur.mtime = r.mtime; cur.props = r.props || {};
    if (r.content === fullText()) return;
    const nl = r.content.indexOf('\n'), title = nl < 0 ? r.content : r.content.slice(0, nl), body = nl < 0 ? '' : r.content.slice(nl + 1), lf = Object.assign({}, lastFocus), had = document.activeElement && document.activeElement.closest && document.activeElement.closest('#blocks');
    const st = $('#scroll').scrollTop; $('#title').value = title; blocks = parseBody(body, cur.folder === 'Daily'); renderBlocks(); renderProps(); renderLinks(); syncBar(); $('#scroll').scrollTop = st;
    if (had && lf.i >= 0 && lf.i < blocks.length) focusBlock(lf.i, lf.pos);
    toast('Updated with changes from someone else');
  } catch (e) {}
}
async function pulseOnce() {
  if (document.hidden || !D) return;
  try {
    const r = await api('/api/pulse?cid=' + CID + '&who=' + encodeURIComponent(WHO()) + '&path=' + encodeURIComponent(cur && view === 'note' ? cur.path : ''));
    if (pulseStamp !== null && r.stamp !== pulseStamp) await loadTree();
    pulseStamp = r.stamp;
    if (cur && view === 'note' && cur.path) {
      if (r.mtime === -1 && !cur.fresh) { if (!dirty) { toast('This note was renamed or removed by someone else'); cur = null; showMain('empty'); loadTree(); } }
      else if (r.mtime && cur.mtime && r.mtime > cur.mtime + 0.002 && !dirty) await refreshCurrent();
    }
    hereList = r.here || []; paintPresence();
    if (lastCm !== null && r.cm !== lastCm && cur && view === 'note') renderComments();
    lastCm = r.cm;
  } catch (e) {}
}
setInterval(pulseOnce, 3000);
function showConflict(path, r) {
  if (!cur || cur.path !== path) return;
  cur.hold = true; cur.conflict = r; const old = $('#cflt'); if (old) old.remove();
  const b = document.createElement('div'); b.id = 'cflt';
  b.innerHTML = '<span><b>Someone else changed this note</b> while you were typing. Which version do you want?</span><span class="sp"></span><button class="btn sm" data-a="mine">Keep mine</button><button class="btn sm" data-a="theirs">Use theirs</button><button class="btn sm" data-a="both">Keep both</button>';
  $('#doc').prepend(b);
  b.onclick = async e => {
    const a = e.target.closest('button'); if (!a) return; const theirs = r.theirs;
    cur.mtime = r.mtime; cur.hold = false; b.remove();
    if (a.dataset.a === 'theirs') {
      const nl = theirs.indexOf('\n'); $('#title').value = nl < 0 ? theirs : theirs.slice(0, nl); blocks = parseBody(nl < 0 ? '' : theirs.slice(nl + 1), cur.folder === 'Daily'); renderBlocks(); dirty = false; setStatus('Saved'); return;
    }
    if (a.dataset.a === 'both') { const tb = theirs.slice(theirs.indexOf('\n') + 1); blocks.push({ t: 'text', text: '---' }, { t: 'text', text: '> [!WARNING] Their version\n' + tb.split('\n').map(l => '> ' + l).join('\n') }); renderBlocks(); }
    flushForce();
  };
}
async function flushForce() { if (!cur) return; try { setStatus('Saving…'); const r = await api('/api/save', { path: cur.path, content: fullText(), force: true }); cur.mtime = r.mtime; dirty = false; setStatus('Saved'); await loadTree(); } catch (e) { toast(e.message); } }

/* ───────── sharing settings ───────── */
function shareSection(sh) {
  if (!sh) return '';
  const link = (k, l) => '<div class="srow"><label>' + l + '</label><input class="inl lnk" readonly value="' + esc(sh[k]) + '" style="width:260px"><button class="btn sm" data-copy="' + k + '">Copy</button></div>';
  return '<section><h4>Share with others</h4><p class="hint" style="margin-bottom:10px">Let people on the same Wi-Fi open your notes in their browser. They need the secret link below. They see changes live, can comment, and you see who is in a note. Only works while highhxapp is open on this Mac. The link is not encrypted, so share it only on a network you trust.</p>' +
    '<div class="srow"><label>Your name<br><small>Shown next to your comments</small></label><input class="inl" id="whoName" value="' + esc(WHO()) + '" style="width:160px"></div>' +
    '<div class="srow"><label>Share my notes on this Wi-Fi</label><button class="sw2' + (sh.on ? ' on' : '') + '" id="shOn"></button></div>' +
    (sh.on ? link('edit', 'Link: can edit') + link('view', 'Link: view only') + '<div class="srow"><label><small>' + (sh.people.length ? 'Online now: ' + esc(sh.people.join(', ')) : 'Nobody has joined yet. macOS may ask if highhxapp can accept connections: choose Allow.') + '</small></label><button class="btn sm" id="shReset">New links</button></div>' : '') + '</section>';
}
function bindShare(o, sh) {
  if (!sh) return;
  const nm = o.querySelector('#whoName'); if (nm) nm.onchange = () => { store.set('who', nm.value.trim() || 'Me'); toast('Saved'); };
  const sw = o.querySelector('#shOn'); if (sw) sw.onclick = async () => { try { await api('/api/share', { on: !sh.on }); o.close(); openSettings(); } catch (e) { toast(e.message); } };
  const rs = o.querySelector('#shReset'); if (rs) rs.onclick = async () => { if (await confirmBox('Make new links? The old links will stop working for everyone.', 'New links')) { await api('/api/share', { reset: true }); o.close(); openSettings(); } };
  o.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => { const v = sh[b.dataset.copy]; (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast('Link copied'), () => { const i = b.previousElementSibling; i.select(); toast('Press ⌘C to copy'); }); });
}
function remoteSettings() {
  const o = overlay('st', '<div class="sth">Settings<span class="sp"></span><button class="ib" id="stx">✕</button></div><div class="stb"><section><h4>You</h4><div class="srow"><label>Your name<br><small>Shown next to your comments</small></label><input class="inl" id="whoName" value="' + esc(WHO()) + '" style="width:160px"></div></section><section><h4>Appearance</h4><div class="srow"><label>Theme</label><div class="seg" id="sTheme">' + [['Auto', 'auto'], ['Light', 'light'], ['Dark', 'dark']].map(([l, v]) => '<button data-v="' + v + '" class="' + (v === S.theme ? 'on' : '') + '">' + l + '</button>').join('') + '</div></div></section></div>', ''); o.querySelector('.dlg').id = 'stbox';
  o.querySelector('#stx').onclick = o.close; o.querySelector('#whoName').onchange = e => { store.set('who', e.target.value.trim() || 'Me'); toast('Saved'); };
  o.querySelector('#sTheme').onclick = e => { const b = e.target.closest('button'); if (b) { S.theme = b.dataset.v; store.set('theme', S.theme); applySettings(); o.querySelectorAll('#sTheme button').forEach(x => x.classList.toggle('on', x === b)); } };
}

