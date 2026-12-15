class ProductivityWorkspace {
  constructor(dialog) {
    this.dialog = dialog;
    this.view = store.get('productivityView', 'dashboard');
    this.widgets = store.get('productivityWidgets', ['today', 'timer', 'habits', 'goals']);
    this.time = new ProductivityTime(this);
    this.lists = new ProductivityLists(this);
    this.forms = new ProjectEditor(this);
    this.content = dialog.querySelector('[data-productivity-content]');
    this.status = dialog.querySelector('[data-productivity-status]');
    this.generation = 0;
    this.busy = false;
  }

  request(action, data = {}) { return api('/api/productivity', { action, ...data }); }

  go(view) { this.view = view; store.set('productivityView', view); return this.render(); }

  async render() {
    const id = ++this.generation;
    this.dialog.querySelectorAll('[data-productivity-view]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.productivityView === this.view));
    });
    try {
      const views = {
        dashboard: () => this.dashboard(), time: () => this.time.render(), habits: () => this.lists.habits(),
        goals: () => this.lists.goals(), planner: () => this.lists.planner(), reminders: () => this.lists.reminders(),
      };
      const next = await (Object.hasOwn(views, this.view) ? views[this.view] : views.dashboard)();
      if (id === this.generation && this.dialog.isConnected) this.content.replaceChildren(next);
    } catch (error) {
      if (id === this.generation) this.status.textContent = error.message;
    }
  }

  async change(action, values = {}, propagate = false) {
    if (this.busy) {
      if (propagate) throw new Error('Wait for the current change to finish.');
      return;
    }
    this.busy = true;
    this.status.textContent = 'Saving…';
    try {
      await this.request(action, values);
      await this.render();
      this.status.textContent = 'Saved';
    } catch (error) {
      this.status.textContent = error.message;
      if (propagate) throw error;
    } finally { this.busy = false; }
  }

  async dashboard() {
    const today = projectDate(), root = projectNode('div', null, 'productivity-content');
    const layout = projectNode('div', null, 'productivity-widget-grid');
    const names = { today:'Today’s plan', timer:'Time tracked today', habits:'Today’s habits', goals:'Goal milestones' };
    const controls = projectNode('details'), summary = projectNode('summary', 'Customize dashboard');
    controls.append(summary);
    for (const [key, title] of Object.entries(names)) {
      const label = projectNode('label'), check = projectNode('input');
      check.type = 'checkbox'; check.checked = this.widgets.includes(key);
      check.onchange = () => {
        this.widgets = check.checked ? [...new Set([...this.widgets, key])]
          : this.widgets.filter(widget => widget !== key);
        store.set('productivityWidgets', this.widgets);
        this.render();
      };
      label.append(check, projectNode('span', title)); controls.append(label);
    }
    root.append(controls, layout);
    const loaded = await Promise.all(this.widgets.filter(key => Object.hasOwn(names, key)).map(async key => {
      const widget = projectNode('section', null, 'productivity-card');
      widget.append(projectNode('h3', names[key]));
      if (key === 'today') {
        const { items } = await this.request('planner', { start: today, end: today });
        widget.append(projectNode('strong', items.filter(item => item.done).length + ' / ' + items.length + ' complete'),
          projectButton('Open planner', () => this.go('planner')));
      } else if (key === 'timer') {
        const [start, end] = productivityRange(new Date(), 'day');
        const { seconds } = await this.request('report', { from: productivityMidnight(start), to: productivityMidnight(end) });
        widget.append(projectNode('strong', productivityDuration(seconds)), projectButton('Open timer', () => this.go('time')));
      } else if (key === 'habits') {
        const { habits } = await this.request('habits', { start: today, end: today, today });
        widget.append(projectNode('strong', habits.filter(habit => habit.days.includes(today)).length + ' / ' + habits.length + ' complete'),
          projectButton('Open habits', () => this.go('habits')));
      } else {
        const { goals } = await this.request('goals');
        const milestones = goals.flatMap(goal => goal.milestones);
        widget.append(projectNode('strong', milestones.filter(row => row.done).length + ' / ' + milestones.length + ' complete'),
          projectButton('Open goals', () => this.go('goals')));
      }
      return widget;
    }));
    layout.append(...loaded);
    return root;
  }
}

function openProductivity(initial) {
  if (D.role && D.role !== 'owner') return;
  if ($('#productivity-workspace')) {
    for (const button of $('#productivity-workspace').querySelectorAll('[data-productivity-view]'))
      if(button.dataset.productivityView===initial)button.click();
    return;
  }
  const dialog = overlay('productivity-workspace', `
    <header class="knowledge-head"><h2>Productivity</h2><button class="btn sm" data-close>Close</button></header>
    <nav class="project-toolbar" aria-label="Productivity views">
      <button class="btn sm" data-productivity-view="dashboard">Dashboard</button>
      <button class="btn sm" data-productivity-view="time">Time tracking</button>
      <button class="btn sm" data-productivity-view="habits">Habits</button>
      <button class="btn sm" data-productivity-view="goals">Goals</button>
      <button class="btn sm" data-productivity-view="planner">Planner</button>
      <button class="btn sm" data-productivity-view="reminders">Reminders</button>
    </nav>
    <div data-productivity-content></div><p data-productivity-status aria-live="polite"></p>
  `, 'productivity-dialog');
  const frame = dialog.querySelector('.dlg'), work = new ProductivityWorkspace(dialog), dismiss = dialog.close;
  frame.setAttribute('role','dialog'); frame.setAttribute('aria-label','Productivity'); frame.setAttribute('aria-modal','true');
  dialog.close = () => { if (!work.busy) { dismiss(); $('#fProductivity').focus(); } };
  dialog.querySelector('[data-close]').onclick = dialog.close;
  dialog.querySelectorAll('[data-productivity-view]').forEach(button => {
    button.onclick = () => work.go(button.dataset.productivityView);
  });
  if(typeof initial==='string')work.go(initial);else work.render();
}
$('#fProductivity').onclick = openProductivity;


const announcedProductivityAlerts = new Set();
async function showProductivityAlerts() {
  if (!D.role || D.role !== 'owner') return;
  const button = $('#fProductivity');
  try {
    const { inbox } = await api('/api/productivity', { action: 'notifications' });
    button.textContent = inbox.length ? 'Productivity · ' + inbox.length : 'Productivity';
    for (const entry of inbox.slice(0, 3).reverse()) {
      if (announcedProductivityAlerts.has(entry.id)) continue;
      announcedProductivityAlerts.add(entry.id);
      toast(entry.title + ' · ' + entry.body, 5500);
      break;
    }
  } catch (error) {
    button.title = 'Open personal productivity · alerts unavailable';
  }
}
setInterval(showProductivityAlerts, 25000);
