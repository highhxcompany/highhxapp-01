/* Review and present the current note without changing its stored Markdown. */
function compareNoteVersions(previous, current) {
  const left = previous.split('\n'), right = current.split('\n');
  const rows = [];
  let start = 0, endLeft = left.length, endRight = right.length;
  while (start < endLeft && start < endRight && left[start] === right[start]) {
    rows.push([left[start], right[start], false]);
    start++;
  }
  while (endLeft > start && endRight > start && left[endLeft - 1] === right[endRight - 1]) {
    endLeft--; endRight--;
  }
  const oldLines = left.slice(start, endLeft), newLines = right.slice(start, endRight);
  if (oldLines.length * newLines.length > 250000) {
    for (let i = 0; i < Math.max(oldLines.length, newLines.length); i++) {
      rows.push([oldLines[i], newLines[i], oldLines[i] !== newLines[i]]);
    }
  } else {
    const lcs = Array.from({ length: oldLines.length + 1 },
      () => new Uint16Array(newLines.length + 1));
    for (let a = oldLines.length - 1; a >= 0; a--) {
      for (let b = newLines.length - 1; b >= 0; b--) {
        lcs[a][b] = oldLines[a] === newLines[b] ? 1 + lcs[a + 1][b + 1]
          : Math.max(lcs[a + 1][b], lcs[a][b + 1]);
      }
    }
    let a = 0, b = 0;
    while (a < oldLines.length || b < newLines.length) {
      if (a < oldLines.length && b < newLines.length && oldLines[a] === newLines[b]) {
        rows.push([oldLines[a++], newLines[b++], false]);
      } else if (b >= newLines.length || (a < oldLines.length && lcs[a + 1][b] >= lcs[a][b + 1])) {
        rows.push([oldLines[a++], undefined, true]);
      } else {
        rows.push([undefined, newLines[b++], true]);
      }
    }
  }
  for (let a = endLeft, b = endRight; a < left.length; a++, b++) rows.push([left[a], right[b], false]);
  return rows;
}

function openVersionComparison(previous, current, labels = {}) {
  const dialog = overlay('note-diff', `
    <header class="knowledge-head"><h2></h2><button class="btn sm" data-close>Close</button></header>
    <div class="note-diff-columns" role="table" aria-label="Version differences">
      <div class="diff-headings" role="row"><b role="columnheader">Earlier version</b><b role="columnheader">Current note</b></div>
    </div>`, 'source-dialog');
  const frame = dialog.querySelector('.dlg');
  frame.setAttribute('role', 'dialog');
  const heading = labels.title || 'Compare Markdown';
  frame.setAttribute('aria-label', heading);
  frame.querySelector('h2').textContent = heading;
  const headers = frame.querySelectorAll('[role="columnheader"]');
  if (labels.left) headers[0].textContent = labels.left;
  if (labels.right) headers[1].textContent = labels.right;
  const columns = dialog.querySelector('.note-diff-columns');
  const fragment = document.createDocumentFragment();
  for (const [before, after, changed] of compareNoteVersions(previous, current)) {
    const row = document.createElement('div');
    row.setAttribute('role', 'row');
    const append = (text, kind, sign) => {
      const cell = document.createElement('div');
      cell.setAttribute('role', 'cell');
      cell.className = changed && text !== undefined ? kind : '';
      cell.textContent = text === undefined ? '' : (changed ? sign + ' ' : '  ') + text;
      row.append(cell);
    };
    append(before, 'diff-removed', '−');
    append(after, 'diff-added', '+');
    fragment.append(row);
  }
  columns.append(fragment);
  dialog.querySelector('[data-close]').onclick = dialog.close;
  dialog.querySelector('[data-close]').focus();
}

function markdownSlides(content) {
  const slides = [];
  let lines = [], fence = '';
  for (const line of content.split('\n')) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = '';
    }
    if (!fence && /^---\s*$/.test(line) && lines.some(part => part.trim())) {
      slides.push(lines.join('\n'));
      lines = [];
    } else lines.push(line);
  }
  if (lines.some(line => line.trim())) slides.push(lines.join('\n'));
  return slides;
}

async function presentNote() {
  if (!cur || $('#note-presentation')) return;
  await flush();
  if (!cur || dirty || cur.hold) return;
  const path = cur.path;
  try {
    const result = await api('/api/note?path=' + encodeURIComponent(path));
    if (cur?.path !== path) return;
    const slides = markdownSlides(result.content);
    if (!slides.length) return toast('Add Markdown before presenting this note');
    const dialog = overlay('note-presentation', `
      <div class="presentation-content md"></div>
      <div class="presentation-controls">
        <button class="btn" data-prev>Previous</button>
        <span data-position aria-live="polite"></span>
        <button class="btn" data-next>Next</button>
        <button class="btn" data-close>Exit presentation</button>
      </div>`, 'presentation-dialog');
    const frame = dialog.querySelector('.dlg');
    frame.setAttribute('role', 'dialog');
    frame.setAttribute('aria-modal', 'true');
    frame.setAttribute('aria-label', 'Markdown presentation');
    const content = dialog.querySelector('.presentation-content');
    enablePreviewFootnotes(content);
    const previous = dialog.querySelector('[data-prev]');
    const next = dialog.querySelector('[data-next]');
    const close = dialog.querySelector('[data-close]');
    let index = 0;
    function go(number) {
      index = Math.max(0, Math.min(slides.length - 1, number));
      const lines = slides[index].split('\n');
      if (index === 0 && lines[0] && !/^\s*[#>\-]/.test(lines[0])) lines[0] = '# ' + lines[0];
      content.innerHTML = MD.render(lines.join('\n'), { resolve: wikiResolve });
      hydrateNoteDiagrams(content);
      content.scrollTop = 0;
      previous.disabled = index === 0;
      next.disabled = index === slides.length - 1;
      dialog.querySelector('[data-position]').textContent = (index + 1) + ' / ' + slides.length;
    }
    dialog.addEventListener('keydown', event => {
      const offset = { ArrowLeft: -1, ArrowRight: 1, PageUp: -1, PageDown: 1 }[event.key];
      if (offset) { event.preventDefault(); go(index + offset); }
    });
    previous.onclick = () => { go(index - 1); if (previous.disabled) close.focus(); };
    next.onclick = () => { go(index + 1); if (next.disabled) close.focus(); };
    const dismiss = dialog.close;
    dialog.close = () => { dismiss(); $('#bPresent').focus(); };
    close.onclick = dialog.close;
    go(0);
    close.focus();
  } catch (error) {
    toast(error.message);
  }
}

$('#bPresent').onclick = presentNote;
