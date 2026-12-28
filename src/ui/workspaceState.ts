export const workspaceState = String.raw`
  // Only a page slug travels in the URL. Never persist query text or course names here.
  const routeKey = () => location.hash.startsWith('#/') && navButtons.some(b => b.dataset.view === location.hash.slice(2))
    ? location.hash.slice(2) : 'today';
  let tabKey = '', tabReady = false, restoring = false;
  function routeTo(page, push) {
    if (!push || restoring || location.hash === '#/' + page) return;
    try { history.pushState(null, '', '#/' + page); } catch { /* Some embedded browsers disallow history. */ }
  }
  function followRoute() {
    if (location.hash && !location.hash.startsWith('#/')) return;
    const key = routeKey();
    if (key === $('main').dataset.page) return;
    restoring = true;
    try {
      if (modal.open) modal.close();
      if (noticeDialog.open) closeNotice();
      navigate(key);
    } finally { restoring = false; }
  }
  window.addEventListener('popstate', followRoute);
  window.addEventListener('hashchange', followRoute);
  const choice = (control, value, fallback) => {
    control.value = [...control.options].some(o => o.value === value) ? value : fallback;
  };
  function saveWorkspace() {
    if (!tabReady || !tabKey || !state.brief) return;
    try {
      sessionStorage.setItem(tabKey, JSON.stringify({
        week: archive || state.currentWeek === state.selectedWeek ? null : state.selectedWeek,
        table: tableMode, day: singleDay.value, date: nowDay, classDay: state.classDay,
        exams: examFilter.querySelector(':checked').value, calendarView, month: selectedExamMonth,
        filter: state.filter, source: noticeSource, origin: origin.value, order: orderNews.value,
        since: since.value, until: until.value, feed: feedFilter.value, feedSort: feedSort.value,
      }));
    } catch { /* Leave navigation functional without storage. */ }
  }
  function restoreWorkspace() {
    const id = owner ? owner + '-view-' + currentTerm() : '';
    if (tabReady && id === tabKey) return;
    tabReady = true;
    tabKey = id;
    let v = {};
    try { v = id && JSON.parse(sessionStorage.getItem(id)) || {}; } catch {}
    if (Number.isInteger(v.week) && v.week > 0 && v.week <= state.maxWeek) state.selectedWeek = v.week;
    choice(tableChoice, v.table, matchMedia('(max-width: 620px)').matches ? 'day' : 'week');
    tableMode = tableChoice.value;
    choice(singleDay, v.date === nowDay ? v.day : '', String(state.brief.dayOfWeek || weekDay(nowDay) + 1));
    state.classDay = v.date === nowDay && v.classDay === 'tomorrow' ? 'tomorrow' : 'today';
    state.filter = v.filter === 'unread' ? 'unread' : 'all';
    for (const b of $('dayChoice').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.day === state.classDay));
    for (const b of $('msgFilter').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.filter === state.filter));
    const checked = [...examFilter.querySelectorAll('input')].find(i => i.value === v.exams);
    (checked || examFilter.querySelector('input')).checked = true;
    selectedExamMonth = /^(current|\d{4}-(0[1-9]|1[0-2]))$/.test(v.month) ? v.month : undefined;
    setExamView(v.calendarView === true);
    termSource = null;
    noticeSource = [...document.querySelectorAll('[data-notice-source]')].some(b => b.dataset.noticeSource === v.source) ? v.source : '';
    choice(origin, v.origin, 'all');
    choice(orderNews, v.order, 'time');
    choice(feedFilter, v.feed, 'all');
    choice(feedSort, v.feedSort, 'time');
    since.value = v.since || '';
    until.value = v.until || '';
    department.value = term.value = '';
  }
  window.addEventListener('pagehide', saveWorkspace);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveWorkspace(); });
  for (const event of ['click', 'change']) {
    document.addEventListener(event, e => {
      if (e.target.closest('#view-schedule,#msgFilter,#dayChoice,.notice-filters,#deskNoticeFilters,#feedFilter')) saveWorkspace();
    });
  }
  function centerToday() {
    const wrap = $('ttContainer'), today = wrap.querySelector('th.today-col');
    if (!today || !wrap.clientWidth || wrap.scrollWidth <= wrap.clientWidth) return;
    const offset = today.getBoundingClientRect().left - wrap.getBoundingClientRect().left;
    wrap.scrollLeft += offset - (wrap.clientWidth - today.offsetWidth - 80) / 2;
  }
  function findLesson(course, semester) {
    const weeks = [...(course.weeks || [])].sort((a,b) => a-b);
    const current = state.currentWeek || state.selectedWeek;
    let week = weeks.find(w => w >= current) ?? weeks.at(-1) ?? current;
    const slots = [...(course.slots || [])].sort((a,b) => a.dayOfWeek - b.dayOfWeek || a.startSection - b.startSection);
    if (semester && !semester.current) return {week:weeks[0] || 1, slot:slots[0]};
    const today = state.brief.dayOfWeek;
    const upcoming = week === state.currentWeek && slots.find(s => s.dayOfWeek > today ||
      s.dayOfWeek === today && minute(periodStart(s.endSection)) + 45 > minute(nowTime));
    if (upcoming) return {week, slot: upcoming};
    if (week === state.currentWeek) week = weeks.find(w => w > current) ?? week;
    return {week, slot: week <= state.currentWeek ? slots.at(-1) : slots[0]};
  }
  function locateLesson(c, semester) {
    if (modal.open) modal.close();
    const {week, slot} = findLesson(c, semester);
    archive = semester && !semester.current ? semester : null;
    if (slot) singleDay.value = String(slot.dayOfWeek);
    if (tableMode === 'pair') tableChoice.value = tableMode = 'week';
    navigate('schedule');
    switchWeek(week);
    saveWorkspace();
    const block = [...$('ttContainer').querySelectorAll('button')].find(b =>
      b.lesson === c && (!slot || b.slotDay === slot.dayOfWeek && b.slotStart === slot.startSection));
    if (!block) return;
    block.classList.add('located');
    block.focus({preventScroll: true});
    block.scrollIntoView({block: 'nearest', inline: 'center'});
    setTimeout(() => block.classList.remove('located'), 4500);
  }
`;
