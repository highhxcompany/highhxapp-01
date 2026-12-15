"""Bounded spreadsheet expression parser and evaluator. No general code evaluation."""

from dataclasses import dataclass
from datetime import date,timedelta
from decimal import Decimal,InvalidOperation,ROUND_HALF_UP, localcontext
import operator
import re


TOKEN=re.compile(r'\s*(?:"((?:[^"]|"")*)"|\'((?:[^\']|\'\')*)\'|((?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)|'
                  r'(\$?[A-Za-z_][\w.]*\$?\d*)|(#REF!|<=|>=|<>|[=<>+\-*/^&%():!,]))')
CELL=re.compile(r"\$?([A-Z]{1,3})\$?([1-9]\d{0,4})\Z",re.I)
MAX_ROWS=10000
MAX_COLS=702


class CalculationError(ValueError):
    pass


def column_number(name):
    value=0
    for letter in name.upper():value=value*26+ord(letter)-64
    return value


def column_name(value):
    result=""
    while value:
        value,remain=divmod(value-1,26);result=chr(65+remain)+result
    return result


def coordinates(reference):
    match=CELL.fullmatch(reference)
    if not match:
        raise CalculationError("#REF!")
    row,col=int(match[2]),column_number(match[1])
    if not 1<=row<=MAX_ROWS or not 1<=col<=MAX_COLS:
        raise CalculationError("#REF!")
    return row,col


@dataclass(frozen=True)
class Array:
    rows: list


def scalar(value):
    return scalar(value.rows[0][0]) if isinstance(value,Array) and value.rows and value.rows[0] else value


def numeric(value):
    value=scalar(value)
    if value is None or value=="":return Decimal(0)
    if isinstance(value,bool):return Decimal(int(value))
    if isinstance(value,Decimal):return value
    try:
        result=Decimal(str(value))
        if not result.is_finite() or abs(result.adjusted())>100:
            raise InvalidOperation()
        return result
    except (InvalidOperation,ValueError):
        raise CalculationError("#VALUE!") from None


def string(value):
    value=scalar(value)
    if value is None:return ""
    if value is True:return "TRUE"
    if value is False:return "FALSE"
    if isinstance(value,Decimal):
        text=format(value,"f")
        return text.rstrip("0").rstrip(".") if "." in text else text
    return str(value)


def truth(value):
    value=scalar(value)
    if isinstance(value,str) and value.upper() in ("TRUE","FALSE"):return value.upper()=="TRUE"
    if value is None:return False
    return bool(value)


class Parser:
    PRECEDENCE={"=":1,"<>":1,"<":1,">":1,"<=":1,">=":1,"&":2,"+":3,"-":3,"*":4,"/":4,"^":5,":":7}

    def __init__(self,source):
        if len(source)>2000:raise CalculationError("#LIMIT!")
        self.tokens=[]
        pos=0
        while pos<len(source):
            if not source[pos:].strip():break
            match=TOKEN.match(source,pos)
            if not match:raise CalculationError("#PARSE!")
            group=match.lastindex;self.tokens.append((group,match[group]));pos=match.end()
        self.tokens.append((0,""));self.index=0

    def peek(self):return self.tokens[self.index][1]
    def take(self):
        token=self.tokens[self.index];self.index+=1;return token
    def accept(self,value):
        if self.peek()==value:self.take();return True
        return False
    def require(self,value):
        if not self.accept(value):raise CalculationError("#PARSE!")

    def parse(self):
        node=self.expression(0)
        if self.peek():raise CalculationError("#PARSE!")
        return node

    def expression(self,minimum,depth=0):
        if depth>50 or self.index>=len(self.tokens)-1:raise CalculationError("#PARSE!")
        kind,value=self.take()
        if kind==5 and value in ("+","-"):
            left=("unary",value,self.expression(5,depth+1))
        elif kind==5 and value=="#REF!":left=("error",value)
        elif kind==5 and value=="(":
            left=self.expression(0,depth+1);self.require(")")
        elif kind==1:left=("literal",value.replace('""','"'))
        elif kind==3:
            try:left=("literal",numeric(value))
            except CalculationError:raise CalculationError("#NUM!") from None
        elif kind in (2,4):
            if self.accept("!"):
                reference=self.take()
                if reference[0]!=4:raise CalculationError("#REF!")
                left=("cell",value.replace("''","'"),reference[1])
            elif kind==2:raise CalculationError("#PARSE!")
            elif self.accept("("):
                args=[]
                if not self.accept(")"):
                    while True:
                        args.append(self.expression(0,depth+1))
                        if not self.accept(","):break
                    self.require(")")
                left=("function",value.upper(),args)
            elif value.upper() in ("TRUE","FALSE"):left=("literal",value.upper()=="TRUE")
            elif CELL.fullmatch(value):left=("cell",None,value)
            else:raise CalculationError("#NAME?")
        else:raise CalculationError("#PARSE!")
        while True:
            op=self.peek()
            if op=="%" and minimum<=6:self.take();left=("unary","%",left);continue
            precedence=self.PRECEDENCE.get(op,-1)
            if precedence<minimum:break
            self.take()
            right=self.expression(precedence+(op!="^"),depth+1)
            if op==":" and (left[0]!="cell" or right[0]!="cell"):raise CalculationError("#REF!")
            left=("binary",op,left,right)
        return left


def flatten(value):
    return [item for row in value.rows for item in row] if isinstance(value,Array) else [value]


def compare(left,right,op="="):
    def key(value):
        value=scalar(value)
        if isinstance(value,(Decimal,bool)) or value in (None,""):return (0,numeric(value))
        return (1,str(value).casefold())
    return {"=":operator.eq,"<>":operator.ne,"<":operator.lt,">":operator.gt,
            "<=":operator.le,">=":operator.ge}[op](key(left),key(right))


class FormulaEngine:
    def __init__(self,workbook):
        self.sheets={sheet["name"].casefold():sheet for sheet in workbook["sheets"]}
        self.memo={}
        self.active=set()
        self.dependencies={}
        self.operation_limit=350000
        self.steps=0

    def step(self):
        self.steps+=1
        if self.steps>self.operation_limit:raise CalculationError("#LIMIT!")

    def raw(self,value):
        if not value:return None
        if value.startswith("'"):return value[1:]
        if value.upper() in ("TRUE","FALSE"):return value.upper()=="TRUE"
        if re.fullmatch(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?",value):
            return numeric(value)
        return value

    def cell(self,sheet,reference):
        row,col=coordinates(reference)
        address=column_name(col)+str(row)
        key=(sheet,address)
        self.step()
        if sheet not in self.sheets:raise CalculationError("#REF!")
        if key in self.active or len(self.active)>150:raise CalculationError("#CYCLE!")
        if key in self.memo:
            result=self.memo[key]
            if isinstance(result,CalculationError):raise result
            return result
        value=self.sheets[sheet]["cells"].get(address,{}).get("input","")
        self.active.add(key)
        try:
            with localcontext() as ctx:
                ctx.prec=28
                result=self.run(Parser(value[1:]).parse(),sheet,key) if value.startswith("=") else self.raw(value)
                if isinstance(result,Decimal) and (not result.is_finite() or abs(result.adjusted())>100):
                    raise CalculationError("#NUM!")
            self.memo[key]=result
            return result
        except (CalculationError,ArithmeticError,ValueError,IndexError,OverflowError) as error:
            result=error if isinstance(error,CalculationError) else CalculationError("#VALUE!")
            self.memo[key]=result
            raise result
        finally:self.active.remove(key)

    def linked(self,key,sheet,reference):
        self.dependencies.setdefault(key,set()).add((sheet,reference.replace("$","").upper()))
        return scalar(self.cell(sheet,reference))

    def run(self,node,sheet,key):
        self.step()
        tag=node[0]
        if tag=="literal":return node[1]
        if tag=="error":raise CalculationError(node[1])
        if tag=="cell":return self.linked(key,(node[1] or sheet).casefold(),node[2])
        if tag=="unary":
            result=numeric(self.run(node[2],sheet,key))
            return result/100 if node[1]=="%" else -result if node[1]=="-" else result
        if tag=="binary":
            op,left,right=node[1:]
            if op==":":
                start=(left[1] or right[1] or sheet).casefold()
                stop=(right[1] or start).casefold()
                r1,c1=coordinates(left[2]);r2,c2=coordinates(right[2])
                if start!=stop or (abs(r2-r1)+1)*(abs(c2-c1)+1)>10000:raise CalculationError("#REF!")
                return Array([[self.linked(key,start,column_name(col)+str(row))
                    for col in range(min(c1,c2),max(c1,c2)+1)] for row in range(min(r1,r2),max(r1,r2)+1)])
            a,b=self.run(left,sheet,key),self.run(right,sheet,key)
            return self.binary(op,a,b)
        name,nodes=node[1:]
        if name=="IF":
            if len(nodes) not in (2,3):raise CalculationError("#ARGS!")
            choice=1 if truth(self.run(nodes[0],sheet,key)) else 2
            return self.run(nodes[choice],sheet,key) if choice<len(nodes) else False
        if name in ("AND","OR"):
            values=(truth(item) for child in nodes for item in flatten(self.run(child,sheet,key)))
            return all(values) if name=="AND" else any(values)
        values=[self.run(arg,sheet,key) for arg in nodes]
        return self.function(name,values)

    def binary(self,op,a,b):
        if isinstance(a,Array) or isinstance(b,Array):
            shape=a.rows if isinstance(a,Array) else b.rows
            if isinstance(a,Array) and isinstance(b,Array) and (
                len(a.rows)!=len(b.rows) or any(len(x)!=len(y) for x,y in zip(a.rows,b.rows))
            ):
                raise CalculationError("#VALUE!")
            return Array([[self.binary(op,a.rows[row][col] if isinstance(a,Array) else a,
                    b.rows[row][col] if isinstance(b,Array) else b)
                for col in range(len(values))] for row,values in enumerate(shape)])
        self.step()
        if op in ("=","<>","<",">","<=",">="):return compare(a,b,op)
        if op=="&":return string(a)+string(b)
        a,b=numeric(a),numeric(b)
        if op=="/" and not b:raise CalculationError("#DIV/0!")
        if op=="^" and (abs(b)>100 or b!=b.to_integral_value()):raise CalculationError("#NUM!")
        return {"+":operator.add,"-":operator.sub,"*":operator.mul,"/":operator.truediv,"^":operator.pow}[op](a,b)

    @staticmethod
    def _wildcard(value,pattern):
        tokens=[]
        index=0
        while index<len(pattern):
            char=pattern[index]
            if char=="~" and index+1<len(pattern):
                index+=1;tokens.append(("literal",pattern[index]))
            else:tokens.append(("special" if char in "*?" else "literal",char))
            index+=1
        text=string(value).casefold()
        if len(tokens)>2000 or len(text)>8000:return False
        pos=token=0;star=-1;restore=0;steps=0
        while pos<len(text):
            steps+=1
            if steps>40000:raise CalculationError("#LIMIT!")
            if token<len(tokens) and tokens[token]==("special","*"):
                star=token;restore=pos;token+=1
            elif token<len(tokens) and (tokens[token]==("special","?") or tokens[token]==("literal",text[pos])):
                token+=1;pos+=1
            elif star>=0:
                restore+=1;pos=restore;token=star+1
            else:return False
        return all(entry==("special","*") for entry in tokens[token:])

    @staticmethod
    def criterion(value,target):
        if not isinstance(target,str):return compare(value,target)
        match=re.match(r"^(<=|>=|<>|=|<|>)(.*)$",target)
        op,target=(match[1],match[2]) if match else ("=",target)
        if op in ("=","<>") and any(char in target for char in "*?"):
            result=FormulaEngine._wildcard(value,target.casefold())
            return result if op=="=" else not result
        if re.fullmatch(r"[+-]?\d+(?:\.\d+)?",target):target=numeric(target)
        return compare(value,target,op)

    def function(self,name,args):
        values=[item for arg in args for item in flatten(arg)]
        numbers=[value for value in values if isinstance(value,Decimal)]
        if name=="SUM":return sum(numbers,Decimal(0))
        if name=="COUNT":return Decimal(len(numbers))
        if name in ("MIN","MAX"):return (min if name=="MIN" else max)(numbers,default=Decimal(0))
        if name=="AVERAGE":
            if not numbers:raise CalculationError("#DIV/0!")
            return sum(numbers)/len(numbers)
        if name in ("COUNTIF","SUMIF"):
            if len(args) not in ((2,) if name=="COUNTIF" else (2,3)):raise CalculationError("#ARGS!")
            cells=flatten(args[0]);total=flatten(args[-1]) if len(args)==3 else cells
            if len(total)!=len(cells):raise CalculationError("#VALUE!")
            matches=[item for item,check in zip(total,cells) if self.criterion(check,scalar(args[1]))]
            return Decimal(len(matches)) if name=="COUNTIF" else sum((item for item in matches if isinstance(item,Decimal)),Decimal(0))
        if name=="ROUND" and len(args)==2:
            digits=int(numeric(args[1]))
            if abs(digits)>20:raise CalculationError("#NUM!")
            return numeric(args[0]).quantize(Decimal(1).scaleb(-digits),rounding=ROUND_HALF_UP)
        if name in ("INDEX","MATCH","VLOOKUP","XLOOKUP","FILTER","SORT"):
            return self.lookup(name,args)
        if name=="TODAY" and not args:return date.today().isoformat()
        if name=="DATE" and len(args)==3:
            year,month,day=(int(numeric(item)) for item in args)
            year,month=year+(month-1)//12,(month-1)%12+1
            return (date(year,month,1)+timedelta(days=day-1)).isoformat()
        if name in ("YEAR","MONTH","DAY") and len(args)==1:
            return Decimal(getattr(date.fromisoformat(string(args[0])),name.lower()))
        if name=="DAYS" and len(args)==2:
            return Decimal((date.fromisoformat(string(args[0]))-date.fromisoformat(string(args[1]))).days)
        if name in ("EDATE","EOMONTH") and len(args)==2:
            from calendar import monthrange
            old=date.fromisoformat(string(args[0]));count=old.year*12+old.month-1+int(numeric(args[1]))
            year,month=divmod(count,12);month+=1
            last=monthrange(year,month)[1]
            return date(year,month,last if name=="EOMONTH" else min(old.day,last)).isoformat()
        raise CalculationError("#NAME?" if name not in ("ROUND","DATE","DAYS","EDATE","EOMONTH","YEAR","MONTH","DAY","TODAY") else "#ARGS!")

    def lookup(self,name,args):
        table=lambda value:value.rows if isinstance(value,Array) else [[value]]
        if name=="INDEX" and len(args) in (2,3):
            rows=table(args[0]);row=int(numeric(args[1]));col=int(numeric(args[2])) if len(args)==3 else 1
            if row<1 or col<1 or row>len(rows) or col>len(rows[row-1]):raise CalculationError("#REF!")
            return rows[row-1][col-1]
        if name=="FILTER" and len(args) in (2,3):
            rows=table(args[0]);include=flatten(args[1])
            if len(rows)!=len(include):raise CalculationError("#VALUE!")
            rows=[row for row,flag in zip(rows,include) if truth(flag)]
            if not rows:
                if len(args)==3:return args[2]
                raise CalculationError("#N/A")
            return Array(rows)
        if name=="SORT" and len(args) in (1,2,3):
            rows=table(args[0]);col=int(numeric(args[1])) if len(args)>1 else 1
            order=int(numeric(args[2])) if len(args)>2 else 1
            if col<1 or not rows or col>len(rows[0]) or order not in (-1,1):raise CalculationError("#VALUE!")
            def sort_key(row):
                value=row[col-1]
                return (0,numeric(value)) if isinstance(value,(Decimal,bool)) or value in (None,"") else (1,string(value).casefold())
            return Array(sorted(rows,key=sort_key,reverse=order<0))
        if name not in ("MATCH","VLOOKUP","XLOOKUP") or len(args)<2:raise CalculationError("#ARGS!")
        key=scalar(args[0])
        if name=="MATCH" and len(args) in (2,3):
            source=flatten(args[1]);order=int(numeric(args[2])) if len(args)==3 else 1
            found=self.match(key,source,order)
            if found is not None:return Decimal(found+1)
        elif name=="VLOOKUP" and len(args) in (3,4):
            rows=table(args[1]);col=int(numeric(args[2]))
            if col<1 or not rows or col>len(rows[0]):raise CalculationError("#REF!")
            found=self.match(key,[row[0] for row in rows],1 if len(args)==3 or truth(args[3]) else 0)
            if found is not None:return rows[found][col-1]
        elif name=="XLOOKUP" and len(args) in (3,4,5):
            source=flatten(args[1]);results=flatten(args[2])
            if len(source)!=len(results):raise CalculationError("#VALUE!")
            mode=int(numeric(args[4])) if len(args)==5 else 0
            found=self.match(key,source,-mode)
            if found is not None:return results[found]
            if len(args)>=4:return args[3]
        else:raise CalculationError("#ARGS!")
        raise CalculationError("#N/A")

    @staticmethod
    def match(key,source,mode):
        if mode not in (-1,0,1):raise CalculationError("#VALUE!")
        best=None
        for index,item in enumerate(source):
            if compare(item,key):return index
            if mode and compare(item,key,"<" if mode>0 else ">") and (
                best is None or compare(item,source[best],">" if mode>0 else "<")
            ):best=index
        return best

    def values(self,sheet):
        key=sheet.casefold();source=self.sheets[key]; data={}
        arrays={}
        for address in source["cells"]:
            try:
                result=self.cell(key,address)
                if isinstance(result,Array):arrays[address]=result
                data[address]={"value":string(result),"numeric":isinstance(scalar(result),Decimal)}
            except CalculationError as error:
                data[address]={"value":str(error),"error":True}
        for address,array in arrays.items():
            row,col=coordinates(address)
            targets={column_name(col+c)+str(row+r):cell for r,values in enumerate(array.rows)
                     for c,cell in enumerate(values) if r or c}
            if any(target in data or target in source["cells"] for target in targets):
                data[address]={"value":"#SPILL!","error":True};continue
            for target,value in targets.items():
                try:coordinates(target)
                except CalculationError:
                    data[address]={"value":"#SPILL!","error":True};break
            else:
                for target,value in targets.items():
                    data[target]={"value":string(value),"numeric":isinstance(value,Decimal),"spill":True}
        return data
