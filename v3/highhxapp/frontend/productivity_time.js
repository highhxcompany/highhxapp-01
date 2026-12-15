/* Use local calendar boundaries and persist elapsed periods as UTC timestamps. */
function productivityRange(value, period) {
  const base = new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12);
  if (period === 'month') return [new Date(base.getFullYear(), base.getMonth(), 1, 12),
    new Date(base.getFullYear(), base.getMonth() + 1, 1, 12)];
  if (period === 'week') {
    const monday = projectPlus(base, -((base.getDay() + 6) % 7));
    return [monday, projectPlus(monday, 7)];
  }
  return [base, projectPlus(base, 1)];
}
const productivityMidnight = date => new Date(date.getFullYear(), date.getMonth(), date.getDate()).toISOString();

function productivityDuration(total) {
  const seconds = Math.max(0, Math.floor(total)), pad = value => String(value).padStart(2, '0');
  return Math.floor(seconds / 3600) + ':' + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60);
}

class ProductivityTime {
  constructor(workspace) {
    this.work = workspace;
    this.period = 'day';
    this.date = new Date();
  }

  async render() {
    const [begin, end] = productivityRange(this.date, this.period);
    const [timer, choices, report] = await Promise.all([
      this.work.request('timer'), this.work.request('choices'),
      this.work.request('report', { from: productivityMidnight(begin), to: productivityMidnight(end) }),
    ]);
    const active = timer.active, root = projectNode('div', null, 'productivity-content');
    if (active) {
      const timerCard = projectNode('section', null, 'productivity-card');
      timerCard.append(projectNode('h3', active.title),
        projectNode('p', [active.project_name, active.task_name].filter(Boolean).join(' · ')));
      const digits = projectNode('strong', null, 'productivity-clock');
      const anchor = performance.now();
      const clock = () => {
        if (!digits.isConnected) return false;
        const running = active.running_since === null ? 0 :
          Math.max(0, active.server_now - active.running_since + (performance.now() - anchor) / 1000);
        digits.textContent = productivityDuration(active.seconds + running);
        return true;
      };
      digits.textContent = productivityDuration(active.seconds + (active.running_since === null ? 0 : active.server_now - active.running_since));
      timerCard.append(digits);
      if (active.running_since !== null) {
        const interval = setInterval(() => { if (!clock()) clearInterval(interval); }, 250);
      }
      timerCard.append(projectButton(active.running_since === null ? 'Resume' : 'Pause',
        () => this.work.change(active.running_since === null ? 'resume' : 'pause')),
      projectButton('Stop', () => this.work.change('stop')));
      root.append(timerCard);
    }
    const actions = projectNode('section', null, 'productivity-card');
    actions.append(projectNode('h3', 'Time entries'));
    if (!active) actions.append(projectButton('Start timer', () => this.form(choices.projects, false)));
    actions.append(projectButton('Manual entry', () => this.form(choices.projects, true)));
    const pick = projectNode('select');
    pick.setAttribute('aria-label', 'Report period');
    for (const period of ['day','week','month']) pick.add(new Option(period[0].toUpperCase() + period.slice(1), period));
    pick.value = this.period;
    pick.onchange = () => { this.period = pick.value; this.work.render(); };
    const range = projectNode('div', null, 'knowledge-head');
    range.append(projectButton('Previous', () => this.shift(-1)), pick,
      projectNode('span', projectDate(begin) + ' through ' + projectDate(projectPlus(end, -1))),
      projectButton('Next', () => this.shift(1)));
    actions.append(range, projectNode('strong', 'Total ' + productivityDuration(report.seconds)));
    const list = projectNode('div', null, 'productivity-report');
    for (const row of report.rows) {
      const entry = projectNode('div');
      entry.append(projectNode('b', row.title),
        projectNode('small', [row.project_name, row.task_name].filter(Boolean).join(' · ')),
        projectNode('span', productivityDuration(row.seconds)));
      list.append(entry);
    }
    if (!report.rows.length) list.append(projectNode('p', 'No time in this period.'));
    actions.append(list, projectButton('Export CSV', () => this.export(report.rows, begin)));
    root.append(actions);
    return root;
  }

  shift(direction) {
    const [begin] = productivityRange(this.date, this.period);
    this.date = this.period === 'month' ? new Date(begin.getFullYear(), begin.getMonth() + direction, 1, 12)
      : projectPlus(begin, direction * (this.period === 'week' ? 7 : 1));
    this.work.render();
  }

  export(rows, begin) {
    const quote = value => {
      let printable = String(value);
      if (typeof value === 'string' && /^[\s]*[=+@-]/.test(printable)) printable = "'" + printable;
      return '"' + printable.replaceAll('"', '""') + '"';
    };
    const lines = [['Title','Project','Task','Seconds'], ...rows.map(row =>
      [row.title,row.project_name,row.task_name,row.seconds])];
    downloadCanvasFile(new Blob([lines.map(row => row.map(quote).join(',')).join('\r\n')], { type:'text/csv;charset=utf-8' }),
      'time-' + projectDate(begin) + '.csv');
  }

  form(projects, manual) {
    const localDateTime = date => projectDate(date) + 'T' + String(date.getHours()).padStart(2,'0') + ':'
      + String(date.getMinutes()).padStart(2,'0');
    const setup = this.work.forms.form('productivity-time-form', manual ? 'Log time manually' : 'Start time tracking',
      '<label>Label <input name="title" maxlength="180"></label>'
      + '<label>Project <select name="project"><option value="">Personal</option></select></label>'
      + '<label>Task <select name="task"><option value="">No task</option></select></label>'
      + (manual ? '<label>Start <input name="start" type="datetime-local" required></label>'
        + '<label>End <input name="end" type="datetime-local" required></label>' : ''));
    const fields = setup.form.elements;
    for (const project of projects) fields.project.add(new Option(project.name, String(project.id)));
    fields.project.onchange = () => {
      const project = projects.find(row => row.id === Number(fields.project.value));
      fields.task.replaceChildren(new Option('No task', ''));
      for (const task of project?.tasks || []) fields.task.add(new Option(task.title, String(task.id)));
    };
    if (manual) {
      const now = new Date();
      fields.start.value = localDateTime(new Date(now.getTime() - 3600000));
      fields.end.value = localDateTime(now);
    }
    this.work.forms.submit(setup, async data => {
      const result = { title: data.get('title'), project: Number(data.get('project')) || null,
        task: Number(data.get('task')) || null };
      if (manual) {
        result.start = new Date(data.get('start')).toISOString();
        result.end = new Date(data.get('end')).toISOString();
      }
      await this.work.change(manual ? 'manual' : 'start', result, true);
    });
  }
}
