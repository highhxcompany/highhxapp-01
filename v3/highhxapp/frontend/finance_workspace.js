class FinanceWorkspace {
  constructor(dialog) {
    this.dialog = dialog;
    this.content = dialog.querySelector('[data-finance-content]');
    this.status = dialog.querySelector('[data-finance-status]');
    this.editor = new FinanceEditor(this);
    this.invoices = new InvoiceWorkspace(this);
    this.catalog = { currencies: [], accounts: [], categories: [], recurring: [] };
    this.view = store.get('financeView', 'overview');
    this.reportDate = new Date();
    this.period = 'month';
    this.budgetMonth = projectDate().slice(0, 7);
    this.filters = { query:'', kind:'', account:null, after:'', before:'', offset:0 };
    this.generation = 0;
  }

  request(action, data = {}) { return api('/api/finance', { action, ...data }); }

  async render() {
    const id = ++this.generation;
    this.dialog.querySelectorAll('[data-finance-view]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.financeView === this.view));
    });
    try {
      let view;
      if (this.view === 'transactions') view = await this.transactions();
      else if (this.view === 'accounts') view = this.accounts();
      else if (this.view === 'recurring') view = this.recurring();
      else if (this.view === 'invoices') view = await this.invoices.render();
      else view = await this.overview();
      if (this.dialog.isConnected && id === this.generation) this.content.replaceChildren(view);
    } catch (error) { if (id === this.generation) this.status.textContent = error.message; }
  }

  async reload() { this.catalog = await this.request('catalog'); await this.render(); }

  async mutate(action, values, propagate = false) {
    if (this.busy) {
      if (propagate) throw new Error('Wait for the current ledger change to finish.');
      return;
    }
    this.busy = true; this.status.textContent = 'Saving…';
    try {
      const result = await this.request(action, values);
      await this.reload();
      this.status.textContent = result.added === undefined ? 'Saved' : result.added + ' transactions imported';
    } catch (error) {
      this.status.textContent = error.message;
      if (propagate) throw error;
    } finally { this.busy = false; }
  }

  accounts() {
    const root = projectNode('div', null, 'finance-content'), accounts = projectNode('section',null,'productivity-card');
    accounts.append(projectNode('h3','Accounts'), projectButton('Add account', () => this.editor.account()));
    for (const row of this.catalog.accounts) {
      const item = projectNode('div', null, 'finance-line');
      item.append(projectButton(row.name, () => this.editor.account(row), 'project-task-link'),
        projectNode('strong', financeMoney(row.balance,row.currency,row.scale)),
        projectNode('small', 'Opening ' + financeMoney(row.opening,row.currency,row.scale)));
      accounts.append(item);
    }
    if (!this.catalog.accounts.length) accounts.append(projectNode('p', 'Add an account to start a ledger.'));
    const categories = projectNode('section',null,'productivity-card');
    categories.append(projectNode('h3','Categories'), projectButton('Add category', () => this.editor.category()));
    for (const row of this.catalog.categories) {
      categories.append(projectButton(row.name + ' · ' + row.kind, () => this.editor.category(row)));
    }
    if (!this.catalog.categories.length) categories.append(projectNode('p', 'No categories yet.'));
    root.append(accounts,categories);
    return root;
  }

  recurring() {
    const root = projectNode('section',null,'productivity-card');
    root.append(projectNode('h3','Recurring transactions'), projectButton('New recurrence',() => this.editor.entry(null,true)));
    const accounts = new Map(this.catalog.accounts.map(row => [row.id,row]));
    for (const row of this.catalog.recurring) {
      const account = accounts.get(row.account);
      const item = projectNode('div', null, 'finance-line');
      item.append(projectButton(row.description || row.kind, () => this.editor.entry(row,true), 'project-task-link'),
        projectNode('span', financeMoney(row.amount,account.currency,account.scale)),
        projectNode('small', row.cadence + ' · Next ' + row.next_day));
      root.append(item);
    }
    if (!this.catalog.recurring.length) root.append(projectNode('p','No recurring transactions.'));
    return root;
  }

  async transactions() {
    const data = await this.request('transactions', this.filters);
    const root = projectNode('div',null,'finance-content'), filters = projectNode('form',null,'finance-filters');
    const add = (label, field, name) => {
      const wrap = projectNode('label', label);
      field.name = name; wrap.append(field); filters.append(wrap);
      if (name !== 'account') field.value = this.filters[name];
      return field;
    };
    const kind = projectNode('select'), account = projectNode('select');
    for (const [id,label] of [['','All types'],['expense','Expense'],['income','Income'],['transfer','Transfer']]) kind.add(new Option(label,id));
    account.add(new Option('All accounts',''));
    for (const item of this.catalog.accounts) account.add(new Option(item.name,item.id));
    account.value = this.filters.account || '';
    const search = projectNode('input'), after = projectNode('input'), before = projectNode('input');
    after.type = before.type = 'date';
    add('Search', search, 'query'); add('Type', kind, 'kind');
    add('Account', account, 'account'); add('From', after, 'after'); add('Through', before, 'before');
    const submit = projectNode('button','Apply filters','btn sm'); submit.type = 'submit'; filters.append(submit);
    filters.onsubmit = event => {
      event.preventDefault();
      this.filters = { query:search.value,kind:kind.value,account:Number(account.value)||null,after:after.value,before:before.value,offset:0 };
      this.render();
    };
    root.append(filters);
    const toolbar = projectNode('div',null,'project-toolbar');
    toolbar.append(projectButton('New transaction', () => this.editor.entry()),
      projectButton('Import CSV', () => this.dialog.querySelector('[data-finance-import]').click()),
      projectButton('Export filtered CSV', async () => {
        try {
          const result = await this.request('csv_export', this.filters);
          downloadCanvasFile(new Blob([result.csv],{ type:'text/csv;charset=utf-8' }), 'transactions.csv');
        } catch (error) { this.status.textContent=error.message; }
      }));
    root.append(toolbar);
    const table = projectNode('div',null,'finance-ledger');
    for (const row of data.rows) {
      const line = projectNode('article',null,'finance-line');
      line.append(projectNode('time',row.day), projectButton(row.description || row.kind, () => this.editor.entry(row),'project-task-link'),
        projectNode('span',row.account_name + (row.destination_name ? ' → ' + row.destination_name : '')),
        projectNode('span',row.category_name || '—'), projectNode('strong',
          (row.kind === 'expense' ? '−' : row.kind === 'income' ? '+' : '') + financeMoney(row.amount,row.currency,row.scale)));
      if (row.receipt) {
        const receipt = projectNode('a','Receipt');
        receipt.href = '/asset/' + encodeURIComponent(row.receipt); receipt.download = row.receipt;
        line.append(receipt);
      }
      table.append(line);
    }
    if (!data.rows.length) table.append(projectNode('p','No transactions match these filters.'));
    root.append(table);
    const pages = projectNode('div',null,'project-toolbar');
    const previous = projectButton('Previous page', () => { this.filters.offset = Math.max(0,data.offset-data.pageSize); this.render(); });
    const next = projectButton('Next page', () => { this.filters.offset = data.offset+data.pageSize; this.render(); });
    previous.disabled = !data.offset; next.disabled = !data.more;
    pages.append(previous, projectNode('span',data.rows.length ? (data.offset+1) + '–' + (data.offset+data.rows.length) : '0'),next);
    root.append(pages);
    return root;
  }

  async overview() {
    const [start,end] = productivityRange(this.reportDate,this.period);
    const overview = await this.request('overview', { after:projectDate(start),before:projectDate(projectPlus(end,-1)),month:this.budgetMonth });
    const root = projectNode('div',null,'finance-content');
    const filters = projectNode('div',null,'project-toolbar'), period = projectNode('select'), date = projectNode('input');
    period.setAttribute('aria-label','Financial report period');
    for (const name of ['day','week','month']) period.add(new Option(name[0].toUpperCase()+name.slice(1),name));
    period.value = this.period;
    date.type='date'; date.value=projectDate(this.reportDate); date.setAttribute('aria-label','Report date');
    period.onchange=()=>{this.period=period.value;this.render();};
    date.onchange=()=>{if(date.value){this.reportDate=projectDay(date.value);this.render();}};
    filters.append(period,date,projectNode('span',projectDate(start)+' through '+projectDate(projectPlus(end,-1))));
    root.append(filters);
    const cash = projectNode('section',null,'productivity-card');
    cash.append(projectNode('h3','Cash flow'));
    for (const row of overview.flows) {
      const balance = BigInt(row.income)-BigInt(row.expense);
      cash.append(projectNode('p','Income '+financeMoney(row.income,row.currency,row.scale)
        +' · Expenses '+financeMoney(row.expense,row.currency,row.scale)
        +' · Net '+financeMoney(balance,row.currency,row.scale)));
      cash.append(this.chart(overview.daily.filter(point=>point.currency===row.currency),row.currency));
    }
    if (!overview.flows.length) cash.append(projectNode('p','No income or expenses in this period.'));
    root.append(cash);
    const budgets = projectNode('section',null,'productivity-card'), month = projectNode('input');
    month.type='month'; month.value=this.budgetMonth; month.setAttribute('aria-label','Budget month');
    month.onchange=()=>{if(month.value){this.budgetMonth=month.value;this.render();}};
    budgets.append(projectNode('h3','Monthly budgets'),month,projectButton('Set budget',()=>this.editor.budget()));
    for (const row of overview.budgets) {
      budgets.append(this.progressRow(row.category_name,row.used,row.amount,row.currency,row.scale,()=>this.editor.budget(row)));
    }
    const savings = projectNode('section',null,'productivity-card');
    savings.append(projectNode('h3','Savings goals'),projectButton('New savings goal',()=>this.editor.savings()));
    for (const row of overview.savings) {
      savings.append(this.progressRow(row.name+(row.due?' · '+row.due:''),row.balance,row.target,row.currency,row.scale,
        ()=>this.editor.savings(row)));
    }
    root.append(budgets,savings);
    return root;
  }

  progressRow(label,value,target,currency,scale,edit) {
    const row = projectNode('div',null,'finance-progress');
    const progress = projectNode('progress');
    const ratio = (BigInt(value)*10000n)/BigInt(target);
    progress.max=10000;progress.value=Number(ratio<0n?0n:ratio>10000n?10000n:ratio);
    progress.setAttribute('aria-label',label+' progress');
    row.append(projectButton(label,edit,'project-task-link'),progress,
      projectNode('small',financeMoney(value,currency,scale)+' / '+financeMoney(target,currency,scale)));
    return row;
  }

  chart(rows,currency) {
    const chart = projectNode('div',null,'finance-chart');
    chart.setAttribute('aria-label','Income and expenses by day in '+currency);
    const max = rows.reduce((prior,row)=>[BigInt(row.income),BigInt(row.expense)].reduce(
      (result,value)=>value>result?value:result,prior),1n);
    for (const row of rows) {
      const day = projectNode('div',null,'finance-chart-day');
      for (const field of ['income','expense']) {
        const bar=projectNode('span',null,field);
        bar.style.height=(Number(BigInt(row[field])*1000n/max)/10)+'%';
        const caption=row.day+' '+field+' '+financeMoney(row[field],row.currency,row.scale);
        bar.title=caption;bar.setAttribute('aria-label',caption);
        day.append(bar);
      }
      chart.append(day);
    }
    return chart;
  }
}

async function openFinanceWorkspace(options = {}) {
  if (D.role && D.role !== 'owner') return;
  if ($('#finance-workspace')) {
    for (const button of $('#finance-workspace').querySelectorAll('[data-finance-view]'))
      if(button.dataset.financeView===options.view)button.click();
    return;
  }
  const dialog=overlay('finance-workspace',`
    <header class="knowledge-head"><h2>Finance</h2><button class="btn sm" data-close>Close</button></header>
    <nav class="project-toolbar" aria-label="Finance views">
      <button class="btn sm" data-finance-view="overview">Dashboard</button>
      <button class="btn sm" data-finance-view="transactions">Transactions</button>
      <button class="btn sm" data-finance-view="accounts">Accounts and categories</button>
      <button class="btn sm" data-finance-view="recurring">Recurring transactions</button>
      <button class="btn sm" data-finance-view="invoices">Invoices</button>
    </nav>
    <div data-finance-content></div><p data-finance-status aria-live="polite"></p>
    <input type="file" accept=".csv,text/csv" data-finance-import hidden>`, 'finance-dialog');
  const frame=dialog.querySelector('.dlg'), work=new FinanceWorkspace(dialog), dismiss=dialog.close;
  if(options.view)work.view=options.view;
  if(options.invoice){work.view='invoices';work.invoices.focusId=options.invoice;}
  frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','Finance');
  dialog.close=()=>{if(!work.busy){dismiss();$('#fFinance').focus();}};
  dialog.querySelector('[data-close]').onclick=dialog.close;
  dialog.querySelectorAll('[data-finance-view]').forEach(button=>{button.onclick=()=>{
    work.view=button.dataset.financeView;store.set('financeView',work.view);work.render();
  };});
  dialog.querySelector('[data-finance-import]').onchange=async event=>{
    const file=event.target.files[0];event.target.value='';
    if(!file)return;
    if(file.size>5000000){work.status.textContent='CSV import is limited to 5 MB';return;}
    try{await work.mutate('csv_import',{csv:await file.text()});}
    catch(error){work.status.textContent=error.message;}
  };
  try{await work.reload();}catch(error){work.status.textContent=error.message;}
}
$('#fFinance').onclick=openFinanceWorkspace;
