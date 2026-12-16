export const examFocus = String.raw`
  function toExam(e) {
    return termExam(e, nowDay, nowTime);
  }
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
    const hint = active ? [] : [leaveTime(e)];
    if (!active) hint.push('预计可复习 ' + studyTime(e) + ' 小时');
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
        '可复习时间扣除了课程、考试、未完成日程、午休、晚餐和出发时间。默认提前 30 分钟出发，可在智能排期中调整。'
      ),
      focusControls(),
      examControls(),
      btn('核对课程成绩', async (ev) => {
        const current = owner,
          seq = fetchId;
        const control = ev.currentTarget;
        control.disabled = true;
        try {
          const grades = await get('grades', { mode: 'all' });
          if (current !== owner || seq !== fetchId) return;
          gradeStatus = grades.items.filter((r) => mark(r));
          renderTermExams();
          open('revision', selected);
        } catch (e) {
          notifyUI(e.message);
        } finally {
          if (seq === fetchId) control.disabled = false;
        }
      })
    );
    focusTick();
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
      if (e.day && e.start && when(e.day, e.start) > Date.now())
        item.append(
          flex(
            btn('智能排期', () => open('studyPlan', id), 'primary'),
            help(leaveTime(e))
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
