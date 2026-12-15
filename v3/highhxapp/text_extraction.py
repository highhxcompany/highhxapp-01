import io, os, re, shutil, subprocess, sys, tempfile, zipfile
import xml.etree.ElementTree as ET

# ───────────────────────── text for "Listen" (read aloud) ─────────────────────────
def _html_text(h):
    import html as _h
    h = re.sub(r"(?is)<(script|style).*?</\1>", " ", h)
    h = re.sub(r"(?i)</(p|div|h\d|li|tr|section|article)>|<br\s*/?>", "\n", h)
    return re.sub(r"\n{3,}", "\n\n", _h.unescape(re.sub(r"<[^>]+>", " ", h))).strip()


def _docx_text(data):
    ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        root = ET.fromstring(z.read("word/document.xml"))
    out = []
    for p in root.iter(ns + "p"):
        out.append("".join((t.text or "") if t.tag == ns + "t" else ("\t" if t.tag == ns + "tab" else "\n" if t.tag == ns + "br" else "")
                           for t in p.iter() if t.tag in (ns + "t", ns + "tab", ns + "br")))
    return "\n".join(out).strip()


def _pdf_crude(data):
    """Last resort for simple PDFs when no real PDF reader is available."""
    import zlib
    chunks = []
    for m in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", data, re.S):
        raw = m.group(1)
        try:
            raw = zlib.decompress(raw)
        except Exception:
            pass
        for blk in re.findall(rb"BT(.*?)ET", raw, re.S):
            line = []
            for arr in re.findall(rb"\[(.*?)\]\s*TJ|\((.*?)(?<!\\)\)\s*Tj", blk, re.S):
                src = arr[0] or arr[1]
                for s in re.findall(rb"\(((?:\\.|[^\\)])*)\)", src) or [src]:
                    line.append(s.decode("latin-1").replace("\\(", "(").replace("\\)", ")").replace("\\\\", "\\"))
            if line:
                chunks.append("".join(line))
    return "\n".join(chunks)


def _pdf_text(data):
    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as f:
        f.write(data)
        path = f.name
    try:
        if shutil.which("pdftotext"):
            r = subprocess.run(["pdftotext", "-enc", "UTF-8", path, "-"], capture_output=True, text=True, timeout=90)
            if r.returncode == 0 and len(r.stdout.strip()) > 20:
                return r.stdout
        if sys.platform == "darwin":
            js = ('function run(a){ObjC.import("Quartz");var d=$.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(a[0]));'
                  'return d&&d.string?ObjC.unwrap(d.string):""}')
            r = subprocess.run(["osascript", "-l", "JavaScript", "-e", js, path], capture_output=True, text=True, timeout=90)
            if r.returncode == 0 and len(r.stdout.strip()) > 20:
                return r.stdout
        t = _pdf_crude(data)
        if len(t.strip()) > 20:
            return t
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass
    raise ValueError("This PDF has no text I can read (it may be a scan or a picture).")


def extract_text(name, data):
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext in ("txt", "md", "markdown", "text", "log", "csv", "tsv", "json", "srt", "vtt"):
        for enc in ("utf-8", "utf-16", "latin-1"):
            try:
                return data.decode(enc)
            except Exception:
                pass
    if ext in ("html", "htm"):
        return _html_text(data.decode("utf-8", "replace"))
    if ext == "docx":
        return _docx_text(data)
    if ext == "rtf":
        if sys.platform == "darwin":
            r = subprocess.run(["textutil", "-convert", "txt", "-stdin", "-stdout", "-format", "rtf"], input=data, capture_output=True, timeout=60)
            if r.returncode == 0:
                return r.stdout.decode("utf-8", "replace")
        return re.sub(r"\\[a-z]+-?\d* ?|[{}]", "", data.decode("latin-1"))
    if ext == "pdf":
        return _pdf_text(data)
    raise ValueError("I can't read ." + (ext or "that") + " files aloud yet. Try PDF, Word (.docx), text, Markdown, HTML or RTF.")


