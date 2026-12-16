export const examFocus = String.raw`
  function toExam(e) {
    return termExam(e, nowDay, nowTime);
  }
  function studyTime(end) {
    const slots = [];
    // Clip overlapping activities to the daily study window before summing.
    for (let d = nowDay; d <= end.slice(0, 10); d = dayShift(d, 1)) {
      const start = Math.max(Date.now(), when(d, '08:00'));
      const stop = Math.min(when(end.slice(0, 10), end.slice(11)), when(d, '22:00'));
      if (stop <= start) continue;
      let cursor = start;
      for (const e of index) {
        if (e.date !== d || e.done || !e.from || !e.to) continue;
        const a = when(d, e.from),
          b = when(d, e.to);
        if (a > cursor) slots.push(Math.min(a, stop) - cursor);
        cursor = Math.max(b, cursor);
        if (cursor >= stop) break;
      }
      if (cursor < stop) slots.push(stop - cursor);
    }
    return (slots.reduce((n, x) => n + x, 0) / 3600000).toFixed(1);
  }
  const examKey = (e) => [e.courseCode, e.courseName, e.examTypeName, e.day, e.start].join('|');
  function examBanner() {
    const bar = $('examFocus');
    if (!bar) return;
    const e = state.brief.upcomingExams?.map(toExam).find((x) => x.day && x.start && !x.finished);
    const active = e && e.day === nowDay && nowTime >= e.start;
    bar.hidden = !e || e.day > dayShift(nowDay, 14) || prefs.examMode === 'off';
    if (bar.hidden) return;
    const tasks = index.filter((t) => t.exam === examKey(e));
    const duration = minute(e.end) - minute(e.start);
    const mins = Math.max(0, Math.ceil((when(e.day, active ? e.end : e.start) - Date.now()) / 60000));
    const detail = [
      e.day,
      e.start + '–' + e.end,
      duration > 0 ? duration + ' 分钟' : '',
      e.address,
      e.seat ? '座位 ' + e.seat : '',
    ].filter(Boolean);
    const hint = [];
    if (!active) hint.push('预计可复习 ' + studyTime(e.day + ' ' + e.start) + ' 小时');
    if (tasks.length) hint.push('复习进度 ' + tasks.filter((t) => t.done).length + '/' + tasks.length);
    const hours = Math.floor(mins / 60);
    bar.replaceChildren(
      box(
        '',
        node('b', active ? '考试中 · 距结束' : '距离下一场考试'),
        node('strong', (hours ? hours + ' 小时 ' : '') + (mins % 60) + ' 分钟')
      ),
      box('', node('strong', e.courseName), node('small', detail.join(' · ')), node('small', hint.join(' · '))),
      btn('复习计划', () => open('revision', examKey(e)), 'primary')
    );
  }
  function examTag(e) {
    if (!e.finished) return e.day === nowDay && e.start && e.start <= nowTime ? '考试中' : '未考完';
    const term = state.brief.term;
    if (!term || !gradeStatus.length) return '已考完';
    const key = term.academicYear + '-' + term.semester.match(/[12]/)?.[0];
    const published = gradeStatus.some(
      (r) => termKey(r.semester) === key && gradeText(r.courseName) === gradeText(e.courseName)
    );
    return published ? '已考完 · 课程已出分' : '已考完 · 暂未查到成绩';
  }
  panels.revision = (selected) => {
    const exams = state.exams.map(toExam).sort((a, b) => (a.day + a.start).localeCompare(b.day + b.start));
    main.append(
      help(
        '可用复习时间按每天 08:00 到 22:00 估算，扣除课表、考试和未完成日程的重叠时间。出分按本学期同名课程匹配。'
      ),
      btn('核对课程成绩', async (ev) => {
        const current = owner,
          seq = fetchId;
        ev.currentTarget.disabled = true;
        try {
          const grades = await get('grades', { mode: 'all' });
          if (current !== owner || seq !== fetchId) return;
          gradeStatus = grades.items.filter((r) => mark(r));
          renderTermExams();
          open('revision', selected);
        } catch (e) {
          notifyUI(e.message);
        } finally {
          if (seq === fetchId) main.querySelector('button').disabled = false;
        }
      })
    );
    if (!exams.length) main.append(help('同步考表后可为每门考试安排复习。'));
    for (const e of exams.sort(
      (a, b) =>
        Number(examKey(b) === selected) - Number(examKey(a) === selected) || Number(a.finished) - Number(b.finished)
    )) {
      const id = examKey(e),
        tasks = (prefs.tasks || []).filter((t) => t.exam === id);
      const item = box(
        'desk-box',
        node('strong', e.courseName),
        help(
          [examTag(e), e.day, e.timeRange, e.address, e.seat ? '座位 ' + e.seat : ''].filter(Boolean).join(' · ')
        )
      );
      const bar = el('progress', { max: tasks.length || 1, value: tasks.filter((t) => t.done).length });
      item.append(flex(bar, '已完成 ' + bar.value + ' / ' + tasks.length));
      for (const task of tasks) {
        item.append(
          line(
            task.name,
            task.date + ' ' + task.from + '–' + task.to,
            btn(task.done ? '撤销完成' : '完成', () => {
              task.done = !task.done;
              save();
              makeIndex();
              todayStrip();
              open('revision', id);
            }),
            btn('编辑', () => open('reviewTask', task))
          )
        );
      }
      if (!e.finished)
        item.append(
          btn('添加复习任务', () =>
            open('reviewTask', { kind: '复习', name: '复习 · ' + e.courseName, date: nowDay, exam: id })
          )
        );
      main.append(item);
    }
  };
  panels.reviewTask = (item) => {
    anchor = item.date;
    editTask(item);
  };
`;
