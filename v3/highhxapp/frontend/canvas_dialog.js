async function openCanvasWorkspace() {
  if ($('#canvas-workspace') || (D.role && D.role !== 'owner')) return;
  const dialog = overlay('canvas-workspace', `
    <header class="knowledge-head"><h2>Canvas</h2>
      <label>Board <select aria-label="Board" data-canvas-documents></select></label>
      <button class="btn sm" data-command="new">New board</button>
      <button class="btn sm" data-command="import">Import JSON Canvas</button>
      <button class="btn sm" data-command="close">Close</button>
    </header>
    <div class="canvas-toolbar" aria-label="Canvas tools">
      <button class="btn sm" data-tool="select" data-requires-canvas title="Select (V)">Select</button>
      <button class="btn sm" data-tool="pan" data-requires-canvas title="Pan (H or hold Space)">Pan</button>
      <button class="btn sm" data-tool="pen" data-requires-canvas title="Pen (P)">Pen</button>
      <button class="btn sm" data-tool="eraser" data-requires-canvas title="Eraser (E)">Eraser</button>
      <button class="btn sm" data-tool="connect" data-requires-canvas title="Connect (C)">Connect</button>
      <button class="btn sm" data-command="text" data-requires-canvas>Text</button>
      <button class="btn sm" data-command="sticky" data-requires-canvas>Sticky</button>
      <button class="btn sm" data-command="shape" data-requires-canvas>Shape</button>
      <button class="btn sm" data-command="note" data-requires-canvas>Note</button>
      <button class="btn sm" data-command="attachment" data-requires-canvas>File</button>
      <button class="btn sm" data-command="frame" data-requires-canvas>Frame</button>
      <button class="btn sm" data-command="arrange" data-selection>Arrange</button>
      <button class="btn sm" data-command="layers" data-requires-canvas>Layers</button>
      <button class="btn sm" data-command="edit" data-selection>Inspect</button>
      <button class="btn sm" data-command="delete" data-selection>Delete</button>
      <button class="btn sm" data-command="undo" title="Undo">Undo</button>
      <button class="btn sm" data-command="redo" title="Redo">Redo</button>
      <button class="btn sm" data-command="search" data-requires-canvas>Find</button>
      <button class="btn sm" data-command="export" data-requires-canvas>Export</button>
    </div>
    <div class="canvas-field">
      <canvas data-board tabindex="0" aria-label="Canvas board"></canvas>
      <canvas data-map width="180" height="115" aria-label="Canvas minimap"></canvas>
      <div class="canvas-empty"><p>Choose a board to continue.</p><button class="btn pri" data-command="new">New board</button></div>
    </div>
    <div class="canvas-toolbar canvas-bottom">
      <button class="btn sm" data-command="zoom-out" title="Zoom out">−</button>
      <span data-canvas-zoom>100%</span>
      <button class="btn sm" data-command="zoom-in" title="Zoom in">+</button>
      <button class="btn sm" data-command="fit" data-requires-canvas>Fit</button>
      <label><input type="checkbox" data-grid checked> Grid</label>
      <label><input type="checkbox" data-snap> Snap</label>
      <span class="canvas-status" data-canvas-status aria-live="polite"></span>
    </div>
    <input data-import type="file" accept=".canvas,.json" hidden>
    <input data-attachment type="file" multiple hidden>
  `, 'canvas-dialog');
  const frame = dialog.querySelector('.dlg');
  frame.setAttribute('role', 'dialog'); frame.setAttribute('aria-modal', 'true'); frame.setAttribute('aria-label', 'Canvas');
  const work = new CanvasWorkspace(dialog), tools = work.tools;
  const dismiss = dialog.close;
  dialog.close = async () => {
    if (work.changing || work.pointer || !(await work.flush())) return;
    work.observer.disconnect();
    dismiss(); $('#fCanvas').focus();
  };
  const update = () => {
    dialog.querySelector('.canvas-empty').hidden = Boolean(work.model);
    tools.updateControls();
  };
  const action = async (operation, value) => {
    await work.change(operation, value);
    update();
    if (work.name) store.set('lastCanvas', work.name);
  };
  const create = async file => {
    if (file) await work.importFile(file);
    else await work.create();
    update();
    if (work.name) store.set('lastCanvas', work.name);
  };
  const localMenu = (button, items) => {
    const bounds = button.getBoundingClientRect();
    menu(bounds.left, bounds.bottom + 3, items);
  };
  const commands = {
    new: () => create(), close: () => dialog.close(), import: () => dialog.querySelector('[data-import]').click(),
    text: () => tools.text(), sticky: () => tools.text('sticky'),
    shape: button => localMenu(button, [['Rectangle','rect'],['Ellipse','ellipse'],['Diamond','diamond']]
      .map(([label, kind]) => ({ label, run: () => tools.text(kind) }))),
    note: () => tools.chooseNote(), attachment: () => dialog.querySelector('[data-attachment]').click(),
    frame: () => { const node = tools.add('group', { label: 'Group' }); if (node) tools.inspect(node); },
    edit: () => tools.inspect(work.model.items()[0], work.model.edges.find(edge => edge.id === work.selectedEdge)),
    delete: () => tools.remove(), undo: () => tools.step(true), redo: () => tools.step(false),
    search: () => tools.search(), 'zoom-in': () => work.zoom(null, 1.2), 'zoom-out': () => work.zoom(null, 1/1.2),
    fit: () => work.fit(),
    layers: () => tools.layers(),
    arrange: button => localMenu(button, [
      ...[['Group','group'],['Ungroup','ungroup'],['Toggle lock','lock'],['Bring to front','front'],['Send to back','back'],
        ['Rotate 15°','rotate'],['Align left','align-x'],['Align top','align-y'],
        ['Distribute horizontally','distribute-x'],['Distribute vertically','distribute-y'],
      ].map(([label, command]) => ({ label, run: () => tools.arrange(command) })),
      '-', { label: 'Layout flowchart', run: () => tools.layout('flow') },
      { label: 'Layout mind map', run: () => tools.layout('radial') },
    ]),
    export: button => localMenu(button, [
      ...[['JSON Canvas','canvas'],['SVG','svg'],['PNG','png'],['PDF','pdf']]
        .map(([label, format]) => ({ label, run: () => exportCanvas(work, format) })),
      '-', { label: 'Save as a new board', run: async () => {
        const name = await promptBox('Name for the canvas copy', work.name.replace(/\.canvas$/, '') + ' copy', 'Save copy');
        if (!name || !work.model || work.changing) return;
        const document = work.model.snapshot();
        const originalModel = work.model;
        try {
          const saved = await api('/api/canvas', { action: 'create', title: name, document });
          await work.list();
          if (work.model === originalModel) work.inform('Saved a separate copy as ' + saved.name);
        } catch (error) { work.inform(error.message); }
      } },
      { label: 'Reopen from disk', run: async () => {
        if (!work.name || work.changing || work.saving) return;
        if (work.dirty && !await confirmBox('Discard this local canvas draft and reopen the saved file?', 'Discard draft', true)) return;
        clearTimeout(work.saveTimer);
        work.dirty = false;
        await action('load', { name: work.name });
      } },
    ]),
  };
  dialog.addEventListener('click', event => {
    const command = event.target.closest('[data-command]');
    const tool = event.target.closest('[data-tool]');
    if (command && !command.disabled) commands[command.dataset.command]?.(command);
    if (tool?.tagName === 'BUTTON' && !tool.disabled) { tools.tool(tool.dataset.tool); work.canvas.focus(); }
  });
  dialog.querySelector('[data-import]').onchange = event => {
    create(event.target.files[0]); event.target.value = '';
  };
  dialog.querySelector('[data-attachment]').onchange = event => {
    tools.addFiles([...event.target.files]); event.target.value = '';
  };
  dialog.querySelector('[data-grid]').onchange = event => { work.grid = event.target.checked; work.draw(); };
  dialog.querySelector('[data-snap]').onchange = event => { work.snap = event.target.checked; };
  work.picker.onchange = () => {
    if (work.picker.value) action('load', { name: work.picker.value });
    else work.picker.value = work.name || '';
  };
  update();
  try {
    await work.list();
    const last = store.get('lastCanvas', '');
    if ([...work.picker.options].some(option => option.value === last) && last) await action('load', { name: last });
    else work.inform('No board open');
    work.draw();
  } catch (error) { work.inform(error.message); }
}
$('#fCanvas').onclick = openCanvasWorkspace;
