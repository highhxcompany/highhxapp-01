const sheetCoords = text => {
  const match=String(text||'').match(/^([A-Z]{1,3})([1-9]\d{0,4})$/i);
  if(!match)return null;
  let col=0;for(const letter of match[1].toUpperCase())col=col*26+letter.charCodeAt(0)-64;
  const row=Number(match[2]);return row<=10000&&col<=702?[row,col]:null;
};
function sheetAddress(row,col){
  let label='';
  for(let value=col;value;value=Math.floor((value-1)/26))label=String.fromCharCode(65+(value-1)%26)+label;
  return label+row;
}
function sheetRange(source){
  const [first,last]=source.toUpperCase().split(':').map(sheetCoords);
  if(!first||source.split(':').length>2)return null;
  const end=last||first;
  if(source.includes(':')&&!last)return null;
  return [Math.min(first[0],end[0]),Math.min(first[1],end[1]),Math.max(first[0],end[0]),Math.max(first[1],end[1])];
}
function sheetTranslate(formula,dy,dx){
  if(!formula.startsWith('='))return formula;
  return formula.split(/("(?:[^"]|"")*"|'(?:[^']|'')*')/).map((part,index)=>index%2?part:
    part.replace(/(?<![\w.])(\$?)([A-Z]{1,3})(\$?)([1-9]\d{0,4})(?![\w(.!])/gi,(full,ca,col,ra,row)=>{
      const origin=sheetCoords(col+row);
      if(!origin)return full;
      const next=[origin[0]+(ra?0:dy),origin[1]+(ca?0:dx)];
      if(next[0]<1||next[1]<1||next[0]>10000||next[1]>702)return '#REF!';
      return ca+sheetAddress(1,next[1]).slice(0,-1)+ra+next[0];
    })).join('');
}
function sheetDisplay(data,cell){
  if(!data)return '';
  if(data.error)return data.value;
  if(!data.numeric)return data.value;
  const value=Number(data.value);
  switch(cell?.format){
    case 'integer':return new Intl.NumberFormat(undefined,{maximumFractionDigits:0}).format(value);
    case 'number':return new Intl.NumberFormat(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
    case 'percent':return new Intl.NumberFormat(undefined,{style:'percent',maximumFractionDigits:2}).format(value);
    case 'currency':return new Intl.NumberFormat(undefined,{style:'currency',currency:'USD'}).format(value);
    case 'date':return Number.isFinite(value)&&Math.abs(value)<2000000?new Date(Date.UTC(1899,11,30)+value*86400000).toISOString().slice(0,10):data.value;
    default:return data.value;
  }
}
class SheetGrid{
  constructor(element,work){
    this.element=element;this.work=work;this.stage=projectNode('div',null,'sheet-stage');
    element.append(this.stage);element.onscroll=()=>this.draw();element.onkeydown=event=>this.keys(event);
    element.addEventListener('copy',event=>this.copy(event));element.addEventListener('paste',event=>this.paste(event));
    this.width=108;this.height=26;this.indexWidth=48;this.filter=null;this.anchor=[1,1];this.end=[1,1];
    this.observer=new ResizeObserver(()=>this.draw());this.observer.observe(element);
  }
  get sheet(){return this.work.sheet;}
  bounds(){return [Math.min(this.anchor[0],this.end[0]),Math.min(this.anchor[1],this.end[1]),
    Math.max(this.anchor[0],this.end[0]),Math.max(this.anchor[1],this.end[1])];}
  reference(){const [a,b,c,d]=this.bounds();return sheetAddress(a,b)+(a!==c||b!==d?':'+sheetAddress(c,d):'');}
  dimensions(){
    let rows=250,columns=28;
    for(const address of Object.keys(this.sheet?.cells||{})){
      const point=sheetCoords(address);if(point){rows=Math.max(rows,point[0]+8);columns=Math.max(columns,point[1]+3);}
    }
    rows=Math.min(10000,Math.max(rows,this.end[0]+8));columns=Math.min(702,Math.max(columns,this.end[1]+3));
    let visible=Array.from({length:rows},(_,index)=>index+1);
    if(this.filter){
      const [col,query]=this.filter;
      visible=visible.filter(row=>row===1||String(this.work.values[sheetAddress(row,col)]?.value||'').toLowerCase().includes(query));
    }
    return [visible,columns];
  }
  select(row,col,extend=false,focus=true){
    if(!extend)this.anchor=[row,col];
    this.end=[row,col];
    const [visible]=this.dimensions();
    const index=visible.indexOf(row),y=(index+1)*this.height,x=this.indexWidth+(col-1)*this.width;
    const [fr,fc]=this.sheet.freeze;
    if(index>=fr&&y<this.element.scrollTop+(fr+1)*this.height)this.element.scrollTop=Math.max(0,y-(fr+1)*this.height);
    else if(y+this.height>this.element.scrollTop+this.element.clientHeight)this.element.scrollTop=y+this.height-this.element.clientHeight;
    if(col>fc&&x<this.element.scrollLeft+fc*this.width+this.indexWidth)this.element.scrollLeft=Math.max(0,x-fc*this.width-this.indexWidth);
    else if(x+this.width>this.element.scrollLeft+this.element.clientWidth)this.element.scrollLeft=x+this.width-this.element.clientWidth;
    if(focus)this.element.focus({preventScroll:true});
    this.draw();this.work.selectionChanged();
  }
  draw(){
    this.stage.replaceChildren();if(!this.sheet)return;
    const [visible,columns]=this.dimensions(),t=this.element.scrollTop,l=this.element.scrollLeft;
    const [fr,fc]=this.sheet.freeze,w=this.width,h=this.height,indexWidth=this.indexWidth;
    this.stage.style.height=((visible.length+1)*h)+'px';this.stage.style.width=(indexWidth+columns*w)+'px';
    const rows=new Set(),cols=new Set();
    for(let row=0;row<Math.min(fr,visible.length);row++)rows.add(row);
    for(let row=Math.max(0,Math.floor(t/h)-1);row<Math.min(visible.length,Math.ceil((t+this.element.clientHeight)/h)+1);row++)rows.add(row);
    for(let col=1;col<=Math.min(fc,columns);col++)cols.add(col);
    for(let col=Math.max(1,Math.floor((l-indexWidth)/w));col<=Math.min(columns,Math.ceil((l+this.element.clientWidth)/w)+1);col++)cols.add(col);
    const selection=this.bounds(),fragment=document.createDocumentFragment();
    const add=(label,x,y,width,height,style,level)=>{
      const node=projectNode('div',label,style);
      Object.assign(node.style,{left:x+'px',top:y+'px',width:width+'px',height:height+'px',zIndex:String(level)});
      fragment.append(node);return node;
    };
    add('',l,t,indexWidth,h,'sheet-header',8);
    for(const col of cols){
      const frozen=col<=fc;
      add(sheetAddress(1,col).slice(0,-1),indexWidth+(col-1)*w+(frozen?l:0),t,w,h,'sheet-header',frozen?7:6);
    }
    const merges=this.sheet.merges.map(sheetRange).filter(Boolean);
    for(const index of rows){
      const row=visible[index],frozen=index<fr,y=(index+1)*h+(frozen?t:0);
      add(row,l,y,indexWidth,h,'sheet-header',frozen?7:6);
      for(const col of cols){
        const overlap=!this.filter?merges.find(box=>row>=box[0]&&row<=box[2]&&col>=box[1]&&col<=box[3]):null;
        if(overlap&&(row!==overlap[0]||col!==overlap[1]))continue;
        const frozenColumn=col<=fc,x=indexWidth+(col-1)*w+(frozenColumn?l:0),address=sheetAddress(row,col);
        const data=this.work.values[address],cell=this.sheet.cells[address];
        const node=add(sheetDisplay(data,cell),x,y,overlap?(overlap[3]-col+1)*w:w,overlap?(overlap[2]-row+1)*h:h,
          'sheet-cell'+(data?.error?' sheet-error':'')+(data?.spill?' sheet-spill':''),frozen||frozenColumn?4:1);
        node.setAttribute('role','gridcell');node.title=address+(data?.validation?' · invalid value':'');
        node.setAttribute('aria-label',address+(data?.value?' '+data.value:''));
        if(row>=selection[0]&&row<=selection[2]&&col>=selection[1]&&col<=selection[3]){
          node.classList.add('selected');node.setAttribute('aria-selected','true');
        }
        if(cell?.bold)node.style.fontWeight='700';
        if(cell?.color)node.style.color=cell.color;
        const marked=this.work.conditional(row,col,data);
        if(marked||cell?.background)node.style.backgroundColor=marked||cell.background;
        node.onpointerdown=event=>{
          event.preventDefault();
          const repeated=this.lastTap?.address===address&&performance.now()-this.lastTap.at<360;
          this.lastTap={address,at:performance.now()};
          this.select(row,col,event.shiftKey);
          if(repeated&&!event.shiftKey){this.lastTap=null;this.work.editFormula();}
        };
      }
    }
    this.stage.append(fragment);
  }
  keys(event){
    const key=event.key,command=event.ctrlKey||event.metaKey;
    const direction={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0],Tab:[0,event.shiftKey?-1:1]};
    if(direction[key]&&!command){
      event.preventDefault();
      const [visible]=this.dimensions(),index=Math.max(0,visible.indexOf(this.end[0]));
      const row=visible[Math.max(0,Math.min(visible.length-1,index+direction[key][0]))];
      this.select(row,Math.max(1,Math.min(702,this.end[1]+direction[key][1])),event.shiftKey&&key!=='Tab');
    }else if(key==='Enter'||key==='F2'){event.preventDefault();this.work.editFormula();}
    else if(key==='Backspace'||key==='Delete'){event.preventDefault();this.work.applyCells(cell=>{delete cell.input;});}
    else if(!command&&!event.altKey&&key.length===1){event.preventDefault();this.work.editFormula(key);}
  }
  copy(event){
    if(event.target!==this.element)return;
    const [r1,c1,r2,c2]=this.bounds();
    if((r2-r1+1)*(c2-c1+1)>10000)return;
    const rows=[];
    for(let row=r1;row<=r2;row++){
      const entries=[];
      for(let col=c1;col<=c2;col++)entries.push(this.sheet.cells[sheetAddress(row,col)]?.input||'');
      rows.push(entries);
    }
    event.preventDefault();
    event.clipboardData.setData('text/plain',rows.map(row=>row.join('\t')).join('\n'));
    try{event.clipboardData.setData('application/x-highhx-sheet',JSON.stringify({origin:[r1,c1],rows}));}catch{}
  }
  paste(event){
    if(event.target!==this.element)return;
    const plain=event.clipboardData.getData('text/plain');
    if(!plain||plain.length>1000000)return;
    let data;
    try{data=JSON.parse(event.clipboardData.getData('application/x-highhx-sheet'));}catch{}
    const rows=data?.rows||plain.replace(/\r\n/g,'\n').split('\n').map(line=>line.split('\t'));
    if(!Array.isArray(rows)||rows.length>10000||rows.reduce((sum,row)=>sum+(Array.isArray(row)?row.length:10001),0)>10000)return;
    const [r,c]=this.anchor;
    event.preventDefault();
    rows.forEach((items,dy)=>items.forEach((entry,dx)=>{
      if(typeof entry!=='string'||r+dy>10000||c+dx>702)return;
      const address=sheetAddress(r+dy,c+dx);
      const translated=data?.origin?.length===2?sheetTranslate(entry,r-Number(data.origin[0]),c-Number(data.origin[1])):entry;
      this.sheet.cells[address]={...this.sheet.cells[address],input:translated.slice(0,8000)};
    }));
    this.work.changed();
  }
}
