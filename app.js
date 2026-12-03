const STORAGE_KEY = "rosterflow-state-v2";
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LONG_DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const STORES = [
  { id: "keperra", name: "Keperra" },
  { id: "the-gap", name: "The Gap" },
  { id: "thornhills", name: "Thornhills" },
  { id: "middlepark", name: "Middlepark" }
];

const seedState = {
  activeStoreId: "keperra",
  activeUserId: "u1",
  currentView: "dashboard",
  periodMode: "month",
  periodStart: startOfMonth(new Date()).toISOString(),
  users: [
    { id: "u1", name: "Manager", role: "manager", position: "Store Manager" },
    { id: "u2", name: "Staff 1", role: "employee", position: "Teammate" },
    { id: "u3", name: "Staff 2", role: "employee", position: "Shift Lead" },
    { id: "u4", name: "Staff 3", role: "employee", position: "Teammate" },
    { id: "u5", name: "Staff 4", role: "employee", position: "Teammate" }
  ],
  unavailability: [],
  shifts: [
    { storeId: "keperra", id: "s1", userId: "u2", date: isoDate(addDays(startOfWeek(new Date()), 1)), start: "09:00", end: "14:00", role: "Shop floor" },
    { storeId: "keperra", id: "s2", userId: "u3", date: isoDate(addDays(startOfWeek(new Date()), 2)), start: "11:00", end: "17:00", role: "Shop floor" }
  ],
  publishedPeriods: []
};

let state = loadState();

const els = {
  activeUser: document.querySelector("#activeUser"),
  roleBadge: document.querySelector("#roleBadge"),
  todayLabel: document.querySelector("#todayLabel"),
  pageTitle: document.querySelector("#pageTitle"),
  periodLabel: document.querySelector("#periodLabel"),
  coverageHint: document.querySelector("#coverageHint"),
  dashboardView: document.querySelector("#dashboardView"),
  unavailabilityView: document.querySelector("#unavailabilityView"),
  rosterView: document.querySelector("#rosterView"),
  teamView: document.querySelector("#teamView")
};


function init() {
  els.todayLabel.textContent = new Intl.DateTimeFormat("en-AU", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(new Date());

  const storePicker = document.querySelector("#activeStore");

  storePicker.value = state.activeStoreId;
  storePicker.addEventListener("change", () => {
    state.activeStoreId = storePicker.value;
    if (state.currentView === "team") overviewStore = state.activeStoreId === "all" ? "" : state.activeStoreId;
    saveState();
    render();
  });
  renderUserPicker();
  bindNavigation();
  bindPeriodControls();
  render();
}

function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!stored) return structuredClone(seedState);
    // Preserve saved shifts; the old positive availability entries are not unavailable blocks.
    return { ...structuredClone(seedState), ...stored, currentView: stored.currentView === "availability" ? "unavailability" : stored.currentView, unavailability: stored.unavailability || [] };
  } catch { return structuredClone(seedState); }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function renderUserPicker() {
  els.activeUser.innerHTML = state.users
    .map((user) => `<option value="${user.id}">${user.name}</option>`)
    .join("");
  els.activeUser.value = state.activeUserId;
  els.activeUser.addEventListener("change", () => {
    state.activeUserId = els.activeUser.value;
    if (!isManager() && state.activeStoreId === "all") state.activeStoreId = STORES[0].id;
    if (!isManager() && state.currentView === "team") state.currentView = "dashboard";
    saveState();
    render();
  });
}

function bindNavigation() {
  document.querySelectorAll(".nav-item").forEach((button) => {
    button.addEventListener("click", () => {
      state.currentView = button.dataset.view;
      if (state.currentView === "team") overviewStore = "";
      saveState();
      render();
    });
  });
}

function bindPeriodControls() {
  document.querySelectorAll(".segment").forEach((button) => {
    button.addEventListener("click", () => {
      state.periodMode = button.dataset.period;
      state.periodStart =
        state.periodMode === "week"
          ? startOfWeek(getPeriodStart()).toISOString()
          : startOfMonth(getPeriodStart()).toISOString();
      saveState();
      render();
    });
  });

  document.querySelector("#previousPeriod").addEventListener("click", () => movePeriod(-1));
  document.querySelector("#nextPeriod").addEventListener("click", () => movePeriod(1));
}

function movePeriod(direction) {
  const start = getPeriodStart();
  state.periodStart =
    state.periodMode === "week"
      ? addDays(start, direction * 7).toISOString()
      : new Date(start.getFullYear(), start.getMonth() + direction, 1).toISOString();
  saveState();
  render();
}

function render() {
  const user = currentUser();
  const storePicker = document.querySelector("#activeStore");
  storePicker.innerHTML = (isManager() ? '<option value="all">All stores</option>' : '') + STORES.map(store => `<option value="${store.id}">${store.name}</option>`).join("");
  storePicker.value = state.activeStoreId;
  els.roleBadge.textContent = `${capitalize(user.role)} · ${user.position}`;
  els.pageTitle.textContent = titleForView(state.currentView);
  document.querySelector("#storeHours").textContent = `${activeStore().name} · ${openingHours(new Date()).map(formatTime).join("–")} today`;
  els.periodLabel.textContent = periodRangeLabel();
  els.coverageHint.textContent = `${periodShifts().length} shifts and ${periodUnavailability().length} unavailability entries in this ${state.periodMode}.`;

  document.querySelectorAll(".nav-item").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === state.currentView);
  });

  document.querySelectorAll(".segment").forEach((button) => {
    button.classList.toggle("active", button.dataset.period === state.periodMode);
  });

  document.querySelectorAll(".manager-only").forEach((item) => {
    item.classList.toggle("hidden", !isManager());
  });

  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  document.querySelector(`#${state.currentView}View`).classList.add("active");

  renderDashboard();
  renderUnavailability();
  renderRoster();
  renderTeam();
  if (typeof renderTasks === "function") renderTasks();
  bindCalendarDates();
  if (typeof updateMobileLayout === "function") updateMobileLayout();
}

function renderUnavailability() {
  const entries = isManager() ? state.unavailability : state.unavailability.filter(entry => entry.userId === currentUser().id);
  els.unavailabilityView.innerHTML = `
    <div class="grid two-column">
      ${!isManager() ? `<section class="card">
        <h2>When can’t you work?</h2>
        <p class="muted">You are available by default. Only add times you can’t work, at any store.</p>
        <form id="unavailabilityForm" class="form-grid">
          <div class="field full"><label for="unavailabilityDate">Date</label><input id="unavailabilityDate" type="date" required value="${isoDate(new Date())}" /></div>
          <label class="check-field full"><input id="unavailabilityAllDay" type="checkbox" checked /> Unavailable all day</label>
          <div class="field"><label for="unavailabilityStart">From</label><input id="unavailabilityStart" type="time" required value="09:00" disabled /></div>
          <div class="field"><label for="unavailabilityEnd">Until</label><input id="unavailabilityEnd" type="time" required value="17:00" disabled /></div>
          <div class="field full"><label for="unavailabilityNote">Reason (optional)</label><input id="unavailabilityNote" placeholder="University, appointment, personal plans…" maxlength="200" /></div>
          <p id="unavailabilityError" class="form-error full" role="alert"></p>
          <button class="primary-button full" type="submit">Save unavailable time</button>
        </form>
      </section>` : ''}
      <section class="card"><div class="toolbar"><h2>${isManager() ? 'Team unavailability' : 'My unavailable times'}</h2><span class="chip">${entries.length} blocks</span></div>
        <p class="muted">Saved times across all dates. Times outside these blocks are available for rostering.</p>
        ${renderUnavailabilityCards(entries, true)}
      </section>
    </div>`;
  const form = document.querySelector('#unavailabilityForm');
  if (!form) return;
  form.querySelectorAll('input[type="time"]').forEach(input => {
    const picker = timePicker('unavailable-time', input.value);
    picker.id = input.id; picker.disabled = input.disabled; input.replaceWith(picker);
  });
  document.querySelector('#unavailabilityAllDay').addEventListener('change', event => {
    form.querySelectorAll('.unavailable-time').forEach(input => input.disabled = event.target.checked);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (isManager()) return;
    const allDay = document.querySelector('#unavailabilityAllDay').checked;
    const entry = {
      id: crypto.randomUUID(), userId: currentUser().id,
      date: document.querySelector('#unavailabilityDate').value,
      start: allDay ? '00:00' : document.querySelector('#unavailabilityStart').value,
      end: allDay ? '24:00' : document.querySelector('#unavailabilityEnd').value,
      allDay, note: document.querySelector('#unavailabilityNote').value.trim()
    };
    if (entry.start >= entry.end) {
      document.querySelector('#unavailabilityError').textContent = 'The end time must be after the start time.';
      return;
    }
    state.unavailability.push(entry);
    saveState(); render();
  });
}

function renderRoster() {
  const shifts = visibleShifts();
  els.rosterView.innerHTML = `
    <section class="card roster-calendar">
      <div class="toolbar calendar-toolbar">
        <div><p class="eyebrow">${escapeHtml(activeStore().name)} · ${state.periodMode === 'month' ? 'Monthly planning' : 'Weekly planning'}</p>
          <h2>${periodRangeLabel()}</h2>
          <p class="muted">${isManager() ? 'Select a date to assign teammates, edit shift times or split the day.' : 'Your scheduled shifts for the selected store.'}</p></div>
        ${isManager() ? `<div class="button-row"><div class="field"><label for="rosterStore">Roster store</label><select id="rosterStore">${storeOptions(state.activeStoreId)}</select></div><button id="publishRoster" class="primary-button">Publish roster</button></div>` : ''}
      </div>
      <div class="calendar-legend"><span class="chip">${shifts.length} shifts</span><span class="chip">${activeStore().name}</span><span class="muted">${isManager() ? 'Unavailable time is checked across all stores.' : 'Ask your manager about changes to your shifts.'}</span></div>
      ${isManager() && staffingWarnings(shifts).length ? `<div class="alert-box">Duplicate staffing alert: ${staffingWarnings(shifts).length} overlapping assignment(s) at the same store. Open the relevant date to review.</div>` : ''}
      ${typeof renderMobileCalendar === 'function' ? renderMobileCalendar(shifts) : ''}
      ${renderScheduleGrid(shifts)}
    </section>`;
  document.querySelector('#publishRoster')?.addEventListener('click', publishRoster);
  document.querySelector('#rosterStore')?.addEventListener('change', event => {state.activeStoreId = event.target.value; saveState(); render();});
}

function publishRoster() {
  if (!isManager()) return;
  const shifts = periodShifts();
  if (staffingWarnings(shifts).length && !confirm('Duplicate staffing alerts exist. Publish with these intentional overlaps?')) return;
  if (!shifts.length) { alert('Add at least one shift before publishing.'); return; }
  if (shifts.some(hasUnavailableConflict)) {
    alert('Resolve unavailable-time conflicts before publishing this roster.'); return;
  }
  const stores = state.activeStoreId === 'all' ? STORES : [activeStore()];
  stores.forEach(store => state.publishedPeriods.push(`${store.id}:${state.periodMode}:${isoDate(getPeriodStart())}`));
  state.publishedPeriods = [...new Set(state.publishedPeriods)];
  saveState(); render();
  document.querySelector('#rosterNotice').textContent = 'Roster published in this demo. Staff notifications will be connected with the backend.';
}

function bindCalendarDates() {
  document.querySelectorAll('[data-edit-date]').forEach(button => {
    button.addEventListener('click', () => {
      if (button.dataset.editStore) {state.activeStoreId = button.dataset.editStore;}
      openDayEditor(button.dataset.editDate);
    });
  });
}

let editorDate = '';
let editorStore = '';
let editorDirty = false;
function openDayEditor(date) {
  if (!isManager()) return;
  editorDate = date;
  editorStore = state.activeStoreId === 'all' ? STORES[0].id : state.activeStoreId;
  const dialog = document.querySelector('#dayDialog');
  document.querySelector('#dayTitle').textContent = new Intl.DateTimeFormat('en-AU', {weekday:'long', day:'numeric',month:'long',year:'numeric'}).format(parseLocalDate(date));
  const picker = document.querySelector('#dayStore');
  picker.innerHTML = STORES.map(store => `<option value="${store.id}">${store.name}</option>`).join('');
  picker.value = editorStore;
  loadDayRows();
  dialog.showModal();
}
function loadDayRows() {
  editorDirty = false;
  document.querySelector('#dayStaffingWarning').classList.add('hidden');
  const hours = openingHours(parseLocalDate(editorDate));
  document.querySelector('#dayHours').textContent = `Usual opening hours ${formatTime(hours[0])}–${formatTime(hours[1])}. Adjust shift times for holidays or special trading.`;
  document.querySelector('#dayError').textContent = '';
  const shifts = state.shifts.filter(shift => shift.date === editorDate && shift.storeId === editorStore).sort((a,b) => a.start.localeCompare(b.start));
  document.querySelector('#dayRows').innerHTML = '';
  shifts.forEach(addDayRow);
  if (!shifts.length) addDayRow({start:hours[0],end:hours[1]});
  const blocks = state.unavailability.filter(entry => entry.date === editorDate);
  document.querySelector('#dayUnavailable').innerHTML = `<h3>Unavailable on this date</h3>${renderUnavailabilityCards(blocks)}`;
}
function addDayRow(shift = {}) {
  const hours = openingHours(parseLocalDate(editorDate));
  const row = document.createElement('div');
  row.className = 'day-shift-row';
  row.dataset.id = shift.id || crypto.randomUUID();
  row.innerHTML = `<div class="field"><label>Teammate<select class="day-person" required><option value="">Select teammate</option>${state.users.map(user => `<option value="${user.id}" ${shift.userId === user.id ? 'selected' : ''}>${escapeHtml(user.name)}</option>`).join('')}</select></label></div>
    <div class="field"><label>From<input class="day-start" type="time" required value="${shift.start || hours[0]}" /></label></div>
    <div class="field"><label>Until<input class="day-end" type="time" required value="${shift.end || hours[1]}" /></label></div>
    <button class="icon-button remove-day-shift" type="button" aria-label="Remove shift">×</button>`;
  row.querySelector('.remove-day-shift').addEventListener('click', () => {row.remove(); editorDirty = true; updateDayWarnings();});
  row.addEventListener('change', () => {editorDirty = true; updateDayWarnings();});
  document.querySelector('#dayRows').append(row);
  row.querySelectorAll('input[type="time"]').forEach(input => {input.replaceWith(timePicker(input.className, input.value));});
}
function hasUnavailableConflict(shift) {
  return state.unavailability.some(entry => entry.userId === shift.userId && entry.date === shift.date && entry.start < shift.end && entry.end > shift.start);
}
function saveDay(event) {
  event.preventDefault();
  if (!isManager()) return;
  const shifts = [...document.querySelectorAll('.day-shift-row')].map(row => ({
    id: row.dataset.id, storeId: editorStore, date: editorDate,
    userId: row.querySelector('.day-person').value,
    start: row.querySelector('.day-start').value, end: row.querySelector('.day-end').value, role: 'Shop floor'
  }));
  const others = state.shifts.filter(shift => shift.date !== editorDate || shift.storeId !== editorStore);
  let error = '';
  for (const shift of shifts) {
    const person = state.users.find(user => user.id === shift.userId);
    if (!person || !shift.start || !shift.end || shift.start >= shift.end) { error = 'Select a teammate and an end time after the start time for every shift.'; break; }
    if (hasUnavailableConflict(shift)) { error = `${person.name} is unavailable during this shift. Choose another teammate or adjust the times.`; break; }
    if (others.concat(shifts.filter(item => item.id !== shift.id)).some(item => item.userId === shift.userId && item.date === shift.date && item.start < shift.end && item.end > shift.start)) {
      error = `${person.name} already has an overlapping shift at this or another store.`; break;
    }
  }
  if (error) {document.querySelector('#dayError').textContent = error; return;}
  const duplicate = staffingWarnings(shifts);
  if (duplicate.length && !confirm('Duplicate staffing alert: multiple people are rostered at the same store at the same time. Save this intentional overlap?')) return;
  state.shifts = [...others, ...shifts];
  invalidatePublishedDate(editorStore, editorDate);
  syncDailyTasks(editorStore, editorDate);
  saveState();
  document.querySelector('#dayDialog').close(); render();
}
function invalidatePublishedDate(storeId, date) {
  state.publishedPeriods = state.publishedPeriods.filter(key => {
    const [store, mode, start] = key.split(':');
    if (store !== storeId) return true;
    const end = mode === 'week' ? addDays(parseLocalDate(start), 7) : new Date(parseLocalDate(start).getFullYear(),parseLocalDate(start).getMonth()+1,1);
    return !(date >= start && parseLocalDate(date) < end);
  });
}

function renderScheduleGrid(shifts) {
  const days = daysInPeriod();
  const heading = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((day,index) => `<div class="weekday-label ${index < 5 ? 'weekday' : 'weekend'}">${day}</div>`).join('');
  const offset = state.periodMode === 'month' ? (days[0].getDay()+6)%7 : 0;
  const blanks = '<div class="calendar-blank" aria-hidden="true"></div>'.repeat(offset);
  const html = days.map(day => {
    const date = isoDate(day);
    const dayShifts = shifts.filter(shift => shift.date === date).sort((a,b) => a.storeId.localeCompare(b.storeId) || a.start.localeCompare(b.start));
    return `<div data-roster-day="${date}" class="day-column ${day.getDay() === 0 || day.getDay() === 6 ? 'weekend-day' : 'weekday-day'} ${date === isoDate(new Date()) ? 'is-today' : ''}">
      ${isManager() ? `<button class="day-header date-button" data-edit-date="${date}" aria-label="Edit roster for ${date}"><strong>${day.getDate()}</strong><span>${DAY_NAMES[day.getDay()]}</span></button>` : `<div class="day-header"><strong>${day.getDate()}</strong><span>${DAY_NAMES[day.getDay()]}</span></div>`}
      <p class="hours-label">${openingHours(day).map(formatTime).join('–')}</p>
      ${dayShifts.length ? dayShifts.map(renderShiftCard).join('') : '<div class="empty-day">No shifts assigned</div>'}
      ${isManager() ? renderDayAvailability(date) : ''}
    </div>`;
  }).join('');
  return `<div class="schedule-grid ${state.periodMode === 'month' ? 'month-grid' : ''}">${heading}${blanks}${html}</div>`;
}
function renderShiftCard(shift) {
  const user = state.users.find(item => item.id === shift.userId);
  const conflict = hasUnavailableConflict(shift);
  const published = state.publishedPeriods.some(key => {
    const [store,mode,start] = key.split(':');
    const end = mode === 'week' ? addDays(parseLocalDate(start),7) : new Date(parseLocalDate(start).getFullYear(),parseLocalDate(start).getMonth()+1,1);
    return store === shift.storeId && shift.date >= start && parseLocalDate(shift.date) < end;
  });
  return `<article class="shift-card ${conflict ? 'conflict-card' : ''}">
    <span class="shift-store">${STORES.find(store => store.id === shift.storeId)?.name || ''}</span>
    <strong>${escapeHtml(user?.name || 'Unassigned')}</strong><span>${formatTime(shift.start)}–${formatTime(shift.end)}</span>
    <span class="shift-state">${conflict ? 'Unavailable time conflict' : published ? 'Published' : 'Draft'}</span>
  </article>`;
}

function renderUnavailabilityCards(entries, allowDelete = false) {
  if (!entries.length) return '<div class="empty-state">No unavailable times recorded. Teammates are available by default.</div>';
  return [...entries].sort((a,b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`)).map(entry => {
    const user = state.users.find(item => item.id === entry.userId);
    return `<article class="unavailability-card">
      <strong>${isManager() ? escapeHtml(user?.name || 'Unknown') : formatDate(parseLocalDate(entry.date))}</strong>
      <span>${isManager() ? `${formatDate(parseLocalDate(entry.date))} · ` : ''}${entry.allDay ? 'All day' : `${formatTime(entry.start)}–${formatTime(entry.end)}`}</span>
      ${entry.note ? `<span>${escapeHtml(entry.note)}</span>` : ''}
      ${allowDelete && entry.userId === currentUser().id ? `<button class="secondary-button" data-delete-block="${entry.id}" type="button">Remove block</button>` : ''}
    </article>`;
  }).join('');
}

function visibleShifts() {
  const shifts = periodShifts();
  return isManager() ? shifts : shifts.filter((shift) => shift.userId === currentUser().id);
}

function visibleUnavailability() {
  const unavailability = periodUnavailability();
  return isManager() ? unavailability : unavailability.filter((entry) => entry.userId === currentUser().id);
}

function periodShifts() {
  return state.shifts.filter((shift) => (state.activeStoreId === "all" || shift.storeId === state.activeStoreId) && isDateInPeriod(parseLocalDate(shift.date)));
}

function periodUnavailability() {
  return state.unavailability.filter((entry) => isDateInPeriod(parseLocalDate(entry.date)));
}

function daysInPeriod() {
  const start = getPeriodStart();
  const count = state.periodMode === "week" ? 7 : new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  return Array.from({ length: count }, (_, index) => addDays(start, index));
}

function getPeriodStart() {
  const date = new Date(state.periodStart);
  return state.periodMode === "week" ? startOfWeek(date) : startOfMonth(date);
}

function isDateInPeriod(date) {
  const start = getPeriodStart();
  const end =
    state.periodMode === "week"
      ? addDays(start, 7)
      : new Date(start.getFullYear(), start.getMonth() + 1, 1);
  return date >= start && date < end;
}

function periodRangeLabel() {
  const start = getPeriodStart();
  const end = state.periodMode === "week" ? addDays(start, 6) : new Date(start.getFullYear(), start.getMonth() + 1, 0);
  return `${formatDate(start)} to ${formatDate(end)}`;
}

function isPublishedPeriod() {
  return state.activeStoreId === "all" ? STORES.every(store => state.publishedPeriods.includes(`${store.id}:${state.periodMode}:${isoDate(getPeriodStart())}`)) : state.publishedPeriods.includes(periodKey());
}

function removePublishedPeriod() {
  state.publishedPeriods = state.publishedPeriods.filter((item) => item !== periodKey());
}

function periodKey() {
  return `${state.activeStoreId}:${state.periodMode}:${isoDate(getPeriodStart())}`;
}

function currentUser() {
  return state.users.find((user) => user.id === state.activeUserId) || state.users[0];
}

function isManager() {
  return currentUser().role === "manager";
}

function titleForView(view) {
  return {
    dashboard: "Dashboard",
    unavailability: isManager() ? "Team unavailability" : "My unavailability",
    roster: isManager() ? "Roster builder" : "My roster",
    team: "Store overview",
    tasks: "Daily tasks"
  }[view];
}

function startOfWeek(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function isoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseLocalDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDate(date) {
  return new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short" }).format(date);
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function activeStore() { if (state.activeStoreId === "all") return {id:"all",name:"All stores"}; return STORES.find(store => store.id === state.activeStoreId) || STORES[0]; }
function openingHours(date) {
  return date.getDay() === 0 ? ["09:00", "18:00"] : date.getDay() === 6 ? ["07:00", "18:00"] : ["07:00", "19:00"];
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[char]));
}

document.querySelector('#dayForm').addEventListener('submit', saveDay);
document.querySelector('#dayStore').addEventListener('change', event => {
  if (editorDirty && !confirm('Discard unsaved changes to this store’s shifts?')) { event.target.value = editorStore; return; }
  editorStore = event.target.value; loadDayRows();
});
document.querySelector('#addDayShift').addEventListener('click', () => {
  const last = document.querySelector('.day-shift-row:last-child .day-end');
  addDayRow({start:last?.value || openingHours(parseLocalDate(editorDate))[0]}); editorDirty = true;
});
document.querySelector('#closeDay').addEventListener('click', () => document.querySelector('#dayDialog').close());
document.querySelector('#cancelDay').addEventListener('click', () => document.querySelector('#dayDialog').close());
document.addEventListener('click', event => {
  const button = event.target.closest('[data-delete-block]');
  if (!button) return;
  state.unavailability = state.unavailability.filter(entry => entry.id !== button.dataset.deleteBlock || entry.userId !== currentUser().id);
  saveState(); render();
});
