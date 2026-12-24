export const planner = String.raw`
  const when = (day, time) => Date.parse(day + 'T' + time + ':00+08:00');
  const periodStart = (i) => PERIODS[i - 1]?.[1];
  function makeIndex() {
    if (typeof renderExamTrack === 'function') renderExamTrack();
    const start = state.brief.term?.startDate;
    index = [];
    if (start)
      for (const c of state.courses) {
        for (const w of c.weeks || [])
          for (const s of c.slots || []) {
            if (!periodStart(s.startSection) || !periodStart(s.endSection)) continue;
            index.push({
              kind: '课程',
              name: c.courseName,
              place: c.room,
              teacher: c.teacher,
              date: dayShift(start, 7 * (w - 1) + s.dayOfWeek - 1),
              from: periodStart(s.startSection),
              to: clock(minute(periodStart(s.endSection)) + 45),
              week: w,
            });
          }
      }
    for (const e of state.exams) {
      const row = termExam(e, nowDay, nowTime);
      if (row.day)
        index.push({
          kind: '考试',
          examId: examKey(row),
          name: e.courseName,
          date: row.day,
          from: row.start,
          to: row.end,
          place: [e.address, e.seat ? '座位 ' + e.seat : ''].filter(Boolean).join(' '),
        });
    }
    index.push(...(prefs.tasks || []));
    index.sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from));
    const active = [];
    for (const e of index) {
      e.conflict = false;
      if (e.done || !e.from || !e.to) continue;
      for (let i = active.length - 1; i >= 0; i--) {
        const a = active[i];
        if (a.date !== e.date || a.to <= e.from) active.splice(i, 1);
        else a.conflict = e.conflict = true;
      }
      active.push(e);
    }
  }
  function remaining(e) {
    if (!e.from || e.done) return '';
    const delta = Math.ceil((when(e.date, e.from) - Date.now()) / 60000);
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
      if (e.from) lines.push('DTSTART:' + stamp(when(e.date, e.from)), 'DTEND:' + stamp(when(e.date, e.to)));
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
    const submit = btn(
      '保存日程',
      () => {
        if (
          !name.value.trim() ||
          !date.value ||
          !date.validity.valid ||
          !from.value ||
          !to.value ||
          from.value >= to.value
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
        prefs.tasks = [...(prefs.tasks || []).filter((r) => r.id !== e.id), item];
        anchor = item.date;
        save();
        makeIndex();
        todayStrip();
        if (view === 'reviewTask') open(item.exam ? 'revision' : 'plan', item.exam);
        else redraw();
        if (item.conflict) notifyUI('日程已保存，与同一天的其他安排有冲突');
      },
      'primary'
    );
    form.append(
      flex(label('名称', name), kind, label('地点', place)),
      flex(label('日期', date), label('开始 / 截止', from), label('结束', to)),
      error,
      flex(
        submit,
        btn('取消', () => (view === 'reviewTask' ? open(e.exam ? 'revision' : 'plan', e.exam) : form.remove()))
      )
    );
    main.querySelector('#taskForm')?.remove();
    form.id = 'taskForm';
    main.querySelector('h2').after(form);
    name.focus();
  }
  panels.plan = () => {
    main.append(btn('待办中心', () => open('todos')));
    anchor = anchor || nowDay;
    const start =
      period === 'day'
        ? anchor
        : period === 'week'
          ? dayShift(anchor, -weekDay(anchor))
          : anchor.slice(0, 7) + '-01';
    const end =
      period === 'month' ? dayShift(start, 32).slice(0, 7) + '-01' : dayShift(start, period === 'day' ? 1 : 7);
    const rows = index.filter((e) => e.date >= start && e.date < end);
    const move = (n) => {
      anchor =
        period === 'month'
          ? n > 0
            ? end
            : dayShift(start, -1).slice(0, 7) + '-01'
          : dayShift(start, n * (period === 'week' ? 7 : 1));
      redraw();
    };
    const date = inp('date', anchor, { 'aria-label': '日程日期' });
    date.onchange = () => {
      if (date.value) {
        anchor = date.value;
        redraw();
      }
    };
    const modes = [
      ['day', '日'],
      ['week', '周'],
      ['month', '月'],
    ].map(([v, l]) =>
      btn(
        l,
        () => {
          period = v;
          redraw();
        },
        period === v ? 'selected' : ''
      )
    );
    const download = btn('导入系统日历', () => toCalendar(rows.filter((e) => !e.done)));
    download.disabled = !rows.some((e) => !e.done);
    const tasks = index.filter((e) => e.id && e.date === nowDay);
    main.append(
      flex(
        ...modes,
        btn('上一' + { day: '天', week: '周', month: '月' }[period], () => move(-1)),
        date,
        btn('下一' + { day: '天', week: '周', month: '月' }[period], () => move(1)),
        btn('今天', () => {
          anchor = nowDay;
          redraw();
        })
      ),
      flex(
        btn('＋ 添加日程', () => editTask(), 'primary'),
        download,
        help('导出当前视图未完成的日程 · 今日任务 ' + tasks.filter((e) => e.done).length + '/' + tasks.length)
      )
    );
    if (!state.brief.term?.startDate && state.courses.length) main.append(help('缺少学期起始日期，暂不排列课程。'));
    if (period !== 'day') {
      const grid = box('desk-month', ...DAYS.map((d) => node('strong', d)));
      for (let i = 0; i < weekDay(start); i++) grid.append(node('span'));
      for (let day = start; day < end; day = dayShift(day, 1)) {
        const entries = rows.filter((e) => e.date === day);
        const target = day,
          cell = btn(String(+day.slice(-2)), () => {
            anchor = target;
            period = 'day';
            redraw();
          });
        cell.className = [
          entries.length ? 'has' : '',
          day === nowDay ? 'current' : '',
          entries.some((e) => e.conflict) ? 'conflict' : '',
        ].join(' ');
        if (entries.length) cell.append(node('small', entries.length + ' 项 · ' + entries[0].name));
        grid.append(cell);
      }
      main.append(grid);
    }
    if (!rows.length) main.append(help('这段时间没有已知日程。'));
    const list = box('');
    for (const e of rows) {
      const actions = [];
      if (e.id)
        actions.push(
          btn(e.done ? '撤销完成' : '完成', () => {
            e.done = !e.done;
            save();
            makeIndex();
            todayStrip();
            redraw();
          }),
          btn('编辑', () => editTask(e)),
          btn('删除', () => {
            if (confirm('删除这条个人日程？')) {
              prefs.tasks = prefs.tasks.filter((t) => t.id !== e.id);
              save();
              makeIndex();
              todayStrip();
              redraw();
            }
          })
        );
      const row = line(
        (e.done ? '已完成 · ' : '') + e.name,
        [e.kind, e.date, e.from ? e.from + '–' + e.to : '时间待定', e.place].filter(Boolean).join(' · '),
        node('span', e.conflict ? '时间冲突' : '', 'desk-warn'),
        node('small', remaining(e), 'desk-remaining'),
        ...actions
      );
      list.append(row);
    }
    list.id = 'agendaRows';
    list.dataset.start = start;
    list.dataset.end = end;
    main.append(list);
    main.append(help('个人日程保存在本机浏览器，作业以开始时间作为截止提醒时间。'));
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
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        preview.animate?.([{ opacity: .45, transform:'translateY(5px)' }, { opacity:1, transform:'none' }],
          { duration: 210, easing:'ease-out' });
    }
    dates.forEach((day, i) => {
      const events = index.filter(e => e.date === day && !e.done && (!layout.private || !e.id));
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
      return;
    }
    const rows = index.filter(e => e.date === previewDay && !e.done && (!layout.private || !e.id));
    preview.replaceChildren();
    if (!rows.length) preview.append(help('这一天暂无已记录的安排'));
    for (const e of rows) {
      const detail = box('', node('b', e.name), node('small', [e.kind, e.place, e.teacher].filter(Boolean).join(' · ')));
      preview.append(box('week-event', node('time', e.from || '待定'), detail));
    }
  }
  function todayStrip() {
    examBanner();
    if (calendarView && termToday) renderTermExams();
    const strip = $('nowStrip'),
      t = state.brief.term;
    const current = index.find(
      (e) => e.kind === '课程' && e.date === nowDay && e.from <= nowTime && e.to > nowTime
    );
    const next = index.find((e) => e.kind === '课程' && e.date + e.from > nowDay + nowTime);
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
