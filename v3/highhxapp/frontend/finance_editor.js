/* Keep monetary form values as decimal strings and calculations in integer minor units. */
function financeDecimal(value, scale) {
  const minor = BigInt(value || 0), digits = (minor < 0n ? -minor : minor).toString().padStart(scale + 1, '0');
  return (minor < 0n ? '-' : '') + (scale ? digits.slice(0, -scale) + '.' + digits.slice(-scale) : digits);
}
const financeMoney = (value, currency, scale) => currency + ' ' + financeDecimal(value, scale);

class FinanceEditor {
  constructor(workspace) { this.work = workspace; this.forms = new ProjectEditor(workspace); }
  get catalog() { return this.work.catalog; }

  account(account) {
    const setup = this.forms.form('finance-account', account ? 'Edit account' : 'New account',
      '<label>Name <input name="name" maxlength="100" required></label>'
      + (account ? '' : '<label>Currency code <input name="currency" maxlength="3" placeholder="e.g. USD" required></label>'
        + '<label>Decimal places <input name="scale" type="number" value="2" min="0" max="3" required></label>'
        + '<label>Opening balance <input name="opening" inputmode="decimal" value="0" required></label>'));
    setup.form.elements.name.value = account?.name || '';
    if (!account) setup.form.elements.currency.onchange = () => {
      const code = setup.form.elements.currency.value.toUpperCase();
      const existing = this.catalog.currencies.find(currency => currency.code === code);
      if (existing) setup.form.elements.scale.value = existing.scale;
      else {
        try { setup.form.elements.scale.value = new Intl.NumberFormat(undefined, { style:'currency', currency:code })
          .resolvedOptions().maximumFractionDigits; } catch { /* The code field still receives backend validation. */ }
      }
    };
    this.forms.submit(setup, data => this.work.mutate('account', {
      id: account?.id, name: data.get('name'), currency: data.get('currency'),
      scale: Number(data.get('scale')), opening: data.get('opening'),
    }, true));
  }

  category(row) {
    const setup = this.forms.form('finance-category', row ? 'Edit category' : 'New category',
      '<label>Name <input name="name" maxlength="100" required></label>'
      + '<label>Type <select name="kind"><option value="expense">Expense</option><option value="income">Income</option></select></label>');
    setup.form.elements.name.value = row?.name || '';
    setup.form.elements.kind.value = row?.kind || 'expense';
    if (row) setup.form.elements.kind.disabled = true;
    this.forms.submit(setup, data => this.work.mutate('category',
      { id: row?.id, name: data.get('name'), kind: row?.kind || data.get('kind') }, true));
  }

  entry(row = null, rule = false) {
    if (!this.catalog.accounts.length) return this.account();
    const setup = this.forms.form('finance-entry', rule ? (row ? 'Edit recurrence' : 'New recurrence')
      : (row ? 'Edit transaction' : 'New transaction'), `
      <label>Type <select name="kind"><option value="expense">Expense</option>
        <option value="income">Income</option><option value="transfer">Transfer</option></select></label>
      <label>Account <select name="account" required></select></label>
      <label data-destination>Destination <select name="destination"></select></label>
      <label data-category>Category <select name="category"></select></label>
      <label>Amount <input name="amount" inputmode="decimal" maxlength="18" required></label>
      <label>Date <input name="day" type="date" required></label>
      <label>Description <textarea name="description" maxlength="2000"></textarea></label>
      ` + (rule ? '<label>Repeat <select name="cadence"><option>daily</option><option>weekly</option><option selected>monthly</option></select></label>' : ''));
    const { form, dialog, error } = setup, fields = form.elements;
    for (const account of this.catalog.accounts) fields.account.add(new Option(account.name + ' · ' + account.currency, account.id));
    fields.kind.value = row?.kind || 'expense';
    fields.account.value = row?.account || this.catalog.accounts[0].id;
    const populate = () => {
      const destination = fields.destination.value, category = fields.category.value;
      const account = this.catalog.accounts.find(item => item.id === Number(fields.account.value));
      const transfer = fields.kind.value === 'transfer';
      dialog.querySelector('[data-destination]').hidden = !transfer;
      dialog.querySelector('[data-category]').hidden = transfer;
      fields.destination.disabled = !transfer; fields.destination.required = transfer;
      fields.category.disabled = transfer;
      fields.destination.replaceChildren(new Option('Choose account', ''));
      for (const option of this.catalog.accounts.filter(item => item.id !== account?.id && item.currency === account?.currency)) {
        fields.destination.add(new Option(option.name, option.id));
      }
      if ([...fields.destination.options].some(option => option.value === destination)) fields.destination.value = destination;
      fields.category.replaceChildren(new Option('Uncategorized', ''));
      for (const option of this.catalog.categories.filter(item => item.kind === fields.kind.value)) {
        fields.category.add(new Option(option.name, option.id));
      }
      if ([...fields.category.options].some(option => option.value === category)) fields.category.value = category;
    };
    fields.kind.onchange = fields.account.onchange = populate;
    populate();
    fields.destination.value = row?.destination || '';
    fields.category.value = row?.category || '';
    fields.day.value = (rule ? row?.next_day : row?.day) || projectDate();
    fields.description.value = row?.description || '';
    fields.amount.value = row ? financeDecimal(row.amount, this.catalog.accounts.find(account => account.id === row.account)?.scale || 0) : '';
    if (rule && row) fields.cadence.value = row.cadence;
    this.forms.submit(setup, data => this.work.mutate(rule ? 'recurring' : 'transaction', {
      id: row?.id, kind: data.get('kind'), amount: data.get('amount'), account: Number(data.get('account')),
      destination: Number(data.get('destination')) || null, category: Number(data.get('category')) || null,
      day: data.get('day'), next_day: data.get('day'), description: data.get('description'), cadence: data.get('cadence'),
    }, true));
    if (!row) return;
    this.forms.deleteButton(setup, rule ? 'Delete recurrence' : 'Delete transaction',
      rule ? 'Delete the recurrence? Previously posted transactions will stay in the ledger.' : 'Delete this transaction from the ledger?',
      () => this.work.mutate(rule ? 'delete_recurring' : 'delete_transaction', { id: row.id }, true));
    if (rule) return;
    const receipts = projectNode('section', null, 'finance-receipt');
    error.before(receipts);
    const render = name => {
      receipts.replaceChildren(projectNode('h3', 'Receipt'));
      if (name) {
        const link = projectNode('a', name);
        link.href = '/asset/' + encodeURIComponent(name); link.download = name;
        receipts.append(link, projectButton('Remove receipt', async () => {
          try { await this.work.mutate('receipt', { id: row.id, name: null }, true); render(null); }
          catch (failure) { error.textContent = failure.message; }
        }));
      }
      const input = projectNode('input'); input.type = 'file'; input.hidden = true;
      const add = projectButton(name ? 'Replace receipt' : 'Attach receipt', () => input.click());
      input.onchange = async () => {
        if (!input.files[0]) return;
        add.disabled = true;
        try {
          const result = await upload(input.files[0]);
          await this.work.mutate('receipt', { id: row.id, name: result.name }, true);
          render(result.name);
        } catch (failure) { error.textContent = failure.message; }
        finally { add.disabled = false; }
      };
      receipts.append(input, add);
    };
    render(row.receipt);
  }

  budget(row) {
    if (!this.catalog.currencies.length) return this.account();
    if (!this.catalog.categories.some(item => item.kind === 'expense')) return this.category();
    const setup = this.forms.form('finance-budget', row ? 'Edit budget' : 'New budget', `
      <label>Month <input name="month" type="month" required></label>
      <label>Expense category <select name="category" required></select></label>
      <label>Currency <select name="currency" required></select></label>
      <label>Amount <input name="amount" inputmode="decimal" required></label>`);
    const fields = setup.form.elements;
    fields.month.value = row?.month || this.work.budgetMonth;
    for (const item of this.catalog.categories.filter(item => item.kind === 'expense')) fields.category.add(new Option(item.name, item.id));
    for (const item of this.catalog.currencies) fields.currency.add(new Option(item.code));
    if (row) {
      fields.category.value = row.category; fields.currency.value = row.currency;
      fields.amount.value = financeDecimal(row.amount, row.scale);
      for (const key of ['category','currency','month']) fields[key].disabled = true;
    }
    this.forms.submit(setup, data => this.work.mutate('budget', { category: row?.category || Number(data.get('category')),
      month: row?.month || data.get('month'), currency: row?.currency || data.get('currency'), amount: data.get('amount') }, true));
    if (row) this.forms.deleteButton(setup, 'Delete budget', 'Delete this monthly budget? Transactions stay in the ledger.',
      () => this.work.mutate('delete_budget', { category:row.category, month:row.month, currency:row.currency }, true));
  }

  savings(row) {
    if (!this.catalog.accounts.length) return this.account();
    const setup = this.forms.form('finance-savings', row ? 'Edit savings goal' : 'New savings goal', `
      <label>Name <input name="name" maxlength="100" required></label>
      <label>Track this account <select name="account" required></select></label>
      <label>Target <input name="amount" inputmode="decimal" required></label>
      <label>Due <input name="due" type="date"></label>`);
    const fields = setup.form.elements;
    for (const item of this.catalog.accounts) fields.account.add(new Option(item.name + ' · ' + item.currency, item.id));
    if (row) {
      fields.name.value = row.name; fields.account.value = row.account;
      fields.amount.value = financeDecimal(row.target, row.scale); fields.due.value = row.due;
    }
    this.forms.submit(setup, data => this.work.mutate('savings', { id:row?.id, name:data.get('name'),
      account:Number(data.get('account')), amount:data.get('amount'), due:data.get('due') }, true));
    if (row) this.forms.deleteButton(setup, 'Delete goal', 'Delete this savings goal? The account does not change.',
      () => this.work.mutate('delete_savings', { id:row.id }, true));
  }
}
