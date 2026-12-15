/* ═════════ Code workspace: explorer, tabbed editor (CodeMirror), split + previews, Git, problems, search, terminal ═════════ */
I.code = sv({ w: 14 }, '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>');
var ide = { root: '', dirs: {}, open: new Set(), tabs: [], panes: [], fp: 0, mode: 'files', termOn: false, termH: 240, terms: [], term: -1, bottom: 'term', auto: true, sb: true, gst: null, tasks: [], urls: [], so: { case: false, word: false, re: false }, recent: [] };
const IDE_RUN = { py: 'python3', js: 'node', mjs: 'node', rb: 'ruby', sh: 'bash', php: 'php', lua: 'lua', pl: 'perl', swift: 'swift', go: 'go run', java: 'java', r: 'Rscript', ts: 'npx tsx', ex: 'elixir', exs: 'elixir' };
const idePath = (d, n) => (d.endsWith('/') ? d : d + '/') + n;
const ideBase = p => p.split('/').pop();
const ideDir = p => p.slice(0, p.lastIndexOf('/')) || '/';
const ideExt = p => (ideBase(p).split('.').length > 1 ? ideBase(p).split('.').pop().toLowerCase() : '');
const shq = s => "'" + String(s).replace(/'/g, "'\\''") + "'";
const tabText = t => t.kind === 'diff' ? '' : t.state.doc.toString();
const ideSave = () => { store.set('ide', JSON.stringify({ root: ide.root, tabs: ide.tabs.filter(t => t.kind === 'file').map(t => t.path), active: ide.tabs.indexOf(curTab()), open: [...ide.open], termOn: ide.termOn, termH: ide.termH, auto: ide.auto, sb: ide.sb, recent: ide.recent || [] })); };
function ideLoad() { try { const s = JSON.parse(store.get('ide', '{}')); if (s.root) { ide.root = s.root; ide.open = new Set(s.open || []); ide.want = s.tabs || []; ide.wantActive = s.active; } ide.termOn = !!s.termOn; ide.termH = s.termH || 240; if (s.auto === false) ide.auto = false; if (s.sb === false) ide.sb = false; ide.recent = s.recent || []; } catch (e) {} }
ideLoad();
$('#fCode').innerHTML = I.code + ' Code'; $('#fCode').onclick = () => openIde();
const curPane = () => ide.panes[ide.fp] || ide.panes[0];
function curTab() { const p = curPane(); if (!p) return null; return p.t || null; }
const tabOfView = v => { const p = ide.panes.find(x => x.view === v); return p ? p.t : null; };

async function openIde(o) {
  await flush(); await leaveCurrent(); cur = null; dbF = null; renderTree(); showMain('ide');
  o = o || {};
  if (o.root && o.root !== ide.root) { ide.root = o.root; ide.dirs = {}; ide.open = new Set(); ide.tabs = []; ide.panes = []; ide.want = null; ide.gst = null; ide.tasks = []; ide.recent = [o.root, ...(ide.recent || []).filter(x => x !== o.root)].slice(0, 8); }
  if (!ide.shell) buildIde();
  if (ide.root) { await ideRoot(); if (ide.want) { const w = ide.want; ide.want = null; for (const p of w) await ideOpenFile(p, 0, true); const t = ide.tabs[ide.wantActive]; if (t) ideShow(t); } ideGitRefresh(); ideLoadTasks(); }
  ideRender(); if (o.file) await ideOpenFile(o.file);
  if (ide.termOn && !ide.terms.length) ideNewTerm();
}
async function ideRoot() { try { await ideLs(ide.root); ide.open.add(ide.root); } catch (e) { toast(e.message); ide.root = ''; } ideSave(); }
async function ideLs(dir) { const r = await api('/api/fs_ls', { path: dir }); ide.dirs[dir] = r.items; return r.items; }

/* ----- skeleton ----- */
function buildIde() {
  const v = $('#idv'); ide.shell = true;
  v.innerHTML = '<div class="ide"><div class="ide-top"><b id="idRoot"></b><span class="sp"></span><button class="btn sm" id="idOpen">Open folder</button><button class="btn sm" id="idQO">Go to file <kbd>⌘P</kbd></button><button class="btn sm" id="idSr">Search <kbd>⇧⌘F</kbd></button><button class="btn sm" id="idSpl" title="Show another file next to this one">Split</button><button class="btn sm hide" id="idPv" title="Live preview">Preview</button><button class="btn sm" id="idDevTools">Development</button><button class="btn sm" id="idPalette">Commands</button><button class="btn sm" id="idDebug">Debug</button><button class="btn sm" id="idLanguage">Language tools</button><button class="btn sm" id="idSSH">SSH</button><button class="btn sm" id="idDocker">Docker</button><button class="btn sm" id="idRun">▶ Run ▾</button><button class="btn sm" id="idTm">Terminal <kbd>⌃`</kbd></button></div>' +
    '<div class="ide-body"><aside class="ide-ex" id="idEx"></aside><div class="ide-main"><div class="ide-tabs" id="idTabs"></div><div class="ide-ed" id="idEd"></div><div class="ide-term hide" id="idTerm"></div><div class="ide-stat" id="idStat"></div></div></div></div>';
  v.querySelector('#idDevTools').onclick = () => launchWorkspace('development');
  v.querySelector('#idPalette').onclick = openIDECommands;
  v.querySelector('#idDebug').onclick = () => launchWorkspace('debugger');
  v.querySelector('#idLanguage').onclick = openLanguageWorkspace;
  v.querySelector('#idSSH').onclick = () => launchWorkspace('ssh');
  v.querySelector('#idDocker').onclick = () => launchWorkspace('docker');
  v.querySelector('#idOpen').onclick = ideOpenFolder; v.querySelector('#idQO').onclick = ideQuick; v.querySelector('#idSr').onclick = () => ideMode('search');
  v.querySelector('#idRun').onclick = e => ideRunMenu(e); v.querySelector('#idTm').onclick = ideToggleTerm; v.querySelector('#idSpl').onclick = ideSplit; v.querySelector('#idPv').onclick = idePreview;
}
function ideMode(m) { ide.mode = m; ide.sb = true; ideRenderEx(); if (m === 'git') ideGitRefresh(); setTimeout(() => { const i = $(m === 'search' ? '#idSq' : '#idCm'); if (i) i.focus(); }, 30); }
async function ideOpenFolder(onOpened) {
  const o = overlay('idf', '<h3 style="margin:0 0 10px">Open a folder</h3><button class="btn pri" id="idpick" style="width:100%;margin-bottom:10px">Choose a folder…</button><div class="srow"><input class="inl" id="idpath" style="flex:1;height:30px" placeholder="…or type a path, like ~/projects/app"><button class="btn" id="idgo">Open</button></div>' +
    '<div class="stu-sec">Quick</div><div class="idq"><button class="btn sm" data-r="~">Home</button><button class="btn sm" data-r="' + esc(D && D.root || '') + '">Notes</button><button class="btn sm" data-r="' + esc(Jot.dir || '') + '">Plugins</button></div>' +
    ((ide.recent || []).length ? '<div class="stu-sec">Recent</div>' + ide.recent.map(r => '<div class="stu-row" data-r="' + esc(r) + '"><span class="stu-nm">' + esc(r) + '</span></div>').join('') : ''));
  const go = async r => {
    if (!r) return;
    try {
      await openIde({ root: r.replace(/\/+$/, '') || '/' });
      if (!ide.root) return;
      o.close();
      if (typeof onOpened === 'function') await onOpened();
    } catch (error) { toast(error.message, 5000); }
  };
  o.querySelector('#idpick').onclick = async () => { try { const r = await api('/api/fs_pick', {}); go(r.path); } catch (e) { toast(e.message, 5000); } };
  o.querySelector('#idgo').onclick = () => go(o.querySelector('#idpath').value.trim()); o.querySelector('#idpath').onkeydown = e => { if (e.key === 'Enter') go(e.target.value.trim()); };
  o.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => { let r = b.dataset.r; if (r === '~') { try { r = (await api('/api/fs_ls', { path: '~' })).path; } catch (e) { return toast(e.message); } } go(r); });
  o.querySelector('#idpath').focus();
}

/* ----- render pieces ----- */
function ideRender() { ideRenderTop(); ideRenderEx(); ideRenderTabs(); ideLayout(); ideRenderStat(); ideRenderBottom(); }
function ideRenderTop() {
  $('#idRoot').textContent = ide.root ? ideBase(ide.root) || ide.root : 'Code'; $('#idRoot').title = ide.root;
  document.querySelectorAll('.ide-top .btn').forEach(b => { if (!['idOpen','idPalette','idDocker','idSSH'].includes(b.id)) b.classList.toggle('hide', !ide.root); });
  const t = curTab(), pv = $('#idPv'); if (pv) pv.classList.toggle('hide', !(ide.root && t && t.kind === 'file' && ['md', 'markdown', 'html', 'htm', 'svg'].includes(ideExt(t.path))));
}
function ideRenderEx() {
  const ex = $('#idEx'); ex.classList.toggle('hide', !ide.sb || !ide.root); if (!ide.root) return;
  const gn = ide.gst && ide.gst.repo ? ide.gst.files.length : 0;
  const head = '<div class="ide-eh"><button data-m="files" class="' + (ide.mode === 'files' ? 'on' : '') + '">Files</button><button data-m="search" class="' + (ide.mode === 'search' ? 'on' : '') + '">Search</button><button data-m="git" class="' + (ide.mode === 'git' ? 'on' : '') + '">Git' + (gn ? ' <span class="ide-badge">' + gn + '</span>' : '') + '</button><span class="sp"></span>' + (ide.mode === 'files' ? '<button data-a="nf" title="New file">＋</button><button data-a="nd" title="New folder">▢</button><button data-a="rf" title="Refresh">↻</button>' : '') + '</div>';
  if (ide.mode === 'search') { ex.innerHTML = head + ideSearchHtml(); ideBindSearch(ex); }
  else if (ide.mode === 'git') { ex.innerHTML = head + '<div class="ide-git" id="idGit"></div>'; ideRenderGit(); }
  else { ex.innerHTML = head + '<div class="ide-tree" id="idTree">' + ideTreeHtml(ide.root, 0) + '</div>'; ideBindTree(ex); }
  ex.querySelectorAll('.ide-eh [data-m]').forEach(b => b.onclick = () => ideMode(b.dataset.m));
  ex.querySelectorAll('.ide-eh [data-a]').forEach(b => b.onclick = () => { const a = b.dataset.a; if (a === 'rf') { ideRefresh(); ideGitRefresh(); } else ideNew(ide.root, a === 'nd'); });
}
function ideGitBadge(p, isDir) {
  const g = ide.gst; if (!g || !g.repo) return ''; const rel = p.startsWith(g.top + '/') ? p.slice(g.top.length + 1) : null; if (rel == null) return '';
  if (isDir) { return g.dirs && g.dirs.has(rel) ? '<i class="gb gb-d">●</i>' : ''; }
  const f = g.map[rel]; if (!f) return ''; const c = f.x === '?' ? 'U' : (f.x !== ' ' && f.x !== '?' ? f.x : f.y); return '<i class="gb gb-' + c + '">' + (c === '?' ? 'U' : c) + '</i>';
}
function ideTreeHtml(dir, depth) {
  const it = ide.dirs[dir]; if (!it) return ''; const act = curTab() && curTab().path;
  return it.map(e => { const p = idePath(dir, e.n), open = e.d && ide.open.has(p);
    return '<div class="ide-fi' + (p === act ? ' on' : '') + '" data-p="' + esc(p) + '" data-d="' + (e.d ? 1 : 0) + '" style="padding-left:' + (8 + depth * 14) + 'px"><span class="ide-ch">' + (e.d ? (open ? '▾' : '▸') : '') + '</span>' + (e.d ? I.folder : I.doc) + '<span class="ide-fn">' + esc(e.n) + '</span>' + ideGitBadge(p, e.d) + '</div>' + (open ? ideTreeHtml(p, depth + 1) : ''); }).join('');
}
function ideBindTree(ex) {
  const t = ex.querySelector('#idTree');
  t.onclick = async e => { const r = e.target.closest('.ide-fi'); if (!r) return; const p = r.dataset.p;
    if (r.dataset.d === '1') { if (ide.open.has(p)) ide.open.delete(p); else { ide.open.add(p); if (!ide.dirs[p]) { try { await ideLs(p); } catch (er) { toast(er.message); } } } ideSave(); ideRenderEx(); } else ideOpenFile(p); };
  t.oncontextmenu = e => { e.preventDefault(); const r = e.target.closest('.ide-fi'), p = r ? r.dataset.p : ide.root, isD = r ? r.dataset.d === '1' : true, dir = isD ? p : ideDir(p);
    menu(e.clientX, e.clientY, [{ label: 'New file…', run: () => ideNew(dir, false) }, { label: 'New folder…', run: () => ideNew(dir, true) }, ...(r ? ['-', { label: 'Rename…', run: () => ideRename(p) }, { label: 'Copy path', run: () => { navigator.clipboard.writeText(p); toast('Path copied'); } }, { label: 'Open terminal here', run: () => ideNewTerm(isD ? p : ideDir(p)) }, ...(isD ? [] : [{ label: 'Open to the right', run: () => ideOpenFile(p, 0, false, true) }]), '-', { label: 'Move to Trash', danger: true, run: () => ideDelete(p) }] : [])]); };
}
async function ideRefresh() { for (const d of Object.keys(ide.dirs)) { try { await ideLs(d); } catch (e) { delete ide.dirs[d]; ide.open.delete(d); } } ideRenderEx(); }
async function ideNew(dir, isDir) {
  const n = await promptBox(isDir ? 'New folder name' : 'New file name (like app.py)', '', 'Create'); if (!n) return;
  try { const r = await api('/api/fs_new', { path: idePath(dir, n), dir: isDir }); ide.open.add(dir); await ideLs(dir); if (n.includes('/')) await ideRefresh(); ideRenderEx(); if (!isDir) ideOpenFile(r.path); ideGitRefresh(); } catch (e) { toast(e.message); }
}
async function ideRename(p) {
  const n = await promptBox('Rename to', ideBase(p), 'Rename'); if (!n || n === ideBase(p)) return; const np = idePath(ideDir(p), n);
  try { await api('/api/fs_mv', { from: p, to: np }); } catch (e) { return toast(e.message); }
  ide.tabs.forEach(t => { if (t.path === p) { t.path = np; t.name = n; } else if (t.path && t.path.startsWith(p + '/')) t.path = np + t.path.slice(p.length); });
  await ideRefresh(); ideRender(); ideSave(); ideGitRefresh();
}
async function ideDelete(p) {
  if (!await confirmBox('Move “' + ideBase(p) + '” to the Trash?', 'Move to Trash', true)) return;
  try { await api('/api/fs_rm', { path: p }); } catch (e) { return toast(e.message); }
  ide.tabs.filter(t => t.path === p || (t.path && t.path.startsWith(p + '/'))).forEach(t => ideDrop(t)); await ideRefresh(); ideRender(); ideSave(); ideGitRefresh();
}

/* ═════════ tabs + panes ═════════ */
const ideDirty = t => !!t.dirty;
function ideRenderTabs() {
  const b = $('#idTabs'), shown = new Set(ide.panes.map(p => p.t)), act = curTab();
  b.innerHTML = ide.tabs.map((t, i) => '<div class="ide-tab' + (t === act ? ' on' : shown.has(t) ? ' sh' : '') + '" data-i="' + i + '" title="' + esc(t.path) + '"><span>' + (t.kind === 'diff' ? '± ' : '') + esc(t.name) + '</span><i class="ide-x' + (ideDirty(t) ? ' dirty' : '') + '" data-x="' + i + '">' + (ideDirty(t) ? '●' : '×') + '</i></div>').join('');
  b.onclick = e => { const x = e.target.closest('[data-x]'); if (x) return ideClose(ide.tabs[+x.dataset.x]); const t = e.target.closest('.ide-tab'); if (t) ideShow(ide.tabs[+t.dataset.i]); };
  b.onauxclick = e => { const t = e.target.closest('.ide-tab'); if (t && e.button === 1) ideClose(ide.tabs[+t.dataset.i]); };
  b.oncontextmenu = e => { const el = e.target.closest('.ide-tab'); if (!el) return; e.preventDefault(); const t = ide.tabs[+el.dataset.i];
    menu(e.clientX, e.clientY, [{ label: 'Close', run: () => ideClose(t) }, { label: 'Close others', run: async () => { for (const o of ide.tabs.filter(x => x !== t)) await ideClose(o); } }, { label: 'Open to the right', run: () => ideShow(t, 1) }, { label: 'Copy path', run: () => { navigator.clipboard.writeText(t.path); toast('Path copied'); } }]); };
}
function ideNewState(text, path) { return CM.make(text, path); }
async function ideOpenFile(p, line, quiet, right) {
  let t = ide.tabs.find(x => x.path === p && x.kind === 'file');
  if (!t) { let r; try { r = await api('/api/fs_read', { path: p }); } catch (e) { if (!quiet) toast(e.message, 5000); return; } t = { kind: 'file', path: p, name: ideBase(p), state: ideNewState(r.text, p), saved: r.text, dirty: false }; ide.tabs.push(t); }
  ideShow(t, right ? 1 : undefined, line); ideSave(); ideMarks(t); LanguageEditor.schedule(t);
}
function ideShow(t, pi, line) {
  if (!t) return;
  const ex = ide.panes.findIndex(p => p.t === t && p.kind !== 'md' && p.kind !== 'html');
  if (ex >= 0 && pi === undefined) { ide.fp = ex; }
  else {
    if (pi === undefined) pi = ide.fp; if (pi > ide.panes.length) pi = ide.panes.length;
    const kind = t.kind === 'diff' ? 'diff' : 'edit';
    if (ide.panes[pi] && ide.panes[pi].kind === 'edit' && ide.panes[pi].view) { ide.panes[pi].t.state = ide.panes[pi].view.state; }
    ide.panes[pi] = { kind, t }; ide.fp = pi;
    if (ide.panes.length === 2 && ide.panes[0].t === ide.panes[1].t && ide.panes[0].kind === 'edit' && ide.panes[1].kind === 'edit') ide.panes.splice(1 - pi, 1), ide.fp = 0;
  }
  ideRenderTabs(); ideLayout(line); ideRenderEx(); ideRenderStat(); ideRenderTop(); ideSave();
}
function ideSplit() {
  if (ide.panes.length > 1) { ide.panes.length = 1; ide.fp = 0; ideRenderTabs(); ideLayout(); return; }
  const cur0 = curTab(), other = ide.tabs.slice().reverse().find(x => x !== cur0 && x.kind === 'file');
  if (!other) return toast('Open a second file first, then press Split to see both side by side');
  ideShow(other, 1);
}
function idePreview() {
  const t = curTab(); if (!t || t.kind !== 'file') return; const x = ideExt(t.path), k = ['md', 'markdown'].includes(x) ? 'md' : 'html';
  if (ide.panes.length > 1 && (ide.panes[1].kind === 'md' || ide.panes[1].kind === 'html')) { ide.panes.length = 1; ide.fp = 0; ideLayout(); return; }
  const keep = ide.panes[0]; ide.panes = [keep.kind === 'edit' ? keep : { kind: 'edit', t }, { kind: k, t, of: t }]; ide.panes[0].t = t; ide.fp = 0; ideLayout();
}
function ideWeb(url) { const p = { kind: 'web', url, t: null }; if (ide.panes.length > 1 && ide.panes[1].kind !== 'edit') ide.panes[1] = p; else if (ide.panes.length > 1) ide.panes[1] = p; else ide.panes.push(p); ideLayout(); ideRenderTabs(); }
async function ideClose(t) {
  if (!t) return; if (ideDirty(t) && !await confirmBox('“' + t.name + '” has unsaved changes. Close without saving?', 'Close', true)) return;
  ideDrop(t); ideRenderTabs(); ideLayout(); ideRenderEx(); ideRenderStat(); ideSave();
}
function ideDrop(t) {
  const i = ide.tabs.indexOf(t); if (i < 0) return; LanguageEditor.close(t); ide.tabs.splice(i, 1);
  ide.panes = ide.panes.filter(p => p.t !== t); const rest = ide.tabs.filter(x => !ide.panes.some(p => p.t === x));
  if (!ide.panes.length && ide.tabs.length) ide.panes = [{ kind: ide.tabs[Math.max(0, i - 1)].kind === 'diff' ? 'diff' : 'edit', t: ide.tabs[Math.max(0, i - 1)] }]; ide.fp = Math.min(ide.fp, Math.max(0, ide.panes.length - 1));
}
async function ideWrite(t, reload) {
  if (!t || t.kind !== 'file') return false; const text = tabText(t);
  try { await api('/api/fs_write', { path: t.path, text }); } catch (e) { toast(e.message, 5000); return false; }
  t.saved = text; t.dirty = false; LanguageEditor.schedule(t,true); ideRenderTabs(); ideRenderStat(); ideMarks(t); clearTimeout(ide.gt); ide.gt = setTimeout(ideGitRefresh, 700);
  if (reload && /\/\.jot-plugins\/[^/]+\.js$/.test(t.path)) { const p = Jot.reloadFile(ideBase(t.path), text); toast(p && p.err ? 'Plugin problem: ' + p.err : 'Plugin ' + (p ? p.name : '') + ' reloaded ✓', 4500); }
  return true;
}
function ideChanged(t) {
  t.dirty = true; LanguageEditor.schedule(t); ideRenderTabs(); ideRenderStat();
  clearTimeout(t.cmp); t.cmp = setTimeout(() => { const same = t.state.doc.length === t.saved.length && tabText(t) === t.saved; if (same === t.dirty) { t.dirty = !same; ideRenderTabs(); ideRenderStat(); } }, 350);
  clearTimeout(t.at); if (ide.auto) t.at = setTimeout(() => { if (t.dirty && ide.tabs.includes(t)) ideWrite(t, false); }, 1200);
  clearTimeout(ide.pvT); ide.pvT = setTimeout(ideRefreshPreviews, 300);
}

/* ----- layout: one or two panes ----- */
function ideLayout(line) {
  const host = $('#idEd'); if (!host) return;
  ide.panes.forEach(p => { if (p.view) { p.minimap?.destroy(); p.minimap=null; if (p.t && p.kind === 'edit') p.t.state = p.view.state; p.view.destroy(); p.view = null; } });
  if (!ide.root) { host.innerHTML = ideWelcome(); ideBindWelcome(host); return; }
  if (!ide.panes.length) { host.innerHTML = '<div class="ide-empty"><div class="ide-big">Code</div><p>Open a file from the list on the left, or press <kbd>⌘P</kbd> to jump to any file.</p><p><kbd>⇧⌘F</kbd> search in all files &nbsp; <kbd>⌃`</kbd> terminal &nbsp; <kbd>⌘S</kbd> save &nbsp; <kbd>⌘D</kbd> select next match</p></div>'; ideRenderTop(); return; }
  host.innerHTML = '<div class="ide-panes">' + ide.panes.map((p, i) => '<div class="ide-pane' + (i === ide.fp && ide.panes.length > 1 ? ' fp' : '') + '" data-pi="' + i + '">' + (ide.panes.length > 1 ? '<div class="ide-ph"><span>' + esc(p.kind === 'web' ? p.url : (p.kind === 'md' || p.kind === 'html' ? 'Preview: ' + p.t.name : p.t.name)) + '</span><i class="ide-x" data-px="' + i + '">×</i></div>' : '') + '<div class="ide-pb"></div></div>').join('') + '</div>';
  host.querySelectorAll('.ide-ph .ide-x').forEach(x => x.onclick = e => { e.stopPropagation(); const i = +x.dataset.px; ide.panes.splice(i, 1); ide.fp = 0; ideRenderTabs(); ideLayout(); ideRenderTop(); });
  host.querySelectorAll('.ide-pane').forEach(el => { const i = +el.dataset.pi, p = ide.panes[i], body = el.querySelector('.ide-pb'); p.body = body; el.addEventListener('mousedown', () => { if (ide.fp !== i && (ide.panes[i].kind === 'edit' || ide.panes[i].kind === 'diff')) { ide.fp = i; ideRenderTabs(); ideRenderStat(); ideRenderTop(); host.querySelectorAll('.ide-pane').forEach((e2, j) => e2.classList.toggle('fp', j === i && ide.panes.length > 1)); } });
    if (p.kind === 'edit') { p.view = new CM.EditorView({ state: p.t.state, parent: body }); if (p.t.marks) p.view.dispatch({ effects: CM.setMarks.of(p.t.marks) }); if(store.get('ide-minimap',false)) p.minimap=new IDEMinimap(p); }
    else ideFillPane(p); });
  const p = curPane(); if (p && p.view) { if (line) { const ln = p.view.state.doc.line(Math.min(line, p.view.state.doc.lines)); p.view.dispatch({ selection: { anchor: ln.from, head: ln.to }, scrollIntoView: true }); } p.view.focus(); }
  ideRenderTop();
}
function ideFillPane(p) {
  const b = p.body; if (!b) return;
  if (p.kind === 'diff') { b.innerHTML = '<div class="gdiff">' + ideDiffHtml(p.t.diff) + '</div>'; return; }
  if (p.kind === 'md') { b.innerHTML = '<div class="md ide-md"></div>'; b.firstChild.innerHTML = MD.render(tabText(p.t), { resolve: () => null }); return; }
  if (p.kind === 'html') { let fr = b.querySelector('iframe'); if (!fr) { b.innerHTML = '<iframe class="ide-fr" sandbox="allow-scripts allow-forms allow-modals"></iframe>'; fr = b.firstChild; } updateLiveDocument(fr,tabText(p.t)); return; }
  if (p.kind === 'web') { b.innerHTML = '<div class="webbar"><button class="btn sm" data-w="back">←</button><input class="inl" value="' + esc(p.url) + '"><button class="btn sm" data-w="go">Reload</button><button class="btn sm" data-w="out">Open in browser ↗</button></div><iframe class="ide-fr" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals" src="' + esc(p.url) + '"></iframe>';
    const inp = b.querySelector('input'), fr = b.querySelector('iframe'); b.querySelector('.webbar').onclick = e => { const w = e.target.closest('[data-w]'); if (!w) return; if (w.dataset.w === 'go') { p.url = inp.value.trim(); fr.src = p.url; } else if (w.dataset.w === 'out') window.open(inp.value.trim(), '_blank'); else try { fr.contentWindow.history.back(); } catch (er) {} };
    inp.onkeydown = e => { if (e.key === 'Enter') { p.url = inp.value.trim(); fr.src = p.url; } }; }
}
function ideRefreshPreviews() { ide.panes.forEach(p => { if (p.kind === 'md' || p.kind === 'html') { const t = p.t, ex = ide.panes.find(x => x.t === t && x.kind === 'edit'); if (ex && ex.view) t.state = ex.view.state; ideFillPane(p); } }); }
function ideDiffHtml(d) {
  if (!d || !d.trim()) return '<div class="stu-none" style="padding:20px">No changes.</div>';
  let a = 0, b = 0; return d.split('\n').map(l => { const e = esc(l); let m;
    if (l.startsWith('@@')) { m = /@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(l); if (m) { a = +m[1]; b = +m[2]; } return '<div class="dl dh"><i></i><i></i>' + e + '</div>'; }
    if (l.startsWith('diff ') || l.startsWith('index ') || l.startsWith('--- ') || l.startsWith('+++ ') || l.startsWith('new file') || l.startsWith('deleted file')) return '<div class="dl dm"><i></i><i></i>' + e + '</div>';
    if (l[0] === '+') return '<div class="dl da"><i></i><i>' + (b++) + '</i>' + e + '</div>'; if (l[0] === '-') return '<div class="dl dd"><i>' + (a++) + '</i><i></i>' + e + '</div>';
    return '<div class="dl"><i>' + (l ? a++ : '') + '</i><i>' + (l ? b++ : '') + '</i>' + e + '</div>'; }).join('');
}

/* ----- CodeMirror hooks ----- */
CM.hooks.update = u => {
  const p = ide.panes.find(x => x.view === u.view);
  if (!p) { if (typeof studio !== 'undefined' && studio.view === u.view && u.docChanged) { studio.drafts[studio.file] = u.state.doc.toString(); studio.state = u.state; } return; }
  p.t.state = u.state; if (u.docChanged) { ideChanged(p.t); p.minimap?.draw(); } if (u.selectionSet || u.docChanged) ideRenderStat();
  if (u.transactions.some(tr => tr.effects.length)) { clearTimeout(ide.prT); ide.prT = setTimeout(ideProblemsUpdate, 250); }
};
CM.hooks.focus = v => { const i = ide.panes.findIndex(x => x.view === v); if (i >= 0 && i !== ide.fp) { ide.fp = i; ideRenderTabs(); ideRenderStat(); ideRenderTop(); document.querySelectorAll('.ide-pane').forEach((e2, j) => e2.classList.toggle('fp', j === i && ide.panes.length > 1)); } };
CM.hooks.save = v => { const t = tabOfView(v); if (t) ideWrite(t, true); else if (typeof studio !== 'undefined' && studio.view === v && studio.save) studio.save(); };
CM.hooks.lint = (ext, text) => api('/api/lint', { ext, text }).then(r => r.diags).catch(() => []);
CM.hooks.words = () => { const out = []; ide.tabs.forEach(t => { if (t.kind === 'file' && t.state && t.state.doc.length < 200000) (t.state.doc.toString().match(/[A-Za-z_$][\w$]{3,}/g) || []).slice(0, 2000).forEach(w => out.push(w)); }); return out; };
CM.hooks.rename = v => LanguageEditor.session(tabOfView(v))?.capabilities.renameProvider ? openLanguageWorkspace('rename') : ideRenameSymbol(v);
CM.hooks.symbols = v => LanguageEditor.session(tabOfView(v))?.capabilities.documentSymbolProvider ? openLanguageWorkspace('outline') : ideSymbols(v);

/* ----- status bar + problems ----- */
function ideRenderStat() {
  const s = $('#idStat'); if (!s) return; const p = curPane(), t = curTab(); let pos = '', pr = '';
  if (p && p.view) { const st = p.view.state, m = st.selection.main, ln = st.doc.lineAt(m.head); pos = 'Ln ' + ln.number + ', Col ' + (m.head - ln.from + 1) + (st.selection.ranges.length > 1 ? ' · ' + st.selection.ranges.length + ' cursors' : '') + (m.empty ? '' : ' (' + Math.abs(m.to - m.from) + ' selected)'); }
  const pc = ideProblemCount();
  pr = '<a class="ide-pr" id="idPr" title="Show problems">✕ ' + pc.e + ' &nbsp;⚠ ' + pc.w + '</a>';
  const g = ide.gst && ide.gst.repo ? '<a class="ide-br" id="idBr" title="Git">⎇ ' + esc(ide.gst.branch || 'HEAD') + (ide.gst.ahead ? ' ↑' + ide.gst.ahead : '') + (ide.gst.behind ? ' ↓' + ide.gst.behind : '') + '</a>' : '';
  s.innerHTML = '<span>' + (t && t.kind === 'file' ? (ideDirty(t) ? '● Unsaved' : '✓ Saved') : '') + '</span>' + g + pr + '<span class="sp"></span><label class="ide-au"><input type="checkbox" id="idAu"' + (ide.auto ? ' checked' : '') + '> Auto-save</label><span>' + pos + '</span><span>' + (t && t.kind === 'file' ? (CM.hasLang(ideExt(t.path)) ? ideExt(t.path).toUpperCase() : 'Plain text') : '') + '</span><span>UTF-8</span>';
  const a = s.querySelector('#idAu'); if (a) a.onchange = () => { ide.auto = a.checked; ideSave(); };
  s.querySelector('#idPr').onclick = () => { ide.termOn = true; ide.bottom = 'prob'; ideSave(); ideRenderBottom(); };
  const b = s.querySelector('#idBr'); if (b) b.onclick = () => ideMode('git');
}
function ideAllDiags() { const out = []; ide.panes.forEach(p => { if (p.kind === 'edit' && p.view) { CM.diagnostics(p.view.state).forEach(d => out.push(Object.assign({ t: p.t }, d))); out.push(...LanguageEditor.diagnostics(p)); } }); return out; }
function ideProblemCount() { const d = ideAllDiags(); return { e: d.filter(x => x.sev === 'error').length, w: d.filter(x => x.sev !== 'error').length }; }
function ideProblemsUpdate() { ideRenderStat(); if (ide.termOn && ide.bottom === 'prob') ideRenderBottom(); }
function ideRenderProblems(el) {
  const d = ideAllDiags(); el.innerHTML = d.length ? d.map((x, i) => '<div class="prow" data-i="' + i + '"><i class="pi pi-' + (x.sev === 'error' ? 'e' : 'w') + '">' + (x.sev === 'error' ? '✕' : '⚠') + '</i><span>' + esc(x.msg) + '</span><small>' + esc(x.t.name) + ' [' + x.line + ':' + x.col + ']</small></div>').join('') : '<div class="stu-none" style="padding:14px;color:#8b919b">No problems found in the open files.</div>';
  el.onclick = e => { const r = e.target.closest('.prow'); if (!r) return; const x = d[+r.dataset.i]; ideShow(x.t, undefined, x.line); };
}

/* ----- welcome ----- */
function ideWelcome() {
  return '<div class="ide-empty"><div class="ide-big">Code</div><p>A code editor, Git and terminal inside highhxapp. Open any folder on your Mac.</p><p><button class="btn pri" id="idwOpen">Open a folder</button></p>' +
    '<div class="idq" style="justify-content:center"><button class="btn sm" data-r="plug">Plugins folder</button><button class="btn sm" data-r="notes">Notes folder</button><button class="btn sm" data-r="home">Home</button></div>' +
    ((ide.recent || []).length ? '<div class="ide-rec"><small>Recent</small>' + ide.recent.map(r => '<a data-rr="' + esc(r) + '">' + esc(r) + '</a>').join('') + '</div>' : '') + '</div>';
}
function ideBindWelcome(h) {
  const b = h.querySelector('#idwOpen'); if (b) b.onclick = ideOpenFolder;
  h.querySelectorAll('[data-r]').forEach(x => x.onclick = async () => { try { const r = x.dataset.r; if (r === 'plug') { const pl = await api('/api/plugins'); openIde({ root: pl.dir }); } else if (r === 'notes') openIde({ root: D.root }); else openIde({ root: (await api('/api/fs_ls', { path: '~' })).path }); } catch (e) { toast(e.message); } });
  h.querySelectorAll('[data-rr]').forEach(x => x.onclick = () => openIde({ root: x.dataset.rr }));
}

/* ----- quick open + symbols ----- */
function idePicker(ph, load, pick) {
  const o = overlay('idq', '<input class="inl" id="idqi" placeholder="' + esc(ph) + '" style="width:100%;height:34px"><div class="idql" id="idql"></div>', 'idqd'); const i = o.querySelector('input'), L = o.querySelector('#idql'); let res = [], sel = 0, tm = 0;
  const draw = () => { L.innerHTML = res.map((r, n) => '<div class="stu-row' + (n === sel ? ' on' : '') + '" data-n="' + n + '"><span class="stu-nm">' + esc(r.a) + ' <small style="color:var(--mute)">' + esc(r.b || '') + '</small></span></div>').join('') || '<div class="stu-none">Nothing found</div>'; const e = L.querySelector('.on'); if (e) e.scrollIntoView({ block: 'nearest' }); };
  const run = async () => { try { res = await load(i.value); } catch (e) { res = []; } sel = 0; draw(); };
  const go = n => { if (res[n]) { o.close(); pick(res[n]); } };
  i.oninput = () => { clearTimeout(tm); tm = setTimeout(run, 80); };
  i.onkeydown = e => { if (e.key === 'ArrowDown') { sel = Math.min(res.length - 1, sel + 1); draw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); } else if (e.key === 'Enter') go(sel); else if (e.key === 'Escape') o.close(); };
  L.onclick = e => { const r = e.target.closest('[data-n]'); if (r) go(+r.dataset.n); }; run(); i.focus();
}
function ideQuick() { idePicker('Go to file…', async q => (await api('/api/fs_find', { root: ide.root, q })).files.map(f => ({ a: ideBase(f), b: ideDir(f) === '.' ? '' : ideDir(f), f })), r => ideOpenFile(idePath(ide.root, r.f))); }
const SYM = [[/^\s*(?:async\s+)?(def|class)\s+([A-Za-z_]\w*)/, 2], [/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|class|interface|type|enum)\s+([\w$]+)/, 1], [/^\s*(?:export\s+)?(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:\([^)]*\)\s*=>|function|[\w$]+\s*=>)/, 1], [/^func\s+(?:\([^)]*\)\s*)?(\w+)/, 1], [/^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:fn|struct|enum|trait|impl|mod)\s+(\w+)/, 1], [/^\s*(?:(?:public|private|protected|static|final|abstract|override|suspend|inline)\s+)*(?:class|interface|enum|struct|fun|func|object)\s+(\w+)/, 1], [/^(#{1,6})\s+(.+)/, 2], [/^\s*(?:function\s+)?([\w-]+)\s*\(\)\s*\{/, 1]];
function ideSymbols(v) {
  const t = tabOfView(v) || curTab(); if (!t || t.kind !== 'file') return; const doc = t.state.doc, items = [];
  for (let i = 1; i <= doc.lines; i++) { const tx = doc.line(i).text; for (const [re, g] of SYM) { const m = re.exec(tx); if (m) { items.push({ a: m[g], b: 'line ' + i, l: i }); break; } } }
  idePicker('Go to symbol in ' + t.name + '…', async q => items.filter(x => !q || x.a.toLowerCase().includes(q.toLowerCase())).slice(0, 80), r => ideShow(t, undefined, r.l));
}

/* ═════════ Search + replace in files ═════════ */
function ideSearchHtml() {
  const o = ide.so; return '<div class="ide-sq"><input id="idSq" class="inl" placeholder="Search in files" value="' + esc(ide.sq || '') + '"><div class="ide-so"><button data-o="case" class="' + (o.case ? 'on' : '') + '" title="Match case">Aa</button><button data-o="word" class="' + (o.word ? 'on' : '') + '" title="Whole word">W</button><button data-o="re" class="' + (o.re ? 'on' : '') + '" title="Regular expression">.*</button></div><input id="idSrep" class="inl" placeholder="Replace with…" value="' + esc(ide.srep || '') + '"><button class="btn sm" id="idSall" style="width:100%;margin-top:6px">Replace all</button></div><div class="ide-sres" id="idSres">' + (ide.sres || '') + '</div>';
}
function ideBindSearch(ex) {
  const i = ex.querySelector('#idSq'), R = ex.querySelector('#idSres'), rp = ex.querySelector('#idSrep'); let tm = 0;
  const opts = () => Object.assign({ root: ide.root, q: i.value }, ide.so);
  const run = async () => { ide.sq = i.value; if (!i.value) { ide.sres = ''; R.innerHTML = ''; return; } R.innerHTML = '<div class="stu-none">Searching…</div>';
    try { const r = await api('/api/fs_grep', opts()), h = r.hits, g = {}; h.forEach(x => (g[x.f] = g[x.f] || []).push(x)); ide.hitFiles = Object.keys(g).length;
      ide.sres = '<div class="ide-sum">' + h.length + (r.more ? '+' : '') + ' results in ' + Object.keys(g).length + ' files</div>' + (Object.keys(g).map(f => '<div class="ide-sf">' + esc(f) + ' <small>' + g[f].length + '</small></div>' + g[f].map(x => '<div class="ide-sh" data-f="' + esc(f) + '" data-l="' + x.l + '"><i>' + x.l + '</i>' + esc(x.t) + '</div>').join('')).join('') || '<div class="stu-none">No results</div>'); } catch (e) { ide.sres = '<div class="stu-none">' + esc(e.message) + '</div>'; }
    R.innerHTML = ide.sres; };
  i.oninput = () => { clearTimeout(tm); tm = setTimeout(run, 250); }; rp.oninput = () => { ide.srep = rp.value; };
  ex.querySelectorAll('.ide-so button').forEach(b => b.onclick = () => { ide.so[b.dataset.o] = !ide.so[b.dataset.o]; b.classList.toggle('on'); run(); });
  R.onclick = e => { const h = e.target.closest('.ide-sh'); if (h) ideOpenFile(idePath(ide.root, h.dataset.f), +h.dataset.l); };
  ex.querySelector('#idSall').onclick = async () => { if (!i.value) return toast('Type what to search for first'); await ideReplaceAll(opts(), rp.value); run(); };
  if (i.value && !ide.sres) run();
}
async function ideReplaceAll(o, rep) {
  let r; try { r = await api('/api/fs_grep', o); } catch (e) { return toast(e.message); }
  const files = new Set(r.hits.map(h => h.f)).size; if (!r.hits.length) return toast('Nothing to replace');
  const dirty = ide.tabs.filter(t => t.kind === 'file' && t.dirty); if (dirty.length && !await confirmBox('Some open files have unsaved changes (' + dirty.map(t => t.name).join(', ') + '). Save them first, then replace.', 'Save all & continue')) return; for (const t of dirty) await ideWrite(t, false);
  if (!await confirmBox('Replace “' + o.q + '” with “' + rep + '” in ' + files + (r.more ? '+' : '') + ' file' + (files > 1 ? 's' : '') + '? (Files change on disk. Git can undo this.)', 'Replace all', true)) return;
  let res; try { res = await api('/api/fs_replace', Object.assign({}, o, { r: rep })); } catch (e) { return toast(e.message, 5000); }
  toast('Replaced ' + res.count + ' in ' + res.files + ' file' + (res.files > 1 ? 's' : '')); await ideReloadOpen(); ideGitRefresh();
}
async function ideReloadOpen() {
  for (const t of ide.tabs.filter(x => x.kind === 'file' && !x.dirty)) { try { const r = await api('/api/fs_read', { path: t.path }); if (r.text !== t.saved) { t.saved = r.text; t.state = ideNewState(r.text, t.path); } } catch (e) {} }
  ideLayout();
}
async function ideRenameSymbol(v) {
  const t = tabOfView(v); if (!t) return; const st = v.state, rg = st.wordAt(st.selection.main.head); const old = rg ? st.sliceDoc(rg.from, rg.to) : ''; if (!old) return toast('Put the cursor on a name first');
  const nn = await promptBox('Rename “' + old + '” everywhere to', old, 'Rename'); if (!nn || nn === old) return;
  const o = { root: ide.root, q: old, case: true, word: true, re: false };
  let r; try { r = await api('/api/fs_grep', o); } catch (e) { return toast(e.message); }
  const files = new Set(r.hits.map(h => h.f)).size;
  for (const x of ide.tabs.filter(x => x.kind === 'file' && x.dirty)) await ideWrite(x, false);
  if (!await confirmBox('Rename “' + old + '” to “' + nn + '” in ' + r.hits.length + (r.more ? '+' : '') + ' places across ' + files + ' file' + (files > 1 ? 's' : '') + '? This is a text rename: it changes every whole-word match, even for different things with the same name.', 'Rename', true)) return;
  try { const res = await api('/api/fs_replace', Object.assign({}, o, { r: nn })); toast('Renamed ' + res.count + ' in ' + res.files + ' files'); } catch (e) { return toast(e.message, 5000); }
  await ideReloadOpen(); ideGitRefresh();
}

/* ═════════ Git ═════════ */
async function ideGitRefresh() {
  if (!ide.root) return; let g;
  try { g = await api('/api/git_status', { root: ide.root }); } catch (e) { ide.gst = { repo: false, err: e.message }; ideAfterGit(); return; }
  if (g.repo) { g.map = {}; g.dirs = new Set(); g.files.forEach(f => { g.map[f.p] = f; let d = f.p; while (d.includes('/')) { d = d.slice(0, d.lastIndexOf('/')); g.dirs.add(d); } }); }
  ide.gst = g; ideAfterGit();
}
function ideAfterGit() { ideRenderStat(); if (ide.mode === 'git') ideRenderGit(); else if (ide.mode === 'files') { const t = $('#idTree'); if (t) { const sc = t.scrollTop; t.innerHTML = ideTreeHtml(ide.root, 0); ideBindTree($('#idEx')); t.scrollTop = sc; } } const h = $('.ide-eh [data-m="git"]'); if (h) h.innerHTML = 'Git' + (ide.gst && ide.gst.repo && ide.gst.files.length ? ' <span class="ide-badge">' + ide.gst.files.length + '</span>' : ''); }
async function ideMarks(t) {
  if (!t || t.kind !== 'file' || !ide.gst || !ide.gst.repo) return; try { const r = await api('/api/git_hunks', { root: ide.root, path: t.path }); t.marks = r.marks; const p = ide.panes.find(x => x.t === t && x.view); if (p) p.view.dispatch({ effects: CM.setMarks.of(r.marks) }); } catch (e) {}
}
const GLBL = { M: 'Modified', A: 'Added', D: 'Deleted', R: 'Renamed', '?': 'New', U: 'Conflict', C: 'Copied', T: 'Changed' };

/* ----- Git: connect GitHub, publish, remotes, identity, clone ----- */
function ideGitChoose() {
  return new Promise(res => {
    const o = overlay('gf', '<h3 style="margin:0 0 8px">Where should this go?</h3><p class="hint" style="margin:0 0 12px">This project isn’t connected to GitHub (or another server) yet.</p><button class="btn pri" data-c="pub" style="width:100%;margin-bottom:8px">Publish to GitHub (new repository)</button><button class="btn" data-c="rem" style="width:100%;margin-bottom:8px">I already have an address</button><button class="btn" data-c="" style="width:100%">Cancel</button>');
    const done = v => { o.remove(); res(v); }; o.close = () => done('');
    o.onclick = e => { const b = e.target.closest('button[data-c]'); if (b) done(b.dataset.c); };
  });
}
function ideGitForm(title, body, cta) {
  return new Promise(res => {
    const o = overlay('gf', '<h3 style="margin:0 0 10px">' + esc(title) + '</h3>' + body + '<div class="btns" style="margin-top:14px"><button class="btn" data-a="0">Cancel</button><button class="btn pri" data-a="1">' + esc(cta) + '</button></div>');
    const get = () => { const v = {}; o.querySelectorAll('[data-f]').forEach(i => v[i.dataset.f] = i.type === 'checkbox' ? i.checked : i.type === 'radio' ? (i.checked ? i.value : v[i.dataset.f]) : i.value.trim()); return v; };
    const done = v => { o.remove(); res(v); }; o.close = () => done(null);
    o.onclick = e => { const b = e.target.closest('button[data-a]'); if (b) done(b.dataset.a === '1' ? get() : null); };
    o.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); done(get()); } e.stopPropagation(); };
    const f = o.querySelector('input'); if (f) { f.focus(); f.select && f.select(); }
  });
}
async function ideGitIdentity() {
  let cur = {}; try { cur = await api('/api/git_ident', { root: ide.root }); } catch (e) {}
  const v = await ideGitForm('Who are you?', '<p class="hint" style="margin:0 0 8px">Git stamps every commit with a name and email. This stays on your Mac until you push.</p><input class="inl" data-f="name" placeholder="Your name" value="' + esc(cur.name || '') + '" style="width:100%;height:30px;margin-bottom:8px"><input class="inl" data-f="email" placeholder="you@example.com" value="' + esc(cur.email || '') + '" style="width:100%;height:30px">', 'Save');
  if (!v) return false;
  try { await api('/api/git_ident', { root: ide.root, set: true, name: v.name, email: v.email }); toast('Saved'); return true; } catch (e) { toast(e.message, 5000); return false; }
}
async function ideGitToken() {
  const v = await ideGitForm('Connect GitHub', '<p class="hint" style="margin:0 0 8px">highhxapp needs a token to push for you. On GitHub: Settings → Developer settings → Personal access tokens → <b>Generate new token (classic)</b>, tick <b>repo</b>, copy it here. It is stored only on this Mac.</p><input class="inl" data-f="t" type="password" placeholder="ghp_…" style="width:100%;height:30px">', 'Connect');
  if (!v || !v.t) return false;
  try { await api('/api/integrations', { gh: { token: v.t } }); toast('GitHub connected'); await ideGitRefresh(); return true; } catch (e) { toast(e.message, 5000); return false; }
}
async function ideGitRemote() {
  const g = ide.gst, cur = (g && g.remotes && g.remotes.origin) || '';
  const v = await ideGitForm('Remote address', '<p class="hint" style="margin:0 0 8px">Where this project is stored online, for example <code>https://github.com/you/project.git</code></p><input class="inl" data-f="url" placeholder="https://github.com/you/project.git" value="' + esc(cur) + '" style="width:100%;height:30px">', 'Save');
  if (!v || !v.url) return false;
  try { await api('/api/git_do', { root: ide.root, op: 'remote_set', name: 'origin', url: v.url }); toast('Remote saved'); await ideGitRefresh(); return true; } catch (e) { toast(e.message, 6000); return false; }
}
async function ideGitPublish() {
  if (!ide.gst || !ide.gst.gh) { if (!await ideGitToken()) return false; }
  const base = ide.root.split('/').filter(Boolean).pop() || 'project';
  const v = await ideGitForm('Publish to GitHub', '<input class="inl" data-f="name" value="' + esc(base.replace(/[^\w.-]/g, '-')) + '" style="width:100%;height:30px;margin-bottom:10px"><label class="srow"><input type="radio" name="gvis" value="1" data-f="vis" checked> Private (only you)</label><label class="srow"><input type="radio" name="gvis" value="0" data-f="vis"> Public (anyone can see it)</label>', 'Create & push');
  if (!v) return false;
  try { const r = await api('/api/git_publish', { root: ide.root, name: v.name, private: v.vis !== '0' }); toast('Published: ' + r.url, 7000); await ideGitRefresh(); return true; }
  catch (e) { if (e.message === 'NEEDS_TOKEN') return ideGitToken(); toast(e.message, 8000); await ideGitRefresh(); return false; }
}
async function ideGitClone() {
  const v = await ideGitForm('Clone a repository', '<input class="inl" data-f="url" placeholder="https://github.com/you/project.git" style="width:100%;height:30px;margin-bottom:8px"><input class="inl" data-f="parent" placeholder="Put it in this folder" value="~/Documents" style="width:100%;height:30px">', 'Clone');
  if (!v || !v.url) return;
  toast('Cloning…', 3000);
  try { const r = await api('/api/git_clone', { url: v.url, parent: v.parent || '~' }); toast('Cloned'); openIde({ root: r.path }); } catch (e) { toast(e.message, 8000); }
}
function ideRenderGit() {
  const el = $('#idGit'); if (!el) return; const g = ide.gst;
  if (!g) { el.innerHTML = '<div class="stu-none">Loading…</div>'; return; }
  if (!g.repo) { el.innerHTML = '<div class="ide-gnone"><p>' + (g.err ? esc(g.err) : 'This folder is not a Git project yet.') + '</p>' + (g.err ? '' : '<button class="btn pri" id="gInit">Start tracking with Git</button> <button class="btn" id="gClone">Clone a repository</button>') + '</div>'; const cb = el.querySelector('#gClone'); if (cb) cb.onclick = ideGitClone; const b = el.querySelector('#gInit'); if (b) b.onclick = async () => { try { await api('/api/git_init', { root: ide.root }); } catch (e) { return toast(e.message); } ideGitRefresh(); }; return; }
  const staged = g.files.filter(f => f.x !== ' ' && f.x !== '?'), work = g.files.filter(f => f.y !== ' ' || f.x === '?');
  const row = (f, st) => { const c = st ? f.x : (f.x === '?' ? '?' : f.y); return '<div class="grow" data-p="' + esc(f.p) + '" data-s="' + (st ? 1 : 0) + '" data-u="' + (f.x === '?' ? 1 : 0) + '"><i class="gb gb-' + c + '">' + (c === '?' ? 'U' : c) + '</i><span class="gn" title="' + esc(f.p) + '">' + esc(ideBase(f.p)) + ' <small>' + esc(ideDir(f.p) === '/' || !f.p.includes('/') ? '' : ideDir(f.p)) + '</small></span><span class="gact">' + (st ? '<button data-a="unstage" title="Unstage">−</button>' : '<button data-a="discard" title="Discard changes">↶</button><button data-a="stage" title="Stage">＋</button>') + '</span></div>'; };
  el.innerHTML = '<div class="gbar"><button class="btn sm" id="gBr">⎇ ' + esc(g.branch || 'HEAD') + ' ▾</button><span class="sp"></span><button class="btn sm" id="gPull" title="Pull">↓' + (g.behind || '') + '</button><button class="btn sm" id="gPush" title="Push">↑' + (g.ahead || '') + '</button><button class="btn sm" id="gRef" title="Fetch">↻</button><button class="btn sm" id="gMore" title="More">⋯</button></div>' +
    (Object.keys(g.remotes || {}).length ? '' : '<div class="gremote">Not online yet. <a id="gPub">Publish to GitHub</a> · <a id="gAddRem">Add remote</a></div>') +
    '<textarea id="idCm" class="inl gmsg" placeholder="Commit message (⌘↵ to commit)" rows="3"></textarea><div class="gbtns"><button class="btn pri" id="gCommit">Commit' + (staged.length ? ' ' + staged.length : '') + '</button><button class="btn" id="gCommitPush">Commit &amp; push</button></div>' +
    (staged.length ? '<div class="gh">Staged <small>' + staged.length + '</small><span class="sp"></span><button data-a="unstage_all" title="Unstage all">−</button></div>' + staged.map(f => row(f, true)).join('') : '') +
    '<div class="gh">Changes <small>' + work.length + '</small><span class="sp"></span>' + (work.length ? '<button data-a="stage_all" title="Stage all">＋</button>' : '') + '</div>' + (work.map(f => row(f, false)).join('') || '<div class="stu-none">Everything is committed. ✓</div>') +
    '<div class="gh" id="gLogH">Recent commits <span class="sp"></span><span>▸</span></div><div id="gLog"></div>';
  const msg = el.querySelector('#idCm'); msg.value = ide.gmsg || ''; msg.oninput = () => { ide.gmsg = msg.value; };
  const run = async (body, ok, retried) => {
    try { const r = await api('/api/git_do', Object.assign({ root: ide.root }, body)); if (ok) toast(ok + (r.out ? ': ' + r.out.split('\n').pop() : '')); }
    catch (e) {
      if (e.message === 'NEEDS_IDENTITY' && !retried) { if (await ideGitIdentity()) return run(body, ok, true); return false; }
      if (e.message === 'NO_REMOTE') { const c = await ideGitChoose(); if (c === 'pub') { if (await ideGitPublish()) return true; } else if (c === 'rem') { if (await ideGitRemote() && !retried) return run(body, ok, true); } return false; }
      toast(e.message === 'NEEDS_IDENTITY' ? 'Git still doesn’t know who you are.' : e.message, 7000); if (/GitHub did not let highhxapp in/.test(e.message)) { if (await ideGitToken() && !retried) return run(body, ok, true); } return false;
    }
    await ideGitRefresh(); ide.tabs.filter(t => t.kind === 'file').forEach(ideMarks); return true; };
  const commit = async push => { const m = msg.value.trim(); if (!m) return toast('Write a commit message first'); const dirty = ide.tabs.filter(t => t.kind === 'file' && t.dirty); for (const t of dirty) await ideWrite(t, false);
    let all = false; if (!staged.length) { if (!work.length) return toast('Nothing to commit'); if (!await confirmBox('Nothing is staged. Commit all ' + work.length + ' changed files?', 'Commit all')) return; all = true; if (work.some(f => f.x === '?')) await run({ op: 'stage_all' }); }
    if (await run({ op: 'commit', msg: m, all }, 'Committed')) { ide.gmsg = ''; if (push) await run({ op: 'push' }, 'Pushed'); } };
  msg.onkeydown = e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); commit(false); } e.stopPropagation(); };
  el.querySelector('#gCommit').onclick = () => commit(false); el.querySelector('#gCommitPush').onclick = () => commit(true);
  const pb = el.querySelector('#gPub'); if (pb) pb.onclick = ideGitPublish; const ar = el.querySelector('#gAddRem'); if (ar) ar.onclick = ideGitRemote;
  el.querySelector('#gMore').onclick = e => { const r = e.target.getBoundingClientRect(), rm = Object.keys(g.remotes || {}).length;
    menu(r.left - 150, r.bottom + 4, [{ label: 'Repository tools…', run: () => openGitWorkspace() }, { label: 'GitHub requests and issues…', run: () => openGitHubWorkspace() }, '-', { label: 'Sync (pull, then push)', run: () => run({ op: 'sync' }, 'Synced') }, { label: 'Pull and rebase', run: async () => { if (await confirmBox('Pull and rebase local commits onto the upstream branch?', 'Rebase', true)) run({ op: 'pull', rebase: true, confirmed: true }, 'Pulled'); } }, { label: 'Fetch', run: () => run({ op: 'fetch' }, 'Fetched') }, '-',
      { label: 'Stash my changes', run: () => run({ op: 'stash' }, 'Stashed') }, { label: 'Bring back stash' + (g.stashes ? ' (' + g.stashes + ')' : ''), run: () => run({ op: 'stash_pop' }, 'Restored') }, '-',
      { label: 'Undo last commit (keep changes)', run: async () => { if (await confirmBox('Undo your last commit? Your changes stay in your files.', 'Undo')) run({ op: 'undo_commit', confirmed: true }, 'Undone'); } },
      { label: 'Change last commit message…', run: async () => { const m = await promptBox('New message for the last commit', '', 'Save'); if (m && await confirmBox('Rewrite the last commit with the new message?', 'Amend', true)) run({ op: 'amend', msg: m, confirmed: true }, 'Updated'); } }, '-',
      { label: rm ? 'Change remote address…' : 'Add remote address…', run: ideGitRemote }, { label: 'Publish to GitHub…', run: ideGitPublish }, { label: g.gh ? 'GitHub token…' : 'Connect GitHub…', run: ideGitToken }, { label: 'Your name & email…', run: ideGitIdentity }, '-',
      { label: 'Delete a branch…', run: async () => { let b = []; try { b = (await api('/api/git_branches', { root: ide.root })).branches.filter(x => x !== g.branch); } catch (er) { return toast(er.message); } if (!b.length) return toast('No other branches'); const x = await promptBox('Branch to delete (' + b.join(', ') + ')', b[0], 'Delete'); if (x && await confirmBox('Delete the local branch “' + x + '”? Unmerged commits may become unreachable.', 'Delete branch', true)) run({ op: 'branch_delete', branch: x, force: true, confirmed: true }, 'Deleted'); } },
      { label: 'Clone another repository…', run: ideGitClone }]); };
  el.querySelector('#gPush').onclick = () => run({ op: 'push' }, 'Pushed'); el.querySelector('#gPull').onclick = () => run({ op: 'pull' }, 'Pulled'); el.querySelector('#gRef').onclick = () => run({ op: 'fetch' }, 'Fetched');
  el.querySelector('#gBr').onclick = async e => { let b = []; try { b = (await api('/api/git_branches', { root: ide.root })).branches; } catch (er) { return toast(er.message); } const r = e.target.getBoundingClientRect();
    menu(r.left, r.bottom + 4, [...b.map(x => ({ label: x, on: x === g.branch, run: () => { if (x !== g.branch) run({ op: 'checkout', branch: x }, 'Switched to ' + x).then(ideReloadOpen); } })), '-', { label: 'New branch…', run: async () => { const n = await promptBox('New branch name', '', 'Create'); if (n) run({ op: 'branch_new', branch: n }, 'Created ' + n); } }]); };
  el.oncontextmenu = event => {
    const row = event.target.closest('.grow');
    if (!row) return;
    event.preventDefault();
    menu(event.clientX, event.clientY, [
      { label: 'Compare side by side', run: () => gitPairDialog(row.dataset.p, row.dataset.s === '1') },
      { label: 'File history', run: () => openGitWorkspace('history', row.dataset.p) },
      { label: 'Blame working copy', run: () => openGitWorkspace('blame', row.dataset.p) },
    ]);
  };
  el.onclick = async e => { const b = e.target.closest('button[data-a]'), r = e.target.closest('.grow');
    if (b && !r) return run({ op: b.dataset.a }); if (b && r) { e.stopPropagation(); const p = r.dataset.p, a = b.dataset.a; if (a === 'discard') { if (!await confirmBox('Throw away your changes to “' + ideBase(p) + '”? This cannot be undone.', 'Discard', true)) return; if (await run({ op: 'discard', paths: [p], confirmed: true })) ideReloadOpen(); return; } return run({ op: a, paths: [p] }); }
    if (r) ideOpenDiff(r.dataset.p, r.dataset.s === '1', r.dataset.u === '1');
    if (e.target.closest('#gLogH')) { const L = el.querySelector('#gLog'); if (L.innerHTML) { L.innerHTML = ''; return; } try { const l = (await api('/api/git_log', { root: ide.root })).log; L.innerHTML = l.map(x => '<div class="glog"><b>' + esc(x[3]) + '</b><small>' + esc(x[0]) + ' · ' + esc(x[1]) + ' · ' + esc(x[2]) + '</small></div>').join(''); } catch (er) { toast(er.message); } } };
  el.ondblclick = e => { const r = e.target.closest('.grow'); if (r && r.dataset.u !== undefined) ideOpenFile(idePath(ide.gst.top, r.dataset.p)); };
}
async function ideOpenDiff(p, staged, untracked) {
  let r; try { r = await api('/api/git_diff', { root: ide.root, path: p, staged, untracked }); } catch (e) { return toast(e.message); }
  const key = 'git-diff:' + (staged ? 's:' : 'w:') + p; let t = ide.tabs.find(x => x.path === key);
  if (!t) { t = { kind: 'diff', path: key, name: ideBase(p) + (staged ? ' (staged)' : ' (changes)'), diff: r.diff, dirty: false }; ide.tabs.push(t); } else t.diff = r.diff;
  ideShow(t);
}

/* ═════════ Run menu + tasks ═════════ */
async function ideLoadTasks() { try { ide.tasks = (await api('/api/proj_tasks', { root: ide.root })).tasks; } catch (e) { ide.tasks = []; } }
function ideFileCmd(t) {
  if (!t || t.kind !== 'file') return ''; const ex = ideExt(t.path); let cmd = IDE_RUN[ex];
  if (['c', 'cpp', 'cc'].includes(ex)) return (ex === 'c' ? 'cc ' : 'c++ ') + shq(t.path) + ' -o /tmp/jot_run && /tmp/jot_run'; if (ex === 'rs') return 'rustc ' + shq(t.path) + ' -o /tmp/jot_run && /tmp/jot_run'; return cmd ? cmd + ' ' + shq(t.path) : '';
}
async function ideRunMenu(e) {
  await ideLoadTasks(); const t = curTab(), fc = ideFileCmd(t), r = e.target.getBoundingClientRect(), items = [];
  if (t && t.kind === 'file') items.push(fc ? { label: 'Run ' + t.name, hint: 'F5', run: () => ideRunFile() } : { label: 'No runner for ' + t.name, run: () => {} });
  if (['html', 'htm'].includes(t && ideExt(t.path))) items.push({ label: 'Preview ' + t.name, run: idePreview });
  if (ide.tasks.length) { items.push('-'); items.push({ head: 'Project' }); ide.tasks.forEach(k => items.push({ label: k.label, hint: k.sub || '', run: () => ideRunCmd(k.cmd, ide.root) })); }
  items.push('-', { label: 'Open a web preview…', run: async () => { const u = await promptBox('Address of your running app', 'http://localhost:3000', 'Open'); if (u) ideWeb(/^https?:/.test(u) ? u : 'http://' + u); } });
  menu(r.left, r.bottom + 4, items);
}
async function ideRunFile() {
  const t = curTab(); if (!t || t.kind !== 'file') return toast('Open a file first'); const cmd = ideFileCmd(t); if (!cmd) return toast('Don’t know how to run .' + (ideExt(t.path) || 'this') + ' files. Use the terminal.');
  if (t.dirty && !await ideWrite(t, true)) return; ideRunCmd('cd ' + shq(ideDir(t.path)) + ' && ' + cmd, null);
}
async function ideRunCmd(cmd, cwd) {
  if (!ide.termOn) { ide.termOn = true; ideSave(); } ide.bottom = 'term'; ideRenderBottom(); if (!ide.terms.length) await ideNewTerm();
  const T = ide.terms[ide.term]; if (T) T.send((cwd ? 'cd ' + shq(cwd) + ' && ' : '') + 'clear && ' + cmd + '\r');
}

/* ═════════ Terminal ═════════ */
const ANSI16 = ['#2b2f36', '#ff6b6b', '#5fd38d', '#f5c451', '#6ea8ff', '#d28bff', '#4fd1d9', '#d7dae0', '#6b7280', '#ff8f8f', '#86e8ad', '#ffd978', '#93bdff', '#e2adff', '#7ee6ee', '#ffffff'];
function ansi256(n) { if (n < 16) return ANSI16[n]; if (n >= 232) { const g = 8 + (n - 232) * 10; return 'rgb(' + g + ',' + g + ',' + g + ')'; } n -= 16; const c = x => x ? 55 + x * 40 : 0; return 'rgb(' + c(Math.floor(n / 36)) + ',' + c(Math.floor(n / 6) % 6) + ',' + c(n % 6) + ')'; }
function ideTermClass(id, pane) {
  const T = { id, pos: 0, lines: [[]], r: 0, c: 0, st: { f: '', b: '', k: 0 }, cols: 100, rows: 24, dead: false, q: '', busy: false, esc: '', pane, stick: true };
  const put = ch => { if (T.c >= T.cols) { T.r++; T.c = 0; } while (T.lines.length <= T.r) T.lines.push([]); const L = T.lines[T.r]; while (L.length < T.c) L.push({ ch: ' ', f: '', b: '', k: 0 }); L[T.c] = { ch, f: T.st.f, b: T.st.b, k: T.st.k }; T.c++; };
  const sgr = ps => { const a = ps.length ? ps : [0]; for (let i = 0; i < a.length; i++) { const n = a[i];
    if (n === 0) T.st = { f: '', b: '', k: 0 }; else if (n === 1) T.st.k |= 1; else if (n === 3) T.st.k |= 4; else if (n === 4) T.st.k |= 2; else if (n === 7) T.st.k |= 8; else if (n === 22) T.st.k &= ~1; else if (n === 24) T.st.k &= ~2; else if (n === 27) T.st.k &= ~8;
    else if (n >= 30 && n <= 37) T.st.f = ANSI16[n - 30]; else if (n >= 90 && n <= 97) T.st.f = ANSI16[n - 82]; else if (n === 39) T.st.f = ''; else if (n >= 40 && n <= 47) T.st.b = ANSI16[n - 40]; else if (n >= 100 && n <= 107) T.st.b = ANSI16[n - 92]; else if (n === 49) T.st.b = '';
    else if (n === 38 || n === 48) { const key = n === 38 ? 'f' : 'b'; if (a[i + 1] === 5) { T.st[key] = ansi256(a[i + 2] || 0); i += 2; } else if (a[i + 1] === 2) { T.st[key] = 'rgb(' + (a[i + 2] || 0) + ',' + (a[i + 3] || 0) + ',' + (a[i + 4] || 0) + ')'; i += 4; } } } };
  const csi = (ps, f, priv) => { const n = Math.max(0,Math.min(2500,ps[0]||0)), n1 = n||1;
    if (priv) return;
    if (f === 'm') sgr(ps); else if (f === 'K') { const L = T.lines[T.r] || (T.lines[T.r] = []); if (n === 0) L.length = Math.min(L.length, T.c); else if (n === 2) L.length = 0; else for (let i = 0; i < T.c && i < L.length; i++) L[i] = { ch: ' ', f: '', b: '', k: 0 }; }
    else if (f === 'J') { if (n >= 2) { T.lines = [[]]; T.r = 0; } else if (n === 0) { const L = T.lines[T.r]; if (L) L.length = Math.min(L.length, T.c); T.lines.length = T.r + 1; } }
    else if (f === 'C') T.c = Math.min(T.cols-1,T.c+n1); else if (f === 'D') T.c = Math.max(0, T.c - n1); else if (f === 'A') T.r = Math.max(0, T.r - n1); else if (f === 'B') { T.r = Math.min(3500,T.r+n1); while (T.lines.length <= T.r) T.lines.push([]); }
    else if (f === 'G') T.c = Math.max(0, Math.min(T.cols-1,n1-1)); else if (f === 'H' || f === 'f') { T.c = Math.max(0, Math.min(T.cols-1,(ps[1]||1)-1)); }
    else if (f === 'P') { const L = T.lines[T.r]; if (L) L.splice(T.c, n1); } else if (f === '@') { const L = T.lines[T.r]; if (L) for (let i = 0; i < n1; i++) L.splice(T.c, 0, { ch: ' ', f: '', b: '', k: 0 }); } else if (f === 'X') { const L = T.lines[T.r]; if (L) for (let i = 0; i < n1 && T.c + i < L.length; i++) L[T.c + i] = { ch: ' ', f: '', b: '', k: 0 }; } };
  T.feed = s => {
    for (let i = 0; i < s.length; i++) { const ch = s[i];
      if (T.esc) { if(T.esc.length>1024){T.esc='';continue;} T.esc += ch;
        if (T.esc.length === 2) { if (ch === '[' || ch === ']' || ch === '(' || ch === ')') continue; T.esc = ''; continue; }
        if (T.esc[1] === '[') { if (/[@-~]/.test(ch)) { const body = T.esc.slice(2, -1), priv = /^[?>=]/.test(body); csi(body.replace(/^[?>=]/, '').split(';').map(x => parseInt(x, 10) || 0), ch, priv); T.esc = ''; } }
        else if (T.esc[1] === ']') { if (ch === '\x07' || (ch === '\\' && T.esc.endsWith('\x1b\\'))) T.esc = ''; }
        else T.esc = '';
        continue; }
      if (ch === '\x1b') T.esc = '\x1b'; else if (ch === '\r') T.c = 0; else if (ch === '\n') { T.r++; while (T.lines.length <= T.r) T.lines.push([]); } else if (ch === '\b') T.c = Math.max(0, T.c - 1); else if (ch === '\t') { const nx = (Math.floor(T.c / 8) + 1) * 8; while (T.c < nx) put(' '); } else if (ch === '\x07') { } else if (ch >= ' ') put(ch);
    }
    if (T.lines.length > 2500) { const cut = T.lines.length - 2000; T.lines.splice(0, cut); T.r = Math.max(0, T.r - cut); }
    T.draw();
  };
  T.draw = () => { if (T.raf) return; T.raf = requestAnimationFrame(() => { T.raf = 0; const el = T.pane; if (!el || !el.isConnected || !el.querySelector('pre')) return; const at = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    let h = ''; T.lines.forEach((L, r) => { let key = '', open = false; const flush = () => { if (open) { h += '</span>'; open = false; } };
      const n = r === T.r ? Math.max(L.length, T.c + 1) : L.length;
      for (let i = 0; i < n; i++) { const c = L[i] || { ch: ' ', f: '', b: '', k: 0 }, cur = r === T.r && i === T.c && !T.dead; const k = c.f + '|' + c.b + '|' + c.k + '|' + (cur ? 1 : 0);
        if (k !== key) { flush(); key = k; const css = (c.k & 8 ? 'color:' + (c.b || '#1b1d21') + ';background:' + (c.f || '#d7dae0') + ';' : (c.f ? 'color:' + c.f + ';' : '') + (c.b ? 'background:' + c.b + ';' : '')) + (c.k & 1 ? 'font-weight:700;' : '') + (c.k & 2 ? 'text-decoration:underline;' : '') + (c.k & 4 ? 'font-style:italic;' : ''); h += '<span' + (cur ? ' class="tcur"' : '') + (css ? ' style="' + css + '"' : '') + '>'; open = true; }
        h += c.ch === '<' ? '&lt;' : c.ch === '&' ? '&amp;' : c.ch === '>' ? '&gt;' : c.ch; }
      flush(); h += '\n'; });
    el.querySelector('pre').innerHTML = h; if (at || T.stick) { el.scrollTop = el.scrollHeight; T.stick = false; } }); };
  T.send = s => { T.q += s; if (T.busy) return; T.busy = true; (async () => { while (T.q) { const d = T.q; T.q = ''; try { await api('/api/term_in', { id: T.id, data: d }); } catch (e) { break; } } T.busy = false; })(); };
  T.poll = async () => { while (!T.closed) { let r; try { r = await api('/api/term_out', { id: T.id, pos: T.pos }); } catch (e) { T.dead = true; T.feed('\r\n[terminal ended]\r\n'); break; } if (r.data) { T.pos = r.pos; T.feed(r.data); ideScanUrls(r.data); } if (!r.alive && !r.data) { T.dead = true; T.feed('\r\n[process finished. Press + for a new terminal]\r\n'); break; } await new Promise(z => setTimeout(z, r.data ? 8 : 90)); } };
  return T;
}
function ideScanUrls(s) { const m = s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').match(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]):\d+[^\s"'<>)\]]*/g); if (!m) return; let ch = false; m.forEach(u => { u = u.replace(/0\.0\.0\.0/, 'localhost').replace(/[.,;:]+$/, ''); if (!ide.urls.includes(u)) { ide.urls.unshift(u); ide.urls.length = Math.min(ide.urls.length, 3); ch = true; } }); if (ch) ideTermBar(); }
const TKEY = { Enter: '\r', Backspace: '\x7f', Tab: '\t', Escape: '\x1b', ArrowUp: '\x1b[A', ArrowDown: '\x1b[B', ArrowRight: '\x1b[C', ArrowLeft: '\x1b[D', Home: '\x1b[H', End: '\x1b[F', Delete: '\x1b[3~', PageUp: '\x1b[5~', PageDown: '\x1b[6~' };
function ideTermSize() { const p = $('#idTerm .tscreen'); if (!p) return { cols: 100, rows: 24 }; if (!ide.cw) { const c = document.createElement('canvas').getContext('2d'); c.font = '12.5px ui-monospace, Menlo, monospace'; ide.cw = c.measureText('M').width || 7.5; } return { cols: Math.max(20, Math.floor((p.clientWidth - 24) / ide.cw)), rows: Math.max(5, Math.floor(p.clientHeight / 17)) }; }
function ideToggleTerm() { ide.termOn = !ide.termOn; ide.bottom = 'term'; ideSave(); ideRenderBottom(); if (ide.termOn && !ide.terms.length) ideNewTerm(); else if (ide.termOn) setTimeout(() => ideFocusTerm(), 30); else { const p = curPane(); if (p && p.view) p.view.focus(); } }
function ideRenderBottom() {
  const P = $('#idTerm'); if (!P) return; P.classList.toggle('hide', !ide.termOn || !ide.root); P.style.height = ide.termH + 'px'; if (!ide.termOn) return;
  if (!P.firstChild) {
    P.innerHTML = '<div class="tresz" id="tResz"></div><div class="tbar" id="tBar"></div><div class="tscreen" id="tScr"><pre></pre><textarea class="tin" id="tIn" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea></div><div class="tprob hide" id="tProb"></div>';
    const R = P.querySelector('#tResz'); R.onmousedown = e => { e.preventDefault(); const y0 = e.clientY, h0 = ide.termH; const mv = ev => { ide.termH = Math.max(90, Math.min(innerHeight - 220, h0 + (y0 - ev.clientY))); P.style.height = ide.termH + 'px'; }; const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); ideSave(); ideTermFit(); }; addEventListener('mousemove', mv); addEventListener('mouseup', up); };
    const scr = P.querySelector('#tScr'), tin = P.querySelector('#tIn'); scr.onclick = () => { if (!getSelection().toString()) tin.focus(); };
    tin.onkeydown = e => { const T = ide.terms[ide.term]; if (!T) return; const k = e.key;
      if (e.metaKey) { e.stopPropagation(); if (k.toLowerCase() === 'k') { e.preventDefault(); T.lines = [[]]; T.r = 0; T.c = 0; T.draw(); T.send('\x0c'); } else if (k.toLowerCase() === 'c' && getSelection().toString()) { /* normal copy */ } else if (k.toLowerCase() === 'v') { /* paste event */ } else if (k === 'ArrowLeft') { e.preventDefault(); T.send('\x01'); } else if (k === 'ArrowRight') { e.preventDefault(); T.send('\x05'); } return; }
      if (e.ctrlKey && k === '`') return;
      if (e.ctrlKey && k.length === 1 && /[a-z\[\]\\]/i.test(k)) { e.preventDefault(); T.send(String.fromCharCode(k.toUpperCase().charCodeAt(0) - 64)); return; }
      if (e.altKey && (k === 'ArrowLeft' || k === 'ArrowRight')) { e.preventDefault(); T.send(k === 'ArrowLeft' ? '\x1bb' : '\x1bf'); return; }
      if (e.altKey && k === 'Backspace') { e.preventDefault(); T.send('\x17'); return; }
      if (TKEY[k]) { e.preventDefault(); T.send(TKEY[k]); T.stick = true; return; }
      if (k.length === 1 && !e.ctrlKey) { e.preventDefault(); T.send(k); T.stick = true; } };
    tin.onpaste = e => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text'); const T = ide.terms[ide.term]; if (T) T.send(t.replace(/\r?\n/g, '\r')); };
    tin.oninput = () => { const T = ide.terms[ide.term]; if (T && tin.value) T.send(tin.value); tin.value = ''; };
  }
  const prob = ide.bottom === 'prob'; P.querySelector('#tScr').classList.toggle('hide', prob); P.querySelector('#tProb').classList.toggle('hide', !prob); if (prob) ideRenderProblems(P.querySelector('#tProb'));
  ideTermBar();
}
function ideTermBar() {
  const b = $('#tBar'); if (!b) return; const pc = ideProblemCount(), prob = ide.bottom === 'prob';
  b.innerHTML = '<button class="tseg' + (!prob ? ' on' : '') + '" data-s="term">Terminal</button><button class="tseg' + (prob ? ' on' : '') + '" data-s="prob">Problems' + (pc.e + pc.w ? ' <span class="tnum">' + (pc.e + pc.w) + '</span>' : '') + '</button><span class="tdiv"></span>' +
    (prob ? '' : ide.terms.map((t, i) => '<div class="ttab' + (i === ide.term ? ' on' : '') + '" data-i="' + i + '">' + esc(t.name) + '<i class="ide-x" data-x="' + i + '">×</i></div>').join('') + '<button class="tplus" id="tPlus" title="New terminal">＋</button>') +
    '<span class="sp"></span>' + ide.urls.slice(0, 2).map(u => '<button class="turl" data-u="' + esc(u) + '" title="Show this app next to your code">▶ Preview ' + esc(u.replace(/^https?:\/\//, '')) + '</button>').join('') + '<button class="tplus" id="tHide" title="Hide (⌃`)">▾</button>';
  b.onclick = e => { const s = e.target.closest('[data-s]'); if (s) { ide.bottom = s.dataset.s; ideRenderBottom(); if (ide.bottom === 'term') ideFocusTerm(); return; } const u = e.target.closest('[data-u]'); if (u) return ideWeb(u.dataset.u); const x = e.target.closest('[data-x]'); if (x) return ideCloseTerm(+x.dataset.x); const t = e.target.closest('.ttab'); if (t) { ideSwitchTerm(+t.dataset.i); return; } if (e.target.closest('#tPlus')) ideNewTerm(); else if (e.target.closest('#tHide')) ideToggleTerm(); };
}
function ideFocusTerm() { const t = $('#tIn'); if (t) t.focus(); }
function ideSwitchTerm(i) { ide.term = i; ide.bottom = 'term'; const T = ide.terms[i], scr = $('#tScr'); if (!T) return; ideRenderBottom(); T.pane = scr; scr.querySelector('pre').innerHTML = ''; T.stick = true; T.raf = 0; T.draw(); ideTermBar(); ideFocusTerm(); }
async function ideNewTerm(cwd) {
  if (!ide.termOn) { ide.termOn = true; ideSave(); } ide.bottom = 'term'; ideRenderBottom();
  const sz = ideTermSize(); let r;
  try { r = await api('/api/term_open', { cwd: cwd || ide.root || '~', cols: sz.cols, rows: sz.rows }); } catch (e) { return toast(e.message, 5000); }
  const T = ideTermClass(r.id, $('#tScr')); T.cols = sz.cols; T.rows = sz.rows; T.name = 'bash ' + (ide.terms.length + 1); ide.terms.push(T); T.poll(); ideSwitchTerm(ide.terms.length - 1);
}
async function ideCloseTerm(i) { const T = ide.terms[i]; if (!T) return; T.closed = true; try { await api('/api/term_close', { id: T.id }); } catch (e) {} ide.terms.splice(i, 1); if (!ide.terms.length) { ide.term = -1; ide.termOn = false; ideSave(); ideRenderBottom(); } else ideSwitchTerm(Math.min(i, ide.terms.length - 1)); }
function ideTermFit() { const T = ide.terms[ide.term]; if (!T) return; const s = ideTermSize(); if (s.cols !== T.cols || s.rows !== T.rows) { T.cols = s.cols; T.rows = s.rows; api('/api/term_resize', { id: T.id, cols: s.cols, rows: s.rows }).catch(() => {}); } }
addEventListener('resize', () => { if (view === 'ide') ideTermFit(); });
addEventListener('focus', () => { if (view === 'ide') ideGitRefresh(); });

/* ----- keyboard (only while the Code tab is showing) ----- */
document.addEventListener('keydown', e => {
  if (view !== 'ide' || document.querySelector('.overlay') || routeIDEShortcut(e)) return; const k = e.key.toLowerCase();
  const eat = fn => { e.preventDefault(); e.stopImmediatePropagation(); fn(); };
  if (e.ctrlKey && e.code === 'Space' && LanguageEditor.session(curTab())?.capabilities.completionProvider) return eat(() => openLanguageWorkspace('completion'));
  if (e.key === 'F12' && LanguageEditor.session(curTab())?.capabilities.definitionProvider) return eat(() => openLanguageWorkspace('definition'));
  if (e.ctrlKey && e.key === '`') return eat(ideToggleTerm);
  if (e.key === 'F5') return eat(ideRunFile);
  if (!(e.metaKey || e.ctrlKey)) return;
  const inTerm = document.activeElement && document.activeElement.id === 'tIn';
  if (e.metaKey && k === 'p' && !e.shiftKey) return eat(ideQuick);
  if (e.metaKey && e.shiftKey && k === 'f') return eat(() => ideMode('search'));
  if (e.metaKey && e.shiftKey && k === 'g') return eat(() => ideMode('git'));
  if (e.metaKey && k === 'b') return eat(() => { ide.sb = !ide.sb; ideSave(); ideRenderEx(); });
  if (e.metaKey && k === 'w' && !inTerm) { const t = curTab(); if (t) return eat(() => ideClose(t)); }
  if (e.metaKey && k === 's') return eat(() => { const t = curTab(); if (t) ideWrite(t, true); });
}, true);

