import { icon } from './art.js';

// Shared artwork for both directions. Palette and orientation are set by the ticket.
export const shuttleBoard = `
  <div class="shuttle-heading">
    <h2><i class="tint blue">${icon('bus')}</i>下一班车</h2>
    <div class="shuttle-clock"><span id="routeDay"></span><span id="routeClock"></span></div>
    <button type="button" class="shuttle-toggle" id="showShuttleTable" aria-expanded="false" aria-controls="shuttleTable">
      ${icon('calendar')}全部时刻${icon('chevron')}
    </button>
  </div>
  <div id="fullBusList"></div>
  <section id="shuttleTable" aria-label="双向参考时刻表" hidden>
    <div class="shuttle-table-head">
      <div class="switch" id="shuttleDays" role="group" aria-label="班车时刻表类型">
        <button type="button" data-kind="weekday">工作日</button>
        <button type="button" data-kind="weekend">周末</button>
      </div>
      <span id="shuttleKey"></span>
    </div>
    <div id="shuttleTimes"></div>
    <p>班次按内置时刻表估算，临时调整和预约请在企业微信「成电在线」核对。</p>
  </section>
  <template id="shuttleArt">
    <svg class="shuttle-art" viewBox="0 0 240 130" aria-hidden="true" focusable="false">
      <circle cx="175" cy="42" r="34" fill="#ffdf84"/>
      <path fill="#fff" opacity=".85" d="M159 33h64q-3-8-14-7-4-13-15-12-9 0-13 9-9-2-13 5-7 0-9 5M14 45h54q-4-6-11-5-7-14-19-8-6 2-7 7-10-2-17 6"/>
      <path fill="currentColor" opacity=".15" d="M15 105V78h14V64h20V51h16v18h7V33h8v-5h6v5h8v28h14V45h15v25h54V46h18v13h13v21h17v25z"/>
      <path stroke="#fff" opacity=".6" stroke-width="3" stroke-dasharray="4 4" d="M79 40v30m8-30v30m95-18v24m7-24v24"/>
      <path fill="#73c9b1" d="M7 108q2-16 18-15 0-17 17-17 2-7 11-6l11 38m88 0 21-36q14-6 21 6 17-9 22 14 13-1 18 16"/>
      <g stroke="#428f93" stroke-width="2.4" stroke-linecap="round">
        <ellipse fill="#98dfc1" stroke="none" cx="202" cy="66" rx="14" ry="25"/>
        <path fill="none" d="M202 58v49m0-32 7-8m-7 13-8-8"/>
        <path fill="#ffc75c" stroke="none" d="M19 78q10-37 19-18 19 35-5 35-17 0-14-17"/>
        <path d="M31 73v36m0-22-7-7"/>
      </g>
      <path d="M3 108h232" stroke="currentColor" stroke-width="2" opacity=".28" stroke-linecap="round"/>
      <ellipse cx="122" cy="113" rx="88" ry="5" fill="currentColor" opacity=".14"/>
      <g class="shuttle-coach">
        <path fill="#324367" d="M54 92h137v13H54z"/>
        <rect x="67" y="45" width="70" height="12" rx="6" fill="var(--bus-mid)"/>
        <path fill="var(--bus-paint)" d="M45 94V62q0-10 11-10h114q10 0 13 11l6 20v14q0 7-8 7H54q-9 0-9-10"/>
        <path fill="white" d="M45 84h101v14H45z"/>
        <path fill="var(--bus-mid)" d="M143 52h27q10 0 13 11l6 20v14q0 7-8 7h-38z"/>
        <path fill="#364a78" d="M148 68q0-3 3-3h28l6 20h-37z"/>
        <path fill="#7ca7dd" d="M150 67h28l5 16h-33z"/>
        <path fill="#c9eafd" d="M151 67h15l-15 15zm20 0h6l-16 16h-6z"/>
        <rect x="151" y="56" width="24" height="6" rx="3" fill="#243763"/>
        <path d="M157 59h12" stroke="#ffda6c" stroke-width="2" stroke-linecap="round"/>
        <rect x="51" y="60" width="65" height="21" rx="4" fill="#344777"/>
        <path fill="#9dd6ff" d="M54 63h17v15H54zm21 0h17v15H75zm21 0h17v15H96z"/>
        <path fill="#e2f3ff" opacity=".75" d="M54 63h12L54 75zm21 0h14L75 77zm21 0h15L96 78z"/>
        <rect x="120" y="60" width="19" height="39" rx="3" fill="#334579"/>
        <path stroke="#abd9fc" stroke-width="6" d="M125 64v29m9-29v29"/>
        <path d="M50 90h24m33 0h9" stroke="var(--bus-mid)" stroke-width="3"/>
        <path d="M151 93h6m23 0h5" stroke="#fff2a7" stroke-width="5" stroke-linecap="round"/>
        <rect x="162" y="96" width="12" height="4" rx="1" fill="#ffca4f"/>
        <path d="M46 86v6" stroke="#ff9779" stroke-width="4"/>
        <g fill="#283966">
          <circle cx="68" cy="102" r="11"/><circle cx="156" cy="102" r="11"/>
        </g>
        <g fill="var(--bus-mid)" stroke="#f1f6ff" stroke-width="3">
          <circle cx="68" cy="102" r="5"/><circle cx="156" cy="102" r="5"/>
        </g>
      </g>
      <path stroke="currentColor" stroke-linecap="round" stroke-width="2" opacity=".62" fill="none" d="M109 20q6 1 8 5 2-5 8-6m-83 0q5 1 7 4 2-4 6-5"/>
    </svg>
  </template>
`;

export const shuttleView = String.raw`
  const shuttleToggle = $('showShuttleTable');
  const timetablePanel = $('shuttleTable');
  const dayChoices = $('shuttleDays').querySelectorAll('button');
  const stops = {'qsh-sh':['清水河','沙河'], 'sh-qsh':['沙河','清水河']};
  let activeSchedule, shuttleClock, todaySchedule;

  function routeLabel(d) {
    const ends = stops[d.direction];
    return el('div',{className:'shuttle-route'}, ends
      ? [ends[0],icon('arrow'),ends[1]]
      : [String(d.routeName || '校车')]);
  }

  function departureTicket(d) {
    const card = el('section',{className:'route shuttle-ticket','data-route':d.direction});
    const top = el('div',{className:'shuttle-body'},[routeLabel(d)]);
    const later = el('div',{className:'later'});
    if (d.nextTime) {
      const wait = Number.isFinite(d.minutesUntil)
        ? text('shuttle-wait', d.minutesUntil > 0 ? d.minutesUntil + ' 分钟后' : '即将发车') : null;
      top.append(el('div',{className:'shuttle-time'},[named('strong','',d.nextTime),wait]));
      const more = (d.upcoming || []).filter(t => t > d.nextTime);
      if (more.length) later.append('后续', ...more.map(t => named('time','',t)));
      else if (shuttleTimes[d.direction]?.[todaySchedule]?.at(-1) === d.nextTime)
        later.append('今日末班');
    } else {
      top.append(el('div',{className:'shuttle-time'},[named('b','','今日已停发')]));
      later.append(d.nextDayFirst ? '明日首班 ' + d.nextDayFirst + ' · ' +
        (d.nextDayType === 'weekday' ? '工作日' : '周末') : '明日班次请查看企业微信校车预约');
    }
    top.append(later, $('shuttleArt').content.cloneNode(true));
    card.append(top, el('div',{className:'shuttle-stop'},[icon('pin'),String(d.boardingPoint || '站点待定')]));
    return card;
  }

  function renderShuttleTable() {
    if (timetablePanel.hidden) return;
    for (const b of dayChoices) b.setAttribute('aria-pressed',String(b.dataset.kind === activeSchedule));
    const today = activeSchedule === todaySchedule;
    $('shuttleKey').textContent = today ? '浅色为已发车时刻' : '参考时刻';
    const grid = $('shuttleTimes');
    grid.replaceChildren();
    for (const [direction, days] of Object.entries(shuttleTimes)) {
      const times = days[activeSchedule];
      const next = today ? times.find(t => t > shuttleClock) : null;
      const row = el('div',{className:'shuttle-table-row','data-route':direction},[routeLabel({direction})]);
      const list = el('div',{className:'shuttle-hours'});
      for (const t of times) {
        const cls = t === next ? 'next' : today && t <= shuttleClock ? 'past' : '';
        const item = named('time',cls,t);
        if (t === next) item.prepend('下一班 ');
        list.append(item);
      }
      row.append(list);
      grid.append(row);
    }
  }
  shuttleToggle.onclick = () => {
    timetablePanel.hidden = !timetablePanel.hidden;
    shuttleToggle.setAttribute('aria-expanded',String(!timetablePanel.hidden));
    activeSchedule = todaySchedule;
    renderShuttleTable();
  };
  for (const b of dayChoices) b.onclick = () => {
    if (activeSchedule === b.dataset.kind) return;
    activeSchedule = b.dataset.kind;
    renderShuttleTable();
  };

  function renderShuttles(departures, time, kind) {
    if (activeSchedule === todaySchedule) activeSchedule = kind;
    todaySchedule = kind;
    shuttleClock = time;
    $('routeDay').textContent = kind === 'weekday' ? '工作日' : '周末';
    const list = $('fullBusList');
    if (departures?.length) {
      list.replaceChildren(...departures.map(departureTicket));
    } else empty(list,'bus','暂无班车时刻','可展开全部时刻查看参考班次','blue');
    renderShuttleTable();
  }
`;
