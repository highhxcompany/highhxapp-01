"""Safe XHTML serialization for a focused, offline Markdown publishing subset."""

from html import escape
from pathlib import Path
import re
from urllib.parse import unquote,urlsplit


TOKENS = re.compile(
    r"`[^`\n]+`|!?\[\[[^\]\n]+\]\]|\[\^[\w-]+\]|\[@[\w-]+\]|"
    r"!?\[[^\]\n]*\]\([^\n)]+\)|\*\*[^*\n]+\*\*|\*[^*\n]+\*"
)
HEADING=re.compile(r"^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$")
FOOTNOTE=re.compile(r"^\[\^([\w-]+)\]:\s*(.*)$")
FENCE=re.compile(r"^ {0,3}(`{3,}|~{3,})(.*)$")
BULLET=re.compile(r"^\s*([-+*]|\d+[.)])\s+(.+)$")


def safe_xml(value):
    return escape("".join(character for character in str(value) if character in "\n\r\t" or
        0x20<=ord(character)<=0xD7FF or 0xE000<=ord(character)<=0xFFFD or 0x10000<=ord(character)<=0x10FFFF))


def heading_slug(value):
    result=re.sub(r"[^\w-]+","-",value.casefold()).strip("-")
    return "h-"+(result or "section")


def collect_headings(text):
    result={}
    fence=None
    for number,line in enumerate(text.splitlines()):
        marker=FENCE.match(line)
        if marker:
            token=marker[1]
            if fence is None:fence=token
            elif token[0]==fence[0] and len(token)>=len(fence) and not marker[2].strip():fence=None
        elif fence is None:
            heading=HEADING.match(line)
            if heading:
                base=heading_slug(heading[2])
                slug=base
                count=2
                while slug in result.values():
                    slug=f"{base}-{count}";count+=1
                result[number]=slug
    return result


class ChapterMarkup:
    def __init__(self, source, text, image, resolve, *, prefix="", bibliography=None):
        self.source=source
        self.text=text
        self.image=image
        self.resolve=resolve
        self.prefix=prefix
        self.bibliography=bibliography or {}
        self.footnotes={}
        self.references={}
        self.warnings=[]

    def inline(self,text,depth=0):
        if depth>4:return safe_xml(text)
        out=[]
        start=0
        for match in TOKENS.finditer(text):
            out.append(safe_xml(text[start:match.start()]))
            token=match[0]; start=match.end()
            if token.startswith("`"):
                rendered="<code>"+safe_xml(token[1:-1])+"</code>"
            elif token.startswith("[^"):
                key=token[2:-1]
                if key not in self.footnotes:
                    rendered=safe_xml(token)
                else:
                    times=self.references.setdefault(key,[])
                    anchor=self.prefix+"fnref-"+key+"-"+str(len(times)+1)
                    times.append(anchor)
                    target=self.prefix+"fn-"+key
                    rendered=f'<sup><a id="{anchor}" href="#{target}">{safe_xml(key)}</a></sup>'
            elif token.startswith("[@"):
                key=token[2:-1]
                target=self.bibliography.get(key)
                rendered=(f'<a href="{safe_xml(target)}">[{safe_xml(key)}]</a>' if target else safe_xml(token))
            elif token.startswith(("[[","![[")):
                image=token.startswith("!")
                target,_,label=token[3 if image else 2:-2].partition("|")
                if image and Path(target).suffix.lower() in (".png",".jpg",".jpeg",".gif",".webp"):
                    rendered=self.picture(target,label or target)
                else:
                    href=self.resolve(self.source,target,True)
                    rendered=f'<a href="{safe_xml(href)}">{safe_xml(label or target)}</a>' if href else safe_xml(label or target)
            elif token.startswith(("[","![")):
                image=token.startswith("!")
                label,url=token[2 if image else 1:-1].split("](",1)
                destination=url.strip().strip("<>")
                if image:
                    rendered=self.picture(destination,label)
                else:
                    href=self.resolve(self.source,destination,False)
                    rendered=f'<a href="{safe_xml(href)}">{self.inline(label,depth+1)}</a>' if href else safe_xml(label)
            else:
                double=token.startswith("**")
                tag="strong" if double else "em"
                offset=2 if double else 1
                rendered=f"<{tag}>{self.inline(token[offset:-offset],depth+1)}</{tag}>"
            out.append(rendered)
        out.append(safe_xml(text[start:]))
        return "".join(out)

    def picture(self,target,label):
        try:
            url=self.image(self.source,target)
        except (ValueError,OSError) as error:
            self.warnings.append(f"{self.source}: {target} — {error}")
            return f'<span class="missing-image">[{safe_xml(label or target)}]</span>'
        return f'<img src="{safe_xml(url)}" alt="{safe_xml(label)}" />'

    def render(self):
        lines=self.text.splitlines()
        headings=collect_headings(self.text)
        excluded=set()
        fence=None
        for idx,line in enumerate(lines):
            marker=FENCE.match(line)
            if marker:
                if fence is None:fence=marker[1]
                elif marker[1][0]==fence[0] and len(marker[1])>=len(fence) and not marker[2].strip():fence=None
                continue
            match=FOOTNOTE.match(line) if fence is None else None
            if match:
                value=[match[2]]; excluded.add(idx)
                cursor=idx+1
                while cursor<len(lines) and re.match(r"^(?: {4}|\t)\S",lines[cursor]):
                    value.append(lines[cursor].strip());excluded.add(cursor);cursor+=1
                self.footnotes.setdefault(match[1]," ".join(value))
        out=[]
        i=0
        while i<len(lines):
            line=lines[i]
            if i in excluded or not line.strip():
                i+=1;continue
            marker=FENCE.match(line)
            if marker:
                i+=1; block=[]
                while i<len(lines):
                    closing=FENCE.match(lines[i])
                    if closing and closing[1][0]==marker[1][0] and len(closing[1])>=len(marker[1]) and not closing[2].strip():
                        i+=1;break
                    block.append(lines[i]);i+=1
                out.append("<pre><code>"+safe_xml("\n".join(block))+"</code></pre>")
                continue
            if i in headings:
                heading=HEADING.match(line);level=len(heading[1])
                out.append(f'<h{level} id="{self.prefix}{headings[i]}">{self.inline(heading[2])}</h{level}>')
                i+=1;continue
            if (match:=BULLET.match(line)):
                tag="ol" if match[1][0].isdigit() else "ul"
                items=[]
                while i<len(lines) and i not in excluded and (match:=BULLET.match(lines[i])):
                    if match[1][0].isdigit()!=(tag=="ol"):break
                    items.append("<li>"+self.inline(match[2])+"</li>")
                    i+=1
                out.append(f"<{tag}>"+ "".join(items)+f"</{tag}>")
                continue
            if line.startswith(">"):
                parts=[]
                while i<len(lines) and lines[i].startswith(">"):
                    parts.append(self.inline(lines[i][1:].lstrip()));i+=1
                out.append("<blockquote><p>"+"<br />".join(parts)+"</p></blockquote>")
                continue
            if re.fullmatch(r"\s*([-*_])\1{2,}\s*",line):
                out.append("<hr />");i+=1;continue
            paragraph=[line];i+=1
            while i<len(lines) and lines[i].strip() and i not in excluded and i not in headings and not (
                FENCE.match(lines[i]) or BULLET.match(lines[i]) or lines[i].startswith(">")
            ):
                paragraph.append(lines[i]);i+=1
            out.append("<p>"+self.inline(" ".join(paragraph))+"</p>")
        if self.footnotes:
            notes=[]
            for key,text in self.footnotes.items():
                backlinks=" ".join(f'<a href="#{anchor}" aria-label="Return to footnote reference">↩</a>'
                    for anchor in self.references.get(key,[]))
                notes.append(f'<li id="{self.prefix}fn-{key}">{self.inline(text)} {backlinks}</li>')
            out.append('<section class="footnotes"><h2>Notes</h2><ol>'+"".join(notes)+"</ol></section>")
        return "\n".join(out)


def web_link(value):
    parts=urlsplit(value)
    if parts.scheme in ("https","http") and parts.netloc or parts.scheme=="mailto" and parts.path:
        return value
    return None


def ref_parts(value):
    name,_,anchor=unquote(value).partition("#")
    return name.strip(),anchor.strip()
