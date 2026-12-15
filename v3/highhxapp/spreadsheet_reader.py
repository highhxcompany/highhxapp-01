import csv, io, re, zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from pathlib import Path

# ───────────────────────── spreadsheets (.xlsx / .csv) ─────────────────────────
_NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
_RNS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
_BUILTIN_FMT = {1: "0", 2: "0.00", 3: "#,##0", 4: "#,##0.00", 9: "0%", 10: "0.00%", 11: "0.00E+00",
                14: "yyyy-mm-dd", 15: "d-mmm-yy", 16: "d-mmm", 17: "mmm-yy", 18: "h:mm AM/PM",
                19: "h:mm:ss AM/PM", 20: "h:mm", 21: "h:mm:ss", 22: "yyyy-mm-dd h:mm",
                37: "#,##0 ;(#,##0)", 38: "#,##0 ;[Red](#,##0)", 39: "#,##0.00;(#,##0.00)",
                40: "#,##0.00;[Red](#,##0.00)", 45: "mm:ss", 46: "[h]:mm:ss", 47: "mmss.0"}
_STRIP = re.compile(r'"[^"]*"|\\.|\[[^\]]*\]|_.|\*.')
_sheet_cache = {}


def _general(x):
    if x == int(x) and abs(x) < 1e15:
        return str(int(x))
    return "%.10g" % x


def _is_date(code):
    c = _STRIP.sub("", code or "").lower()
    return bool(re.search(r"[dmyhs]", c)) and "general" not in c


def _fmt_date(x, code):
    try:
        dt = datetime(1899, 12, 30) + timedelta(days=float(x), seconds=0.5)  # +0.5s: undo float rounding
        dt = dt.replace(microsecond=0)
    except Exception:
        return _general(x)
    c = _STRIP.sub("", code or "").lower()
    has_time = bool(re.search(r"[hs]", c))
    if has_time and re.search(r"[dy]", c):
        return dt.strftime("%Y-%m-%d %H:%M" + (":%S" if "s" in c else ""))
    if has_time:
        return dt.strftime("%H:%M" + (":%S" if "s" in c else ""))
    if "y" in c and "d" not in c:
        return dt.strftime("%b %Y")
    return dt.strftime("%Y-%m-%d")


def _fmt_num(x, code):
    if not code or code == "General" or code == "@":
        return _general(x)
    parts = code.split(";")
    use = parts[0]
    neg_section = False
    if x < 0 and len(parts) > 1:
        use, neg_section = parts[1], True
    elif x == 0 and len(parts) > 2:
        use = parts[2]
    core = _STRIP.sub("", use)
    if "/" in core and "?" in core:
        return _general(x)
    cur = ""
    m = re.search(r"\[\$([^\-\]]*)", use)
    if m:
        cur = m.group(1)
    else:
        for ch in "$€£¥₹":
            if ch in use:
                cur = ch
                break
    pct = "%" in core
    dm = re.search(r"\.([0#?]+)", core)
    dec = len(dm.group(1)) if dm else 0
    if re.search(r"e[+-]", core, re.I):
        return ("%." + str(dec) + "E") % x
    val = x * 100 if pct else x
    a = abs(val)
    body = f"{a:,.{dec}f}" if "," in core.split(".")[0] else f"{a:.{dec}f}"
    s = cur + body + ("%" if pct else "")
    if val < 0:
        s = ("(" + s + ")") if (neg_section and "(" in use) else "-" + s
    return s


def _col_idx(letters):
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n - 1


def _ref(ref):
    m = re.match(r"([A-Za-z]+)(\d+)", ref or "")
    return (int(m.group(2)) - 1, _col_idx(m.group(1).upper())) if m else (None, None)


def _si_text(si):
    parts = []
    for ch in si:
        if ch.tag == _NS + "t":
            parts.append(ch.text or "")
        elif ch.tag == _NS + "r":
            parts.extend((t.text or "") for t in ch if t.tag == _NS + "t")
    return "".join(parts)


def _xlsx_meta(z):
    """sheet list + shared strings + number format codes per cell style"""
    names = set(z.namelist())
    sst = []
    if "xl/sharedStrings.xml" in names:
        with z.open("xl/sharedStrings.xml") as fh:
            for _, el in ET.iterparse(fh, events=("end",)):
                if el.tag == _NS + "si":
                    sst.append(_si_text(el))
                    el.clear()
    xf_codes = []
    if "xl/styles.xml" in names:
        root = ET.fromstring(z.read("xl/styles.xml"))
        custom = {}
        nf = root.find(_NS + "numFmts")
        if nf is not None:
            for f in nf:
                custom[int(f.get("numFmtId"))] = f.get("formatCode")
        cx = root.find(_NS + "cellXfs")
        if cx is not None:
            for xf in cx:
                i = int(xf.get("numFmtId", 0))
                xf_codes.append(custom.get(i) or _BUILTIN_FMT.get(i) or "General")
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    rels = {}
    rp = "xl/_rels/workbook.xml.rels"
    if rp in names:
        for r in ET.fromstring(z.read(rp)):
            t = r.get("Target") or ""
            rels[r.get("Id")] = t.lstrip("/") if t.startswith("/") else "xl/" + t
    sheets = []
    sh = wb.find(_NS + "sheets")
    for s in (sh if sh is not None else []):
        target = rels.get(s.get(_RNS + "id"))
        if target and "worksheets" in target and s.get("state") not in ("hidden", "veryHidden"):
            sheets.append((s.get("name"), target))
    return sheets, sst, xf_codes


def _xlsx_sheet(z, path, sst, xf_codes, max_rows, max_cols):
    rows, merges, widths = {}, [], {}
    cur_r, cur_c, total_r, total_c = -1, -1, 0, 0
    with z.open(path) as fh:
        for ev, el in ET.iterparse(fh, events=("start", "end")):
            tag = el.tag
            if ev == "start":
                if tag == _NS + "row":
                    r = el.get("r")
                    cur_r = int(r) - 1 if r else cur_r + 1
                    cur_c = -1
                continue
            if tag == _NS + "c":
                rr, cc = _ref(el.get("r"))
                if rr is None:
                    rr, cc = cur_r, cur_c + 1
                cur_c = cc
                total_r, total_c = max(total_r, rr + 1), max(total_c, cc + 1)
                if rr < max_rows and cc < max_cols:
                    t, v = el.get("t"), el.find(_NS + "v")
                    vt = v.text if v is not None and v.text is not None else ""
                    out = ""
                    if t == "s":
                        try:
                            out = sst[int(vt)]
                        except Exception:
                            out = ""
                    elif t == "inlineStr":
                        is_ = el.find(_NS + "is")
                        out = _si_text(is_) if is_ is not None else ""
                    elif t == "b":
                        out = "TRUE" if vt == "1" else "FALSE"
                    elif t in ("str", "e", "d"):
                        out = vt
                    elif vt != "":
                        try:
                            x = float(vt)
                            si = int(el.get("s", 0))
                            code = xf_codes[si] if si < len(xf_codes) else "General"
                            out = _fmt_date(x, code) if _is_date(code) else _fmt_num(x, code)
                        except Exception:
                            out = vt
                    if out == "":
                        f = el.find(_NS + "f")
                        if f is not None and f.text:
                            out = "=" + f.text
                    if out != "":
                        rows.setdefault(rr, {})[cc] = out
                el.clear()
            elif tag == _NS + "mergeCell":
                a, _, b = (el.get("ref") or "").partition(":")
                r1, c1 = _ref(a)
                r2, c2 = _ref(b or a)
                if None not in (r1, c1, r2, c2) and r1 < max_rows and c1 < max_cols:
                    merges.append([r1, c1, min(r2, max_rows - 1), min(c2, max_cols - 1)])
            elif tag == _NS + "col":
                try:
                    lo, hi = int(el.get("min")) - 1, int(el.get("max")) - 1
                    for c in range(lo, min(hi, lo + 200) + 1):
                        widths[c] = float(el.get("width"))
                except Exception:
                    pass
    nrows = min(max_rows, (max(rows) + 1) if rows else 0)
    ncols = min(max_cols, (max((max(r) for r in rows.values()), default=-1) + 1) if rows else 0)
    grid = [[rows.get(r, {}).get(c, "") for c in range(ncols)] for r in range(nrows)]
    return {"rows": grid, "merges": merges, "widths": [widths.get(c) for c in range(ncols)],
            "total_rows": total_r, "total_cols": total_c}


def _read_csv(f: Path, limit, max_cols):
    raw = f.read_bytes()[:60 * 1024 * 1024]
    for enc in ("utf-8-sig", "cp1252"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            text = None
    if text is None:
        text = raw.decode("latin-1")
    try:
        dialect = csv.Sniffer().sniff(text[:8192], delimiters=",;\t|")
    except Exception:
        dialect = csv.excel_tab if f.suffix.lower() == ".tsv" else csv.excel
    rows, total = [], 0
    for r in csv.reader(io.StringIO(text), dialect):
        total += 1
        if len(rows) < limit:
            rows.append(r[:max_cols])
    n = max((len(r) for r in rows), default=0)
    rows = [r + [""] * (n - len(r)) for r in rows]
    return {"sheets": [f.stem], "index": 0, "rows": rows, "merges": [], "widths": [None] * n,
            "total_rows": total, "total_cols": n}


def read_sheet(f: Path, index=0, limit=3000):
    limit = max(1, min(int(limit), 50000))
    key = (str(f), f.stat().st_mtime_ns, index, limit)
    if key in _sheet_cache:
        return _sheet_cache[key]
    ext = f.suffix.lower()
    if ext in (".csv", ".tsv"):
        res = _read_csv(f, limit, 200)
    elif ext in (".xlsx", ".xlsm"):
        try:
            with zipfile.ZipFile(f) as z:
                sheets, sst, xf = _xlsx_meta(z)
                if not sheets:
                    return {"error": "This workbook has no visible sheets."}
                index = max(0, min(index, len(sheets) - 1))
                res = _xlsx_sheet(z, sheets[index][1], sst, xf, limit, 200)
                res["sheets"] = [s[0] for s in sheets]
                res["index"] = index
        except (zipfile.BadZipFile, KeyError, ET.ParseError):
            return {"error": "Couldn't read this file. It may be password-protected or damaged."}
    else:
        return {"unsupported": True,
                "error": "highhxapp can't preview ." + ext.lstrip(".") + " files yet. Use Open in Excel."}
    res["truncated"] = res["total_rows"] > len(res["rows"])
    if len(_sheet_cache) > 12:
        _sheet_cache.clear()
    _sheet_cache[key] = res
    return res


