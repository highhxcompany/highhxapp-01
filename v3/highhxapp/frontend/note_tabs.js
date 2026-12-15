/* Persist open-note paths separately from the editor's current document state. */
let noteTabs = store.get('noteTabs', []);
let switchingTab = false;

function remapNoteTabs(replace) {
  noteTabs = [...new Set(noteTabs.map(replace).filter(Boolean))];
  store.set('noteTabs', noteTabs);
  renderNoteTabs();
}

function replaceNoteTab(from, to) {
  remapNoteTabs(path => path === from ? to : path);
}
function rememberNoteTab(path) {
  if (!noteTabs.includes(path)) noteTabs.push(path);
  store.set('noteTabs', noteTabs);
}

function moveNoteTab(path,index) {
  const start=noteTabs.indexOf(path);
  if(start===-1||index<0||index>=noteTabs.length||start===index)return;
  noteTabs.splice(start,1);noteTabs.splice(index,0,path);
  store.set('noteTabs',noteTabs);
  renderNoteTabs();
}

function renderNoteTabs() {
  const nav = $('#note-tabs');
  nav.replaceChildren();
  nav.hidden = !noteTabs.length || (view !== 'note' && view !== 'empty');
  if (nav.hidden) return;
  noteTabs.forEach(path => {
    const title = noteBy(path)?.title || leafName(path).replace(/\.md$/i, '');
    const group = document.createElement('div');
    group.className = 'note-tab';
    group.dataset.tabPath=path;
    group.draggable=true;
    const format='application/x-highhx-note-tab';
    group.ondragstart=event=>{event.dataTransfer.setData(format,path);event.dataTransfer.effectAllowed='move';};
    group.ondragover=event=>{if(event.dataTransfer.types.includes(format))event.preventDefault();};
    group.ondrop=event=>{
      if(!event.dataTransfer.types.includes(format))return;
      event.preventDefault();moveNoteTab(event.dataTransfer.getData(format),noteTabs.indexOf(path));
    };
    const open = document.createElement('button');
    open.type = 'button';
    open.textContent = title;
    open.title = path;
    if (cur?.path === path) {
      open.setAttribute('aria-current', 'page');
      group.classList.add('current');
    }
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Close ' + title);
    open.onclick = () => switchNoteTab(path, false);
    open.onkeydown=event=>{
      if(!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
      event.preventDefault();
      moveNoteTab(path,noteTabs.indexOf(path)+(event.key==='ArrowLeft'?-1:1));
      [...nav.children].find(item=>item.dataset.tabPath===path)?.firstElementChild.focus();
    };
    close.onclick = () => switchNoteTab(path, true);
    group.append(open, close);
    nav.append(group);
  });
}

async function switchNoteTab(path, close) {
  if (switchingTab) return;
  switchingTab = true;
  try {
    if (!close) {
      await openNote(path);
      return;
    }
    if (cur?.path !== path) {
      remapNoteTabs(tab => tab === path ? null : tab);
      return;
    }
    await flush();
    if (dirty || cur?.hold) return;
    const neighbors = noteTabs;
    const next = neighbors[neighbors.indexOf(path) + 1] || neighbors[neighbors.indexOf(path) - 1];
    remapNoteTabs(tab => tab === path ? null : tab);
    if (next) await openNote(next);
    else { await leaveCurrent(); cur = null; showMain('empty'); renderTree(); }
  } finally {
    switchingTab = false;
  }
}

$('#fPeriod').onclick = event => {
  const rect = event.currentTarget.getBoundingClientRect();
  menu(rect.left, rect.top, [
    { label: 'This week', run: () => openPeriodic('week') },
    { label: 'This month', run: () => openPeriodic('month') },
  ]);
};

async function openPeriodic(period) {
  try {
    await flush();
    if (dirty || cur?.hold) return;
    const result = await api('/api/periodic', { period });
    expandFolder(parentFolder(result.path));
    await loadTree();
    await openNote(result.path);
  } catch (error) {
    toast(error.message);
  }
}
