/* Obsidian-style heading and explicit block anchors in portable Markdown. */
function splitNoteReference(value) {
  const [name, ...anchor] = value.split('|', 1)[0].split('#');
  return { name: name.trim(), anchor: anchor.join('#').trim() };
}

function locateNoteFragment(content, anchor) {
  if (!anchor) return content;
  const lines = content.split('\n');
  const headings = [];
  let fence = '';
  let block = -1;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = '';
      continue;
    }
    if (fence) continue;
    const heading = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (heading) headings.push({ index, depth: heading[1].length, title: heading[2] });
    if (anchor[0] === '^' && line.match(/(?:^|\s)\^([\w-]+)\s*$/)?.[1] === anchor.slice(1)) {
      block = index;
      break;
    }
  }
  if (anchor[0] === '^') {
    if (block < 0) return null;
    const lastLine = lines[block].replace(/(?:^|\s)\^[\w-]+\s*$/, '');
    if (lastLine.trim()) return lastLine;
    let end = block;
    while (end > 0 && !lines[end - 1].trim()) end--;
    let start = end;
    while (start > 0 && lines[start - 1].trim()) start--;
    return lines.slice(start, end).join('\n');
  }
  const index = headings.findIndex(heading => linkKey(heading.title) === linkKey(anchor));
  if (index < 0) return null;
  const start = headings[index];
  const stop = headings.slice(index + 1).find(heading => heading.depth <= start.depth);
  return lines.slice(start.index, stop?.index ?? lines.length).join('\n');
}

function resolveNoteReference(reference, origin) {
  const { name, anchor } = splitNoteReference(reference);
  const note = name ? noteRelations().resolve(name, parentFolder(origin)) : noteBy(origin);
  return { note, name, anchor };
}

async function jumpToNoteAnchor(path, anchor) {
  await openNote(path);
  if (cur?.path !== path || !anchor) return;
  const normalize = text => text.trim().toLocaleLowerCase();
  const host = $('#blocks');
  const target = anchor.startsWith('^')
    ? [...host.querySelectorAll('[data-block-anchor]')].find(node => node.dataset.blockAnchor === anchor.slice(1))
    : [...host.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(node => normalize(node.textContent) === normalize(anchor));
  if (target) target.scrollIntoView({ block: 'start' });
  else toast('The referenced heading or block is missing');
}

function hydrateNoteEmbeds(host, origin, chain = new Set([origin]), remaining = { count: 24 }) {
  const pending=[];
  const nodes = [...host.querySelectorAll('.note-embed[data-ref]')];
  for (const node of nodes) {
    if (node.hasAttribute('data-sync')) { wireSyncedBlock(node,origin); continue; }
    if (node.dataset.ref.startsWith('database:')) { hydrateDatabaseEmbed(node,node.dataset.ref); continue; }
    if (node.dataset.ref.startsWith('query:')) { hydrateQueryEmbed(node,node.dataset.ref); continue; }
    if (node.dataset.ref.startsWith('workbook:')) { hydrateWorkbookChart(node,node.dataset.ref); continue; }
    const { note, anchor } = resolveNoteReference(node.dataset.ref, origin);
    const content = node.querySelector('.note-embed-body');
    if (!note) { content.textContent = 'Referenced note was not found'; node.querySelector('a').removeAttribute('href'); continue; }
    node.querySelector('a').onclick = async event => {
      event.preventDefault();
      event.stopPropagation();
      await jumpToNoteAnchor(note.path, anchor);
    };
    if (chain.has(note.path) || chain.size >= 5 || remaining.count-- <= 0) {
      content.textContent = 'Nested preview stopped here. Open the note to continue.';
      continue;
    }
    pending.push(api('/api/note?path=' + encodeURIComponent(note.path)).then(result => {
      if (!node.isConnected) return;
      if (result.content.length > 200000) { content.textContent = 'Open this note to read the full document'; return; }
      const fragment = locateNoteFragment(result.content, anchor);
      if (fragment === null) { content.textContent = 'Referenced heading or block was not found'; return; }
      content.innerHTML = MD.render(fragment, {
        resolve: value => Boolean(resolveNoteReference(value, note.path).note), embeds: true,
      });
      content.addEventListener('click', event => {
        const link = event.target.closest('a.wl');
        if (!link) return;
        event.preventDefault();
        event.stopPropagation();
        const target = resolveNoteReference(link.dataset.t, note.path);
        if (target.note) jumpToNoteAnchor(target.note.path, target.anchor);
        else toast('Referenced note was not found');
      });
      return Promise.all([hydrateNoteDiagrams(content),
        hydrateNoteEmbeds(content, note.path, new Set([...chain, note.path]), remaining)]);
    }).catch(error => {
      content.textContent = error.message;
    }));
  }
  return Promise.all(pending);
}


function followNoteFootnote(link, host) {
  const target = [...host.querySelectorAll('[data-footnote-definition]')]
    .find(item => item.dataset.footnoteDefinition === link.dataset.footnote);
  if (target) target.scrollIntoView({ block: 'center' });
  else toast('Footnote definition not found');
}

function enablePreviewFootnotes(host) {
  host.addEventListener('click', event => {
    const link = event.target.closest('.footnote-ref');
    if (!link) return;
    event.preventDefault();
    followNoteFootnote(link, host);
  });
}
