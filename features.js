// Local demo features. Shared accounts, push delivery and server automation follow in the backend stage.
const DAILY_TASKS = ['Dust shelves', 'Clean floor', 'Refill drinks fridge', 'Refill gift card stand', 'Refill sunglasses stand', 'Refill toys stand'];
const TASK_ORDER = [0, 4, 3, 2, 5, 1];
const OPTIONAL_TASKS = ['Throw out bins', 'Clear cardboard', 'Fill and organise cupboard'];
const OPTIONAL_BONUS = 5;
let taskDate = isoDate(new Date());
let taskFilter = 'all';
let overviewStore = state.activeStoreId === 'all' ? '' : state.activeStoreId;
let hourSelection = new Set();
let hoursUser = '';
let hoursStore = '';
let photoDatabase;

function formatTime(value) {
  if (value === '24:00') return '12:00 am';
  const [hours, minutes] = value.split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2,'0')} ${hours < 12 ? 'am' : 'pm'}`;
}
function minutes(value) { const [h,m] = value.split(':').map(Number); return h*60+m; }
function decimalHours(shift) { return shift.end ? Math.max(0,(minutes(shift.end)-minutes(shift.start))/60) : 0; }
function displayHours(value) { return Number(value.toFixed(2)).toLocaleString('en-AU'); }
function storeOptions(selected, includeAll = true) {
  return `${includeAll ? `<option value="all" ${selected === 'all' ? 'selected' : ''}>All stores</option>` : ''}${STORES.map(store => `<option value="${store.id}" ${selected === store.id ? 'selected' : ''}>${store.name}</option>`).join('')}`;
}
function timePicker(className, value) {
  const select = document.createElement('select');
  select.className = className; select.required = true;
  const values = new Set([value]);
  for (let i=0;i<24*60;i+=15) values.add(`${String(Math.floor(i/60)).padStart(2,'0')}:${String(i%60).padStart(2,'0')}`);
  select.innerHTML = [...values].sort().map(time => `<option value="${time}" ${value === time ? 'selected' : ''}>${formatTime(time)}</option>`).join('');
  return select;
}
function staffingWarnings(shifts) {
  const results = [];
  shifts.forEach((shift,index) => shifts.slice(index+1).forEach(other => {
    if (shift.storeId === other.storeId && shift.date === other.date && shift.start < other.end && shift.end > other.start) results.push({shift,other});
  }));
  return results;
}
function dayIsClosed(date, storeId) {
  const now = new Date();
  const today = isoDate(now);
  if (date < today) return true;
  if (date > today) return false;
  const end = openingHours(parseLocalDate(date))[1];
  return now.getHours()*60+now.getMinutes() >= minutes(end);
}
function taskStatus(task) {
  if (task.status === 'done') return 'done';
  if (task.needsAssignment && !task.userId) return 'unassigned';
  if (task.optional) return dayIsClosed(task.date, task.storeId) ? 'not taken' : 'optional';
  return dayIsClosed(task.date, task.storeId) ? 'incomplete' : 'pending';
}
function scheduledTime(shift, position, count, template) {
  const start = minutes(shift.start), end = minutes(shift.end);
  const ideal = template === 1 ? end - Math.min(30,(end-start)/4) : start+(end-start)*(position+1)/(count+1);
  const value = Math.max(start,Math.min(end,Math.round(ideal/15)*15));
  return `${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`;
}
function syncDailyTasks(storeId, date) {
  syncCustomTasks(storeId, date);
  const shifts = state.shifts.filter(shift => shift.storeId === storeId && shift.date === date).sort((a,b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
  if (!shifts.length) {
    state.tasks = state.tasks.filter(task => task.storeId !== storeId || task.date !== date || task.status === 'done' || task.customRuleId);
    return;
  }
  const people = [...new Set(shifts.map(shift => shift.userId))];
  let cursor = 0;
  people.forEach((userId, personIndex) => {
    const count = Math.floor(DAILY_TASKS.length/people.length) + (personIndex < DAILY_TASKS.length%people.length ? 1 : 0);
    const templates = TASK_ORDER.slice(cursor,cursor+count); cursor += count;
    const working = shifts.filter(shift => shift.userId === userId);
    templates.forEach((template, position) => {
      const shift = working[Math.min(working.length-1,Math.floor(position*working.length/count))];
      const due = scheduledTime(shift,position,count,template);
      const existing = state.tasks.find(task => task.storeId === storeId && task.date === date && task.template === template && !task.optional);
      if (!existing) state.tasks.push({id:`daily-${storeId}-${date}-${template}`,storeId,date,title:DAILY_TASKS[template],template,userId,shiftId:shift.id,due,status:'pending'});
      else {
        existing.title = DAILY_TASKS[template];
        if (existing.status !== 'done' || existing.demo) {
          const transferred = existing.previousUserId && shifts.find(item => item.userId === existing.userId);
          if (!transferred) Object.assign(existing,{userId,shiftId:shift.id,due});
        }
      }
    });
  });
  OPTIONAL_TASKS.forEach((title,index) => {
    if (!state.tasks.some(task => task.storeId === storeId && task.date === date && task.optional && task.optionalTemplate === index)) {
      state.tasks.push({id:`optional-${storeId}-${date}-${index}`,storeId,date,title,optional:true,optionalTemplate:index,userId:null,due:openingHours(parseLocalDate(date))[1],status:'pending'});
    }
  });
}
function canCompleteTask(task) {
  if (!task || task.status === 'done' || task.date !== isoDate(new Date()) || dayIsClosed(task.date,task.storeId)) return false;
  if (task.optional) return (task.userId === currentUser().id || !task.userId && !task.customRuleId) && state.shifts.some(shift => shift.userId === currentUser().id && shift.storeId === task.storeId && shift.date === task.date);
  return task.userId === currentUser().id;
}
function migrateTaskRules() {
  if (state.taskRulesVersion === 2) return;
  const days = new Set(state.shifts.map(shift => `${shift.storeId}|${shift.date}`));
  days.forEach(key => syncDailyTasks(...key.split('|')));
  // Illustrative bonus work on existing sample days; never add completions to user-entered shifts.
  state.tasks.filter(task => task.optional && !task.userId).forEach(task => {
    const shifts = state.shifts.filter(shift => shift.demo && shift.date === task.date && shift.storeId === task.storeId);
    if (shifts.length && (parseLocalDate(task.date).getDate()+task.optionalTemplate)%3 === 0) {
      Object.assign(task,{userId:shifts[0].userId,status:'done',demo:true,photoDemo:true,completedAt:`${task.date}T${task.due}:00`});
    }
  });
  state.taskRulesVersion = 2; saveState();
}
function tasksFor(userId, storeId, inPeriod = true) {
  return state.tasks.filter(task => (!userId || task.userId === userId) && (!storeId || storeId === 'all' || task.storeId === storeId) && (!inPeriod || isDateInPeriod(parseLocalDate(task.date))));
}
function scoreDetails(tasks) {
  const settled = tasks.filter(task => !task.optional && taskStatus(task) !== 'pending' && taskStatus(task) !== 'unassigned');
  const bonus = tasks.filter(task => task.optional && task.status === 'done').length * OPTIONAL_BONUS;
  const base = settled.length ? Math.round(100*settled.filter(task => taskStatus(task) === 'done').length/settled.length) : null;
  return {base,bonus,total:base === null && !bonus ? null : (base || 0)+bonus};
}
function scoreFor(tasks) { return scoreDetails(tasks).total; }
function scoreMarkup(tasks) {
  const {base,bonus,total} = scoreDetails(tasks);
  return `<span class="score ${total === null ? '' : total > 100 ? 'gold-score' : total >= 85 ? 'good-score' : total >= 60 ? 'warn-score' : 'low-score'}" ${total > 100 ? 'aria-label="'+total+' points, outstanding bonus work"' : ''}>${total === null ? 'No history' : total > 100 ? `★ ${total} pts` : `${total}/100`}${bonus ? `<small class="bonus-breakdown">${base === null ? 'No required history' : `${base} core`} + ${bonus} bonus</small>` : ''}</span>`;
}
function notify(message) {
  const notice = document.querySelector('#rosterNotice'); notice.textContent = message;
  clearTimeout(notify.timer); notify.timer = setTimeout(() => notice.textContent = '',7000);
}

function seedDemoHistory() {
  state.users.find(user => user.id === 'u1').name = 'Manager';
  // Apply generic labels to existing browser data as well as fresh demo accounts.
  let staffNumber = 0;
  state.users.forEach(user => {
    if (user.role === 'employee') user.name = `Staff ${++staffNumber}`;
  });
  state.tasks ||= [];
  state.attendance ||= [];
  if (state.demoHistoryVersion === 1) return;
  const now = new Date();
  const first = new Date(now.getFullYear(),now.getMonth()-1,1);
  const end = startOfMonth(now);
  const ids = state.users.map(user => user.id);
  for (let date = first; date < end; date = addDays(date,1)) {
    const day = isoDate(date);
    const [open,close] = openingHours(date);
    const midpoint = date.getDay() === 0 ? '13:30' : '13:00';
    STORES.forEach((store,si) => {
      // Only fill empty dates, preserving any roster the user already entered.
      if (!state.shifts.some(shift => shift.storeId === store.id && shift.date === day)) {
        [[open,midpoint],[midpoint,close]].forEach(([start,finish],part) => {
          const shift = {id:`sample-${store.id}-${day}-${part}`,storeId:store.id,date:day,start,end:finish,userId:ids[(date.getDate()+si+part)%ids.length],role:'Shop floor',demo:true};
          state.shifts.push(shift);
          state.attendance.push({id:`clock-${shift.id}`,shiftId:shift.id,userId:shift.userId,storeId:store.id,date:day,start,end:finish,demo:true});
        });
      }
      syncDailyTasks(store.id,day);
      state.tasks.filter(task => task.storeId === store.id && task.date === day).forEach(task => {
        if (!task.id.startsWith('daily-')) return;
        const personIndex = ids.indexOf(task.userId);
        const finished = (date.getDate()*7+task.template*3+si)%10 >= personIndex;
        Object.assign(task,{demo:true,status:finished ? 'done' : 'pending',completedAt:finished ? `${day}T${task.due}:00` : null,photoDemo:finished});
      });
    });
  }
  STORES.forEach(store => state.publishedPeriods.push(`${store.id}:month:${isoDate(first)}`));
  state.publishedPeriods = [...new Set(state.publishedPeriods)];
  state.demoHistoryVersion = 1;
  state.demoHistoryMonth = isoDate(first);
  // Today's real demo roster gets a checklist too; do not create extra future shifts.
  const days = new Set(state.shifts.map(shift => `${shift.storeId}|${shift.date}`));
  days.forEach(key => syncDailyTasks(...key.split('|')));
  saveState();
}

function renderDashboard() {
  if (!isManager()) {
    const today = isoDate(new Date());
    const shifts = state.shifts.filter(shift => shift.userId === currentUser().id && shift.date === today);
    const tasks = tasksFor(currentUser().id,'all',false).filter(task => task.date === today);
    els.dashboardView.innerHTML = `<section class="card welcome-card"><p class="eyebrow">My day</p><h2>Hello, ${escapeHtml(currentUser().name)}</h2><p>${shifts.length ? shifts.map(shift => `${STORES.find(store => store.id === shift.storeId).name}: ${formatTime(shift.start)}–${formatTime(shift.end)}`).join('<br>') : 'You have no shifts today.'}</p><div class="button-row"><button class="primary-button" data-go="tasks">Open my checklist</button><button class="secondary-button" data-go="roster">My roster</button></div></section>
      <div class="grid metrics-grid compact-metrics"><article class="card metric"><span>Today’s tasks</span><strong>${tasks.filter(task => !task.optional && taskStatus(task) === 'done').length}/${tasks.filter(task=>!task.optional).length}</strong><p>Photo proof for every completion</p></article><article class="card metric"><span>Current week</span><button class="hours-link" data-hours="${currentUser().id}" data-store="all">${displayHours(weeklyScheduledHours(currentUser().id,'all'))} h</button><p>Scheduled · tap to select worked days</p></article><article class="card metric"><span>Task score for selected period</span>${scoreMarkup(tasksFor(currentUser().id,'all'))}<p>Core completion + optional bonus points</p></article></div>`;
    return;
  }
  els.dashboardView.innerHTML = `<section class="card welcome-card"><p class="eyebrow">Manager workspace</p><h2>Four stores. One clear view.</h2><p class="muted">Choose a store to review the team, hours and daily task completion.</p><div class="button-row"><button class="primary-button" data-go="team">Overview · select store</button><button class="secondary-button" data-go="roster">Plan roster</button><button class="secondary-button" id="lastMonth">Explore last month’s sample data</button></div></section>
    <div class="grid store-grid">${STORES.map(store => {
      const tasks = tasksFor('',store.id);
      const completed = tasks.filter(task => !task.optional && taskStatus(task) === 'done').length;
      const shifts = state.shifts.filter(shift => shift.storeId === store.id && isDateInPeriod(parseLocalDate(shift.date)));
      const warnings = staffingWarnings(shifts);
      return `<article class="card store-summary"><p class="eyebrow">Store overview</p><h2>${store.name}</h2><div class="store-stats"><div><strong>${completed}/${tasks.filter(task=>!task.optional).length}</strong><span>tasks done</span></div><div><strong>${displayHours(shifts.reduce((sum,shift) => sum+decimalHours(shift),0))} h</strong><span>scheduled in period</span></div></div>${scoreMarkup(tasks.filter(task=>!task.optional))}<p class="muted">${warnings.length ? `${warnings.length} duplicate staffing alerts` : 'No duplicate staffing alerts'}</p><button class="secondary-button" data-overview="${store.id}">Overview</button></article>`;
    }).join('')}</div><section class="card"><h2>A simpler daily routine</h2><div class="routine-grid"><div><strong>One assigned checklist</strong><p class="muted">Six daily tasks split across the roster. Each person sees what they own.</p></div><div><strong>Photo evidence and handover</strong><p class="muted">Finish with a photo; request a task transfer when help is needed.</p></div><div><strong>Reward extra effort</strong><p class="muted">Required work sets your core score. Optional jobs earn 5 bonus points each, with a gold glow above 100.</p></div></div></section>`;
  document.querySelector('#lastMonth').onclick = () => {
    state.periodMode='month'; state.periodStart=new Date(new Date().getFullYear(),new Date().getMonth()-1,1).toISOString();
    state.currentView='team'; overviewStore=''; saveState(); render();
  };
}
function weeklyScheduledHours(userId, storeId) {
  const start = startOfWeek(new Date()); const end = addDays(start,7);
  return state.shifts.filter(shift => shift.userId === userId && (storeId === 'all' || shift.storeId === storeId) && parseLocalDate(shift.date) >= start && parseLocalDate(shift.date) < end).reduce((sum,shift) => sum+decimalHours(shift),0);
}
function renderTeam() {
  if (!isManager()) {els.teamView.innerHTML=''; return;}
  const store = STORES.find(item => item.id === overviewStore);
  if (!store) {
    els.teamView.innerHTML=`<section class="card"><p class="eyebrow">Overview</p><h2>Select a store</h2><p class="muted">Review staff profiles, task scores and weekly hours for one store at a time.</p><div class="grid store-grid">${STORES.map(item => `<button class="store-choice" data-overview="${item.id}">${item.name}<span>Open staff overview</span></button>`).join('')}</div></section>`;
    return;
  }
  const shifts = state.shifts.filter(shift => shift.storeId === store.id && isDateInPeriod(parseLocalDate(shift.date)));
  const warnings = staffingWarnings(shifts);
  const tasks = tasksFor('',store.id);
  els.teamView.innerHTML=`<section class="card"><div class="toolbar"><div><p class="eyebrow">Staff and daily work</p><h2>${store.name} overview</h2><p class="muted">Task scores: ${periodRangeLabel()}. Weekly hours: ${formatDate(startOfWeek(new Date()))}–${formatDate(addDays(startOfWeek(new Date()),6))}.</p></div><div class="field"><label for="overviewStore">Overview store</label><select id="overviewStore">${storeOptions(store.id,false)}</select></div></div>
    <p class="demo-banner">Last month contains generated sample shifts, clock records and task outcomes. These are not real staff performance records.</p>
    <div class="grid metrics-grid compact-metrics"><article class="metric"><span>Tasks finished</span><strong>${tasks.filter(task => !task.optional && taskStatus(task)==='done').length}/${tasks.filter(task=>!task.optional).length}</strong></article><article class="metric"><span>Incomplete at close</span><strong>${tasks.filter(task => taskStatus(task)==='incomplete').length}</strong></article><article class="metric"><span>Store completion score</span>${scoreMarkup(tasks.filter(task=>!task.optional))}</article></div>
    ${warnings.length ? `<div class="alert-box"><strong>Duplicate staffing alerts</strong>${warnings.map(({shift,other})=>`<p>${formatDate(parseLocalDate(shift.date))}: ${escapeHtml(state.users.find(user => user.id===shift.userId).name)} and ${escapeHtml(state.users.find(user => user.id===other.userId).name)} overlap. <button class="text-button" data-edit-date="${shift.date}" data-edit-store="${store.id}">Review date</button></p>`).join('')}</div>` : ''}
    <div class="staff-table-wrap"><table class="staff-table"><thead><tr><th>Team member</th><th>Task score</th><th>Done / incomplete</th><th>Current week</th><th>Profile</th></tr></thead><tbody>${state.users.map(user => {
      const own = tasks.filter(task => task.userId===user.id);
      return `<tr><td><strong>${escapeHtml(user.name)}</strong><small>${user.role === 'manager' ? 'Manager · can work shifts' : 'Teammate'}</small></td><td>${scoreMarkup(own)}</td><td>${own.filter(task => !task.optional && taskStatus(task)==='done').length} done · ${own.filter(task => taskStatus(task)==='incomplete').length} incomplete</td><td><button class="hours-link" data-hours="${user.id}" data-store="${store.id}">${displayHours(weeklyScheduledHours(user.id,store.id))} h</button><small>Scheduled · select worked days</small></td><td><button class="secondary-button" data-profile="${user.id}" data-store="${store.id}">View profile</button></td></tr>`;
    }).join('')}</tbody></table></div>
    <p class="muted score-explainer">Core score = required tasks finished ÷ settled required tasks × 100. Each optional task adds 5 points; skipping optional work never reduces your score. Scores above 100 glow gold. Pending required work is excluded until close. Sample history is illustrative.</p>
    <h3>Daily completion · ${periodRangeLabel()}</h3><div class="task-history-grid">${daysInPeriod().map(date => {
      const own = tasks.filter(task => !task.optional && task.date===isoDate(date)); const done=own.filter(task => !task.optional && taskStatus(task)==='done').length;
      return `<button class="history-day ${!own.length ? '' : done===own.length ? 'history-green' : done/own.length >= .6 ? 'history-yellow' : 'history-red'}" data-history="${isoDate(date)}" data-store="${store.id}"><strong>${date.getDate()}</strong><span>${done}/${own.length}</span></button>`;
    }).join('')}</div>
    </section>`;
  document.querySelector('#overviewStore').onchange=event=>{overviewStore=event.target.value; state.activeStoreId=overviewStore; saveState(); render();};
}
function openDetail(title,html) {
  document.querySelector('#detailTitle').textContent=title;
  document.querySelector('#detailBody').innerHTML=html;
  const dialog=document.querySelector('#detailDialog'); if (!dialog.open) dialog.showModal();
}
function taskRecords(tasks) {
  if (!tasks.length) return '<p class="muted">No tasks for this period.</p>';
  return `<div class="record-list">${[...tasks].sort((a,b)=>b.date.localeCompare(a.date)).map(task=>`<article class="task-record"><div><strong>${escapeHtml(task.title)}${task.optional ? ' · Optional +5 points' : ''}</strong>${task.description ? `<p>${escapeHtml(task.description)}</p>` : ''}<p>${formatDate(parseLocalDate(task.date))} · ${escapeHtml(state.users.find(user=>user.id===task.userId)?.name || '')} · ${formatTime(task.due)}</p></div><span class="chip ${taskStatus(task)==='incomplete' ? 'rose' : ''}">${taskStatus(task)}</span>${task.photoDemo ? '<small>Sample outcome · demonstration evidence</small>' : task.photoKey ? `<button class="text-button" data-photo="${task.id}">View photo</button>` : ''}</article>`).join('')}</div>`;
}
function openProfile(userId,storeId) {
  if (!isManager()) return;
  const user=state.users.find(user=>user.id===userId); const tasks=tasksFor(userId,storeId);
  openDetail(`${user.name} · ${STORES.find(store=>store.id===storeId).name}`,`<div class="profile-top">${scoreMarkup(tasks)}<p class="muted">Task score for ${periodRangeLabel()}</p><button class="hours-link" data-hours="${userId}" data-store="${storeId}">${displayHours(weeklyScheduledHours(userId,storeId))} h scheduled this week</button></div><h3>Assigned tasks and outcomes</h3>${taskRecords(tasks)}`);
}
function openHours(userId,storeId) {
  if (!isManager() && userId!==currentUser().id) return;
  hoursUser=userId; hoursStore=storeId; hourSelection=new Set();
  const user=state.users.find(user=>user.id===userId);
  openDetail(`${user.name} · hours`, `<p class="muted">Current week: <strong>${displayHours(weeklyScheduledHours(userId,storeId))} scheduled hours</strong>. Select days to total recorded worked hours. Days without a clock record show 0 worked hours.</p>
    <div class="form-grid"><div class="field"><label for="hoursFrom">From date</label><input id="hoursFrom" type="date" value="${isoDate(getPeriodStart())}" /></div><div class="field"><label for="hoursTo">Until date</label><input id="hoursTo" type="date" value="${isoDate(daysInPeriod().at(-1))}" /></div></div><div class="button-row hours-actions"><button class="secondary-button" id="showHourDays">Show days</button><button class="secondary-button" id="selectHourDays">Select all shown</button></div><div id="hourDays" class="hour-days"></div><button id="confirmHours" class="primary-button">Confirm selected days</button><div id="hoursResult" role="status" aria-live="polite"></div>`);
  document.querySelector('#showHourDays').onclick=renderHourDays;
  document.querySelector('#selectHourDays').onclick=()=>{document.querySelectorAll('[data-hour-day]').forEach(input=>{input.checked=true; hourSelection.add(input.value);});};
  document.querySelector('#confirmHours').onclick=()=>{
    const attendance=state.attendance.filter(entry=>entry.userId===hoursUser && (hoursStore==='all' || entry.storeId===hoursStore) && hourSelection.has(entry.date));
    const shifts=state.shifts.filter(entry=>entry.userId===hoursUser && (hoursStore==='all' || entry.storeId===hoursStore) && hourSelection.has(entry.date));
    const worked=attendance.reduce((sum,entry)=>sum+decimalHours(entry),0); const planned=shifts.reduce((sum,entry)=>sum+decimalHours(entry),0);
    document.querySelector('#hoursResult').innerHTML=`<div class="hours-result"><strong>${displayHours(worked)} hours worked</strong><p>${hourSelection.size} selected day(s) · ${displayHours(planned)} scheduled hours.</p>${attendance.some(entry=>entry.demo) ? '<p>Includes sample clock records from last month.</p>' : ''}<p>${[...hourSelection].sort().map(date=>formatDate(parseLocalDate(date))).join(', ') || 'No days selected.'}</p></div>`;
  };
  renderHourDays();
}
function renderHourDays() {
  const from=document.querySelector('#hoursFrom').value; const to=document.querySelector('#hoursTo').value;
  if (!from || !to || from>to) {document.querySelector('#hourDays').textContent='Choose a valid date range.'; return;}
  hourSelection.clear(); document.querySelector('#hoursResult').textContent='';
  const dates=[]; for(let date=parseLocalDate(from);date<=parseLocalDate(to) && dates.length<366;date=addDays(date,1)) dates.push(isoDate(date));
  document.querySelector('#hourDays').innerHTML=dates.map(date=>{
    const records=state.attendance.filter(entry=>entry.userId===hoursUser && (hoursStore==='all' || entry.storeId===hoursStore) && entry.date===date);
    return `<label class="hour-day"><input type="checkbox" data-hour-day value="${date}" /><span>${formatDate(parseLocalDate(date))}<small>${displayHours(records.reduce((sum,entry)=>sum+decimalHours(entry),0))} h worked${records.some(entry=>entry.demo) ? ' · sample' : ''}</small></span></label>`;
  }).join('');
  document.querySelectorAll('[data-hour-day]').forEach(input=>input.onchange=()=>{input.checked?hourSelection.add(input.value):hourSelection.delete(input.value);});
}

function renderTasks() {
  const host=document.querySelector('#tasksView');
  const assigned=tasksFor(isManager() ? '' : currentUser().id,state.activeStoreId,false).filter(task=>!task.optional && task.date===taskDate).sort((a,b)=>a.due.localeCompare(b.due));
  const own=assigned.filter(task=>taskFilter==='all' || (taskFilter==='done' ? taskStatus(task)==='done' : taskStatus(task)!=='done'));
  const optional=state.tasks.filter(task=>task.optional && task.date===taskDate && (state.activeStoreId==='all' || task.storeId===state.activeStoreId) && (isManager() || task.userId===currentUser().id || !task.userId && !task.customRuleId && state.shifts.some(shift=>shift.userId===currentUser().id && shift.date===taskDate && shift.storeId===task.storeId)));
  const incoming=state.tasks.filter(task=>task.transferTo===currentUser().id && task.date===taskDate && taskStatus(task)==='pending');
  const today=isoDate(new Date());
  const todayShifts=state.shifts.filter(shift=>shift.userId===currentUser().id && shift.date===today);
  const active=state.attendance.find(entry=>entry.userId===currentUser().id && !entry.end);
  host.innerHTML=`<section class="card"><div class="toolbar"><div><p class="eyebrow">Daily routine</p><h2>${isManager() ? 'Team daily checklist' : 'My daily checklist'}</h2><p class="muted">Your six daily tasks are split evenly between the people working, with morning displays and afternoon restocking and floor cleaning. Finish each task with a photo.</p></div>${isManager() ? '<button class="primary-button" id="createTask">Create task</button>' : ''}<div class="field"><label for="taskDate">Task date</label><div class="task-date-controls"><input id="taskDate" type="date" value="${taskDate}" /><button type="button" class="secondary-button" id="tasksToday">Today</button></div></div></div>
    ${todayShifts.length ? `<div class="clock-panel"><span>${active ? `Clocked in at ${formatTime(active.start)}` : 'Record your shift attendance today'}</span><button class="secondary-button" id="clockToggle">${active ? 'Clock out' : 'Clock in'}</button></div>` : ''}
    <div class="progress-summary"><strong>${assigned.filter(task=>taskStatus(task)==='done').length}/${assigned.length} complete</strong><progress max="${assigned.length || 1}" value="${assigned.filter(task=>taskStatus(task)==='done').length}"></progress></div>
    <div class="task-filters" aria-label="Filter required tasks">${[['all','All',assigned.length],['unfinished','To do',assigned.filter(task=>taskStatus(task)!=='done').length],['done','Done',assigned.filter(task=>taskStatus(task)==='done').length]].map(([value,label,count])=>`<button type="button" class="secondary-button ${taskFilter===value?'selected':''}" data-task-filter="${value}" aria-pressed="${taskFilter===value}">${label} <span>${count}</span></button>`).join('')}</div>
    ${incoming.length ? `<section class="transfer-panel"><h3>Task transfer requests</h3>${incoming.map(task=>`<p>${escapeHtml(task.title)} from ${escapeHtml(state.users.find(user=>user.id===task.userId).name)} <button class="secondary-button" data-accept-task="${task.id}">Accept</button> <button class="secondary-button" data-decline-task="${task.id}">Decline</button></p>`).join('')}</section>` : ''}
    <div class="task-grid">${own.length ? own.map(task=>{
      const status=taskStatus(task); const user=state.users.find(user=>user.id===task.userId);
      return `<article class="task-tile ${status}"><div class="toolbar"><span class="chip ${status==='done' ? 'good' : 'rose'}">${status}</span><span class="muted">${STORES.find(store=>store.id===task.storeId).name}</span></div><h3>${escapeHtml(task.title)}</h3>${task.description ? `<p class="task-description">${escapeHtml(task.description)}</p>` : ''}<p>${escapeHtml(user?.name || (task.customRuleId ? 'Unassigned · manager to assign' : 'Anyone working at this store'))} · ${task.optional ? 'optional before close' : 'by '+formatTime(task.due)}</p>
      ${task.demo ? '<small class="sample-label">Sample historical task</small>' : ''}
      ${task.redoNote ? `<p class="form-error">Manager review: ${escapeHtml(task.redoNote)}</p>` : ''}
      ${isManager() && status === 'done' && !task.demo ? `<button class="secondary-button" data-redo-task="${task.id}">Request redo</button>` : ''}
      ${task.photoKey ? `<button class="secondary-button" data-photo="${task.id}">View completion photo</button>` : ''}
      ${isManager() && (status === 'pending' || status === 'unassigned' && !dayIsClosed(task.date,task.storeId)) ? `<button class="secondary-button" data-assign-task="${task.id}">Pass / assign task</button>` : ''}
      ${status==='pending' && task.date === today && task.userId===currentUser().id ? `<div class="button-row"><button class="primary-button" data-complete-task="${task.id}">Finished · take photo</button>${!task.transferTo ? `<button class="secondary-button" data-transfer-task="${task.id}">Request help</button>` : '<span class="chip">Transfer requested</span>'}</div>` : ''}
      </article>`;
    }).join('') : '<div class="empty-state">No tasks match this view. Choose All or another date to check assignments.</div>'}</div>
    <section class="optional-section"><h3>Optional extra effort · +5 points each</h3><p class="muted">Pick up a job if it needs doing. Shared jobs can be picked up by the store’s team. Manager-created jobs are shown to their assigned teammate. Leaving optional work undone never lowers anyone’s score.</p><div class="task-grid">${optional.length ? optional.map(task => `<article class="task-tile optional-tile ${task.status === 'done' ? 'done' : ''}"><div class="toolbar"><span class="chip">${task.status === 'done' ? 'Done · +5 points' : 'Optional · +5 points'}</span><span class="muted">${STORES.find(store=>store.id===task.storeId).name}</span></div><h3>${escapeHtml(task.title)}</h3>${task.description ? `<p class="task-description">${escapeHtml(task.description)}</p>` : ''}<p>${task.userId ? (task.status === 'done' ? 'Finished by ' : 'Assigned to ')+escapeHtml(state.users.find(user=>user.id===task.userId)?.name || '') : task.customRuleId ? 'Unassigned · manager to assign' : 'Anyone rostered here can do this job.'}${task.customRuleId ? ' · by '+formatTime(task.due) : ''}</p>${isManager() && task.customRuleId && task.status !== 'done' && !dayIsClosed(task.date,task.storeId) ? `<button class="secondary-button" data-assign-task="${task.id}">Assign / change teammate</button>` : ''}${canCompleteTask(task) ? `<button class="primary-button" data-complete-task="${task.id}">Finished · take photo</button>` : task.status === 'done' && task.photoKey ? `<button class="secondary-button" data-photo="${task.id}">View completion photo</button>` : `<span class="muted">${task.status === 'done' ? 'Sample completion' : 'No penalty if not needed'}</span>`}</article>`).join('') : '<p class="muted">Optional jobs appear when this store has staff rostered.</p>'}</div></section>${isManager() ? renderCustomRules() : ''}</section>`;
  document.querySelectorAll('[data-task-filter]').forEach(button=>button.onclick=()=>{taskFilter=button.dataset.taskFilter;renderTasks();});
  document.querySelector('#tasksToday').onclick=()=>{taskDate=isoDate(new Date());taskFilter='all';renderTasks();};
  document.querySelector('#createTask')?.addEventListener('click', openCreateTask);
  document.querySelector('#taskDate').onchange=event=>{taskDate=event.target.value;renderTasks();};
  document.querySelector('#clockToggle')?.addEventListener('click',()=>{
    const now=new Date(); const time=`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    if(active) {
      if(time<=active.start) {notify('Clock out after at least one minute.');return;}
      active.end=time;
    } else {
      const shift=todayShifts.find(shift=>shift.start<=time && shift.end>time);
      if(!shift) {notify('You can clock in during your rostered shift.');return;}
      state.attendance.push({id:crypto.randomUUID(),shiftId:shift.id,userId:currentUser().id,storeId:shift.storeId,date:today,start:time});
    }
    saveState();render();
  });
}
function photoDb() {
  if(!photoDatabase) photoDatabase=new Promise((resolve,reject)=>{
    const request=indexedDB.open('rosterflow-photos',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('photos');
    request.onsuccess=()=>resolve(request.result); request.onerror=()=>reject(request.error);
  });
  return photoDatabase;
}
async function putPhoto(key,blob) {
  const db=await photoDb();
  await new Promise((resolve,reject)=>{
    const transaction=db.transaction('photos','readwrite');
    transaction.objectStore('photos').put(blob,key);
    transaction.oncomplete=resolve;transaction.onerror=()=>reject(transaction.error);
  });
}
async function getPhoto(key) {
  const db=await photoDb(); return new Promise((resolve,reject)=>{
    const request=db.transaction('photos','readonly').objectStore('photos').get(key);
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
}
async function compressPhoto(file) {
  if(!file.type.startsWith('image/') || file.size>20*1024*1024) throw new Error('Choose an image under 20 MB.');
  const bitmap=await createImageBitmap(file);
  const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height); bitmap.close();
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Unable to read this photo. Try a JPEG or PNG.')),'image/jpeg',.78));
}
function openTaskCompletion(taskId) {
  const task=state.tasks.find(item=>item.id===taskId);
  if(!canCompleteTask(task)) return;
  openDetail(task.title,`<form id="completeTaskForm"><p>Take or upload a clear photo of the finished work.</p><label for="taskPhoto">Completion photo</label><input id="taskPhoto" type="file" accept="image/*" capture="environment" required /><p id="photoError" class="form-error" role="alert"></p><button class="primary-button" type="submit">Save photo and mark finished</button></form>`);
  document.querySelector('#completeTaskForm').onsubmit=async event=>{
    event.preventDefault();const button=event.target.querySelector('button');button.disabled=true;
    try {
      if(!canCompleteTask(task)) throw new Error('This task is no longer available to finish.');
      const file=document.querySelector('#taskPhoto').files[0];if(!file) throw new Error('Choose a photo first.');
      await putPhoto(task.id,await compressPhoto(file));
      Object.assign(task,{status:'done',userId:currentUser().id,completedAt:new Date().toISOString(),photoKey:task.id}); delete task.transferTo; delete task.redoNote;
      saveState();document.querySelector('#detailDialog').close();render();notify(task.optional ? 'Extra effort recorded! +5 bonus points. Photo saved.' : 'Task done. Photo saved on this device.');
    } catch(error) {document.querySelector('#photoError').textContent=error.message;button.disabled=false;}
  };
}
function openTaskTransfer(taskId) {
  const task=state.tasks.find(item=>item.id===taskId);
  if(!task || task.userId!==currentUser().id || taskStatus(task)!=='pending') return;
  const coworkers=state.users.filter(user=>user.id!==task.userId && state.shifts.some(shift=>shift.userId===user.id && shift.date===task.date && shift.storeId===task.storeId));
  openDetail('Request a task handover',coworkers.length ? `<form id="transferForm"><p>You keep responsibility until your teammate accepts. The new assignee receives the task and its score outcome.</p><label for="transferPerson">Teammate on this day</label><select id="transferPerson">${coworkers.map(user=>`<option value="${user.id}">${escapeHtml(user.name)}</option>`).join('')}</select><button class="primary-button" type="submit">Send request</button></form>` : '<p>No other teammate is rostered at this store on this day. Ask your manager to adjust the assignment.</p>');
  document.querySelector('#transferForm')?.addEventListener('submit',event=>{
    event.preventDefault();task.transferTo=document.querySelector('#transferPerson').value;saveState();document.querySelector('#detailDialog').close();render();notify('Task transfer request saved in this demo.');
  });
}

state.customTaskRules ||= [];
seedDemoHistory();
migrateTaskRules();
materializeCustomTasks();
const signedIn=sessionStorage.getItem('rosterflow-demo-session');
if(signedIn && state.users.some(user=>user.id===signedIn)) state.activeUserId=signedIn;
if(!isManager() && (state.currentView==='team' || state.activeStoreId==='all')) {state.currentView='dashboard';state.activeStoreId=STORES[0].id;}
init();
const loginPicker=document.querySelector('#loginProfile');
loginPicker.innerHTML=state.users.map(user=>`<option value="${user.id}">${escapeHtml(user.name)}${user.role==='manager' ? '' : ' · Teammate'}</option>`).join('');
function showLogin(loggedIn) {
  document.querySelector('#loginPage').classList.toggle('hidden',loggedIn);
  document.querySelector('#workspace').classList.toggle('hidden',!loggedIn);
}
showLogin(Boolean(signedIn));
document.querySelector('#loginForm').onsubmit=event=>{
  event.preventDefault();state.activeUserId=loginPicker.value;state.currentView='dashboard';
  if(!isManager() && state.activeStoreId==='all') state.activeStoreId=STORES[0].id;
  sessionStorage.setItem('rosterflow-demo-session',state.activeUserId);
  els.activeUser.value=state.activeUserId;saveState();render();showLogin(true);
};
document.querySelector('#logout').onclick=()=>{sessionStorage.removeItem('rosterflow-demo-session');showLogin(false);};
els.activeUser.addEventListener('change',()=>sessionStorage.setItem('rosterflow-demo-session',state.activeUserId));
document.querySelector('#closeDetail').onclick=()=>document.querySelector('#detailDialog').close();
document.addEventListener('click',async event=>{
  const button=event.target.closest('button');if(!button) return;
  if(button.dataset.go) {state.currentView=button.dataset.go; if(state.currentView==='team') overviewStore='';saveState();render();}
  if(button.dataset.overview) {overviewStore=button.dataset.overview;state.currentView='team';state.activeStoreId=overviewStore;saveState();render();}
  if(button.dataset.profile) openProfile(button.dataset.profile,button.dataset.store);
  if(button.dataset.hours) openHours(button.dataset.hours,button.dataset.store);
  if(button.dataset.history && isManager()) {const store=STORES.find(store=>store.id===button.dataset.store);openDetail(`${store.name} · ${formatDate(parseLocalDate(button.dataset.history))}`,taskRecords(tasksFor('',store.id,false).filter(task=>task.date===button.dataset.history)));}
  if(button.dataset.completeTask) openTaskCompletion(button.dataset.completeTask);
  if(button.dataset.assignTask) openManagerAssignment(button.dataset.assignTask);
  if(button.dataset.stopRule) stopCustomRule(button.dataset.stopRule);
  if(button.dataset.transferTask) openTaskTransfer(button.dataset.transferTask);
  if(button.dataset.acceptTask || button.dataset.declineTask) {
    const task=state.tasks.find(task=>task.id===(button.dataset.acceptTask || button.dataset.declineTask));
    if(task?.transferTo===currentUser().id && taskStatus(task)==='pending') {
      if(button.dataset.acceptTask) {
        task.previousUserId=task.userId;task.userId=currentUser().id;
        const shift=state.shifts.find(shift=>shift.userId===task.userId && shift.storeId===task.storeId && shift.date===task.date);
        if(shift) {task.shiftId=shift.id;task.due=shift.end;}
      }
      delete task.transferTo;saveState();render();
    }
  }
  if(button.dataset.redoTask && isManager()) {
    const task = state.tasks.find(item => item.id === button.dataset.redoTask);
    if (task && taskStatus(task) === 'done' && !task.demo) {
      openDetail('Request a task redo', `<form id="redoForm"><label for="redoNote">What needs fixing?</label><input id="redoNote" required maxlength="200" /><button class="primary-button" type="submit">Return task to teammate</button></form>`);
      document.querySelector('#redoForm').onsubmit = event => {
        event.preventDefault(); task.status = 'pending'; task.redoNote = document.querySelector('#redoNote').value.trim();
        delete task.photoKey; delete task.completedAt;
        saveState(); document.querySelector('#detailDialog').close(); render();
      };
    }
  }
  if(button.dataset.photo) {
    const task=state.tasks.find(task=>task.id===button.dataset.photo);
    if(!task || (!isManager() && task.userId!==currentUser().id)) return;
    try {
      const photo=await getPhoto(task.photoKey);if(!photo) throw new Error('Photo is not available on this device.');
      const url=URL.createObjectURL(photo);openDetail(task.title,`<img class="evidence-photo" src="${url}" alt="Completion evidence for ${escapeHtml(task.title)}" /><p>Completed ${task.completedAt ? new Date(task.completedAt).toLocaleString('en-AU') : ''}</p>`);
      document.querySelector('#detailDialog').addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
    } catch(error) {notify(error.message);}
  }
});

function updateDayWarnings() {
  const shifts=[...document.querySelectorAll('.day-shift-row')].map(row=>({storeId:editorStore,date:editorDate,start:row.querySelector('.day-start').value,end:row.querySelector('.day-end').value}));
  const warnings=staffingWarnings(shifts);const host=document.querySelector('#dayStaffingWarning');
  host.classList.toggle('hidden',!warnings.length);
  host.textContent=warnings.length ? 'Duplicate staffing alert: these shifts overlap at this store. Adjust the times, or confirm the overlap when saving.' : '';
}
function presetDay(split) {
  if (editorDirty && !confirm('Replace the unsaved shift rows with this pattern?')) return;
  const [start,end]=openingHours(parseLocalDate(editorDate));
  const midpoint=parseLocalDate(editorDate).getDay()===0 ? '13:30' : '13:00';
  document.querySelector('#dayRows').innerHTML='';
  addDayRow({start,end:split?midpoint:end});
  if(split) addDayRow({start:midpoint,end});
  editorDirty=true;updateDayWarnings();
}
document.querySelector('#fullDayPreset').onclick=()=>presetDay(false);
document.querySelector('#splitDayPreset').onclick=()=>presetDay(true);
document.querySelector('#copyPreviousDay').onclick=()=>{
  const previous=isoDate(addDays(parseLocalDate(editorDate),-1));
  const shifts=state.shifts.filter(shift=>shift.storeId===editorStore && shift.date===previous);
  if(!shifts.length) {notify('There are no shifts to copy from the previous day.');return;}
  if(editorDirty && !confirm('Replace unsaved shift rows with the previous day’s roster?')) return;
  document.querySelector('#dayRows').innerHTML='';
  shifts.forEach(shift=>addDayRow({...shift,id:crypto.randomUUID()}));editorDirty=true;updateDayWarnings();
};

function renderDayAvailability(date) {
  const hours=openingHours(parseLocalDate(date));
  const scope=state.activeStoreId;
  const rows=state.users.map(user=>{
    const blocks=state.unavailability.filter(entry=>entry.userId===user.id && entry.date===date && entry.start<hours[1] && entry.end>hours[0]);
    const shifts=state.shifts.filter(shift=>shift.userId===user.id && shift.date===date).sort((a,b)=>a.start.localeCompare(b.start));
    const here=shifts.filter(shift=>scope==='all' || shift.storeId===scope);
    let status,style;
    if(blocks.some(entry=>entry.start<=hours[0] && entry.end>=hours[1])) {status='Unavailable all day';style='off-unavailable';}
    else if(shifts.length) {
      status=shifts.map(shift=>`${STORES.find(store=>store.id===shift.storeId)?.name}: ${formatTime(shift.start)}–${formatTime(shift.end)}`).join('; ');
      style=here.length ? 'off-working' : 'off-elsewhere';
      if (!here.length) status='Working elsewhere · '+status;
    } else {status=blocks.length ? 'Off roster · partly available' : 'Off roster · available';style='off-available';}
    if(blocks.length && !blocks.some(entry=>entry.start<=hours[0] && entry.end>=hours[1])) status+=' · Unavailable '+blocks.map(entry=>`${formatTime(entry.start)}–${formatTime(entry.end)}`).join(', ');
    return `<li class="${style}"><strong>${escapeHtml(user.name)}</strong><span>${escapeHtml(status)}</span></li>`;
  });
  return `<details class="day-availability"><summary aria-label="Show team availability for ${date}"><span class="availability-chevron" aria-hidden="true">›</span> Team / who’s off</summary><ul>${rows.join('')}</ul><small>Off roster means no shift assigned. Check unavailable times and other-store shifts before assigning.</small></details>`;
}

function ruleApplies(rule, date) {
  if (rule.stopped || date < rule.startDate || rule.endDate && date > rule.endDate) return false;
  if (rule.repeat === 'dates') return rule.dates.includes(date);
  if (rule.repeat === 'weekdays') return rule.weekdays.includes(parseLocalDate(date).getDay());
  return true;
}
function eligibleTaskStaff(storeId, date, due) {
  return state.users.filter(user => state.shifts.some(shift => shift.userId === user.id && shift.storeId === storeId && shift.date === date && shift.start <= due && shift.end >= due) && !hasUnavailableConflict({userId:user.id,date,start:due,end:timeAfter(due)}));
}
function timeAfter(time) {
  const value=Math.min(24*60,minutes(time)+1);
  return `${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`;
}
function syncCustomTasks(storeId, date) {
  (state.customTaskRules || []).filter(rule => rule.storeId === storeId && ruleApplies(rule,date)).forEach(rule => {
    const eligible=eligibleTaskStaff(storeId,date,rule.due);
    let task=state.tasks.find(task => task.customRuleId === rule.id && task.date === date);
    if(task?.status==='done') return;
    if(task) task.optional = rule.optional !== false;
    if(task?.manualAssignment) {
      if(eligibleTaskStaff(storeId,date,task.due).some(user=>user.id===task.userId)) return;
      task.previousUserId=task.userId; task.userId=null; task.needsAssignment=true; task.manualAssignment=false;
    }
    const owner=rule.userId ? eligible.find(user=>user.id===rule.userId) : [...eligible].sort((a,b) => state.tasks.filter(t=>t.date===date && t.storeId===storeId && t.userId===a.id && !t.optional).length - state.tasks.filter(t=>t.date===date && t.storeId===storeId && t.userId===b.id && !t.optional).length)[0];
    if(!task) {task={id:`custom-${rule.id}-${date}`,customRuleId:rule.id,date,storeId,status:'pending',optional:rule.optional !== false};state.tasks.push(task);}
    Object.assign(task,{title:rule.title,description:rule.description,due:rule.due,userId:owner?.id || null,needsAssignment:!owner});
  });
}
function materializeCustomTasks() {
  const today=isoDate(new Date());
  const days=new Set(state.shifts.filter(shift=>shift.date>=today).map(shift=>`${shift.storeId}|${shift.date}`));
  (state.customTaskRules || []).filter(rule=>!rule.stopped).forEach(rule=>{
    if(rule.repeat==='dates') rule.dates.filter(date=>date>=today).forEach(date=>days.add(`${rule.storeId}|${date}`));
    const anchor=rule.startDate>today ? parseLocalDate(rule.startDate) : new Date();
    for(let offset=0;offset<32;offset++) days.add(`${rule.storeId}|${isoDate(addDays(anchor,offset))}`);
  });
  days.forEach(key=>syncCustomTasks(...key.split('|')));
  saveState();
}
function renderCustomRules() {
  const rules=(state.customTaskRules || []).filter(rule=>!rule.stopped && (state.activeStoreId==='all' || rule.storeId===state.activeStoreId));
  return `<details class="custom-rules"><summary>Manager-created task schedules (${rules.length})</summary><p class="muted">Repeats are prepared for upcoming days and future saved rosters. Unassigned tasks need a rostered teammate before they appear in a staff checklist.</p>${rules.map(rule=>`<article class="task-record"><div><strong>${escapeHtml(rule.title)}</strong><p>${STORES.find(store=>store.id===rule.storeId).name} · ${formatTime(rule.due)} · ${rule.repeat==='daily' ? 'Every day' : rule.repeat==='weekdays' ? rule.weekdays.map(day=>LONG_DAY_NAMES[day]).join(', ') : rule.dates.map(date=>formatDate(parseLocalDate(date))).join(', ')}</p></div><button class="secondary-button" data-stop-rule="${rule.id}">Stop schedule</button></article>`).join('')}</details>`;
}
function openCreateTask() {
  if(!isManager()) return;
  const today=isoDate(new Date());
  openDetail('Create optional staff task',`<form id="createTaskForm" class="form-grid">
    <div class="field full"><label for="newTaskName">Task name</label><input id="newTaskName" required maxlength="100" placeholder="For example: Buy drinks" /></div>
    <div class="field full"><label for="newTaskDescription">Description</label><textarea id="newTaskDescription" rows="3" maxlength="1000" placeholder="For example: Buy two cartons of water and keep the receipt."></textarea></div>
    <div class="field"><label for="newTaskStore">Store</label><select id="newTaskStore">${storeOptions(state.activeStoreId==='all' ? STORES[0].id : state.activeStoreId,false)}</select></div>
    <div class="field"><label for="newTaskTime">Time to finish</label><select id="newTaskTime"></select></div>
    <div class="field full"><label for="newTaskPerson">Assign to</label><select id="newTaskPerson"><option value="">Automatically choose a rostered teammate</option>${state.users.map(user=>`<option value="${user.id}">${escapeHtml(user.name)}</option>`).join('')}</select></div>
    <div class="field"><label for="newTaskStart">Start date</label><input id="newTaskStart" type="date" min="${today}" required value="${today}" /></div>
    <div class="field"><label for="newTaskRepeat">Schedule</label><select id="newTaskRepeat"><option value="daily">Every day</option><option value="weekdays">Particular weekdays</option><option value="dates">Specific dates</option></select></div>
    <fieldset id="newTaskWeekdays" class="full hidden"><legend>Repeat on</legend>${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((name,index)=>`<label class="weekday-choice"><input type="checkbox" name="taskWeekday" value="${(index+1)%7}" />${name}</label>`).join('')}</fieldset>
    <div id="newTaskDates" class="field full hidden"><label for="newTaskDateInput">Choose a date</label><div class="button-row"><input id="newTaskDateInput" type="date" min="${today}" value="${today}" /><button class="secondary-button" id="addTaskDate" type="button">Add date</button></div><div id="chosenTaskDates"></div></div>
    <p class="muted full">This job appears in the selected teammate’s optional tasks. Photo completion earns +5 bonus points; leaving it undone never reduces their score. If they are not rostered at the selected time, it stays unassigned for manager review.</p>
    <p id="createTaskError" class="form-error full" role="alert"></p><button type="submit" class="primary-button full">Create task schedule</button></form>`);
  const picker=timePicker('', '12:00');picker.id='newTaskTime';document.querySelector('#newTaskTime').replaceWith(picker);
  const dates=new Set();
  const paintDates=()=>{document.querySelector('#chosenTaskDates').innerHTML=[...dates].sort().map(date=>`<button type="button" class="secondary-button" data-remove-date="${date}">${formatDate(parseLocalDate(date))} ×</button>`).join('');};
  document.querySelector('#newTaskRepeat').onchange=event=>{
    document.querySelector('#newTaskWeekdays').classList.toggle('hidden',event.target.value!=='weekdays');
    document.querySelector('#newTaskDates').classList.toggle('hidden',event.target.value!=='dates');
  };
  document.querySelector('#addTaskDate').onclick=()=>{const date=document.querySelector('#newTaskDateInput').value;if(date && date>=today){dates.add(date);paintDates();}};
  document.querySelector('#chosenTaskDates').onclick=event=>{const button=event.target.closest('[data-remove-date]');if(button){dates.delete(button.dataset.removeDate);paintDates();}};
  document.querySelector('#createTaskForm').onsubmit=event=>{
    event.preventDefault();if(!isManager()) return;
    const rule={id:crypto.randomUUID(),optional:true,title:document.querySelector('#newTaskName').value.trim(),description:document.querySelector('#newTaskDescription').value.trim(),storeId:document.querySelector('#newTaskStore').value,due:document.querySelector('#newTaskTime').value,userId:document.querySelector('#newTaskPerson').value || null,startDate:document.querySelector('#newTaskStart').value,repeat:document.querySelector('#newTaskRepeat').value,weekdays:[...document.querySelectorAll('[name="taskWeekday"]:checked')].map(input=>Number(input.value)),dates:[...dates].sort()};
    let error='';
    if(!rule.title) error='Enter a task name.';
    else if(rule.startDate<today) error='Choose today or a future start date.';
    else if(rule.repeat==='weekdays' && !rule.weekdays.length) error='Select at least one weekday.';
    else if(rule.repeat==='dates' && (!rule.dates.length || rule.dates.some(date=>date<rule.startDate))) error='Add at least one date, all on or after the start date.';
    else {
      const checkDates=rule.repeat==='dates' ? rule.dates : Array.from({length:7},(_,i)=>isoDate(addDays(parseLocalDate(rule.startDate),i))).filter(date=>ruleApplies(rule,date));
      if(checkDates.some(date=>rule.due<openingHours(parseLocalDate(date))[0] || rule.due>openingHours(parseLocalDate(date))[1])) error='Choose a time within opening hours on all selected days (Sunday opens at 9 am and weekends close at 6 pm).';
    }
    if(error){document.querySelector('#createTaskError').textContent=error;return;}
    state.customTaskRules.push(rule);materializeCustomTasks();taskDate=rule.repeat==='dates'?rule.dates[0]:Array.from({length:7},(_,i)=>isoDate(addDays(parseLocalDate(rule.startDate),i))).find(date=>ruleApplies(rule,date));state.activeStoreId=rule.storeId;
    document.querySelector('#detailDialog').close();render();notify('Task schedule created. Check any unassigned dates when rostering.');
  };
}
function openManagerAssignment(taskId) {
  if(!isManager()) return;
  const task=state.tasks.find(task=>task.id===taskId);
  if(!task || task.optional && !task.customRuleId || task.status === 'done' || dayIsClosed(task.date,task.storeId)) return;
  const people=state.users.filter(user=>state.shifts.some(shift=>shift.userId===user.id && shift.date===task.date && shift.storeId===task.storeId));
  openDetail('Pass task to staff',`<form id="assignTaskForm"><h3>${escapeHtml(task.title)}</h3><p>${formatDate(parseLocalDate(task.date))} · ${STORES.find(store=>store.id===task.storeId).name}. The selected teammate becomes responsible immediately.</p><div class="field"><label for="assignTaskPerson">Rostered teammate</label><select id="assignTaskPerson" required><option value="">Select teammate</option>${people.filter(user=>user.id!==task.userId).map(user=>`<option value="${user.id}">${escapeHtml(user.name)}</option>`).join('')}</select></div><div class="field"><label for="assignTaskTime">Time to finish</label><select id="assignTaskTime"></select></div><p id="assignTaskError" role="alert" class="form-error"></p><button class="primary-button" type="submit">Confirm assignment</button></form>`);
  const picker=timePicker('',task.due);picker.id='assignTaskTime';document.querySelector('#assignTaskTime').replaceWith(picker);
  document.querySelector('#assignTaskForm').onsubmit=event=>{
    event.preventDefault();if(!isManager())return;
    const userId=document.querySelector('#assignTaskPerson').value;const due=document.querySelector('#assignTaskTime').value;
    if(task.status === 'done' || dayIsClosed(task.date,task.storeId) || !eligibleTaskStaff(task.storeId,task.date,due).some(user=>user.id===userId)) {document.querySelector('#assignTaskError').textContent='Choose a teammate rostered and available at this task time, or adjust the time.';return;}
    task.assignmentHistory ||= [];task.assignmentHistory.push({from:task.userId,to:userId,by:currentUser().id,at:new Date().toISOString()});
    task.previousUserId=task.userId;task.userId=userId;task.manualAssignment=true;task.needsAssignment=false;task.due=due;
    delete task.transferTo;saveState();document.querySelector('#detailDialog').close();render();notify('Task passed to the selected teammate.');
  };
}
function stopCustomRule(ruleId) {
  if(!isManager())return;
  const rule=state.customTaskRules.find(rule=>rule.id===ruleId);if(!rule)return;
  rule.stopped=true;
  const today=isoDate(new Date());state.tasks=state.tasks.filter(task=>task.customRuleId!==ruleId || task.status==='done' || task.date<today);
  saveState();render();notify('Schedule stopped. Completed and historical records were kept.');
}
