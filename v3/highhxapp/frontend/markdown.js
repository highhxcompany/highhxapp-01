/* ───────── markdown → safe HTML (small, no dependencies) ───────── */
const MD = (() => {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function inline(src, ctx) {
    const st = [];
    const put = h => { st.push(h); return '\u0001' + (st.length - 1) + '\u0001'; };
    let s = esc(src.replaceAll('\u0001', '\uFFFD'));
    s = s.replace(/`([^`\n]+)`/g, (m, c) => put('<code>' + c + '</code>'));
    const equation = math => put('<span class="math-inline" data-local-math="' + math + '">' + math + '</span>');
    s = s.replace(/\\\(([^\n]+?)\\\)/g, (_match,math) => equation(math));
    s = s.replace(/(?<![\\$])\$(?![\s$])([^$\n]*?\S)\$(?![\d$])/g, (_match,math) => equation(math));
    s = s.replace(/(?:^|\s)\^([\w-]+)\s*$/, (_match, id) =>
      put('<span data-block-anchor="' + id + '"></span>'));
    s = s.replace(/\[\[([^\]\n]+?)\]\]/g, (m, inner) => {
      const parts = inner.split('|'), title = parts[0].trim(), alias = (parts[1] || parts[0]).trim();
      const ok = ctx && ctx.resolve && ctx.resolve(title);
      return put('<a class="wl' + (ok ? '' : ' miss') + '" data-t="' + title + '">' + alias + '</a>');
    });
    s = s.replace(/\[@([\w:.-]+)\]/g, (_match,id) =>
      put('<a class="note-citation" href="#citation-' + id + '">' + id + '</a>'));
    s = s.replace(/\[\^([\w-]+)\]/g, (_match, id) =>
      put('<sup><a class="footnote-ref" href="#note-footnote-' + id + '" data-footnote="' + id + '">'
        + id + '</a></sup>'));
    s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+)\)/g,
      (m, t, u) => put('<a class="ext" href="' + u + '" target="_blank" rel="noopener">' + t + '</a>'));
    s = s.replace(/\[([^\]\n]*)\]\((?:\.\.\/)*_assets\/([^)\s]+)\)/g,
      (m, t, n) => put('<a class="asset" data-n="' + n + '">' + (t || n) + '</a>'));
    s = s.replace(/(^|[\s(>\u0001])(https?:\/\/[^\s<\u0001]+[^\s<.,;:!?)'"\]\u0001])/g,
      (m, p, u) => p + put('<a class="ext" href="' + u + '" target="_blank" rel="noopener">' + u + '</a>'));
    s = s.replace(/\*\*([^\n]+?)\*\*/g, (m, t) => put('<strong>' + t + '</strong>'));
    s = s.replace(/__([^\n]+?)__/g, (m, t) => put('<strong>' + t + '</strong>'));
    s = s.replace(/(^|[^\w*])\*([^\s*][^*\n]*?)\*(?![\w*])/g, (m, p, t) => p + put('<em>' + t + '</em>'));
    s = s.replace(/(^|[^\w_])_([^\s_][^_\n]*?)_(?![\w_])/g, (m, p, t) => p + put('<em>' + t + '</em>'));
    s = s.replace(/~~([^\n]+?)~~/g, (m, t) => put('<del>' + t + '</del>'));
    s = s.replace(/(^|[^\w#\/&"'>;])#([A-Za-z][\w-]*(?:\/[\w-]+)*)/g, (m, p, t) =>
      /^[0-9a-fA-F]{3,8}$/.test(t) ? m : p + put('<a class="tag" data-tag="' + t.toLowerCase() + '">#' + t + '</a>'));
    for (let k = 0; k < 6 && /\u0001\d+\u0001/.test(s); k++) s = s.replace(/\u0001(\d+)\u0001/g, (m, i) => st[+i]);
    return s;
  }

  const splitRow = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
  const SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  const START = /^(<details>|\[@[\w:.-]+\]:|\$\$|!\[\[|\[\^[\w-]+\]:|#{1,6}\s|:::|\[(bookmark|embed)\]\(|```|>\s?|\s*([-*+]|\d+[.)])\s+|\s*(-{3,}|\*{3,}|_{3,})\s*$)/;

  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };
  function bookmarkHtml(u) {
    return '<a class="bm ext" href="' + esc(u) + '" target="_blank" rel="noopener" data-u="' + esc(u) + '"><span class="bmb"><b class="bmt">' + esc(host(u)) + '</b><span class="bmd"></span><small>' + esc(u) + '</small></span><img class="bmi" alt="" hidden></a>';
  }
  function embedHtml(u) {
    let m, src = u, r = 'r4x3';
    if ((m = u.match(/(?:youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{6,})/))) { src = 'https://www.youtube.com/embed/' + m[1]; r = 'r16x9'; }
    else if ((m = u.match(/vimeo\.com\/(\d+)/))) { src = 'https://player.vimeo.com/video/' + m[1]; r = 'r16x9'; }
    else if (/loom\.com\/share\//.test(u)) { src = u.replace('/share/', '/embed/'); r = 'r16x9'; }
    else if (/google\.[a-z.]+\/maps/.test(u)) { const q = u.match(/[?&]q=([^&]+)/) || u.match(/\/maps\/place\/([^/@?]+)/) || u.match(/@(-?[\d.]+,-?[\d.]+)/); if (q) src = 'https://maps.google.com/maps?q=' + q[1] + '&output=embed'; }
    else if (/figma\.com\//.test(u)) src = 'https://www.figma.com/embed?embed_host=jot&url=' + encodeURIComponent(u);
    let sandbox = 'allow-scripts allow-popups allow-presentation';
    try {
      if (new URL(src).origin !== location.origin) sandbox += ' allow-same-origin';
    } catch (_) { /* Keep opaque origins when the embed origin cannot be established. */ }
    return '<div class="embed ' + r + '"><iframe src="' + esc(src) + '" loading="lazy" allowfullscreen referrerpolicy="no-referrer" sandbox="' + sandbox + '"></iframe><a class="ext" href="' + esc(u) + '" target="_blank" rel="noopener">Open ↗</a></div>';
  }
  function render(src, ctx) {
    const lines = src.split('\n'), out = [], footnotes = [], citations = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (/^\s*$/.test(line)) { out.push('<div class="gap"></div>'); i++; continue; }
      if (/^\s*\$\$/.test(line)) {
        const one = line.match(/^\s*\$\$(.+)\$\$\s*$/);
        let math;
        if (one) { math = one[1]; i++; }
        else {
          const buffer = [line.replace(/^\s*\$\$/, '')];
          let end = i + 1;
          while (end < lines.length && !/^\s*\$\$\s*$/.test(lines[end])) buffer.push(lines[end++]);
          if (end < lines.length) { math = buffer.join('\n').trim(); i = end + 1; }
        }
        if (math !== undefined) {
          out.push('<div class="math-block" data-local-math="' + esc(math) + '">' + esc(math) + '</div>');
          continue;
        }
      }
      const definition = line.match(/^\[\^([\w-]+)\]:\s*(.*)$/);
      if (definition) {
        const text = [definition[2]];
        i++;
        while (i < lines.length && /^(?: {4}|\t)/.test(lines[i])) text.push(lines[i++].trim());
        footnotes.push([definition[1], text.join(' ')]);
        continue;
      }
      const citation = line.match(/^\[@([\w:.-]+)\]:\s*(.*)$/);
      if(citation){citations.push([citation[1],citation[2]]);i++;continue;}
      const reference = line.match(/^!\[\[([^\]\n]+)\]\]\s*$/);
      if (reference && ctx?.embeds) {
        const synced=reference[1].startsWith('sync:');
        const value = esc(synced?reference[1].slice(5):reference[1]);
        out.push('<section class="note-embed"'+(synced?' data-sync':'')+' data-ref="' + value + '"><a href="#">' + value
          + '</a><div class="note-embed-body">Loading note…</div></section>');
        i++;
        continue;
      }
      if (/^:::columns\s*$/.test(line)) {
        const cols = [[]]; i++;
        while (i < lines.length && !/^:::\s*$/.test(lines[i])) { if (/^\|\|\|\s*$/.test(lines[i])) cols.push([]); else cols[cols.length - 1].push(lines[i]); i++; }
        i++; out.push('<div class="cols c' + Math.min(cols.length, 4) + '">' + cols.map(c => '<div class="col">' + render(c.join('\n'), ctx) + '</div>').join('') + '</div>'); continue;
      }
      { const bm = line.match(/^\[(bookmark|embed)\]\((https?:\/\/[^)\s]+)\)\s*$/);
        if (bm) { out.push(bm[1] === 'embed' ? embedHtml(bm[2]) : bookmarkHtml(bm[2])); i++; continue; } }
      if (/^```/.test(line)) {
        const lang = ((line.match(/^```\s*([\w+#.-]*)/) || [])[1] || '').toLowerCase(), buf = []; i++;
        while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
        i++;
        out.push('<pre data-lang="' + esc(lang) + '"><code>' + highlight(buf.join('\n'), lang) + '</code></pre>');
        continue;
      }
      let m = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
      if (m) { out.push('<h' + m[1].length + '>' + inline(m[2], ctx) + '</h' + m[1].length + '>'); i++; continue; }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { out.push('<hr>'); i++; continue; }
      if (/^>\s?/.test(line)) {
        const raw = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) raw.push(lines[i++].replace(/^>\s?/, ''));
        const co = raw[0].match(/^\[!(\w+)\]([+-])?\s*(.*)$/);
        if (co) {
          const kind = co[1].toLowerCase(), icon = { note: '💡', tip: '✅', info: 'ℹ️', warning: '⚠️', important: '❗', caution: '🔥', quote: '❝', voice: '🎙' }[kind] || '💡';
          raw[0] = co[3];
          if(co[2]){
            out.push('<details class="callout c-'+kind+'"'+(co[2]==='+'?' open':'')+'><summary>'+icon+' '+inline(raw[0]||kind,ctx)+'</summary><div class="dbody">'+render(raw.slice(1).join('\n'),ctx)+'</div></details>');
            continue;
          }
          out.push('<div class="callout c-' + kind + '" data-i="' + icon + '">' + raw.map(l => inline(l, ctx)).join('<br>') + '</div>');
        } else out.push('<blockquote>' + raw.map(l => inline(l, ctx)).join('<br>') + '</blockquote>');
        continue;
      }
      if ((m = line.match(/^<details>\s*<summary>(.*?)<\/summary>\s*(.*)$/i))) {
        const inner = m[2] ? [m[2]] : []; i++;
        while (i < lines.length && !/^\s*<\/details>\s*$/i.test(lines[i])) inner.push(lines[i++]);
        i++;
        out.push('<details><summary>' + inline(m[1], ctx) + '</summary><div class="dbody">' + render(inner.join('\n'), ctx) + '</div></details>');
        continue;
      }
      if (line.includes('|') && i + 1 < lines.length && SEP.test(lines[i + 1]) && lines[i + 1].includes('-')) {
        const head = splitRow(line), al = splitRow(lines[i + 1]).map(c => /^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : 'left');
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && !/^\s*$/.test(lines[i])) rows.push(splitRow(lines[i++]));
        const cell = (tag, c, k) => '<' + tag + ' style="text-align:' + (al[k] || 'left') + '">' + inline(c, ctx) + '</' + tag + '>';
        out.push('<table><thead><tr>' + head.map((c, k) => cell('th', c, k)).join('') + '</tr></thead><tbody>' +
          rows.map(r => '<tr>' + head.map((_, k) => cell('td', r[k] || '', k)).join('') + '</tr>').join('') + '</tbody></table>');
        continue;
      }
      if ((m = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/))) {
        while (i < lines.length && (m = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/))) {
          const lvl = Math.min(4, Math.floor(m[1].replace(/\t/g, '  ').length / 2));
          const ordered = /\d/.test(m[2]);
          const b = ordered ? m[2] : ['•', '◦', '▪', '•', '◦'][lvl];
          out.push('<div class="li l' + lvl + '" data-b="' + b + '">' + inline(m[3], ctx) + '</div>');
          i++;
        }
        continue;
      }
      const buf = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) && (buf.length === 0 || !START.test(lines[i]))) buf.push(inline(lines[i++], ctx));
      out.push('<p>' + buf.join('<br>') + '</p>');
    }
    if (footnotes.length) out.push('<dl class="note-footnotes">' + footnotes.map(([id, text]) =>
      '<dt data-footnote-definition="' + id + '">' + id + '</dt><dd>' + inline(text, ctx) + '</dd>'
    ).join('') + '</dl>');
    if(citations.length)out.push('<section class="note-bibliography"><h3>References</h3>'+citations.map(([id,value])=>'<p id="citation-'+id+'"><b>'+id+'</b> '+inline(value,ctx)+'</p>').join('')+'</section>');
    return out.join('');
  }


  /* tiny syntax colouring: comments, strings, numbers, keywords. Good enough to read code at a glance. */
  const KW = {
    py: 'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield None True False self cls print end do then unless begin rescue module puts require nil defp defmodule fn',
    js: 'abstract async await break case catch class const constructor continue debugger default delete do else enum export extends false final finally for from function get if implements import in instanceof interface let new null of override package private protected public readonly return set static super switch this throw true try type typeof undefined var void while with yield boolean number string any object fun val data object when open lateinit suspend guard func init extension protocol struct where some echo',
    c: 'auto bool break case char class const constexpr continue default defer do double else enum extern false final float fn for func go goto if impl import inline int interface let long loop match mod mut namespace new nil none nullptr package pub range register return select short signed sizeof static struct switch template this trait true try type typedef typename union unsafe unsigned use using var virtual void volatile where while chan map byte rune string str u8 u16 u32 u64 i8 i16 i32 i64 usize isize f32 f64 Self self',
    sh: 'if then else elif fi for while until do done case esac function in select time echo cd export local return exit source alias unset set read test true false',
    sql: 'select from where insert into values update set delete create table drop alter add column index view join left right inner outer full cross on group by order having limit offset as and or not null is in like between distinct union all exists case when then else end primary key foreign references default unique check constraint with begin commit rollback'
  };
  const FAM = { python: 'py', py: 'py', python3: 'py', ruby: 'py', rb: 'py', elixir: 'py', ex: 'py', exs: 'py', julia: 'py', lua: 'py', r: 'py', nim: 'py', crystal: 'py',
    javascript: 'js', js: 'js', jsx: 'js', mjs: 'js', typescript: 'js', ts: 'js', tsx: 'js', java: 'js', kotlin: 'js', kt: 'js', swift: 'js', dart: 'js', php: 'js', scala: 'js', csharp: 'js', cs: 'js', 'c#': 'js', json: 'js', vue: 'js', svelte: 'js',
    c: 'c', cpp: 'c', 'c++': 'c', cc: 'c', h: 'c', hpp: 'c', go: 'c', golang: 'c', rust: 'c', rs: 'c', zig: 'c', objc: 'c', glsl: 'c',
    bash: 'sh', sh: 'sh', shell: 'sh', zsh: 'sh', console: 'sh', fish: 'sh', powershell: 'sh', ps1: 'sh', yaml: 'sh', yml: 'sh', toml: 'sh', dockerfile: 'sh', makefile: 'sh', perl: 'py', pl: 'py',
    sql: 'sql', sqlite: 'sql', mysql: 'sql', postgres: 'sql', psql: 'sql' };
  const HASH = new Set(['py', 'sh']), kwSets = {};
  function highlight(code, lang) {
    const fam = FAM[lang]; if (!fam || code.length > 40000) return esc(code);
    const kw = kwSets[fam] || (kwSets[fam] = new Set(KW[fam].split(' ')));
    const sqlc = fam === 'sql', hash = HASH.has(fam) && lang !== 'lua';
    const lineC = sqlc || lang === 'lua' || lang === 'haskell' ? '--[^\n]*' : hash ? '#[^\n]*' : '\\/\\/[^\n]*';
    const re = new RegExp('(' + lineC + (sqlc || hash ? '' : '|\\/\\*[\\s\\S]*?\\*\\/') + ')|("(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'|`(?:\\\\.|[^`\\\\])*`)|(\\b0x[\\da-fA-F]+\\b|\\b\\d+(?:\\.\\d+)?\\b)|([A-Za-z_][\\w]*)', 'g');
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index)); last = re.lastIndex;
      const t = esc(m[0]);
      if (m[1]) out += '<i class="tc">' + t + '</i>';
      else if (m[2]) out += '<i class="ts">' + t + '</i>';
      else if (m[3]) out += '<i class="tn">' + t + '</i>';
      else { const w = sqlc ? m[4].toLowerCase() : m[4]; out += kw.has(w) ? '<i class="tk">' + t + '</i>' : (/^[A-Z][A-Za-z0-9_]*$/.test(m[4]) && fam !== 'sh' ? '<i class="tt">' + t + '</i>' : t); }
    }
    return out + esc(code.slice(last));
  }

  /* where in the markdown source did the user click on the rendered text? (best-effort) */
  function caretOffset(mdEl, src, x, y) {
    let r = null;
    if (document.caretRangeFromPoint) r = document.caretRangeFromPoint(x, y);
    else if (document.caretPositionFromPoint) {
      const p = document.caretPositionFromPoint(x, y);
      if (p) { r = document.createRange(); r.setStart(p.offsetNode, p.offset); }
    }
    if (!r || !mdEl.contains(r.startContainer)) return src.length;
    const pre = document.createRange();
    pre.selectNodeContents(mdEl);
    pre.setEnd(r.startContainer, r.startOffset);
    let k = pre.toString().length, vis = '';
    const w = document.createTreeWalker(mdEl, NodeFilter.SHOW_TEXT); let n;      // code-block buttons and Run output are not part of the note text
    while ((n = w.nextNode())) {
      if (n.parentElement && n.parentElement.closest('.cout,.cbar')) { try { if (pre.comparePoint(n, n.length) <= 0) k -= n.length; } catch (e) {} }
      else vis += n.nodeValue;
    }
    let i = 0, j = 0;
    while (i < k && j < src.length) { if (src[j] === vis[i]) { i++; j++; } else j++; }
    return j;
  }

  return { render, inline, esc, caretOffset, highlight };
})();

