/* Commands and attachment/inspector workflows for the canvas workspace. */
class CanvasTools {
  constructor(workspace) { this.work = workspace; }
  get model() { return this.work.model; }

  change(action) {
    if (!this.model || this.work.changing || this.work.pointer) return;
    const before = this.model.snapshot();
    if (action() === false) return;
    this.work.changed(before);
  }

  updateControls() {
    const dialog = this.work.dialog, selected = this.model?.items() || [], count = selected.length;
    const edge = Boolean(this.work.selectedEdge);
    dialog.querySelectorAll('[data-requires-canvas]').forEach(button => {
      button.disabled = !this.model || this.work.changing;
    });
    dialog.querySelectorAll('[data-selection]').forEach(button => {
      button.disabled = !this.model || this.work.changing || (!count && !edge);
    });
    dialog.querySelector('[data-command="undo"]').disabled = !this.model?.before.length;
    dialog.querySelector('[data-command="redo"]').disabled = !this.model?.after.length;
    dialog.querySelectorAll('[data-tool]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.tool === this.work.tool));
    });
  }

  add(type, extra = {}, center = this.work.center()) {
    this.change(() => {
      const id = canvasId(), size = type === 'group' ? [420, 270] : [230, 145];
      const at = value => this.work.snap ? Math.round(value / 20) * 20 : Math.round(value);
      this.model.nodes.push({ id, type, width: size[0], height: size[1],
        x: at(center.x - size[0] / 2), y: at(center.y - size[1] / 2), ...extra });
      this.model.selected = new Set([id]);
      this.work.selectedEdge = null;
      this.tool('select');
    });
    return this.model?.items()[0];
  }

  tool(name) {
    this.work.tool = name;
    this.work.connectorStart = null;
    this.work.canvas.dataset.tool = name;
    this.updateControls();
  }

  async text(style = '') {
    const extra = {};
    if (style === 'sticky') { extra.highhx = { sticky: true }; extra.color = '3'; }
    if (['ellipse', 'diamond', 'rect'].includes(style)) extra.highhx = { shape: style };
    const node = this.add('text', { text: '', ...extra });
    if (node) this.inspect(node);
  }

  async addFiles(files, center = this.work.center()) {
    if (!this.model || !files?.length) return;
    const board = this.work.name;
    let added = 0;
    for (const file of [...files].slice(0, 30)) {
      try {
        this.work.inform('Attaching ' + file.name);
        const result = await upload(file);
        if (!this.work.dialog.isConnected || board !== this.work.name) {
          toast('Attachment uploaded. Open its canvas before attaching more files.');
          return;
        }
        this.add('file', { file: '_assets/' + result.name },
          { x: center.x + added * 25, y: center.y + added * 25 });
        added++;
      } catch (error) { this.work.inform(error.message); return; }
    }
  }

  chooseNote() {
    const dialog = overlay('canvas-note-picker', `
      <h2>Add a note card</h2><label>Find note <input data-filter></label>
      <div class="canvas-list"></div><button class="btn sm" data-close>Close</button>`, 'canvas-detail');
    const input = dialog.querySelector('input'), list = dialog.querySelector('.canvas-list');
    const draw = () => {
      const query = input.value.trim().toLowerCase();
      list.replaceChildren();
      for (const note of allNotes().filter(row => row.path.toLowerCase().includes(query)).slice(0, 80)) {
        const button = document.createElement('button');
        button.className = 'btn sm';
        button.textContent = note.path;
        button.onclick = () => { this.add('file', { file: note.path }); dialog.close(); this.work.canvas.focus(); };
        list.append(button);
      }
      if (!list.childNodes.length) list.textContent = 'No matching notes';
    };
    input.oninput = draw;
    dialog.querySelector('[data-close]').onclick = dialog.close;
    draw(); input.focus();
  }

  inspect(node, edge) {
    if (!node && !edge) return;
    if (!node) return this.editConnector(edge);
    if (node.type === 'file') return this.preview(node);
    if (node.type === 'link') return this.openLink(node);
    if (canvasNodeMeta(node).points?.length) return;
    const group = node.type === 'group';
    const dialog = overlay('canvas-card', `
      <h2></h2><label><span></span><textarea aria-label="Card text"></textarea></label>
      <div class="canvas-form-row"><label>Color
      <select><option value="">Default</option><option value="1">Red</option>
      <option value="2">Orange</option><option value="3">Yellow</option><option value="4">Green</option>
      <option value="5">Cyan</option><option value="6">Purple</option></select></label></div>
      <div class="canvas-card-preview md" hidden></div>
      <div class="btns"><button class="btn sm" data-preview>Preview</button><button class="btn sm" data-close>Close</button><button class="btn pri" data-apply>Apply</button></div>`,
    'canvas-detail');
    const editor = dialog.querySelector('textarea'), color = dialog.querySelector('select');
    const locked = Boolean(canvasNodeMeta(node).locked);
    editor.readOnly = locked; color.disabled = locked;
    dialog.querySelector('[data-apply]').hidden = locked;
    dialog.querySelector('h2').textContent = group ? 'Frame' : 'Canvas card';
    dialog.querySelector('label span').textContent = group ? 'Frame name' : 'Markdown';
    editor.value = group ? node.label || '' : node.text;
    if (node.color && ![...color.options].some(option => option.value === node.color)) color.add(new Option(node.color, node.color));
    color.value = node.color || '';
    dialog.querySelector('[data-close]').onclick = dialog.close;
    dialog.querySelector('[data-apply]').onclick = () => {
      if (editor.value.length > 60000) return toast('Card text is limited to 60,000 characters');
      this.change(() => {
        if (group) node.label = editor.value;
        else node.text = editor.value;
        if (color.value) node.color = color.value;
        else delete node.color;
      });
      dialog.close();
      this.work.canvas.focus();
    };
    const previewButton = dialog.querySelector('[data-preview]'), preview = dialog.querySelector('.canvas-card-preview');
    previewButton.hidden = group;
    previewButton.onclick = () => {
      preview.hidden = !preview.hidden;
      editor.hidden = !preview.hidden;
      previewButton.textContent = preview.hidden ? 'Preview' : 'Source';
      if (!preview.hidden) preview.innerHTML = MD.render(editor.value);
      else editor.focus();
    };
    editor.focus();
  }

  openLink(node) {
    try {
      const url = new URL(node.url);
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Only HTTP and HTTPS links can be opened');
      window.open(url.href, '_blank', 'noopener,noreferrer');
    } catch (error) { this.work.inform(error.message); }
  }

  async preview(node) {
    const dialog = overlay('canvas-file-preview', `
      <header class="knowledge-head"><h2></h2><button class="btn sm" data-close>Close</button></header>
      <div class="canvas-preview-content md"></div>`, 'canvas-preview');
    dialog.querySelector('h2').textContent = canvasNodeTitle(node);
    dialog.querySelector('[data-close]').onclick = dialog.close;
    const content = dialog.querySelector('.canvas-preview-content');
    const attachment = canvasAttachment(node);
    if (/\.md$/i.test(node.file)) {
      const links = document.createElement('div');
      const open = document.createElement('button');
      open.className = 'btn sm'; open.textContent = 'Open in editor';
      open.onclick = async () => {
        if (!(await this.work.flush())) return;
        dialog.close();
        await this.work.dialog.close();
        await openNote(node.file);
      };
      links.append(open);
      content.before(links);
      try {
        content.textContent = 'Loading note…';
        const note = await api('/api/note?path=' + encodeURIComponent(node.file));
        if (!dialog.isConnected) return;
        if (typeof node.subpath === 'string' && node.subpath.startsWith('#')) {
          const fragment = locateNoteFragment(note.content, node.subpath.slice(1));
          if (fragment === null) { content.textContent = 'The referenced section is missing.'; return; }
          note.content = fragment;
        }
        content.innerHTML = MD.render(note.content);
        enablePreviewFootnotes(content);
      } catch (error) { content.textContent = error.message; }
      return;
    }
    if (canvasIsImage(node)) {
      const image = new Image();
      image.src = attachment; image.alt = canvasNodeTitle(node);
      image.onerror = () => { content.textContent = 'Image is unavailable.'; };
      content.append(image);
    } else if (/\.pdf$/i.test(node.file)) {
      const frame = document.createElement('iframe');
      frame.title = canvasNodeTitle(node); frame.src = attachment;
      content.append(frame);
    }
    const link = document.createElement('a');
    link.href = attachment; link.download = canvasNodeTitle(node); link.textContent = 'Download file';
    content.append(link);
  }

  editConnector(edge) {
    const dialog = overlay('canvas-connector', `
      <h2>Connector</h2><label>Label <input data-label></label>
      <label>From side <select data-from></select></label><label>To side <select data-to></select></label>
      <label><input type="checkbox" data-start> Start arrow</label>
      <label><input type="checkbox" data-end> End arrow</label>
      <div class="btns"><button class="btn sm" data-close>Close</button><button class="btn pri" data-apply>Apply</button></div>`, 'canvas-detail');
    const get = name => dialog.querySelector('[data-' + name + ']');
    for (const side of ['top','right','bottom','left']) {
      get('from').add(new Option(side)); get('to').add(new Option(side));
    }
    get('label').value = edge.label || ''; get('label').maxLength = 3000;
    get('from').value = edge.fromSide || 'right'; get('to').value = edge.toSide || 'left';
    get('start').checked = edge.fromEnd === 'arrow'; get('end').checked = edge.toEnd === 'arrow';
    get('close').onclick = dialog.close;
    get('apply').onclick = () => {
      this.change(() => {
        Object.assign(edge, { label: get('label').value, fromSide: get('from').value,
          toSide: get('to').value, fromEnd: get('start').checked ? 'arrow' : 'none',
          toEnd: get('end').checked ? 'arrow' : 'none' });
      });
      dialog.close(); this.work.canvas.focus();
    };
    get('label').focus();
  }

  remove() {
    this.change(() => {
      if (this.work.selectedEdge) {
        this.model.data.edges = this.model.edges.filter(edge => edge.id !== this.work.selectedEdge);
        this.work.selectedEdge = null;
      } else {
        const nodes = this.model.editable();
        if (!nodes.length) return false;
        this.model.erase(new Set(nodes.map(node => node.id)));
      }
    });
  }

  step(undo) {
    if (this.model?.step(undo)) {
      this.work.selectedEdge = null;
      this.work.changed();
    }
  }

  arrange(command) {
    this.change(() => {
      const selected = this.model.items(), editable = this.model.editable();
      if (command === 'lock') {
        const lock = selected.some(node => !canvasNodeMeta(node).locked);
        for (const node of selected) node.highhx = { ...canvasNodeMeta(node), locked: lock };
        return Boolean(selected.length);
      }
      if (!editable.length) return false;
      if (command === 'group' || command === 'ungroup') {
        const id = command === 'group' ? canvasId() : undefined;
        for (const node of editable) {
          node.highhx = { ...canvasNodeMeta(node), group: id };
          if (!id) delete node.highhx.group;
        }
      } else if (command === 'front' || command === 'back') {
        const ids = new Set(editable.map(node => node.id));
        const others = this.model.nodes.filter(node => !ids.has(node.id));
        this.model.data.nodes = command === 'front' ? [...others, ...editable] : [...editable, ...others];
      } else if (command === 'rotate') {
        for (const node of editable) {
          node.highhx = { ...canvasNodeMeta(node), angle: ((Number(canvasNodeMeta(node).angle) || 0) + 15) % 360 };
        }
      } else if (command.startsWith('align')) {
        const axis = command === 'align-x' ? 'x' : 'y';
        const minimum = Math.min(...editable.map(node => node[axis]));
        for (const node of editable) node[axis] = minimum;
      } else if (command.startsWith('distribute')) {
        if (editable.length < 3) { this.work.inform('Select at least three unlocked objects'); return false; }
        const axis = command.endsWith('x') ? 'x' : 'y';
        const dimension = axis === 'x' ? 'width' : 'height';
        const rows = [...editable].sort((a,b) => a[axis] - b[axis]);
        const first = rows[0], last = rows.at(-1);
        const extent = last[axis] + last[dimension] - first[axis];
        const gap = (extent - rows.reduce((sum, node) => sum + node[dimension], 0)) / (rows.length - 1);
        let position = first[axis] + first[dimension] + gap;
        for (const node of rows.slice(1, -1)) { node[axis] = position; position += node[dimension] + gap; }
      }
    });
  }

  layout(style) {
    this.change(() => {
      const nodes = this.model.editable().filter(node => node.type !== 'group' && !canvasNodeMeta(node).points?.length);
      if (nodes.length < 2) { this.work.inform('Select at least two unlocked cards to arrange.'); return false; }
      const ids = new Set(nodes.map(node => node.id));
      const links = new Map(nodes.map(node => [node.id, []]));
      const incoming = new Set();
      for (const edge of this.model.edges) {
        if (ids.has(edge.fromNode) && ids.has(edge.toNode)) {
          links.get(edge.fromNode).push(edge.toNode); incoming.add(edge.toNode);
        }
      }
      const root = nodes.find(node => !incoming.has(node.id)) || nodes[0];
      const layers = new Map([[root.id, 0]]);
      const queue = [root.id];
      for (const id of queue) {
        for (const target of links.get(id)) {
          if (!layers.has(target)) { layers.set(target, layers.get(id) + 1); queue.push(target); }
        }
      }
      const unused = Math.max(...layers.values()) + 1;
      for (const node of nodes) if (!layers.has(node.id)) layers.set(node.id, unused);
      const levels = new Map();
      for (const node of nodes) {
        const key = layers.get(node.id);
        if (!levels.has(key)) levels.set(key, []);
        levels.get(key).push(node);
      }
      const midpoint = this.work.center();
      const dx = Math.max(...nodes.map(node => node.width)) + 70;
      const dy = Math.max(...nodes.map(node => node.height)) + 50;
      for (const [level, items] of levels) {
        items.forEach((node, index) => {
          if (style === 'radial' && level) {
            const radius = Math.max(level * dx, items.length * dy / (2 * Math.PI));
            const angle = index / items.length * 2 * Math.PI - Math.PI / 2;
            node.x = midpoint.x + Math.cos(angle) * radius - node.width / 2;
            node.y = midpoint.y + Math.sin(angle) * radius - node.height / 2;
          } else {
            node.x = midpoint.x + level * dx - node.width / 2;
            node.y = midpoint.y + (index - (items.length - 1) / 2) * dy - node.height / 2;
          }
          node.x = canvasClamp(node.x, -10000000, 10000000);
          node.y = canvasClamp(node.y, -10000000, 10000000);
        });
      }
    });
    this.work.fit(this.model.items());
  }

  layers() {
    const dialog = overlay('canvas-layers', '<h2>Layers</h2><div class="canvas-list"></div><button class="btn sm" data-close>Close</button>', 'canvas-detail');
    const list = dialog.querySelector('.canvas-list');
    const render = () => {
      list.replaceChildren();
      for (const node of [...this.model.nodes].reverse()) {
        const row = document.createElement('div');
        row.className = 'canvas-layer-row';
        const set = text => { const button = document.createElement('button'); button.className = 'btn sm'; button.textContent = text; row.append(button); return button; };
        const label = set(canvasNodeTitle(node).split('\n')[0].slice(0, 80) || 'Stroke');
        label.onclick = () => {
          this.model.selected = new Set([node.id]);
          this.work.recenter({ x: node.x + node.width / 2, y: node.y + node.height / 2 });
          this.updateControls(); dialog.close();
        };
        const hidden = Boolean(canvasNodeMeta(node).hidden);
        set(hidden ? 'Show' : 'Hide').onclick = () => {
          this.change(() => { node.highhx = { ...canvasNodeMeta(node), hidden: !hidden }; });
          render();
        };
        for (const [caption, direction] of [['Up',1],['Down',-1]]) {
          const button = set(caption), at = this.model.nodes.indexOf(node);
          button.disabled = at + direction < 0 || at + direction >= this.model.nodes.length || Boolean(canvasNodeMeta(node).locked);
          button.onclick = () => {
            this.change(() => {
              this.model.nodes.splice(at, 1);
              this.model.nodes.splice(at + direction, 0, node);
            });
            render();
          };
        }
        list.append(row);
      }
      if (!list.childNodes.length) list.textContent = 'No layers yet';
    };
    dialog.querySelector('[data-close]').onclick = dialog.close;
    render();
  }

  search() {
    const dialog = overlay('canvas-search', `
      <h2>Find canvas object</h2><label>Search <input></label><div class="canvas-list"></div>
      <button class="btn sm" data-close>Close</button>`, 'canvas-detail');
    const input = dialog.querySelector('input'), list = dialog.querySelector('.canvas-list');
    const render = () => {
      list.replaceChildren();
      const query = input.value.trim().toLowerCase();
      for (const node of [...this.model.nodes].reverse().filter(node => canvasNodeTitle(node).toLowerCase().includes(query)).slice(0, 100)) {
        const button = document.createElement('button');
        button.className = 'btn sm';
        button.textContent = canvasNodeTitle(node).trim().split('\n')[0].slice(0, 120) || 'Stroke';
        button.onclick = () => {
          this.model.selected = new Set([node.id]);
          this.work.selectedEdge = null;
          this.work.recenter({ x: node.x + node.width / 2, y: node.y + node.height / 2 });
          this.updateControls(); dialog.close(); this.work.canvas.focus();
        };
        list.append(button);
      }
      if (!list.childNodes.length) list.textContent = 'No matching objects';
    };
    dialog.querySelector('[data-close]').onclick = dialog.close;
    input.oninput = render; render(); input.focus();
  }

  copy(event) {
    if (event.target !== this.work.canvas || !this.model?.selected.size) return;
    event.clipboardData.setData('text/plain', JSON.stringify({ highhxCanvas: this.model.selectionData() }));
    event.preventDefault();
    this.work.inform('Canvas selection copied');
  }

  async paste(event) {
    if (event.target !== this.work.canvas || !this.model) return;
    const files = event.clipboardData.files;
    if (files.length) { event.preventDefault(); await this.addFiles(files); return; }
    const text = event.clipboardData.getData('text/plain');
    if (!text) return;
    event.preventDefault();
    let copy;
    try { copy = JSON.parse(text)?.highhxCanvas; } catch {}
    if (copy) {
      try {
        await api('/api/canvas', { action: 'validate', document: copy });
        this.change(() => this.model.insert(copy, this.work.center()));
      } catch (error) { this.work.inform(error.message); }
    } else this.add('text', { text: text.slice(0, 60000) });
  }

  keyboard(event) {
    if (event.target !== this.work.canvas || !this.model) return;
    const command = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    if (command && key === 'z') { event.preventDefault(); this.step(!event.shiftKey); }
    else if (command && key === 'a') {
      event.preventDefault(); this.model.selected = new Set(this.model.nodes.filter(node => !canvasNodeMeta(node).hidden).map(node => node.id));
      this.work.draw(); this.updateControls();
    } else if (command && key === 'f') { event.preventDefault(); event.stopPropagation(); this.search(); }
    else if (command && key === 's') { event.preventDefault(); event.stopPropagation(); this.work.flush(); }
    else if (event.code === 'Space') { event.preventDefault(); this.work.spaceHeld = true; }
    else if (key === 'delete' || key === 'backspace') { event.preventDefault(); this.remove(); }
    else if (!command && ['v', 'h', 'p', 'e', 'c'].includes(key)) {
      this.tool(({v:'select', h:'pan', p:'pen', e:'eraser', c:'connect'})[key]);
    } else if (!command && ['arrowleft','arrowright','arrowup','arrowdown'].includes(key)) {
      event.preventDefault();
      const [x, y] = ({ arrowleft: [-1,0], arrowright: [1,0], arrowup: [0,-1], arrowdown: [0,1] })[key];
      const amount = this.work.snap ? 20 : event.shiftKey ? 10 : 1;
      this.change(() => {
        const nodes = this.model.editable();
        for (const node of nodes) {
          node.x = canvasClamp(node.x + x * amount, -10000000, 10000000);
          node.y = canvasClamp(node.y + y * amount, -10000000, 10000000);
        }
        return Boolean(nodes.length);
      });
    }
  }
}
