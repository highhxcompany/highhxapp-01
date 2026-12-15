/* Vault database query and structured maintenance tools. */
function openSqliteExplorer() {
  if ($('#sqlite-explorer') || (D.role && D.role !== 'owner')) return;
  const dialog = overlay('sqlite-explorer', `
    <header class="knowledge-head"><h2>SQLite Explorer</h2><button class="btn sm" data-close>Close</button></header>
    <div class="sqlite-toolbar">
      <label>Vault database <input aria-label="Vault database" list="sqlite-databases" data-file placeholder="folder/data.sqlite"></label>
      <datalist id="sqlite-databases"></datalist><button class="btn sm" data-open>Open read-only</button>
      <button class="btn sm" data-remote>PostgreSQL / MySQL</button><button class="btn sm" data-importdb>Import database</button><button class="btn sm" data-exportdb disabled>Export database</button>
      <button class="btn sm" data-diagram disabled>Relationship diagram</button>
    </div>
    <div class="sqlite-body">
      <aside aria-label="Tables and views"></aside>
      <section>
        <label>SQL query<textarea spellcheck="false" data-sql></textarea></label>
        <div class="sqlite-toolbar">
          <button class="btn pri" data-run disabled>Run query</button>
          <button class="btn sm" data-cancel disabled>Cancel query</button>
          <button class="btn sm" data-plan disabled>Explain plan</button>
          <button class="btn sm" data-prev disabled>Previous page</button>
          <button class="btn sm" data-next disabled>Next page</button>
          <button class="btn sm" data-export disabled>Export JSON page</button>
          <button class="btn sm" data-csv disabled>Export CSV page</button>
          <button class="btn sm" data-save disabled>Save query</button>
          <select data-history aria-label="Saved and recent queries" disabled></select>
        </div>
        <p data-status aria-live="polite"></p><div class="sqlite-results"></div>
      </section>
    </div>`, 'sqlite-dialog');
  const frame = dialog.querySelector('.dlg');
  frame.setAttribute('role', 'dialog');
  frame.setAttribute('aria-modal', 'true');
  frame.setAttribute('aria-label', 'SQLite Explorer');
  const find = name => dialog.querySelector('[data-' + name + ']');
  const file = find('file'), sql = find('sql'), status = find('status');
  const aside = dialog.querySelector('aside'), results = dialog.querySelector('.sqlite-results');
  const tracked = ['open', 'run', 'plan', 'prev', 'next', 'export', 'csv', 'save', 'history', 'exportdb', 'diagram'];
  let database = '', result = null, statement = '', busy = false, queryId = null;
  let schemaNames = [], columnNames = [];
  const completion = document.createElement('select');
  completion.hidden = true;
  completion.setAttribute('aria-label', 'SQL completions');
  sql.after(completion);
  const queryStore = () => 'sqliteQueries:' + database;
  const records = () => store.get(queryStore(), { saved: [], recent: [] });
  function listQueries() {
    const selection = find('history');
    selection.replaceChildren(new Option('Saved and recent queries', ''));
    const saved = Object.assign(document.createElement('optgroup'), { label: 'Saved' });
    for (const row of records().saved) saved.append(new Option(row.name, row.sql));
    const recent = Object.assign(document.createElement('optgroup'), { label: 'Recent' });
    for (const text of records().recent) recent.append(new Option(text.replace(/\s+/g, ' ').slice(0, 68), text));
    selection.append(saved, recent);
  }
  function controls() {
    tracked.forEach(name => { find(name).disabled = busy || (name !== 'open' && !database); });
    find('prev').disabled ||= !result?.offset;
    find('next').disabled ||= !result?.more;
    find('export').disabled ||= !result;
    find('csv').disabled ||= !result;
    find('cancel').disabled = !queryId;
    aside.querySelectorAll('button').forEach(button => { button.disabled = busy; });
  }
  async function perform(work) {
    if (busy) return;
    busy = true;
    controls();
    status.textContent = 'Working…';
    try { await work(); } catch (error) { status.textContent = error.message; }
    finally { busy = false; controls(); }
  }
  function table(columns, rows) {
    const out = document.createElement('table');
    const heading = out.createTHead().insertRow();
    for (const column of columns) {
      const cell = document.createElement('th');
      cell.textContent = column;
      heading.append(cell);
    }
    const body = out.createTBody();
    for (const row of rows) {
      const tr = body.insertRow();
      row.forEach(value => {
        tr.insertCell().textContent = value === null ? 'NULL' : typeof value === 'object'
          ? JSON.stringify(value) : String(value ?? '');
      });
    }
    return out;
  }
  function describe(item) {
    perform(async () => {
      const schema = await api('/api/sqlite_describe', { file: database, table: item.name });
      result = null;
      columnNames = schema.columns.map(column => column.name);
      results.replaceChildren();
      for (const [label, key] of [['Columns', 'columns'], ['Indexes', 'indexes'], ['Foreign keys', 'foreignKeys']]) {
        const title = document.createElement('h3');
        title.textContent = label;
        results.append(title);
        const rows = schema[key], columns = Object.keys(rows[0] || {});
        if (rows.length) results.append(table(columns, rows.map(row => columns.map(column => row[column]))));
        else title.append(' · none');
      }
      if (item.type === 'table') results.append(projectButton('Edit records', () => new SQLiteRecordEditor(database, item.name, dialog).open()));
      sql.value = 'SELECT * FROM "' + item.name.replaceAll('"', '""') + '"';
      status.textContent = item.name;
    });
  }
  find('open').onclick = () => perform(async () => {
    const chosen = file.value.trim();
    const schema = await api('/api/sqlite_schema', { file: chosen });
    database = chosen;
    schemaNames = schema.tables.map(item => item.name);
    columnNames = [];
    listQueries();
    store.set('sqliteLastFile', database);
    result = null;
    results.replaceChildren();
    aside.replaceChildren();
    for (const item of schema.tables) {
      const button = document.createElement('button');
      button.className = 'btn sm';
      button.textContent = item.name;
      button.title = item.type;
      button.onclick = () => describe(item);
      aside.append(button);
    }
    status.textContent = schema.tables.length ? 'Choose a table or enter a query.' : 'This database has no visible tables.';
  });
  function run(offset, plan = false, paginate = false) {
    perform(async () => {
      const nextStatement = paginate ? statement : (plan ? 'EXPLAIN QUERY PLAN ' : '') + sql.value;
      queryId = crypto.randomUUID();
      controls();
      try {
        result = await api('/api/sqlite_query', { file: database, sql: nextStatement, offset, id: queryId });
      } finally {
        queryId = null;
      }
      statement = nextStatement;
      if (!paginate) {
        const record = records();
        record.recent = [sql.value, ...record.recent.filter(entry => entry !== sql.value)].slice(0, 20);
        store.set(queryStore(), record);
        listQueries();
      }
      results.replaceChildren(table(result.columns, result.rows));
      status.textContent = result.rows.length
        ? 'Rows ' + (result.offset + 1) + '–' + (result.offset + result.rows.length)
        : 'No rows returned.';
    });
  }
  find('cancel').onclick = async () => {
    const id = queryId;
    if (!id) return;
    try {
      const result = await api('/api/sqlite_cancel', { id });
      if (result.cancelled && id === queryId) status.textContent = 'Cancelling…';
    } catch (error) { status.textContent = error.message; }
  };
  sql.addEventListener('keydown', event => {
    if (!(event.ctrlKey && event.code === 'Space')) return;
    event.preventDefault();
    const end = sql.selectionStart;
    const prefix = sql.value.slice(0, end).match(/[a-z_][a-z_0-9]*$/i)?.[0] || '';
    const keywords = ['SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT JOIN', 'GROUP BY', 'HAVING',
      'ORDER BY', 'LIMIT', 'OFFSET', 'WITH', 'UNION', 'DISTINCT', 'AS', 'AND', 'OR'];
    const identifier = name => '"' + name.replaceAll('"', '""') + '"';
    const options = [
      ...keywords.map(name => [name, name]),
      ...[...new Set([...schemaNames, ...columnNames])].map(name => [name, identifier(name)]),
    ].filter(([name]) => name.toLowerCase().startsWith(prefix.toLowerCase())).slice(0, 30);
    if (!options.length) return;
    completion.replaceChildren(new Option('Choose a completion', ''), ...options.map(row => new Option(...row)));
    completion.hidden = false;
    completion.focus();
    completion.onchange = () => {
      if (completion.value) sql.setRangeText(completion.value, end - prefix.length, end, 'end');
      completion.hidden = true;
      sql.focus();
    };
    completion.onkeydown = key => {
      if (key.key === 'Escape') { key.stopPropagation(); completion.hidden = true; sql.focus(); }
    };
  });
  find('run').onclick = () => run(0);
  find('plan').onclick = () => run(0, true);
  find('prev').onclick = () => run(Math.max(0, result.offset - result.pageSize), false, true);
  find('next').onclick = () => run(result.offset + result.pageSize, false, true);
  function download(content, type, name) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url; link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  find('export').onclick = () => download(JSON.stringify({
    columns: result.columns, rows: result.rows,
  }, null, 2), 'application/json', 'sqlite-result-page.json');
  find('csv').onclick = () => {
    const csvCell = value => {
      let text = value === null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
      if (typeof value === 'string' && /^[=+@\-\t\r]/.test(text)) text = "'" + text;
      return '"' + text.replaceAll('"', '""') + '"';
    };
    const csv = [result.columns, ...result.rows].map(row => row.map(csvCell).join(',')).join('\r\n');
    download(csv, 'text/csv;charset=utf-8', 'sqlite-result-page.csv');
  };
  find('save').onclick = async () => {
    const text = sql.value.trim();
    if (!text) return toast('Enter a query first');
    const name = await promptBox('Name this query', '', 'Save');
    if (!name || !dialog.isConnected) return;
    const all = records();
    all.saved = [{ name, sql: text }, ...all.saved.filter(row => row.name !== name)].slice(0, 50);
    store.set(queryStore(), all);
    listQueries();
    status.textContent = 'Query saved.';
  };
  find('history').onchange = event => {
    if (event.target.value) sql.value = event.target.value;
    event.target.selectedIndex = 0;
  };
  find('exportdb').onclick = () => perform(async () => { await SQLiteRecordEditor.export(database); status.textContent = 'Database copy exported.'; });
  find('diagram').onclick = () => perform(async () => { await SQLiteRecordEditor.diagram(database, results); status.textContent = 'Foreign key relationships.'; });
  find('remote').onclick = () => launchWorkspace('databases');
  find('importdb').onclick = () => SQLiteRecordEditor.import(path => { file.value = path; find('open').click(); });
  find('close').onclick = dialog.close;
  file.value = store.get('sqliteLastFile', '');
  file.focus();
  api('/api/sqlite_files', {}).then(data => {
    const list = dialog.querySelector('datalist');
    data.files.forEach(path => list.append(new Option(path)));
  }).catch(error => { if (dialog.isConnected && !busy) status.textContent = error.message; });
}
$('#fSqlite').onclick = openSqliteExplorer;
