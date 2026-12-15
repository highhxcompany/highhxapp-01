/* Calculation documents keep expressions locally and reevaluate from top to bottom. */
const CALC_UNITS={
  mm:['length',.001],cm:['length',.01],m:['length',1],km:['length',1000],in:['length',.0254],
  ft:['length',.3048],yd:['length',.9144],mi:['length',1609.344],
  mg:['mass',.000001],g:['mass',.001],kg:['mass',1],oz:['mass',.028349523125],lb:['mass',.45359237],
  ms:['time',.001],s:['time',1],min:['time',60],h:['time',3600],days:['time',86400],
  ml:['volume',.001],l:['volume',1],gal:['volume',3.785411784]
};

function calculationPhrase(expression,variables,angles){
  const number=text=>calculateExpression(text,angles,variables);
  const fx=expression.match(/^(.+?)\s+([A-Z]{3})\s+(?:to|in)\s+([A-Z]{3})$/);
  if(fx){
    const [,amount,from,to]=fx;
    const quote=variables.get(from+'/'+to);
    if(quote)return [number(amount)*quote.rate,' '+to+' · offline user rate '+quote.date];
    if(!CALC_UNITS[from.toLowerCase()])throw Error('Define a dated offline rate first, e.g. rate USD INR 83.5 2025-01-01.');
  }
  const finance=expression.match(/^(loan|compound|interest) (.+?) at (.+?)% for (\d+) (months?|years?)$/i);
  if(finance){
    const principal=number(finance[2]),annual=number(finance[3])/100;
    const months=Number(finance[4])*(/^y/i.test(finance[5])?12:1);
    if(principal<0||annual<0||!Number.isSafeInteger(months)||months<1)throw Error('Use a nonnegative principal and APR and a positive term.');
    const rate=annual/12;
    switch(finance[1].toLowerCase()){
      case 'interest':return [principal*annual*months/12,' simple interest'];
      case 'compound':return [principal*(1+rate)**months,' balance'];
      case 'loan':return [rate?principal*rate/-Math.expm1(-months*Math.log1p(rate)):principal/months,' / month'];
    }
  }
  const tax=expression.match(/^(.+?) (?:plus|with) (.+?)% tax$/i);
  if(tax)return [number(tax[1])*(1+number(tax[2])/100),''];
  const margin=expression.match(/^margin on (.+?) cost (.+)$/i);
  if(margin){
    const sales=number(margin[1]);
    if(sales<=0)throw Error('Revenue must be positive.');
    return [100*(sales-number(margin[2]))/sales,'%'];
  }
  const date=text=>{
    const ms=Date.parse(text+'T00:00:00Z');
    if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==text)throw Error('Use a real date in YYYY-MM-DD format.');
    return ms/86400000;
  };
  const shift=expression.match(/^(today|tomorrow|yesterday|\d{4}-\d\d-\d\d)\s*(plus|minus|[+-])\s*(\d{1,5})\s*(days?|weeks?|months?|years?)$/i);
  if(shift){
    const [,base,sign,count,unit]=shift.map(v=>v.toLowerCase());
    const now=new Date();
    const value=/^\d/.test(base)?date(base):Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000+({today:0,tomorrow:1,yesterday:-1})[base];
    const delta=(sign==='minus'||sign==='-'?-1:1)*Number(count);
    const d=new Date(value*86400000);
    if(/^(month|year)/.test(unit)){
      const original=d.getUTCDate();
      d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+delta*(unit.startsWith('y')?12:1));
      const last=new Date(d);last.setUTCMonth(last.getUTCMonth()+1,0);
      d.setUTCDate(Math.min(original,last.getUTCDate()));
    }else d.setUTCDate(d.getUTCDate()+delta*(unit.startsWith('w')?7:1));
    if(d.getUTCFullYear()<1||d.getUTCFullYear()>9999)throw Error('Date outside supported range.');
    return [d.getTime()/86400000,'',d.toISOString().slice(0,10)];
  }
  const clock=expression.match(/^(\d{1,2}):(\d\d) (plus|minus|[+-]) (\d{1,6}) (hours?|minutes?)$/i);
  if(clock){
    if(+clock[1]>23||+clock[2]>59)throw Error('Use a 24-hour clock.');
    const total=+clock[1]*60+Number(clock[2])+(/minus|-/i.test(clock[3])?-1:1)*Number(clock[4])*(/^h/i.test(clock[5])?60:1);
    const minutes=((total%1440)+1440)%1440,days=Math.floor(total/1440);
    return [minutes,'',[Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':')+(days?' ('+(days>0?'+':'')+days+' d)':'')];
  }
  const base=expression.match(/^(.+?) (?:as|to|in) (binary|hex|octal|decimal)$/i);
  const complement=expression.match(/^not (.+)$/i);
  if(base||complement){
    const n=number((base||complement)[1]);
    if(!Number.isInteger(n)||n<0||n>0xffffffff)throw Error('Use unsigned 32-bit integers.');
    if(complement)return [(~n)>>>0,''];
    const [prefix,radix]=({binary:['0b',2],hex:['0x',16],octal:['0o',8],decimal:['',10]})[base[2].toLowerCase()];
    return [n,'',prefix+n.toString(radix)];
  }
  const discount=expression.match(/^(.+?) (?:increased by|decreased by|with) (.+?)%\s*(discount)?$/i);
  if(discount)return [number(discount[1])*(1+(/decreased by|discount/i.test(discount[0])?-1:1)*number(discount[2])/100),''];
  const roi=expression.match(/^return on (.+?) from (.+)$/i);
  if(roi){
    const invested=number(roi[1]);if(invested<=0)throw Error('Investment must be positive.');
    return [100*(number(roi[2])-invested)/invested,'%'];
  }
  const dates=expression.match(/^days from (\d{4}-\d\d-\d\d) to (\d{4}-\d\d-\d\d)$/i);
  if(dates)return [date(dates[2])-date(dates[1]),' days'];
  const time=expression.match(/^(\d\d?):(\d\d) to (\d\d?):(\d\d)$/);
  if(time){
    const [h,m,end,min]=time.slice(1).map(Number);
    if(Math.max(h,end)>23||Math.max(m,min)>59)throw Error('Use a 24-hour clock.');
    return [((end-h)*60+min-m+1440)%1440,' min'];
  }
  const bits=expression.match(/^(.+?) (and|or|xor|shl|shr) (.+)$/i);
  if(bits){
    const a=number(bits[1]),b=number(bits[3]),op=bits[2].toLowerCase();
    if(![a,b].every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff)||(op.startsWith('sh')&&b>31))
      throw Error('Use unsigned 32-bit integers and shifts of 0–31.');
    return [({and:a&b,or:a|b,xor:a^b,shl:a<<b,shr:a>>>b})[op]>>>0,''];
  }
}

function evaluateCalculationLine(source,variables,angles){
  if(source.length>500)throw Error('Use at most 500 characters per line.');
  source=source.replace(/^(?:what is|calculate|how much is)\s+/i,'').replace(/\?$/,'').trim();
  const quote=source.match(/^rate ([A-Z]{3}) ([A-Z]{3}) (\d+(?:\.\d+)?) (\d{4}-\d\d-\d\d)(?:T([01]\d|2[0-3]):([0-5]\d)Z)?$/);
  if(quote){
    const [,from,to,text,date]=quote,rate=Number(text);
    const day=new Date(date+'T00:00:00Z');
    if(from===to||!Number.isFinite(rate)||rate<=0||!Number.isFinite(1/rate)||
       !Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==date)throw Error('Invalid pair, rate or date.');
    const stamp=date+'T'+(quote[5]||'00')+':'+(quote[6]||'00')+'Z';
    variables.set(from+'/'+to,{rate,date:stamp});
    variables.set(to+'/'+from,{rate:1/rate,date:stamp});
    return 'Offline user rate · '+stamp;
  }
  const assignment=source.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
  const name=assignment?.[1].toLowerCase();
  if(['ans','pi','e'].includes(name))throw new Error('This name is reserved.');
  let expression=assignment?assignment[2]:source;
  const unitMatch=expression.match(/^(.*?)\s+([a-z]+)\s+(?:to|in)\s+([a-z]+)$/i);
  let unit='',result;
  const phrase=calculationPhrase(expression,variables,angles);
  if(phrase)[result,unit]=phrase;
  else if(unitMatch){
    const [,value,from,to]=unitMatch;
    const start=CALC_UNITS[from.toLowerCase()],end=CALC_UNITS[to.toLowerCase()];
    if(!Array.isArray(start)||!Array.isArray(end)||start[0]!==end[0])throw new Error('Choose compatible units.');
    result=calculateExpression(value,angles,variables)*start[1]/end[1];unit=' '+to.toLowerCase();
  }else{
    expression=expression.replace(/\bmultiplied by\b/gi,'*').replace(/\bdivided by\b/gi,'/')
      .replace(/\bplus\b/gi,'+').replace(/\bminus\b/gi,'-')
      .replace(/\b(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\b/gi,'($1/100)*')
      .replace(/\b(\d+(?:\.\d+)?)\s+percent\b/gi,'($1/100)');
    result=calculateExpression(expression,angles,variables);
  }
  if(!Number.isFinite(result))throw new Error('Result is outside the supported range.');
  if(name)variables.set(name,result);
  variables.set('ans',result);
  return phrase?.[2]??(Number(result.toPrecision(14))+unit);
}

function openCalculationWorkspace(){
  if($('#calculation-workspace'))return;
  const {panel,body}=WorkspaceSupport.dialog('calculation-workspace','Calculation documents');
  const key='calculation-documents';
  let documents=store.get(key,[]);
  let draft=store.get('calculation-draft',{title:'',source:'',angles:'deg'});
  const picker=highhElement('select',{attrs:{'aria-label':'Calculation document'}});
  const title=highhElement('input',{attrs:{'aria-label':'Document title',placeholder:'Untitled calculation',maxlength:100}});
  const source=highhElement('textarea',{attrs:{rows:12,'aria-label':'Calculations',maxlength:20000,spellcheck:false}});
  const angles=highhElement('select',{attrs:{'aria-label':'Angle units'}});
  angles.add(new Option('Degrees','deg'));angles.add(new Option('Radians','rad'));
  const status=highhElement('p',{attrs:{role:'status'}});
  const output=highhElement('ol',{className:'hh-calc-results',attrs:{'aria-label':'Calculation results'}});
  let timer,results=[];
  const refresh=()=>{
    picker.replaceChildren(new Option('New document',''),...documents.map(item=>new Option(item.title,item.id)));
    picker.value=draft.id||'';
  };
  const evaluate=()=>{
    const vars=new Map();results=[];
    source.value.split('\n').forEach((line,index)=>{
      if(!line.trim()||line.trimStart().startsWith('#'))return;
      try{results.push({index,line,value:evaluateCalculationLine(line.trim(),vars,angles.value)});}
      catch(error){results.push({index,line,value:error.message,error:true});}
    });
    output.replaceChildren(...results.map(row=>highhElement('li',{className:row.error?'hh-calc-error':'',children:[
      highhElement('span',{text:(row.index+1)+' · '+row.line}),highhElement('strong',{text:row.value})]})));
  };
  const history=highhElement('details'),historyKey='calc-history';
  function renderHistory(){
    history.replaceChildren(highhElement('summary',{text:'Recent calculations'}));
    for(const entry of store.get(historyKey,[])){
      history.append(highhButton(entry.line+' = '+entry.value+' · '+new Date(entry.at).toLocaleString(),()=>{
        if(source.value.length+entry.line.length-source.selectionEnd+source.selectionStart>source.maxLength){
          status.textContent='This edit would exceed 20,000 characters.';return;
        }
        source.setRangeText(entry.line,source.selectionStart,source.selectionEnd,'end');persist();evaluate();source.focus();
      }));
    }
    history.append(highhButton('Clear history',async()=>{
      if(await confirmBox('Clear local calculation history?','Clear',true)){store.set(historyKey,[]);renderHistory();}
    }));
  }
  const remember=()=>{
    evaluate();
    const previous=store.get(historyKey,[]),now=Date.now();
    const next=results.filter(r=>!r.error).map(({line,value})=>({line,value,at:now})).reverse();
    const seen=new Set();
    store.set(historyKey,[...next,...previous].filter(r=>!seen.has(r.line)&&seen.add(r.line)).slice(0,50));
    renderHistory();
  };
  source.onchange=remember;renderHistory();
  const persist=()=>{
    draft={...draft,title:title.value,source:source.value,angles:angles.value};
    try{store.setRequired('calculation-draft',draft);}
    catch{status.textContent='Local draft storage failed. Export before closing.';}
  };
  const fill=()=>{
    title.value=draft.title;source.value=draft.source;angles.value=draft.angles;
    refresh();evaluate();persist();
  };
  picker.onchange=async()=>{
    const selected=documents.find(item=>item.id===picker.value);
    const current=documents.find(item=>item.id===draft.id);
    const changed=current?['title','source','angles'].some(key=>draft[key]!==current[key]):draft.source||draft.title;
    if(changed){
      picker.value=draft.id||'';
      if(!await confirmBox('Discard the current unsaved edits and switch calculations?','Discard edits',true))return;
    }
    clearTimeout(timer);status.textContent='';
    draft=selected?{...selected}:{title:'',source:'',angles:'deg'};
    fill();
  };
  source.oninput=()=>{persist();clearTimeout(timer);timer=setTimeout(evaluate,100);};
  title.oninput=persist;angles.onchange=()=>{persist();evaluate();};
  const save=highhButton('Save document',()=>{
    if(!title.value.trim()){status.textContent='Enter a title before saving.';title.focus();return;}
    if(!draft.id&&documents.length>=30){status.textContent='Delete an unused document before saving another.';return;}
    persist();
    const saved={...draft,id:draft.id||crypto.randomUUID(),title:draft.title.trim()};
    const next=[...documents.filter(item=>item.id!==saved.id),saved];
    try{store.setRequired(key,next);}
    catch(error){status.textContent='Unable to save: '+error.message;return;}
    documents=next;draft=saved;
    store.set('calculation-draft',draft);refresh();status.textContent='Saved '+draft.title+'.';
  });
  const remove=highhButton('Delete saved document',async()=>{
    if(!draft.id){status.textContent='Choose a saved document to delete.';return;}
    if(!await confirmBox('Delete this saved calculation document?','Delete',true))return;
    const next=documents.filter(item=>item.id!==draft.id);
    try{store.setRequired(key,next);}
    catch(error){status.textContent='Unable to delete: '+error.message;return;}
    documents=next;draft={title:'',source:'',angles:'deg'};fill();status.textContent='Document deleted.';
  });
  const exportButton=highhButton('Export calculations',()=>{
    evaluate();
    const text=results.map(row=>row.line+' = '+row.value).join('\n');
    workspaceDownload(text,'highhx-calculations.txt');
  });
  body.append(history,highhElement('div',{className:'project-toolbar',children:[picker,title,angles,save,remove,exportButton]}),
    highhElement('p',{text:'Use variables such as subtotal = 145, references such as ans, and conversions such as 3 km to mi.'}),
    highhElement('details',{children:[highhElement('summary',{text:'Calculation examples'}),
      highhElement('pre',{text:['today plus 3 days','23:45 plus 30 minutes','255 as hex','return on 200 from 250','what is 400 with 15% discount?', 'loan 12000 at 6% for 3 years','compound 500 at 5% for 24 months',
        'interest 500 at 5% for 2 years','subtotal plus 18% tax','margin on 250 cost 150',
        'days from 2028-02-28 to 2028-03-01','23:45 to 01:00','0xff xor 0b1010','rate USD INR 83.5 2025-01-01','10 USD to INR'].join('\n')}),
      highhElement('p',{text:'Loans use equal monthly payments. Compound balances use monthly compounding. Rates are annual. Clock ranges cross midnight when needed. Margin results use percentage points. Enter your own dated currency rates. Append T14:30Z for a UTC timestamp. Dates alone refer to midnight UTC. The example is illustrative and no live prices are retrieved.'})]}),
    highhElement('div',{className:'hh-calc-split' ,children:[source,output]}),status);
  const close=panel.close;
  panel.close=()=>{clearTimeout(timer);close();};
  fill();source.focus();
}
