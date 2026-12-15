/* JSON Canvas geometry and the whiteboard's reversible document changes. */
const canvasNodeMeta = node => node.highhx || {};
const canvasNodeTitle = node => node.type === 'text' ? node.text || 'Text card'
  : node.type === 'file' ? node.file.split('/').pop() : node.type === 'link' ? node.url : node.label || 'Group';
const canvasId = () => crypto.randomUUID();
const canvasClamp = (value, min, max) => Math.max(min, Math.min(max, value));

function canvasBox(node) {
  const angle = (Number(canvasNodeMeta(node).angle) || 0) * Math.PI / 180;
  const width = Math.abs(node.width * Math.cos(angle)) + Math.abs(node.height * Math.sin(angle));
  const height = Math.abs(node.width * Math.sin(angle)) + Math.abs(node.height * Math.cos(angle));
  return { x: node.x + (node.width - width) / 2, y: node.y + (node.height - height) / 2, width, height };
}

function canvasBounds(nodes, padding = 0) {
  if (!nodes.length) return { x: -padding, y: -padding, width: 1 + padding * 2, height: 1 + padding * 2 };
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
  for (const node of nodes) {
    const box = canvasBox(node);
    x = Math.min(x, box.x); y = Math.min(y, box.y);
    right = Math.max(right, box.x + box.width); bottom = Math.max(bottom, box.y + box.height);
  }
  return { x: x - padding, y: y - padding, width: right - x + padding * 2, height: bottom - y + padding * 2 };
}

function canvasIntersects(a, b) {
  return a.x <= b.x + b.width && a.x + a.width >= b.x
    && a.y <= b.y + b.height && a.y + a.height >= b.y;
}

function canvasLocalPoint(node, point) {
  const angle = -(Number(canvasNodeMeta(node).angle) || 0) * Math.PI / 180;
  const x = point.x - node.x - node.width / 2, y = point.y - node.y - node.height / 2;
  return { x: x * Math.cos(angle) - y * Math.sin(angle) + node.width / 2,
    y: x * Math.sin(angle) + y * Math.cos(angle) + node.height / 2 };
}

function canvasEdgePath(edge, nodes) {
  const from = nodes.get(edge.fromNode), to = nodes.get(edge.toNode);
  if (!from || !to) return null;
  const anchor = (node, side) => {
    const [dx, dy] = ({ top: [0,-1], right: [1,0], bottom: [0,1], left: [-1,0] })[side] || [1,0];
    const angle = (Number(canvasNodeMeta(node).angle) || 0) * Math.PI / 180;
    const cosine = Math.cos(angle), sine = Math.sin(angle);
    const x = dx * node.width / 2, y = dy * node.height / 2;
    return [node.x + node.width / 2 + x * cosine - y * sine,
      node.y + node.height / 2 + x * sine + y * cosine, dx * cosine - dy * sine, dx * sine + dy * cosine];
  };
  const a = anchor(from, edge.fromSide || 'right'), b = anchor(to, edge.toSide || 'left');
  const reach = canvasClamp(Math.hypot(b[0] - a[0], b[1] - a[1]) * .38, 30, 300);
  return [a[0], a[1], a[0] + a[2] * reach, a[1] + a[3] * reach,
    b[0] + b[2] * reach, b[1] + b[3] * reach, b[0], b[1]];
}

class CanvasChange {
  constructor(previous, next) {
    this.previous = previous;
    this.next = next;
  }
  apply(document, undo) {
    document.data = structuredClone(undo ? this.previous : this.next);
  }
}

class CanvasDocument {
  constructor(document) {
    this.data = document;
    this.selected = new Set();
    this.before = [];
    this.after = [];
  }

  get nodes() { return this.data.nodes; }
  get edges() { return this.data.edges; }
  items() { return this.nodes.filter(node => this.selected.has(node.id)); }
  editable() { return this.items().filter(node => !canvasNodeMeta(node).locked); }
  snapshot() { return structuredClone(this.data); }

  portable() {
    const data = this.snapshot();
    for (const node of data.nodes) {
      node.x = Math.round(node.x); node.y = Math.round(node.y);
      node.width = Math.max(1, Math.round(node.width)); node.height = Math.max(1, Math.round(node.height));
    }
    return data;
  }

  commit(previous) {
    const last = this.before.at(-1);
    this.before.push(new CanvasChange(last?.next || previous, this.snapshot()));
    if (this.before.length > 30) this.before.shift();
    this.after = [];
  }

  step(undo) {
    const from = undo ? this.before : this.after, to = undo ? this.after : this.before;
    if (!from.length) return false;
    const change = from.pop();
    change.apply(this, undo);
    to.push(change);
    this.selected = new Set(this.items().map(node => node.id));
    return true;
  }

  erase(ids) {
    this.data.nodes = this.nodes.filter(node => !ids.has(node.id));
    this.data.edges = this.edges.filter(edge => !ids.has(edge.fromNode) && !ids.has(edge.toNode));
    for (const id of ids) this.selected.delete(id);
  }

  selectionData() {
    return { nodes: structuredClone(this.items()), edges: structuredClone(this.edges.filter(edge =>
      this.selected.has(edge.fromNode) && this.selected.has(edge.toNode))) };
  }

  insert(copy, center) {
    const box = canvasBounds(copy.nodes), ids = new Map(), groups = new Map();
    const nodes = copy.nodes.map(source => {
      const node = structuredClone(source), id = canvasId();
      ids.set(node.id, id);
      node.id = id;
      node.x += center.x - box.x - box.width / 2;
      node.y += center.y - box.y - box.height / 2;
      if (node.highhx?.group) {
        if (!groups.has(node.highhx.group)) groups.set(node.highhx.group, canvasId());
        node.highhx.group = groups.get(node.highhx.group);
      }
      return node;
    });
    this.nodes.push(...nodes);
    this.edges.push(...copy.edges.filter(edge => ids.has(edge.fromNode) && ids.has(edge.toNode)).map(edge => ({
      ...edge, id: canvasId(), fromNode: ids.get(edge.fromNode), toNode: ids.get(edge.toNode),
    })));
    this.selected = new Set(nodes.map(node => node.id));
  }
}
