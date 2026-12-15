async function financeInvoicePdf(invoice) {
  const pages = [], painter = new CanvasPainter(() => {});
  let canvas, context, y, pageNumber = 0;
  const page = () => {
    canvas = document.createElement('canvas'); canvas.width = 1190; canvas.height = 1684;
    context = canvas.getContext('2d');
    context.fillStyle = '#fff'; context.fillRect(0,0,canvas.width,canvas.height);
    context.fillStyle = '#232632'; context.font = 'bold 40px system-ui';
    context.fillText(invoice.number,64,90);
    context.font = '21px system-ui';
    context.fillText('Page ' + ++pageNumber,64,1620);
    pages.push(canvas); y = 145;
  };
  const line = (text, size = 24, bold = false) => {
    context.font = (bold ? 'bold ' : '') + size + 'px system-ui';
    const wrapped = painter.lines(context,text,1060,150);
    for (const row of wrapped) {
      if (y > 1510) { page(); context.font = (bold ? 'bold ' : '') + size + 'px system-ui'; }
      context.fillText(row,64,y,1060); y += size + 12;
    }
  };
  const amount = value => financeMoney(value,invoice.currency,invoice.scale);
  page();
  line('From',24,true); line(invoice.sender); y += 12;
  line('Bill to',24,true); line(invoice.customer); if (invoice.address) line(invoice.address);
  y += 12; line('Issued '+invoice.issued+'  ·  Due '+invoice.due);
  y += 12; line('Items',24,true);
  invoice.items.forEach((row,index) => {
    line(row.name,24,true);
    line(financeDecimal(row.quantity,3)+' × '+amount(row.unit)+'  =  '+amount(invoice.line_totals[index]),22);
  });
  y += 16;
  for (const [title,value] of [['Subtotal',invoice.subtotal],['Discount',invoice.discount_amount],
    ['Tax',invoice.tax_amount],['Total',invoice.total],['Payments',invoice.paid],['Outstanding',invoice.outstanding]]) {
    line(title+'  '+amount(value),24,title==='Total'||title==='Outstanding');
  }
  if (invoice.terms) { y+=20;line('Terms',24,true);line(invoice.terms); }
  const data=[];
  for (const page of pages) {
    const blob=await new Promise(resolve=>page.toBlob(resolve,'image/jpeg',.94));
    if(!blob)throw new Error('The invoice PDF could not be generated.');
    data.push({jpeg:new Uint8Array(await blob.arrayBuffer()),width:page.width,height:page.height,pageWidth:595,pageHeight:842});
  }
  downloadCanvasFile(canvasPdfPages(data),invoice.number+'.pdf');
}

class InvoiceWorkspace {
  constructor(finance) {
    this.finance=finance;this.forms=new ProjectEditor(finance);this.templates=[];
  }

  request(action,data={}) { return api('/api/invoices',{action,...data}); }

  async mutate(action,data) {
    if (this.finance.busy) throw new Error('Wait for the current invoice change to finish.');
    this.finance.busy=true;
    try {
      await this.request(action,data);
      await this.finance.reload();
      this.finance.status.textContent='Invoice data saved';
    } finally { this.finance.busy=false; }
  }

  async render() {
    const result=await this.request('list');
    this.templates=result.templates;
    const root=projectNode('div',null,'finance-content');
    root.append(projectButton('New invoice',()=>this.edit()));
    const invoices=this.focusId?result.invoices.filter(row=>row.id===this.focusId):result.invoices;
    if(this.focusId)root.append(projectButton('Show all invoices',()=>{this.focusId=null;this.finance.render();}));
    if(!invoices.length)root.append(projectNode('p',this.focusId?'This invoice is unavailable.':'No invoices yet.'));
    for(const invoice of invoices){
      const row=projectNode('section',null,'productivity-card');
      row.append(projectNode('h3',invoice.number+' · '+invoice.customer),
        projectNode('p','Due '+invoice.due+' · Total '+financeMoney(invoice.total,invoice.currency,invoice.scale)
          +' · Outstanding '+financeMoney(invoice.outstanding,invoice.currency,invoice.scale)));
      const controls=projectNode('div',null,'project-toolbar');
      controls.append(projectButton('Edit',()=>this.edit(invoice)),
        projectButton('Download PDF',async()=>{try{await financeInvoicePdf(invoice);}
          catch(error){this.finance.status.textContent=error.message;}}),
        projectButton('Save as template',async()=>{
          const name=await promptBox('Invoice template name','','Save');
          if(name)try{await this.mutate('template',{id:invoice.id,name});}
          catch(error){this.finance.status.textContent=error.message;}
        }));
      if(BigInt(invoice.outstanding)>0n)controls.append(projectButton('Record payment',()=>this.payment(invoice)));
      row.append(controls);
      for(const payment of invoice.payments){
        const line=projectNode('div',null,'finance-line');
        line.append(projectNode('small',payment.day+' · '+payment.account_name+' · '
          +financeMoney(payment.amount,invoice.currency,invoice.scale)),
        projectButton('Reverse payment',async()=>{
          if(!await confirmBox('Reverse this payment and remove its linked ledger entry?','Reverse',true))return;
          try{await this.mutate('reverse',{id:payment.id});}
          catch(error){this.finance.status.textContent=error.message;}
        }));
        row.append(line);
      }
      root.append(row);
    }
    return root;
  }

  edit(invoice) {
    if(!this.finance.catalog.currencies.length)return this.finance.editor.account();
    const setup=this.forms.form('finance-invoice',invoice?'Edit invoice':'New invoice',`
      <label>Template <select name="template"><option value="">No template</option></select></label>
      <label>Sender and business details <textarea name="sender" maxlength="1800" required></textarea></label>
      <label>Customer <input name="customer" maxlength="180" required></label>
      <label>Customer address <textarea name="address" maxlength="1800"></textarea></label>
      <label>Currency <select name="currency" required></select></label>
      <div class="project-form-grid">
        <label>Issue date <input name="issued" type="date" required></label>
        <label>Due date <input name="due" type="date" required></label>
        <label>Fixed discount <input name="discount" inputmode="decimal"></label>
        <label>Tax rate (%) <input name="tax" inputmode="decimal"></label>
      </div>
      <section data-lines><h3>Line items</h3></section><label>Terms <textarea name="terms" maxlength="3000"></textarea></label>`);
    const { form }=setup,fields=form.elements,lines=form.querySelector('[data-lines]');
    for(const currency of this.finance.catalog.currencies)fields.currency.add(new Option(currency.code));
    for(const template of this.templates)fields.template.add(new Option(template.name,template.id));
    if(invoice?.currency)fields.currency.value=invoice.currency;
    for(const name of ['sender','customer','address','terms'])fields[name].value=invoice?.[name]||'';
    fields.issued.value=invoice?.issued||projectDate();
    fields.due.value=invoice?.due||projectDate(projectPlus(new Date(),30));
    fields.discount.value=invoice?financeDecimal(invoice.discount,invoice.scale):'0';
    fields.tax.value=invoice?financeDecimal(invoice.tax,2):'0';
    if(invoice?.payments.length)fields.currency.disabled=true;
    fields.template.onchange=()=>{
      const row=this.templates.find(item=>item.id===Number(fields.template.value));
      if(!row)return;
      fields.sender.value=row.sender;fields.terms.value=row.terms;fields.tax.value=financeDecimal(row.tax,2);
      if(!fields.currency.disabled)fields.currency.value=row.currency;
    };
    const add=projectButton('Add line item',()=>append());
    const append=(item={})=>{
      if(lines.querySelectorAll('[data-line]').length>=100)return;
      const row=projectNode('div',null,'finance-invoice-line');
      row.dataset.line='1';
      const field=(label,name,value)=>{
        const wrap=projectNode('label',label),input=projectNode('input');
        input.name=name;input.required=true;input.value=value;
        if(name!=='name')input.inputMode='decimal';
        input.maxLength=name==='name'?300:18;
        wrap.append(input);row.append(wrap);
      };
      field('Description','name',item.name||'');
      field('Quantity','quantity',item.quantity?financeDecimal(item.quantity,3):'1');
      field('Unit price','unit',item.unit?financeDecimal(item.unit,invoice.scale):'');
      row.append(projectButton('Remove line',()=>row.remove()));lines.insertBefore(row,add);
    };
    lines.append(add);
    if(invoice)invoice.items.forEach(append);
    else append();
    this.forms.submit(setup,async data=>{
      const items=[...lines.querySelectorAll('[data-line]')].map(row=>Object.fromEntries(
        [...row.querySelectorAll('input')].map(input=>[input.name,input.value])));
      await this.mutate('save',{...Object.fromEntries(data),id:invoice?.id,currency:fields.currency.value,items});
    });
    if(invoice)this.forms.deleteButton(setup,'Delete invoice','Delete this invoice document?',
      ()=>this.mutate('delete',{id:invoice.id}));
  }

  payment(invoice) {
    const accounts=this.finance.catalog.accounts.filter(account=>account.currency===invoice.currency);
    const setup=this.forms.form('finance-invoice-payment','Record invoice payment',`
      <label>Receiving account <select name="account" required></select></label>
      <label>Payment date <input name="day" type="date" required></label>
      <label>Amount <input name="amount" inputmode="decimal" required></label>`);
    const fields=setup.form.elements;
    for(const row of accounts)fields.account.add(new Option(row.name,row.id));
    fields.day.value=projectDate();fields.amount.value=financeDecimal(invoice.outstanding,invoice.scale);
    this.forms.submit(setup,data=>this.mutate('pay',{id:invoice.id,account:Number(data.get('account')),day:data.get('day'),amount:data.get('amount')}));
  }
}
