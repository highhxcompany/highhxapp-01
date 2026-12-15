/* Share wikilink resolution between the graph, note previews and relationship panels. */
const linkKey = title => title.trim().toLowerCase().replace(/\.md$/, '');

function noteAliases(note) {
  const aliases = note?.props?.aliases;
  return (Array.isArray(aliases) ? aliases : typeof aliases === 'string' ? aliases.split(',') : [])
    .filter(alias => typeof alias === 'string' && alias.trim()).map(alias => alias.trim());
}

function relationshipIndex(notes) {
  const names = new Map(), paths = new Map();
  for (const note of notes) {
    paths.set(linkKey(note.path), note);
    for (const name of new Set([note.title, ...noteAliases(note)].map(linkKey))) {
      if (!names.has(name)) names.set(name, []);
      names.get(name).push(note);
    }
  }
  const resolve = (title, folder) => {
    const key = linkKey(title.split(/[|#]/, 1)[0]);
    if (!key) return null;
    const matches = names.get(key) || [];
    const nearby = matches.filter(note => note.folder === folder);
    return paths.get(linkKey(folder + '/' + key)) || paths.get(key)
      || (nearby.length === 1 ? nearby[0] : matches.length === 1 ? matches[0] : null);
  };
  const edges = [];
  for (const note of notes) {
    const targets = new Set();
    for (const line of markdownProse(note.text)) {
      for (const link of line.matchAll(/(?<!\\)\[\[([^\]\n]+)\]\]/g)) {
        const target = resolve(link[1], note.folder);
        if (target && target.path !== note.path) targets.add(target.path);
      }
    }
    for (const to of targets) edges.push([note.path, to]);
  }
  return { notes, resolve, edges };
}

function* markdownProse(source) {
  let fence = null;
  for (const line of source.split('\n')) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = null;
    } else if (!fence) {
      yield line.replace(/(`+).*?\1/g, '');
    }
  }
}

let relationTree, cachedRelations;
function noteRelations() {
  if (relationTree !== D) {
    relationTree = D;
    cachedRelations = relationshipIndex(allNotes());
  }
  return cachedRelations;
}

function unlinkedMentions(notes, path, title) {
  if (!title) return [];
  const names = [title, ...noteAliases(noteBy(path))];
  const escapePattern = term => [...term].map(c => '+*?.^$()[]{}|\\'.includes(c) ? '\\' + c : c).join('');
  const pattern = new RegExp('(?:^|[^\\p{L}\\p{N}_])(?:' + names.map(escapePattern).join('|')
    + ')(?=$|[^\\p{L}\\p{N}_])', 'iu');
  return notes.filter(note => {
    if (note.path === path) return false;
    for (const line of markdownProse(note.text)) {
      if (pattern.test(line.replace(/\[\[[^\]]+\]\]/g, ' '))) return true;
    }
    return false;
  });
}

async function editNoteAliases() {
  if (!cur || D.role === 'view') return;
  const path = cur.path;
  const value = await promptBox('Note aliases, separated by commas', noteAliases(cur).join(', '), 'Save', true);
  if (value === null || cur?.path !== path) return;
  try {
    await flush();
    if (dirty || cur?.hold || cur?.path !== path) return;
    const aliases = [...new Set(value.split(',').map(alias => alias.trim()).filter(Boolean))];
    const result = await api('/api/props', { path, props: { aliases: aliases.length ? aliases : null } });
    if (cur?.path === path) { cur.props = result.props; cur.mtime = result.mtime; }
    await loadTree();
  } catch (error) {
    toast(error.message);
  }
}

function openKnowledgeGraph(initialPath = '') {
  if ($('#knowledge')) return;
  const dialog = overlay('knowledge', `
    <header class="knowledge-head"><h2 id="knowledge-title">Knowledge graph</h2>
      <button class="btn sm" data-close>Close</button></header>
    <div class="knowledge-filters">
      <label>Folder <select aria-label="Folder" data-folder><option value="">All folders</option></select></label>
      <label>Tag <input data-tag placeholder="e.g. research"></label>
      <label>Property <input data-property placeholder="e.g. status=done"></label>
      <button class="btn sm" data-overview aria-pressed="false">Whole graph</button>
      <button class="btn sm" data-global>Show all notes</button>
    </div>
    <div class="knowledge-body"><div class="knowledge-stage"><canvas aria-hidden="true"></canvas></div>
      <div class="knowledge-list"></div></div>
    <footer class="knowledge-footer">
      <p class="knowledge-status" aria-live="polite"></p>
      <button class="btn sm" data-previous>Previous graph page</button>
      <button class="btn sm" data-next>Next graph page</button>
    </footer>`, 'knowledge-dialog');
  const frame = dialog.querySelector('.dlg');
  frame.setAttribute('role', 'dialog');
  frame.setAttribute('aria-modal', 'true');
  frame.setAttribute('aria-labelledby', 'knowledge-title');
  const close = dialog.querySelector('[data-close]');
  const folder = dialog.querySelector('[data-folder]');
  const tag = dialog.querySelector('[data-tag]');
  const property = dialog.querySelector('[data-property]');
  const global = dialog.querySelector('[data-global]');
  const stage = dialog.querySelector('.knowledge-stage');
  const canvas = stage.querySelector('canvas');
  const links = dialog.querySelector('.knowledge-list');
  const status = dialog.querySelector('.knowledge-status');
  const previousPage=dialog.querySelector('[data-previous]');
  const nextPage=dialog.querySelector('[data-next]');
  const overview=dialog.querySelector('[data-overview]');
  const pageSize=80;
  let allPages=false;
  overview.onclick=()=>{allPages=!allPages;draw();};
  let localPath=initialPath, page=0;
  const { notes: indexedNotes, edges } = noteRelations();
  const notes = [...indexedNotes].sort((a, b) => a.path.localeCompare(b.path));
  for (const name of new Set(notes.map(note => note.folder))) folder.add(new Option(name, name));

  function draw() {
    const [key, ...values] = property.value.trim().split('=');
    const expected = values.join('=').trim().toLowerCase();
    const neighbors = new Set([localPath]);
    for (const [from, to] of edges) {
      if (from === localPath) neighbors.add(to);
      if (to === localPath) neighbors.add(from);
    }
    const matchTag = tag.value.trim().toLowerCase().replace(/^#/, '');
    const filtered = notes.filter(note => {
      const props = note.props || {};
      return (!localPath || neighbors.has(note.path))
        && (!folder.value || note.folder === folder.value)
        && (!matchTag || note.tags.includes(matchTag))
        && (!key || (Object.hasOwn(props, key.trim()) &&
                    (!values.length || String(props[key.trim()]).toLowerCase() === expected)));
    });
    const pageCount=Math.max(1,Math.ceil(filtered.length/pageSize));
    page=Math.min(page,pageCount-1);
    const shown=filtered.slice(page*pageSize,(page+1)*pageSize);
    overview.hidden=pageCount===1;
    overview.setAttribute('aria-pressed',String(allPages));
    overview.textContent=allPages?'Page graph':'Whole graph';
    previousPage.hidden=nextPage.hidden=pageCount===1;
    previousPage.disabled=page===0;
    nextPage.disabled=page===pageCount-1;
    const box = stage.getBoundingClientRect(), scale = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(box.width * scale));
    canvas.height = Math.max(1, Math.round(box.height * scale));
    const context = canvas.getContext('2d');
    context.scale(scale, scale);
    context.strokeStyle = getComputedStyle(stage).getPropertyValue('--mute').trim();
    context.globalAlpha = 0.5;
    const positions = new Map();
    for (const node of stage.querySelectorAll('button')) node.remove();
    links.replaceChildren();
    const entire=allPages&&pageCount>1;
    const nodes=entire?filtered:shown;
    const pagePaths=new Set(shown.map(note=>note.path));
    const select=note=>{localPath=note.path;page=0;draw();global.focus();};
    canvas.onclick=null;
    canvas.style.cursor='';
    if(entire){
      canvas.style.cursor='crosshair';
      canvas.onclick=event=>{
        let distance=100,nearest;
        for(const note of nodes){
          const [x,y]=positions.get(note.path);
          const d=(x-event.offsetX)**2+(y-event.offsetY)**2;
          if(d<distance){distance=d;nearest=note;}
        }
        if(nearest)select(nearest);
      };
    }
    nodes.forEach((note,index)=>{
      if(entire){
        const radius=Math.sqrt((index+0.5)/nodes.length)*0.46,angle=index*2.39996323;
        positions.set(note.path,[box.width*(0.5+radius*Math.cos(angle)),box.height*(0.5+radius*Math.sin(angle))]);
        if(!pagePaths.has(note.path))return;
      }
      const angle = 2 * Math.PI * index / Math.max(1, shown.length) - Math.PI / 2;
      const x = box.width / 2 + (shown.length === 1 ? 0 : Math.cos(angle) * box.width * 0.42);
      const y = box.height / 2 + (shown.length === 1 ? 0 : Math.sin(angle) * box.height * 0.40);
      if(!entire)positions.set(note.path, [x, y]);
      const node = document.createElement('button');
      node.className = 'knowledge-node';
      node.style.left = positions.get(note.path)[0] + 'px';
      node.style.top = positions.get(note.path)[1] + 'px';
      node.title = note.path;
      node.setAttribute('aria-label', 'Focus graph on ' + note.title);
      const row = document.createElement('button');
      row.className = 'btn sm';
      row.textContent = note.title;
      row.title = note.path;
      node.onclick=()=>select(note);
      row.onclick = () => { dialog.close(); openNote(note.path); };
      stage.append(node);
      links.append(row);
    });
    let count = 0;
    for (const [from, to] of edges) {
      if (!positions.has(from) || !positions.has(to)) continue;
      context.beginPath();
      context.moveTo(...positions.get(from));
      context.lineTo(...positions.get(to));
      context.stroke();
      count++;
    }
    if(entire){
      context.globalAlpha=0.82;
      context.fillStyle=getComputedStyle(stage).color;
      for(const [path,[x,y]] of positions)if(!pagePaths.has(path))context.fillRect(x-2,y-2,4,4);
    }
    const local = notes.find(note => note.path === localPath);
    status.textContent = (local ? local.title + ' · ' : '')
      + (entire?'Whole graph · list shows ':'') + shown.length + ' of ' + filtered.length + ' notes · ' + count + (entire?' links across all pages':' links')
      + (pageCount>1?' on page '+(page+1)+' of '+pageCount:'');
    global.hidden = !localPath;
  }
  const trigger = document.activeElement;
  const observer = new ResizeObserver(draw);
  observer.observe(stage);
  const closeOverlay = dialog.close;
  dialog.close = () => { observer.disconnect(); closeOverlay(); trigger?.focus(); };
  close.onclick = dialog.close;
  const applyFilters=()=>{page=0;draw();};
  global.onclick=()=>{localPath='';applyFilters();close.focus();};
  previousPage.onclick=()=>{page--;draw();if(previousPage.disabled)nextPage.focus();};
  nextPage.onclick=()=>{page++;draw();if(nextPage.disabled)previousPage.focus();};
  folder.onchange=tag.oninput=property.oninput=applyFilters;
  draw();
  close.focus();
}

$('#fGraph').onclick = () => openKnowledgeGraph();
$('#bGraph').onclick = () => { if (cur) openKnowledgeGraph(cur.path); };
