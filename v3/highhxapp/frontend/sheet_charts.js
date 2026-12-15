function workbookChart(canvas,chart,values){
  const range=sheetRange(chart.range);
  if(!range)return;
  const [r1,c1,r2,c2]=range;
  const rows=[];
  for(let row=r1+1;row<=Math.min(r2,r1+180);row++){
    const valuesForRow=[];
    for(let col=c1+1;col<=Math.min(c2,c1+6);col++){
      const record=values[sheetAddress(row,col)];
      valuesForRow.push(record?.numeric&&!record.error?Number(record.value):null);
    }
    if(valuesForRow.some(value=>Number.isFinite(value)))rows.push({label:values[sheetAddress(row,c1)]?.value||String(row),values:valuesForRow});
  }
  const caption=canvas.nextElementSibling?.classList.contains('sheet-chart-caption')?canvas.nextElementSibling:projectNode('p',null,'sheet-chart-caption');
  if(!caption.isConnected&&canvas.parentNode)canvas.after(caption);
  caption.setAttribute('aria-live','polite');
  canvas.tabIndex=0;
  let active=-1;
  const announce=index=>{
    if(!rows.length)return;
    active=Math.max(0,Math.min(rows.length-1,index));
    caption.textContent=rows[active].label+' · '+rows[active].values.map(value=>value===null?'—':String(value)).join(' · ');
  };
  canvas.onpointermove=event=>{
    const box=canvas.getBoundingClientRect();
    const x=(event.clientX-box.left)/Math.max(1,box.width);
    announce(Math.floor(x*rows.length));
  };
  canvas.onkeydown=event=>{
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      event.preventDefault();event.stopPropagation();announce(active+(event.key==='ArrowRight'?1:-1));
    }
  };
  const ctx=canvas.getContext('2d'),css=getComputedStyle(canvas);
  const fg=css.getPropertyValue('--text').trim()||'#222',panel=css.getPropertyValue('--panel').trim()||'#fff';
  const palette=['#d98c32','#528abc','#5ab198','#bd78b4','#b35e6c','#8775bc'];
  const W=canvas.width,H=canvas.height,L=68,R=W-20,T=25,B=H-65;
  ctx.clearRect(0,0,W,H);ctx.fillStyle=panel;ctx.fillRect(0,0,W,H);
  ctx.fillStyle=fg;ctx.font='14px system-ui';
  if(!rows.length){ctx.fillText('Choose a range with headings, a label column and numeric values.',L,T);return;}
  if(chart.type==='pie'){
    const positives=rows.filter(row=>row.values[0]>0);
    const total=positives.reduce((sum,row)=>sum+row.values[0],0);
    if(!total){ctx.fillText('A pie chart requires positive values.',L,T);return;}
    let angle=-Math.PI/2;
    positives.forEach((row,index)=>{
      const next=angle+2*Math.PI*row.values[0]/total;
      ctx.beginPath();ctx.moveTo(145,H/2);ctx.arc(145,H/2,105,angle,next);ctx.closePath();
      ctx.fillStyle=palette[index%palette.length];ctx.fill();angle=next;
      if(index<12){ctx.fillRect(280,26+index*20,10,10);ctx.fillStyle=fg;
        ctx.fillText(String(row.label).slice(0,24)+' · '+row.values[0],298,36+index*20);}
    });
    return;
  }
  const all=rows.flatMap(row=>row.values.filter(value=>Number.isFinite(value)));
  const minimum=Math.min(0,...all), maximum=Math.max(0,...all), span=maximum-minimum||1;
  const y=value=>B-(value-minimum)*(B-T)/span;
  const x=index=>L+(R-L)*(index+.5)/rows.length;
  ctx.strokeStyle=fg;ctx.globalAlpha=.45;ctx.beginPath();ctx.moveTo(L,T);ctx.lineTo(L,B);ctx.lineTo(R,B);ctx.stroke();ctx.globalAlpha=1;
  ctx.fillText(String(maximum),4,T+5);ctx.fillText(String(minimum),4,B+6);
  const series=rows[0].values.length;
  const scatterInputs=rows.map(row=>Number(row.label)).filter(Number.isFinite);
  const xmin=Math.min(...scatterInputs),xmax=Math.max(...scatterInputs),xspan=xmax-xmin||1;
  for(let column=0;column<series;column++){
    ctx.fillStyle=ctx.strokeStyle=palette[column%palette.length];
    const points=[];
    rows.forEach((row,index)=>{
      const value=row.values[column];
      if(!Number.isFinite(value))return;
      if(chart.type==='bar'){
        const width=Math.max(1,(R-L)/rows.length/(series+1));const left=x(index)+(column-series/2)*width;
        ctx.fillRect(left,Math.min(y(value),y(0)),width,Math.max(1,Math.abs(y(value)-y(0))));
      }else if(chart.type==='scatter'){
        const input=Number(row.label);if(!Number.isFinite(input))return;
        ctx.beginPath();ctx.arc(L+(R-L)*(input-xmin)/xspan,y(value),3.5,0,Math.PI*2);ctx.fill();
      }else points.push([x(index),y(value)]);
    });
    if(points.length){
      ctx.beginPath();ctx.moveTo(...points[0]);points.slice(1).forEach(point=>ctx.lineTo(...point));
      ctx.lineWidth=2;ctx.stroke();
      if(chart.type==='area'){
        ctx.lineTo(points.at(-1)[0],y(0));ctx.lineTo(points[0][0],y(0));ctx.closePath();
        ctx.globalAlpha=.22;ctx.fill();ctx.globalAlpha=1;
      }
    }
    const label=values[sheetAddress(r1,c1+column+1)]?.value||'Series '+(column+1);
    ctx.fillRect(L+column*85,H-16,7,7);ctx.fillStyle=fg;
    ctx.fillText(label.slice(0,10),L+11+column*85,H-9);
  }
  ctx.fillStyle=fg;ctx.textAlign='center';
  rows.forEach((row,index)=>{
    if(index%Math.max(1,Math.ceil(rows.length/8))===0)ctx.fillText(String(row.label).slice(0,12),x(index),B+17);
  });
  ctx.textAlign='left';
}

class SheetTools{
  constructor(work){this.work=work;this.forms=new ProjectEditor(work);}
  get sheet(){return this.work.sheet;}
  format(){
    const setup=this.forms.form('sheet-format','Format selected cells',`
      <label>Number format <select name="format"><option>general</option><option>number</option><option>integer</option>
      <option>percent</option><option>currency</option><option>date</option><option>text</option></select></label>
      <label><input name="bold" type="checkbox"> Bold</label>
      <label>Text color <input name="color" type="color" value="#232323"></label>
      <label>Background <input name="background" type="color" value="#ffffff"></label>
      <label><input name="colors" type="checkbox"> Apply these colors</label>`);
    const prior=this.sheet.cells[sheetAddress(...this.work.grid.anchor)]||{};
    const fields=setup.form.elements;
    fields.format.value=prior.format||'general';fields.bold.checked=Boolean(prior.bold);
    fields.color.value=prior.color||'#232323';fields.background.value=prior.background||'#ffffff';
    this.forms.submit(setup,data=>this.work.applyCells(cell=>{
      cell.format=data.get('format');cell.bold=data.has('bold');
      if(data.has('colors')){cell.color=data.get('color');cell.background=data.get('background');}
    }));
  }
  validation(){
    const setup=this.forms.form('sheet-validation','Validate selected cells',`
      <label>Rule <select name="kind"><option value="">No validation</option>
      <option value="number">Number range</option><option value="list">List of values</option><option value="date">ISO calendar date</option></select></label>
      <label>Minimum <input name="lower"></label><label>Maximum <input name="upper"></label>
      <label>List values, one per line <textarea name="values"></textarea></label>`);
    const fields=setup.form.elements, prior=this.sheet.cells[sheetAddress(...this.work.grid.anchor)]?.validation;
    if(prior){fields.kind.value=prior.type;fields.lower.value=prior.lower||'';fields.upper.value=prior.upper||'';fields.namedItem('values').value=(prior.values||[]).join('\n');}
    this.forms.submit(setup,data=>this.work.applyCells(cell=>{
      const type=data.get('kind');
      if(!type)delete cell.validation;
      else cell.validation={type,...(type==='number'?{lower:data.get('lower'),upper:data.get('upper')}
        :type==='list'?{values:data.get('values').split('\n').map(item=>item.trim()).filter(Boolean)}:{})};
    }));
  }
  rules(){
    const setup=this.forms.form('sheet-rules','Conditional formatting',`
      <label>Range <input name="range" required></label>
      <label>Condition <select name="op"><option>=</option><option>&gt;</option><option>&lt;</option><option>&gt;=</option>
      <option>&lt;=</option><option>&lt;&gt;</option><option>contains</option></select></label>
      <label>Value <input name="value" maxlength="300"></label>
      <label>Background <input name="color" type="color" value="#ffe69a"></label>`,'Add rule');
    const list=projectNode('div',null,'canvas-list');setup.form.prepend(list);
    const render=()=>{
      list.replaceChildren();
      this.sheet.rules.forEach((rule,index)=>{
        const row=projectNode('div',null,'project-toolbar');
        row.append(projectNode('span',rule.range+' '+rule.op+' '+rule.value),
          projectButton('Remove',()=>{this.sheet.rules.splice(index,1);this.work.changed();render();}));
        list.append(row);
      });
    };
    render();
    setup.form.elements.range.value=this.work.grid.reference();
    this.forms.submit(setup,async data=>{
      const rule=Object.fromEntries(data);if(!sheetRange(rule.range))throw new Error('Enter a valid cell range.');
      this.sheet.rules.push(rule);this.work.changed();
    });
  }
  freeze(){
    const setup=this.forms.form('sheet-freeze','Freeze rows and columns',`
      <label>Top rows <input name="rows" type="number" min="0" max="12" required></label>
      <label>Left columns <input name="columns" type="number" min="0" max="12" required></label>`);
    setup.form.elements.rows.value=this.sheet.freeze[0];setup.form.elements.columns.value=this.sheet.freeze[1];
    this.forms.submit(setup,async data=>{this.sheet.freeze=[Number(data.get('rows')),Number(data.get('columns'))];this.work.changed();});
  }
  sort(descending){
    const [r1,c1,r2,c2]=this.work.grid.bounds();
    if(r1===r2)return toast('Select at least two rows to sort.');
    if((r2-r1+1)*(c2-c1+1)>10000)return toast('Select up to 10,000 cells to sort.');
    if(this.sheet.merges.some(merge=>{
      const [a,b,c,d]=sheetRange(merge);return r1<=c&&r2>=a&&c1<=d&&c2>=b;
    }))return toast('Unmerge this range before sorting.');
    const rows=[];
    for(let row=r1;row<=r2;row++){
      const value=this.work.values[sheetAddress(row,c1)], cells=[];
      for(let col=c1;col<=c2;col++)cells.push(this.sheet.cells[sheetAddress(row,col)]);
      rows.push({row,cells,value});
    }
    rows.sort((a,b)=>{
      const order=a.value?.numeric&&b.value?.numeric?Number(a.value.value)-Number(b.value.value)
        :String(a.value?.value||'').localeCompare(String(b.value?.value||''),undefined,{numeric:true});
      return descending?-order:order;
    });
    rows.forEach((line,d)=>line.cells.forEach((data,offset)=>{
      const row=r1+d,address=sheetAddress(row,c1+offset);
      if(!data)delete this.sheet.cells[address];
      else this.sheet.cells[address]={...data,input:sheetTranslate(data.input||'',row-line.row,0)};
    }));
    this.work.changed();
  }
  chart(){
    const setup=this.forms.form('sheet-chart-form','New chart',`
      <label>Title <input name="title" maxlength="150"></label><label>Range <input name="range" required></label>
      <label>Chart type <select name="type"><option>bar</option><option>line</option><option>pie</option><option>scatter</option><option>area</option></select></label>`,'Create chart');
    setup.form.elements.range.value=this.work.grid.reference();
    this.forms.submit(setup,async data=>{
      const chart=Object.fromEntries(data),range=sheetRange(chart.range);
      if(!range||range[2]-range[0]<1||range[3]-range[1]<1)throw new Error('Select headers, labels and at least one numeric value column.');
      if(this.sheet.charts.length>=20)throw new Error('A worksheet supports up to 20 charts.');
      chart.id=crypto.randomUUID().replaceAll('-','');this.sheet.charts.push(chart);this.work.changed();
      this.charts();
    });
  }
  charts(){
    if($('#sheet-charts'))return;
    const dialog=overlay('sheet-charts','<header class="knowledge-head"><h2>Worksheet charts</h2><button class="btn sm" data-close>Close</button></header><div class="sheet-chart-list"></div>','canvas-detail');
    const target=dialog.querySelector('.sheet-chart-list');
    const draw=()=>{
      target.replaceChildren();
      if(!this.sheet.charts.length)target.append(projectNode('p','No charts in this worksheet.'));
      this.sheet.charts.forEach((chart,index)=>{
        const section=projectNode('section');
        const canvas=projectNode('canvas');canvas.width=620;canvas.height=290;canvas.setAttribute('aria-label',chart.title||chart.type+' chart');
        section.append(projectNode('h3',chart.title||chart.type+' chart'),canvas,
          projectButton('Copy note embed',async()=>{
            if(!await this.work.flush())return;
            const text='![[workbook:'+this.work.id+'#'+this.sheet.id+'#'+chart.id+']]';
            try{await navigator.clipboard.writeText(text);toast('Chart embed copied');}
            catch{promptBox('Copy this Markdown to your note',text,'Done');}
          }),projectButton('Remove chart',()=>{this.sheet.charts.splice(index,1);this.work.changed();draw();}));
        target.append(section);workbookChart(canvas,chart,this.work.values);
      });
    };
    dialog.querySelector('[data-close]').onclick=dialog.close;draw();
  }
  pivot(){
    const setup=this.forms.form('sheet-pivot','Create pivot table',`
      <label>Source range with headers <input name="range" required></label>
      <label>Row group column <input name="row" required maxlength="3"></label>
      <label>Column group <input name="column" required maxlength="3"></label>
      <label>Value column <input name="value" required maxlength="3"></label>
      <label>Aggregate <select name="aggregate"><option>sum</option><option>count</option></select></label>`,'Insert new worksheet');
    const fields=setup.form.elements,r=this.work.grid.bounds();
    fields.range.value=this.work.grid.reference();fields.row.value=sheetAddress(1,r[1]).slice(0,-1);
    fields.column.value=sheetAddress(1,Math.min(r[1]+1,r[3])).slice(0,-1);
    fields.value.value=sheetAddress(1,r[3]).slice(0,-1);
    this.forms.submit(setup,async data=>{
      const fields=Object.fromEntries(data),convert=field=>sheetCoords(String(fields[field]).toUpperCase()+'1')?.[1];
      const result=await this.work.request('pivot',{document:this.work.document,sheet:this.sheet.id,range:fields.range,
        row:convert('row'),column:convert('column'),value:convert('value'),aggregate:fields.aggregate});
      const newSheet=this.work.addSheet('Pivot');
      result.rows.forEach((row,i)=>row.forEach((value,j)=>{newSheet.cells[sheetAddress(i+1,j+1)]={input:value,bold:i===0};}));
      this.work.changed();
    });
  }
}
