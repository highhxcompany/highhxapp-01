import base64, hashlib, importlib, io, json, os, re, shutil, subprocess, sys, threading, zipfile
from pathlib import Path
from .storage import CONFIG
from .conversion import CONV_OUT, _csv_text, _norm, _pdf_pack, _rows_from_csv, _run, _unique

# ---- toolbox: ~50 file tools (pictures, PDF, audio/video, data, files). Needs the free "power pack" for pictures/PDF ----
PACK_DIR = CONFIG.parent / "pylibs"
PACK_STATE = {"installing": False, "log": "", "error": ""}
if PACK_DIR.is_dir():
    sys.path.insert(0, str(PACK_DIR))


def _mod(n):
    try:
        return importlib.import_module(n)
    except Exception:
        return None


def pack_have():
    return {"pypdf": bool(_mod("pypdf")), "PIL": bool(_mod("PIL")), "segno": bool(_mod("segno"))}


def pack_status():
    h = pack_have()
    return {"have": h, "complete": all(h.values()), "installing": PACK_STATE["installing"], "error": PACK_STATE["error"], "log": PACK_STATE["log"][-400:]}


def pack_install():
    if PACK_STATE["installing"]:
        return
    PACK_STATE.update(installing=True, error="", log="Starting…")

    def work():
        try:
            PACK_DIR.mkdir(parents=True, exist_ok=True)
            r = subprocess.run([sys.executable, "-m", "pip", "install", "--disable-pip-version-check", "--no-input", "--upgrade", "--target", str(PACK_DIR), "pypdf", "pillow", "segno"],
                               capture_output=True, text=True, timeout=900)
            PACK_STATE["log"] = (r.stdout + r.stderr)[-1500:]
            if r.returncode:
                raise ValueError("The download did not finish. Check your internet and try again. (%s)" % " ".join(r.stderr.split())[-160:])
            if str(PACK_DIR) not in sys.path:
                sys.path.insert(0, str(PACK_DIR))
            importlib.invalidate_caches()
            if not all(pack_have().values()):
                raise ValueError("Installed, but could not be loaded. Try restarting highhxapp.")
        except Exception as e:
            PACK_STATE["error"] = str(e)
        finally:
            PACK_STATE["installing"] = False
    threading.Thread(target=work, daemon=True).start()


def _pages(spec, n):
    """'1-3,5,8-' -> zero-based page numbers (in the order written)."""
    out = []
    for part in re.split(r"[,\s]+", str(spec or "").strip()):
        if not part:
            continue
        m = re.fullmatch(r"(\d*)-(\d*)", part)
        if m:
            a, b = int(m.group(1) or 1), int(m.group(2) or n)
            rng = range(a, b + 1) if a <= b else range(a, b - 1, -1)
            out += [x - 1 for x in rng if 1 <= x <= n]
        elif part.isdigit() and 1 <= int(part) <= n:
            out.append(int(part) - 1)
        else:
            raise ValueError("'%s' is not a page. This file has %d pages; write pages like 1-3,5." % (part, n))
    if not out:
        raise ValueError("Write which pages, like 1-3,5.")
    return out


def _num(v, d, lo=None, hi=None):
    try:
        x = float(v)
    except Exception:
        x = d
    if lo is not None:
        x = max(lo, x)
    if hi is not None:
        x = min(hi, x)
    return x


class Ctx:
    def __init__(self, files, opts):
        self.files, self.opts, self.made, self.text = files, opts or {}, [], ""

    def o(self, k, d=""):
        v = self.opts.get(k, d)
        return d if v in (None, "") else v

    def out(self, name):
        CONV_OUT.mkdir(parents=True, exist_ok=True)
        p = _unique(CONV_OUT / re.sub(r"[\\/:\x00-\x1f]", "_", name))
        self.made.append(p)
        return p


def _stem(name):
    return os.path.splitext(os.path.basename(name))[0]


def _ext(name):
    return _norm(os.path.splitext(name)[1])


# ---------- pictures ----------
def _pil():
    P = _mod("PIL.Image")
    if not P:
        raise ValueError("NEEDS_PACK")
    return P


def _open_img(path):
    Image = _pil()
    from PIL import ImageOps
    try:
        im = Image.open(path)
        im.load()
    except Exception:
        raise ValueError("This picture could not be opened. (HEIC pictures: convert them to JPG first with Convert.)")
    try:
        im = ImageOps.exif_transpose(im)
    except Exception:
        pass
    return im


def _save_img(im, path, fmt=None, q=90):
    fmt = (fmt or _ext(str(path)) or "png").lower()
    fmt = {"jpg": "JPEG", "jpeg": "JPEG", "png": "PNG", "webp": "WEBP", "gif": "GIF", "bmp": "BMP", "tiff": "TIFF", "ico": "ICO"}.get(fmt, "PNG")
    if fmt in ("JPEG", "BMP") and im.mode in ("RGBA", "LA", "P"):
        Image = _pil()
        bg = Image.new("RGB", im.size, (255, 255, 255))
        im = im.convert("RGBA")
        bg.paste(im, mask=im.split()[-1])
        im = bg
    elif fmt == "JPEG" and im.mode != "RGB":
        im = im.convert("RGB")
    kw = {"quality": int(q), "optimize": True} if fmt in ("JPEG", "WEBP") else ({"optimize": True} if fmt == "PNG" else {})
    im.save(str(path), fmt, **kw)


def _keep_ext(name):
    e = _ext(name)
    return e if e in ("jpg", "png", "webp", "gif", "bmp", "tiff") else "png"


def t_img_resize(c):
    for p, n in c.files:
        im = _open_img(p)
        mode = c.o("mode", "fit")
        w, h = im.size
        if mode == "percent":
            k = _num(c.o("percent", 50), 50, 1, 1000) / 100
            nw, nh = max(1, int(w * k)), max(1, int(h * k))
        else:
            tw, th = int(_num(c.o("width", 0), 0, 0, 20000)), int(_num(c.o("height", 0), 0, 0, 20000))
            if not tw and not th:
                raise ValueError("Enter a width, a height, or both.")
            if mode == "exact":
                nw, nh = tw or w, th or h
            else:
                k = min((tw / w) if tw else 1e9, (th / h) if th else 1e9)
                nw, nh = max(1, int(w * k)), max(1, int(h * k))
        im = im.resize((nw, nh), _pil().LANCZOS)
        e = _keep_ext(n)
        _save_img(im, c.out("%s %dx%d.%s" % (_stem(n), nw, nh, e)), e)
    return c


def t_img_compress(c):
    fmt = c.o("format", "jpg")
    before = after = 0
    for p, n in c.files:
        im = _open_img(p)
        mw = int(_num(c.o("maxw", 0), 0, 0, 20000))
        if mw and im.width > mw:
            im = im.resize((mw, int(im.height * mw / im.width)), _pil().LANCZOS)
        o = c.out("%s compressed.%s" % (_stem(n), fmt))
        _save_img(im, o, fmt, _num(c.o("quality", 75), 75, 1, 100))
        before += os.path.getsize(p)
        after += o.stat().st_size
    c.text = "Before: %s · After: %s · Saved %d%%" % (_hsize(before), _hsize(after), max(0, round(100 - after * 100 / max(1, before))))
    return c


def _hsize(n):
    for u in ("B", "KB", "MB", "GB"):
        if n < 1024 or u == "GB":
            return ("%d %s" % (n, u)) if u == "B" else ("%.1f %s" % (n, u))
        n /= 1024


def t_img_crop(c):
    for p, n in c.files:
        im = _open_img(p)
        w, h = im.size
        a = c.o("aspect", "custom")
        if a != "custom":
            aw, ah = [int(x) for x in a.split(":")]
            if w / h > aw / ah:
                cw, ch = int(h * aw / ah), h
            else:
                cw, ch = w, int(w * ah / aw)
            x, y = (w - cw) // 2, (h - ch) // 2
        else:
            x, y = int(_num(c.o("x", 0), 0, 0, w - 1)), int(_num(c.o("y", 0), 0, 0, h - 1))
            cw, ch = int(_num(c.o("w", w - x), w - x, 1, w - x)), int(_num(c.o("h", h - y), h - y, 1, h - y))
        e = _keep_ext(n)
        _save_img(im.crop((x, y, x + cw, y + ch)), c.out("%s cropped.%s" % (_stem(n), e)), e)
    return c


def t_img_rotate(c):
    Image = _pil()
    for p, n in c.files:
        im = _open_img(p)
        a = int(_num(c.o("angle", 90), 90))
        if a:
            im = im.rotate(-a, expand=True)
        if c.o("flip", "none") in ("h", "both"):
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        if c.o("flip", "none") in ("v", "both"):
            im = im.transpose(Image.FLIP_TOP_BOTTOM)
        e = _keep_ext(n)
        _save_img(im, c.out("%s rotated.%s" % (_stem(n), e)), e)
    return c


def t_img_filter(c):
    from PIL import ImageEnhance, ImageFilter, ImageOps
    Image = _pil()
    f = c.o("filter", "grayscale")
    amt = _num(c.o("amount", 50), 50, 0, 100) / 100
    for p, n in c.files:
        im = _open_img(p)
        alpha = im.split()[-1] if im.mode in ("RGBA", "LA") else None
        rgb = im.convert("RGB")
        if f == "grayscale":
            rgb = ImageOps.grayscale(rgb).convert("RGB")
        elif f == "sepia":
            g = ImageOps.grayscale(rgb)
            rgb = ImageOps.colorize(g, "#2b1a0a", "#f4e3c1")
        elif f == "invert":
            rgb = ImageOps.invert(rgb)
        elif f == "blur":
            rgb = rgb.filter(ImageFilter.GaussianBlur(amt * 12))
        elif f == "sharpen":
            rgb = ImageEnhance.Sharpness(rgb).enhance(1 + amt * 4)
        elif f == "brighten":
            rgb = ImageEnhance.Brightness(rgb).enhance(.5 + amt)
        elif f == "contrast":
            rgb = ImageEnhance.Contrast(rgb).enhance(.5 + amt * 1.5)
        elif f == "pixelate":
            k = max(2, int(2 + amt * 40))
            sm = rgb.resize((max(1, rgb.width // k), max(1, rgb.height // k)), Image.BILINEAR)
            rgb = sm.resize(rgb.size, Image.NEAREST)
        if alpha is not None:
            rgb = rgb.convert("RGBA")
            rgb.putalpha(alpha)
        e = _keep_ext(n)
        _save_img(rgb, c.out("%s %s.%s" % (_stem(n), f, e)), e)
    return c


def t_img_watermark(c):
    from PIL import ImageDraw, ImageFont
    Image = _pil()
    txt = str(c.o("text", "")).strip()
    if not txt:
        raise ValueError("Type the watermark text.")
    for p, n in c.files:
        im = _open_img(p).convert("RGBA")
        size = max(12, int(im.width * _num(c.o("size", 5), 5, 1, 40) / 100))
        font = None
        for fp in ("/System/Library/Fonts/Helvetica.ttc", "/System/Library/Fonts/Supplemental/Arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "DejaVuSans.ttf"):
            try:
                font = ImageFont.truetype(fp, size)
                break
            except Exception:
                pass
        font = font or ImageFont.load_default()
        lay = Image.new("RGBA", im.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        bb = d.textbbox((0, 0), txt, font=font)
        tw, th = bb[2] - bb[0], bb[3] - bb[1]
        pos = c.o("position", "bottom-right")
        m = int(size * .6)
        x = {"left": m, "center": (im.width - tw) // 2, "right": im.width - tw - m}[pos.split("-")[-1] if "-" in pos else "center"]
        y = {"top": m, "center": (im.height - th) // 2, "bottom": im.height - th - m}[pos.split("-")[0] if "-" in pos else "center"]
        a = int(255 * _num(c.o("opacity", 50), 50, 5, 100) / 100)
        col = (255, 255, 255, a) if c.o("color", "white") == "white" else (0, 0, 0, a)
        d.text((x - bb[0], y - bb[1]), txt, font=font, fill=col)
        out = Image.alpha_composite(im, lay)
        e = _keep_ext(n)
        _save_img(out, c.out("%s watermarked.%s" % (_stem(n), e)), e)
    return c


def t_img_strip(c):
    Image = _pil()
    for p, n in c.files:
        im = _open_img(p)
        clean = Image.new(im.mode, im.size)
        clean.putdata(list(im.getdata()))
        e = _keep_ext(n)
        _save_img(clean, c.out("%s no-metadata.%s" % (_stem(n), e)), e, 95)
    c.text = "Saved copies without camera, date or GPS information."
    return c


def t_img_info(c):
    from PIL import ExifTags
    Image = _pil()
    lines = []
    for p, n in c.files:
        raw = Image.open(p)
        lines.append("%s\n  %s · %d × %d px · %s · %s" % (n, raw.format, raw.width, raw.height, raw.mode, _hsize(os.path.getsize(p))))
        try:
            ex = raw.getexif()
            for k, v in ex.items():
                nm = ExifTags.TAGS.get(k, str(k))
                if nm in ("MakerNote", "UserComment") or isinstance(v, bytes):
                    continue
                lines.append("  %s: %s" % (nm, str(v)[:80]))
            gps = ex.get_ifd(0x8825)
            if gps:
                lines.append("  GPS information: present (use Remove metadata before sharing)")
        except Exception:
            pass
    c.text = "\n".join(lines)
    return c


def t_img_favicon(c):
    p, n = c.files[0]
    im = _open_img(p).convert("RGBA")
    s = min(im.size)
    im = im.crop(((im.width - s) // 2, (im.height - s) // 2, (im.width + s) // 2, (im.height + s) // 2))
    d = c.out(_stem(n) + " icons")
    d.mkdir()
    for z in (16, 32, 48, 64, 128, 180, 192, 256, 512):
        im.resize((z, z), _pil().LANCZOS).save(d / ("icon-%d.png" % z))
    im.save(str(d / "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    c.text = "Made favicon.ico and PNG sizes 16 to 512 (180 is Apple touch icon)."
    return c


def t_img_round(c):
    from PIL import ImageDraw
    Image = _pil()
    for p, n in c.files:
        im = _open_img(p).convert("RGBA")
        r = int(min(im.size) / 2 * _num(c.o("radius", 25), 25, 0, 100) / 100)
        m = Image.new("L", (im.width * 3, im.height * 3), 0)
        ImageDraw.Draw(m).rounded_rectangle((0, 0, m.width - 1, m.height - 1), r * 3, fill=255)
        im.putalpha(m.resize(im.size, Image.LANCZOS))
        im.save(str(c.out("%s rounded.png" % _stem(n))))
    return c


def t_img_border(c):
    from PIL import ImageOps
    for p, n in c.files:
        im = _open_img(p)
        b = int(_num(c.o("size", 40), 40, 1, 2000))
        col = str(c.o("color", "#ffffff"))
        im = ImageOps.expand(im.convert("RGB"), b, fill=col)
        _save_img(im, c.out("%s border.png" % _stem(n)), "png")
    return c


def t_img_collage(c):
    Image = _pil()
    if len(c.files) < 2:
        raise ValueError("Add at least two pictures.")
    cols = int(_num(c.o("cols", 2), 2, 1, 10))
    gap = int(_num(c.o("gap", 10), 10, 0, 200))
    cell = int(_num(c.o("cell", 600), 600, 100, 2000))
    ims = []
    for p, n in c.files:
        im = _open_img(p).convert("RGB")
        k = cell / max(im.size)
        ims.append(im.resize((max(1, int(im.width * k)), max(1, int(im.height * k))), Image.LANCZOS))
    rows = (len(ims) + cols - 1) // cols
    W, H = cols * cell + (cols + 1) * gap, rows * cell + (rows + 1) * gap
    sheet = Image.new("RGB", (W, H), str(c.o("bg", "#ffffff")))
    for i, im in enumerate(ims):
        x = gap + (i % cols) * (cell + gap) + (cell - im.width) // 2
        y = gap + (i // cols) * (cell + gap) + (cell - im.height) // 2
        sheet.paste(im, (x, y))
    _save_img(sheet, c.out("Collage.jpg"), "jpg", 90)
    return c


def t_img_gif(c):
    Image = _pil()
    if len(c.files) < 2:
        raise ValueError("Add at least two pictures.")
    w = int(_num(c.o("width", 480), 480, 50, 2000))
    fr = []
    for p, n in c.files:
        im = _open_img(p).convert("RGB")
        fr.append(im.resize((w, max(1, int(im.height * w / im.width))), Image.LANCZOS))
    base = fr[0].size
    fr = [f.resize(base) for f in fr]
    fr[0].save(str(c.out("Animation.gif")), save_all=True, append_images=fr[1:], duration=int(_num(c.o("ms", 500), 500, 20, 10000)), loop=0)
    return c


def t_img_base64(c):
    out = []
    for p, n in c.files:
        mime = {"jpg": "image/jpeg", "png": "image/png", "gif": "image/gif", "webp": "image/webp", "svg": "image/svg+xml"}.get(_ext(n), "application/octet-stream")
        out.append("data:%s;base64,%s" % (mime, base64.b64encode(Path(p).read_bytes()).decode()))
    c.out(_stem(c.files[0][1]) + " base64.txt").write_text("\n\n".join(out), encoding="utf-8")
    c.text = "Saved the data link. Paste it in an <img src=\"...\"> or CSS url()."
    return c


def t_img_palette(c):
    Image = _pil()
    p, n = c.files[0]
    im = _open_img(p).convert("RGB")
    im.thumbnail((200, 200))
    q = im.quantize(colors=int(_num(c.o("count", 6), 6, 2, 12)), method=Image.MEDIANCUT)
    pal = q.getpalette()
    cnt = sorted(q.getcolors(), reverse=True)
    tot = sum(x for x, _ in cnt)
    c.text = "\n".join("#%02x%02x%02x   %d%%" % (pal[i * 3], pal[i * 3 + 1], pal[i * 3 + 2], round(k * 100 / tot)) for k, i in cnt)
    return c


def t_img_bgremove(c):
    Image = _pil()
    tol = _num(c.o("tolerance", 30), 30, 0, 120)
    for p, n in c.files:
        im = _open_img(p).convert("RGBA")
        w, h = im.size
        px = im.load()
        corner = px[0, 0][:3]
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if abs(r - corner[0]) + abs(g - corner[1]) + abs(b - corner[2]) <= tol * 3:
                    px[x, y] = (r, g, b, 0)
        im.save(str(c.out("%s no-background.png" % _stem(n))))
    c.text = "Removed the background color found in the top-left corner. Works best on plain backgrounds."
    return c


# ---------- PDF ----------
def _pdfmod():
    m = _mod("pypdf")
    if not m:
        raise ValueError("NEEDS_PACK")
    return m


def _reader(path, pw=""):
    pp = _pdfmod()
    try:
        r = pp.PdfReader(path)
    except Exception:
        raise ValueError("This PDF could not be opened. It may be damaged.")
    if r.is_encrypted:
        if not (pw and r.decrypt(pw)):
            raise ValueError("This PDF has a password. Use Unlock PDF first.")
    return r


def _write_pdf(w, path):
    with open(path, "wb") as f:
        w.write(f)


def t_pdf_merge(c):
    pp = _pdfmod()
    if len(c.files) < 2:
        raise ValueError("Add at least two PDFs. Drag to put them in order.")
    w = pp.PdfWriter()
    for p, n in c.files:
        for pg in _reader(p).pages:
            w.add_page(pg)
    _write_pdf(w, c.out("Merged.pdf"))
    return c


def t_pdf_split(c):
    pp = _pdfmod()
    p, n = c.files[0]
    r = _reader(p)
    N = len(r.pages)
    d = c.out(_stem(n) + " split")
    d.mkdir()
    mode = c.o("mode", "every")
    groups = []
    if mode == "every":
        k = int(_num(c.o("every", 1), 1, 1, N))
        groups = [list(range(i, min(N, i + k))) for i in range(0, N, k)]
    else:
        for part in str(c.o("ranges", "")).split(";"):
            if part.strip():
                groups.append(_pages(part, N))
        if not groups:
            raise ValueError("Write ranges separated by semicolons, like 1-3;4-6;7-.")
    for i, g in enumerate(groups, 1):
        w = pp.PdfWriter()
        for x in g:
            w.add_page(r.pages[x])
        _write_pdf(w, d / ("%s part %d.pdf" % (_stem(n), i)))
    c.text = "Made %d files." % len(groups)
    return c


def _subset(c, keep):
    pp = _pdfmod()
    p, n = c.files[0]
    r = _reader(p)
    N = len(r.pages)
    pages = keep(N)
    w = pp.PdfWriter()
    for x in pages:
        w.add_page(r.pages[x])
    return w, n, N


def t_pdf_extract(c):
    w, n, N = _subset(c, lambda N: _pages(c.o("pages"), N))
    _write_pdf(w, c.out(_stem(n) + " extract.pdf"))
    return c


def t_pdf_delete(c):
    def keep(N):
        gone = set(_pages(c.o("pages"), N))
        k = [i for i in range(N) if i not in gone]
        if not k:
            raise ValueError("That would delete every page.")
        return k
    w, n, N = _subset(c, keep)
    _write_pdf(w, c.out(_stem(n) + " trimmed.pdf"))
    return c


def t_pdf_reorder(c):
    def keep(N):
        if c.o("mode", "reverse") == "reverse":
            return list(range(N - 1, -1, -1))
        order = _pages(c.o("order"), N)
        if sorted(order) != list(range(N)):
            raise ValueError("Write every page once, like 3,1,2. This file has %d pages." % N)
        return order
    w, n, N = _subset(c, keep)
    _write_pdf(w, c.out(_stem(n) + " reordered.pdf"))
    return c


def t_pdf_rotate(c):
    pp = _pdfmod()
    p, n = c.files[0]
    r = _reader(p)
    N = len(r.pages)
    sel = set(_pages(c.o("pages", "1-"), N)) if str(c.o("pages", "")).strip() else set(range(N))
    ang = int(_num(c.o("angle", 90), 90))
    w = pp.PdfWriter()
    for i, pg in enumerate(r.pages):
        if i in sel:
            pg.rotate(ang)
        w.add_page(pg)
    _write_pdf(w, c.out(_stem(n) + " rotated.pdf"))
    return c


def t_pdf_compress(c):
    pp = _pdfmod()
    before = after = 0
    for p, n in c.files:
        o = c.out(_stem(n) + " compressed.pdf")
        q = shutil.which("qpdf")
        if q:
            r = subprocess.run([q, "--object-streams=generate", "--compress-streams=y", "--recompress-flate", "--compression-level=9", p, str(o)], capture_output=True, text=True)
            ok = r.returncode in (0, 3)
        else:
            ok = False
        if not ok:
            w = pp.PdfWriter(clone_from=_reader(p))
            for pg in w.pages:
                pg.compress_content_streams()
            w.compress_identical_objects()
            _write_pdf(w, o)
        before += os.path.getsize(p)
        after += o.stat().st_size
    c.text = "Before: %s · After: %s%s" % (_hsize(before), _hsize(after), "" if after < before else " (this PDF was already well compressed)")
    return c


def t_pdf_protect(c):
    pp = _pdfmod()
    pw = str(c.o("password", ""))
    if len(pw) < 4:
        raise ValueError("Use a password of at least 4 characters.")
    p, n = c.files[0]
    w = pp.PdfWriter(clone_from=_reader(p))
    w.encrypt(pw, algorithm="AES-256")
    _write_pdf(w, c.out(_stem(n) + " protected.pdf"))
    c.text = "Keep the password safe. If you forget it, the PDF cannot be opened."
    return c


def t_pdf_unlock(c):
    pp = _pdfmod()
    p, n = c.files[0]
    r = pp.PdfReader(p)
    if r.is_encrypted and not r.decrypt(str(c.o("password", ""))):
        raise ValueError("That password is not right.")
    w = pp.PdfWriter(clone_from=r)
    _write_pdf(w, c.out(_stem(n) + " unlocked.pdf"))
    return c


def _overlay_pdf(width, height, ops, fonts=("Helvetica",)):
    """A one-page PDF (bytes) holding drawing commands, to stamp on top of another page."""
    fdict = b" ".join(b"/F%d << /Type /Font /Subtype /Type1 /BaseFont /%s /Encoding /WinAnsiEncoding >>" % (i + 1, f.encode()) for i, f in enumerate(fonts))
    body = ops
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %f %f] /Resources << /Font << %s >> /ExtGState << /G1 << /ca 0.3 >> /G2 << /ca 1 >> >> >> /Contents 4 0 R >>" % (width, height, fdict),
            b"<< /Length %d >>\nstream\n" % len(body) + body + b"\nendstream"]
    return _pdf_pack(objs)


def _esc(t):
    return str(t).encode("cp1252", "replace").replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")


def _stamp(c, outname, make_ops, fonts=("Helvetica",), pages=None):
    pp = _pdfmod()
    p, n = c.files[0]
    r = _reader(p)
    N = len(r.pages)
    sel = set(pages) if pages is not None else set(range(N))
    w = pp.PdfWriter()
    for i, pg in enumerate(r.pages):
        if i in sel:
            W, H = float(pg.mediabox.width), float(pg.mediabox.height)
            ov = pp.PdfReader(io.BytesIO(_overlay_pdf(W, H, make_ops(i, N, W, H), fonts))).pages[0]
            pg.merge_page(ov)
        w.add_page(pg)
    _write_pdf(w, c.out(outname % _stem(n)))
    return c


def t_pdf_watermark(c):
    txt = str(c.o("text", "")).strip()
    if not txt:
        raise ValueError("Type the watermark text.")
    size = int(_num(c.o("size", 60), 60, 8, 300))
    import math

    def ops(i, N, W, H):
        a = math.radians(45 if c.o("angle", "diagonal") == "diagonal" else 0)
        tw = len(txt) * size * .55
        x, y = W / 2 - math.cos(a) * tw / 2, H / 2 - math.sin(a) * tw / 2
        return b"q /G1 gs 0.5 g %f %f %f %f %f %f cm BT /F1 %d Tf 0 0 Td (" % (math.cos(a), math.sin(a), -math.sin(a), math.cos(a), x, y, size) + _esc(txt) + b") Tj ET Q"
    return _stamp(c, "%s watermarked.pdf", ops)


def t_pdf_pagenum(c):
    pos = c.o("position", "bottom-center")
    fmt = str(c.o("format", "{n} / {total}"))
    start = int(_num(c.o("start", 1), 1, 0, 100000))

    def ops(i, N, W, H):
        t = fmt.replace("{n}", str(i + start)).replace("{total}", str(N + start - 1))
        tw = len(t) * 5.5
        x = {"left": 36, "center": (W - tw) / 2, "right": W - tw - 36}[pos.split("-")[1]]
        y = 28 if pos.startswith("bottom") else H - 40
        return b"q /G2 gs 0.2 g BT /F1 10 Tf %f %f Td (" % (x, y) + _esc(t) + b") Tj ET Q"
    return _stamp(c, "%s numbered.pdf", ops)


def t_pdf_sign(c):
    txt = str(c.o("name", "")).strip()
    if not txt:
        raise ValueError("Type your name to sign with.")
    pos = c.o("position", "bottom-right")
    pg = int(_num(c.o("page", 0), 0, 0, 100000))

    def ops(i, N, W, H):
        size = 26
        tw = len(txt) * size * .45
        x = {"left": 60, "center": (W - tw) / 2, "right": W - tw - 60}[pos.split("-")[1]]
        y = 70 if pos.startswith("bottom") else H - 100
        return b"q /G2 gs 0.1 0.1 0.45 rg BT /F1 %d Tf %f %f Td (" % (size, x, y) + _esc(txt) + b") Tj ET 0.1 0.1 0.45 RG 0.8 w %f %f m %f %f l S Q" % (x - 6, y - 4, x + tw + 6, y - 4)
    pp = _pdfmod()
    N = len(_reader(c.files[0][0]).pages)
    which = [N - 1 if pg == 0 else min(N, pg) - 1]
    c.text = "This is a typed signature picture, not a certified digital signature."
    return _stamp(c, "%s signed.pdf", ops, ("Helvetica-Oblique",), which)


def t_pdf_meta(c):
    pp = _pdfmod()
    p, n = c.files[0]
    w = pp.PdfWriter(clone_from=_reader(p))
    md = {}
    for k, key in (("title", "/Title"), ("author", "/Author"), ("subject", "/Subject"), ("keywords", "/Keywords")):
        if str(c.o(k, "")).strip():
            md[key] = str(c.o(k))
    if c.o("clear", False) in (True, "true", "1", 1):
        w.metadata = None
    if md:
        w.add_metadata(md)
    _write_pdf(w, c.out(_stem(n) + " edited.pdf"))
    return c


def t_pdf_info(c):
    lines = []
    for p, n in c.files:
        pp = _pdfmod()
        r = pp.PdfReader(p)
        enc = r.is_encrypted
        lines.append("%s\n  Pages: %s · Size: %s · Password: %s" % (n, "?" if enc else len(r.pages), _hsize(os.path.getsize(p)), "yes" if enc else "no"))
        if not enc:
            m = r.metadata or {}
            for k in ("/Title", "/Author", "/Subject", "/Creator", "/Producer", "/CreationDate"):
                if m.get(k):
                    lines.append("  %s: %s" % (k[1:], str(m[k])[:80]))
            pg = r.pages[0]
            lines.append("  Page size: %.0f × %.0f pt (%.1f × %.1f in)" % (float(pg.mediabox.width), float(pg.mediabox.height), float(pg.mediabox.width) / 72, float(pg.mediabox.height) / 72))
    c.text = "\n".join(lines)
    return c


def t_pdf_crop(c):
    pp = _pdfmod()
    p, n = c.files[0]
    r = _reader(p)
    m = [float(_num(c.o(k, 0), 0, 0, 2000)) for k in ("left", "bottom", "right", "top")]
    w = pp.PdfWriter()
    for pg in r.pages:
        b = pg.mediabox
        l, bt, rt, tp = float(b.left) + m[0], float(b.bottom) + m[1], float(b.right) - m[2], float(b.top) - m[3]
        if rt - l < 20 or tp - bt < 20:
            raise ValueError("Those margins are bigger than the page.")
        pg.cropbox = pp.generic.RectangleObject([l, bt, rt, tp])
        pg.mediabox = pg.cropbox
        w.add_page(pg)
    _write_pdf(w, c.out(_stem(n) + " cropped.pdf"))
    return c


def t_pdf_images(c):
    p, n = c.files[0]
    r = _reader(p)
    d = c.out(_stem(n) + " images")
    d.mkdir()
    k = 0
    for i, pg in enumerate(r.pages, 1):
        try:
            for im in pg.images:
                k += 1
                (d / ("page%d-%d-%s" % (i, k, re.sub(r"[^\w.\-]", "_", im.name)))).write_bytes(im.data)
        except Exception:
            continue
    if not k:
        shutil.rmtree(d, ignore_errors=True)
        c.made.remove(d)
        raise ValueError("No pictures found inside this PDF.")
    c.text = "Extracted %d pictures." % k
    return c


# ---------- audio and video (ffmpeg) ----------
def _ff():
    f = shutil.which("ffmpeg")
    if not f:
        raise ValueError("NEEDS_FFMPEG")
    return f


def _ffrun(args, src, dst, pre=None):
    _run([_ff(), "-y", "-loglevel", "error"] + (pre or []) + ["-i", src] + args + [dst], 3600)


def t_vid_compress(c):
    for p, n in c.files:
        h = int(_num(c.o("height", 720), 720))
        o = c.out(_stem(n) + " compressed.mp4")
        _ffrun(["-vf", "scale=-2:'min(%d,ih)'" % h, "-c:v", "libx264", "-crf", str(int(_num(c.o("crf", 28), 28, 18, 38))), "-preset", "veryfast", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart"], p, str(o))
        c.text += "%s: %s → %s\n" % (n, _hsize(os.path.getsize(p)), _hsize(o.stat().st_size))
    return c


def t_vid_trim(c):
    p, n = c.files[0]
    st, en = str(c.o("start", "0")), str(c.o("end", ""))
    args = ["-ss", st] + (["-to", en] if en else [])
    e = _ext(n) or "mp4"
    _ffrun(args + ["-c:v", "libx264", "-c:a", "aac"] if e in ("mp4", "mov", "m4v") else args, p, str(c.out("%s trimmed.%s" % (_stem(n), e))))
    return c


def t_vid_audio(c):
    for p, n in c.files:
        f = c.o("format", "mp3")
        _ffrun(["-vn"], p, str(c.out("%s.%s" % (_stem(n), f))))
    return c


def t_vid_gif(c):
    p, n = c.files[0]
    _ffrun(["-vf", "fps=%d,scale=%d:-1:flags=lanczos" % (int(_num(c.o("fps", 12), 12, 1, 30)), int(_num(c.o("width", 480), 480, 100, 1280))), "-t", str(_num(c.o("seconds", 6), 6, 1, 60))], p, str(c.out(_stem(n) + ".gif")), ["-ss", str(c.o("start", "0"))])
    return c


def t_vid_mute(c):
    for p, n in c.files:
        _ffrun(["-c:v", "copy", "-an"], p, str(c.out("%s muted.%s" % (_stem(n), _ext(n) or "mp4"))))
    return c


def t_vid_speed(c):
    p, n = c.files[0]
    k = _num(c.o("speed", 2), 2, .25, 4)
    at = []
    x = k
    while x > 2:
        at.append("atempo=2"); x /= 2
    while x < .5:
        at.append("atempo=.5"); x /= .5
    at.append("atempo=%.3f" % x)
    _ffrun(["-filter_complex", "[0:v]setpts=%.4f*PTS[v];[0:a]%s[a]" % (1 / k, ",".join(at)), "-map", "[v]", "-map", "[a]"], p, str(c.out("%s %sx.mp4" % (_stem(n), c.o("speed", 2)))))
    return c


def t_vid_frame(c):
    p, n = c.files[0]
    _ffrun(["-frames:v", "1"], p, str(c.out("%s frame.png" % _stem(n))), ["-ss", str(c.o("time", "0"))])
    return c


def t_aud_trim(c):
    p, n = c.files[0]
    e = _ext(n) or "mp3"
    _ffrun(["-ss", str(c.o("start", "0"))] + (["-to", str(c.o("end"))] if str(c.o("end", "")) else []), p, str(c.out("%s trimmed.%s" % (_stem(n), e))))
    return c


def t_aud_volume(c):
    p, n = c.files[0]
    e = _ext(n) or "mp3"
    af = "volume=%sdB" % _num(c.o("db", 6), 6, -30, 30)
    if c.o("fade", "none") in ("in", "both"):
        af += ",afade=t=in:d=2"
    _ffrun(["-af", af], p, str(c.out("%s volume.%s" % (_stem(n), e))))
    return c


def t_media_info(c):
    pr = shutil.which("ffprobe")
    if not pr:
        raise ValueError("NEEDS_FFMPEG")
    lines = []
    for p, n in c.files:
        r = subprocess.run([pr, "-v", "error", "-show_entries", "format=duration,size,bit_rate,format_long_name:stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate,channels", "-of", "json", p], capture_output=True, text=True, timeout=60)
        j = json.loads(r.stdout or "{}")
        f = j.get("format", {})
        lines.append("%s\n  %s · %.1f seconds · %s · %d kb/s" % (n, f.get("format_long_name", "?"), float(f.get("duration", 0)), _hsize(int(f.get("size", 0))), int(f.get("bit_rate", 0)) // 1000))
        for s in j.get("streams", []):
            if s.get("codec_type") == "video":
                lines.append("  Video: %s %sx%s %s fps" % (s.get("codec_name"), s.get("width"), s.get("height"), s.get("r_frame_rate")))
            elif s.get("codec_type") == "audio":
                lines.append("  Audio: %s %s Hz %s ch" % (s.get("codec_name"), s.get("sample_rate"), s.get("channels")))
    c.text = "\n".join(lines)
    return c


# ---------- files and data ----------
def t_zip_make(c):
    o = c.out("Archive.zip")
    with zipfile.ZipFile(o, "w", zipfile.ZIP_DEFLATED) as z:
        seen = set()
        for p, n in c.files:
            nm = n
            k = 2
            while nm in seen:
                nm = "%s %d%s" % (_stem(n), k, os.path.splitext(n)[1]); k += 1
            seen.add(nm)
            z.write(p, nm)
    return c


def t_file_hash(c):
    lines = []
    for p, n in c.files:
        hs = {a: hashlib.new(a) for a in ("md5", "sha1", "sha256")}
        with open(p, "rb") as f:
            for b in iter(lambda: f.read(1 << 20), b""):
                for h in hs.values():
                    h.update(b)
        lines.append(n + "\n" + "\n".join("  %-7s %s" % (a.upper(), h.hexdigest()) for a, h in hs.items()))
    c.text = "\n".join(lines)
    return c


MAGIC = [(b"%PDF", "PDF document"), (b"\x89PNG", "PNG picture"), (b"\xff\xd8\xff", "JPEG picture"), (b"GIF8", "GIF picture"), (b"PK\x03\x04", "Zip-based file (zip, Word, Excel, PowerPoint, ePub…)"), (b"RIFF", "WAV/WebP/AVI (RIFF)"),
         (b"\x1f\x8b", "Gzip archive"), (b"SQLite format 3", "SQLite database"), (b"ID3", "MP3 audio"), (b"OggS", "Ogg audio/video"), (b"\x00\x00\x00", "MP4/MOV video (probably)"), (b"MZ", "Windows program"), (b"\x7fELF", "Linux program"),
         (b"\xca\xfe\xba\xbe", "Mac program (universal)"), (b"\xcf\xfa\xed\xfe", "Mac program")]


def t_file_inspect(c):
    import mimetypes
    lines = []
    for p, n in c.files:
        head = Path(p).read_bytes()[:64]
        kind = next((d for m, d in MAGIC if head.startswith(m)), None)
        if kind is None:
            try:
                head.decode("utf-8")
                kind = "Text (probably)"
            except Exception:
                kind = "Unknown"
        st = os.stat(p)
        lines.append("%s\n  Real type: %s\n  Name says: %s\n  Size: %s (%d bytes)" % (n, kind, mimetypes.guess_type(n)[0] or "unknown", _hsize(st.st_size), st.st_size))
    c.text = "\n".join(lines)
    return c


def _read_csv(p):
    return _rows_from_csv(Path(p).read_text(encoding="utf-8-sig", errors="replace"))


def t_csv_clean(c):
    for p, n in c.files:
        rows = _read_csv(p)
        before = len(rows)
        if c.o("trim", True) in (True, "true", 1, "1"):
            rows = [[x.strip() for x in r] for r in rows]
        if c.o("empty", True) in (True, "true", 1, "1"):
            rows = [r for r in rows if any(x for x in r)]
        if c.o("dupes", True) in (True, "true", 1, "1"):
            seen, k = set(), []
            for i, r in enumerate(rows):
                t = tuple(r)
                if i == 0 or t not in seen:
                    k.append(r); seen.add(t)
            rows = k
        c.out(_stem(n) + " clean.csv").write_text(_csv_text(rows), encoding="utf-8")
        c.text += "%s: %d rows → %d rows\n" % (n, before, len(rows))
    return c


def t_csv_merge(c):
    if len(c.files) < 2:
        raise ValueError("Add at least two CSV files.")
    out, head = [], None
    for p, n in c.files:
        rows = _read_csv(p)
        if not rows:
            continue
        if head is None:
            head = rows[0]
            out.append(head)
        out += rows[1:] if rows[0] == head else rows
    c.out("Merged.csv").write_text(_csv_text(out), encoding="utf-8")
    c.text = "Merged into %d rows." % len(out)
    return c


def t_csv_split(c):
    p, n = c.files[0]
    rows = _read_csv(p)
    k = int(_num(c.o("rows", 1000), 1000, 1, 10 ** 7))
    head, body = rows[:1], rows[1:]
    d = c.out(_stem(n) + " split")
    d.mkdir()
    parts = [body[i:i + k] for i in range(0, len(body), k)] or [[]]
    for i, part in enumerate(parts, 1):
        (d / ("%s part %d.csv" % (_stem(n), i))).write_text(_csv_text(head + part), encoding="utf-8")
    c.text = "Made %d files of up to %d rows." % (len(parts), k)
    return c


def t_csv_analyze(c):
    lines = []
    for p, n in c.files:
        rows = _read_csv(p)
        if not rows:
            lines.append(n + ": empty"); continue
        head, body = rows[0], rows[1:]
        lines.append("%s\n  %d rows · %d columns" % (n, len(body), len(head)))
        dup = len(body) - len(set(tuple(r) for r in body))
        lines.append("  Duplicate rows: %d" % dup)
        for j, h in enumerate(head):
            col = [r[j] if j < len(r) else "" for r in body]
            miss = sum(1 for x in col if not x.strip())
            nums = []
            for x in col:
                try:
                    nums.append(float(x.replace(",", "")))
                except Exception:
                    pass
            s = "  • %s: %d missing, %d different" % (h or "(no name)", miss, len(set(col)))
            if len(nums) > len(col) * .8 and nums:
                s += " · numbers: min %g, max %g, average %.4g" % (min(nums), max(nums), sum(nums) / len(nums))
            lines.append(s)
    c.text = "\n".join(lines)
    return c


def t_text_merge(c):
    parts = []
    for p, n in c.files:
        parts.append(("=== %s ===\n" % n if c.o("headers", True) in (True, "true", 1, "1") else "") + Path(p).read_text(encoding="utf-8", errors="replace").rstrip())
    c.out("Merged.txt").write_text("\n\n".join(parts) + "\n", encoding="utf-8")
    return c


def t_qr(c):
    seg = _mod("segno")
    if not seg:
        raise ValueError("NEEDS_PACK")
    txt = str(c.o("text", "")).strip()
    if not txt:
        raise ValueError("Type a web address or some text.")
    q = seg.make(txt, error=str(c.o("level", "M")).lower())
    sc = int(_num(c.o("size", 10), 10, 2, 40))
    q.save(str(c.out("QR code.png")), scale=sc, border=3)
    q.save(str(c.out("QR code.svg")), scale=sc, border=3)
    return c


def T(i, cat, name, desc, fn, needs=None, multi=False, accept=None, opts=None, nofile=False, help=""):
    return {"id": i, "cat": cat, "name": name, "desc": desc, "fn": fn, "needs": needs or [], "multi": multi, "accept": accept, "opts": opts or [], "nofile": nofile, "help": help}


def O(k, label, typ="text", d="", opts=None, hint=""):
    return {"k": k, "label": label, "type": typ, "def": d, "opts": opts or [], "hint": hint}


IMGX = ["jpg", "jpeg", "png", "webp", "gif", "bmp", "tiff", "tif"]
FILE_TOOLS = [
    T("img-resize", "Images", "Resize images", "Change the size of one or many pictures.", t_img_resize, ["PIL"], True, IMGX, [O("mode", "How", "select", "fit", [["fit", "Fit inside width × height"], ["exact", "Exact width × height"], ["percent", "By percent"]]), O("width", "Width (px)", "number"), O("height", "Height (px)", "number"), O("percent", "Percent", "number", 50)]),
    T("img-compress", "Images", "Compress images", "Make pictures smaller with little quality loss.", t_img_compress, ["PIL"], True, IMGX, [O("format", "Save as", "select", "jpg", [["jpg", "JPG"], ["webp", "WebP"], ["png", "PNG (lossless)"]]), O("quality", "Quality (1–100)", "number", 75), O("maxw", "Shrink wider than (px, optional)", "number")]),
    T("img-crop", "Images", "Crop image", "Crop to a shape (square, 16:9…) or exact pixels.", t_img_crop, ["PIL"], True, IMGX, [O("aspect", "Shape", "select", "1:1", [["1:1", "Square 1:1"], ["4:3", "4:3"], ["3:2", "3:2"], ["16:9", "16:9"], ["9:16", "Phone 9:16"], ["custom", "Exact pixels"]]), O("x", "Left (px)", "number", 0), O("y", "Top (px)", "number", 0), O("w", "Width (px)", "number"), O("h", "Height (px)", "number")]),
    T("img-rotate", "Images", "Rotate and flip", "Turn pictures or mirror them.", t_img_rotate, ["PIL"], True, IMGX, [O("angle", "Rotate", "select", "90", [["90", "90° right"], ["180", "180°"], ["270", "90° left"], ["0", "Don't rotate"]]), O("flip", "Flip", "select", "none", [["none", "No flip"], ["h", "Left ↔ right"], ["v", "Top ↔ bottom"], ["both", "Both"]])]),
    T("img-filter", "Images", "Filters and adjust", "Black and white, sepia, blur, sharpen, brightness, pixelate.", t_img_filter, ["PIL"], True, IMGX, [O("filter", "Effect", "select", "grayscale", [["grayscale", "Black and white"], ["sepia", "Sepia"], ["invert", "Invert colors"], ["blur", "Blur"], ["sharpen", "Sharpen"], ["brighten", "Brightness"], ["contrast", "Contrast"], ["pixelate", "Pixelate (hide faces)"]]), O("amount", "Strength (0–100)", "number", 50)]),
    T("img-watermark", "Images", "Add text watermark", "Stamp your name or brand on pictures.", t_img_watermark, ["PIL"], True, IMGX, [O("text", "Text", "text", "© My name"), O("position", "Where", "select", "bottom-right", [["bottom-right", "Bottom right"], ["bottom-left", "Bottom left"], ["bottom-center", "Bottom middle"], ["top-right", "Top right"], ["top-left", "Top left"], ["center-center", "Center"]]), O("color", "Color", "select", "white", [["white", "White"], ["black", "Black"]]), O("size", "Size (% of width)", "number", 5), O("opacity", "Opacity %", "number", 55)]),
    T("img-strip", "Images", "Remove metadata (EXIF)", "Delete location, camera and date info before sharing.", t_img_strip, ["PIL"], True, IMGX),
    T("img-info", "Images", "Image info and EXIF", "See size, camera, date and GPS inside a picture.", t_img_info, ["PIL"], True, IMGX),
    T("img-favicon", "Images", "Favicon and app icons", "One picture → favicon.ico and icons 16 to 512.", t_img_favicon, ["PIL"], False, IMGX),
    T("img-round", "Images", "Round corners", "Rounded or circle pictures with transparent corners.", t_img_round, ["PIL"], True, IMGX, [O("radius", "Roundness (100 = circle)", "number", 25)]),
    T("img-border", "Images", "Add border", "Add a frame around pictures.", t_img_border, ["PIL"], True, IMGX, [O("size", "Border (px)", "number", 40), O("color", "Color", "color", "#ffffff")]),
    T("img-collage", "Images", "Photo collage", "Put several pictures in one grid.", t_img_collage, ["PIL"], True, IMGX, [O("cols", "Columns", "number", 2), O("cell", "Cell size (px)", "number", 600), O("gap", "Gap (px)", "number", 10), O("bg", "Background", "color", "#ffffff")]),
    T("img-gif", "Images", "Pictures to animated GIF", "Turn a set of pictures into a GIF.", t_img_gif, ["PIL"], True, IMGX, [O("width", "Width (px)", "number", 480), O("ms", "Each picture (ms)", "number", 500)]),
    T("img-base64", "Images", "Image to Base64 link", "Get a data link you can paste in code.", t_img_base64, [], True, IMGX + ["svg"]),
    T("img-palette", "Images", "Colors in a picture", "Find the main colors of a picture.", t_img_palette, ["PIL"], False, IMGX, [O("count", "How many colors", "number", 6)]),
    T("img-bgremove", "Images", "Remove plain background", "Make a solid background transparent.", t_img_bgremove, ["PIL"], True, IMGX, [O("tolerance", "Tolerance (0–120)", "number", 30)]),
    T("pdf-merge", "PDF", "Merge PDFs", "Join several PDFs into one, in the order added.", t_pdf_merge, ["pypdf"], True, ["pdf"]),
    T("pdf-split", "PDF", "Split PDF", "Cut a PDF into several files.", t_pdf_split, ["pypdf"], False, ["pdf"], [O("mode", "Split", "select", "every", [["every", "Every N pages"], ["ranges", "By ranges"]]), O("every", "Pages per file", "number", 1), O("ranges", "Ranges (separate with ;)", "text", "1-3;4-")]),
    T("pdf-extract", "PDF", "Extract pages", "Keep only the pages you pick.", t_pdf_extract, ["pypdf"], False, ["pdf"], [O("pages", "Pages", "text", "1-3,5", hint="Like 1-3,5,8-")]),
    T("pdf-delete", "PDF", "Delete pages", "Remove pages you don't want.", t_pdf_delete, ["pypdf"], False, ["pdf"], [O("pages", "Pages to delete", "text", "2")]),
    T("pdf-reorder", "PDF", "Reorder pages", "Reverse the pages or set a new order.", t_pdf_reorder, ["pypdf"], False, ["pdf"], [O("mode", "Order", "select", "reverse", [["reverse", "Reverse all pages"], ["custom", "Custom order"]]), O("order", "New order (every page once)", "text", "3,1,2")]),
    T("pdf-rotate", "PDF", "Rotate pages", "Turn pages that are sideways.", t_pdf_rotate, ["pypdf"], False, ["pdf"], [O("angle", "Rotate", "select", "90", [["90", "90° right"], ["180", "180°"], ["270", "90° left"]]), O("pages", "Pages (empty = all)", "text", "")]),
    T("pdf-compress", "PDF", "Compress PDF", "Make a PDF file smaller.", t_pdf_compress, ["pypdf"], True, ["pdf"]),
    T("pdf-protect", "PDF", "Protect with password", "Lock a PDF so it needs a password.", t_pdf_protect, ["pypdf"], False, ["pdf"], [O("password", "Password", "password")]),
    T("pdf-unlock", "PDF", "Unlock PDF", "Remove a password you know.", t_pdf_unlock, ["pypdf"], False, ["pdf"], [O("password", "Current password", "password")]),
    T("pdf-watermark", "PDF", "Add watermark", "Stamp text (like DRAFT) across every page.", t_pdf_watermark, ["pypdf"], False, ["pdf"], [O("text", "Text", "text", "CONFIDENTIAL"), O("angle", "Direction", "select", "diagonal", [["diagonal", "Diagonal"], ["flat", "Straight"]]), O("size", "Size", "number", 60)]),
    T("pdf-pagenum", "PDF", "Add page numbers", "Number every page.", t_pdf_pagenum, ["pypdf"], False, ["pdf"], [O("position", "Where", "select", "bottom-center", [["bottom-center", "Bottom middle"], ["bottom-right", "Bottom right"], ["bottom-left", "Bottom left"], ["top-right", "Top right"], ["top-center", "Top middle"]]), O("format", "Look", "text", "{n} / {total}"), O("start", "Start at", "number", 1)]),
    T("pdf-sign", "PDF", "Sign PDF (typed)", "Add your typed name as a signature.", t_pdf_sign, ["pypdf"], False, ["pdf"], [O("name", "Your name", "text"), O("position", "Where", "select", "bottom-right", [["bottom-right", "Bottom right"], ["bottom-left", "Bottom left"], ["bottom-center", "Bottom middle"], ["top-right", "Top right"]]), O("page", "Page (0 = last)", "number", 0)]),
    T("pdf-meta", "PDF", "Edit PDF details", "Change title, author and keywords.", t_pdf_meta, ["pypdf"], False, ["pdf"], [O("title", "Title"), O("author", "Author"), O("subject", "Subject"), O("keywords", "Keywords"), O("clear", "Erase old details first", "check", False)]),
    T("pdf-info", "PDF", "PDF info", "Pages, size, author and password status.", t_pdf_info, ["pypdf"], True, ["pdf"]),
    T("pdf-crop", "PDF", "Crop margins", "Trim white space from every page.", t_pdf_crop, ["pypdf"], False, ["pdf"], [O("left", "Left (pt)", "number", 20), O("right", "Right (pt)", "number", 20), O("top", "Top (pt)", "number", 20), O("bottom", "Bottom (pt)", "number", 20)]),
    T("pdf-images", "PDF", "Extract pictures from PDF", "Save the pictures inside a PDF.", t_pdf_images, ["pypdf"], False, ["pdf"]),
    T("vid-compress", "Media", "Compress video", "Make a video much smaller.", t_vid_compress, ["ffmpeg"], True, ["mp4", "mov", "m4v", "mkv", "webm", "avi"], [O("height", "Max height", "select", "720", [["1080", "1080p"], ["720", "720p"], ["480", "480p"], ["360", "360p"]]), O("crf", "Quality (18 best, 36 smallest)", "number", 28)]),
    T("vid-trim", "Media", "Trim video", "Cut a part of a video.", t_vid_trim, ["ffmpeg"], False, ["mp4", "mov", "m4v", "mkv", "webm", "avi"], [O("start", "Start (seconds or 0:30)", "text", "0"), O("end", "End (empty = to the end)", "text", "")]),
    T("vid-audio", "Media", "Extract audio from video", "Save the sound as MP3, M4A, WAV or FLAC.", t_vid_audio, ["ffmpeg"], True, ["mp4", "mov", "m4v", "mkv", "webm", "avi"], [O("format", "Format", "select", "mp3", [["mp3", "MP3"], ["m4a", "M4A"], ["wav", "WAV"], ["flac", "FLAC"]])]),
    T("vid-gif", "Media", "Video to GIF", "Make a short GIF from a video.", t_vid_gif, ["ffmpeg"], False, ["mp4", "mov", "m4v", "mkv", "webm", "avi"], [O("start", "Start (seconds)", "text", "0"), O("seconds", "Length (seconds)", "number", 6), O("fps", "Frames per second", "number", 12), O("width", "Width (px)", "number", 480)]),
    T("vid-mute", "Media", "Remove sound from video", "Save a silent copy.", t_vid_mute, ["ffmpeg"], True, ["mp4", "mov", "m4v", "mkv", "webm", "avi"]),
    T("vid-speed", "Media", "Change video speed", "Slow down or speed up.", t_vid_speed, ["ffmpeg"], False, ["mp4", "mov", "m4v", "mkv", "webm", "avi"], [O("speed", "Speed", "select", "2", [["0.5", "0.5× slow"], ["0.75", "0.75×"], ["1.5", "1.5×"], ["2", "2× fast"], ["3", "3×"]])]),
    T("vid-frame", "Media", "Save a frame as picture", "Grab one picture from a video.", t_vid_frame, ["ffmpeg"], False, ["mp4", "mov", "m4v", "mkv", "webm", "avi"], [O("time", "At time (seconds)", "text", "0")]),
    T("aud-trim", "Media", "Trim audio", "Cut a part of a sound file.", t_aud_trim, ["ffmpeg"], False, ["mp3", "m4a", "wav", "aiff", "flac", "ogg", "aac"], [O("start", "Start (seconds)", "text", "0"), O("end", "End (empty = to the end)", "text", "")]),
    T("aud-volume", "Media", "Change audio volume", "Make audio louder or quieter.", t_aud_volume, ["ffmpeg"], False, ["mp3", "m4a", "wav", "aiff", "flac", "ogg", "aac"], [O("db", "Change by (dB, + louder, − quieter)", "number", 6), O("fade", "Fade in", "select", "none", [["none", "No"], ["in", "2-second fade in"]])]),
    T("media-info", "Media", "Audio and video info", "Length, size, codec and quality.", t_media_info, ["ffmpeg"], True, None),
    T("zip-make", "Files", "Create zip", "Put several files in one zip.", t_zip_make, [], True, None),
    T("file-hash", "Files", "File checksum", "MD5, SHA-1 and SHA-256 of any file.", t_file_hash, [], True, None),
    T("file-inspect", "Files", "File type detector", "What a file really is, whatever its name says.", t_file_inspect, [], True, None),
    T("csv-clean", "Data", "CSV cleaner", "Trim spaces, drop empty rows and duplicates.", t_csv_clean, [], True, ["csv", "tsv", "txt"], [O("trim", "Trim spaces", "check", True), O("empty", "Remove empty rows", "check", True), O("dupes", "Remove duplicate rows", "check", True)]),
    T("csv-merge", "Data", "Merge CSV files", "Stack several CSVs (same columns) into one.", t_csv_merge, [], True, ["csv", "txt"]),
    T("csv-split", "Data", "Split CSV", "Cut a big CSV into smaller files.", t_csv_split, [], False, ["csv", "txt"], [O("rows", "Rows per file", "number", 1000)]),
    T("csv-analyze", "Data", "CSV analyzer", "Rows, columns, missing values, duplicates, min/max/average.", t_csv_analyze, [], True, ["csv", "tsv", "txt"]),
    T("text-merge", "Files", "Merge text files", "Join text or Markdown files into one.", t_text_merge, [], True, ["txt", "md", "csv", "log"], [O("headers", "Add each file name as a heading", "check", True)]),
    T("qr", "Utilities", "QR code generator", "Make a QR code for a link, Wi-Fi or text.", t_qr, ["segno"], False, None, [O("text", "Link or text", "text", "https://"), O("level", "Error correction", "select", "M", [["L", "Low"], ["M", "Medium"], ["Q", "High"], ["H", "Highest"]]), O("size", "Size", "number", 10)], nofile=True),
]
FT = {t["id"]: t for t in FILE_TOOLS}


def tool_ok(t):
    h = pack_have()
    miss = []
    for n in t["needs"]:
        if n == "ffmpeg":
            if not shutil.which("ffmpeg"):
                miss.append("ffmpeg")
        elif not h.get(n):
            miss.append("pack")
    return not miss, ("ffmpeg" if "ffmpeg" in miss else "pack" if miss else "")


def tools_meta():
    out = []
    for t in FILE_TOOLS:
        ok, need = tool_ok(t)
        out.append({k: t[k] for k in ("id", "cat", "name", "desc", "multi", "accept", "opts", "nofile", "help")} | {"ok": ok, "need": need})
    return {"tools": out, "pack": pack_status(), "out": str(CONV_OUT)}


def tool_run(tid, srcs, opts):
    t = FT.get(tid)
    if not t:
        raise ValueError("Unknown tool.")
    ok, need = tool_ok(t)
    if not ok:
        raise ValueError("NEEDS_PACK" if need == "pack" else "NEEDS_FFMPEG")
    if not srcs and not t["nofile"]:
        raise ValueError("Add a file first.")
    if srcs and not t["multi"]:
        srcs = srcs[:1]
    if t["accept"] and srcs:
        for p, n in srcs:
            if _ext(n) not in [_norm(x) for x in t["accept"]]:
                raise ValueError("%s can't be used here. This tool takes: %s." % (n, ", ".join(t["accept"][:8])))
    CONV_OUT.mkdir(parents=True, exist_ok=True)
    c = Ctx(srcs, opts)
    try:
        t["fn"](c)
    except ValueError:
        raise
    except Exception as e:
        for p in c.made:
            shutil.rmtree(p, ignore_errors=True) if p.is_dir() else p.unlink(missing_ok=True)
        raise ValueError("Something went wrong with this file (%s). It may be damaged or not what the tool expects." % type(e).__name__)
    files = [{"path": str(p), "name": p.name, "size": (sum(f.stat().st_size for f in p.rglob("*") if f.is_file()) if p.is_dir() else p.stat().st_size)} for p in c.made if p.exists()]
    return {"ok": True, "files": files, "text": c.text.strip(), "folder": str(CONV_OUT)}


