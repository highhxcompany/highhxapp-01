import base64, csv, html, io, json, os, re, secrets, shutil, struct, subprocess, sys, tempfile, textwrap, time, zipfile
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from .storage import ASSETS, safe

# ---- converter: turn files into other formats (uses what the Mac already has, plus optional free tools) ----
CONV_OUT = Path.home() / "Downloads" / "highhxapp converted"


def _have(*names):
    return any(shutil.which(n) for n in names)


_SOFF = {}


def _soffice():
    """The real LibreOffice program, or None. (Homebrew can leave a 'soffice' shortcut that points to nothing.)"""
    if "p" in _SOFF:
        return _SOFF["p"]
    cands = ["/Applications/LibreOffice.app/Contents/MacOS/soffice", shutil.which("soffice"), shutil.which("libreoffice")]
    found = None
    for c in cands:
        if c and os.path.exists(c):
            try:
                if subprocess.run([c, "--version"], capture_output=True, timeout=40).returncode == 0:
                    found = c
                    break
            except Exception:
                pass
    _SOFF["p"] = found
    return found


from functools import lru_cache


@lru_cache(maxsize=1)
def _af_formats():
    try:
        result=subprocess.run(["afconvert","-hf"],capture_output=True,text=True,timeout=3)
        return result.stdout+result.stderr
    except (OSError,subprocess.TimeoutExpired):
        return ""


def conv_tools():
    mac = sys.platform == "darwin"
    return {"lame": _have("lame"), "sips": mac and _have("sips"), "textutil": mac and _have("textutil"), "afconvert": mac and _have("afconvert"),
            "pdfkit": mac and _have("osascript"), "ffmpeg": _have("ffmpeg"), "pandoc": _have("pandoc"),
            "soffice": bool(_soffice()), "magick": _have("magick", "convert"), "poppler": _have("pdftotext", "pdftoppm")}


CONV_HINT = {"ffmpeg": "brew install ffmpeg", "pandoc": "brew install pandoc", "soffice": "brew install --cask libreoffice",
             "magick": "brew install imagemagick ghostscript", "poppler": "brew install poppler",
             "sips": "needs macOS", "textutil": "needs macOS", "afconvert": "needs macOS", "pdfkit": "needs macOS"}
IMG_EXT = {"jpg", "jpeg", "png", "gif", "tiff", "tif", "bmp", "heic", "heif", "webp", "ico"}
DOC_EXT = {"txt", "rtf", "html", "htm", "doc", "docx", "odt", "rtfd", "webarchive"}
AUD_EXT = {"m4a", "mp3", "wav", "aiff", "aif", "caf", "aac", "flac", "ogg", "opus"}
VID_EXT = {"mp4", "mov", "m4v", "mkv", "webm", "avi", "gif"}
OFFICE_EXT = {"doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp", "rtf", "txt", "csv"}
SIPS_OUT = {"jpg": "jpeg", "png": "png", "gif": "gif", "tiff": "tiff", "bmp": "bmp", "heic": "heic", "pdf": "pdf"}
TEXTUTIL_OUT = {"txt": "txt", "rtf": "rtf", "html": "html", "doc": "doc", "docx": "docx", "odt": "odt"}
AF_OUT = {"m4a": ("m4af", "aac"), "wav": ("WAVE", "LEI16"), "aiff": ("AIFF", "BEI16"), "caf": ("caff", "LEI16"), "flac": ("flac", "flac")}


def _norm(ext):
    ext = ext.lower().lstrip(".")
    return {"jpeg": "jpg", "tif": "tiff", "htm": "html", "markdown": "md", "aif": "aiff", "heif": "heic"}.get(ext, ext)


def conv_rules(ext):
    """Every way the file could be converted: [(to, engine, tool-needed, group)]."""
    e = _norm(ext)
    R = []
    def add(to, eng, tool, grp):
        if to != e:
            R.append((to, eng, tool, grp))
    if e in IMG_EXT:
        for to in ("jpg", "png", "gif", "tiff", "bmp", "heic", "pdf"):
            add(to, "sips", "sips", "Images")
        for to in ("webp", "png", "jpg", "pdf", "ico"):
            add(to, "magick", "magick", "Images")
        if e == "jpg":
            add("pdf", "jpg2pdf", None, "Images")
    if e == "pdf":
        add("txt", "pdfkit_txt", "pdfkit", "Documents"); add("txt", "poppler_txt", "poppler", "Documents")
        add("png", "pdfkit_png", "pdfkit", "Images"); add("jpg", "pdfkit_jpg", "pdfkit", "Images")
        add("png", "poppler_png", "poppler", "Images"); add("jpg", "poppler_jpg", "poppler", "Images"); add("png", "magick_pdf", "magick", "Images")
        add("docx", "soffice", "soffice", "Documents"); add("html", "pandoc", "pandoc", "Documents")
    if e in DOC_EXT:
        for to in TEXTUTIL_OUT:
            add(to, "textutil", "textutil", "Documents")
    if e == "docx":
        add("txt", "docx2txt", None, "Documents")
    if e in OFFICE_EXT or e in {"md", "html"}:
        add("pdf", "soffice", "soffice", "Documents")
    if e in {"md", "txt"}:
        add("pdf", "txt2pdf", None, "Documents")
    if e == "md":
        add("html", "md2html", None, "Documents"); add("docx", "pandoc", "pandoc", "Documents"); add("txt", "md2txt", None, "Documents")
        add("epub", "pandoc", "pandoc", "Documents")
    if e == "html":
        add("md", "html2md", None, "Documents"); add("txt", "html2txt", None, "Documents")
    if e in {"docx", "odt", "epub", "rst", "tex"}:
        add("md", "pandoc", "pandoc", "Documents"); add("html", "pandoc", "pandoc", "Documents")
    if e == "csv":
        add("json", "csv2json", None, "Data"); add("xlsx", "csv2xlsx", None, "Data"); add("tsv", "csv2tsv", None, "Data")
        add("html", "csv2html", None, "Data"); add("md", "csv2md", None, "Data")
    if e == "tsv":
        add("csv", "tsv2csv", None, "Data")
    if e == "json":
        add("csv", "json2csv", None, "Data")
    if e == "xlsx":
        add("csv", "xlsx2csv", None, "Data"); add("json", "xlsx2json", None, "Data")
    if e in {"xls", "xlsx", "ods"}:
        add("csv", "soffice", "soffice", "Data"); add("pdf", "soffice", "soffice", "Documents")
    if e=="wav":
        add("mp3","lame","lame","Audio")
    if e in AUD_EXT:
        for to in AF_OUT:
            add(to, "afconvert", "afconvert", "Audio")
        for to in ("mp3", "m4a", "wav", "flac", "ogg"):
            add(to, "ffmpeg", "ffmpeg", "Audio")
    if e in VID_EXT or e in AUD_EXT:
        for to in ("mp4", "mkv", "webm", "mov", "gif"):
            if e in VID_EXT:
                add(to, "ffmpeg", "ffmpeg", "Video")
        if e in VID_EXT:
            for to in ("mp3", "m4a", "wav"):
                add(to, "ffmpeg", "ffmpeg", "Audio")
    add("zip", "zip", None, "Other")
    if e == "zip":
        add("folder", "unzip", None, "Other")
    add("b64", "b64", None, "Other")
    if e == "b64":
        add("bin", "unb64", None, "Other")
    return R


def conv_targets(ext):
    T = conv_tools()
    best = {}
    for to, eng, tool, grp in conv_rules(ext):
        ok = tool is None or bool(T.get(tool))
        if ok and eng=="afconvert" and to in ("m4a","flac"):
            section = re.search(r"(?ms)^\s*'"+AF_OUT[to][0]+r"' = [^\n]*\n\s*data_formats:(.*?)(?=^\s*'[^']+' = |\Z)", _af_formats())
            ok = bool(section and re.search(r"'"+AF_OUT[to][1]+r" *'",section[1]))
        cur = best.get(to)
        if cur is None or (ok and not cur["ok"]) or (ok and cur["ok"] and tool is None and cur.get("tool") is not None):
            best[to] = {"to": to, "engine": eng, "tool": tool, "ok": ok, "group": grp, "hint": "" if ok else ("Needs " + tool + ": " + CONV_HINT.get(tool, ""))}
    return sorted(best.values(), key=lambda r: (not r["ok"], r["group"], r["to"]))


# ---- pure-Python converters ----
def _pdf_text_doc(text):
    lines = []
    for raw in text.replace("\r", "").split("\n"):
        h = re.match(r"(#{1,6})\s+(.*)", raw)
        if h:
            lines.append(("B", 15 if len(h.group(1)) < 3 else 12, h.group(2).strip()))
            continue
        t = re.sub(r"^(\s*)[-*]\s+", lambda m: m.group(1) + "• ", raw)
        t = re.sub(r"(\*\*|__|`)", "", t).replace("\t", "    ")
        w = textwrap.wrap(t, 92, replace_whitespace=False, drop_whitespace=False, subsequent_indent="  ") or [""]
        lines += [("R", 11, x) for x in w]
    pages, cur, y = [], [], 842 - 60
    for kind, size, t in lines:
        lead = size + 4
        if y - lead < 56:
            pages.append(cur); cur, y = [], 842 - 60
        y -= lead
        cur.append((kind, size, y, t))
    pages.append(cur)
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>", None,
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"]
    kids = []
    for pg in pages:
        ops = []
        for kind, size, y, t in pg:
            s = t.encode("cp1252", "replace").replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")
            ops.append(b"BT /F%d %d Tf 56 %d Td (" % (2 if kind == "B" else 1, size, y) + s + b") Tj ET")
        body = b"\n".join(ops)
        objs.append(b"<< /Length %d >>\nstream\n" % len(body) + body + b"\nendstream")
        cid = len(objs)
        objs.append(b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents %d 0 R >>" % cid)
        kids.append(len(objs))
    objs[1] = b"<< /Type /Pages /Count %d /Kids [%s] >>" % (len(kids), b" ".join(b"%d 0 R" % k for k in kids))
    return _pdf_pack(objs)


def _pdf_pack(objs):
    out = io.BytesIO()
    out.write(b"%PDF-1.4\n")
    offs = []
    for i, o in enumerate(objs, 1):
        offs.append(out.tell())
        out.write(b"%d 0 obj\n" % i + o + b"\nendobj\n")
    x = out.tell()
    out.write(b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1))
    for o in offs:
        out.write(b"%010d 00000 n \n" % o)
    out.write(b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, x))
    return out.getvalue()


def _jpeg_info(b):
    if b[:2] != b"\xff\xd8":
        raise ValueError("That is not a JPEG picture.")
    i = 2
    while i + 9 < len(b):
        if b[i] != 0xFF:
            i += 1
            continue
        m = b[i + 1]
        if m in (0xC0, 0xC1, 0xC2):
            return struct.unpack(">H", b[i + 5:i + 7])[0], struct.unpack(">H", b[i + 7:i + 9])[0], b[i + 9]
        i += 2 + struct.unpack(">H", b[i + 2:i + 4])[0]
    raise ValueError("Could not read this JPEG picture.")


def _pdf_from_jpegs(jpgs):
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>", None]
    kids = []
    for data in jpgs:
        h, w, comp = _jpeg_info(data)
        if comp not in (1, 3):
            raise ValueError("This JPEG uses a colour mode PDF can't take directly. Convert it to PNG first.")
        cs = b"/DeviceGray" if comp == 1 else b"/DeviceRGB"
        objs.append(b"<< /Type /XObject /Subtype /Image /Width %d /Height %d /ColorSpace %s /BitsPerComponent 8 /Filter /DCTDecode /Length %d >>\nstream\n" % (w, h, cs, len(data)) + data + b"\nendstream")
        img = len(objs)
        k = min(1.0, 595.0 / w, 842.0 / h)
        pw, ph = max(1, int(w * k)), max(1, int(h * k))
        cont = b"q %d 0 0 %d 0 0 cm /Im0 Do Q" % (pw, ph)
        objs.append(b"<< /Length %d >>\nstream\n" % len(cont) + cont + b"\nendstream")
        cid = len(objs)
        objs.append(b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] /Resources << /XObject << /Im0 %d 0 R >> >> /Contents %d 0 R >>" % (pw, ph, img, cid))
        kids.append(len(objs))
    objs[1] = b"<< /Type /Pages /Count %d /Kids [%s] >>" % (len(kids), b" ".join(b"%d 0 R" % k for k in kids))
    return _pdf_pack(objs)


def _md_inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    s = re.sub(r"!\[([^\]]*)\]\(([^)\s]+)\)", r'<img alt="\1" src="\2">', s)
    s = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", r'<a href="\2">\1</a>', s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<![*\w])\*([^*\n]+)\*(?!\w)", r"<em>\1</em>", s)
    return s


def md_to_html(md, title="Note"):
    out, i, lines = [], 0, md.replace("\r", "").split("\n")
    while i < len(lines):
        ln = lines[i]
        if ln.strip().startswith("```"):
            buf = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                buf.append(lines[i]); i += 1
            out.append("<pre><code>" + html.escape("\n".join(buf)) + "</code></pre>")
        elif re.match(r"#{1,6}\s", ln):
            n = len(ln) - len(ln.lstrip("#"))
            out.append("<h%d>%s</h%d>" % (n, _md_inline(ln[n:].strip()), n))
        elif re.match(r"\s*([-*_])\s*\1\s*\1[\s\1]*$", ln):
            out.append("<hr>")
        elif ln.startswith(">"):
            buf = []
            while i < len(lines) and lines[i].startswith(">"):
                buf.append(lines[i].lstrip("> ")); i += 1
            i -= 1
            out.append("<blockquote>" + _md_inline(" ".join(buf)) + "</blockquote>")
        elif re.match(r"\s*([-*]|\d+\.)\s+", ln):
            tag = "ol" if re.match(r"\s*\d+\.", ln) else "ul"
            items = []
            while i < len(lines) and re.match(r"\s*([-*]|\d+\.)\s+", lines[i]):
                t = re.sub(r"^\s*([-*]|\d+\.)\s+", "", lines[i])
                box = ""
                cb = re.match(r"\[( |x|X)\]\s+", t)
                if cb:
                    box, t = ("\u2611 " if cb.group(1) != " " else "\u2610 "), t[cb.end():]
                items.append("<li>" + box + _md_inline(t) + "</li>"); i += 1
            i -= 1
            out.append("<%s>%s</%s>" % (tag, "".join(items), tag))
        elif ln.strip():
            buf = []
            while i < len(lines) and lines[i].strip() and not re.match(r"(#{1,6}\s|```|>|\s*([-*]|\d+\.)\s)", lines[i]):
                buf.append(lines[i].strip()); i += 1
            i -= 1
            out.append("<p>" + _md_inline(" ".join(buf)) + "</p>")
        i += 1
    css = "body{font:17px/1.6 -apple-system,Helvetica,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;color:#1d1d1f}pre{background:#f5f5f7;padding:12px;border-radius:8px;overflow:auto}code{font-family:Menlo,monospace}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:14px;color:#555}img{max-width:100%}"
    return '<!doctype html><html><head><meta charset="utf-8"><title>%s</title><style>%s</style></head><body>\n%s\n</body></html>' % (html.escape(title), css, "\n".join(out))


class _H2T(HTMLParser):
    BLOCK = {"p", "div", "br", "tr", "li", "h1", "h2", "h3", "h4", "h5", "h6", "section", "article", "pre", "blockquote", "table", "ul", "ol"}

    def __init__(self, md=False):
        super().__init__(convert_charrefs=True)
        self.o, self.skip, self.md, self.href, self.pre = [], 0, md, None, False

    def handle_starttag(self, t, a):
        a = dict(a)
        if t in ("script", "style", "head"):
            self.skip += 1
        if self.skip:
            return
        if t in self.BLOCK:
            self.o.append("\n")
        if self.md:
            if t[0] == "h" and len(t) == 2 and t[1].isdigit():
                self.o.append("#" * int(t[1]) + " ")
            elif t == "li":
                self.o.append("- ")
            elif t in ("strong", "b"):
                self.o.append("**")
            elif t in ("em", "i"):
                self.o.append("*")
            elif t == "code":
                self.o.append("`")
            elif t == "a":
                self.href = a.get("href"); self.o.append("[")
            elif t == "img":
                self.o.append("![%s](%s)" % (a.get("alt", ""), a.get("src", "")))
            elif t == "pre":
                self.o.append("```\n"); self.pre = True

    def handle_endtag(self, t):
        if t in ("script", "style", "head"):
            self.skip = max(0, self.skip - 1)
        if self.skip:
            return
        if self.md:
            if t in ("strong", "b"):
                self.o.append("**")
            elif t in ("em", "i"):
                self.o.append("*")
            elif t == "code":
                self.o.append("`")
            elif t == "a":
                self.o.append("](%s)" % (self.href or "")); self.href = None
            elif t == "pre":
                self.o.append("\n```"); self.pre = False
        if t in self.BLOCK:
            self.o.append("\n")

    def handle_data(self, d):
        if not self.skip:
            self.o.append(d if self.pre else re.sub(r"\s+", " ", d))

    def text(self):
        return re.sub(r"\n{3,}", "\n\n", "".join(self.o)).strip() + "\n"


def _html_to(text, md):
    p = _H2T(md)
    p.feed(text)
    return p.text()


def _rows_from_csv(text, delim=None):
    if delim is None:
        try:
            delim = csv.Sniffer().sniff(text[:4096], delimiters=",;\t|").delimiter
        except Exception:
            delim = ","
    return list(csv.reader(io.StringIO(text), delimiter=delim))


def _csv_text(rows, delim=","):
    s = io.StringIO()
    csv.writer(s, delimiter=delim, lineterminator="\n").writerows(rows)
    return s.getvalue()


def _xcol(ref):
    n = 0
    for ch in re.match(r"[A-Z]+", ref).group(0):
        n = n * 26 + ord(ch) - 64
    return n - 1


def _xlsx_rows(path):
    z = zipfile.ZipFile(path)
    strings = []
    if "xl/sharedStrings.xml" in z.namelist():
        root = ET.fromstring(z.read("xl/sharedStrings.xml"))
        for si in root.iter():
            if si.tag.endswith("}si"):
                strings.append("".join(t.text or "" for t in si.iter() if t.tag.endswith("}t")))
    sheets = sorted(n for n in z.namelist() if re.match(r"xl/worksheets/sheet\d+\.xml$", n))
    if not sheets:
        raise ValueError("No sheet found in this file.")
    rows = []
    for r in ET.fromstring(z.read(sheets[0])).iter():
        if not r.tag.endswith("}row"):
            continue
        row = []
        for c in r:
            if not c.tag.endswith("}c"):
                continue
            idx = _xcol(c.get("r", "A1"))
            while len(row) < idx:
                row.append("")
            t, val = c.get("t"), ""
            if t == "inlineStr":
                val = "".join(x.text or "" for x in c.iter() if x.tag.endswith("}t"))
            else:
                v = next((x for x in c if x.tag.endswith("}v")), None)
                val = (v.text or "") if v is not None else ""
                if t == "s" and val.isdigit() and int(val) < len(strings):
                    val = strings[int(val)]
                elif t == "b":
                    val = "TRUE" if val == "1" else "FALSE"
            row.append(val)
        rows.append(row)
    return rows


def _xlsx_write(rows, path):
    def cell(r, c, v):
        ref = ""
        n = c + 1
        while n:
            n, m = divmod(n - 1, 26)
            ref = chr(65 + m) + ref
        ref += str(r + 1)
        if re.fullmatch(r"-?(0|[1-9]\d*)(\.\d+)?", v or ""):
            return '<c r="%s"><v>%s</v></c>' % (ref, v)
        return '<c r="%s" t="inlineStr"><is><t xml:space="preserve">%s</t></is></c>' % (ref, html.escape(v or "", quote=False))
    body = "".join('<row r="%d">%s</row>' % (r + 1, "".join(cell(r, c, v) for c, v in enumerate(row))) for r, row in enumerate(rows))
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>')
        z.writestr("_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        z.writestr("xl/workbook.xml", '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>')
        z.writestr("xl/_rels/workbook.xml.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
        z.writestr("xl/worksheets/sheet1.xml", '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + body + "</sheetData></worksheet>")


def _docx_plain(path):
    z = zipfile.ZipFile(path)
    x = z.read("word/document.xml").decode("utf-8", "replace")
    x = re.sub(r"</w:p>", "\n", x)
    x = re.sub(r"<w:tab/>", "\t", x)
    x = re.sub(r"<w:br/>", "\n", x)
    return html.unescape(re.sub(r"<[^>]+>", "", x)).strip() + "\n"


def _run(cmd, timeout=900, cwd=None):
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, cwd=cwd)
    if r.returncode:
        raise ValueError(("%s could not convert this file: " % os.path.basename(cmd[0])) + " ".join((r.stderr or r.stdout or "no details").split())[:300])
    return r


JXA_PDF = r'''
ObjC.import('PDFKit'); ObjC.import('AppKit'); ObjC.import('Foundation');
function run(a) {
  var mode = a[0], src = a[1], dst = a[2], fmt = a[3] || 'png';
  var doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(src));
  if (!doc || doc.isNil()) throw new Error('This PDF could not be opened (it may be locked).');
  if (mode === 'txt') {
    var s = ObjC.unwrap(doc.string) || '';
    if (!s.trim()) throw new Error('This PDF has no text in it (it is probably scanned pictures).');
    $(s).writeToFileAtomicallyEncodingError(dst, true, $.NSUTF8StringEncoding, $());
    return 'ok';
  }
  var n = doc.pageCount;
  $.NSFileManager.defaultManager.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(dst, true, $(), $());
  for (var i = 0; i < n; i++) {
    var pg = doc.pageAtIndex(i), b = pg.boundsForBox($.kPDFDisplayBoxMediaBox);
    var img = pg.thumbnailOfSizeForBox($.NSMakeSize(b.size.width * 2, b.size.height * 2), $.kPDFDisplayBoxMediaBox);
    var rep = $.NSBitmapImageRep.imageRepWithData(img.TIFFRepresentation);
    var type = fmt === 'jpg' ? $.NSBitmapImageFileTypeJPEG : $.NSBitmapImageFileTypePNG;
    var data = rep.representationUsingTypeProperties(type, $({}));
    data.writeToFileAtomically(dst + '/page-' + (i + 1) + '.' + fmt, true);
  }
  return 'ok';
}
'''


def conv_run(engine, src, dst, to, ext, orig="file"):
    """Convert src (a file) into dst (file, or a folder for page images / unzip). Raises ValueError with a plain message."""
    e = _norm(ext)
    d = Path(dst)
    if engine == "sips":
        _run(["sips", "-s", "format", SIPS_OUT[to], src, "--out", dst])
    elif engine == "textutil":
        _run(["textutil", "-convert", TEXTUTIL_OUT[to], "-output", dst, src])
    elif engine == "lame":
        _run(["lame","--silent","-V","2",src,dst])
    elif engine == "afconvert":
        f, dt = AF_OUT[to]
        _run(["afconvert", "-f", f, "-d", dt, src, dst])
    elif engine == "ffmpeg":
        cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", src]
        if to in ("mp3", "m4a", "wav", "flac", "ogg"):
            cmd += ["-vn"]
        if to == "gif":
            cmd += ["-vf", "fps=12,scale=720:-1:flags=lanczos"]
        _run(cmd + [dst])
    elif engine == "pandoc":
        _run(["pandoc", src, "-o", dst])
    elif engine == "soffice":
        out = d.parent / ("so-" + secrets.token_hex(3))
        out.mkdir()
        pre = ["--infilter=writer_pdf_import"] if e == "pdf" else []
        _run([_soffice(), "--headless"] + pre + ["--convert-to", to, "--outdir", str(out), src], 900)
        got = next(iter(out.glob("*." + to)), None)
        if not got:
            raise ValueError("LibreOffice did not produce a file.")
        shutil.move(str(got), dst)
        shutil.rmtree(out, ignore_errors=True)
    elif engine == "magick":
        _run([shutil.which("magick") or "convert", src, dst])
    elif engine == "magick_pdf":
        d.mkdir()
        _run([shutil.which("magick") or "convert", "-density", "150", src, str(d / "page-%d.png")])
    elif engine in ("pdfkit_txt", "pdfkit_png", "pdfkit_jpg"):
        mode = "txt" if engine.endswith("txt") else "img"
        _run(["osascript", "-l", "JavaScript", "-e", JXA_PDF, mode, src, dst, to])
    elif engine == "poppler_txt":
        _run(["pdftotext", "-layout", src, dst])
    elif engine in ("poppler_png", "poppler_jpg"):
        d.mkdir()
        _run(["pdftoppm", "-png" if engine.endswith("png") else "-jpeg", "-r", "150", src, str(d / "page")])
    elif engine == "txt2pdf":
        d.write_bytes(_pdf_text_doc(Path(src).read_text(encoding="utf-8", errors="replace")))
    elif engine == "jpg2pdf":
        d.write_bytes(_pdf_from_jpegs([Path(src).read_bytes()]))
    elif engine == "md2html":
        d.write_text(md_to_html(Path(src).read_text(encoding="utf-8", errors="replace"), Path(dst).stem), encoding="utf-8")
    elif engine == "md2txt":
        t = Path(src).read_text(encoding="utf-8", errors="replace")
        t = re.sub(r"!\[([^\]]*)\]\([^)]*\)", r"\1", t)
        t = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", t)
        d.write_text(re.sub(r"(\*\*|__|`|^#{1,6}\s+)", "", t, flags=re.M), encoding="utf-8")
    elif engine in ("html2md", "html2txt"):
        d.write_text(_html_to(Path(src).read_text(encoding="utf-8", errors="replace"), engine == "html2md"), encoding="utf-8")
    elif engine == "docx2txt":
        d.write_text(_docx_plain(src), encoding="utf-8")
    elif engine == "csv2json":
        rows = _rows_from_csv(Path(src).read_text(encoding="utf-8-sig", errors="replace"))
        if not rows:
            raise ValueError("The CSV is empty.")
        head = rows[0]
        d.write_text(json.dumps([dict(zip(head, r)) for r in rows[1:]], indent=2, ensure_ascii=False), encoding="utf-8")
    elif engine == "json2csv":
        j = json.loads(Path(src).read_text(encoding="utf-8-sig"))
        if isinstance(j, dict):
            j = next((v for v in j.values() if isinstance(v, list)), [j])
        if not isinstance(j, list) or not j:
            raise ValueError("This JSON needs to be a list of items to become a table.")
        keys = []
        for it in j:
            for k in (it if isinstance(it, dict) else {"value": it}):
                if k not in keys:
                    keys.append(k)
        rows = [keys] + [[(json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else ("" if v is None else v)) for v in [(it if isinstance(it, dict) else {"value": it}).get(k, "") for k in keys]] for it in j]
        d.write_text(_csv_text(rows), encoding="utf-8")
    elif engine == "csv2tsv":
        d.write_text(_csv_text(_rows_from_csv(Path(src).read_text(encoding="utf-8-sig", errors="replace")), "\t"), encoding="utf-8")
    elif engine == "tsv2csv":
        d.write_text(_csv_text(_rows_from_csv(Path(src).read_text(encoding="utf-8-sig", errors="replace"), "\t")), encoding="utf-8")
    elif engine == "csv2html":
        rows = _rows_from_csv(Path(src).read_text(encoding="utf-8-sig", errors="replace"))
        tb = "".join("<tr>" + "".join("<%s>%s</%s>" % ("th" if i == 0 else "td", html.escape(c), "th" if i == 0 else "td") for c in r) + "</tr>" for i, r in enumerate(rows))
        d.write_text('<!doctype html><meta charset="utf-8"><style>table{border-collapse:collapse;font:15px sans-serif}td,th{border:1px solid #ccc;padding:6px 10px}th{background:#f5f5f7}</style><table>' + tb + "</table>", encoding="utf-8")
    elif engine == "csv2md":
        rows = _rows_from_csv(Path(src).read_text(encoding="utf-8-sig", errors="replace"))
        if not rows:
            raise ValueError("The CSV is empty.")
        w = max(len(r) for r in rows)
        rows = [r + [""] * (w - len(r)) for r in rows]
        line = lambda r: "| " + " | ".join(c.replace("|", "\\|") for c in r) + " |"
        d.write_text("\n".join([line(rows[0]), "|" + "---|" * w] + [line(r) for r in rows[1:]]) + "\n", encoding="utf-8")
    elif engine == "csv2xlsx":
        _xlsx_write(_rows_from_csv(Path(src).read_text(encoding="utf-8-sig", errors="replace")), dst)
    elif engine == "xlsx2csv":
        d.write_text(_csv_text(_xlsx_rows(src)), encoding="utf-8")
    elif engine == "xlsx2json":
        rows = _xlsx_rows(src)
        head = rows[0] if rows else []
        d.write_text(json.dumps([dict(zip(head, r)) for r in rows[1:]], indent=2, ensure_ascii=False), encoding="utf-8")
    elif engine == "zip":
        with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as z:
            z.write(src, orig)
    elif engine == "unzip":
        d.mkdir()
        with zipfile.ZipFile(src) as z:
            base = d.resolve()
            for m in z.infolist():
                t = (d / m.filename).resolve()
                if base != t and base not in t.parents:
                    raise ValueError("This zip tries to write outside its folder. Stopped.")
            z.extractall(d)
    elif engine == "b64":
        d.write_text(base64.b64encode(Path(src).read_bytes()).decode() + "\n", encoding="ascii")
    elif engine == "unb64":
        d.write_bytes(base64.b64decode(Path(src).read_text(encoding="ascii", errors="ignore")))
    else:
        raise ValueError("This conversion is not available.")
    if not d.exists():
        raise ValueError("The converter finished but made no file. The original may be damaged.")


def _unique(base):
    p, n = Path(base), 2
    while p.exists():
        p = Path(base).with_name("%s %d%s" % (Path(base).stem, n, Path(base).suffix))
        n += 1
    return p


def convert_file(src_path, name, to):
    """Convert one file into CONV_OUT. src_path is any readable file, name its original file name, to the target extension."""
    ext = _norm(os.path.splitext(name)[1])
    opts = {o["to"]: o for o in conv_targets(ext)}
    o = opts.get(to)
    if not o:
        raise ValueError("highhxapp can't turn .%s into .%s." % (ext or "?", to))
    if not o["ok"]:
        raise ValueError(o["hint"] or "This needs a tool that isn't installed.")
    CONV_OUT.mkdir(parents=True, exist_ok=True)
    stem = re.sub(r"[\\/:\x00-\x1f]", "_", os.path.splitext(os.path.basename(name))[0]).strip(". ") or "file"
    oute = {"folder": "", "bin": ".bin"}.get(to, "." + to)
    final = _unique(CONV_OUT / (stem + (" pages" if o["engine"] in ("pdfkit_png", "pdfkit_jpg", "poppler_png", "poppler_jpg", "magick_pdf") else "") + oute))
    work = Path(tempfile.mkdtemp(prefix="hx-conv-"))
    try:
        s = work / ("in." + (ext or "bin"))
        shutil.copyfile(src_path, s)
        t = work / ("out" + oute)
        conv_run(o["engine"], str(s), str(t), to, ext, os.path.basename(name))
        if t.is_dir():
            shutil.copytree(t, final)
        else:
            shutil.move(str(t), str(final))
    finally:
        shutil.rmtree(work, ignore_errors=True)
    size = sum(f.stat().st_size for f in final.rglob("*") if f.is_file()) if final.is_dir() else final.stat().st_size
    return {"ok": True, "path": str(final), "name": final.name, "size": size, "folder": str(CONV_OUT)}


def convert_images_to_pdf(items):
    """Several pictures -> one PDF. items = [(path, name)]."""
    CONV_OUT.mkdir(parents=True, exist_ok=True)
    jpgs, work = [], Path(tempfile.mkdtemp(prefix="hx-conv-"))
    try:
        for i, (p, nm) in enumerate(items):
            ext = _norm(os.path.splitext(nm)[1])
            if ext == "jpg":
                jpgs.append(Path(p).read_bytes())
            elif conv_tools()["sips"]:
                o = work / ("%d.jpg" % i)
                _run(["sips", "-s", "format", "jpeg", p, "--out", str(o)])
                jpgs.append(o.read_bytes())
            else:
                raise ValueError("Only JPEG pictures can be combined on this computer (%s)." % nm)
        final = _unique(CONV_OUT / "Combined pictures.pdf")
        final.write_bytes(_pdf_from_jpegs(jpgs))
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return {"ok": True, "path": str(final), "name": final.name, "size": final.stat().st_size, "folder": str(CONV_OUT)}


CONV_STAGE = {}


def conv_stage(name, rfile, n):
    """Receive an uploaded file into a private temp folder; returns an id to convert it with."""
    if n > 1 << 30:
        raise ValueError("That file is too large to convert here (limit 1 GB).")
    now = time.time()
    for k in [k for k, v in CONV_STAGE.items() if now - v[2] > 3600]:
        shutil.rmtree(Path(CONV_STAGE.pop(k)[0]).parent, ignore_errors=True)
    nm = os.path.basename(name or "file") or "file"
    d = Path(tempfile.mkdtemp(prefix="hx-stage-"))
    p = d / "f.bin"
    left = n
    with open(p, "wb") as out:
        while left > 0:
            b = rfile.read(min(1 << 20, left))
            if not b:
                break
            out.write(b)
            left -= len(b)
    k = secrets.token_hex(8)
    CONV_STAGE[k] = (str(p), nm, now)
    return {"id": k, "name": nm, "ext": _norm(os.path.splitext(nm)[1]), "targets": conv_targets(os.path.splitext(nm)[1])}


def conv_source(d):
    """Where the file to convert comes from: an uploaded id, a note, or an attachment."""
    if d.get("id"):
        v = CONV_STAGE.get(str(d["id"]))
        if not v:
            raise ValueError("That file expired. Add it again.")
        return v[0], v[1]
    if d.get("asset"):
        p = (ASSETS / os.path.basename(str(d["asset"]))).resolve()
        if not p.is_file():
            raise ValueError("Attachment not found.")
        return str(p), p.name
    if d.get("note"):
        p = safe(str(d["note"]))
        if not p.is_file():
            raise ValueError("Note not found.")
        return str(p), p.name
    raise ValueError("Nothing to convert.")


