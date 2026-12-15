/* Project forms keep drafts in the dialog until the server confirms a change. */
class ProjectEditor {
  constructor(workspace) { this.work = workspace; }

  form(id, title, content, saveLabel = 'Save') {
    const dialog = overlay(id, '<h2></h2><form><div class="project-form-fields">' + content
      + '</div><p data-error aria-live="polite"></p><div class="btns">'
      + '<button class="btn sm" type="button" data-close>Close</button>'
      + '<button class="btn pri" type="submit">' + saveLabel + '</button></div></form>', 'project-editor');
    dialog.querySelector('h2').textContent = title;
    const frame = dialog.querySelector('.dlg'), form = dialog.querySelector('form');
    frame.setAttribute('role', 'dialog'); frame.setAttribute('aria-modal', 'true'); frame.setAttribute('aria-label', title);
    dialog.querySelector('[data-close]').onclick = dialog.close;
    form.querySelector('input,textarea,select')?.focus();
    return { dialog, form, error: dialog.querySelector('[data-error]') };
  }

  submit({ dialog, form, error }, callback) {
    let busy = false;
    const close = dialog.close, button = form.querySelector('[type="submit"]');
    dialog.close = () => { if (!busy) close(); };
    form.onsubmit = async event => {
      event.preventDefault();
      if (busy) return;
      busy = true; button.disabled = true; error.textContent = '';
      try {
        await callback(new FormData(form));
        close();
      } catch (failure) { error.textContent = failure.message; }
      finally { busy = false; button.disabled = false; }
    };
  }

  project(entity, templateOptions = []) {
    const editing = Boolean(entity);
    const setup = this.form('project-details', editing ? 'Edit project' : 'New project',
      '<label>Name <input name="name" required maxlength="100"></label>'
      + '<label>Description <textarea name="description" maxlength="12000"></textarea></label>'
      + (!editing && templateOptions.length ? '<label>Template <select name="template"><option value="">Blank project</option></select></label>' : ''),
    editing ? 'Save project' : 'Create project');
    const { form } = setup;
    form.elements.name.value = entity?.name || '';
    form.elements.description.value = entity?.description || '';
    if (!editing && templateOptions.length) {
      for (const template of templateOptions) form.elements.template.add(new Option(template.name, template.id));
      form.elements.template.onchange = () => { form.elements.description.disabled = Boolean(form.elements.template.value); };
    }
    this.submit(setup, async data => {
      const fields = { name: data.get('name'), description: data.get('description') || '' };
      if (editing) await this.work.mutate('edit', fields, true);
      else {
        const template = Number(data.get('template'));
        await this.work.create(template ? 'instantiate' : 'create', { ...fields, template });
      }
    });
    if (editing) this.deleteButton(setup, 'Delete project', 'Delete this project, its tasks and its history?',
      () => this.work.deleteProject());
  }

  options(element, rows, blank, current) {
    element.replaceChildren(new Option(blank, ''));
    for (const row of rows) element.add(new Option(row.name || row.title, String(row.id)));
    element.value = current ? String(current) : '';
  }

  task(task, overrides = {}) {
    const project = this.work.project;
    if (!project) return;
    const setup = this.form('project-task-editor', task ? 'Edit task' : 'New task', `
      <label>Title <input name="title" required maxlength="180"></label>
      <label>Description <textarea name="description" maxlength="60000"></textarea></label>
      <div class="project-form-grid">
        <label>Status <select name="status"></select></label>
        <label>Priority <select name="priority"></select></label>
        <label>Assignee <input name="assignee" maxlength="100"></label>
        <label>Points <input name="points" type="number" min="0" max="1000" step="1"></label>
        <label>Labels <input name="labels" placeholder="Separate labels with commas"></label>
        <label>Recurrence <select name="recurrence"><option value="">Never</option><option>daily</option>
          <option>weekly</option><option>monthly</option></select></label>
        <label>Start <input name="start" type="date"></label>
        <label>Due <input name="due" type="date"></label>
        <label class="project-check"><input name="notify_due" type="checkbox"> Remind at 9 AM on the due date</label>
        <label>Parent task <select name="parent"></select></label>
        <label>Milestone <select name="milestone"></select></label>
        <label>Sprint <select name="sprint"></select></label>
        <label>Prerequisites <select name="dependencies" multiple size="4"></select></label>
      </div>`, task ? 'Save task' : 'Create task');
    const { form, dialog, error } = setup, fields = form.elements;
    const values = { title: '', description: '', status: 'todo', priority: 'normal', assignee: '',
      points: 0, labels: [], recurrence: '', start: '', due: '', dependencies: [], ...task, ...overrides };
    for (const [key, status] of Object.entries(PROJECT_STATUSES)) fields.status.add(new Option(status, key));
    for (const priority of ['none','low','normal','high','urgent']) fields.priority.add(new Option(priority, priority));
    for (const name of ['title','description','status','priority','assignee','points','recurrence','start','due']) fields[name].value = values[name];
    fields.labels.value = values.labels.join(', ');
    fields.notify_due.checked = Boolean(values.notify_due);
    const peers = project.tasks.filter(row => row.id !== task?.id);
    this.options(fields.parent, peers, 'No parent', values.parent);
    this.options(fields.milestone, project.milestones, 'No milestone', values.milestone);
    this.options(fields.sprint, project.sprints, 'No sprint', values.sprint);
    for (const row of peers) fields.dependencies.add(new Option(row.title, String(row.id), false, values.dependencies.includes(row.id)));
    this.submit(setup, async data => {
      const payload = Object.fromEntries(data);
      for (const key of ['parent','sprint','milestone']) payload[key] = Number(payload[key]) || null;
      payload.points = Number(payload.points || 0);
      payload.notify_due = data.has('notify_due');
      payload.dependencies = data.getAll('dependencies').map(Number);
      payload.labels = payload.labels.split(',').map(label => label.trim()).filter(Boolean);
      if (task) payload.revision = task.revision;
      await this.work.mutate('save_task', { id: task?.id, task: payload }, true);
    });
    if (!task) return;
    this.deleteButton(setup, 'Delete task', 'Delete this task and its comments and attachment references?',
      () => this.work.mutate('delete_task', { id: task.id }, true));

    const details = projectNode('section', null, 'project-task-extras');
    error.before(details);
    const addSub = projectButton('Create subtask', () => { dialog.close(); this.task(null, { parent: task.id }); });
    error.before(addSub);
    const render = () => {
      const current = this.work.project?.tasks.find(row => row.id === task.id);
      if (!current || !dialog.isConnected) return;
      details.replaceChildren(projectNode('h3', 'Comments'));
      for (const note of current.comments) {
        const comment = projectNode('article');
        comment.append(projectNode('small', projectTimestamp(note.created)), projectNode('p', note.body));
        details.append(comment);
      }
      const commentEditor = projectNode('textarea');
      commentEditor.setAttribute('aria-label', 'New task comment');
      commentEditor.maxLength = 6000;
      details.append(commentEditor, projectButton('Add comment', async () => {
        const body = commentEditor.value.trim();
        if (!body) return;
        try { await this.work.mutate('comment', { id: task.id, body }, true); render(); }
        catch (failure) { error.textContent = failure.message; }
      }));
      details.append(projectNode('h3', 'Attachments'));
      for (const name of current.attachments) {
        const row = projectNode('div', null, 'project-attachment');
        const link = projectNode('a', name);
        link.href = '/asset/' + encodeURIComponent(name); link.download = name;
        row.append(link, projectButton('Remove', async () => {
          try { await this.work.mutate('detach', { id: task.id, name }, true); render(); }
          catch (failure) { error.textContent = failure.message; }
        }));
        details.append(row);
      }
      const file = projectNode('input'); file.type = 'file'; file.hidden = true;
      const add = projectButton('Attach file', () => file.click());
      file.onchange = async () => {
        if (!file.files[0]) return;
        add.disabled = true;
        try {
          const result = await upload(file.files[0]);
          await this.work.mutate('attach', { id: task.id, name: result.name }, true);
          render();
        } catch (failure) { error.textContent = failure.message; }
        finally { add.disabled = false; file.value = ''; }
      };
      details.append(file, add);
    };
    render();
  }

  deleteButton(setup, label, question, operation) {
    const button = projectButton(label, async () => {
      if (!(await confirmBox(question, 'Delete', true))) return;
      try { await operation(); setup.dialog.close(); }
      catch (error) { setup.error.textContent = error.message; }
    }, 'btn sm danger');
    setup.form.querySelector('.btns').prepend(button);
  }

  named(kind, item) {
    const builtin = kind === 'milestone';
    const label = builtin ? 'milestone' : 'sprint';
    const setup = this.form('project-named-item', (item ? 'Edit ' : 'New ') + label,
      '<label>Name <input name="name" maxlength="100" required></label>'
      + (builtin ? '<label>Due <input name="due" type="date"></label>'
        : '<label>Start <input name="start" type="date" required></label>'
        + '<label>End <input name="end" type="date" required></label>'
        + '<label>Goal <textarea name="goal" maxlength="6000"></textarea></label>'));
    const defaults = builtin ? {} : { start: projectDate(), end: projectDate(projectPlus(new Date(), 13)) };
    const state = { ...defaults, ...item };
    for (const name of Object.keys(state)) {
      const field = setup.form.elements.namedItem(name);
      if (field) field.value = state[name];
    }
    this.submit(setup, async fields => this.work.mutate(kind, { ...Object.fromEntries(fields), id: item?.id }, true));
    if (item) this.deleteButton(setup, 'Delete ' + label, 'Delete this ' + label + '? Its tasks will remain in the project.',
      () => this.work.mutate('delete_' + kind, { id: item.id }, true));
  }
}
