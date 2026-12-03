// Responsive interactions share the same roster and task data as the desktop views.
let mobileSelectedDate = '';
const phoneLayout = window.matchMedia('(max-width: 720px)');

function renderMobileCalendar(shifts) {
  const days = daysInPeriod();
  const dates = days.map(isoDate);
  if (!dates.includes(mobileSelectedDate)) mobileSelectedDate = dates.includes(isoDate(new Date())) ? isoDate(new Date()) : dates[0];
  const offset = state.periodMode === 'month' ? (days[0].getDay()+6)%7 : 0;
  return `<section class="phone-calendar mobile-only" aria-label="Select a roster day">
    <div class="phone-calendar-heading"><strong>${new Intl.DateTimeFormat('en-AU',{month:'long',year:'numeric'}).format(getPeriodStart())}</strong><button type="button" class="secondary-button" id="rosterToday">Today</button></div>
    <div class="phone-calendar-grid">
      ${['M','T','W','T','F','S','S'].map((day,index)=>`<span class="phone-weekday ${index>4?'weekend':''}" aria-hidden="true">${day}</span>`).join('')}
      ${'<span aria-hidden="true"></span>'.repeat(offset)}
      ${days.map(day=>{const date=isoDate(day);const count=shifts.filter(shift=>shift.date===date).length;return `<button type="button" data-mobile-date="${date}" aria-label="${new Intl.DateTimeFormat('en-AU',{weekday:'long',day:'numeric',month:'long'}).format(day)}, ${count} ${count===1?'shift':'shifts'}" aria-pressed="${mobileSelectedDate===date}" class="phone-date ${mobileSelectedDate===date?'selected':''} ${isoDate(new Date())===date?'today':''} ${day.getDay()===0 || day.getDay()===6?'weekend':''}"><strong>${day.getDate()}</strong><span>${count ? count+' '+(count===1?'shift':'shifts') : '—'}</span></button>`;}).join('')}
    </div><p class="phone-date-hint">Tap a day to see shifts${isManager() ? ', then tap its date below to edit.' : '.'}</p>
  </section>`;
}
function updateMobileLayout() {
  const workspace=document.querySelector('#workspace');
  workspace.dataset.view=state.currentView;
  document.querySelector('.nav-list').style.setProperty('--mobile-nav-count',isManager()?5:4);
  document.querySelectorAll('.nav-item').forEach(button=>{
    button.setAttribute('aria-label',button.querySelector(phoneLayout.matches?'.nav-short':'.nav-label').textContent);
    if(button.dataset.view===state.currentView) button.setAttribute('aria-current','page'); else button.removeAttribute('aria-current');
  });
  document.querySelectorAll('#rosterView [data-roster-day]').forEach(day=>day.classList.toggle('mobile-selected-day',day.dataset.rosterDay===mobileSelectedDate));
  document.querySelectorAll('.staff-table tbody tr').forEach(row=>[...row.cells].forEach((cell,index)=>cell.dataset.label=['Team member','Task score','Required tasks','Current week','Profile'][index]));
}
function closeAccountMenu() {
  document.querySelector('#accountControls').classList.remove('is-open');
  document.querySelector('#accountToggle').setAttribute('aria-expanded','false');
}
document.querySelector('#accountToggle').addEventListener('click',()=>{
  const open=document.querySelector('#accountControls').classList.toggle('is-open');
  document.querySelector('#accountToggle').setAttribute('aria-expanded',String(open));
});
document.addEventListener('click',event=>{
  if(!event.target.closest('.account-menu')) closeAccountMenu();
  const date=event.target.closest('[data-mobile-date]');
  if(date) {
    mobileSelectedDate=date.dataset.mobileDate;
    renderRoster();bindCalendarDates();updateMobileLayout();
    document.querySelector(`[data-mobile-date="${mobileSelectedDate}"]`)?.focus({preventScroll:true});
  }
  if(event.target.closest('#rosterToday')) {
    mobileSelectedDate=isoDate(new Date());
    state.periodStart=(state.periodMode==='week'?startOfWeek(new Date()):startOfMonth(new Date())).toISOString();
    saveState();render();
  }
  if(phoneLayout.matches && event.target.closest('[data-view], [data-go], [data-overview]')) window.scrollTo({top:0,behavior:'instant'});
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && document.querySelector('#accountControls').classList.contains('is-open')) {closeAccountMenu();document.querySelector('#accountToggle').focus();}
});
document.querySelector('#activeUser').addEventListener('change',closeAccountMenu);
phoneLayout.addEventListener('change',()=>{closeAccountMenu();updateMobileLayout();});
render();
