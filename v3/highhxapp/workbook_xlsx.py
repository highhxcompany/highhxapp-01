"""Read and write bounded OOXML worksheet packages with formulas and basic styles."""

from io import BytesIO,StringIO
from pathlib import PurePosixPath
from xml.etree import ElementTree as ET
from zipfile import BadZipFile,ZipFile,ZIP_DEFLATED
from posixpath import normpath
import csv
import re

from .book_markup import safe_xml
from .sheet_formula import FormulaEngine,CalculationError,coordinates,column_name
from .workbook_store import empty_sheet


NS="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PACKAGE="http://schemas.openxmlformats.org/package/2006/relationships"
CONTENT="http://schemas.openxmlformats.org/package/2006/content-types"
NUMBERS={"general":0,"integer":1,"number":2,"currency":4,"percent":9,"date":14,"text":49}
NUMBER_FORMATS={1:"integer",2:"number",3:"integer",4:"number",5:"currency",6:"currency",7:"currency",8:"currency",
                9:"percent",10:"percent",14:"date",15:"date",16:"date",17:"date",22:"date",49:"text"}


def q(tag):return f"{{{NS}}}{tag}"


def read_xml(archive,name):
    info=archive.getinfo(name)
    if info.file_size>12*1024*1024:raise ValueError("XLSX XML member exceeds 12 MiB.")
    payload=archive.read(info)
    if b"<!DOCTYPE" in payload.upper() or b"<!ENTITY" in payload.upper():
        raise ValueError("XLSX declarations and external entities are not supported.")
    return ET.fromstring(payload)


def get_styles(archive):
    if "xl/styles.xml" not in archive.namelist():return []
    root=read_xml(archive,"xl/styles.xml")
    fonts=root.find(q("fonts"));fills=root.find(q("fills"));styles=root.find(q("cellXfs"))
    patterns={int(item.get("numFmtId")):item.get("formatCode","") for item in root.findall(f"{q('numFmts')}/{q('numFmt')}")}
    def rgb(element):
        value=element.get("rgb","") if element is not None else ""
        return "#"+value[-6:] if re.fullmatch(r"[a-fA-F0-9]{8}",value) else None
    options=[]
    if styles is None:return options
    for node in styles:
        number=int(node.get("numFmtId",0));custom=patterns.get(number,"").lower()
        scheme=NUMBER_FORMATS.get(number,"general")
        if custom:
            if "%" in custom:scheme="percent"
            elif "yy" in custom and ("dd" in custom or "mm" in custom):scheme="date"
            elif "$" in custom or "€" in custom:scheme="currency"
        style={"format":scheme} if scheme!="general" else {}
        font=int(node.get("fontId",0));fill=int(node.get("fillId",0))
        if fonts is not None and 0<=font<len(fonts):
            if fonts[font].find(q("b")) is not None:style["bold"]=True
            if (color:=rgb(fonts[font].find(q("color")))):style["color"]=color
        if fills is not None and 0<=fill<len(fills):
            if (color:=rgb(fills[fill].find(f"{q('patternFill')}/{q('fgColor')}"))):style["background"]=color
        options.append(style)
    return options


def load_xlsx(data):
    try:
        with ZipFile(BytesIO(data)) as archive:
            members=archive.infolist()
            if len(members)>8000 or sum(entry.file_size for entry in members)>65*1024*1024:
                raise ValueError("XLSX expanded package exceeds the workbook limit.")
            shared=[]
            if "xl/sharedStrings.xml" in archive.namelist():
                for item in read_xml(archive,"xl/sharedStrings.xml").findall(q("si")):
                    shared.append("".join(node.text or "" for node in item.iter(q("t"))))
            styles=get_styles(archive)
            book=read_xml(archive,"xl/workbook.xml")
            links=read_xml(archive,"xl/_rels/workbook.xml.rels")
            targets={link.get("Id"):link.get("Target","")
                     for link in links if link.get("TargetMode")!="External" and link.get("Type","").endswith("/worksheet")}
            output=[]
            for sheet in book.findall(f"{q('sheets')}/{q('sheet')}"):
                path=targets.get(sheet.get(f"{{{REL}}}id"))
                if not path:raise ValueError("An XLSX worksheet is missing.")
                path=normpath(path.lstrip("/") if path.startswith("/") else "xl/"+path)
                if not path.startswith("xl/worksheets/"):raise ValueError("Invalid XLSX worksheet path.")
                root=read_xml(archive,path)
                model=empty_sheet(sheet.get("name","Worksheet"))
                pane=root.find(f"{q('sheetViews')}/{q('sheetView')}/{q('pane')}")
                if pane is not None and pane.get("state") in ("frozen","frozenSplit"):
                    model["freeze"]=[min(12,int(float(pane.get("ySplit","0")))),min(12,int(float(pane.get("xSplit","0"))))]
                for merged in root.findall(f"{q('mergeCells')}/{q('mergeCell')}"):
                    model["merges"].append(merged.attrib["ref"])
                for node in root.iter(q("c")):
                    address=node.get("r","")
                    try:coordinates(address)
                    except CalculationError:continue
                    code=node.get("t","n");value=node.findtext(q("v"),"")
                    formula=node.find(q("f"))
                    if formula is not None and formula.text:
                        text="="+formula.text.replace("_xlfn.","").replace("_xlws.","")
                    elif code=="s" and value:
                        text=shared[int(value)]
                    elif code=="inlineStr":
                        text="".join(t.text or "" for t in node.iter(q("t")))
                    elif code=="b":
                        text="TRUE" if value=="1" else "FALSE"
                    else:text=value
                    if formula is None and code in ("s","inlineStr","str") and text.startswith("="):text="'"+text
                    index=int(node.get("s","0"))
                    style=dict(styles[index]) if 0<=index<len(styles) else {}
                    if text or style:model["cells"][address]={"input":text,**style}
                output.append(model)
            if not output:raise ValueError("The XLSX package has no worksheets.")
            return {"sheets":output}
    except (BadZipFile,KeyError,ET.ParseError,IndexError,OverflowError) as error:
        raise ValueError("The XLSX document is incomplete or invalid.") from error


class Styles:
    def __init__(self):
        self.fonts=[(False,"")]
        self.fills=["","gray125"]
        self.options=[(0,0,0)]

    def index(self,cell):
        def intern(pool,value):
            if value not in pool:pool.append(value)
            return pool.index(value)
        font=intern(self.fonts,(cell.get("bold",False),cell.get("color","")))
        fill=intern(self.fills,cell.get("background",""))
        kind=cell.get("format","general")
        return intern(self.options,(164 if kind=="currency" else NUMBERS.get(kind,0),font,fill))

    def xml(self):
        fonts=[]
        for bold,color in self.fonts:
            fonts.append('<font><sz val="11"/><name val="Calibri"/>'+("<b/>" if bold else "")+
                         (f'<color rgb="FF{color[1:]}"/>' if color else "")+"</font>")
        fills=['<fill><patternFill patternType="none"/></fill>','<fill><patternFill patternType="gray125"/></fill>']
        fills.extend(f'<fill><patternFill patternType="solid"><fgColor rgb="FF{color[1:]}"/><bgColor indexed="64"/></patternFill></fill>'
                     for color in self.fills[2:])
        xf="".join(f'<xf numFmtId="{number}" fontId="{font}" fillId="{fill}" borderId="0" xfId="0" '
                   'applyNumberFormat="1" applyFont="1" applyFill="1"/>' for number,font,fill in self.options)
        return (f'<styleSheet xmlns="{NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts>'
                f'<fonts count="{len(fonts)}">{"".join(fonts)}</fonts><fills count="{len(fills)}">{"".join(fills)}</fills>'
                '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
                '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
                f'<cellXfs count="{len(self.options)}">{xf}</cellXfs>'
                '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')


def sheet_xml(sheet,styles,values):
    rows={}
    for address,cell in sheet["cells"].items():
        row,col=coordinates(address)
        attrs=f' r="{address}" s="{styles.index(cell)}"'
        text=cell.get("input","");data=values.get(address,{})
        if text.startswith("="):
            value=data.get("value","")
            code="" if data.get("numeric") else ' t="e"' if data.get("error") else ' t="str"'
            fragment=f'<c{attrs}{code}><f>{safe_xml(text[1:])}</f><v>{safe_xml(value)}</v></c>'
        elif data.get("numeric") and cell.get("format")!="text":
            fragment=f'<c{attrs}><v>{safe_xml(data["value"])}</v></c>'
        elif text:
            raw=text[1:] if text.startswith("'") else text
            fragment=f'<c{attrs} t="inlineStr"><is><t xml:space="preserve">{safe_xml(raw)}</t></is></c>'
        else:
            fragment=f'<c{attrs}/>'
        rows.setdefault(row,[]).append((col,fragment))
    row_xml="".join(f'<row r="{row}">'+ "".join(fragment for _,fragment in sorted(cells))+"</row>"
                    for row,cells in sorted(rows.items()))
    fr,fc=sheet.get("freeze",[0,0])
    view=""
    if fr or fc:
        top=column_name(fc+1)+str(fr+1)
        view=(f'<sheetViews><sheetView workbookViewId="0"><pane xSplit="{fc}" ySplit="{fr}" topLeftCell="{top}"'
              f' activePane="{"bottomRight" if fr and fc else "bottomLeft" if fr else "topRight"}" state="frozen"/></sheetView></sheetViews>')
    merges=sheet.get("merges",[])
    merged=f'<mergeCells count="{len(merges)}">'+ "".join(f'<mergeCell ref="{safe_xml(item)}"/>' for item in merges)+"</mergeCells>" if merges else ""
    return f'<worksheet xmlns="{NS}">{view}<sheetData>{row_xml}</sheetData>{merged}</worksheet>'


def export_xlsx(document):
    styles=Styles();engine=FormulaEngine(document)
    sheets=document["sheets"]
    names=[];relationships=[];entries={};types=[]
    for index,sheet in enumerate(sheets,start=1):
        part=f"worksheets/sheet{index}.xml"
        names.append(f'<sheet name="{safe_xml(sheet["name"])}" sheetId="{index}" r:id="rId{index}"/>')
        relationships.append(f'<Relationship Id="rId{index}" Type="{REL}/worksheet" Target="{part}"/>')
        types.append(f'<Override PartName="/xl/{part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>')
        entries["xl/"+part]=sheet_xml(sheet,styles,engine.values(sheet["name"]))
    relationships.append(f'<Relationship Id="styles" Type="{REL}/styles" Target="styles.xml"/>')
    entries["xl/styles.xml"]=styles.xml()
    entries["xl/workbook.xml"]=(f'<workbook xmlns="{NS}" xmlns:r="{REL}"><bookViews><workbookView/></bookViews>'
        '<sheets>'+"".join(names)+'</sheets><calcPr calcMode="auto" fullCalcOnLoad="1"/></workbook>')
    entries["xl/_rels/workbook.xml.rels"]=f'<Relationships xmlns="{PACKAGE}">'+"".join(relationships)+"</Relationships>"
    entries["_rels/.rels"]=(f'<Relationships xmlns="{PACKAGE}"><Relationship Id="rId1" Type="{REL}/officeDocument" '
                           'Target="xl/workbook.xml"/></Relationships>')
    entries["[Content_Types].xml"]=(f'<Types xmlns="{CONTENT}">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        +"".join(types)+"</Types>")
    output=BytesIO()
    with ZipFile(output,"w",ZIP_DEFLATED) as archive:
        for name,value in entries.items():archive.writestr(name,value)
    return output.getvalue()


def export_csv(sheet,computed):
    results={}
    width=height=1
    for address,cell in computed.items():
        row,col=coordinates(address);height=max(height,row);width=max(width,col)
        value=cell["value"]
        if not cell.get("numeric") and re.match(r"^\s*[=+@-]",value):
            value="'"+value
        results[row,col]=value
    if width*height>400000:raise ValueError("Choose a smaller active sheet to export CSV.")
    stream=StringIO();writer=csv.writer(stream)
    for row in range(1,height+1):writer.writerow(results.get((row,col),"") for col in range(1,width+1))
    return stream.getvalue().encode("utf-8-sig")
