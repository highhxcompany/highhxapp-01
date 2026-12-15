class ProductivityLists {
  constructor(workspace) {
    this.work = workspace;
    this.habitMonth = new Date();
    this.plannerDate = new Date();
    this.plannerPeriod = 'day';
  }

  habitsRange() {
    const [start, end] = productivityRange(this.habitMonth, 'month'), today = projectDate();
    return { start: projectDate(start), end: projectDate(projectPlus(end, -1)), today };
  }

  async habits() {
    const range = this.habitsRange(), { habits } = await this.work.request('habits', range);
    const root = projectNode('div', null, 'productivity-content');
    const nav = projectNode('header', null, 'knowledge-head');
    const shift = amount => {
      const shown = this.habitMonth;
      this.habitMonth = new Date(shown.getFullYear(), shown.getMonth() + amount, 1, 12);
      this.work.render();
    };
    nav.append(projectButton('Previous month', () => shift(-1)),
      projectNode('h3', this.habitMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })),
      projectButton('Next month', () => shift(1)), projectButton('New habit', () => this.editHabit()));
    root.append(nav);
    if (!habits.length) root.append(projectNode('p', 'No habits yet.'));
    for (const habit of habits) {
      const card = projectNode('section', null, 'productivity-card');
      const header = projectNode('header', null, 'knowledge-head');
      header.append(projectNode('h3', habit.name), projectButton('Edit habit', () => this.editHabit(habit)));
      card.append(header, projectNode('p', habit.current + ' day current streak · ' + habit.longest + ' day best'));
      const grid = projectNode('div', null, 'productivity-habit-grid');
      const first = projectDay(range.start);
      for (const name of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']) grid.append(projectNode('small', name));
      for (let offset = 0; offset < (first.getDay() + 6) % 7; offset++) grid.append(projectNode('span'));
      const checked = new Set(habit.days);
      for (let day = first; projectDate(day) <= range.end; day = projectPlus(day, 1)) {
        const value = projectDate(day);
        const cell = projectButton(String(day.getDate()), () =>
          this.work.change('habit_toggle', { id: habit.id, day: value, today: range.today }), 'btn sm');
        cell.setAttribute('aria-pressed', String(checked.has(value)));
        cell.setAttribute('aria-label', habit.name + ' on ' + value);
        cell.disabled = value > range.today || value < habit.added;
        grid.append(cell);
      }
      card.append(grid); root.append(card);
    }
    return root;
  }

  editHabit(habit) {
    const setup = this.work.forms.form('productivity-habit', habit ? 'Edit habit' : 'New habit',
      '<label>Name <input name="name" maxlength="100" required></label>');
    setup.form.elements.name.value = habit?.name || '';
    this.work.forms.submit(setup, async data =>
      this.work.change('habit_save', { id: habit?.id, name: data.get('name'), today: projectDate() }, true));
    if (habit) this.work.forms.deleteButton(setup, 'Delete habit', 'Delete this habit and its calendar history?',
      () => this.work.change('habit_delete', { id: habit.id }, true));
  }

  async goals() {
    const { goals } = await this.work.request('goals');
    const root = projectNode('div', null, 'productivity-content');
    root.append(projectButton('New goal', () => this.editGoal()));
    if (!goals.length) root.append(projectNode('p', 'No goals yet.'));
    for (const goal of goals) {
      const card = projectNode('section', null, 'productivity-card'), heading = projectNode('header', null, 'knowledge-head');
      heading.append(projectNode('h3', goal.name), projectButton('Edit goal', () => this.editGoal(goal)));
      card.append(heading);
      if (goal.details) card.append(projectNode('p', goal.details));
      if (goal.due) card.append(projectNode('small', 'Due ' + goal.due));
      const done = goal.milestones.filter(row => row.done).length;
      const meter = projectNode('progress');
      meter.max = Math.max(1, goal.milestones.length); meter.value = done;
      meter.setAttribute('aria-label', 'Milestone progress');
      card.append(meter, projectNode('small', done + ' / ' + goal.milestones.length + ' milestones'));
      for (const milestone of goal.milestones) {
        const row = projectNode('div', null, 'productivity-check-row'), label = projectNode('label');
        const check = projectNode('input'); check.type = 'checkbox'; check.checked = Boolean(milestone.done);
        check.onchange = () => this.work.change('goal_milestone_toggle', { id: milestone.id });
        label.append(check, projectNode('span', milestone.name));
        row.append(label, projectButton('Remove', async () => {
          if (await confirmBox('Remove this milestone?', 'Remove', true)) {
            this.work.change('goal_milestone_delete', { id: milestone.id });
          }
        }));
        card.append(row);
      }
      card.append(projectButton('Add milestone', async () => {
        const name = await promptBox('Milestone name');
        if (name) this.work.change('goal_milestone', { id: goal.id, name });
      }));
      root.append(card);
    }
    return root;
  }

  editGoal(goal) {
    const setup = this.work.forms.form('productivity-goal', goal ? 'Edit goal' : 'New goal',
      '<label>Name <input name="name" maxlength="120" required></label>'
      + '<label>Details <textarea name="details" maxlength="8000"></textarea></label>'
      + '<label>Due <input name="due" type="date"></label>');
    for (const field of ['name','details','due']) setup.form.elements[field].value = goal?.[field] || '';
    this.work.forms.submit(setup, data => this.work.change('goal_save',
      { id: goal?.id, ...Object.fromEntries(data) }, true));
    if (goal) this.work.forms.deleteButton(setup, 'Delete goal', 'Delete this goal and its milestones?',
      () => this.work.change('goal_delete', { id: goal.id }, true));
  }

  async reminders() {
    const { reminders, inbox } = await this.work.request('reminders');
    const root = projectNode('div', null, 'productivity-content');
    root.append(projectButton('New reminder', () => this.editReminder()));
    const upcoming = projectNode('section', null, 'productivity-card');
    upcoming.append(projectNode('h3', 'Schedules'));
    for (const row of reminders) {
      const item = projectNode('div', null, 'productivity-check-row');
      item.append(projectButton(row.title, () => this.editReminder(row), 'project-task-link'),
        projectNode('small', row.enabled ? row.wall.replace('T', ' ') + ' · ' + row.zone
          + (row.cadence ? ' · ' + row.cadence : '') : 'Delivered'));
      upcoming.append(item);
    }
    if (!reminders.length) upcoming.append(projectNode('p', 'No scheduled reminders.'));
    root.append(upcoming);
    const alerts = projectNode('section', null, 'productivity-card');
    alerts.append(projectNode('h3', 'Local inbox'));
    for (const row of inbox) {
      const item = projectNode('article', null, 'productivity-check-row');
      item.append(projectNode('b', row.title), projectNode('small',
        row.body + ' · ' + new Date(row.scheduled * 1000).toLocaleString()));
      if (!row.seen) item.append(projectButton('Mark read', () => this.work.change('notification_read', { id: row.id })));
      alerts.append(item);
    }
    if (!inbox.length) alerts.append(projectNode('p', 'No alerts yet.'));
    root.append(alerts);
    return root;
  }

  editReminder(reminder) {
    const setup = this.work.forms.form('productivity-reminder', reminder ? 'Edit reminder' : 'New reminder',
      '<label>Title <input name="title" maxlength="180" required></label>'
      + '<label>Local date and time <input name="local" type="datetime-local" required></label>'
      + '<label>Time zone <input name="zone" required maxlength="100"></label>'
      + '<label>Repeat <select name="cadence"><option value="">Never</option><option>daily</option>'
      + '<option>weekly</option><option>monthly</option></select></label>');
    const fields = setup.form.elements;
    fields.title.value = reminder?.title || '';
    const next = new Date(Date.now() + 3600000);
    fields.local.value = reminder?.wall || projectDate(next) + 'T'
      + String(next.getHours()).padStart(2,'0') + ':' + String(next.getMinutes()).padStart(2,'0');
    fields.zone.value = reminder?.zone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    fields.cadence.value = reminder?.cadence || '';
    this.work.forms.submit(setup, data => this.work.change('reminder_save',
      { id: reminder?.id, ...Object.fromEntries(data) }, true));
    if (reminder) this.work.forms.deleteButton(setup, 'Delete reminder', 'Delete this reminder schedule?',
      () => this.work.change('reminder_delete', { id: reminder.id }, true));
  }

  async planner() {
    const [start, next] = productivityRange(this.plannerDate, this.plannerPeriod), end = projectPlus(next, -1);
    const result = await this.work.request('planner', { start: projectDate(start), end: projectDate(end) });
    const root = projectNode('div', null, 'productivity-content');
    const nav = projectNode('header', null, 'knowledge-head'), mode = projectNode('select');
    mode.setAttribute('aria-label', 'Planner period');
    for (const [key, label] of [['day','Daily'],['week','Weekly'],['month','Monthly']]) mode.add(new Option(label, key));
    mode.value = this.plannerPeriod;
    mode.onchange = () => { this.plannerPeriod = mode.value; this.work.render(); };
    const shift = direction => {
      this.plannerDate = this.plannerPeriod === 'month' ? new Date(start.getFullYear(), start.getMonth() + direction, 1, 12)
        : projectPlus(start, direction * (this.plannerPeriod === 'week' ? 7 : 1));
      this.work.render();
    };
    nav.append(projectButton('Previous', () => shift(-1)), mode,
      projectNode('span', projectDate(start) + ' through ' + projectDate(end)), projectButton('Next', () => shift(1)),
      projectButton('Today', () => { this.plannerDate = new Date(); this.work.render(); }),
      projectButton('Add item', () => this.editPlan(null, projectDate(start))));
    root.append(nav);
    const grouped = new Map();
    for (const item of result.items) {
      if (!grouped.has(item.day)) grouped.set(item.day, []);
      grouped.get(item.day).push(item);
    }
    const grid = projectNode('div', null, 'productivity-planner-grid ' + this.plannerPeriod);
    for (let date = start; date < next; date = projectPlus(date, 1)) {
      const key = projectDate(date), card = projectNode('section', null, 'productivity-card');
      const label = date.toLocaleDateString(undefined, { weekday:'short', month:'short', day:'numeric' });
      card.append(projectButton(label, () => this.editPlan(null, key), 'project-task-link'));
      for (const item of grouped.get(key) || []) {
        const row = projectNode('div', null, 'productivity-check-row'), check = projectNode('input');
        check.type = 'checkbox'; check.checked = Boolean(item.done);
        check.setAttribute('aria-label', 'Complete ' + item.title);
        check.onchange = () => this.work.change('planner_toggle', { id: item.id });
        row.append(check, projectButton(item.title, () => this.editPlan(item), 'project-task-link'));
        card.append(row);
      }
      grid.append(card);
    }
    root.append(grid); return root;
  }

  editPlan(item, defaultDay) {
    const setup = this.work.forms.form('productivity-planner-item', item ? 'Edit plan item' : 'New plan item',
      '<label>Title <input name="title" maxlength="250" required></label><label>Day <input name="day" type="date" required></label>');
    setup.form.elements.title.value = item?.title || '';
    setup.form.elements.day.value = item?.day || defaultDay || projectDate();
    this.work.forms.submit(setup, data => this.work.change('planner_save',
      { id: item?.id, ...Object.fromEntries(data) }, true));
    if (item) this.work.forms.deleteButton(setup, 'Delete item', 'Delete this planner item?',
      () => this.work.change('planner_delete', { id: item.id }, true));
  }
}
