/* Project views render actual tasks and schedules from the local database. */
const PROJECT_STATUSES = { backlog: 'Backlog', todo: 'To do', doing: 'In progress', done: 'Done' };
const projectDate = (date = new Date()) => {
  const pad = value => String(value).padStart(2, '0');
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
};
const projectDay = value => new Date(value + 'T12:00:00');
const projectPlus = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
const projectNode = (type, text, css) => {
  const element = document.createElement(type);
  if (text !== null && text !== undefined) element.textContent = text;
  if (css) element.className = css;
  return element;
};
const projectButton = (text, handler, css = 'btn sm') => {
  const element = projectNode('button', text, css);
  element.type = 'button'; element.onclick = handler;
  return element;
};
const projectTimestamp = value => new Date(value).toLocaleString();

class ProjectViews {
  constructor(workspace) { this.work = workspace; }
  get state() { return this.work.project; }

  taskLink(task) {
    const button = projectButton(task.title, () => this.work.editor.task(task), 'project-task-link');
    button.title = task.title;
    return button;
  }

  card(task) {
    const article = projectNode('article', null, 'project-card');
    article.append(this.taskLink(task));
    const meta = [task.assignee, task.due, task.priority !== 'none' && task.priority,
      task.points ? task.points + ' pts' : ''].filter(Boolean).join(' · ');
    if (meta) article.append(projectNode('small', meta));
    if (task.labels.length) {
      const row = projectNode('div', null, 'project-labels');
      task.labels.forEach(label => row.append(projectNode('span', label)));
      article.append(row);
    }
    if (task.due && task.due < projectDate() && task.status !== 'done') article.classList.add('overdue');
    return article;
  }

  board(tasks) {
    const board = projectNode('div', null, 'project-board');
    for (const [key, title] of Object.entries(PROJECT_STATUSES)) {
      const lane = projectNode('section', null, 'project-lane');
      const matches = tasks.filter(task => task.status === key);
      lane.append(projectNode('h3', title + ' · ' + matches.length),
        projectButton('New task', () => this.work.editor.task(null, { status: key })));
      for (const task of matches) {
        const card = this.card(task);
        card.draggable = true;
        card.ondragstart = event => event.dataTransfer.setData('text/highhx-task', String(task.id));
        lane.append(card);
      }
      lane.ondragover = event => { if (event.dataTransfer.types.includes('text/highhx-task')) event.preventDefault(); };
      lane.ondrop = event => {
        const id = Number(event.dataTransfer.getData('text/highhx-task'));
        const task = this.state.tasks.find(row => row.id === id);
        if (!task || task.status === key) return;
        event.preventDefault();
        this.work.mutate('save_task', { id, task: { ...task, status: key } });
      };
      board.append(lane);
    }
    return board;
  }

  list(tasks) {
    const root = projectNode('div', null, 'project-task-list');
    if (!tasks.length) root.append(projectNode('p', 'No matching tasks.'));
    const byId = new Map(this.state.tasks.map(task => [task.id, task.title]));
    for (const task of tasks) {
      const row = projectNode('div', null, 'project-task-row');
      row.append(this.taskLink(task), projectNode('span', PROJECT_STATUSES[task.status]),
        projectNode('span', task.assignee || 'Unassigned'), projectNode('span', task.due || 'No due date'));
      if (task.parent) row.append(projectNode('small', 'Subtask of ' + (byId.get(task.parent) || 'a removed task')));
      root.append(row);
    }
    return root;
  }

  calendar(tasks) {
    const root = projectNode('div', null, 'project-calendar'), date = this.work.calendar;
    const nav = projectNode('header', null, 'knowledge-head');
    nav.append(projectButton('Previous month', () => this.shiftMonth(-1)),
      projectNode('h3', new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(date)),
      projectButton('Next month', () => this.shiftMonth(1)));
    root.append(nav);
    const grid = projectNode('div', null, 'project-calendar-grid');
    for (const day of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']) grid.append(projectNode('b', day));
    const first = new Date(date.getFullYear(), date.getMonth(), 1, 12);
    const begin = projectPlus(first, -((first.getDay() + 6) % 7));
    const byDate = new Map();
    for (const task of tasks) {
      for (const key of new Set([task.start, task.due])) {
        if (!key) continue;
        if (!byDate.has(key)) byDate.set(key, []);
        byDate.get(key).push(task);
      }
    }
    for (let i = 0; i < 42; i++) {
      const day = projectPlus(begin, i), value = projectDate(day);
      const cell = projectNode('section', null, 'project-calendar-cell');
      if (day.getMonth() !== date.getMonth()) cell.classList.add('outside');
      const add = projectButton(String(day.getDate()), () => this.work.editor.task(null, { due: value }), 'project-calendar-day');
      add.setAttribute('aria-label', 'Add task due ' + value);
      cell.append(add);
      for (const task of byDate.get(value) || []) cell.append(this.taskLink(task));
      grid.append(cell);
    }
    root.append(grid);
    return root;
  }

  shiftMonth(delta) {
    const date = this.work.calendar;
    this.work.calendar = new Date(date.getFullYear(), date.getMonth() + delta, 1, 12);
    this.work.render();
  }

  timeline(tasks) {
    const root = projectNode('div', null, 'project-timeline'), dates = this.state.schedule;
    if (!tasks.length || !dates.days) { root.append(projectNode('p', 'No scheduled tasks.')); return root; }
    const header = projectNode('header', null, 'knowledge-head');
    header.append(projectNode('h3', 'Dependency schedule'),
      projectNode('span', dates.origin + ' · ' + dates.days + ' calendar days'));
    root.append(header);
    const labels = new Map(this.state.tasks.map(task => [task.id, task.title]));
    for (const task of tasks) {
      const layout = dates.tasks[task.id];
      if (!layout) continue;
      const row = projectNode('div', null, 'project-time-row'), info = projectNode('div');
      info.append(this.taskLink(task));
      if (task.dependencies.length) info.append(projectNode('small',
        'After ' + task.dependencies.map(id => labels.get(id)).filter(Boolean).join(', ')));
      row.append(info);
      const track = projectNode('div', null, 'project-time-track');
      const active = projectNode('span', null, layout.critical ? 'critical' : '');
      active.style.left = (100 * layout.start / dates.days) + '%';
      active.style.width = (100 * (layout.end - layout.start) / dates.days) + '%';
      const from = projectDate(projectPlus(projectDay(dates.origin), layout.start));
      const through = projectDate(projectPlus(projectDay(dates.origin), layout.end - 1));
      active.title = from + ' to ' + through + (layout.critical ? ' · critical path' : '');
      active.setAttribute('aria-label', active.title);
      track.append(active); row.append(track); root.append(row);
    }
    return root;
  }

  dependencies(tasks) {
    const root = projectNode('div', null, 'project-dependencies');
    const all = new Map(this.state.tasks.map(task => [task.id, task]));
    const rows = tasks.filter(task => task.dependencies.length);
    if (!rows.length) root.append(projectNode('p', 'No prerequisites have been added to these tasks.'));
    for (const task of rows) {
      const row = projectNode('div', null, 'project-task-row');
      task.dependencies.map(id => all.get(id)).filter(Boolean).forEach(dependency => row.append(this.taskLink(dependency)));
      row.append(projectNode('span', '→'), this.taskLink(task));
      root.append(row);
    }
    return root;
  }

  dashboard() {
    const root = projectNode('div', null, 'project-dashboard');
    const { tasks, milestones, sprints, activity } = this.state;
    const done = tasks.filter(task => task.status === 'done');
    const overdue = tasks.filter(task => task.due && task.due < projectDate() && task.status !== 'done');
    const current = projectNode('section');
    current.append(projectNode('h3', 'Project progress'));
    const meters = projectNode('div', null, 'project-meters');
    for (const [label, value] of [['Tasks', tasks.length], ['Done', done.length], ['Overdue', overdue.length],
      ['Progress', tasks.length ? Math.round(100 * done.length / tasks.length) + '%' : '0%']]) {
      const meter = projectNode('div');
      meter.append(projectNode('strong', value), projectNode('small', label)); meters.append(meter);
    }
    current.append(meters);
    if (overdue.length) {
      current.append(projectNode('h4', 'Overdue tasks'));
      overdue.slice(0, 30).forEach(task => current.append(this.card(task)));
    }
    root.append(current);
    const milestone = projectNode('section');
    milestone.append(projectNode('h3', 'Milestones'), projectButton('New milestone', () => this.work.editor.named('milestone')));
    for (const item of milestones) {
      const included = tasks.filter(task => task.milestone === item.id);
      milestone.append(projectButton(item.name + (item.due ? ' · ' + item.due : '') + ' · '
        + included.filter(task => task.status === 'done').length + '/' + included.length,
        () => this.work.editor.named('milestone', item)));
    }
    root.append(milestone, this.sprints(sprints, tasks));
    const log = projectNode('section');
    log.append(projectNode('h3', 'Recent activity'));
    for (const event of activity) log.append(projectNode('p', projectTimestamp(event.happened) + ' · ' + event.summary));
    root.append(log);
    return root;
  }

  sprints(sprints, tasks) {
    const block = projectNode('section');
    block.append(projectNode('h3', 'Sprints'), projectButton('New sprint', () => this.work.editor.named('sprint')));
    const velocity = projectNode('div', null, 'project-velocity');
    const max = Math.max(1, ...sprints.map(sprint => this.velocity(sprint, tasks)));
    for (const sprint of sprints) {
      const points = this.velocity(sprint, tasks), row = projectNode('div', null, 'project-velocity-row');
      row.append(projectButton(sprint.name, () => this.work.editor.named('sprint', sprint)));
      const bar = projectNode('span', points + ' completed points');
      bar.style.setProperty('--sprint-width', (100 * points / max) + '%');
      row.append(bar, projectButton('Burndown', () => this.burndown(sprint, tasks)));
      velocity.append(row);
      if (sprint.goal) velocity.append(projectNode('p', sprint.goal));
    }
    block.append(velocity); return block;
  }

  velocity(sprint, tasks) {
    return tasks.filter(task => task.sprint === sprint.id && task.completed
      && projectDate(new Date(task.completed)) >= sprint.start && projectDate(new Date(task.completed)) <= sprint.end)
      .reduce((sum, task) => sum + task.points, 0);
  }

  burndown(sprint, tasks) {
    const rows = tasks.filter(task => task.sprint === sprint.id);
    const dialog = overlay('project-burndown', '<h2></h2><canvas width="650" height="240"></canvas><div class="canvas-list"></div><button class="btn sm" data-close>Close</button>', 'canvas-detail');
    dialog.querySelector('h2').textContent = sprint.name + ' burndown';
    dialog.querySelector('[data-close]').onclick = dialog.close;
    const values = [], total = rows.reduce((sum, task) => sum + task.points, 0);
    for (let date = projectDay(sprint.start); projectDate(date) <= sprint.end && values.length < 366; date = projectPlus(date, 1)) {
      const day = projectDate(date);
      if (day > projectDate()) break;
      const remaining = rows.filter(task => !task.completed || projectDate(new Date(task.completed)) > day)
        .reduce((sum, task) => sum + task.points, 0);
      values.push({ day, remaining });
    }
    const canvas = dialog.querySelector('canvas'), ctx = canvas.getContext('2d'), color = getComputedStyle(canvas);
    const left = 36, top = 20, width = canvas.width - 55, height = canvas.height - 47;
    const span = Math.max(1, Math.round((projectDay(sprint.end) - projectDay(sprint.start)) / 86400000));
    ctx.strokeStyle = color.getPropertyValue('--mute').trim(); ctx.beginPath();
    ctx.moveTo(left, top); ctx.lineTo(left, top + height); ctx.lineTo(left + width, top + height); ctx.stroke();
    ctx.setLineDash([5,4]); ctx.beginPath(); ctx.moveTo(left, top); ctx.lineTo(left + width, top + height); ctx.stroke();
    ctx.setLineDash([]); ctx.strokeStyle = color.getPropertyValue('--acc').trim(); ctx.lineWidth = 3;
    ctx.beginPath();
    values.forEach((row, i) => {
      const x = left + width * i / span, y = top + height * (1 - row.remaining / Math.max(1, total));
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
    ctx.stroke();
    const list = dialog.querySelector('.canvas-list');
    list.append(projectNode('small', 'Current sprint scope · ' + total + ' points at start of chart'));
    for (const row of values) list.append(projectNode('div', row.day + ' · ' + row.remaining + ' points remaining'));
    if (!values.length) list.append(projectNode('p', 'This sprint has not started.'));
  }
}

function captureTask(value){
  const match=value.trim().match(/^(.+?)\s+(today|tomorrow|next week|in \d{1,3} days?|(?:next )?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|\d{4}-\d\d-\d\d)$/i);
  if(!match)return {title:value.trim(),bucket:'Inbox'};
  const token=match[2].toLowerCase(),now=new Date();
  const day=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].indexOf(token.replace(/^next /,''));
  const delta=day>=0?((day-now.getDay()+7)%7||7):token==='today'?0:token==='tomorrow'?1:token==='next week'?7:parseInt(token.split(' ')[1]);
  return {title:match[1],due:/^\d/.test(token)?token:projectDate(projectPlus(now,delta)),bucket:'Inbox'};
}

ProjectViews.prototype.planner=function(tasks){
  const work=this.work,el=highhElement,btn=projectButton;
  const bar=(...children)=>el('div',{className:'project-toolbar',children});
  const field=(label,type='text')=>el('input',{attrs:{placeholder:label,'aria-label':label,type}});
  const root=el('section'),tabs=bar(),list=el('div',{className:'project-task-list'});
  const input=field('Capture · e.g. Send proposal tomorrow'),area=el('select',{attrs:{'aria-label':'Filter area'}});
  area.add(new Option('All areas',''));
  for(const name of new Set(tasks.map(t=>t.area).filter(Boolean)))area.add(new Option(name,name));
  area.value=work.planArea||'';
  if(area.selectedIndex<0)area.value='';
  const today=projectDate(),buckets=['Inbox','Anytime','Someday'];
  const choose=(task,bucket)=>work.mutate('plan_task',{...task,bucket});
  const capture=()=>{
    if(!input.value.trim())return;
    if(work.busy)return;
    const task=captureTask(input.value);
    work.planView='Inbox';
    work.planArea='';
    work.mutate('save_task',{task});
  };
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();capture();}};
  const filtered=()=>tasks.filter(t=>{
    if(area.value&&area.value!==t.area)return false;
    if(t.status==='done')return work.planView==='Completed';
    if(work.planView==='Today')return (t.due&&t.due<=today)||t.start===today;
    if(work.planView==='Upcoming')return t.due>today||t.start>today;
    if(work.planView==='All open')return true;
    return t.bucket===work.planView;
  });
  const draw=()=>{
    list.replaceChildren();
    for(const button of tabs.children)button.setAttribute('aria-pressed',button.textContent===work.planView);
    for(const task of filtered().sort((a,b)=>(a.due||'z').localeCompare(b.due||'z'))){
      const win=el('details'),name=field('Area'),check=field('New checklist item');
      name.value=task.area;
      const save=(checks=task.checks)=>work.mutate('plan_task',{...task,area:name.value,checks});
      const history=el('div');
      win.append(el('summary',{text:(task.area||'No area')+' · '+task.checks.filter(c=>c.done).length+'/'+task.checks.length+' steps'}),
        bar(name,btn('Set area',()=>save()),check,btn('Add step',()=>save([...task.checks,{title:check.value,done:false}]))));
      task.checks.forEach((c,i)=>{
        const box=el('input',{attrs:{type:'checkbox'}});box.checked=c.done;
        box.onchange=()=>save(task.checks.map((v,j)=>j===i?{...v,done:box.checked}:v));
        win.append(bar(el('label',{children:[box,document.createTextNode(c.title)]}),btn('Remove step',()=>save(task.checks.filter((_,j)=>j!==i)))));
      });
      win.append(bar(...buckets.filter(b=>b!==task.bucket).map(b=>btn('Move to '+b,()=>choose(task,b))),
        btn('Task history',async()=>{
          try{
            const result=await work.request('task_history',{id:task.id});
            history.replaceChildren(...result.events.map(r=>el('p',{text:projectTimestamp(r.happened)+' · '+r.summary})));
            if(!result.events.length)history.textContent='No tracked edits yet.';
          }catch(e){history.textContent=e.message;}
        })),history);
      const row=el('article',{children:[bar(this.taskLink(task),el('small',{text:task.completed?projectTimestamp(task.completed):task.due||'No deadline'}),
        btn(task.status==='done'?'Reopen':'Complete',()=>work.mutate('save_task',{id:task.id,task:{...task,status:task.status==='done'?'todo':'done'}}))),win]});
      row.draggable=true;row.ondragstart=e=>e.dataTransfer.setData('text/highhx-planner',String(task.id));list.append(row);
    }
    if(!list.children.length)list.append(el('p',{text:'No tasks in this view.'}));
  };
  work.planView ||= 'Inbox';
  for(const label of ['Inbox','Today','Upcoming','Anytime','Someday','All open','Completed']){
    const item=btn(label,()=>{work.planView=label;draw();});
    if(buckets.includes(label)){
      item.ondragover=e=>e.preventDefault();
      item.ondrop=e=>{e.preventDefault();const task=tasks.find(t=>t.id===Number(e.dataTransfer.getData('text/highhx-planner')));if(task)choose(task,label);};
    }
    tabs.append(item);
  }
  area.onchange=()=>{work.planArea=area.value;draw();};
  const calendar=btn('Export deadlines (.ics)',()=>{
    const rows=filtered().filter(t=>t.due);
    if(!rows.length){work.status.textContent='No deadlines in this list.';return;}
    const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//HIGHHXAPP//Tasks//EN'];
    for(const t of rows)lines.push('BEGIN:VEVENT','UID:'+t.uid+'@highhxapp','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+t.due.replaceAll('-',''),
      'SUMMARY:'+t.title.replace(/([\\;,])/g,'\\$1').replace(/[\r\n]+/g,'\\n'),'END:VEVENT');
    workspaceDownload([...lines,'END:VCALENDAR',''].join('\r\n'),'deadlines.ics','text/calendar');
  });
  const folder=field('Dedicated synced project folder'),pass=field('Passphrase · 14+ characters','password');
  const sync=btn('Sync tasks',async()=>{
    const secret=pass.value;pass.value='';
    const project=work.project;
    const known=new Map(project.tasks.map(t=>[t.id,t.uid]));
    const fields='uid title description status priority assignee labels start due recurrence points notify_due area bucket checks'.split(' ');
    const local=project.tasks.map(t=>({...Object.fromEntries(fields.map(k=>[k,t[k]])),parent:known.get(t.parent)||null,dependencies:t.dependencies.map(id=>known.get(id))}));
    if(!await confirmBox('Merge all tasks in this project with highhx-tasks.enc? Use one folder per project. Deletions, attachments, comments, milestones and sprint assignments stay local.','Merge'))return;
    sync.disabled=true;
    try{
      const updates=[];
      await mergeShelf(folder.value,secret,local,null,null,async remote=>{
        const result=new Map(local.map(t=>[t.uid,t]));
        for(const r of remote){
          if(!r||typeof r.title!=='string'||!Array.isArray(r.dependencies))throw Error('Invalid remote task.');
          const prior=result.get(r.uid);
          if(prior&&JSON.stringify(prior)===JSON.stringify(r))continue;
          if(prior&&!await confirmBox('Replace local task with shared version? Cancel publishes your local version.\n'+JSON.stringify(r,null,2),'Use shared'))continue;
          updates.push({...r,revision:project.tasks.find(t=>t.uid===r.uid)?.revision});result.set(r.uid,r);
        }
        if(updates.length&&!await confirmBox('Apply '+updates.length+' incoming tasks?\n'+updates.map(t=>t.title).join('\n'),'Apply'))throw Error('Sync cancelled.');
        return [...result.values()];
      },'tasks');
      if(work.project!==project)throw Error('Project changed. Sync again.');
      if(updates.length)await work.mutate('receive_tasks',{updates,confirm:true},true);
      work.status.textContent='Synced project tasks.';
    }catch(e){work.status.textContent=e.message;}
    finally{sync.disabled=false;}
  });
  root.append(tabs,bar(input,btn('Add to Inbox',capture),area,calendar),list,el('details',{children:[el('summary',{text:'Encrypted task sync · one project per folder'}),bar(folder,pass,sync)]}));
  draw();return root;
};
