/* ───────── spreadsheet viewer (.xlsx / .csv) ───────── */
const Sheet = (() => {
  const colName = n => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const numRe = /^[\s$€£¥₹(+-]*\d[\d.,]*\s*%?\)?\s*$/;
  const isNum = v => v !== '' && numRe.test(v);
  function parseNum(v) {
    let s = String(v).trim();
    if (!numRe.test(s)) return null;
    const neg = /^\(.*\)$/.test(s) || /^[^\d]*-/.test(s), pct = /%/.test(s);
    s = s.replace(/[^\d.,]/g, '');
    if (/,\d{1,2}$/.test(s) && !/\./.test(s)) s = s.replace(',', '.'); else s = s.replace(/,/g, '');
    let n = parseFloat(s);
    if (isNaN(n)) return null;
    if (pct) n /= 100;
    return neg ? -n : n;
  }
  const fmtN = n => (Math.abs(n) >= 1e15 ? n.toExponential(4) : Number(n.toFixed(6)).toLocaleString('en-US', { maximumFractionDigits: 6 }));

  let S = null, root = null;

  async function fetchSheet(name, idx, limit) {
    const r = await fetch('/api/sheet?name=' + encodeURIComponent(name) + '&sheet=' + idx + '&limit=' + limit);
    return r.json();
  }

  /* small preview shown inside a note */
  async function mini(name, host, cb) {
    try {
      const d = await fetchSheet(name, 0, 6);
      if (d.error || !d.rows) { cb && cb(d); return; }
      const cols = Math.min(8, d.rows.reduce((a, r) => Math.max(a, r.length), 0));
      host.innerHTML = '<table class="mini">' + d.rows.map(r => '<tr>' + Array.from({ length: cols }, (_, c) =>
        '<td class="' + (isNum(r[c] || '') ? 'num' : '') + '">' + MD.esc(r[c] || '') + '</td>').join('') + '</tr>').join('') + '</table>';
      cb && cb(d);
    } catch (e) { cb && cb({ error: 'failed' }); }
  }

  function close() { if (root) { root.remove(); root = null; S = null; document.removeEventListener('keydown', onDocKey, true); } }
  function onDocKey(e) { if (e.key === 'Escape' && root) { e.stopPropagation(); close(); } }

  async function open(name, display) {
    close();
    const ext = (name.split('.').pop() || '').toLowerCase();
    root = document.createElement('div');
    root.className = 'overlay'; root.id = 'sv';
    root.innerHTML = '<div class="dlg" id="svbox">' +
      '<div class="sv-top"><div class="ico">' + (ext === 'csv' || ext === 'tsv' ? 'CSV' : 'XLS') + '</div><b></b><span class="sp"></span>' +
      '<div class="find"><span style="color:var(--mute)">' + I.search + '</span><input placeholder="Find in sheet" spellcheck="false"><small></small><button class="fp" title="Previous">▲</button><button class="fn" title="Next">▼</button></div>' +
      '<button class="btn sm" id="svFreeze">Freeze header</button><button class="btn sm" id="svOpen">Open in Excel</button><button class="btn sm" id="svReveal">Show in Finder</button><button class="ib" id="svClose" title="Close (Esc)">✕</button></div>' +
      '<div class="sv-fx"><div class="addr"></div><div class="val"></div></div>' +
      '<div class="sv-grid" tabindex="0"></div>' +
      '<div class="sv-foot"><div class="tabs"></div><div class="stats"></div></div></div>';
    document.body.appendChild(root);
    root.querySelector('.sv-top b').textContent = display || name;
    root.addEventListener('mousedown', e => { if (e.target === root) close(); });
    document.addEventListener('keydown', onDocKey, true);
    S = { name, display, idx: 0, limit: 3000, data: null, freeze: true, act: null, sel: null, hits: [], hitSet: new Set(), hi: -1, rendered: 0, drag: false };
    const q = s => root.querySelector(s);
    q('#svClose').onclick = close;
    q('#svOpen').onclick = () => openFile(name);
    q('#svReveal').onclick = () => revealFile(name);
    q('#svFreeze').onclick = () => { S.freeze = !S.freeze; applyFreeze(); };
    const fi = q('.find input');
    fi.oninput = () => doFind(fi.value);
    fi.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); stepFind(e.shiftKey ? -1 : 1); } e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); fi.value = ''; doFind(''); q('.sv-grid').focus(); } };
    q('.fp').onclick = () => stepFind(-1); q('.fn').onclick = () => stepFind(1);
    await load(0);
  }

  async function load(idx, keep) {
    const q = s => root.querySelector(s), grid = q('.sv-grid');
    S.idx = idx;
    grid.innerHTML = '<div class="sv-msg">Loading…</div>';
    let d;
    try { d = await fetchSheet(S.name, idx, S.limit); } catch (e) { d = { error: 'Could not load this file.' }; }
    if (!root) return;
    if (d.error || !d.rows) {
      grid.innerHTML = '<div class="sv-msg"><div style="font-size:15px;color:var(--text);margin-bottom:6px">' + MD.esc(d.error || 'Could not load this file.') + '</div>' +
        '<button class="btn pri" id="svo2">Open in Excel</button></div>';
      grid.querySelector('#svo2').onclick = () => openFile(S.name);
      q('.tabs').innerHTML = ''; q('.stats').innerHTML = ''; q('#svFreeze').classList.add('hide');
      return;
    }
    S.data = d; S.rows = d.rows;
    q('#svFreeze').classList.remove('hide');
    S.freeze = d.rows.length > 1 && d.rows[0].some(v => v !== '') && d.rows[0].every(v => !isNum(v));
    q('.tabs').innerHTML = d.sheets.map((n, i) => '<button class="tab ' + (i === idx ? 'on' : '') + '" data-i="' + i + '">' + MD.esc(n) + '</button>').join('');
    q('.tabs').onclick = e => { const t = e.target.closest('.tab'); if (t) { S.act = S.sel = null; load(+t.dataset.i); } };
    buildGrid(keep);
  }

  function buildGrid(keep) {
    const d = S.data, grid = root.querySelector('.sv-grid');
    const nc = d.rows.reduce((a, r) => Math.max(a, r.length), 0);
    S.nc = nc;
    S.skip = new Set(); S.span = new Map();
    for (const [r1, c1, r2, c2] of d.merges || []) {
      S.span.set(r1 + ',' + c1, [r2 - r1 + 1, c2 - c1 + 1]);
      for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (r !== r1 || c !== c1) S.skip.add(r + ',' + c);
    }
    S.w = Array.from({ length: nc }, (_, c) => {
      const sw = d.widths && d.widths[c];
      if (sw) return Math.max(46, Math.min(420, Math.round(sw * 7 + 12)));
      let m = colName(c).length;
      for (let r = 0; r < Math.min(d.rows.length, 200); r++) { const v = d.rows[r][c] || ''; if (v.length > m) m = v.length; }
      return Math.max(64, Math.min(320, Math.round(m * 7.4 + 22)));
    });
    grid.innerHTML = '<table class="grid"><colgroup><col style="width:48px">' + S.w.map(w => '<col style="width:' + w + 'px">').join('') + '</colgroup>' +
      '<thead><tr><th class="corner" data-all="1"></th>' + S.w.map((_, c) => '<th data-c="' + c + '">' + colName(c) + '</th>').join('') + '</tr></thead><tbody></tbody></table>' +
      (d.truncated ? '<div class="loadmore">Showing the first ' + d.rows.length.toLocaleString() + ' of ' + d.total_rows.toLocaleString() + ' rows. <button id="lm">Load more</button></div>' : '');
    S.rendered = 0;
    S.tbody = grid.querySelector('tbody'); S.table = grid.querySelector('table');
    S.table.style.width = (48 + S.w.reduce((a, b) => a + b, 0)) + 'px';
    applyFreeze();
    renderRows(220);
    const lm = grid.querySelector('#lm');
    if (lm) lm.onclick = () => { S.limit *= 4; load(S.idx, true); };
    grid.onscroll = () => { if (grid.scrollTop + grid.clientHeight > grid.scrollHeight - 500) renderRows(S.rendered + 200); };
    grid.onmousedown = onDown; grid.onmouseover = onOver; grid.onkeydown = onKey;
    grid.oncopy = onCopy;
    document.addEventListener('mouseup', onUp);
    if (d.rows.length) setActive(0, 0); else { root.querySelector('.addr').textContent = ''; root.querySelector('.val').textContent = ''; root.querySelector('.stats').textContent = 'Empty sheet'; }
    grid.focus();
    doFind(root.querySelector('.find input').value);
  }

  function applyFreeze() { if (!S.table) return; S.table.classList.toggle('freeze', S.freeze); root.querySelector('#svFreeze').classList.toggle('pri', S.freeze); }

  function renderRows(upto) {
    const rows = S.rows, end = Math.min(rows.length, upto);
    if (end <= S.rendered) return;
    const html = [];
    for (let r = S.rendered; r < end; r++) {
      const row = rows[r], tds = [];
      for (let c = 0; c < S.nc; c++) {
        const key = r + ',' + c;
        if (S.skip.has(key)) { tds.push('<td class="mg" style="display:none"></td>'); continue; }
        const sp = S.span.get(key), v = row[c] || '';
        tds.push('<td data-r="' + r + '" data-c="' + c + '"' + (isNum(v) ? ' class="num' + (S.hitSet.has(r * 1000 + c) ? ' hit' : '') + '"' : (S.hitSet.has(r * 1000 + c) ? ' class="hit"' : '')) +
          (sp ? ' rowspan="' + sp[0] + '" colspan="' + sp[1] + '"' : '') + '>' + MD.esc(v) + '</td>');
      }
      html.push('<tr><th data-r="' + r + '">' + (r + 1) + '</th>' + tds.join('') + '</tr>');
    }
    S.tbody.insertAdjacentHTML('beforeend', html.join(''));
    S.rendered = end;
    if (S.sel) paintSel();
  }

  /* ---- selection ---- */
  const cellAt = (r, c) => { const tr = S.tbody.rows[r]; return tr ? tr.cells[c + 1] : null; };
  const norm = s => ({ r1: Math.min(s.r1, s.r2), r2: Math.max(s.r1, s.r2), c1: Math.min(s.c1, s.c2), c2: Math.max(s.c1, s.c2) });
  function setActive(r, c, extend) {
    r = Math.max(0, Math.min(S.rows.length - 1, r)); c = Math.max(0, Math.min(S.nc - 1, c));
    if (r >= S.rendered) renderRows(r + 60);
    if (extend && S.act) S.sel = { r1: S.act.r, c1: S.act.c, r2: r, c2: c };
    else { S.act = { r, c }; S.sel = { r1: r, c1: c, r2: r, c2: c }; }
    S.focus = { r, c };
    paintSel(); updateBar();
    const el = cellAt(r, c); if (el) ensureVisible(el);
  }
  let painted = [];
  function paintSel() {
    painted.forEach(e => e.classList.remove('sel', 'act')); painted = [];
    if (!S.sel) return;
    const s = norm(S.sel), top = Math.min(s.r2, S.rendered - 1);
    for (let r = s.r1; r <= top; r++) for (let c = s.c1; c <= s.c2; c++) {
      const el = cellAt(r, c); if (el && !el.classList.contains('mg')) { el.classList.add('sel'); painted.push(el); }
    }
    if (S.act) { const a = cellAt(S.act.r, S.act.c); if (a) { a.classList.add('act'); a.classList.remove('sel'); painted.push(a); } }
  }
  function updateBar() {
    if (!S.act) return;
    root.querySelector('.addr').textContent = colName(S.act.c) + (S.act.r + 1);
    root.querySelector('.val').textContent = (S.rows[S.act.r] || [])[S.act.c] || '';
    const s = norm(S.sel), cells = (s.r2 - s.r1 + 1) * (s.c2 - s.c1 + 1);
    const st = root.querySelector('.stats');
    if (cells <= 1) { st.innerHTML = '<span><b>' + S.data.total_rows.toLocaleString() + '</b> rows × <b>' + S.data.total_cols + '</b> columns</span>'; return; }
    let sum = 0, n = 0, cnt = 0, mn = Infinity, mx = -Infinity;
    for (let r = s.r1; r <= s.r2 && cnt < 200000; r++) for (let c = s.c1; c <= s.c2; c++) {
      const v = (S.rows[r] || [])[c]; if (v === undefined || v === '') continue; cnt++;
      const x = parseNum(v); if (x !== null) { sum += x; n++; if (x < mn) mn = x; if (x > mx) mx = x; }
    }
    st.innerHTML = '<span>Count <b>' + cnt.toLocaleString() + '</b></span>' + (n ? '<span>Sum <b>' + fmtN(sum) + '</b></span><span>Average <b>' + fmtN(sum / n) + '</b></span><span>Min <b>' + fmtN(mn) + '</b></span><span>Max <b>' + fmtN(mx) + '</b></span>' : '');
  }
  function ensureVisible(el) {
    const grid = root.querySelector('.sv-grid'), g = grid.getBoundingClientRect(), r = el.getBoundingClientRect();
    const tp = 24 + (S.freeze ? 24 : 0), lp = 48;
    if (r.top < g.top + tp) grid.scrollTop -= (g.top + tp - r.top); else if (r.bottom > g.bottom - 12) grid.scrollTop += r.bottom - g.bottom + 12;
    if (r.left < g.left + lp) grid.scrollLeft -= (g.left + lp - r.left); else if (r.right > g.right - 12) grid.scrollLeft += r.right - g.right + 12;
  }
  function onDown(e) {
    const th = e.target.closest('th'), td = e.target.closest('td');
    if (td && td.dataset.r !== undefined) { S.drag = true; setActive(+td.dataset.r, +td.dataset.c, e.shiftKey); }
    else if (th) {
      if (th.dataset.all) { S.act = { r: 0, c: 0 }; S.sel = { r1: 0, c1: 0, r2: S.rows.length - 1, c2: S.nc - 1 }; }
      else if (th.dataset.c !== undefined) { const c = +th.dataset.c; S.act = { r: 0, c }; S.sel = { r1: 0, c1: c, r2: S.rows.length - 1, c2: c }; renderRows(S.rows.length); }
      else if (th.dataset.r !== undefined) { const r = +th.dataset.r; S.act = { r, c: 0 }; S.sel = { r1: r, c1: 0, r2: r, c2: S.nc - 1 }; }
      paintSel(); updateBar();
    }
  }
  function onOver(e) {
    if (!S.drag) return;
    const td = e.target.closest('td'); if (!td || td.dataset.r === undefined) return;
    S.sel = { r1: S.act.r, c1: S.act.c, r2: +td.dataset.r, c2: +td.dataset.c }; paintSel(); updateBar();
  }
  function onUp() { if (S) S.drag = false; }
  function onKey(e) {
    if (!S.act) return;
    const f = S.focus || S.act, m = e.metaKey || e.ctrlKey, step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (m && e.key.toLowerCase() === 'a') { e.preventDefault(); S.sel = { r1: 0, c1: 0, r2: S.rows.length - 1, c2: S.nc - 1 }; renderRows(S.rows.length); paintSel(); updateBar(); return; }
    if (m && e.key.toLowerCase() === 'f') { e.preventDefault(); e.stopPropagation(); root.querySelector('.find input').focus(); return; }
    if (m && e.key.toLowerCase() === 'c') return;   // native copy → 'copy' event
    let dr = 0, dc = 0;
    if (step) [dr, dc] = step; else if (e.key === 'Tab') dc = e.shiftKey ? -1 : 1; else if (e.key === 'Enter') dr = e.shiftKey ? -1 : 1;
    else if (e.key === 'PageDown') dr = 20; else if (e.key === 'PageUp') dr = -20; else if (e.key === 'Home') { dc = -S.nc; } else if (e.key === 'End') { dc = S.nc; } else return;
    e.preventDefault();
    if (m && step) { dr *= 100000; dc *= 100000; }
    const nr = Math.max(0, Math.min(S.rows.length - 1, f.r + dr)), nc = Math.max(0, Math.min(S.nc - 1, f.c + dc));
    if (nr >= S.rendered) renderRows(nr + 60);
    if (e.shiftKey && step) { S.sel = { r1: S.act.r, c1: S.act.c, r2: nr, c2: nc }; S.focus = { r: nr, c: nc }; paintSel(); updateBar(); const el = cellAt(nr, nc); if (el) ensureVisible(el); }
    else setActive(nr, nc);
  }
  function onCopy(e) {
    if (!S.sel) return;
    const s = norm(S.sel), out = [];
    for (let r = s.r1; r <= s.r2; r++) out.push(Array.from({ length: s.c2 - s.c1 + 1 }, (_, i) => ((S.rows[r] || [])[s.c1 + i] || '').replace(/[\t\n]+/g, ' ')).join('\t'));
    e.clipboardData.setData('text/plain', out.join('\n')); e.preventDefault();
    toast('Copied ' + (s.r2 - s.r1 + 1) + ' × ' + (s.c2 - s.c1 + 1) + ' cells');
  }

  /* ---- find ---- */
  function doFind(q) {
    const info = root.querySelector('.find small');
    S.hits = []; S.hitSet = new Set(); S.hi = -1;
    root.querySelectorAll('td.hit').forEach(e => e.classList.remove('hit', 'cur'));
    q = q.trim().toLowerCase();
    if (!q) { info.textContent = ''; return; }
    for (let r = 0; r < S.rows.length && S.hits.length < 5000; r++) for (let c = 0; c < S.nc; c++) {
      if ((S.rows[r][c] || '').toLowerCase().includes(q)) { S.hits.push([r, c]); S.hitSet.add(r * 1000 + c); }
    }
    S.hits.forEach(([r, c]) => { const el = r < S.rendered ? cellAt(r, c) : null; if (el) el.classList.add('hit'); });
    info.textContent = S.hits.length ? S.hits.length + ' found' : 'None';
    if (S.hits.length) stepFind(1);
  }
  function stepFind(d) {
    if (!S.hits.length) return;
    const prev = S.hi >= 0 ? S.hits[S.hi] : null;
    if (prev) { const e = cellAt(prev[0], prev[1]); if (e) e.classList.remove('cur'); }
    S.hi = (S.hi + d + S.hits.length) % S.hits.length;
    const [r, c] = S.hits[S.hi];
    if (r >= S.rendered) renderRows(r + 60);
    const el = cellAt(r, c); if (el) { el.classList.add('cur'); ensureVisible(el); }
    S.act = { r, c }; S.sel = { r1: r, c1: c, r2: r, c2: c }; S.focus = { r, c }; paintSel(); updateBar();
    root.querySelector('.find small').textContent = (S.hi + 1) + ' / ' + S.hits.length;
  }

  return { open, close, mini };
})();

