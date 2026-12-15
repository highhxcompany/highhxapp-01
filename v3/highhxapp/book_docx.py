"""Write a local Word package with headings, embedded images, and page fields."""

from io import BytesIO
from xml.etree import ElementTree as ET
from zipfile import ZipFile,ZIP_DEFLATED
import struct

from .book_markup import safe_xml
from .conversion import _jpeg_info


W="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
REL="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG="http://schemas.openxmlformats.org/package/2006/relationships"
DRAW="http://schemas.openxmlformats.org/drawingml/2006/main"
WORDDRAW="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
PIC="http://schemas.openxmlformats.org/drawingml/2006/picture"


class WordBook:
    def __init__(self,publisher):
        self.publisher=publisher
        self.media={}
        self.drawing_id=0

    @staticmethod
    def _run(text,style=""):
        props=f"<w:rPr>{style}</w:rPr>" if style else ""
        return f'<w:r>{props}<w:t xml:space="preserve">{safe_xml(text)}</w:t></w:r>'

    @staticmethod
    def _paragraph(content,style="Normal"):
        return f'<w:p><w:pPr><w:pStyle w:val="{style}"/></w:pPr>{content}</w:p>'

    def _image(self,src,label):
        record=self.publisher.images.get(src)
        if not record:return self._run("["+label+"]")
        mime,data=record
        if mime=="image/webp":
            self.publisher.warnings.append("Word export omitted a WebP image; use PNG or JPEG for broad compatibility.")
            return self._run("["+label+"]")
        if src not in self.media:
            self.media[src]=(f"rId{len(self.media)+10}",mime,data)
        link=self.media[src][0]
        width,height=600,400
        try:
            if mime=="image/png":
                width,height=struct.unpack(">II",data[16:24])
            elif mime=="image/gif":
                width,height=struct.unpack("<HH",data[6:10])
            elif mime=="image/jpeg":
                height,width,*_=_jpeg_info(data)
        except (ValueError,struct.error):
            pass
        ratio=min(5700000/max(1,width),6800000/max(1,height),9525)
        cx,cy=max(1,int(width*ratio)),max(1,int(height*ratio))
        self.drawing_id+=1
        key=self.drawing_id
        return (f'<w:r><w:drawing><wp:inline><wp:extent cx="{cx}" cy="{cy}"/>'
                f'<wp:docPr id="{key}" name="Image {key}" descr="{safe_xml(label)}"/>'
                f'<a:graphic><a:graphicData uri="{PIC}"><pic:pic>'
                f'<pic:nvPicPr><pic:cNvPr id="{key}" name="Image {key}"/><pic:cNvPicPr/></pic:nvPicPr>'
                f'<pic:blipFill><a:blip r:embed="{link}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
                f'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>'
                '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>'
                '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>')

    def _inline(self,node,props=""):
        if node.tag=="img":return self._image(node.get("src",""),node.get("alt","Image"))
        if node.tag=="br":return "<w:r><w:br/></w:r>"
        if node.tag=="strong":props+="<w:b/>"
        if node.tag=="em":props+="<w:i/>"
        if node.tag=="code":props+='<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/>'
        result=self._run(node.text,props) if node.text else ""
        for child in node:
            result+=self._inline(child,props)
            if child.tail:result+=self._run(child.tail,props)
        return result

    def _blocks(self,parent):
        out=[]
        for node in parent:
            if node.tag in ("section","blockquote","ol","ul","dl"):
                out.extend(self._blocks(node))
                continue
            if node.tag in ("h1","h2","h3","h4","h5","h6"):
                style="Heading"+node.tag[-1]
            else:
                style={"pre":"Code","li":"ListParagraph"}.get(node.tag,"Normal")
            out.append(self._paragraph((self._run("• ") if node.tag=="li" else "")+self._inline(node),style))
        return out

    def package(self):
        publisher=self.publisher
        book=publisher.book
        markup,bibliography=publisher.markup()
        cover=publisher.cover()
        body=[self._paragraph(self._run(book["title"]),"Title")]
        if book["author"]:body.append(self._paragraph(self._run(book["author"])))
        if book["description"]:body.append(self._paragraph(self._run(book["description"])))
        if cover:body.append(self._paragraph(self._image(cover,"Book cover")))
        body.append(self._paragraph(self._run("Contents"),"Heading1"))
        body.extend(self._paragraph(self._run(f"{row['number']}. {row['title']}")) for row in publisher.sources)
        for section in markup+([bibliography] if bibliography else []):
            body.append("<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>")
            body.extend(self._blocks(ET.fromstring("<chapter>"+section+"</chapter>")))
        body.append('<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/>'
            '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" '
            'w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>')
        document=(f'<w:document xmlns:w="{W}" xmlns:r="{REL}" xmlns:wp="{WORDDRAW}" xmlns:a="{DRAW}" xmlns:pic="{PIC}">'
                  '<w:body>'+"".join(body)+"</w:body></w:document>")
        font={"classic":"Georgia","modern":"Aptos","large":"Aptos"}[book["style"]]
        size=28 if book["style"]=="large" else 23
        styles=(f'<w:styles xmlns:w="{W}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal">'
            f'<w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="{font}" w:hAnsi="{font}"/><w:sz w:val="{size}"/></w:rPr>'
            '</w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/>'
            '<w:rPr><w:b/><w:sz w:val="64"/></w:rPr></w:style>')
        for number in range(1,7):
            styles+=f'<w:style w:type="paragraph" w:styleId="Heading{number}"><w:name w:val="heading {number}"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="{number-1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="{max(25,46-number*4)}"/></w:rPr></w:style>'
        styles+='<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:rPr><w:rFonts w:ascii="Courier New"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/></w:style></w:styles>'
        rels=[("rId1","styles","styles.xml"),("rId2","header","header1.xml"),("rId3","footer","footer1.xml")]
        for src,(key,mime,data) in self.media.items():
            rels.append((key,"image","media/"+src.split("/")[-1]))
        relationships=lambda values: f'<Relationships xmlns="{PKG}">'+"".join(
            f'<Relationship Id="{identifier}" Type="{REL}/{kind}" Target="{target}"/>' for identifier,kind,target in values)+"</Relationships>"
        types=('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>')
        for ext,mime in {src.rsplit(".",1)[1]:item[1] for src,item in self.media.items()}.items():
            types+=f'<Default Extension="{ext}" ContentType="{mime}"/>'
        for filename,content in (("document","document.main"),("styles","styles"),("header1","header"),("footer1","footer")):
            types+=f'<Override PartName="/word/{filename}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.{content}+xml"/>'
        types+="</Types>"
        entries={
            "[Content_Types].xml":types,"_rels/.rels":relationships([("rId1","officeDocument","word/document.xml")]),
            "word/_rels/document.xml.rels":relationships(rels),"word/document.xml":document,"word/styles.xml":styles,
            "word/header1.xml":f'<w:hdr xmlns:w="{W}">'+self._paragraph(self._run(book["title"]))+"</w:hdr>",
            "word/footer1.xml":f'<w:ftr xmlns:w="{W}"><w:p><w:r><w:t xml:space="preserve">Page </w:t></w:r>'
                '<w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>',
        }
        output=BytesIO()
        with ZipFile(output,"w",ZIP_DEFLATED) as archive:
            for source,text in entries.items():
                ET.fromstring(text)
                archive.writestr(source,text)
            for src,(_,_,data) in self.media.items():
                archive.writestr("word/media/"+src.split("/")[-1],data)
        return output.getvalue()


def markdown_docx(root,data):
    from base64 import b64encode
    from .book_publish import BookPublisher
    from .book_store import BookStore
    source=data["path"]
    store=BookStore(root)
    store.note(source)
    content=data["text"]
    if not isinstance(content,str) or len(content.encode())>1048576:
        raise ValueError("Export up to 1 MiB of Markdown.")
    title=content.partition("\n")[0].lstrip("# ").strip()[:160] or "Document"
    class Draft:
        def note(self,path):
            return content
        def image(self,path,target):
            return store.image(source,target)
    book=dict(id="document",title=title,author="",cover="",bibliography="",description="",style="classic",
              language="en",chapters=[dict(title=title,source=source)])
    publisher=BookPublisher(Draft(),book,"docx")
    return {"bytes":b64encode(WordBook(publisher).package()).decode("ascii"),"warnings":publisher.warnings}
