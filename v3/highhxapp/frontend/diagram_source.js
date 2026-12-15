/* An inert, local renderer for common Mermaid diagram syntax. */
const diagramNS='http://www.w3.org/2000/svg';
const diagramColor={box:'#f3f5f9',line:'#40506b',text:'#182234',accent:'#3666bd',muted:'#72839a'};
function diagramElement(parent,tag,attrs={},text){
  const node=document.createElementNS(diagramNS,tag);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
  if(text!==undefined)node.textContent=text;
  parent?.append(node);return node;
}
function diagramRoot(width,height,title){
  const root=diagramElement(null,'svg',{width,height,viewBox:'0 0 '+width+' '+height,role:'img',
    'aria-label':title,'font-family':'system-ui,sans-serif','font-size':14});
  diagramElement(root,'title',{},title);
  diagramElement(root,'rect',{width,height,fill:'#fff'});
  const defs=diagramElement(root,'defs'),id='arrow-'+crypto.randomUUID().replaceAll('-','');
  const marker=diagramElement(defs,'marker',{id,markerWidth:10,markerHeight:8,refX:9,refY:4,orient:'auto'});
  diagramElement(marker,'path',{d:'M 0 0 L 10 4 L 0 8 z',fill:diagramColor.line});
  return {root,arrow:'url(#'+id+')'};
}
function diagramLines(source){
  if(typeof source!=='string'||source.length>25000)throw new Error('Diagram source exceeds 25,000 characters.');
  const rows=source.replace(/\r/g,'').split('\n').map((text,index)=>({text:text.trim(),raw:text,line:index+1}))
    .filter(row=>row.text&&!row.text.startsWith('%%')&&!row.text.startsWith('//'));
  if(!rows.length)throw new Error('Enter a diagram declaration on the first line.');
  if(rows.length>400)throw new Error('A diagram is limited to 400 lines.');
  return rows;
}
const diagramError=(row,message)=>{throw new Error('Line '+row.line+' · '+message);};
function diagramGraph(rows,kind,direction='TD'){
  const nodes=new Map(),edges=[],groups=new Map();
  function node(key,label,shape='rect'){
    if(!nodes.has(key))nodes.set(key,{id:key,label:label||key,shape,lines:[]});
    else if(label){nodes.get(key).label=label;nodes.get(key).shape=shape;}
    return nodes.get(key);
  }
  const part=(raw,row,end)=>{
    const value=raw.trim();
    if(value==='[*]')return node(end?'stateEnd':'stateStart','', 'dot');
    const match=value.match(/^([\w-]+)(?:\[([^\]]*)\]|\(([^)]*)\)|\{([^}]*)\})?$/);
    if(!match)diagramError(row,'Invalid node syntax: '+value);
    const title=(match[2]??match[3]??match[4])?.replace(/^"|"$/g,'');
    return node(match[1],title,match[4]!==undefined?'diamond':match[3]!==undefined?'round':'rect');
  };
  if(kind==='mindmap'){
    const last=[];
    rows.forEach(row=>{
      const level=row.raw.match(/^\s*/)[0].replaceAll('\t','    ').length;
      const match=row.text.match(/^([\w-]+)(?:\(\((.*)\)\)|\[(.*)\]|\((.*)\))$/);
      const key=match?.[1]||'topic'+row.line,label=match?.slice(2).find(word=>word!==undefined)||row.text;
      while(last.length&&last.at(-1).level>=level)last.pop();
      node(key,label,'round');
      if(last.length)edges.push({from:last.at(-1).key,to:key,line:true});
      last.push({level,key});
    });
    direction='LR';
  }else{
    let active=null;
    let grouping=null;
    for(const row of rows){
      const text=row.text.replace(/;$/,'');
      let match;
      if(active){
        if(text==='}')active=null;
        else active.lines.push(text);
        continue;
      }
      if(kind==='architecture'&&(match=text.match(/^group\s+([\w-]+)(?:\([^)]*\))?\[([^\]]+)\](?:\s+in\s+[\w-]+)?$/))){
        groups.set(match[1],match[2]);continue;
      }
      if(kind==='architecture'&&(match=text.match(/^(?:service|junction)\s+([\w-]+)(?:\([^)]*\))?(?:\[([^\]]+)\])?(?:\s+in\s+([\w-]+))?$/))){
        const item=node(match[1],match[2]);item.group=match[3];continue;
      }
      if(kind==='architecture'&&(match=text.match(/^([\w-]+):[LRTB]\s*(-+>?|<-+)\s*[LRTB]:([\w-]+)$/))){
        edges.push({from:node(match[1]).id,to:node(match[3]).id,line:!match[2].includes('>')&&!match[2].includes('<'),reverse:match[2].startsWith('<')});
        continue;
      }
      if(kind==='flowchart'&&(match=text.match(/^subgraph\s+([\w-]+)(?:\s*\[([^\]]+)\])?$/))){
        grouping=match[1];groups.set(grouping,match[2]||grouping);continue;
      }
      if(kind==='flowchart'&&text==='end'&&grouping){grouping=null;continue;}
      if(kind==='state'&&(match=text.match(/^state\s+"([^"]+)"\s+as\s+([\w-]+)$/))){
        node(match[2],match[1],'round');continue;
      }
      if((kind==='class'||kind==='er')&&(match=text.match(/^(?:class\s+)?([\w-]+)\s*\{$/))){
        active=node(match[1]);continue;
      }
      if(kind==='class'&&(match=text.match(/^class\s+([\w-]+)$/))){node(match[1]);continue;}
      if(kind==='class'&&(match=text.match(/^([\w-]+)\s*:\s*(.+)$/))){node(match[1]).lines.push(match[2]);continue;}
      if(kind==='er'&&(match=text.match(/^([\w-]+)\s+([|o{}]{1,2})--([|o{}]{1,2})\s+([\w-]+)\s*:\s*(.+)$/))){
        edges.push({from:node(match[1]).id,to:node(match[4]).id,label:match[2]+' '+match[5].replace(/^"|"$/g,'')+' '+match[3],line:true});
        continue;
      }
      if(kind==='class'&&(match=text.match(/^([\w-]+)\s+(<\|--|--\|>|\*--|--\*|o--|--o|<--|-->|\.\.>|--|\.\.)\s+([\w-]+)(?:\s*:\s*(.+))?$/))){
        edges.push({from:node(match[1]).id,to:node(match[3]).id,label:match[4]||'',line:!(/[<>]/.test(match[2])),
          reverse:match[2].startsWith('<'),dash:match[2].includes('.')});
        continue;
      }
      if((kind==='flowchart'||kind==='state')&&(match=text.match(/^(.+?)\s*(-->|---|-\.->)\s*(?:\|([^|]+)\|\s*)?(.+?)(?:\s*:\s*(.+))?$/))){
        const from=part(match[1],row,false),to=part(match[4],row,true);
        if(grouping){from.group=grouping;to.group=grouping;}
        edges.push({from:from.id,to:to.id,label:match[3]||match[5]||'',line:match[2]==='---',dash:match[2]==='-.->'});
        continue;
      }
      if(kind==='flowchart'){
        const item=part(text,row,false);if(grouping)item.group=grouping;continue;
      }
      if(kind==='er'&&/^\w+$/.test(text)){node(text);continue;}
      diagramError(row,'Unsupported '+kind+' statement.');
    }
    if(active)throw new Error('Missing closing brace for '+active.label+'.');
    if(grouping)throw new Error('Missing end for flowchart subgraph.');
  }
  if(!nodes.size)throw new Error('Add at least one node.');
  if(nodes.size>100||edges.length>220)throw new Error('Diagram exceeds the node or connector limit.');
  const horizontal=['LR','RL'].includes(direction),flipped=['RL','BT'].includes(direction);
  const adjacency=new Map([...nodes.keys()].map(key=>[key,[]]));
  const incoming=new Map([...nodes.keys()].map(key=>[key,0]));
  for(const edge of edges){
    if(edge.from===edge.to)continue;
    adjacency.get(edge.from).push(edge.to);incoming.set(edge.to,incoming.get(edge.to)+1);
  }
  const queue=[...incoming].filter(row=>row[1]===0).map(row=>row[0]);
  const levels=new Map(queue.map(key=>[key,0]));
  if(!queue.length){queue.push([...nodes.keys()][0]);levels.set(queue[0],0);}
  for(const key of queue)for(const target of adjacency.get(key)){
    if(!levels.has(target)){levels.set(target,levels.get(key)+1);queue.push(target);}
  }
  const tracks=new Map();
  for(const item of nodes.values()){
    const level=levels.get(item.id)||0;
    if(!tracks.has(level))tracks.set(level,[]);
    tracks.get(level).push(item);
  }
  const maxLayer=Math.max(...tracks.keys()),maxTrack=Math.max(...[...tracks.values()].map(items=>items.length));
  const boxW=horizontal?225:195,boxH=Math.max(72,Math.max(...[...nodes.values()].map(node=>node.lines.length))*19+48);
  const W=(horizontal?maxLayer+1:maxTrack)*(boxW+50)+72,H=(horizontal?maxTrack:maxLayer+1)*(boxH+60)+65;
  if(W>14000||H>14000)throw new Error('Diagram output exceeds the supported dimensions.');
  const {root,arrow}=diagramRoot(W,H,kind+' diagram');
  for(const [level,items] of tracks){
    items.forEach((item,index)=>{
      const pos=flipped?maxLayer-level:level;
      item.x=36+(horizontal?pos:index+(maxTrack-items.length)/2)*(boxW+50);
      item.y=32+(horizontal?index+(maxTrack-items.length)/2:pos)*(boxH+60);
      item.w=boxW;item.h=boxH;
    });
  }
  for(const [key,label] of groups){
    const items=[...nodes.values()].filter(item=>item.group===key);
    if(!items.length)continue;
    const x=Math.min(...items.map(item=>item.x))-12,y=Math.min(...items.map(item=>item.y))-22;
    const right=Math.max(...items.map(item=>item.x+item.w))+12;
    const end=Math.max(...items.map(item=>item.y+item.h))+15;
    diagramElement(root,'rect',{x,y,width:right-x,height:end-y,rx:8,fill:'#f6f8fc',stroke:'#acb9d2','stroke-dasharray':'5 4'});
    diagramElement(root,'text',{x:x+7,y:y+15,fill:diagramColor.muted},label);
  }
  for(const edge of edges){
    const first=nodes.get(edge.reverse?edge.to:edge.from),second=nodes.get(edge.reverse?edge.from:edge.to);
    const toward=horizontal?second.x>=first.x:second.y>=first.y;
    const x1=first.x+(horizontal?toward?boxW:0:boxW/2),x2=second.x+(horizontal?toward?0:boxW:boxW/2);
    const y1=first.y+(horizontal?boxH/2:toward?boxH:0),y2=second.y+(horizontal?boxH/2:toward?0:boxH);
    const bend=horizontal?'C '+((x1+x2)/2)+' '+y1+' '+((x1+x2)/2)+' '+y2:'C '+x1+' '+((y1+y2)/2)+' '+x2+' '+((y1+y2)/2);
    const attrs={d:'M '+x1+' '+y1+' '+bend+' '+x2+' '+y2,fill:'none',stroke:diagramColor.line,'stroke-width':1.5};
    if(!edge.line)attrs['marker-end']=arrow;
    if(edge.dash)attrs['stroke-dasharray']='5 3';
    diagramElement(root,'path',attrs);
    if(edge.label)diagramElement(root,'text',{x:(x1+x2)/2,y:(y1+y2)/2-6,'text-anchor':'middle',fill:diagramColor.text,
      stroke:'#fff','stroke-width':4,'paint-order':'stroke'},edge.label.slice(0,80));
  }
  for(const item of nodes.values()){
    const {x,y,w,h}=item,attrs={fill:diagramColor.box,stroke:diagramColor.line,'stroke-width':1.5};
    if(item.shape==='diamond')diagramElement(root,'polygon',{...attrs,points:[x+w/2+','+y,x+w+','+(y+h/2),x+w/2+','+(y+h),x+','+(y+h/2)].join(' ')});
    else if(item.shape==='dot')diagramElement(root,'circle',{cx:x+w/2,cy:y+h/2,r:12,fill:diagramColor.line});
    else diagramElement(root,'rect',{...attrs,x,y,width:w,height:h,rx:item.shape==='round'?18:5});
    if(item.shape==='dot')continue;
    diagramElement(root,'text',{x:x+w/2,y:y+(item.lines.length?24:h/2+5),'text-anchor':'middle','font-weight':650,fill:diagramColor.text},item.label.slice(0,33));
    if(item.lines.length){
      diagramElement(root,'line',{x1:x,y1:y+32,x2:x+w,y2:y+32,stroke:diagramColor.line});
      item.lines.forEach((line,index)=>diagramElement(root,'text',{x:x+8,y:y+49+index*19,fill:diagramColor.text,'font-size':12},line.slice(0,31)));
    }
  }
  return root;
}

function diagramSequence(rows){
  const people=new Map(),items=[];
  const add=(id,label)=>{if(!people.has(id)||label)people.set(id,label||id);};
  for(const row of rows){
    let match;
    if((match=row.text.match(/^(participant|actor)\s+([\w-]+)(?:\s+as\s+(.+))?$/))){
      add(match[2],match[3]);continue;
    }
    if((match=row.text.match(/^([\w-]+)\s*(-{1,2}(?:>>?|X|\)))\s*[+-]?([\w-]+)\s*:\s*(.+)$/i))){
      add(match[1]);add(match[3]);items.push({from:match[1],to:match[3],body:match[4],dotted:match[2].startsWith('--')});
      continue;
    }
    if((match=row.text.match(/^Note\s+(?:over|left of|right of)\s+([\w-]+)(?:\s*,\s*([\w-]+))?\s*:\s*(.+)$/i))){
      add(match[1]);if(match[2])add(match[2]);items.push({from:match[1],to:match[2]||match[1],body:match[3],note:true});
      continue;
    }
    diagramError(row,'Use participant, message, or Note syntax.');
  }
  if(!people.size||people.size>25)throw new Error('Use 1–25 participants in this local sequence renderer.');
  const w=people.size*180+80,h=Math.max(175,items.length*48+120),{root,arrow}=diagramRoot(w,h,'Sequence diagram');
  const ids=new Map([...people.keys()].map((key,index)=>[key,124+index*180]));
  for(const [id,name] of people){
    const x=ids.get(id);
    diagramElement(root,'rect',{x:x-72,y:20,width:144,height:44,rx:5,fill:diagramColor.box,stroke:diagramColor.line});
    diagramElement(root,'text',{x,y:48,'text-anchor':'middle',fill:diagramColor.text,'font-weight':650},name.slice(0,23));
    diagramElement(root,'line',{x1:x,y1:64,x2:x,y2:h-35,stroke:diagramColor.muted,'stroke-dasharray':'5 4'});
  }
  items.forEach((item,index)=>{
    const a=ids.get(item.from),b=ids.get(item.to),y=95+index*48;
    if(item.note){
      diagramElement(root,'rect',{x:Math.min(a,b)-43,y:y-16,width:Math.max(100,Math.abs(a-b)+86),height:31,
        fill:'#fff1c2',stroke:'#ad9255',rx:4});
    }else{
      const path=a===b?'M '+a+' '+y+' h 55 v 17 h -55':'M '+a+' '+y+' H '+b;
      const attributes={d:path,stroke:diagramColor.line,'stroke-width':1.4,'marker-end':arrow,fill:'none'};
      if(item.dotted)attributes['stroke-dasharray']='5 4';
      diagramElement(root,'path',attributes);
    }
    diagramElement(root,'text',{x:item.note?(a+b)/2:a===b?a+33:(a+b)/2,y:y+(item.note?4:-7),
      'text-anchor':'middle',fill:diagramColor.text},item.body.slice(0,64));
  });
  return root;
}
function diagramGantt(rows){
  const tasks=[],ids=new Map(),d=86400000;
  let title='Gantt schedule',section='';
  const date=text=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(text))return null;
    const stamp=Date.parse(text+'T00:00:00Z');
    return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===text?stamp:null;
  };
  for(const row of rows){
    if(row.text.startsWith('title ')){title=row.text.slice(6);continue;}
    if(row.text==='dateFormat YYYY-MM-DD')continue;
    if(row.text.startsWith('section ')){section=row.text.slice(8);continue;}
    const entry=row.text.match(/^([^:]+):\s*(.+)$/);
    if(!entry)diagramError(row,'Use a task label followed by dates or a duration.');
    const args=entry[2].split(',').map(value=>value.trim());
    const flags=[];
    while(['done','active','crit','milestone'].includes(args[0]))flags.push(args.shift());
    let id=null;
    if(args.length===3)id=args.shift();
    if(args.length!==2)diagramError(row,'Provide optional ID, start, and end or duration.');
    const from=args[0].startsWith('after ')?ids.get(args[0].slice(6)):null;
    const start=from?.end??date(args[0]);
    if(start===null)diagramError(row,'Use YYYY-MM-DD or after an earlier task ID.');
    const duration=args[1].match(/^(\d+)([dw])$/);
    const end=duration?start+Number(duration[1])*(duration[2]==='w'?7:1)*d:date(args[1]);
    if(end===null||end<start||end-start>3660*d)diagramError(row,'Choose a valid end date or duration.');
    const item={label:entry[1],section,start,end,flags};
    if(id){if(ids.has(id))diagramError(row,'Duplicate task ID.');ids.set(id,item);}
    tasks.push(item);
  }
  if(!tasks.length)throw new Error('Add at least one scheduled task.');
  const start=Math.min(...tasks.map(row=>row.start)),end=Math.max(...tasks.map(row=>row.end)),span=Math.max(d,end-start);
  const w=940,h=tasks.length*30+84,x=stamp=>250+650*(stamp-start)/span;
  const {root}=diagramRoot(w,h,title);
  diagramElement(root,'text',{x:18,y:28,'font-size':20,'font-weight':700,fill:diagramColor.text},title);
  const marks=Math.min(8,Math.max(2,Math.round(span/d)+1));
  for(let i=0;i<marks;i++){
    const day=start+span*i/(marks-1),left=x(day);
    diagramElement(root,'line',{x1:left,y1:52,x2:left,y2:h-14,stroke:'#d0d7e4'});
    diagramElement(root,'text',{x:left,y:48,'font-size':10,'text-anchor':'middle',fill:diagramColor.muted},new Date(day).toISOString().slice(0,10));
  }
  tasks.forEach((task,index)=>{
    const y=63+index*30,color=task.flags.includes('crit')?'#c2645d':task.flags.includes('done')?'#68a781':diagramColor.accent;
    diagramElement(root,'text',{x:18,y:y+13,fill:diagramColor.text},(task.section?task.section+' / ':'').concat(task.label).slice(0,29));
    if(task.flags.includes('milestone')){
      const at=x(task.start);
      diagramElement(root,'polygon',{points:[at+','+y,(at+8)+','+(y+8),at+','+(y+16),(at-8)+','+(y+8)].join(' '),fill:color});
    }else diagramElement(root,'rect',{x:x(task.start),y,width:Math.max(3,x(task.end)-x(task.start)),height:16,rx:3,fill:color});
  });
  return root;
}
function renderLocalDiagram(source){
  const [first,...rows]=diagramLines(source);
  const flow=first.text.match(/^(?:flowchart|graph)\s+(TD|TB|BT|LR|RL)\s*;?$/);
  if(flow)return diagramGraph(rows,'flowchart',flow[1]);
  if(first.text==='sequenceDiagram')return diagramSequence(rows);
  if(first.text==='gantt')return diagramGantt(rows);
  const kinds={'stateDiagram':'state','stateDiagram-v2':'state','classDiagram':'class',
    'erDiagram':'er','architecture-beta':'architecture','mindmap':'mindmap'};
  if(Object.hasOwn(kinds,first.text))return diagramGraph(rows,kinds[first.text]);
  diagramError(first,'Supported declarations: flowchart, sequenceDiagram, classDiagram, stateDiagram-v2, erDiagram, architecture-beta, gantt, mindmap.');
}
