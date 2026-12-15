"""Sparse local workbooks with versioned saves and validated sheet settings."""

import base64
import csv
from io import StringIO
import json
from pathlib import Path
import re
from uuid import uuid4

from .finance_store import finance_text
from .local_database import LocalDatabase
from .sheet_formula import CalculationError, FormulaEngine, coordinates, numeric, compare


SCHEMA=("CREATE TABLE workbooks(id TEXT PRIMARY KEY,name TEXT NOT NULL, document TEXT NOT NULL, revision INTEGER NOT NULL)",)
FORMATS={"general","number","integer","percent","currency","date","text"}
KEY=re.compile(r"[a-f0-9]{32}\Z")
FUNCTIONS=("SUM","AVERAGE","COUNT","COUNTIF","SUMIF","IF","AND","OR","MIN","MAX","ROUND","INDEX",
           "MATCH","VLOOKUP","XLOOKUP","FILTER","SORT","TODAY","DATE","YEAR","MONTH","DAY","DAYS","EDATE","EOMONTH")


def cell_box(value):
    if not isinstance(value,str):raise ValueError("Enter a cell or range, such as A1:B10.")
    try:
        start,_,end=value.partition(":")
        r1,c1=coordinates(start);r2,c2=coordinates(end or start)
        return min(r1,r2),min(c1,c2),max(r1,r2),max(c1,c2)
    except CalculationError as error:
        raise ValueError("Invalid worksheet cell or range.") from error


def intersect(a,b):
    return a[0]<=b[2] and a[2]>=b[0] and a[1]<=b[3] and a[3]>=b[1]


def empty_sheet(name):
    return {"id":uuid4().hex,"name":name,"cells":{},"freeze":[0,0],"merges":[],"rules":[],"charts":[]}


class WorkbookStore:
    def __init__(self,root:Path):
        self.db=LocalDatabase(root/".highhx-workbooks.sqlite3",(SCHEMA,))

    def _validate(self,document):
        if not isinstance(document,dict) or not isinstance(document.get("sheets"),list) or not 1<=len(document["sheets"])<=40:
            raise ValueError("A workbook needs between 1 and 40 worksheets.")
        names,ids=set(),set()
        count=0
        for sheet in document["sheets"]:
            if not isinstance(sheet,dict) or not isinstance(sheet.get("id"),str) or not KEY.fullmatch(sheet["id"]):
                raise ValueError("Invalid worksheet identifier.")
            name=finance_text(sheet.get("name"),31,require=True)
            if re.search(r"[:\\/?*\[\]]",name) or name in ("'","") or name.casefold() in names or sheet["id"] in ids:
                raise ValueError("Use distinct Excel-compatible worksheet names.")
            names.add(name.casefold());ids.add(sheet["id"])
            cells=sheet.get("cells")
            if not isinstance(cells,dict):raise ValueError("Invalid worksheet cells.")
            count+=len(cells)
            if count>25000:raise ValueError("A workbook can store up to 25,000 populated or formatted cells.")
            for address,cell in cells.items():
                if not isinstance(address,str) or "$" in address or address!=address.upper() or ":" in address:
                    raise ValueError("Invalid cell address.")
                cell_box(address)
                if not isinstance(cell,dict) or not isinstance(cell.get("input",""),str) or len(cell.get("input",""))>8000:
                    raise ValueError("A cell can contain up to 8,000 characters.")
                if cell.get("format","general") not in FORMATS:raise ValueError("Unsupported cell format.")
                for color in ("background","color"):
                    if color in cell and (not isinstance(cell[color],str) or not re.fullmatch(r"#[a-fA-F0-9]{6}",cell[color])):
                        raise ValueError("Use a valid six-digit cell color.")
                if "bold" in cell and type(cell["bold"]) is not bool:raise ValueError("Invalid bold setting.")
                if "validation" in cell:
                    validity=cell["validation"]
                    if not isinstance(validity,dict) or validity.get("type") not in ("number","list","date"):
                        raise ValueError("Invalid validation rule.")
                    if "values" in validity and (not isinstance(validity["values"],list) or len(validity["values"])>100
                        or any(not isinstance(value,str) or len(value)>250 for value in validity["values"])):
                        raise ValueError("Validation lists support up to 100 short values.")
                    if "lower" in validity or "upper" in validity:
                        try:
                            if "lower" in validity:numeric(validity["lower"])
                            if "upper" in validity:numeric(validity["upper"])
                        except CalculationError as error:raise ValueError("Invalid numeric limits.") from error
            freeze=sheet.get("freeze",[0,0])
            if not isinstance(freeze,list) or len(freeze)!=2 or any(type(n) is not int or not 0<=n<=12 for n in freeze):
                raise ValueError("Freeze up to twelve rows or columns.")
            boxes=[]
            merges=sheet.get("merges",[])
            if not isinstance(merges,list) or len(merges)>300:raise ValueError("Too many merged ranges.")
            for merge in merges:
                box=cell_box(merge)
                if any(intersect(box,other) for other in boxes):raise ValueError("Merged ranges cannot overlap.")
                boxes.append(box)
            rules=sheet.get("rules",[])
            if not isinstance(rules,list) or len(rules)>100:raise ValueError("Too many conditional formatting rules.")
            for rule in rules:
                if not isinstance(rule,dict) or rule.get("op") not in ("=",">","<",">=","<=","<>","contains"):
                    raise ValueError("Invalid conditional format.")
                cell_box(rule.get("range"))
                if not isinstance(rule.get("value"),str) or len(rule["value"])>300 or not isinstance(rule.get("color"),str) or not re.fullmatch(r"#[0-9a-fA-F]{6}",rule["color"]):
                    raise ValueError("Invalid conditional format value or color.")
            charts=sheet.get("charts",[])
            if not isinstance(charts,list) or len(charts)>20:raise ValueError("A sheet supports up to 20 charts.")
            for chart in charts:
                if not isinstance(chart,dict) or chart.get("type") not in ("bar","line","pie","scatter","area"):
                    raise ValueError("Unsupported chart type.")
                cell_box(chart.get("range"))
                finance_text(chart.get("title",""),150)
        body=json.dumps(document,ensure_ascii=False,separators=(",",":"),allow_nan=False)
        if len(body.encode("utf-8"))>8*1024*1024:raise ValueError("Workbook files are limited to 8 MiB.")
        return body

    def _state(self,connection,identifier):
        if not isinstance(identifier,str) or not KEY.fullmatch(identifier):raise ValueError("Invalid workbook identifier.")
        record=connection.execute("SELECT * FROM workbooks WHERE id=?",(identifier,)).fetchone()
        if not record:raise ValueError("The workbook no longer exists.")
        return {"id":record["id"],"name":record["name"],"document":json.loads(record["document"]),"revision":record["revision"]}

    def load(self,identifier):
        with self.db.transaction() as connection:return self._state(connection,identifier)

    @staticmethod
    def _value(cell,computed):
        raw=cell.get("input","")
        validity=cell.get("validation")
        if not validity or not raw:return True
        if computed.get("error"):return False
        value=computed.get("value",raw)
        kind=validity["type"]
        if kind=="list":return value in validity.get("values",[])
        if kind=="date":
            from datetime import date
            try:return date.fromisoformat(value).isoformat()==value
            except ValueError:return False
        try:
            number=numeric(value)
            return (not validity.get("lower") or number>=numeric(validity["lower"])) and (
                not validity.get("upper") or number<=numeric(validity["upper"])
            )
        except CalculationError:return False

    def calculate(self,state,sheet_id=None):
        document=state["document"]
        engine=FormulaEngine(document)
        calculate=state.get("sheet",sheet_id)
        sheet=next((sheet for sheet in document["sheets"] if sheet["id"]==calculate), document["sheets"][0])
        values=engine.values(sheet["name"])
        for address,value in values.items():
            if not self._value(sheet["cells"].get(address,{}),value):
                value["error"]=True;value["validation"]=True
        return {**state,"sheet":sheet["id"],"values":values,"dependencies":{
            cell:len(references) for (name,cell),references in engine.dependencies.items() if name==sheet["name"].casefold()
        },"functions":FUNCTIONS}

    def pivot(self,data):
        document=data.get("document");self._validate(document)
        state=self.calculate({"document":document},data.get("sheet"))
        r1,c1,r2,c2=cell_box(data.get("range"))
        row_key,column_key,value_key=(data.get(field) for field in ("row","column","value"))
        if any(type(key) is not int or not c1<=key<=c2 for key in (row_key,column_key,value_key)) or r2-r1>2500:
            raise ValueError("Choose fields inside a range of up to 2,500 rows.")
        aggregate=data.get("aggregate")
        if aggregate not in ("sum","count"):raise ValueError("Choose SUM or COUNT.")
        from decimal import Decimal
        from .sheet_formula import column_name,string
        values=state["values"]
        def cell(row,col):return values.get(column_name(col)+str(row),{})
        columns={}
        grouped={}
        for row in range(r1+1,r2+1):
            left=cell(row,row_key).get("value") or "(empty)"
            heading=cell(row,column_key).get("value") or "(empty)"
            amount=cell(row,value_key)
            if aggregate=="sum" and (not amount.get("numeric") or amount.get("error")):continue
            if aggregate=="count" and not amount.get("value"):continue
            value=Decimal(1) if aggregate=="count" else numeric(amount["value"])
            columns.setdefault(heading,None)
            block=grouped.setdefault(left,{})
            block[heading]=block.get(heading,Decimal(0))+value
            if len(columns)>100 or len(grouped)>1000:raise ValueError("Pivot result contains too many groups.")
        rows=[[cell(r1,row_key).get("value") or "Group",*columns,"Total"]]
        totals={key:Decimal(0) for key in columns}
        for label,block in grouped.items():
            for key,value in block.items():totals[key]+=value
            rows.append([label,*[string(block.get(key,Decimal(0))) for key in columns],string(sum(block.values(),Decimal(0)))])
        rows.append(["Total",*[string(value) for value in totals.values()],string(sum(totals.values(),Decimal(0)))])
        return {"rows":rows}

    @staticmethod
    def _csv(source):
        if not isinstance(source,str) or len(source)>4*1024*1024:raise ValueError("CSV is limited to 4 MiB.")
        sheet=empty_sheet("Sheet 1")
        from .sheet_formula import column_name,MAX_ROWS,MAX_COLS
        for number,row in enumerate(csv.reader(StringIO(source.lstrip("\ufeff"))),start=1):
            if number>MAX_ROWS or len(row)>MAX_COLS:raise ValueError("CSV exceeds workbook dimensions.")
            for index,value in enumerate(row,start=1):
                if value:
                    # Imported CSV values are literal unless manually re-entered as a formula.
                    cell="'"+value if value.startswith("=") else value
                    sheet["cells"][column_name(index)+str(number)]={"input":cell}
        return {"sheets":[sheet]}

    def action(self,data):
        operation=data.get("action")
        if operation=="pivot":return self.pivot(data)
        with self.db.transaction() as connection:
            if operation=="list":
                return {"items":[dict(row) for row in connection.execute("SELECT id,name FROM workbooks ORDER BY name")]}
            if operation in ("create","copy","import_csv","import_xlsx"):
                name=finance_text(data.get("name"),120,require=True)
                if operation=="import_csv":document=self._csv(data.get("text"))
                elif operation=="import_xlsx":
                    encoded=data.get("data")
                    if not isinstance(encoded,str) or len(encoded)>10*1024*1024:raise ValueError("XLSX upload is too large.")
                    from .workbook_xlsx import load_xlsx
                    document=load_xlsx(base64.b64decode(encoded,validate=True))
                elif operation=="copy":document=data.get("document")
                else:document={"sheets":[empty_sheet("Sheet 1")]}
                key=uuid4().hex
                connection.execute("INSERT INTO workbooks VALUES(?,?,?,1)",(key,name,self._validate(document)))
                return self.calculate(self._state(connection,key))
            if operation=="calculate":
                document=data.get("document");self._validate(document)
                return self.calculate({"document":document},data.get("sheet"))
            state=self._state(connection,data.get("id"))
            if operation=="load":return self.calculate(state,data.get("sheet"))
            if operation=="delete":
                connection.execute("DELETE FROM workbooks WHERE id=?",(state["id"],));return {"ok":True}
            if operation!="save":raise ValueError("Unknown workbook action.")
            if data.get("revision")!=state["revision"]:raise ValueError("This workbook changed. Save a copy or reopen it.")
            document=data.get("document")
            title=finance_text(data.get("name",state["name"]),120,require=True)
            payload=self._validate(document)
            connection.execute("UPDATE workbooks SET name=?,document=?,revision=revision+1 WHERE id=?",
                               (title,payload,state["id"]))
            return self.calculate(self._state(connection,state["id"]),data.get("sheet"))
