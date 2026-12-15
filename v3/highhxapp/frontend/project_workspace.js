class ProjectWorkspace {
  constructor(dialog) {
    this.dialog = dialog;
    this.project = null;
    this.catalog = { projects: [], templates: [] };
    this.view = store.get('projectView', 'dashboard');
    this.calendar = new Date();
    this.editor = new ProjectEditor(this);
    this.views = new ProjectViews(this);
    this.busy = false;
    this.generation = 0;
    this.picker = dialog.querySelector('[data-project-picker]');
    this.status = dialog.querySelector('[data-project-status]');
    this.body = dialog.querySelector('[data-project-content]');
    this.sprint = dialog.querySelector('[data-project-sprint]');
    this.search = dialog.querySelector('[data-project-search]');
  }

  request(action, data = {}) {
    return api('/api/projects', { action, project: this.project?.id, ...data });
  }

  async list() {
    this.catalog = await this.request('list');
    this.picker.replaceChildren(new Option('Choose a project', ''));
    for (const project of this.catalog.projects) this.picker.add(new Option(project.name, String(project.id)));
    this.picker.value = this.project?.id || '';
  }

  async open(id, clearFilters = true) {
    const generation = ++this.generation;
    const loaded = id ? await this.request('load', { project: id }) : null;
    if (generation !== this.generation) return;
    this.project = loaded;
    this.picker.value = loaded?.id || '';
    if (loaded) store.set('lastProject', loaded.id);
    const sprint = clearFilters ? '' : this.sprint.value;
    if (clearFilters) { this.search.value = ''; this.planArea=''; }
    this.sprint.replaceChildren(new Option('All sprints', ''), new Option('Unassigned', 'none'));
    for (const row of (loaded?.sprints || [])) this.sprint.add(new Option(row.name, String(row.id)));
    this.sprint.value = [...this.sprint.options].some(option => option.value === sprint) ? sprint : '';
    this.render();
  }

  async mutate(action, data, propagate = false) {
    if (!this.project || this.busy) {
      if (propagate) throw new Error('Wait for the current project change to finish.');
      return;
    }
    this.busy = true;
    this.status.textContent = 'Saving…';
    const id = this.project.id;
    try {
      await this.request(action, data);
      if (action === 'edit') await this.list();
      await this.open(id, false);
      this.status.textContent = 'Saved';
    } catch (error) {
      this.status.textContent = error.message;
      if (propagate) throw error;
    } finally { this.busy = false; }
  }

  async create(action, data) {
    if (this.busy) throw new Error('Wait for the current project change to finish.');
    this.busy = true;
    try {
      const { id } = await this.request(action, data);
      await this.list(); await this.open(id);
      this.status.textContent = 'Project saved';
    } finally { this.busy = false; }
  }

  async deleteProject() {
    if (this.busy) throw new Error('Wait for the current project change to finish.');
    this.busy = true;
    try {
      await this.request('delete_project');
      this.project = null;
      await this.list(); await this.open(this.catalog.projects[0]?.id);
      this.status.textContent = 'Project deleted';
    } finally { this.busy = false; }
  }

  filters() {
    const query = this.search.value.trim().toLowerCase(), sprint = this.sprint.value;
    return this.project.tasks.filter(task => (
      !sprint || (sprint === 'none' ? !task.sprint : task.sprint === Number(sprint))
    ) && [task.title, task.description, task.assignee, ...task.labels].some(field => field.toLowerCase().includes(query)));
  }

  render() {
    const project = this.project;
    this.body.replaceChildren();
    this.dialog.querySelectorAll('[data-project-required]').forEach(button => { button.disabled = !project; });
    this.dialog.querySelectorAll('[data-view]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.view === this.view));
    });
    if (!project) {
      this.body.append(projectNode('p', 'Create or open a project to work on tasks.'));
      return;
    }
    const heading = projectNode('header', null, 'project-heading');
    heading.append(projectNode('h2', project.name));
    if (project.description) heading.append(projectNode('p', project.description));
    this.body.append(heading);
    const available = {
      planner: () => this.views.planner(this.filters()),
      dashboard: () => this.views.dashboard(), board: () => this.views.board(this.filters()),
      list: () => this.views.list(this.filters()), calendar: () => this.views.calendar(this.filters()),
      timeline: () => this.views.timeline(this.filters()), dependencies: () => this.views.dependencies(this.filters()),
    };
    this.body.append((Object.hasOwn(available, this.view) ? available[this.view] : available.dashboard)());
  }

  async import(file) {
    if (!file) return;
    try {
      if (file.size > 12 * 1024 * 1024) throw new Error('Project JSON is limited to 12 MiB');
      const data = JSON.parse(await file.text());
      await this.create('import', { document: data.project || data });
    } catch (error) { this.status.textContent = error.message; }
  }

  async export() {
    if (!this.project) return;
    try {
      const exported = await this.request('export');
      const blob = new Blob([JSON.stringify({ format: 'highhx-project', version: 1, ...exported }, null, 2)],
        { type: 'application/json' });
      downloadCanvasFile(blob, this.project.name.replace(/[^\w-]+/g, '-') + '.project.json');
      this.status.textContent = 'Exported project data';
    } catch (error) { this.status.textContent = error.message; }
  }

  async template() {
    if (!this.project) return;
    const name = await promptBox('Name for this project template', this.project.name, 'Save template');
    if (!name) return;
    try {
      await this.mutate('template', { name }, true);
      await this.list();
      this.status.textContent = 'Template saved';
    } catch (error) { this.status.textContent = error.message; }
  }
}

async function openProjectWorkspace(options = {}) {
  if (D.role && D.role !== 'owner') return;
  if ($('#project-workspace')) {
    for (const button of $('#project-workspace').querySelectorAll('[data-view]'))
      if(button.dataset.view===options.view)button.click();
    return;
  }
  const dialog = overlay('project-workspace', `
    <header class="knowledge-head"><h2>Projects</h2>
      <label>Project <select aria-label="Project" data-project-picker></select></label>
      <button class="btn sm" data-action="new">New project</button>
      <button class="btn sm" data-action="edit" data-project-required>Project settings</button>
      <button class="btn sm" data-action="import">Import JSON</button>
      <button class="btn sm" data-action="export" data-project-required>Export JSON</button>
      <button class="btn sm" data-action="template" data-project-required>Save as template</button>
      <button class="btn sm" data-action="close">Close</button>
    </header>
    <div class="project-toolbar" aria-label="Project views">
      <button class="btn sm" data-view="dashboard">Dashboard</button><button class="btn sm" data-view="board">Board</button>
      <button class="btn sm" data-view="planner">Planner</button><button class="btn sm" data-view="list">Tasks</button><button class="btn sm" data-view="calendar">Calendar</button>
      <button class="btn sm" data-view="timeline">Timeline</button><button class="btn sm" data-view="dependencies">Dependencies</button>
      <label>Find tasks <input data-project-search></label>
      <label>Sprint <select aria-label="Filter by sprint" data-project-sprint></select></label>
      <button class="btn pri" data-action="task" data-project-required>New task</button>
    </div>
    <div class="project-content" data-project-content></div><p aria-live="polite" data-project-status></p>
    <input type="file" accept=".json" data-project-import hidden>
  `, 'project-dialog');
  const frame = dialog.querySelector('.dlg');
  frame.setAttribute('role', 'dialog'); frame.setAttribute('aria-modal', 'true'); frame.setAttribute('aria-label', 'Projects');
  const work = new ProjectWorkspace(dialog);
  const dismiss = dialog.close;
  dialog.close = () => { if (!work.busy) { dismiss(); $('#fProjects').focus(); } };
  const actions = {
    new: () => work.editor.project(null, work.catalog.templates), edit: () => work.editor.project(work.project),
    import: () => dialog.querySelector('[data-project-import]').click(), export: () => work.export(),
    template: () => work.template(), close: () => dialog.close(), task: () => work.editor.task(null,
      work.sprint.value && work.sprint.value !== 'none' ? { sprint: Number(work.sprint.value) } : {}),
  };
  dialog.onclick = event => {
    const view = event.target.closest('[data-view]');
    if (view) { work.view = view.dataset.view; store.set('projectView', work.view); work.render(); }
    const action = event.target.closest('[data-action]');
    if (action && !action.disabled) actions[action.dataset.action]?.();
  };
  work.search.oninput = () => work.render();
  work.sprint.onchange = () => work.render();
  work.picker.onchange = async () => {
    if (work.busy) { work.picker.value = work.project?.id || ''; return; }
    try { await work.open(Number(work.picker.value) || null); }
    catch (error) { work.status.textContent = error.message; }
  };
  dialog.querySelector('[data-project-import]').onchange = event => {
    work.import(event.target.files[0]); event.target.value = '';
  };
  if(options.view)work.view=options.view;
  work.render();
  try {
    await work.list();
    const last = options.project || store.get('lastProject');
    await work.open(work.catalog.projects.find(project => project.id === last)?.id || work.catalog.projects[0]?.id);
  } catch (error) { work.status.textContent = error.message; }
}
$('#fProjects').onclick = openProjectWorkspace;
