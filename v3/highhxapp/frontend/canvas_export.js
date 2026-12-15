window.toastDownload=event=>toast(event.message);
/* Portable JSON Canvas, vector SVG, and raster exports. */
function downloadCanvasFile(blob, name) {
  const url = URL.createObjectURL(blob), anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), nat ? 120000 : 1000);
}

function canvasPdf(jpeg, width, height) {
  return canvasPdfPages([{ jpeg, width, height }]);
}

function canvasPdfPages(pages) {
  const encode = value => new TextEncoder().encode(value);
  const parts = [], offsets = [0];
  let length = 0;
  const append = value => {
    const bytes = typeof value === 'string' ? encode(value) : value;
    parts.push(bytes); length += bytes.byteLength;
  };
  const object = (id, ...data) => {
    offsets[id] = length;
    append(id + ' 0 obj\n');
    data.forEach(append);
    append('\nendobj\n');
  };
  append('%PDF-1.4\n%HIGHHXAPP\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  const pageIds = pages.map((_, index) => (3 + index * 3) + ' 0 R');
  object(2, '<< /Type /Pages /Count ' + pageIds.length + ' /Kids [' + pageIds.join(' ') + '] >>');
  pages.forEach(({ jpeg, width, height, pageWidth, pageHeight }, index) => {
    const id = 3 + index * 3;
    const scale = Math.min(1, 14400 / Math.max(width, height));
    const w = pageWidth || Math.max(1, Math.round(width * scale));
    const h = pageHeight || Math.max(1, Math.round(height * scale));
    const content = 'q ' + w + ' 0 0 ' + h + ' 0 0 cm /Board Do Q\n';
    object(id, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + w + ' ' + h
      + '] /Resources << /XObject << /Board ' + (id+1) + ' 0 R >> >> /Contents ' + (id+2) + ' 0 R >>');
    object(id+1, '<< /Type /XObject /Subtype /Image /Width ' + width + ' /Height ' + height
      + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.byteLength + ' >>\nstream\n',
      jpeg, '\nendstream');
    object(id+2, '<< /Length ' + encode(content).byteLength + ' >>\nstream\n' + content + 'endstream');
  });
  const xref = length;
  append('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
  for (const offset of offsets.slice(1)) append(String(offset).padStart(10, '0') + ' 00000 n \n');
  append('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}

async function canvasSvg(model, box, theme, painter, notes) {
  const ns = 'http://www.w3.org/2000/svg';
  const make = (name, attrs = {}, parent) => {
    const element = document.createElementNS(ns, name);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    parent?.append(element);
    return element;
  };
  const root = make('svg', { viewBox: [box.x, box.y, box.width, box.height].join(' '),
    width: box.width, height: box.height, 'font-family': 'system-ui, sans-serif' });
  make('rect', { x: box.x, y: box.y, width: box.width, height: box.height, fill: theme.background }, root);
  const map = new Map(model.nodes.map(node => [node.id, node]));
  const defs = make('defs', {}, root);
  const images = new Map();
  const ctx = document.createElement('canvas').getContext('2d');
  const renderNode = (node, index) => {
    const meta = canvasNodeMeta(node), w = node.width, h = node.height;
    const angle = Number(meta.angle) || 0;
    const group = make('g', { transform: `translate(${node.x} ${node.y}) rotate(${angle} ${w/2} ${h/2})` }, root);
    const stroke = canvasColor(node.color, theme.border);
    if (meta.points?.length) {
      for (let i = 1; i < meta.points.length; i++) {
        const previous = meta.points[i - 1], point = meta.points[i];
        make('line', { x1: previous[0], y1: previous[1], x2: point[0], y2: point[1],
          stroke: canvasColor(node.color, theme.text), 'stroke-width': 1 + point[2] * 7, 'stroke-linecap': 'round' }, group);
      }
      return;
    }
    const attrs = { stroke, 'stroke-width': 1.5, fill: node.type === 'group' ? 'none'
      : meta.sticky ? canvasColor(node.color, '#ecca6d') : theme.panel };
    if (node.type === 'group') attrs['stroke-dasharray'] = '8 6';
    const clip = make('clipPath', { id: 'clip-' + index }, defs);
    const shape = parent => {
      if (meta.shape === 'ellipse') return make('ellipse', { cx: w/2, cy: h/2, rx: w/2, ry: h/2 }, parent);
      if (meta.shape === 'diamond') return make('polygon', { points: `${w/2},0 ${w},${h/2} ${w/2},${h} 0,${h/2}` }, parent);
      return make('rect', { x: 0, y: 0, width: w, height: h }, parent);
    };
    shape(clip);
    const outline = shape(group);
    Object.entries(attrs).forEach(([key, value]) => outline.setAttribute(key, value));
    const inside = make('g', { 'clip-path': 'url(#clip-' + index + ')' }, group);
    if (images.has(node.id)) {
      make('image', { href: images.get(node.id), width: w, height: h, preserveAspectRatio: 'xMidYMid meet' }, inside);
      return;
    }
    const note = node.type === 'file' ? notes.get(node.file) : null;
    const label = note ? note.title + '\n' + (note.snip || '') : canvasNodeTitle(node);
    const inset = meta.shape === 'ellipse' || meta.shape === 'diamond' ? .21 : 0;
    const x = 12 + w * inset, y = 12 + h * inset;
    ctx.font = '14px system-ui';
    const text = make('text', { fill: meta.sticky ? '#292011' : theme.text, 'font-size': 14 }, inside);
    painter.lines(ctx, label, Math.max(20, w - 2*x), Math.max(1, Math.floor((h - 2*y)/20)))
      .forEach((line, i) => { make('tspan', { x, y: y + 14 + i*20 }, text).textContent = line; });
  };
  for (const node of model.nodes.filter(canvasIsImage)) {
    try {
      const image = painter.image(node);
      if (!(image.complete && image.naturalWidth)) continue;
      const copy = document.createElement('canvas');
      const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
      copy.width = Math.max(1, Math.round(image.naturalWidth * scale));
      copy.height = Math.max(1, Math.round(image.naturalHeight * scale));
      copy.getContext('2d').drawImage(image, 0, 0, copy.width, copy.height);
      images.set(node.id, copy.toDataURL('image/png'));
    } catch { /* Unavailable image cards retain their filename in the export. */ }
  }
  model.nodes.forEach((node, i) => { if (node.type === 'group') renderNode(node, i); });
  for (const edge of model.edges) {
    const p = canvasEdgePath(edge, map);
    if (!p) continue;
    const color = canvasColor(edge.color, theme.border);
    make('path', { d: `M ${p[0]} ${p[1]} C ${p.slice(2).join(' ')}`,
      fill: 'none', stroke: color, 'stroke-width': 2 }, root);
    const arrow = (x, y, fx, fy) => {
      const angle = Math.atan2(y - fy, x - fx);
      const sides = [-.52, .52].map(offset => [x - 12*Math.cos(angle + offset), y - 12*Math.sin(angle + offset)].join(','));
      make('polygon', { points: [x + ',' + y, ...sides].join(' '), fill: color }, root);
    };
    if (edge.fromEnd === 'arrow') arrow(p[0], p[1], p[2], p[3]);
    if (edge.toEnd === 'arrow') arrow(p[6], p[7], p[4], p[5]);
    if (edge.label) make('text', { x: (p[0]+3*p[2]+3*p[4]+p[6])/8, y: (p[1]+3*p[3]+3*p[5]+p[7])/8,
      'text-anchor': 'middle', 'font-size': 13, fill: theme.text, stroke: theme.background,
      'stroke-width': 4, 'paint-order': 'stroke' }, root).textContent = edge.label;
  }
  model.nodes.forEach((node, i) => { if (node.type !== 'group') renderNode(node, i); });
  return new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' });
}

async function exportCanvas(workspace, format) {
  const model = new CanvasDocument(workspace.model.snapshot());
  const name = workspace.name.replace(/\.canvas$/, '');
  if (format === 'canvas') {
    downloadCanvasFile(new Blob([JSON.stringify(model.portable(), null, 2)], { type: 'application/json' }), name + '.canvas');
    return;
  }
  model.data.nodes = model.nodes.filter(node => !canvasNodeMeta(node).hidden);
  if (!model.nodes.length) { workspace.inform('Add or show a card before exporting'); return; }
  workspace.inform('Preparing ' + format.toUpperCase() + '…');
  try {
    const box = canvasBounds(model.nodes, 30), theme = workspace.theme();
    // Await local images with a short bound so missing attachments cannot stall the export.
    const images = model.nodes.filter(canvasIsImage).slice(0, 120).map(node => workspace.painter.image(node));
    await Promise.race([Promise.allSettled(images.map(image => image.decode())), new Promise(resolve => setTimeout(resolve, 1600))]);
    if (format === 'svg') {
      downloadCanvasFile(await canvasSvg(model, box, theme, workspace.painter, workspace.noteTitles), name + '.svg');
    } else {
      const scale = Math.min(2, 4000 / Math.max(box.width, box.height),
        Math.sqrt(12000000 / (box.width * box.height)));
      const output = document.createElement('canvas');
      output.width = Math.max(1, Math.ceil(box.width * scale)); output.height = Math.max(1, Math.ceil(box.height * scale));
      const ctx = output.getContext('2d');
      ctx.fillStyle = theme.background; ctx.fillRect(0, 0, output.width, output.height);
      ctx.setTransform(scale, 0, 0, scale, -box.x * scale, -box.y * scale);
      workspace.painter.paint(ctx, model, box, theme, workspace.noteTitles);
      const blob = await new Promise(resolve => output.toBlob(resolve, format === 'pdf' ? 'image/jpeg' : 'image/png', .92));
      if (!blob) throw new Error('The canvas could not be exported at this size');
      if (format === 'pdf') downloadCanvasFile(canvasPdf(new Uint8Array(await blob.arrayBuffer()),
        output.width, output.height), name + '.pdf');
      else downloadCanvasFile(blob, name + '.png');
    }
    workspace.inform('Exported ' + format.toUpperCase());
  } catch (error) { workspace.inform(error.message); }
}
