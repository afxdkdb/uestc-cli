import { taskActions } from './taskActions.js';

export const planner = String.raw`
  ${taskActions}
  const when = (day, time) => Date.parse(day + 'T' + time + ':00+08:00');
  const periodStart = (i) => PERIODS[i - 1]?.[1];
  // Keep the active timetable separate from the all-term planning index.
  let agendaIndex = [];
  function addTermEvents(out, term) {
    const start = term.calendar?.startDate;
    if (!start) return;
    const seen = new Set();
    for (const c of term.courses || []) {
      for (const w of c.weeks || []) {
        if (!Number.isInteger(w) || w < 1 || w > (term.calendar.totalWeeks || 30)) continue;
        for (const s of c.slots || []) {
          if (!periodStart(s.startSection) || !periodStart(s.endSection) ||
              !Number.isInteger(s.dayOfWeek) || s.dayOfWeek < 1 || s.dayOfWeek > 7) continue;
          const key = JSON.stringify([occurrence(c, w, s), c.courseName, c.room, c.teacher]);
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({
            kind: '课程', termKey:term.key, termStart:start, week:w,
            sectionId:c.courseId, occurrenceKey:occurrence(c,w,s),
            name: c.courseName, place:c.room, teacher:c.teacher,
            date: dayShift(start, 7 * (w - 1) + s.dayOfWeek - 1),
            from: periodStart(s.startSection),
            to: clock(minute(periodStart(s.endSection)) + 45),
          });
        }
      }
    }
  }
  function makeIndex() {
    if (typeof renderExamTrack === 'function') renderExamTrack();
    rebuildBooks();
    index = [];
    for (const t of books) if (t.current) addTermEvents(index, t);
    for (const e of state.exams) {
      const row = termExam(e, nowDay, nowTime);
      if (row.day)
        index.push({
          kind: '考试', termKey:books.find(t=>t.current)?.key,
          examId: examKey(row),
          name: e.courseName,
          date: row.day,
          from: row.start,
          to: row.end,
          place: [e.address, e.seat ? '座位 ' + e.seat : ''].filter(Boolean).join(' '),
        });
    }
    index.push(...(prefs.tasks || []));
    const byTime = (a, b) => (a.date + a.from).localeCompare(b.date + b.from);
    index.sort(byTime);
    agendaIndex = index.slice();
    const knownPapers = new Set(state.exams.map(e=>oldExamKey(termExam(e,nowDay,nowTime))));
    for (const t of books) {
      if (t.current) continue;
      if (t.saved) addTermEvents(agendaIndex,t);
      for (const ex of t.papers || []) {
        const row = termExam(ex, nowDay, nowTime);
        if (!row.day || knownPapers.has(oldExamKey(row))) continue;
        knownPapers.add(oldExamKey(row));
        const id = JSON.stringify([t.key,examBase(row),oldExamKey(row)]);
        agendaIndex.push({kind:'考试', termKey:t.key, name:ex.courseName,
          examId:id,date:row.day,from:row.start,to:row.end,
          place:[ex.address,ex.seat && '座位 '+ex.seat].filter(Boolean).join(' ')});
      }
    }
    agendaIndex.sort(byTime);
    const active = [];
    for (const e of agendaIndex) {
      e.conflict = false;
      if (e.done || !e.from || !e.to) continue;
      for (let i = active.length - 1; i >= 0; i--) {
        const a = active[i];
        if (a.date !== e.date || a.to <= e.from) active.splice(i, 1);
        else a.conflict = e.conflict = true;
      }
      active.push(e);
    }
    if ($('phoneLogin')) scheduleMobileWidgets();
  }
  function remaining(e) {
    if (!e.from || e.done) return '';
    const delta = Math.ceil((when(e.date, e.from) - Date.now()) / 60000);
    if (delta <= 0 && e.kind === '作业') return '已逾期';
    if (delta <= 0) return e.to && when(e.date, e.to) > Date.now() ? '进行中' : e.id ? '已逾期' : '已结束';
    return delta >= 1440
      ? '还有 ' + Math.floor(delta / 1440) + ' 天 ' + Math.floor((delta % 1440) / 60) + ' 小时'
      : '还有 ' + (delta >= 60 ? Math.floor(delta / 60) + ' 小时 ' : '') + (delta % 60) + ' 分钟';
  }
  function toCalendar(rows) {
    const esc = (s) =>
      String(s || '')
        .replace(/\\/g, '\\\\')
        .replace(/\r?\n/g, '\\n')
        .replace(/[,;]/g, (t) => '\\' + t);
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//UESTC-CLI//Campus Planner//ZH',
      'CALSCALE:GREGORIAN',
    ];
    const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    for (const e of rows) {
      const key = e.id || [e.date, e.from, e.to, e.kind, e.name, e.place].join('|');
      let hash = 2166136261;
      for (const c of key) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + e.date + '-' + (hash >>> 0) + '@uestc-cli.local',
        'DTSTAMP:' + stamp(Date.now()),
        'SUMMARY:' + esc(e.name),
        'LOCATION:' + esc(e.place)
      );
      if (e.from) lines.push('DTSTART:' + stamp(when(e.date, e.from)), 'DTEND:' + stamp(e.from===e.to ? when(e.date,e.from)+60000 : when(e.date, e.to)));
      else lines.push('DTSTART;VALUE=DATE:' + e.date.replaceAll('-', ''));
      if (e.from && prefs.reminders) {
        const offsets =
          e.kind === '考试'
            ? [prefs.examDay ?? 1440, prefs.examSoon ?? 120]
            : [e.id ? (prefs.taskLead ?? 60) : (prefs.classLead ?? 15)];
        for (const mins of new Set(offsets))
          if (mins > 0)
            lines.push(
              'BEGIN:VALARM',
              'ACTION:DISPLAY',
              'DESCRIPTION:' + esc(e.name),
              'TRIGGER:-PT' + mins + 'M',
              'END:VALARM'
            );
      }
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    downloadFile(new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }), 'campus-plan.ics');
    notifyUI('保存 ICS 后，打开文件即可导入系统日历');
  }
  function editTask(e = {}) {
    const form = box('desk-box');
    const extra=taskSettings(e), before=JSON.stringify(prefs.tasks), account=owner;
    const name = inp('text', e.name || '', { placeholder: '例如 课程报告', maxlength: 90 });
    const date = inp('date', e.date || anchor, { min: '2000-01-01', max: '2099-12-31' });
    const from = inp('time', e.from || '18:00'),
      to = inp('time', e.to || '19:00');
    const kind = select(
      ['作业', '实验', '答辩', '比赛', '复习', '其他'].map((v) => [v, v]),
      e.kind || '作业',
      '日程类型'
    );
    const place = inp('text', e.place || '', { maxlength: 100, placeholder: '选填' });
    const error = node('div', '', 'desk-error');
    const fixDeadline = () => { if(kind.value==='作业' && from.value >= to.value) to.value=from.value; };
    from.onchange=kind.onchange=fixDeadline;
    fixDeadline();
    const submit = btn(
      '保存日程',
      () => {
        if (
          !name.value.trim() ||
          !date.value ||
          !date.validity.valid ||
          !from.value ||
          !to.value ||
          from.value > to.value || (from.value === to.value && kind.value !== '作业')
        ) {
          error.textContent = '请填写名称、日期和时间，结束时间须晚于开始时间。';
          return;
        }
        const item = {
          id: e.id || crypto.randomUUID(),
          name: name.value.trim(),
          kind: kind.value,
          ...(e.exam ? { exam: e.exam } : {}),
          ...(e.notice ? { notice: e.notice } : {}),
          date: date.value,
          from: from.value,
          to: to.value,
          place: place.value.trim(),
          done: !!e.done,
        };
        if(account!==owner || before!==JSON.stringify(prefs.tasks)){
          error.textContent='日程已发生变化，请重新打开后再编辑。';
          return;
        }
        let batch;
        try {batch=extra.build(item);} catch(err){error.textContent=err.message;return;}
        const rows=[...(prefs.tasks || []).filter((r) => r.id !== e.id),...batch];
        error.textContent=taskGraphError(rows);
        if(error.textContent || !writeTasks(rows))return;
        anchor = item.date;
        if (view === 'reviewTask') open(item.exam ? 'revision' : 'plan', item.exam);
        else redraw();
        if (batch.some(t=>t.conflict)) notifyUI('日程已保存，与同一天的其他安排有冲突');
        else if(batch.length>1)notifyUI('已添加 '+batch.length+' 次重复安排');
      },
      'primary'
    );
    form.append(
      node('strong', e.id ? '编辑日程' : '添加日程'),
      flex(label('名称', name), label('类型', kind), label('地点', place)),
      flex(label('日期', date), label('开始（作业为截止时间）', from), label('结束', to)),
      extra.area,
      error,
      flex(
        submit,
        btn('取消', () => (view === 'reviewTask' ? open(e.exam ? 'revision' : 'plan', e.exam) : form.remove()))
      )
    );
    main.querySelector('#taskForm')?.remove();
    form.id = 'taskForm';
    (main.querySelector('.agenda-head') || main.querySelector('h2')).after(form);
    name.focus();
  }
  const monthLabel = (date) => date.slice(0, 4) + ' 年 ' + Number(date.slice(5, 7)) + ' 月';
  const shortDay = (date) => Number(date.slice(5, 7)) + '月' + Number(date.slice(8)) + '日';
  const agendaType = (entry) => entry.id ? 'task' : entry.kind === '考试' ? 'exam' : 'class';
  function planButton(text, symbol, fn, cls = '') {
    const b = btn(text, fn, cls);
    b.prepend(icon(symbol));
    return b;
  }
  function planArrow(title, n, fn) {
    const b = planButton('', n < 0 ? 'left' : 'right', fn, 'agenda-arrow');
    b.setAttribute('aria-label', title);
    b.title = title;
    return b;
  }
  function renderAgendaCalendar(start, end, choose) {
    const first = anchor.slice(0, 7) + '-01';
    const next = dayShift(first, 32).slice(0, 7) + '-01';
    const byDay = new Map();
    for (const e of agendaIndex) {
      if (e.date < first || e.date >= next) continue;
      if (!byDay.has(e.date)) byDay.set(e.date, []);
      byDay.get(e.date).push(e);
    }
    const calendar = box('agenda-calendar');
    const grid = box('agenda-dates', ...DAYS.map(d => node('small', d.slice(1))));
    const date = inp('date', anchor, { 'aria-label': '日程日期', min: '2000-01-01', max: '2099-12-31' });
    date.onchange = () => {
      if (date.value && date.validity.valid) choose(date.value, 'day', '.agenda-picker input');
    };
    const picker = el('label', {className: 'agenda-picker'}, [monthLabel(anchor), icon('chevron'), date]);
    const flip = n => {
      const base = n > 0 ? next : dayShift(first, -1).slice(0, 7) + '-01';
      const last = dayShift(dayShift(base, 32).slice(0, 7) + '-01', -1);
      const target = base.slice(0, 8) + anchor.slice(8);
      choose(target > last ? last : target, period, '.agenda-cal-head button:' + (n > 0 ? 'last' : 'first') + '-of-type');
    };
    calendar.append(box('agenda-cal-head', picker, planArrow('上一月', -1, () => flip(-1)), planArrow('下一月', 1, () => flip(1))));
    const week = dayShift(anchor, -weekDay(anchor));
    const weekEnd = dayShift(week, 7);
    const reveal = planButton('展开月历', 'calendar', () => {
      const expanded = calendar.classList.toggle('expanded');
      reveal.setAttribute('aria-expanded', String(expanded));
      reveal.lastChild.textContent = expanded ? '收起月历' : '展开月历';
    }, 'agenda-expand');
    reveal.setAttribute('aria-expanded', 'false');
    picker.after(reveal);
    for (let i = 0; i < weekDay(first); i++)
      grid.append(node('span', '', week < first ? '' : 'outside-week'));
    for (let day = first; day < next; day = dayShift(day, 1)) {
      const entries = byDay.get(day) || [];
      const dots = box('agenda-dots');
      for (const type of new Set(entries.map(agendaType))) dots.append(node('i', '', 'agenda-dot-' + type));
      const cell = btn(String(Number(day.slice(8))), () => choose(day, 'day', '[data-plan-day="' + day + '"]'));
      cell.dataset.planDay = day;
      dropTask(cell,day,()=>choose(day,'day'));
      cell.className = 'agenda-day';
      cell.classList.toggle('outside-week', day < week || day >= weekEnd);
      cell.classList.toggle('in-week', period === 'week' && day >= start && day < end);
      cell.setAttribute('aria-pressed', String(day === anchor));
      if (day === nowDay) cell.setAttribute('aria-current', 'date');
      const conflict = entries.some(e => e.conflict);
      if (conflict) cell.classList.add('conflict');
      const desc = day + ' ' + DAYS[weekDay(day)] + '，' + entries.length + ' 项' + (conflict ? '，时间冲突' : '');
      cell.setAttribute('aria-label', desc);
      cell.title = desc;
      cell.append(dots);
      grid.append(cell);
    }
    const legend = box('agenda-key');
    for (const [type, name] of [['class', '课程'], ['exam', '考试'], ['task', '个人']])
      legend.append(box('', node('i', '', 'agenda-dot-' + type), name));
    calendar.append(grid, legend);
    return calendar;
  }
  function agendaEmpty(end, choose) {
    const empty = box('agenda-empty');
    const art = $('agendaArt').content.cloneNode(true);
    const next = agendaIndex.find(e => !e.done && e.date >= end);
    empty.append(art, node('strong', {day:'这一天还没有安排',week:'这一周还没有安排',month:'这个月还没有安排'}[period]),
      node('span', '可以添加一条日程，或换个日期看看。'));
    if (next) {
      const jump = btn('下一项 · ' + shortDay(next.date) + ' ' + DAYS[weekDay(next.date)],
        () => choose(next.date, 'day'), 'agenda-jump');
      jump.append(icon('arrow'));
      empty.append(jump);
    }
    return empty;
  }

  panels.plan = () => {
    anchor = anchor || nowDay;
    const start = period === 'day' ? anchor : period === 'week' ? dayShift(anchor, -weekDay(anchor)) : anchor.slice(0, 7) + '-01';
    const end = period === 'month' ? dayShift(start, 32).slice(0, 7) + '-01' : dayShift(start, period === 'day' ? 1 : 7);
    const rows = agendaIndex.filter(e => e.date >= start && e.date < end);
    const choose = (date, mode, selector) => {
      const previous = period;
      anchor = date;
      period = mode;
      redraw();
      const target = main.querySelector(selector || '.agenda-range');
      target?.focus({ preventScroll: true });
      if (previous !== period && !reducedMotion()) {
        const thumb = main.querySelector('.agenda-modes i');
        const order = ['day', 'week', 'month'];
        const delta = 100 * (order.indexOf(previous) - order.indexOf(period));
        thumb.animate?.([{ transform: 'translateX(' + delta + '%)' }, { transform: 'translateX(0)' }],
          { duration: 325, easing: 'cubic-bezier(.2,.93,.34,1.12)' });
      }
    };
    const move = n => {
      const date = period === 'month'
        ? n > 0 ? end : dayShift(start, -1).slice(0, 7) + '-01'
        : dayShift(anchor, n * (period === 'week' ? 7 : 1));
      choose(date, period, '.agenda-nav button:' + (n > 0 ? 'last' : 'first') + '-of-type');
    };
    const modes = box('agenda-modes', node('i'));
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', '日程视图');
    for (const [key, text] of [['day', '日'], ['week', '周'], ['month', '月']]) {
      const b = btn(text, () => choose(anchor, key, '.agenda-modes [aria-pressed="true"]'));
      b.setAttribute('aria-pressed', String(key === period));
      modes.append(b);
    }
    const download = planButton('导入系统日历', 'download', () => toCalendar(rows.filter(e => !e.done)), 'agenda-export');
    download.disabled = !rows.some(e => !e.done);
    download.title = download.disabled ? '当前视图没有可导出的日程' : '下载当前视图中未完成的日程（ICS）';
    const today = btn('今天', () => choose(nowDay, 'day', '.agenda-today'), 'agenda-today');
    download.setAttribute('aria-label', '导入系统日历');
    const heading = main.querySelector('h2');
    const add = btn('＋ 添加日程', () => editTask(), 'primary agenda-add');
    const head = box('agenda-head', heading, download, add);
    const tasks = agendaIndex.filter(e => e.id && e.date === nowDay);
    const done = tasks.filter(e => e.done).length;
    const todo = planButton('待办中心', 'tasks', () => open('todos'), 'agenda-todos');
    todo.append(node('span', tasks.length ? '今日完成 ' + done + ' / ' + tasks.length : '今日暂无待办'), icon('right'));
    const calendar = renderAgendaCalendar(start, end, choose);
    const body = box('agenda-body');
    body.dataset.period = period;
    const navTitle = period === 'day' ? shortDay(anchor) + ' ' + DAYS[weekDay(anchor)] :
      period === 'week' ? shortDay(start) + ' – ' + shortDay(dayShift(end, -1)) : monthLabel(anchor);
    const range = node('strong', navTitle, 'agenda-range');
    range.setAttribute('aria-live', 'polite');
    range.tabIndex = -1;
    const unit = { day: '天', week: '周', month: '月' }[period];
    const nav = box('agenda-nav', planArrow('上一' + unit, -1, () => move(-1)), range, planArrow('下一' + unit, 1, () => move(1)));
    const tools = box('agenda-tools', nav, today, modes);
    const section = box('agenda-board');
    body.append(box('agenda-aside', calendar, todo), tools, section);
    main.append(head, agendaTerms(choose), body);
    if (!state.brief.term?.startDate && state.courses.length) section.append(help('缺少学期起始日期，暂不排列课程。'));
    if (period === 'week') {
      const strip = box('agenda-week');
      for (let i = 0; i < 7; i++) {
        const day = dayShift(start, i);
        const count = rows.filter(r => r.date === day).length;
        const b = btn(DAYS[i], () => choose(day, 'day'));
        b.append(node('b', String(+day.slice(8))), node('small', count ? count + ' 项' : '—'));
        if (day === nowDay) b.setAttribute('aria-current', 'date');
        dropTask(b,day,()=>choose(day,'day'));
        strip.append(b);
      }
      section.append(strip);
    }
    const list = box('agenda-events');
    if (!rows.length) list.append(agendaEmpty(end, choose));
    let lastDay = '';
    for (const e of rows) {
      if (period !== 'day' && lastDay !== e.date) {
        lastDay = e.date;
        const jump = btn(shortDay(e.date) + ' ' + DAYS[weekDay(e.date)], () => choose(e.date, 'day'), 'agenda-group');
        jump.append(icon('right'));
        list.append(jump);
      }

      const actions = [];
      if (e.id)
        actions.push(
          btn(e.done ? '撤销完成' : '完成', () => {
            if(changeTask(e,{done:!e.done}))redraw();
          }),
          btn('编辑', () => editTask(e)),
          btn('删除', () => {
            if (confirm('删除这条个人日程？')) {
              if(writeTasks(prefs.tasks.filter((t) => t.id !== e.id)))redraw();
            }
          })
        );
      const info = box('agenda-copy', node('strong', e.name));
      const meta = box('agenda-meta', node('span', e.kind, 'agenda-type'));
      if (e.termKey && e.termKey !== state.calendarLabel) meta.append(node('span', termTitle(e.termKey) + (e.week ? ' · 第 ' + e.week + ' 周' : '')));
      if (e.place) meta.append(box('agenda-place', icon('pin'), e.place));
      if (e.done) meta.append(node('span', '已完成', 'agenda-done'));
      if(e.priority==='high')meta.append(node('span','重要','desk-warn'));
      if(e.repeat)meta.append(node('span',taskRepeats.find(([k])=>k===e.repeat)?.[1]));
      if(e.subtasks?.length)meta.append(node('span','子任务 '+e.subtasks.filter(s=>s.done).length+'/'+e.subtasks.length));
      if((e.dependsOn?.length||e.subtasks?.length||e.notice) && !e.done)actions.push(btn('待办详情',()=>open('todos',dueGroup(e))));
      if (e.conflict) meta.append(node('span', '时间冲突', 'desk-warn'));
      meta.append(node('small', remaining(e), 'desk-remaining'));
      info.append(meta);
      const time = box('agenda-time', node('strong', e.from || '待定'), node('small', e.to || ''));
      const row = box('agenda-event', time, info);
      dragTask(row,e);
      row.dataset.type = agendaType(e);
      row.classList.toggle('completed', !!e.done);
      if (actions.length) row.append(box('agenda-actions', ...actions));
      list.append(row);
    }
    if (period === 'day' && rows.length > 0 && rows.length <= 2) {
      const next = agendaIndex.find(e => !e.done && e.date >= end);
      if (next) {
        const jump = planButton('下一项', 'calendar', () => choose(next.date, 'day'), 'agenda-next');
        jump.append(node('span', shortDay(next.date) + ' ' + (next.from || '')), node('strong', next.name), icon('right'));
        list.append(jump);
      }
    }
    list.id = 'agendaRows';
    list.dataset.start = start;
    list.dataset.end = end;
    section.append(list);
    const note = help('个人日程可拖至日历改期，或选择编辑。作业以开始时间为截止时间。仅导出当前视图中未完成的日程。');
    note.classList.add('agenda-note');
    note.prepend(icon('privacy'));
    main.append(note);
  };
  let previewDay = '';
  let previewOwner, previewToday;
  function overviewWeek(first) {
    if (!nowDay) return;
    const monday = dayShift(nowDay, -weekDay(nowDay));
    const dates = Array.from({ length: 7 }, (_, i) => dayShift(monday, i));
    if (previewOwner !== owner || previewToday !== nowDay || !dates.includes(previewDay)) previewDay = nowDay;
    previewOwner = owner;
    previewToday = nowDay;
    const rail = $('overviewWeek'), preview = $('dayPreview');
    const today = previewDay === nowDay;
    const selected = $('returnDay');
    selected.textContent = today ? '查看日程' : '回到今天';
    selected.onclick = () => today ? navigate('plan') : pick(nowDay);
    function pick(date) {
      previewDay = date;
      overviewWeek(first);
      if (!reducedMotion())
        preview.animate?.([{ opacity: .45, transform:'translateY(5px)' }, { opacity:1, transform:'none' }],
          { duration: 210, easing:'ease-out' });
    }
    dates.forEach((day, i) => {
      const events = planningRows().filter(e => e.date === day && !e.done && (!layout.private || !e.id));
      const kind = events.some(e => e.kind === '考试') ? 'exam' : events.length ? 'lesson' : '';
      let control = rail.children[i];
      if (!control) {
        control = el('button', { type: 'button' }, [node('span', ''), node('strong', ''), node('i', '')]);
        rail.append(control);
      }
      control.onclick = () => pick(day);
      control.setAttribute('aria-pressed', String(previewDay === day));
      control.setAttribute('aria-label', day + ' ' + DAYS[i] + '，' + events.length + ' 项安排');
      control.classList.toggle('is-today', day === nowDay);
      control.dataset.mark = kind;
      control.children[0].textContent = day === nowDay ? '今天' : DAYS[i];
      control.children[1].textContent = String(+day.slice(8));
    });
    if (today) {
      preview.replaceChildren(first, btn('周课表', () => navigate('schedule')));
      if(!layout.private){
        const items=planningRows().filter(e=>e.date===nowDay&&!e.done&&(!e.to||e.to>=nowTime));
        if(items.length){
          const rail=box('upcoming-track desk-sensitive');
          for(const item of items.slice(0,4)){
            const b=btn('',()=>{anchor=nowDay;period='day';open('plan');},'track-entry');
            b.dataset.type=item.kind==='考试'?'exam':item.kind==='课程'?'class':'task';
            b.append(node('time',item.from||'待定'),node('strong',item.name),node('small',item.place||item.kind));
            b.title=[item.name,item.place,item.from,item.to].filter(Boolean).join(' · ');
            rail.append(b);
          }
          preview.append(rail);
        }
      }
      return;
    }
    const rows = planningRows().filter(e => e.date === previewDay && !e.done && (!layout.private || !e.id));
    preview.replaceChildren();
    if (!rows.length) preview.append(help('这一天暂无已记录的安排'));
    for (const e of rows) {
      const detail = box('', node('b', e.name), node('small', [e.kind, e.place, e.teacher].filter(Boolean).join(' · ')));
      preview.append(box('week-event', node('time', e.from || '待定'), detail));
    }
  }
  function todayStrip() {
    examBanner();
    renderIntelligence();
    if (calendarView && termToday) renderTermExams();
    const strip = $('nowStrip'),
      t = state.brief.term;
    const current = planningRows().find(
      (e) => e.kind === '课程' && e.date === nowDay && e.from <= nowTime && e.to > nowTime
    );
    const next = planningRows().find((e) => e.kind === '课程' && e.date + e.from > nowDay + nowTime);
    const left = index.filter((e) => e.kind === '课程' && e.date + e.to > nowDay + nowTime).length;
    const task = index.find((e) => e.id && !e.done && e.date + e.from >= nowDay + nowTime);
    const now = current ? current.name + ' · 上课中' : next ? '下一节 · ' + next.name : '暂无待上课程';
    const item = current || next;
    const first = box(
      '',
      node('b', now),
      node(
        'small',
        item
          ? [
              item.date === nowDay ? '今天' : item.date.slice(5),
              item.from,
              item.place,
              item.teacher,
              current ? '距下课 ' + (minute(item.to) - minute(nowTime)) + ' 分钟' : remaining(item),
            ]
              .filter(Boolean)
              .join(' · ')
          : '以当前课表为准'
      )
    );
    if (current && next)
      first.append(
        node(
          'small',
          ['下一节 ' + next.name, next.place, next.teacher, remaining(next)].filter(Boolean).join(' · ')
        )
      );
    const progress = box('');
    if (t?.currentWeek && t.totalWeeks) {
      const rest = t.startDate
        ? Math.ceil((Date.parse(dayShift(t.startDate, t.totalWeeks * 7)) - Date.parse(nowDay)) / 86400000)
        : null;
      progress.append(
        node('b', '第 ' + t.currentWeek + ' / ' + t.totalWeeks + ' 周 · 剩余 ' + left + ' 次课'),
        el('progress', { max: t.totalWeeks, value: t.currentWeek - 1, 'aria-label': '已完成教学周' }),
        node('small', '已完成 ' + (t.currentWeek - 1) + ' 周' + (rest > 0 ? ' · 距参考假期 ' + rest + ' 天' : ''))
      );
    } else progress.append(help('当前不在参考教学周内'));
    const tasks = index.filter((e) => e.id && e.date === nowDay);
    overviewWeek(first);
    strip.replaceChildren(
      el('h2', null, [el('i', {className:'tint green'}, [icon('tasks')]), '学期与待办']),
      progress,
      box(
        '',
        node('b', '今日任务 ' + tasks.filter((e) => e.done).length + '/' + tasks.length),
        node('small', todoSummary()),
        node('small', task && !layout.private ? task.name + ' · ' + remaining(task) : '')
      ),
      box(
        'todo-actions',
        btn('待办中心', () => open('todos'))
      )
    );
  }
`;
