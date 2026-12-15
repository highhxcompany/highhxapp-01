"""Standalone book exports built from local Markdown and sealed media."""

from base64 import b64encode
from datetime import datetime,timezone
from hashlib import sha256
from io import BytesIO
from pathlib import PurePosixPath
from posixpath import normpath
from urllib.parse import quote,unquote,urlsplit
from xml.etree import ElementTree as ET
from zipfile import ZIP_DEFLATED,ZIP_STORED,ZipFile
import re

from .book_markup import ChapterMarkup,collect_headings,heading_slug,ref_parts,safe_xml,web_link


CSS = {
    "classic": "body{font-family:Georgia,serif;font-size:1.08em;line-height:1.55}",
    "modern": "body{font-family:system-ui,sans-serif;font-size:1.05em;line-height:1.6}",
    "large": "body{font-family:system-ui,sans-serif;font-size:1.35em;line-height:1.7}",
}
COMMON = ("body{margin:1.5em auto;max-width:44em;padding:0 1em}img{max-width:100%;height:auto}"
          "pre{white-space:pre-wrap;padding:.65em;background:#ededed;color:#222}blockquote{border-left:3px solid #aaa;padding-left:1em}"
          ".footnotes{border-top:1px solid #ccc}h1,h2,h3{break-after:avoid}"
          "@media print{body{max-width:none}.book-chapter,.book-cover{break-before:page}.book-nav a{color:inherit}}")
XHTML="http://www.w3.org/1999/xhtml"
OPF="http://www.idpf.org/2007/opf"
EPUB="http://www.idpf.org/2007/ops"
CONTAINER="urn:oasis:names:tc:opendocument:xmlns:container"


class BookPublisher:
    def __init__(self,store,book,format):
        self.store=store
        self.book=book
        self.format=format
        self.images={}
        self.warnings=[]
        self.sources=[]
        self.bibliography={}
        for number,line in enumerate(book["bibliography"].splitlines(),start=1):
            if not line.strip():continue
            key,separator,value=line.partition("|")
            key=key.strip()
            if not separator or not re.fullmatch(r"[\w-]+",key) or not value.strip() or key in self.bibliography:
                raise ValueError(f"Bibliography line {number} needs a unique key | citation.")
            self.bibliography[key]=value.strip()
        total=0
        for index,chapter in enumerate(book["chapters"],start=1):
            text=store.note(chapter["source"])
            total+=len(text.encode("utf-8"))
            if total>16*1024*1024:
                raise ValueError("Book Markdown exceeds the 16 MiB export limit.")
            first,_,rest=text.partition("\n")
            if first.strip().lstrip("#").strip().casefold()==chapter["title"].casefold():
                text=rest
            self.sources.append({**chapter,"number":index,"text":text,
                                 "headings":set(collect_headings(text).values())})

    def image(self, source,target):
        extension,mime,data=self.store.image(source,target)
        fingerprint=sha256(data).hexdigest()
        href="images/"+fingerprint+extension
        if href not in self.images:
            if len(self.images)>=400 or sum(len(record[1]) for record in self.images.values())+len(data)>80*1024*1024:
                raise ValueError("Book image resources exceed the export limit.")
            self.images[href]=(mime,data)
        if self.format in ("html","slides"):
            return "data:"+mime+";base64,"+b64encode(data).decode("ascii")
        return href

    def href(self,source,reference,wiki):
        if not wiki:
            if web_link(reference):return web_link(reference)
            parts=urlsplit(reference)
            if parts.scheme or parts.netloc or parts.query:return None
        name,anchor=ref_parts(reference)
        if not name:
            found=[chapter for chapter in self.sources if chapter["source"]==source]
        else:
            candidate=normpath(str(PurePosixPath(source).parent/name)).casefold()
            targets={candidate,candidate+".md",name.casefold(),name.casefold()+".md"}
            found=[chapter for chapter in self.sources if chapter["source"].casefold() in targets]
            if not found and wiki:
                found=[chapter for chapter in self.sources if name.casefold() in (
                    PurePosixPath(chapter["source"]).stem.casefold(),chapter["title"].casefold())]
        if len(found)!=1:
            return None
        chapter=found[0]
        number=chapter["number"]
        fragment=heading_slug(anchor) if anchor else ""
        if fragment and fragment not in chapter["headings"]:
            return None
        if self.format in ("epub","docx"):
            return f"chapter-{number}.xhtml"+("#"+quote(fragment) if fragment else "")
        return "#"+f"chapter-{number}"+("-"+quote(fragment) if fragment else "")

    def markup(self):
        bib_target="bibliography.xhtml" if self.format in ("epub","docx") else ""
        citations={key:f"{bib_target}#bib-{key}" for key in self.bibliography}
        sections=[]
        for chapter in self.sources:
            prefix="" if self.format in ("epub","docx") else f"chapter-{chapter['number']}-"
            renderer=ChapterMarkup(chapter["source"],chapter["text"],self.image,self.href,
                                   prefix=prefix,bibliography=citations)
            sections.append("<h1>"+safe_xml(chapter["title"])+"</h1>\n"+renderer.render())
            self.warnings.extend(renderer.warnings)
        bibliography=""
        if self.bibliography:
            bibliography="<h1>Bibliography</h1><dl>"+"".join(
                f'<dt id="bib-{key}">{safe_xml(key)}</dt><dd>{safe_xml(value)}</dd>'
                for key,value in self.bibliography.items())+"</dl>"
        return sections,bibliography

    def stylesheet(self):
        return CSS[self.book["style"]]+COMMON

    def xhtml(self,title,body):
        lang=safe_xml(self.book["language"])
        return (f'<?xml version="1.0" encoding="UTF-8"?>\n<html xmlns="{XHTML}" xmlns:epub="{EPUB}" '
                f'lang="{lang}" xml:lang="{lang}"><head><title>{safe_xml(title)}</title>'
                '<link rel="stylesheet" type="text/css" href="book.css" /></head>'
                f'<body>{body}</body></html>').encode("utf-8")

    def links(self,bibliography):
        links=[(f"chapter-{row['number']}.xhtml" if self.format=="epub" else f"#chapter-{row['number']}",row["title"])
               for row in self.sources]
        if bibliography:links.append(("bibliography.xhtml" if self.format=="epub" else "#bibliography","Bibliography"))
        return "<ol>"+"".join(f'<li><a href="{href}">{safe_xml(title)}</a></li>' for href,title in links)+"</ol>"

    def cover(self):
        if not self.book["cover"]:
            return ""
        return self.image("cover.md","_assets/"+self.book["cover"])

    def epub(self):
        sections,bibliography=self.markup()
        cover=self.cover()
        title=safe_xml(self.book["title"])
        manifest=[("nav","nav.xhtml","application/xhtml+xml","nav"),("css","book.css","text/css","")]
        order=[]
        files={"EPUB/book.css":self.stylesheet().encode("utf-8")}
        if cover:
            manifest.append(("cover","cover.xhtml","application/xhtml+xml",""))
            order.append("cover")
            files["EPUB/cover.xhtml"]=self.xhtml("Cover",f'<section epub:type="cover"><h1>{title}</h1><img src="{cover}" alt="Book cover" /></section>')
        for chapter,body in zip(self.sources,sections):
            key=f"chapter-{chapter['number']}"
            manifest.append((key,key+".xhtml","application/xhtml+xml",""))
            order.append(key)
            files["EPUB/"+key+".xhtml"]=self.xhtml(chapter["title"],body)
        if bibliography:
            manifest.append(("bibliography","bibliography.xhtml","application/xhtml+xml",""))
            order.append("bibliography")
            files["EPUB/bibliography.xhtml"]=self.xhtml("Bibliography",bibliography)
        for index,(href,(mime,data)) in enumerate(self.images.items()):
            manifest.append((f"image-{index}",href,mime,"cover-image" if href==cover else ""))
            files["EPUB/"+href]=data
        files["EPUB/nav.xhtml"]=self.xhtml("Contents",'<nav epub:type="toc" id="contents"><h1>Table of contents</h1>'+self.links(bibliography)+"</nav>")
        items=[]
        for identifier,href,mime,props in manifest:
            extra=f' properties="{props}"' if props else ""
            items.append(f'<item id="{identifier}" href="{href}" media-type="{mime}"{extra}/>')
        creators=f'<dc:creator>{safe_xml(self.book["author"])}</dc:creator>' if self.book["author"] else ""
        description=f'<dc:description>{safe_xml(self.book["description"])}</dc:description>' if self.book["description"] else ""
        modified=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        bookid=self.book["id"]
        identifier=f"urn:uuid:{bookid[:8]}-{bookid[8:12]}-{bookid[12:16]}-{bookid[16:20]}-{bookid[20:]}"
        package=(f'<?xml version="1.0" encoding="UTF-8"?><package xmlns="{OPF}" version="3.0" unique-identifier="book-id">'
                 '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">'
                 f'<dc:identifier id="book-id">{identifier}</dc:identifier><dc:title>{title}</dc:title>'
                 f'<dc:language>{safe_xml(self.book["language"])}</dc:language>{creators}{description}'
                 f'<meta property="dcterms:modified">{modified}</meta></metadata><manifest>{"".join(items)}</manifest>'
                 '<spine>'+"".join(f'<itemref idref="{item}"/>' for item in order)+"</spine></package>")
        files["EPUB/package.opf"]=package.encode("utf-8")
        files["META-INF/container.xml"]=(f'<?xml version="1.0" encoding="UTF-8"?><container xmlns="{CONTAINER}" version="1.0">'
            '<rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>').encode("utf-8")
        output=BytesIO()
        with ZipFile(output,"w",compression=ZIP_DEFLATED) as archive:
            archive.writestr("mimetype",b"application/epub+zip",compress_type=ZIP_STORED)
            for name,data in files.items():archive.writestr(name,data)
        data=output.getvalue()
        return data,validate_epub(data)

    def html(self,slides=False):
        sections,bibliography=self.markup()
        cover=self.cover()
        title=safe_xml(self.book["title"])
        author=safe_xml(self.book["author"])
        description=safe_xml(self.book["description"])
        intro=f'<header class="book-cover"><h1>{title}</h1><p>{author}</p><p>{description}</p>'
        if cover:intro+=f'<img src="{cover}" alt="Book cover" />'
        intro+="</header>"
        body="".join(f'<section class="book-chapter" id="chapter-{row["number"]}">{markup}</section>'
                     for row,markup in zip(self.sources,sections))
        if bibliography:body+='<section class="book-chapter" id="bibliography">'+bibliography+'</section>'
        notices=""
        if self.warnings:
            notices='<aside><h2>Image warnings</h2><ul>'+"".join(f"<li>{safe_xml(item)}</li>" for item in self.warnings[:80])+"</ul></aside>"
        style=self.stylesheet()+("section.book-chapter{min-height:80vh;padding:1em;scroll-margin-top:1em}html{scroll-snap-type:y proximity}.book-chapter{scroll-snap-align:start}" if slides else "")
        navigation='<nav class="book-nav"><h2>Contents</h2>'+self.links(bibliography)+"</nav>"
        doc=(f'<!doctype html><html lang="{safe_xml(self.book["language"])}"><head><meta charset="utf-8">'
             f'<meta name="viewport" content="width=device-width, initial-scale=1" /><title>{title}</title>'
             f'<style>{style}</style></head><body>{intro}{navigation}{body}{notices}</body></html>')
        return doc.encode("utf-8")

    def markdown(self):
        book=self.book
        parts=["# "+book["title"]]
        if book["author"]:parts.append(book["author"])
        if book["description"]:parts.append(book["description"])
        parts.append("## Contents\n"+"\n".join(f"{row['number']}. {row['title']}" for row in self.sources))
        for chapter in self.sources:parts.append("## "+chapter["title"]+"\n\n"+chapter["text"].strip())
        if self.bibliography:parts.append("## Bibliography\n"+"\n".join(f"- [{key}] {value}" for key,value in self.bibliography.items()))
        return ("\n\n".join(parts)+"\n").encode("utf-8")


def validate_epub(data):
    """Check the generated OCF, manifest, internal links and reading order."""
    with ZipFile(BytesIO(data)) as archive:
        entries=archive.infolist()
        names={entry.filename for entry in entries}
        if (not entries or entries[0].filename!="mimetype" or entries[0].compress_type!=ZIP_STORED
                or entries[0].extra or archive.read("mimetype")!=b"application/epub+zip" or len(names)!=len(entries)):
            raise ValueError("The EPUB container failed its mimetype validation.")
        if archive.testzip():
            raise ValueError("The EPUB contains an invalid ZIP member.")
        container=ET.fromstring(archive.read("META-INF/container.xml"))
        rootfile=container.find(f".//{{{CONTAINER}}}rootfile")
        if rootfile is None:raise ValueError("Missing EPUB package declaration.")
        package_path=rootfile.attrib["full-path"]
        package=ET.fromstring(archive.read(package_path))
        if package.get("version")!="3.0" or not package.get("unique-identifier"):
            raise ValueError("Incomplete EPUB package metadata.")
        manifest={row.attrib["id"]:row for row in package.findall(f".//{{{OPF}}}item")}
        nav=[row for row in manifest.values() if "nav" in row.get("properties","").split()]
        spine=package.findall(f".//{{{OPF}}}itemref")
        if len(nav)!=1 or not spine or any(row.get("idref") not in manifest for row in spine):
            raise ValueError("Invalid EPUB navigation or reading order.")
        parsed={}
        folder=PurePosixPath(package_path).parent.as_posix()
        for item in manifest.values():
            target=normpath(folder+"/"+item.attrib["href"])
            if target not in names:raise ValueError("A manifest item is missing: "+target)
            if item.attrib["media-type"]=="application/xhtml+xml":
                parsed[target]=ET.fromstring(archive.read(target))
        anchors={name:{element.get("id") for element in document.iter() if element.get("id")}
                 for name,document in parsed.items()}
        for current,document in parsed.items():
            for element in document.iter():
                for attribute in ("href","src"):
                    value=element.get(attribute)
                    if not value:continue
                    parsed_url=urlsplit(value)
                    if parsed_url.scheme or parsed_url.netloc:continue
                    target=normpath(str(PurePosixPath(current).parent/unquote(parsed_url.path))) if parsed_url.path else current
                    if target not in names or parsed_url.fragment and unquote(parsed_url.fragment) not in anchors.get(target,set()):
                        raise ValueError("Broken EPUB reference: "+value)
        return {"entries":len(entries),"chapters":len(spine),"xhtml":len(parsed)}
