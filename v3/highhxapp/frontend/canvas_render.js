/* Canvas2D painting shared by the live viewport, minimap and raster exports. */
const canvasPalette = { '1': '#e57675', '2': '#efad70', '3': '#ecca6d', '4': '#80c69a',
  '5': '#72bebd', '6': '#b89de3' };
function canvasColor(value, fallback) {
  if (typeof value !== 'string') return fallback;
  return Object.hasOwn(canvasPalette, value) ? canvasPalette[value] : /^#[a-f0-9]{6}$/i.test(value) ? value : fallback;
}
const canvasAttachment = node => '/api/canvas_file?path=' + encodeURIComponent(node.file);
const canvasIsImage = node => node.type === 'file' && /\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(node.file);

class CanvasPainter {
  constructor(redraw) {
    this.images = new Map();
    this.redraw = redraw;
  }

  image(node) {
    const url = canvasAttachment(node);
    if (!this.images.has(url)) {
      if (this.images.size >= 120) this.images.delete(this.images.keys().next().value);
      const image = new Image();
      image.onload = this.redraw;
      image.src = url;
      this.images.set(url, image);
    }
    return this.images.get(url);
  }

  grid(ctx, box, zoom, theme) {
    const spacing = zoom < .45 ? 100 : 20;
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1 / zoom;
    ctx.beginPath();
    for (let x = Math.floor(box.x / spacing) * spacing; x < box.x + box.width; x += spacing) {
      ctx.moveTo(x, box.y); ctx.lineTo(x, box.y + box.height);
    }
    for (let y = Math.floor(box.y / spacing) * spacing; y < box.y + box.height; y += spacing) {
      ctx.moveTo(box.x, y); ctx.lineTo(box.x + box.width, y);
    }
    ctx.stroke();
  }

  edge(ctx, edge, points, theme, selected) {
    ctx.strokeStyle = ctx.fillStyle = canvasColor(edge.color, selected ? theme.accent : theme.border);
    ctx.lineWidth = selected ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    ctx.bezierCurveTo(...points.slice(2));
    ctx.stroke();
    const arrow = (x, y, fromX, fromY) => {
      const angle = Math.atan2(y - fromY, x - fromX);
      ctx.beginPath(); ctx.moveTo(x, y);
      for (const offset of [-.52, .52]) ctx.lineTo(x - 12 * Math.cos(angle + offset), y - 12 * Math.sin(angle + offset));
      ctx.closePath(); ctx.fill();
    };
    if (edge.fromEnd === 'arrow') arrow(points[0], points[1], points[2], points[3]);
    if (edge.toEnd === 'arrow') arrow(points[6], points[7], points[4], points[5]);
    if (edge.label) {
      ctx.font = '13px system-ui';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const x = (points[0] + 3 * points[2] + 3 * points[4] + points[6]) / 8;
      const y = (points[1] + 3 * points[3] + 3 * points[5] + points[7]) / 8;
      const width = ctx.measureText(edge.label).width;
      ctx.fillStyle = theme.background; ctx.fillRect(x - width / 2 - 4, y - 10, width + 8, 20);
      ctx.fillStyle = theme.text; ctx.fillText(edge.label, x, y);
    }
  }

  lines(ctx, input, width, limit) {
    const lines = [];
    for (const paragraph of String(input).slice(0, 6000).split('\n')) {
      let line = '';
      for (const word of paragraph.split(/\s+/)) {
        if (line && ctx.measureText(line + ' ' + word).width > width) { lines.push(line); line = ''; }
        if (lines.length >= limit) return lines;
        line += (line ? ' ' : '') + word;
      }
      lines.push(line);
      if (lines.length >= limit) return lines;
    }
    return lines;
  }

  node(ctx, node, theme, selected, noteTitles) {
    const meta = canvasNodeMeta(node), { width: w, height: h } = node;
    ctx.save();
    ctx.translate(node.x + w / 2, node.y + h / 2);
    ctx.rotate((Number(meta.angle) || 0) * Math.PI / 180);
    ctx.translate(-w / 2, -h / 2);
    if (meta.points?.length) {
      ctx.strokeStyle = canvasColor(node.color, theme.text); ctx.lineCap = 'round';
      let last = meta.points[0];
      for (const point of meta.points) {
        ctx.lineWidth = 1 + point[2] * 7;
        ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(point[0], point[1]); ctx.stroke();
        last = point;
      }
    } else {
      ctx.fillStyle = meta.sticky ? canvasColor(node.color, '#ecca6d') : theme.panel;
      ctx.strokeStyle = canvasColor(node.color, theme.border);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (meta.shape === 'ellipse') ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      else if (meta.shape === 'diamond') {
        ctx.moveTo(w / 2, 0); ctx.lineTo(w, h / 2); ctx.lineTo(w / 2, h); ctx.lineTo(0, h / 2); ctx.closePath();
      } else ctx.rect(0, 0, w, h);
      if (node.type !== 'group') ctx.fill();
      else ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.save(); ctx.clip();
      if (canvasIsImage(node)) {
        const image = this.image(node);
        if (image.complete && image.naturalWidth) {
          const scale = Math.min(w / image.naturalWidth, h / image.naturalHeight);
          const iw = image.naturalWidth * scale, ih = image.naturalHeight * scale;
          ctx.drawImage(image, (w - iw) / 2, (h - ih) / 2, iw, ih);
        }
      }
      const note = node.type === 'file' ? noteTitles.get(node.file) : null;
      const label = note ? note.title + (note.snip ? '\n' + note.snip : '') : canvasNodeTitle(node);
      if (!canvasIsImage(node) || !this.image(node).naturalWidth) {
        ctx.fillStyle = meta.sticky ? '#292011' : theme.text;
        ctx.font = node.type === 'group' ? '600 15px system-ui' : '14px system-ui';
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        const inset = meta.shape === 'diamond' || meta.shape === 'ellipse' ? .21 : 0;
        const left = 12 + w * inset, top = 12 + h * inset;
        this.lines(ctx, label, Math.max(20, w - 2 * left), Math.max(1, Math.floor((h - 2 * top) / 20)))
          .forEach((line, index) => ctx.fillText(line, left, top + index * 20, Math.max(1, w - 2 * left)));
      }
      ctx.restore();
    }
    if (selected) {
      ctx.strokeStyle = theme.accent; ctx.lineWidth = 2; ctx.setLineDash([5, 3]); ctx.strokeRect(0, 0, w, h);
      ctx.setLineDash([]);
      if (!meta.locked && !meta.points?.length) {
        ctx.fillStyle = theme.accent; ctx.fillRect(w - 6, h - 6, 12, 12);
      }
    }
    if (meta.locked) {
      ctx.font = '13px system-ui'; ctx.fillStyle = theme.text; ctx.fillText('🔒', w - 23, 18);
    }
    ctx.restore();
  }

  paint(ctx, model, box, theme, noteTitles, options = {}) {
    const map = new Map(model.nodes.filter(node => !canvasNodeMeta(node).hidden).map(node => [node.id, node]));
    const visible = [...map.values()].filter(node => canvasIntersects(canvasBox(node), box));
    for (const group of visible.filter(node => node.type === 'group')) {
      this.node(ctx, group, theme, options.selection && model.selected.has(group.id), noteTitles);
    }
    for (const edge of model.edges) {
      const path = canvasEdgePath(edge, map);
      if (!path) continue;
      const xs = [path[0], path[2], path[4], path[6]], ys = [path[1], path[3], path[5], path[7]];
      const bounds = { x: Math.min(...xs) - 18, y: Math.min(...ys) - 18,
        width: Math.max(...xs) - Math.min(...xs) + 36, height: Math.max(...ys) - Math.min(...ys) + 36 };
      if (canvasIntersects(bounds, box)) this.edge(ctx, edge, path, theme, options.edge === edge.id);
    }
    for (const node of visible.filter(node => node.type !== 'group')) {
      this.node(ctx, node, theme, options.selection && model.selected.has(node.id), noteTitles);
    }
  }
}
