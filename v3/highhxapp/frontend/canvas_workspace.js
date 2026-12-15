/* Interactive canvas workspace with a vault-backed document lifecycle. */
class CanvasWorkspace {
  constructor(dialog) {
    this.dialog = dialog;
    this.canvas = dialog.querySelector('canvas[data-board]');
    this.minimap = dialog.querySelector('canvas[data-map]');
    this.status = dialog.querySelector('[data-canvas-status]');
    this.picker = dialog.querySelector('[data-canvas-documents]');
    this.model = null;
    this.tools = new CanvasTools(this);
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.tool = 'select';
    this.pointer = null;
    this.selectedEdge = null;
    this.connectorStart = null;
    this.grid = true;
    this.snap = false;
    this.spaceHeld = false;
    this.noteTitles = new Map(allNotes().map(note => [note.path, note]));
    this.painter = new CanvasPainter(() => this.draw());
    this.observer = new ResizeObserver(() => this.draw());
    this.observer.observe(this.canvas);
    this.installEvents();
  }

  async list() {
    const { items } = await api('/api/canvas', { action: 'list' });
    this.picker.replaceChildren(new Option('Choose a canvas', ''));
    for (const name of items) this.picker.add(new Option(name.replace(/\.canvas$/, ''), name));
    this.picker.value = this.name || '';
  }

  inform(text) { this.status.textContent = text; }

  async change(action, value) {
    if (this.changing || !(await this.flush())) {
      this.picker.value = this.name || '';
      return;
    }
    this.changing = true;
    this.inform('Opening canvas…');
    try {
      const result = await api('/api/canvas', { action, ...value });
      this.name = result.name;
      this.revision = result.revision;
      this.model = new CanvasDocument(result.document);
      this.dirty = false;
      this.selectedEdge = this.connectorStart = null;
      this.camera = { x: 0, y: 0, zoom: 1 };
      await this.list();
      this.fit();
      this.inform('Saved in Canvases/' + this.name);
    } catch (error) {
      this.picker.value = this.name || '';
      this.inform(error.message);
    } finally {
      this.changing = false;
      this.tools.updateControls();
    }
  }

  async create(document) {
    const title = await promptBox(document ? 'Name for imported canvas' : 'New canvas name', '', 'Create');
    if (title) await this.change('create', { title, document });
  }

  async importFile(file) {
    if (!file) return;
    try {
      if (file.size > 8 * 1024 * 1024) throw new Error('Canvas files are limited to 8 MiB');
      const document = JSON.parse(await file.text());
      if (!Array.isArray(document.nodes) || !Array.isArray(document.edges)) throw new Error('Choose a JSON Canvas file');
      await this.create(document);
    } catch (error) { this.inform(error.message); }
  }

  changed(before) {
    if (before) this.model.commit(before);
    this.dirty = true;
    this.inform('Unsaved changes');
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 450);
    this.draw();
    this.tools.updateControls();
  }

  async flush() {
    clearTimeout(this.saveTimer);
    if (this.saving) {
      if (!(await this.saving)) return false;
      if (this.dirty) return this.flush();
      return true;
    }
    if (!this.dirty) return true;
    const document = this.model.portable();
    this.dirty = false;
    this.saving = (async () => {
      try {
        const result = await api('/api/canvas', { action: 'save', name: this.name,
          revision: this.revision, document });
        this.revision = result.revision;
        if (!this.dirty) this.inform('Saved in Canvases/' + this.name);
        return true;
      } catch (error) {
        this.dirty = true;
        this.inform(error.message);
        return false;
      } finally { this.saving = null; }
    })();
    return this.saving;
  }

  theme() {
    const css = getComputedStyle(this.canvas);
    const token = name => css.getPropertyValue(name).trim();
    return { background: token('--bg') || '#fff', panel: token('--panel') || '#fff',
      text: token('--text') || '#222', grid: token('--line') || '#ddd',
      border: token('--mute') || '#888', accent: token('--acc') || '#da8b11' };
  }

  view() {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
    return { x: this.camera.x, y: this.camera.y, width: width / this.camera.zoom, height: height / this.camera.zoom };
  }

  center() {
    const box = this.view();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  recenter(point) {
    const box = this.view();
    this.camera.x = point.x - box.width / 2;
    this.camera.y = point.y - box.height / 2;
    this.draw();
  }

  fit(nodes = this.model?.nodes || []) {
    if (!nodes.length) return this.recenter({ x: 0, y: 0 });
    const box = canvasBounds(nodes, 55);
    this.camera.zoom = canvasClamp(Math.min(this.canvas.clientWidth / box.width,
      this.canvas.clientHeight / box.height), .08, 3);
    this.recenter({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  }

  draw() {
    if (this.drawFrame || !this.dialog.isConnected) return;
    this.drawFrame = requestAnimationFrame(() => {
      this.drawFrame = null;
      if (this.dialog.isConnected) this.paint();
    });
  }

  paint() {
    const ratio = window.devicePixelRatio || 1, width = this.canvas.clientWidth, height = this.canvas.clientHeight;
    if (!width || !height) return;
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.canvas.width = Math.round(width * ratio); this.canvas.height = Math.round(height * ratio);
    }
    const ctx = this.canvas.getContext('2d'), theme = this.theme(), view = this.view();
    const scale = this.camera.zoom * ratio;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = theme.background; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(scale, 0, 0, scale, -view.x * scale, -view.y * scale);
    if (this.grid) this.painter.grid(ctx, view, this.camera.zoom, theme);
    if (this.model) this.painter.paint(ctx, this.model, view, theme, this.noteTitles,
      { selection: true, edge: this.selectedEdge });
    if (this.pointer?.kind === 'marquee' && this.pointer.box) {
      const box = this.pointer.box;
      ctx.strokeStyle = theme.accent; ctx.lineWidth = 1 / this.camera.zoom;
      ctx.strokeRect(box.x, box.y, box.width, box.height);
    }
    this.paintMinimap(theme, view);
    this.dialog.querySelector('[data-canvas-zoom]').textContent = Math.round(this.camera.zoom * 100) + '%';
  }

  paintMinimap(theme, view) {
    const map = this.minimap, ctx = map.getContext('2d');
    ctx.fillStyle = theme.panel; ctx.fillRect(0, 0, map.width, map.height);
    if (!this.model?.nodes.length) { this.mapTransform = null; return; }
    const nodes = this.model.nodes.filter(node => !canvasNodeMeta(node).hidden);
    if (!nodes.length) { this.mapTransform = null; return; }
    const scene = canvasBounds(nodes, 20);
    const scale = Math.min(map.width / scene.width, map.height / scene.height);
    const left = (map.width - scene.width * scale) / 2 - scene.x * scale;
    const top = (map.height - scene.height * scale) / 2 - scene.y * scale;
    this.mapTransform = { scale, left, top };
    for (const node of nodes) {
      const box = canvasBox(node);
      ctx.fillStyle = canvasColor(node.color, theme.border);
      ctx.fillRect(left + box.x * scale, top + box.y * scale,
        Math.max(2, box.width * scale), Math.max(2, box.height * scale));
    }
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 2;
    ctx.strokeRect(left + view.x * scale, top + view.y * scale, view.width * scale, view.height * scale);
  }

  point(event) {
    const bounds = this.canvas.getBoundingClientRect();
    return { x: this.camera.x + (event.clientX - bounds.left) / this.camera.zoom,
      y: this.camera.y + (event.clientY - bounds.top) / this.camera.zoom };
  }

  zoom(event, factor) {
    const before = event ? this.point(event) : this.center();
    const zoom = canvasClamp(this.camera.zoom * factor, .08, 5);
    const ratio = this.camera.zoom / zoom;
    this.camera.x = before.x - (before.x - this.camera.x) * ratio;
    this.camera.y = before.y - (before.y - this.camera.y) * ratio;
    this.camera.zoom = zoom;
    this.draw();
  }

  hit(point) {
    if (!this.model) return null;
    const reversed = this.model.nodes.filter(node => !canvasNodeMeta(node).hidden).reverse();
    for (const node of [...reversed.filter(node => node.type !== 'group'), ...reversed.filter(node => node.type === 'group')]) {
      const { x, y } = canvasLocalPoint(node, point), pad = 5 / this.camera.zoom;
      if (x >= -pad && y >= -pad && x <= node.width + pad && y <= node.height + pad) {
        if (node.type === 'group' && x > pad * 3 && y > pad * 3 && x < node.width - pad * 3 && y < node.height - pad * 3) continue;
        return node;
      }
    }
    return null;
  }

  hitEdge(point) {
    const nodes = new Map(this.model.nodes.filter(node => !canvasNodeMeta(node).hidden).map(node => [node.id, node]));
    const threshold = 10 / this.camera.zoom;
    for (const edge of [...this.model.edges].reverse()) {
      const p = canvasEdgePath(edge, nodes);
      if (!p) continue;
      for (let i = 0; i <= 28; i++) {
        const t = i / 28, s = 1 - t;
        const at = index => s ** 3 * p[index] + 3 * s * s * t * p[index + 2]
          + 3 * s * t * t * p[index + 4] + t ** 3 * p[index + 6];
        if (Math.hypot(point.x - at(0), point.y - at(1)) <= threshold) return edge;
      }
    }
    return null;
  }

  installEvents() {
    this.canvas.addEventListener('wheel', event => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) this.zoom(event, Math.exp(-event.deltaY * .009));
      else {
        this.camera.x += (event.shiftKey ? event.deltaY : event.deltaX) / this.camera.zoom;
        this.camera.y += (event.shiftKey ? 0 : event.deltaY) / this.camera.zoom;
        this.draw();
      }
    }, { passive: false });
    this.canvas.onpointerdown = event => this.startPointer(event);
    this.canvas.onpointermove = event => this.movePointer(event);
    this.canvas.onpointerup = event => this.endPointer(event);
    this.canvas.onpointercancel = event => this.endPointer(event);
    this.canvas.ondblclick = event => this.model && this.tools.inspect(this.hit(this.point(event)), this.hitEdge(this.point(event)));
    this.minimap.onclick = event => {
      if (!this.mapTransform) return;
      const rect = this.minimap.getBoundingClientRect(), { left, top, scale } = this.mapTransform;
      this.recenter({ x: ((event.clientX - rect.left) * this.minimap.width / rect.width - left) / scale,
        y: ((event.clientY - rect.top) * this.minimap.height / rect.height - top) / scale });
    };
    this.canvas.ondragover = event => event.preventDefault();
    this.canvas.ondrop = event => {
      event.preventDefault();
      const note = event.dataTransfer.getData('text/jot');
      if (note && noteBy(note)) this.tools.add('file', { file: note }, this.point(event));
      else this.tools.addFiles(event.dataTransfer.files, this.point(event));
    };
    this.dialog.addEventListener('keydown', event => this.tools.keyboard(event));
    this.dialog.addEventListener('keyup', event => { if (event.code === 'Space') this.spaceHeld = false; });
    this.canvas.onblur = () => { this.spaceHeld = false; };
    this.dialog.addEventListener('copy', event => this.tools.copy(event));
    this.dialog.addEventListener('paste', event => this.tools.paste(event));
  }

  startPointer(event) {
    if (!this.model || this.changing || this.pointer || (event.button !== 0 && event.button !== 1)) return;
    this.canvas.focus();
    const point = this.point(event), node = this.hit(point);
    if (this.tool === 'pan' || this.spaceHeld || event.button === 1) {
      this.pointer = { id: event.pointerId, kind: 'pan', x: event.clientX, y: event.clientY, camera: { ...this.camera } };
    } else if (this.tool === 'pen') {
      const before = this.model.snapshot();
      const stroke = { id: canvasId(), type: 'text', text: '', x: point.x, y: point.y, width: 1, height: 1,
        highhx: { points: [[0, 0, event.pointerType === 'pen' ? event.pressure : .5]] } };
      this.model.nodes.push(stroke);
      this.model.selected.clear();
      this.pointer = { id: event.pointerId, kind: 'pen', stroke, before, origin: point };
    } else if (this.tool === 'eraser') {
      this.pointer = { id: event.pointerId, kind: 'eraser', before: this.model.snapshot(), changed: false };
      this.erasePoint(point);
    } else if (this.tool === 'connect') {
      if (!node) return;
      if (!this.connectorStart) {
        this.connectorStart = node.id;
        this.model.selected = new Set([node.id]);
        this.inform('Choose the destination card');
      } else if (node.id !== this.connectorStart) {
        const before = this.model.snapshot();
        const from = this.model.nodes.find(row => row.id === this.connectorStart);
        if (from) {
          const right = node.x + node.width / 2 >= from.x + from.width / 2;
          const edge = { id: canvasId(), fromNode: from.id, toNode: node.id, fromSide: right ? 'right' : 'left',
            toSide: right ? 'left' : 'right', toEnd: 'arrow' };
          this.model.edges.push(edge);
          this.selectedEdge = edge.id;
          this.model.selected.clear();
          this.changed(before);
        }
        this.connectorStart = null;
      }
      this.draw(); this.tools.updateControls(); return;
    } else if (node) {
      this.selectedEdge = null;
      const local = canvasLocalPoint(node, point), pad = 12 / this.camera.zoom;
      const resize = this.model.selected.has(node.id) && !canvasNodeMeta(node).locked
        && !canvasNodeMeta(node).points?.length && local.x > node.width - pad && local.y > node.height - pad;
      if (!resize) {
        const group = canvasNodeMeta(node).group;
        const ids = group && !event.altKey
          ? this.model.nodes.filter(item => canvasNodeMeta(item).group === group).map(item => item.id) : [node.id];
        if (event.shiftKey) {
          for (const id of ids) {
            if (this.model.selected.has(id)) this.model.selected.delete(id);
            else this.model.selected.add(id);
          }
        } else if (!this.model.selected.has(node.id)) this.model.selected = new Set(ids);
      }
      const items = resize ? [node] : this.model.editable();
      const affected = new Set(items.map(item => item.id));
      for (const frame of items.filter(item => item.type === 'group' && !resize)) {
        for (const item of this.model.nodes) {
          const box = canvasBox(item);
          if (!canvasNodeMeta(item).locked && box.x >= frame.x && box.y >= frame.y
              && box.x + box.width <= frame.x + frame.width && box.y + box.height <= frame.y + frame.height) affected.add(item.id);
        }
      }
      const originals = this.model.nodes.filter(item => affected.has(item.id)).map(item => ({
        item, x: item.x, y: item.y, width: item.width, height: item.height,
      }));
      if (originals.length) this.pointer = { id: event.pointerId, kind: resize ? 'resize' : 'move',
        start: point, originals, before: this.model.snapshot(), changed: false };
    } else {
      const edge = this.hitEdge(point);
      this.selectedEdge = edge?.id || null;
      const prior = event.shiftKey ? new Set(this.model.selected) : new Set();
      this.model.selected = new Set(prior);
      if (!edge) this.pointer = { id: event.pointerId, kind: 'marquee', start: point, prior };
    }
    if (this.pointer) this.canvas.setPointerCapture(event.pointerId);
    this.draw(); this.tools.updateControls();
  }

  erasePoint(point) {
    const hit = this.hit(point), edge = !hit ? this.hitEdge(point) : null;
    if (hit && !canvasNodeMeta(hit).locked) {
      this.model.erase(new Set([hit.id])); this.pointer.changed = true;
    } else if (edge) {
      this.model.data.edges = this.model.edges.filter(row => row.id !== edge.id);
      this.pointer.changed = true;
    }
  }

  movePointer(event) {
    const state = this.pointer;
    if (!state || event.pointerId !== state.id) return;
    const point = this.point(event);
    if (state.kind === 'pen') {
      const points = state.stroke.highhx.points, last = points.at(-1);
      const x = point.x - state.origin.x, y = point.y - state.origin.y;
      if (points.length < 12000 && Math.hypot(x - last[0], y - last[1]) >= 1 / this.camera.zoom) {
        points.push([x, y, event.pointerType === 'pen' ? event.pressure : .5]);
      }
      this.drawStroke(state);
      return;
    }
    if (state.kind === 'pan') {
      this.camera.x = state.camera.x - (event.clientX - state.x) / this.camera.zoom;
      this.camera.y = state.camera.y - (event.clientY - state.y) / this.camera.zoom;
    } else if (state.kind === 'eraser') this.erasePoint(point);
    else if (state.kind === 'marquee') {
      state.box = { x: Math.min(point.x, state.start.x), y: Math.min(point.y, state.start.y),
        width: Math.abs(point.x - state.start.x), height: Math.abs(point.y - state.start.y) };
      this.model.selected = new Set([...state.prior, ...this.model.nodes.filter(node => !canvasNodeMeta(node).hidden &&
        canvasIntersects(canvasBox(node), state.box)).map(node => node.id)]);
    } else {
      const dx = point.x - state.start.x, dy = point.y - state.start.y;
      const snap = value => this.snap ? Math.round(value / 20) * 20 : value;
      for (const original of state.originals) {
        const node = original.item;
        if (state.kind === 'move') {
          const first = state.originals[0];
          node.x = canvasClamp(original.x + snap(first.x + dx) - first.x, -10000000, 10000000);
          node.y = canvasClamp(original.y + snap(first.y + dy) - first.y, -10000000, 10000000);
        } else {
          const origin = canvasLocalPoint({ ...node, width: original.width, height: original.height }, state.start);
          const current = canvasLocalPoint({ ...node, width: original.width, height: original.height }, point);
          node.width = canvasClamp(snap(original.width + current.x - origin.x), 35, 100000);
          node.height = canvasClamp(snap(original.height + current.y - origin.y), 28, 100000);
        }
        state.changed ||= Boolean(dx || dy);
      }
    }
    this.draw(); this.tools.updateControls();
  }

  drawStroke(state) {
    const points = state.stroke.highhx.points;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of points) {
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
    state.displayStroke = { ...state.stroke, x: state.origin.x + minX - 5, y: state.origin.y + minY - 5,
      width: Math.max(10, maxX - minX + 10), height: Math.max(10, maxY - minY + 10),
      highhx: { points: points.map(([x, y, pressure]) => [x - minX + 5, y - minY + 5, pressure]) } };
    const index = this.model.nodes.indexOf(state.stroke);
    if (index >= 0) {
      this.model.nodes[index] = state.displayStroke;
      this.draw();
      this.model.nodes[index] = state.stroke;
    }
  }

  endPointer(event) {
    const state = this.pointer;
    if (!state || event.pointerId !== state.id) return;
    this.pointer = null;
    if (state.kind === 'pen') {
      const index = this.model.nodes.indexOf(state.stroke);
      if (!state.displayStroke && index >= 0) {
        state.stroke.highhx.points.push([.2, .2, state.stroke.highhx.points[0][2]]);
        this.drawStroke(state);
      }
      if (state.displayStroke && index >= 0) {
        this.model.nodes[index] = state.displayStroke;
        this.changed(state.before);
      }
    } else if (state.changed) this.changed(state.before);
    this.draw(); this.tools.updateControls();
  }
}
