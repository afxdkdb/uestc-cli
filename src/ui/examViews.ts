export const examViews = `
  function examDate(raw) {
    const date = /^(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})(?!\\d)/.exec(String(raw).trim());
    if (!date) return '';
    const day = date[1] + '-' + date[2].padStart(2, '0') + '-' + date[3].padStart(2, '0');
    const stamp = Date.parse(day + 'T00:00:00Z');
    return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === day ? day : '';
  }

  function termExam(ex, today, time) {
    const day = examDate(ex.date);
    const raw = String(ex.timeRange || '').replace(/：/g, ':');
    const range = /(\\d{1,2}:[0-5]\\d)\\s*[-~至–—～]\\s*(\\d{1,2}:[0-5]\\d)/.exec(raw);
    const start = range ? range[1].padStart(5, '0') : '';
    const end = range ? range[2].padStart(5, '0') : '';
    // Without a known end time, keep the exam pending through the exam day.
    const finished = Boolean(day && (day < today || (day === today && end && time >= end)));
    return { ...ex, day, start, end, finished, ongoing: Boolean(!finished && day===today && start && time>=start) };
  }

  const examFilter = $('examFilter');
  const examView = $('btnExamView');
  const monthNav = $('examMonthNav');
  const prevMonth = $('btnPrevExamMonth');
  const nextMonth = $('btnNextExamMonth');
  const thisMonth = $('btnThisExamMonth');
  let termSource, termRows = [], termToday, calendarView = false, selectedExamMonth;
  function updateTermExams(today, time) {
    const exams = state.exams.length ? state.exams : state.brief.upcomingExams || [];
    const rows = exams.map(ex => termExam(ex, today, time));
    if (exams === termSource && today === termToday && rows.every((ex, i) => ex.finished === termRows[i].finished && ex.ongoing===termRows[i].ongoing)) return;
    termToday = today;
    termSource = exams;
    termRows = rows;
    desk?.renderExamTrack();
    const done = termRows.filter(ex => ex.finished).length;
    $('examTotal').textContent = termRows.length;
    $('examFinished').textContent = done;
    $('examPending').textContent = termRows.length - done;
    renderTermExams();
  }

  function renderTermExams() {
    const mode = examFilter.querySelector(':checked').value;
    const visible = termRows.filter(ex => mode === 'all' || ex.finished === (mode === 'finished'));
    const box = $('allExamsList');
    if (!calendarView || !visible.length) monthNav.hidden = true;
    if (termRows.length && !visible.length) {
      clear(box);
      return empty(box, 'exam', mode === 'finished' ? '暂无已考完的考试' : '本学期考试已全部结束', '', 'yellow');
    }
    if (calendarView && (visible.length || (mode==='all' && desk?.hasCalendarTasks()))) return renderExamCalendar(box, visible);
    renderExamsList(box, visible);
  }

  function setExamView(show) {
    calendarView = show;
    examView.replaceChildren(
      icon(calendarView ? 'list' : 'calendar'),
      calendarView ? '切换为列表显示' : '切换为日历显示'
    );
  }
  examView.addEventListener('click', () => {
    setExamView(!calendarView);
    renderTermExams();
  });

  for (const button of [prevMonth, nextMonth, thisMonth]) {
    button.addEventListener('click', () => {
      selectedExamMonth = button.value;
      renderTermExams();
      if (button.disabled) (prevMonth.disabled ? nextMonth : prevMonth).focus({ preventScroll: true });
    });
  }

  function examEvent(ex) {
    const when = ex.start ? ex.start + '–' + ex.end : ex.timeRange || '时间待定';
    const daysLeft = (Date.parse(ex.day) - Date.parse(termToday)) / 86400000;
    const remaining = !ex.finished && !ex.ongoing && Number.isFinite(daysLeft) && daysLeft >= 0
      ? daysLeft === 0 ? '今天' : daysLeft === 1 ? '明天' : '还有 ' + daysLeft + ' 天' : '';
    const location = [ex.address, ex.seat ? '座位 ' + ex.seat : '', ex.status !== '正常' && ex.status].filter(Boolean);
    return el('div', { className: 'exam-event ' + (ex.finished ? 'green' : 'yellow') }, [
      named('div', 'exam-event-time', [remaining,when].filter(Boolean).join(' · ')),
      named('strong', '', ex.courseName),
      location.length ? named('div', '', location.join(' · ')) : null,
      ex.finished || ex.ongoing ? named('div', ex.finished ? 'exam-done' : 'exam-live', desk?.examTag(ex) || (ex.finished?'已考完':'考试中')) : null,
    ]);
  }

  function renderExamCalendar(box, visible) {
    clear(box);
    const months = new Map();
    const undated = [];
    for (const ex of visible) {
      if (!ex.day) {
        undated.push(ex);
        continue;
      }
      const month = ex.day.slice(0, 7);
      if (!months.has(month)) months.set(month, []);
      months.get(month).push(ex);
    }
    if(examFilter.querySelector(':checked').value==='all')desk?.extraMonths(months);
    const current = termToday.slice(0, 7);
    const followCurrent = selectedExamMonth === 'current';
    // Only an explicit jump to this month can show a month without matching exams.
    if (followCurrent && months.size && !months.has(current)) months.set(current, []);
    const keys = [...months.keys()].sort();
    monthNav.hidden = !keys.length;
    if (keys.length) {
      if (!followCurrent && !months.has(selectedExamMonth)) selectedExamMonth = undefined;
      const month = followCurrent ? current : selectedExamMonth || keys.find(key => key >= current) || keys.at(-1);
      thisMonth.disabled = month === current;
      const index = keys.indexOf(month);
      prevMonth.value = keys[index - 1] || '';
      nextMonth.value = keys[index + 1] || '';
      prevMonth.disabled = !prevMonth.value;
      nextMonth.disabled = !nextMonth.value;
      const exams = months.get(month);
      exams.sort((a, b) => a.day.localeCompare(b.day) || (a.start || '24:00').localeCompare(b.start || '24:00'));
      box.append(examMonth(month, exams));
    }
    if (undated.length) {
      const list = el('div');
      renderExamsList(list, undated);
      box.append(el('section', { className: 'exam-undated' }, [
        named('h3', '', '日期待定'), list,
      ]));
    }
  }

  function examMonth(month, exams) {
    // Calendar dates are Beijing civil dates. UTC arithmetic keeps them independent of the browser timezone.
    const cursor = new Date(month + '-01T00:00:00Z');
    const label = cursor.getUTCFullYear() + ' 年 ' + (cursor.getUTCMonth() + 1) + ' 月';
    const offset = (cursor.getUTCDay() + 6) % 7;
    cursor.setUTCMonth(cursor.getUTCMonth() + 1, 0);
    const days = cursor.getUTCDate();
    const body = el('tbody');
    const agenda = el('div', { className: 'exam-agenda' });
    const table = el('table', { className: 'exam-calendar', 'aria-label': label + '考试日历' }, [
      el('thead', {}, [el('tr', {}, DAYS.map(day => el('th', { scope: 'col', text: day })))]),
      body,
    ]);
    for (let week = 1 - offset; week <= days; week += 7) {
      const row = el('tr');
      for (let day = week; day < week + 7; day++) {
        if (day < 1 || day > days) {
          row.append(el('td', { className: 'outside' }));
          continue;
        }
        const date = month + '-' + String(day).padStart(2, '0');
        const entries = exams.filter(ex => ex.day === date);
        const cell = el('td', { 'data-date': date, 'aria-current': date === termToday ? 'date' : null });
        const number = el('time', { datetime: date, text: day });
        cell.append(number);
        if (entries.length) {
          cell.dataset.density = String(Math.min(3,entries.length));
          if (desk && (!entries.every(ex => ex.finished))) {
            const remaining = (Date.parse(date) - Date.parse(termToday)) / 86400000;
            cell.title = entries.length + ' 场考试' + (remaining > 0 ? ' · 距今 ' + remaining + ' 天' : '');
          }
          // Small screens keep the seven-day grid and move the full details directly below it.
          const details = el('div', { id: 'exams-' + date, tabindex: -1 });
          renderExamsList(details, entries);
          agenda.append(details);
          const jump = el('button', {
            type: 'button',
            className: 'exam-jump ' + (entries.every(ex => ex.finished) ? 'green' : 'yellow'),
            'aria-label': label + day + ' 日，查看 ' + entries.length + ' 场考试',
            'aria-controls': details.id,
            onclick: () => {
              details.focus({ preventScroll: true });
              details.scrollIntoView({ block: 'nearest' });
            },
          }, [String(day), named('small', '', entries.length + ' 场')]);
          cell.append(jump, ...entries.map(examEvent));
        }
        if(examFilter.querySelector(':checked').value==='all')desk?.calendarTasks(date,cell);
        row.append(cell);
      }
      body.append(row);
    }
    $('examMonthLabel').textContent = label;
    $('examMonthCount').textContent = exams.length + ' 场考试';
    return el('section', { className: 'exam-month' }, [table, agenda]);
  }

  examFilter.addEventListener('change', renderTermExams);
  // Capture a horizontal drag so the radio at release wins, even on touch screens.
  let examStartX = null;
  examFilter.addEventListener('pointerdown', e => {
    if (e.isPrimary && e.button === 0) examStartX = e.clientX;
  });
  examFilter.addEventListener('pointermove', e => {
    if (e.isPrimary && e.buttons === 1 && examStartX !== null && Math.abs(e.clientX - examStartX) > 10)
      examFilter.setPointerCapture(e.pointerId);
  });
  examFilter.addEventListener('pointercancel', () => { examStartX = null; });
  examFilter.addEventListener('pointerup', e => {
    if (!e.isPrimary) return;
    examStartX = null;
    if (!examFilter.hasPointerCapture(e.pointerId)) return;
    const label = document.elementFromPoint(e.clientX, e.clientY)?.closest('#examFilter label');
    if (label) label.click();
  });

  function renderExamsList(box, exams) {
    clear(box);
    if (!exams?.length) {
      empty(
        box,
        'exam',
        hasExams() ? '暂无考试安排' : '考表尚未加载',
        hasExams() || state.isStatic ? '' : '同步教务后可查看考试时间和地点。',
        'yellow'
      );
      return;
    }
    for (const ex of exams) {
      const d = ex.daysLeft,
        dt = String(ex.day ?? ex.date ?? '').match(/^(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})/);
      const flag = d == null ? ex.status || '' : d === 0 ? '今天' : d > 0 ? d + ' 天后' : '已结束';
      const term = ex.finished != null;
      const extra = [
        dt ? null : ex.date, ex.timeRange, ex.address, ex.seat ? '座位 ' + ex.seat : '',
        term && ex.status !== '正常' ? ex.status : '',
      ].filter(Boolean);
      box.append(
        el('div', { className: ex.finished ? 'exam finished' : 'exam' }, [
          dt
            ? el('div', { className: 'time-block', title: ex.date }, [
                named('small', '', dt[1]),
                text('', Number(dt[2]) + '/' + Number(dt[3])),
              ])
            : null,
          el('div', {}, [named('div', 'row-title', ex.courseName), named('div', 'row-sub', extra.join(' · '))]),
          term
            ? chip(desk?.examTag(ex) || (ex.finished ? '已考完' : '未考完'), ex.finished ? 'ok' : ex.ongoing?'warn':'')
            : flag ? chip(flag, d != null && d <= 7 && d >= 0 ? 'warn' : '') : null,
        ])
      );
    }
  }
`;
