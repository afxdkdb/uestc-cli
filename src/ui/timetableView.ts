export const timetableView = `
  function fitTimetable() {
    const wrap = $('ttContainer');
    if (!wrap.offsetWidth) return;
    let top = 0;
    for (let node = wrap; node; node = node.offsetParent) top += node.offsetTop;
    wrap.style.setProperty('--tt-top', top + 'px');
  }
  const timetableObserver = new ResizeObserver(fitTimetable);
  for (const node of document.querySelectorAll('.topbar, .hero, #loginBar, #problem, #dayChanged, .weekbar, .term-toolbar, .term-help, .term-library, .plan-actions, #courseDrawer')) {
    timetableObserver.observe(node);
  }
  window.addEventListener('resize', fitTimetable);

  function renderTimetable() {
    const week = state.selectedWeek;
    const archive = desk?.scheduleView();
    const courses = archive?.courses || state.courses;
    if (desk) {
      $('backCurrent').hidden = !archive;
      document.querySelector('[data-export="schedule"]').hidden = !!archive;
    }
    $('btnPrevWeek').disabled = week <= 1;
    $('btnNextWeek').disabled = week >= (desk?.weekLimit() || state.maxWeek);
    $('btnThisWeek').disabled = !!archive || !state.currentWeek || week === state.currentWeek;
    const isCurWeek = !archive && state.currentWeek !== null && week === state.currentWeek;
    document.getElementById('weekIndicator').textContent = '第 ' + week + ' 周' + (isCurWeek ? '（本周）' : '');
    const wrap = document.getElementById('ttContainer');
    clear(wrap);
    if(desk?.alternateTable(courses,week))return;
    if (!courses?.length) {
      const loaded = archive || hasSched();
      empty(wrap, 'calendar', loaded ? '该学期暂无课程' : '课表尚未加载',
        state.isStatic || loaded ? '' : '点击「同步教务」获取课程和考试安排。');
      return;
    }

    // 按天收集本周课程并合并重叠区间，杜绝同节冲突丢课或 rowspan 错列
    const dayRaw = Array.from({ length: 8 }, () => []);
    for (const c of courses) {
      if (!Array.isArray(c?.weeks) || !c.weeks.includes(week) || !Array.isArray(c.slots)) continue;
      for (const slot of c.slots) {
        if (!slot || ![slot.dayOfWeek, slot.startSection, slot.endSection].every(Number.isInteger)) continue;
        const d = slot.dayOfWeek;
        const s = slot.startSection;
        const e = Math.min(12, Math.max(s, slot.endSection));
        if (d < 1 || d > 7 || s < 1 || s > 12) continue;
        dayRaw[d].push({ course: c, start: s, end: e });
      }
    }

    const grid = Array.from({ length: 8 }, () => Array(13).fill(null));
    const covered = Array.from({ length: 8 }, () => Array(13).fill(false));
    for (let d = 1; d <= 7; d++) {
      const list = dayRaw[d];
      list.sort((a, b) => a.start - b.start || b.end - a.end);
      const groups = [];
      for (const item of list) {
        const prev = groups.length > 0 ? groups[groups.length - 1] : null;
        if (prev && item.start <= prev.end) {
          prev.end = Math.max(prev.end, item.end);
          prev.items.push(item);
        } else {
          groups.push({ start: item.start, end: item.end, items: [item] });
        }
      }
      for (const g of groups) {
        grid[d][g.start] = { span: g.end - g.start + 1, items: g.items };
        for (let k = g.start; k <= g.end; k++) covered[d][k] = true;
      }
    }

    const todayDow = state.brief ? state.brief.dayOfWeek : -1;
    const table = el('table', { className: 'tt-table', 'aria-label': '第 ' + week + ' 周课表' });
    const thead = el('thead');
    const htr = el('tr');
    htr.appendChild(el('th', { className: 'tt-period', text: '节次' }));
    for (let d = 1; d <= 7; d++) {
      const isTodayCol = isCurWeek && d === todayDow;
      htr.appendChild(el('th', { className: isTodayCol ? 'today-col' : '', text: DAYS[d - 1] + (isTodayCol ? ' · 今天' : '') }));
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = el('tbody');
    for (let sec = 1; sec <= 12; sec++) {
      const tr = el('tr');
      const p = PERIODS[sec - 1];
      tr.appendChild(el('td', { className: 'tt-period num' }, [
        el('div', { text: '第' + p[0] + '节' }),
        el('div', { className: 'meta', text: p[1] }),
      ]));
      for (let d = 1; d <= 7; d++) {
        const entry = grid[d][sec];
        const className = isCurWeek && d===todayDow ? 'tt-cell today-col' : 'tt-cell';
        if (entry) {
          const td = el('td', { className, rowspan: entry.span });
          td.style.gridRow = 'span ' + entry.span;
          const stack = el('div', { className: 'tt-stack' });
          const hasConflict = entry.items.length > 1;
          for (const item of entry.items) {
            const c = item.course;
            const fullTip = c.courseName + ' · 第' + item.start + '-' + item.end + '节 · ' + (c.room || '待定') + (c.teacher ? (' · ' + c.teacher) : '');
            const block = el('button', {
              type: 'button',
              title: fullTip,
              'aria-label': (hasConflict ? '课程冲突 · ' : '') + DAYS[d - 1] + ' · ' + fullTip,
              'data-day': d, 'data-start': PERIODS[item.start-1][1].split(':').reduce((a,v)=>a*60+Number(v),0),
              'data-end': PERIODS[item.end-1][1].split(':').reduce((a,v)=>a*60+Number(v),0)+45,
              className: 'tt-block ' + hashColorClass(c.courseName),
              onclick: () => showCourseDetail(c, d, item.start, item.end),
            }, [
              hasConflict ? el('span', { className: 'tt-conflict-badge', text: '冲突 · 第' + item.start + '-' + item.end + '节' }) : null,
              el('div', { className: 'tt-name', text: c.courseName }),
              el('div', { className: 'tt-meta', text: c.room || '教室待定' }),
              el('div', { className: 'tt-meta', text: c.teacher || '' }),
            ]);
            Object.assign(block, {lesson: c, slotDay: d, slotStart: item.start});
            // Grid lines in the merged cell are relative to its first period.
            block.style.gridRow = (item.start - sec + 1) + ' / span ' + (item.end - item.start + 1);
            stack.appendChild(block);
          }
          td.appendChild(stack);
          tr.appendChild(td);
        } else if (!covered[d][sec]) {
          tr.appendChild(el('td', { className }));
        }
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    desk?.liveTable();
    desk?.centerToday();
    fitTimetable();
  }

  function showCourseDetail(c, day, s, e) {
    const drawer = document.getElementById('courseDrawer');
    clear(drawer);
    drawer.classList.add('show');
    drawer.appendChild(el('div', { className: 'section-head' }, [
      el('strong', { text: c.courseName + (c.courseId ? ('（' + c.courseId + '）') : '') }),
      el('button', { className: 'btn', text: '关闭', onclick: () => drawer.classList.remove('show') }),
    ]));
    drawer.appendChild(el('div', { className: 'meta num', text: '时间：' + DAYS[day - 1] + ' 第' + s + '-' + e + '节 · 教室：' + (c.room || '待定') + ' · 教师：' + (c.teacher || '未知') + ' · 周次：' + (c.weeksText || c.weeks.join(',')) }));
    desk?.adjustButton(drawer, c, day, s, e);
    drawer.scrollIntoView({ behavior: 'auto', block: 'nearest' });
  }
`;
