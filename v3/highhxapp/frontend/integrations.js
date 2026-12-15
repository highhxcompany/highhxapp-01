/* ═════════ calendar & email connections ═════════ */
I.agenda = sv({ w: 15 }, '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>');
I.mail = sv({ w: 15 }, '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>');
$('#fAgenda').innerHTML = I.agenda + ' Calendar'; $('#fAgenda').onclick = () => openAgenda();
$('#fMail').innerHTML = I.mail + ' Email'; $('#fMail').onclick = () => openMail();
$('#bCal').innerHTML = sv({ w: 16 }, '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/>'); $('#bCal').onclick = () => addToCalDialog();
const pad2 = n => String(n).padStart(2, '0');
const dlocal = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const tlocal = d => pad2(d.getHours()) + ':' + pad2(d.getMinutes());
const tfmt = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayName = d => { const t = new Date(); t.setHours(0, 0, 0, 0); const x = new Date(d); x.setHours(0, 0, 0, 0); const diff = Math.round((x - t) / 864e5); return (diff === 0 ? 'Today · ' : diff === 1 ? 'Tomorrow · ' : '') + d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }); };
const evDate = ev => ev.allday ? new Date(ev.start + 'T00:00:00') : new Date(ev.start);
let INTG = null;
async function integ(force) { if (!INTG || force) { try { INTG = await api('/api/integrations'); } catch (e) { INTG = { ics: [], mail: {} }; } } return INTG; }

/* ----- calendar agenda ----- */
let agRange = 7;
async function openAgenda(range) {
  if (range) agRange = range;
  await flush(); await leaveCurrent(); cur = null; dbF = null; renderTree(); showMain('agenda');
  const v = $('#agv'), cfg = await integ(true);
  if (!cfg.ics.length && !anyOA(cfg)) { v.innerHTML = '<div class="wrap"><h2>Calendar</h2>' + macCard(cfg, 'calendar') + '<details class="alt"' + (cfg.mac && cfg.mac.ok ? '' : ' open') + '><summary>Other ways: sign in with Google / Microsoft, or paste a link</summary>' + oauthCard(cfg, 'calendar') + calHelp(true) + '</details></div>'; bindCalAdd(v); bindOauth(v, cfg, () => openAgenda()); return; }
  v.innerHTML = '<div class="wrap"><div class="agh"><h2>Calendar</h2><span class="sp"></span><div class="seg" id="agr">' + [[1, 'Today'], [7, '7 days'], [30, '30 days']].map(([n, l]) => '<button data-n="' + n + '" class="' + (n === agRange ? 'on' : '') + '">' + l + '</button>').join('') + '</div><button class="btn sm" id="agrf">Refresh</button></div><div id="agb"><p class="hint">Loading…</p></div></div>';
  v.querySelector('#agr').onclick = e => { const b = e.target.closest('button'); if (b) openAgenda(+b.dataset.n); };
  v.querySelector('#agrf').onclick = async () => { await integ(true); openAgenda(); };
  const t0 = new Date(), t1 = new Date(); t1.setDate(t1.getDate() + (agRange === 1 ? 0 : agRange - 1));
  try {
    const r = await api('/api/cal?from=' + dlocal(t0) + '&to=' + dlocal(t1)), host = v.querySelector('#agb'), now = new Date();
    if (!r.events.length) { host.innerHTML = '<p class="hint" style="padding:30px 0">Nothing on your calendar for this time. Enjoy the quiet.</p>'; return; }
    const days = {}; r.events.forEach(ev => { const k = dlocal(evDate(ev)); (days[k] = days[k] || []).push(ev); });
    let nextDone = false;
    host.innerHTML = Object.keys(days).sort().map(k => '<h3 class="agd">' + esc(dayName(new Date(k + 'T00:00:00'))) + '</h3>' + days[k].map(ev => {
      const st = evDate(ev), en = ev.end ? new Date(ev.allday ? ev.end + 'T00:00:00' : ev.end) : st, live = !ev.allday && st <= now && now < en;
      let tag = ''; if (live) tag = '<span class="agnow">Now</span>'; else if (!ev.allday && st > now && !nextDone) { tag = '<span class="agnext">Next</span>'; nextDone = true; }
      const ei = r.events.indexOf(ev);
      return '<div class="age' + (!ev.allday && en < now ? ' past' : '') + '" data-i="' + ei + '"><div class="agt">' + (ev.allday ? 'All day' : tfmt(st) + '<small>' + tfmt(en) + '</small>') + '</div><div class="agm"><div class="agn">' + esc(ev.title) + tag + '</div><div class="ags">' + [ev.cal, ev.loc && !LINKISH.test(ev.loc) ? '📍 ' + ev.loc : '', ev.people.length ? ev.people.slice(0, 3).join(', ') + (ev.people.length > 3 ? ' +' + (ev.people.length - 3) : '') : ''].filter(Boolean).map(esc).join(' · ') + '</div></div><div class="aga">' + (ev.link ? '<button class="btn sm pri" data-a="join">Join</button>' : '') + '<button class="btn sm" data-a="notes">' + (noteForEvent(ev) ? 'Open notes' : 'Take notes') + '</button></div></div>';
    }).join('')).join('');
    host.onclick = e => { const b = e.target.closest('button[data-a]'); if (!b) return; const ev = r.events[+b.closest('.age').dataset.i]; if (b.dataset.a === 'join') window.open(ev.link, '_blank'); else meetNote(ev); };
  } catch (e) { v.querySelector('#agb').innerHTML = '<p class="hint" style="color:var(--danger)">' + esc(e.message) + '</p>'; }
}
const LINKISH = /^https?:\/\//;
const evKey = ev => (ev.uid || ev.title) + '@' + String(ev.start).slice(0, 16);
const noteForEvent = ev => allNotes().find(n => n.props && n.props.event === evKey(ev));
async function meetNote(ev) {
  const ex = noteForEvent(ev); if (ex) return openNote(ex.path);
  try {
    await flush(); const st = evDate(ev), en = ev.end ? new Date(ev.allday ? ev.end + 'T00:00:00' : ev.end) : st;
    if (!D.folders.some(f => f.name === 'Meetings')) await api('/api/new_folder', { name: 'Meetings' });
    const r = await api('/api/new_note', { folder: 'Meetings' });
    const when = st.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) + (ev.allday ? '' : ', ' + tfmt(st) + ' – ' + tfmt(en));
    const body = '> [!NOTE] ' + when + (ev.loc && !LINKISH.test(ev.loc) ? ' · ' + ev.loc : '') + (ev.link ? ' · [Join the meeting](' + ev.link + ')' : '') + '\n' + (ev.people.length ? '**With:** ' + ev.people.join(', ') + '\n' : '') + '\n## Agenda\n- \n\n## Notes\n\n\n## Action items\n- ';
    const sv2 = await api('/api/save', { path: r.path, content: ev.title + ' · ' + st.toLocaleDateString([], { day: 'numeric', month: 'short' }) + '\n' + body });
    await api('/api/props', { path: sv2.path, props: { icon: '🗓️', event: evKey(ev) } });
    openF.add('Meetings'); store.set('open', [...openF]); await loadTree(); await openNote(sv2.path);
  } catch (e) { toast(e.message); }
}
function calHelp(alt) {
  return (alt ? '<details class="alt"><summary>Other way: paste a calendar link</summary>' : '') + '<div class="card"><p style="margin:0 0 6px"><b>See your meetings in highhxapp</b></p><p class="hint" style="margin:0 0 12px">Paste your calendar\'s private iCal link. highhxapp only reads it. It never changes your calendar.</p>' +
    '<ol class="steps"><li><b>Google Calendar:</b> open calendar.google.com → Settings → pick your calendar → <i>Integrate calendar</i> → copy <i>Secret address in iCal format</i>.</li><li><b>Outlook:</b> outlook.live.com → Settings → Calendar → Shared calendars → <i>Publish a calendar</i> → choose Can view all details → Publish → copy the <b>ICS</b> link.</li></ol>' +
    '<div class="addcal"><input class="inl" id="cn" placeholder="Name (e.g. Work)" style="width:130px"><input class="inl" id="cu2" placeholder="https://…/basic.ics" style="flex:1"><button class="btn pri" id="cadd">Add</button></div><small class="hint">Keep the link private. Anyone who has it can read your calendar.</small></div>' + (alt ? '</details>' : '');
}
function bindCalAdd(root) {
  const b = root.querySelector('#cadd'); if (!b) return;
  b.onclick = async () => {
    const url = root.querySelector('#cu2').value.trim(), name = root.querySelector('#cn').value.trim() || 'Calendar'; if (!url) return;
    b.disabled = true; b.textContent = 'Checking…';
    try { const t = await api('/api/cal_test', { url }); const cfg = await integ(true); await api('/api/integrations', { ics: [...cfg.ics, { name, url }] }); await integ(true); toast('Connected · ' + t.count + ' events found'); root.id === 'st' || root.closest('#st') ? (root.closest('#st').close(), openSettings()) : openAgenda(); } catch (e) { b.disabled = false; b.textContent = 'Add'; toast(e.message, 5000); }
  };
}
/* meetings also appear in the database Calendar view */
const _extCache = {};
async function addExtEvents(wrap, d0, d1) {
  const cfg = await integ(); if (!cfg.ics.length && !anyOA(cfg)) return;
  const key = dlocal(d0) + dlocal(d1); let evs = _extCache[key];
  try { if (!evs || Date.now() - evs.t > 120000) _extCache[key] = evs = { t: Date.now(), v: (await api('/api/cal?auto=1&from=' + dlocal(d0) + '&to=' + dlocal(d1))).events }; } catch (e) { return; }
  if (!wrap.isConnected) return;
  evs.v.forEach(ev => {
    const cell = wrap.querySelector('.day[data-k="' + dlocal(evDate(ev)) + '"]'); if (!cell) return;
    if (cell.querySelectorAll('.dchip').length >= 5) return;
    const a = document.createElement('a'); a.className = 'dchip ext'; a.title = ev.title + (ev.cal ? ' · ' + ev.cal : '') + '\nClick to take meeting notes'; a.textContent = (ev.allday ? '' : tfmt(evDate(ev)).replace(' ', '').toLowerCase() + ' ') + ev.title;
    a.onclick = () => meetNote(ev); cell.appendChild(a);
  });
}

/* ----- email (read-only) ----- */
let mailSel = null, mailQ = '', mailReq = 0;
async function openMail() {
  await flush(); await leaveCurrent(); cur = null; dbF = null; renderTree(); showMain('mail');
  const v = $('#mlv'), cfg = await integ(true), m = cfg.mail || {};
  if (!anyOA(cfg) && (!m.host || !m.has_pass)) { v.innerHTML = '<div class="wrap"><h2>Email</h2>' + macCard(cfg, 'email') + '<details class="alt"' + (cfg.mac && cfg.mac.ok ? '' : ' open') + '><summary>Other ways: sign in with Google / Microsoft, or app password</summary>' + oauthCard(cfg, 'email') + mailHelp(m, true) + '</details></div>'; bindMailConnect(v); bindOauth(v, cfg, () => openMail()); return; }
  v.innerHTML = '<div class="mailw"><div class="ml"><div class="mlh"><input id="mq" class="inl" placeholder="Search mail…" value="' + esc(mailQ) + '"><button class="ib" id="mrf" title="Refresh">↻</button></div><div id="mlist"><p class="hint" style="padding:14px">Loading…</p></div></div><div class="mp" id="mprev"><div class="rdempty">Pick an email to read it here.</div></div></div>';
  const q = v.querySelector('#mq'); let t; q.oninput = () => { clearTimeout(t); t = setTimeout(() => { mailQ = q.value; loadMailList(); }, 450); }; v.querySelector('#mrf').onclick = () => { mailCache = {}; mailFresh = true; loadMailList(); };
  bindMailList(); loadMailList();
}
const MAILPG = 20; let mailFresh = false, mailItems = [], mailMore = false, mailBusy = false, mailCache = {};
function mailRow(it) {
  const nm = it.from.replace(/<.*>/, '').replace(/"/g, '').trim() || it.from, d = it.date ? new Date(it.date) : null, today = d && d.toDateString() === new Date().toDateString();
  return '<div class="mrow' + (it.unread ? ' un' : '') + (mailSel === it.uid ? ' sel' : '') + '" data-u="' + esc(it.uid) + '"><div class="mfrom"><span>' + esc(nm) + '</span><small>' + (d ? (today ? tfmt(d) : d.toLocaleDateString([], { day: 'numeric', month: 'short' })) : '') + '</small></div><div class="msub">' + esc(it.subject) + '</div></div>';
}
function paintMail(host) {
  host.innerHTML = mailItems.map(mailRow).join('') + (mailMore ? '<div class="mmore" id="mmore">Loading more…</div>' : '<div class="mend">' + (mailItems.length ? 'That is all' : 'No emails found.') + '</div>');
}
async function loadMailList(append) {
  const host = $('#mlist'); if (!host || mailBusy) return; mailBusy = true;
  const key = mailQ; if (!append) { mailItems = []; mailMore = false; const c = mailCache[key]; if (c) { mailItems = c.items; mailMore = c.more; paintMail(host); } else host.innerHTML = '<div class="msk"></div>'.repeat(9); }
  try {
    const r = await api('/api/mail?n=' + MAILPG + '&off=' + (append ? mailItems.length : 0) + (mailQ ? '&q=' + encodeURIComponent(mailQ) : '') + (mailFresh && !append ? '&fresh=1' : '')); mailFresh = false;
    if (key !== mailQ || !host.isConnected) return;
    mailItems = append ? mailItems.concat(r.items) : r.items; mailMore = !!r.more && r.items.length > 0; mailCache[key] = { items: mailItems.slice(0, 120), more: mailMore };
    const top = host.scrollTop; paintMail(host); host.scrollTop = append ? top : 0;
  } catch (e) { host.innerHTML = '<div style="padding:14px"><p class="hint" style="color:var(--danger)">' + esc(e.message) + '</p>' + (/not allowed to read/.test(e.message) ? '<p class="hint">Find <b>highhxapp</b> in the list and switch on <b>Mail</b> (and <b>Calendar</b>). Then press ↻.</p><button class="btn pri sm" id="macset">Open the settings</button>' : '') + '</div>'; const bt = host.querySelector('#macset'); if (bt) bt.onclick = () => window.open('x-apple.systempreferences:com.apple.preference.security?Privacy_Automation'); }
  finally { mailBusy = false; }
  if (mailMore && host.scrollHeight <= host.clientHeight + 40) loadMailList(true);
}
function bindMailList() {
  const host = $('#mlist'); if (!host) return;
  host.onclick = e => { const row = e.target.closest('.mrow'); if (row) { mailSel = row.dataset.u; host.querySelectorAll('.mrow').forEach(x => x.classList.toggle('sel', x === row)); row.classList.remove('un'); const it = mailItems.find(z => z.uid === mailSel); if (it) it.unread = false; showMail(row.dataset.u); } };
  host.onscroll = () => { if (mailMore && !mailBusy && host.scrollTop + host.clientHeight > host.scrollHeight - 160) loadMailList(true); };
}
async function showMail(uid) {
  const p = $('#mprev'); const li = mailItems.find(z => z.uid === uid); p.innerHTML = li ? '<div class="mph"><h3>' + esc(li.subject) + '</h3><div class="mpm"><b>' + esc(li.from.replace(/<.*>/, '').replace(/"/g, '').trim() || li.from) + '</b></div></div><div class="mpb"><div class="msk"></div><div class="msk"></div><div class="msk" style="width:70%"></div></div>' : '<div class="mpb"><div class="msk"></div><div class="msk"></div></div>'; const my = ++mailReq;
  try {
    const m = await api('/api/mail_get?uid=' + encodeURIComponent(uid)), d = m.date ? new Date(m.date) : null; if (my !== mailReq) return;
    const addr = (m.from.match(/<([^>]+)>/) || [null, m.from])[1];
    p.innerHTML = '<div class="mph"><h3>' + esc(m.subject) + '</h3><div class="mpm"><b>' + esc(m.from.replace(/<.*>/, '').replace(/"/g, '').trim() || m.from) + '</b> <small>' + esc(addr) + '</small><br><small>' + (d ? d.toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '') + (m.to ? ' · to ' + esc(m.to) : '') + '</small></div>' +
      '<div class="mpa"><button class="btn pri sm" id="msave">Save to highhxapp</button><button class="btn sm" id="mtask">Make a to-do</button><button class="btn sm" id="mrep">Reply</button></div></div><div class="mpb">' + esc(m.text || '(no text)') + (m.attachments.length ? '<div class="mpat">📎 ' + m.attachments.map(esc).join(' · ') + '<br><small>Attachments stay in your mail. Open the email in your mail app to get them.</small></div>' : '') + '</div>';
    p.querySelector('#msave').onclick = () => mailToNote(m);
    p.querySelector('#mrep').onclick = () => {
      if (!m.uid.startsWith('a:')) return window.open('mailto:' + addr + '?subject=' + encodeURIComponent(/^re:/i.test(m.subject) ? m.subject : 'Re: ' + m.subject), '_blank');
      if (p.querySelector('.rbox')) return p.querySelector('.rbox textarea').focus();
      const bx = document.createElement('div'); bx.className = 'rbox';
      bx.innerHTML = '<div class="rto">Reply to <b>' + esc(addr) + '</b></div><textarea placeholder="Write your reply…" rows="6"></textarea><div class="rbar"><label><input type="checkbox" id="rall"> Reply all</label><span class="sp"></span><button class="btn sm" id="rcan">Cancel</button><button class="btn pri sm" id="rsend">Send</button></div>';
      p.querySelector('.mph').after(bx); const ta = bx.querySelector('textarea'); ta.focus();
      bx.querySelector('#rcan').onclick = () => bx.remove();
      bx.querySelector('#rsend').onclick = async e => { const b = e.currentTarget; if (!ta.value.trim()) return ta.focus(); b.disabled = true; b.textContent = 'Sending…';
        try { await api('/api/mail_reply', { uid: m.uid, body: ta.value, all: bx.querySelector('#rall').checked }); toast('Reply sent'); bx.remove(); } catch (er) { b.disabled = false; b.textContent = 'Send'; toast(er.message, 6000); } };
      ta.onkeydown = e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') bx.querySelector('#rsend').click(); };
    };
    p.querySelector('#mtask').onclick = () => { const o = overlay('md', '<p>When should you do it?</p><div class="calbtns"><button class="btn pri" data-w="@today">Today</button><button class="btn" data-w="@tomorrow">Tomorrow</button><button class="btn" data-w="@mon">Next Monday</button><button class="btn" data-w="">No date</button></div><small class="hint" style="display:block;margin-top:10px">It is added as a to-do in today\'s note, and you get a reminder.</small>');
      o.onclick = async e => { const b = e.target.closest('button[data-w]'); if (!b) return; o.remove(); try { const r = await api('/api/daily', {}); const c = await api('/api/note?path=' + encodeURIComponent(r.path)); await api('/api/save', { path: r.path, content: c.content + (c.content.endsWith('\n') ? '' : '\n') + '- [ ] Reply: ' + m.subject.replace(/\n/g, ' ') + ' (' + m.from.replace(/<.*>/, '').trim() + ')' + (b.dataset.w ? ' ' + b.dataset.w + ' 9am' : ''), force: true }); await loadTree(); toast('Added to your to-dos'); } catch (er) { toast(er.message); } }; };
  } catch (e) { p.innerHTML = '<p class="hint" style="padding:20px;color:var(--danger)">' + esc(e.message) + '</p>'; }
}
async function mailToNote(m) {
  try {
    await flush(); if (!D.folders.some(f => f.name === 'Email')) await api('/api/new_folder', { name: 'Email' });
    const r = await api('/api/new_note', { folder: 'Email' }), d = m.date ? new Date(m.date) : null;
    const sv2 = await api('/api/save', { path: r.path, content: m.subject + '\n> From ' + m.from.replace(/\n/g, ' ') + (d ? ' · ' + d.toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '') + (m.attachments.length ? '\n> Attachments in the email: ' + m.attachments.join(', ') : '') + '\n\n' + m.text });
    await api('/api/props', { path: sv2.path, props: { icon: '✉️' } }); openF.add('Email'); store.set('open', [...openF]); await loadTree(); await openNote(sv2.path); toast('Saved to Email');
  } catch (e) { toast(e.message); }
}
function mailHelp(m, alt) {
  return (alt ? '<details class="alt"><summary>Other way: app password (Gmail or any IMAP)</summary>' : '') + '<div class="card"><p style="margin:0 0 6px"><b>Read your email in highhxapp</b></p><p class="hint" style="margin:0 0 12px">highhxapp reads your inbox (never deletes or sends anything) and turns any email into a note. Your password stays on this Mac.</p>' +
    '<ol class="steps"><li><b>Gmail:</b> turn on 2-Step Verification, then make an <i>app password</i> at myaccount.google.com/apppasswords. Paste that 16-letter code below (not your normal password).</li><li><b>Outlook.com / Hotmail:</b> Microsoft no longer lets apps sign in with a password, so email can\'t connect. Your Outlook <b>calendar</b> works fine (Calendar button). To get Outlook mail here, set Outlook to forward it to a Gmail address.</li><li>Other providers (Yahoo, iCloud, work IMAP): choose Other and fill in the server.</li></ol>' +
    '<div class="mcf"><div class="seg" id="mprov"><button data-v="gmail" class="on">Gmail</button><button data-v="other">Other (IMAP)</button></div><input class="inl" id="mh" placeholder="IMAP server, e.g. imap.mail.yahoo.com" value="imap.gmail.com" style="display:none"><input class="inl" id="mu" placeholder="Your email address" value="' + esc(m.user || '') + '"><input class="inl" id="mpw" type="password" placeholder="App password"><button class="btn pri" id="mgo">Connect</button></div></div>' + (alt ? '</details>' : '');
}
function bindMailConnect(root) {
  const prov = root.querySelector('#mprov'); if (!prov) return;
  prov.onclick = e => { const b = e.target.closest('button'); if (!b) return; prov.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); const h = root.querySelector('#mh'); h.style.display = b.dataset.v === 'other' ? '' : 'none'; h.value = b.dataset.v === 'gmail' ? 'imap.gmail.com' : ''; };
  root.querySelector('#mgo').onclick = async e => {
    const b = e.currentTarget, host = root.querySelector('#mh').value.trim(), user = root.querySelector('#mu').value.trim(), pw = root.querySelector('#mpw').value;
    if (!host || !user || !pw) return toast('Fill in the email and password');
    b.disabled = true; b.textContent = 'Checking…';
    try { await api('/api/integrations', { mail: { host, port: '993', user, pass: pw.replace(/\s+/g, ''), mailbox: 'INBOX' } }); await api('/api/mail_test', {}); toast('Connected'); await integ(true); (root.closest('#st') ? (root.closest('#st').close(), openSettings()) : openMail()); }
    catch (er) { b.disabled = false; b.textContent = 'Connect'; toast(er.message, 6000); }
  };
}

/* ----- Add to calendar ----- */
async function addToCalDialog() {
  if (!cur) return toast('Open a note first');
  const title = $('#title').value.trim() || 'Untitled', text = fullText();
  let start = null; try { const r = await api('/api/parse_due', { text }); if (r.due) start = new Date(r.due); } catch (e) {}
  const dprop = Object.entries(cur.props || {}).find(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(String(v)) && k !== 'icon');
  if (!start && dprop) start = new Date(dprop[1] + 'T09:00:00');
  if (!start) { start = new Date(); start.setDate(start.getDate() + 1); start.setHours(9, 0, 0, 0); }
  const details = text.split('\n').slice(1).join('\n').replace(/\s+/g, ' ').trim().slice(0, 300);
  const o = overlay('md', '<p>Add to calendar</p><input class="inl" id="ct" value="' + esc(title) + '" style="width:100%;height:32px;margin-bottom:8px"><div class="frow" style="display:flex;gap:8px;margin-bottom:8px"><input class="inl" type="datetime-local" id="cs" value="' + dlocal(start) + 'T' + tlocal(start) + '" style="flex:1;height:32px"><select id="cd" class="inl" style="height:32px"><option value="15">15 min</option><option value="30">30 min</option><option value="60" selected>1 hour</option><option value="120">2 hours</option><option value="480">All day</option></select></div><input class="inl" id="cl" placeholder="Place or link (optional)" style="width:100%;height:32px;margin-bottom:12px"><div class="calbtns"><button class="btn pri" data-k="g">Google Calendar</button><button class="btn" data-k="o">Outlook</button><button class="btn" data-k="a">Apple Calendar</button><button class="btn" data-k="f">Download .ics</button></div><small class="hint" style="display:block;margin-top:10px">Opens the calendar with the event filled in. You press Save there.</small>');
  o.querySelector('#cs').focus();
  o.onclick = e => {
    const b = e.target.closest('button[data-k]'); if (!b) return; const t = o.querySelector('#ct').value.trim() || title, s = new Date(o.querySelector('#cs').value), mins = +o.querySelector('#cd').value, loc = o.querySelector('#cl').value.trim();
    if (isNaN(s)) return toast('Pick a start time'); const allday = mins === 480, en = new Date(s.getTime() + (allday ? 0 : mins * 60000));
    const cp = d => d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + pad2(d.getMinutes()) + '00', cd = d => d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate());
    const det = details + (details ? '\n\n' : '') + 'From my highhxapp note “' + title + '”';
    if (b.dataset.k === 'g') {
      let dates = allday ? cd(s) + '/' + cd(new Date(s.getTime() + 864e5)) : cp(s) + '/' + cp(en);
      window.open('https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(t) + '&dates=' + dates + '&details=' + encodeURIComponent(det) + '&location=' + encodeURIComponent(loc) + '&ctz=' + encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone), '_blank'); o.remove();
    } else if (b.dataset.k === 'o') {
      window.open('https://outlook.live.com/calendar/0/deeplink/compose?path=%2Fcalendar%2Faction%2Fcompose&rru=addevent&subject=' + encodeURIComponent(t) + '&startdt=' + encodeURIComponent(s.toISOString()) + '&enddt=' + encodeURIComponent(en.toISOString()) + (allday ? '&allday=true' : '') + '&body=' + encodeURIComponent(det) + '&location=' + encodeURIComponent(loc), '_blank'); o.remove();
    } else if (b.dataset.k === 'a') {
      api('/api/ics_open', { title: t, start: s.toISOString(), end: (allday ? new Date(s.getTime() + 864e5) : en).toISOString(), desc: det, loc }).then(r => { if (r.ok) toast('Opened in Calendar. Press Add there.'); else window.open('/api/ics?' + new URLSearchParams({ title: t, start: s.toISOString(), end: en.toISOString(), desc: det, loc }), '_blank'); o.remove(); }).catch(er => toast(er.message));
    } else { window.open('/api/ics?' + new URLSearchParams({ title: t, start: s.toISOString(), end: (allday ? new Date(s.getTime() + 864e5) : en).toISOString(), desc: det, loc }), '_blank'); o.remove(); }
  };
}

/* ----- Settings: calendars & email ----- */
function connectSection(c) {
  if (!c) return '';
  const m = c.mail || {};
  const oaOn = c.oauth && Object.values(c.oauth).some(o => o.connected), calOn = c.ics.length > 0, mailOn = !!(m.host && m.has_pass);
  const grp = (title, open, body) => '<details class="alt stg"' + (open ? ' open' : '') + '><summary>' + title + '</summary>' + body + '</details>';
  return '<section><h4>Calendar &amp; email</h4><p class="hint" style="margin-bottom:10px">Read your meetings and emails inside highhxapp. highhxapp never changes your calendar or mail.</p>' + macCard(c, 'settings') +
    grp('Sign in with Google or Microsoft', oaOn, oauthCard(c, 'settings')) +
    grp('Add a calendar by link', calOn, c.ics.map((x, i) => '<div class="srow"><label>' + esc(x.name) + '<br><small>Calendar link added</small></label><button class="btn sm" data-rmcal="' + i + '">Remove</button></div>').join('') + '<div id="calset">' + calHelp().replace('<div class="card">', '<div>') + '</div>') +
    grp('Email with an app password', mailOn, mailOn ? '<div class="srow"><label>Email: ' + esc(m.user) + '<br><small>Connected</small></label><button class="btn sm" data-mailx="1">Disconnect</button></div><div class="srow"><label>Auto-save mail into highhxapp<br><small>Name of a Gmail label or folder, e.g. <b>highhxapp</b> or <b>[Gmail]/Starred</b>. New mail there becomes a note in the Email folder every 5 minutes. Leave empty to turn off.</small></label><input class="inl" id="mwatch" value="' + esc(m.watch || '') + '" style="width:150px"></div>' : '<div id="mset">' + mailHelp(m).replace('<div class="card">', '<div>') + '</div>') + '</section>';
}
function bindConnect(o, c) {
  if (!c) return; bindOauth(o, c, () => { o.close(); openSettings(); }); const set = o.querySelector('#calset'); if (set) bindCalAdd(set);
  const ms = o.querySelector('#mset'); if (ms) bindMailConnect(ms);
  o.querySelectorAll('[data-rmcal]').forEach(b => b.onclick = async () => { const cfg = await integ(true); await api('/api/integrations', { ics: cfg.ics.filter((x, i) => i !== +b.dataset.rmcal) }); await integ(true); o.close(); openSettings(); });
  const mx = o.querySelector('[data-mailx]'); if (mx) mx.onclick = async () => { await api('/api/integrations', { mail: { host: '', user: '', pass: '', watch: '' } }); await integ(true); o.close(); openSettings(); };
  const mw = o.querySelector('#mwatch'); if (mw) mw.onchange = async () => { await api('/api/integrations', { mail: { watch: mw.value.trim() } }); toast(mw.value.trim() ? 'Saved. New mail in that label will arrive as notes.' : 'Auto-save off'); };
}

/* ----- one-click sign in (Google / Microsoft) ----- */
const anyOA = c => c && ((c.mac && (c.mac.cal || c.mac.mail)) || (c.oauth && Object.values(c.oauth).some(o => o.connected)));
const OA_HELP = {
  google: '<ol class="steps"><li>Open <b>console.cloud.google.com</b> and make a new project (any name).</li><li>Menu → <i>APIs &amp; Services</i> → <i>Library</i>: turn on <b>Gmail API</b> and <b>Google Calendar API</b>.</li><li><i>OAuth consent screen</i>: choose External, fill the name and your email, add your own Gmail under <i>Test users</i>. Then press <b>Publish app</b> so you stay signed in (otherwise Google logs you out every 7 days).</li><li><i>Credentials</i> → Create credentials → <i>OAuth client ID</i> → type <b>Desktop app</b>. Copy the Client ID and Client secret here.</li></ol><small class="hint">When you sign in, Google says "app not verified". That is your own app, so press Advanced → Continue.</small>',
  ms: '<ol class="steps"><li>Open <b>entra.microsoft.com</b> (or portal.azure.com) → App registrations → <b>New registration</b>.</li><li>Name it anything. For account types choose <b>Personal Microsoft accounts and any organization</b>.</li><li>Redirect URI: choose <b>Public client / Mobile and desktop</b> and type <b>http://localhost</b>. Register.</li><li>Copy the <b>Application (client) ID</b> here. No secret is needed.</li></ol>'
};
function macCard(c, where) {
  if (!c || !c.mac || !c.mac.ok) return '';
  const row = (k, t, sub) => '<div class="oarow">' + (c.mac[k] ? '<span class="oaok">✓</span>' : '<span class="oaico">' + (k === 'cal' ? '📅' : '✉️') + '</span>') + '<span><b>' + t + '</b><br><small>' + sub + '</small></span>' + (c.mac[k] ? '<button class="btn sm" data-macoff="' + k + '">Turn off</button>' : '<button class="btn pri sm" data-macon="' + k + '">Allow access</button>') + '</div>';
  const intro = where === 'settings' ? '' : '<p style="margin:0 0 4px"><b>Use the accounts already on this Mac</b></p><p class="hint" style="margin:0 0 8px">If Gmail or Outlook is in your Mac\'s Calendar and Mail apps, press Allow. A Mac pop-up asks once. highhxapp only reads.</p>';
  return '<div class="card oacard">' + intro + (where === 'email' ? '' : row('cal', 'Calendar', 'Your Mac Calendar, with Google and Outlook calendars in it')) + (where === 'calendar' ? '' : row('mail', 'Email', 'Your Mac Mail inbox')) + '</div>';
}
function oauthCard(c, where) {
  if (!c || !c.oauth) return '';
  const rows = Object.entries(c.oauth).map(([p, o]) => {
    if (o.connected) return '<div class="oarow"><span class="oaok">✓</span><span><b>' + o.name + '</b><br><small>' + esc(o.email || 'Connected') + ' · calendar + email</small></span><button class="btn sm" data-oadis="' + p + '">Disconnect</button></div>';
    return '<div class="oarow"><span class="oaico">' + (p === 'google' ? 'G' : 'M') + '</span><span><b>' + o.name + '</b><br><small>' + (p === 'google' ? 'Gmail + Google Calendar' : 'Outlook mail + calendar') + '</small></span><button class="btn pri sm" data-oago="' + p + '">' + (o.has_client ? 'Sign in' : 'Set up') + '</button></div><div class="oaset hide" data-oaset="' + p + '">' + OA_HELP[p] + '<div class="mcf"><input class="inl" data-cid placeholder="Client ID">' + (p === 'google' ? '<input class="inl" data-csec placeholder="Client secret">' : '') + '<button class="btn pri" data-oasave="' + p + '">Save and sign in</button></div></div>';
  }).join('');
  const intro = where === 'settings' ? '' : '<p style="margin:0 0 4px"><b>' + (where === 'email' ? 'Read your email in highhxapp' : 'See your meetings in highhxapp') + '</b></p><p class="hint" style="margin:0 0 12px">Sign in once. highhxapp only reads, never changes or sends anything. Your login stays on this Mac.</p>';
  return '<div class="card oacard">' + intro + rows + '</div>';
}
function bindOauth(root, c, done) {
  root.querySelectorAll('[data-macon]').forEach(b => b.onclick = async () => { b.disabled = true; b.textContent = 'Waiting for the Mac pop-up…'; try { await api('/api/mac_test', { what: b.dataset.macon }); await integ(true); toast('Connected'); done(); } catch (e) { b.disabled = false; b.textContent = 'Allow access'; toast(e.message, 7000); } });
  root.querySelectorAll('[data-macoff]').forEach(b => b.onclick = async () => { await api('/api/integrations', { mac: { [b.dataset.macoff]: false } }); await integ(true); done(); });
  const go = async p => {
    try { const r = await api('/api/oauth_start?p=' + p); window.open(r.url, '_blank'); toast('Finish signing in in the browser window…', 4000);
      for (let i = 0; i < 90; i++) { await new Promise(r => setTimeout(r, 2000)); const n = await integ(true); if (n.oauth[p].connected) { toast('Connected to ' + n.oauth[p].name); return done(); } if (!root.isConnected) return; } } catch (e) { toast(e.message, 5000); }
  };
  root.querySelectorAll('[data-oago]').forEach(b => b.onclick = () => { const p = b.dataset.oago, o = c.oauth[p]; if (o.has_client) go(p); else root.querySelector('[data-oaset="' + p + '"]').classList.toggle('hide'); });
  root.querySelectorAll('[data-oasave]').forEach(b => b.onclick = async () => {
    const p = b.dataset.oasave, box = b.closest('.oaset'), id = box.querySelector('[data-cid]').value.trim(), sec = box.querySelector('[data-csec]');
    try { await api('/api/integrations', { oauth_cfg: { provider: p, client_id: id, ...(sec ? { client_secret: sec.value.trim() } : {}) } }); c.oauth[p].has_client = true; await go(p); } catch (e) { toast(e.message, 5000); }
  });
  root.querySelectorAll('[data-oadis]').forEach(b => b.onclick = async () => { await api('/api/integrations', { oauth_disconnect: b.dataset.oadis }); await integ(true); done(); });
}

/* ───── Home briefing ───── */
var homeSeq = 0;
async function renderHome() {
  const host = $('#home'); if (!host) return; const my = ++homeSeq, now = new Date();
  const hr = now.getHours(), greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  host.innerHTML = '<h1>' + greet + '</h1><div class="hsub">' + now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) + '</div><div class="hbtns" style="margin:-8px 0 18px"><button class="btn pri sm" id="hdaily">Open today\'s note</button><button class="btn sm" id="hnew">New note</button></div><div class="hgrid"><div class="hcard" id="hcal" style="display:none"></div><div class="hcard" id="hmail" style="display:none"></div><div class="hcard wide" id="htask"><h4>To-dos</h4><div class="hmuted">Loading…</div></div><div class="hcard wide" id="hrec"></div></div>';
  host.querySelector('#hdaily').onclick = openDaily; host.querySelector('#hnew').onclick = () => { try { newNote(); } catch (e) { $('#fQuick').click(); } };
  if(document.documentElement.dataset.shell)workspaceShell.decorateHome();
  const alive = () => my === homeSeq && host.isConnected && view === 'empty';
  try { Jot.cards(host.querySelector('.hgrid')); } catch (e) {}
  // recent notes
  const rec = allNotes().sort((a, b) => b.mtime - a.mtime).slice(0, 6);
  host.querySelector('#hrec').innerHTML = '<h4>Recent notes</h4>' + (rec.length ? rec.map(n => '<button type="button" class="hrow" data-p="' + esc(n.path) + '"><span class="hx">' + esc((n.props && n.props.icon ? n.props.icon + ' ' : '') + (n.title || 'Untitled')) + '</span><small>' + esc(n.folder) + '</small></button>').join('') : '<div class="hmuted">No notes yet.</div>');
  host.querySelector('#hrec').onclick = e => { const r = e.target.closest('[data-p]'); if (r) openNote(r.dataset.p); };
  // to-dos
  api('/api/briefing').then(r => {
    if (!alive()) return; const box = host.querySelector('#htask'), t0 = new Date(); t0.setHours(0, 0, 0, 0); const t1 = new Date(t0); t1.setDate(t1.getDate() + 1);
    const od = [], td = [], up = [], nd = [];
    r.tasks.forEach(t => { if (!t.due) nd.push(t); else { const d = new Date(t.due); (d < t0 ? od : d < t1 ? td : up).push(t); } });
    const row = (t, cls) => '<div class="hrow ' + cls + '" data-p="' + esc(t.path) + '" data-raw="' + esc(t.raw) + '"><button type="button" class="hck" data-done="1" aria-label="Mark task done" title="Mark done"></button><button type="button" class="hx hh-dashboard-task">' + esc(t.text) + '</button><span class="hd">' + (t.due ? (cls === 'od' ? 'Overdue · ' : '') + new Date(t.due).toLocaleString([], cls === 'today' ? { hour: 'numeric', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : esc(t.title)) + '</span></div>';
    const sec = (name, arr, cls, max) => arr.length ? '<div class="hmuted" style="margin-top:6px;font-weight:600">' + name + '</div>' + arr.slice(0, max).map(t => row(t, cls)).join('') : '';
    const body = sec('Overdue', od, 'od', 8) + sec('Today', td, 'today', 10) + sec('Coming up', up, '', 6) + sec('No date', nd, 'nd', 6);
    box.innerHTML = '<h4>To-dos <span class="sp"></span><span style="text-transform:none;letter-spacing:0">' + r.total + ' open</span></h4>' + (body || '<div class="hmuted">Nothing to do. Add one with <b>- [ ]</b> in any note, and put <b>@tomorrow 9am</b> after it to get a reminder.</div>');
    box.onclick = async e => { const row = e.target.closest('.hrow'); if (!row) return;
      if (e.target.closest('[data-done]')) { try { await api('/api/task_done', { path: row.dataset.p, raw: row.dataset.raw }); row.classList.add('done'); e.target.closest('[data-done]').innerHTML = '✓'; setTimeout(() => row.remove(), 700); if (cur && cur.path === row.dataset.p) openNote(row.dataset.p); } catch (er) { toast(er.message); } }
      else openNote(row.dataset.p); };
  }).catch(e => { const b = host.querySelector('#htask'); if (b) b.innerHTML = '<h4>To-dos</h4><div class="hmuted">' + esc(e.message) + '</div>'; });
  // meetings + mail only if connected
  const cfg = await integ(); if (!alive()) return;
  const hasCal = (cfg.ics && cfg.ics.length) || anyOA(cfg), hasMail = anyOA(cfg) || (cfg.mail && cfg.mail.host && cfg.mail.has_pass);
  if (hasCal) {
    const c = host.querySelector('#hcal'); c.style.display = ''; c.innerHTML = '<h4>Today\'s meetings <span class="sp"></span><a id="hag">Calendar →</a></h4><div class="hmuted">Loading…</div>'; c.querySelector('#hag').onclick = () => openAgenda();
    const d = dlocal(now);
    api('/api/cal?auto=1&from=' + d + '&to=' + d).then(r => {
      if (!alive()) return; const evs = r.events.filter(ev => ev.allday || new Date(ev.end || ev.start) > now);
      c.querySelector('.hmuted').outerHTML = evs.length ? evs.slice(0, 6).map((ev, i) => '<div class="hrow" data-i="' + i + '"><span class="ht">' + (ev.allday ? 'All day' : tfmt(evDate(ev))) + '</span><span class="hx">' + esc(ev.title) + '</span>' + (ev.link ? '<small data-join="1" style="color:var(--acc)">Join</small>' : '') + '</div>').join('') : '<div class="hmuted">No more meetings today.</div>';
      c.onclick = e => { const row = e.target.closest('.hrow'); if (!row) return; const ev = evs[+row.dataset.i]; if (e.target.closest('[data-join]')) window.open(ev.link, '_blank'); else meetNote(ev); };
    }).catch(e => { c.querySelector('.hmuted').textContent = e.message; });
  }
  if (hasMail) {
    const m = host.querySelector('#hmail'); m.style.display = ''; m.innerHTML = '<h4>Unread email <span class="sp"></span><a id="hml">Inbox →</a></h4><div class="hmuted">Loading…</div>'; m.querySelector('#hml').onclick = () => openMail();
    api('/api/mail?auto=1&n=12').then(r => {
      if (!alive()) return; const un = r.items.filter(i => i.unread).slice(0, 5);
      m.querySelector('.hmuted').outerHTML = un.length ? un.map(it => '<div class="hrow"><span class="hx"><span class="hunr"></span>' + esc((it.from.replace(/<.*>/, '').replace(/"/g, '').trim() || it.from) + ' — ' + it.subject) + '</span></div>').join('') : '<div class="hmuted">Inbox is clear.</div>';
      m.onclick = () => openMail();
    }).catch(e => { m.querySelector('.hmuted').textContent = e.message; });
  }
}

setTimeout(() => { api('/api/clipkey').then(r => { window.__clipKey = r.key; }).catch(() => {}); }, 400);

/* ───────── backups, about, privacy, updates ───────── */
var ABOUT = null;
function fmtDate(t) { return new Date(t * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); }
function backupSection() {
  return '<section><h4>Backups</h4><p class="hint" style="margin-bottom:10px">highhxapp saves a copy of your notes once a day, and before it installs a new version. Copies are zip files that stay on this Mac. Your email passwords and sign-in tokens are not included.</p>' +
    '<div class="srow"><label id="bkInfo">Loading…</label><span><button class="btn sm" id="bkNow">Back up now</button> <button class="btn sm" id="bkShow">Show in Finder</button></span></div><div id="bkList"></div></section>';
}
function aboutSection() {
  return '<section><h4>About</h4><div class="srow"><label><b>highhxapp <span id="abVer">…</span></b><br><small id="abSub">Your notes stay on your Mac. No accounts, no tracking.</small></label><button class="btn sm" id="abUpd">Check for updates</button></div>' +
    '<div class="srow"><label>Check for updates automatically<br><small>Asks GitHub once a day if a new version is out.</small></label><button class="sw2' + (store.get('updchk', true) ? ' on' : '') + '" id="abAuto"></button></div>' +
    '<div class="srow"><label>Something wrong?<br><small>Copies facts about your setup (no note text, no passwords) so you can paste them into a report.</small></label><span><button class="btn sm" id="abDiag">Copy diagnostics</button> <button class="btn sm" id="abRep">Report a problem</button></span></div>' +
    '<div class="srow"><label>Privacy and open-source licenses</label><span><button class="btn sm" id="abPriv">Privacy</button> <button class="btn sm" id="abLic">Licenses</button></span></div></section>';
}
async function bindAbout(o) {
  const q = s => o.querySelector(s); if (!q('#abUpd')) return;
  const fillBk = async () => { try { const r = await api('/api/backups'); const it = r.items; q('#bkInfo').innerHTML = it.length ? 'Last backup: ' + esc(fmtDate(it[0].t)) + '<br><small>' + it.length + ' saved in ' + esc(r.dir) + '</small>' : 'No backup yet<br><small>' + esc(r.dir) + '</small>';
    q('#bkList').innerHTML = it.slice(0, 5).map(b => '<div class="srow"><label><small>' + esc(fmtDate(b.t)) + ' · ' + sizeStr(b.size) + ' · ' + esc(b.name.replace(/^jot-\d+-\d+-/, '').replace('.zip', '')) + '</small></label><button class="btn sm" data-rs="' + esc(b.name) + '">Restore to a new folder</button></div>').join(''); } catch (e) { q('#bkInfo').textContent = e.message; } };
  fillBk();
  q('#bkNow').onclick = async () => { q('#bkNow').textContent = 'Backing up…'; try { const r = await api('/api/backup', {}); toast('Backed up ' + r.files + ' files'); } catch (e) { toast(e.message, 5000); } q('#bkNow').textContent = 'Back up now'; fillBk(); };
  q('#bkShow').onclick = async () => { const r = await api('/api/backup_reveal', {}).catch(e => ({ ok: false })); if (!r.ok) toast('Backups are in ' + (r.dir || 'Library/Application Support/highhxapp/Backups')); };
  q('#bkList').onclick = async e => { const b = e.target.closest('[data-rs]'); if (!b) return; if (!await confirmBox('Unpack this backup into a new folder next to your Notes folder? Your current notes are not touched.', 'Restore')) return; try { const r = await api('/api/backup_restore', { name: b.dataset.rs }); toast('Restored to ' + r.dir, 8000); await api('/api/backup_reveal', { path: r.dir }).catch(() => {}); } catch (er) { toast(er.message, 5000); } };
  try { ABOUT = ABOUT || await api('/api/about'); } catch (e) { ABOUT = { version: '?', repo: '' }; }
  q('#abVer').textContent = ABOUT.version + ' (' + (D.build || ABOUT.build) + ')';
  q('#abAuto').onclick = () => { const on = !store.get('updchk', true); store.set('updchk', on); q('#abAuto').classList.toggle('on', on); };
  q('#abUpd').onclick = async () => { q('#abUpd').textContent = 'Checking…'; try { const r = await WorkspacePlatform.update.check(); if (!r.enabled) toast('Update checks are not set up for this copy of highhxapp.', 5000); else if (r.newer) showUpdate(r); else toast('You have the newest version (' + r.version + ').'); } catch (e) { toast(e.message, 5000); } q('#abUpd').textContent = 'Check for updates'; };
  q('#abUpd').after(highhButton('Release notes',()=>ApplicationRoutes.open('release-notes')));
  const rollback=projectButton('Roll back application update',async()=>{
    if(!await confirmBox('Restart with the previous verified application bundle?','Roll back'))return;
    try{await WorkspacePlatform.update.rollback();toast('Restarting with the previous application.');}
    catch(error){toast(error.message,5000);}
  });
  if(nat&&['direct','store'].includes(window.highhxDistribution)){
    q('#abAuto').closest('.srow').hidden=true;
    q('#abUpd').onclick=()=>post({type:'checkUpdates'});
    q('#abSub').textContent=window.highhxDistribution==='store'?'Managed by the Mac App Store':'Configure automatic checks and update channels in the application menu.';
  }else if(nat)q('#abUpd').after(rollback);
  q('#abDiag').onclick = async () => { try { const r = await api('/api/diagnostics'); await navigator.clipboard.writeText(r.text); toast('Copied. Paste it into your report.'); } catch (e) { toast(e.message); } };
  q('#abRep').onclick = () => openFeedback();
  q('#abPriv').onclick = async () => { const r = await api('/api/licenses'); docBox('Privacy', r.privacy); };
  q('#abLic').onclick = async () => { const r = await api('/api/licenses'); docBox('Open-source licenses', r.licenses); };
}
function docBox(title, md) {
  const o = overlay('docbox', '<h3 style="margin:0 0 10px">' + esc(title) + '</h3><div class="docbody md"></div><div style="text-align:right;margin-top:10px"><button class="btn" id="dbx">Close</button></div>', 'docdlg'); o.querySelector('.docbody').innerHTML = MD.render(md, { resolve: () => null }); o.querySelector('#dbx').onclick = o.close;
}
function showUpdate(r) {
  const o = overlay('upd', '<h3 style="margin:0 0 8px">highhxapp ' + esc(r.latest) + ' is available</h3><p class="hint">You have ' + esc(r.version) + '. Your notes are not touched by an update.</p><div class="docbody md" style="max-height:240px"></div><div id="upm" class="hint" style="margin-top:8px"></div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" id="ux">Later</button>' + (r.canInstall ? '' : '<button class="btn" id="ug">Download</button>') + (r.canInstall ? '<button class="btn pri" id="ui">Update &amp; restart</button>' : '') + '</div>');
  o.querySelector('.docbody').innerHTML = MD.render(r.notes || '', { resolve: () => null }); o.querySelector('#ux').onclick = o.close;
  const g = o.querySelector('#ug'); if (g) g.onclick = () => { window.open(r.url, '_blank'); o.close(); };
  const u = o.querySelector('#ui'); if (u) u.onclick = async () => { u.disabled = true; o.querySelector('#ux').disabled = true; const m = o.querySelector('#upm'); m.textContent = 'Downloading…';
    const t = setInterval(async () => { try { const s = await api('/api/update_state'); if (s.phase) m.textContent = s.phase; } catch (e) {} }, 700);
    try { await WorkspacePlatform.update.install(); m.textContent = 'Installing. highhxapp will close and reopen by itself…'; }
    catch (err) { clearInterval(t); m.innerHTML = '<span style="color:var(--danger)">' + esc(err.message) + '</span>'; u.disabled = false; o.querySelector('#ux').disabled = false; u.textContent = 'Try again'; } };
}
async function updateCheckQuiet() { try { if (!store.get('updchk', true)) return; const r = await WorkspacePlatform.update.check(); if (r.enabled && r.newer && store.get('updskip', '') !== r.latest) { store.set('updskip', r.latest); toast('highhxapp ' + r.latest + ' is available.', 12000); setTimeout(() => showUpdate(r), 400); } } catch (e) {} }
setTimeout(async () => { const last = +store.get('updlast', 0); if (Date.now() - last > 6 * 3600 * 1000) { store.set('updlast', Date.now()); updateCheckQuiet(); } setInterval(() => { store.set('updlast', Date.now()); updateCheckQuiet(); }, 6 * 3600 * 1000); }, 9000);
setTimeout(async () => { try { const v = (typeof D !== 'undefined' && D.version) || ''; const seen = store.get('seenver', ''); if (v) { store.set('seenver', v); if (seen && seen !== v) { const r = await api('/api/whatsnew?v=' + encodeURIComponent(v)); if (r.notes) { const o = overlay('wn', '<h3 style="margin:0 0 8px">Updated to ' + esc(v) + '</h3><div class="docbody md" style="max-height:300px"></div><div style="text-align:right;margin-top:12px"><button class="btn pri" id="wx">Got it</button></div>'); o.querySelector('.docbody').innerHTML = MD.render(r.notes, { resolve: () => null }); o.querySelector('#wx').onclick = o.close; } } } } catch (e) {} }, 3500);

/* ---------- first-run setup: one permission at a time ---------- */
const PERM_STEPS = [
  { k: 'cal', ico: '📅', t: 'Calendar', d: 'Show your meetings on Home and in the Agenda. highhxapp only reads. Your Mac will ask once; press OK.' },
  { k: 'mail', ico: '✉️', t: 'Mail', d: 'Read your inbox inside highhxapp and turn emails into notes. highhxapp only reads. Your Mac will ask once; press OK.' }
];
async function permWizard(force) {
  const c = await integ(true);
  if (!c.mac || !c.mac.ok) return;
  if (!force && store.get('permdone', false)) return;
  const todo = PERM_STEPS.filter(s => !c.mac[s.k]);
  store.set('permdone', true);
  if (!todo.length) return;
  let i = 0;
  const o = overlay('permw', '', 'permdlg');
  const draw = (busy) => {
    if (i >= todo.length) { o.querySelector('.dlg').innerHTML = '<h3 style="margin:0 0 6px">All set</h3><p class="hint">You can change this any time in Settings → Connections.</p><div class="btns"><button class="btn pri" data-a="x">Start</button></div>'; return; }
    const s = todo[i];
    o.querySelector('.dlg').innerHTML = '<p class="hint" style="margin:0 0 6px">Step ' + (i + 1) + ' of ' + todo.length + '</p><div style="font-size:34px;line-height:1">' + s.ico + '</div><h3 style="margin:8px 0 4px">Allow ' + s.t + '?</h3><p class="hint" style="margin:0 0 14px">' + s.d + '</p><div class="btns"><button class="btn" data-a="skip"' + (busy ? ' disabled' : '') + '>Not now</button><button class="btn pri" data-a="allow"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Waiting for the Mac pop-up…' : 'Allow ' + s.t) + '</button></div>';
  };
  o.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.a === 'x') return o.remove();
    if (b.dataset.a === 'skip') { i++; return draw(); }
    if (b.dataset.a === 'allow') {
      draw(true);
      try { await api('/api/mac_test', { what: todo[i].k }); toast(todo[i].t + ' connected'); } catch (err) { toast(err.message, 7000); }
      i++; draw();
    }
  };
  draw();
}


