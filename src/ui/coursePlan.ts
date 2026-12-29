import { lessonLedger } from './lessonLedger.js';
import { termPicker } from './termPicker.js';

export const coursePlan = String.raw`
  let original = [],
    archive = null,
    differences = [],
    alreadySynced = false,
    checkingPlan = false;
  const currentTerm = () =>
    state.brief.cacheStatus?.semesterId ||
    (state.brief.term ? state.brief.term.academicYear + state.brief.term.semester : '');
  const additions = () => prefs.lessons?.[currentTerm()] || [];
  const occurrence = (c, w, s) =>
    [c.courseId || c.courseName, w, s.dayOfWeek, s.startSection, s.endSection].join('|');
  function withAdjustments(raw, changes) {
    if (!changes.length) return raw;
    return raw
      .flatMap((c) => {
        return c.slots.flatMap((s) => {
          const weeks = c.weeks.filter((w) => !changes.some((ch) => ch.remove === occurrence(c, w, s)));
          return weeks.length ? [{ ...c, weeks, weeksText: weeks.join(','), slots: [s] }] : [];
        });
      })
      .concat(changes.filter((c) => c.slots));
  }
  function applyLessons(courses) {
    if (courses) original = courses;
    archive = null;
    const changes = additions();
    const restored = prefs.lessonRestore && lessonVersion(activeLessonTable());
    state.courses = withAdjustments(restored?.courses || original, changes);
    const b = state.brief;
    if (changes.length || restored || !courses) {
      const rows = (w, d) =>
        state.courses
          .flatMap((c) =>
            c.weeks.includes(w)
              ? c.slots
                  .filter((s) => s.dayOfWeek === d)
                  .map((s) => ({
                    ...c,
                    ...s,
                    startTime: periodStart(s.startSection),
                    endTime: clock(minute(periodStart(s.endSection)) + 45),
                  }))
              : []
          )
          .sort((a, b) => a.startSection - b.startSection);
      b.todayClasses = rows(state.currentWeek, b.dayOfWeek);
      if (b.tomorrowWeek !== 1 || state.currentWeek === 1)
        b.tomorrowClasses = rows(b.tomorrowWeek, (b.dayOfWeek % 7) + 1);
    }
    state.maxWeek = computeMaxWeek();
    $('btnCoursePlan').textContent = changes.length ? '调整记录 · ' + changes.length : '管理课表';
  }
  const lessonText = (c) =>
    c.slots.map((s) => DAYS[s.dayOfWeek - 1] + ' ' + s.startSection + '–' + s.endSection + ' 节').join('、') +
    ' · ' +
    c.weeks.join(',') +
    ' 周 · ' +
    [c.room, c.teacher].filter(Boolean).join(' · ');
  // Keep the original 3 table columns. Metadata is only copied to this account's journal.
  function lessonChange(c, cells, before) {
    const keys = lesson => lesson.weeks.flatMap(w=>lesson.slots.map(s=>occurrence(lesson,w,s)));
    const all=keys(c), old=new Set(before ? keys(before) : []);
    const changed=all.filter(key=>!old.has(key));
    // Dropping one week does not change the other weeks' room, time or teacher.
    const changedDetails=before && (before.room!==c.room || before.teacher!==c.teacher || before.courseName!==c.courseName);
    const targets=changedDetails?all:changed;
    if(targets.length && targets.length<=200)
      cells.target={sectionId:c.courseId||'', keys:targets, room:c.room||'', teacher:c.teacher||''};
    return cells;
  }
  function comparePlans(before, after) {
    const rest = [...after],
      report = [],
      missing = [];
    const id = (c) => c.courseId || c.courseName;
    for (const c of before) {
      const i = rest.findIndex(
        (d) => id(c) === id(d) && lessonText(c) === lessonText(d) && c.courseName === d.courseName
      );
      if (i >= 0) rest.splice(i, 1);
      else missing.push(c);
    }
    for (const c of missing) {
      const matches = rest.filter(d=>id(c)===id(d));
      const next = matches.length===1 && missing.filter(d=>id(c)===id(d)).length===1 ? matches[0] : null;
      if (next) {
        rest.splice(rest.indexOf(next),1);
        report.push(lessonChange(next,[next.courseName,lessonText(c),lessonText(next)],c));
      } else report.push([c.courseName, lessonText(c), '已移除']);
    }
    for (const c of rest) report.push(lessonChange(c,[c.courseName,'新增',lessonText(c)]));
    return report;
  }
  function changeNotice(diff, synced = false) {
    alreadySynced = synced;
    differences = diff;
    const n = $('lessonChanges');
    n.hidden = !diff.length;
    n.textContent = diff.length + ' 处课表变化 · 查看对比';
    n.onclick = () => open('lessons');
  }
  async function compareSchedule(manual = false) {
    const id = state.brief.cacheStatus?.semesterId;
    const account = owner;
    if (!/^\d+$/.test(id) || !account || checkingPlan || state.health !== 'active')
      return manual && notifyUI('请先登录并同步本学期课表');
    if (
      !manual &&
      (state.academic?.autoSync || differences.length || prefs.autoCheck === false || Date.now() - (prefs.lastCompare || 0) < 43200000)
    )
      return;
    checkingPlan = true;
    try {
      const before = original;
      const result = await get('compare', { term: id });
      if (original !== before) return;
      if (account !== owner || state.brief.cacheStatus?.semesterId !== id) return;
      const diff = comparePlans(original, result.courses);
      changeNotice(diff);
      rememberChanges('课表', diff, '待核对');
      prefs.lastCompare = diff.length ? 0 : Date.now();
      save();
      if (manual && view === 'lessons') {
        open('lessons');
        notifyUI(diff.length ? '发现课表变化，确认后可同步' : '与教务课表一致');
      }
    } catch (e) {
      if (manual) notifyUI(e.message);
    } finally {
      checkingPlan = false;
    }
  }
  function commitLesson(next) {
    const old = additions();
    const adding = next.length > old.length;
    const changed = adding ? next.at(-1) : old.find(r => !next.includes(r));
    prefs.lessons ??= {};
    const previous=prefs.lessons[currentTerm()];
    prefs.lessons[currentTerm()] = next;
    if(!save() && owner){prefs.lessons[currentTerm()]=previous;return;}
    if (changed) {
      const kind = changed.remove ? changed.slots ? '调课' : '停课' : '补课';
      const fields=[changed.courseName || changed.prior, (adding ? '' : '撤销') + kind,
        [changed.prior, changed.slots ? lessonText(changed) : ''].filter(Boolean).join(' → ')];
      if (!adding && changed.remove) fields.target={keys:[changed.remove]};
      rememberChanges('课表', [adding && changed.slots ? lessonChange(changed,fields) : fields], '本机');
    }
    applyLessons();
    makeIndex();
    lastMinute = '';
    renderAll();
    open('lessons');
  }
  function editLesson(current) {
    const c = current?.c || {};
    const input = inp('text', c.courseName || '', { maxlength: 70, placeholder: '课程名称' });
    const room = inp('text', c.room || '', { maxlength: 60 }),
      teacher = inp('text', c.teacher || '', { maxlength: 40 });
    const week = inp('number', current?.week || state.selectedWeek, {
      min: 1,
      max: Math.max(state.maxWeek, 30),
      step: 1,
    });
    const day = select(
      DAYS.map((d, i) => [i + 1, d]),
      current?.slot.dayOfWeek || state.brief.dayOfWeek,
      '上课日'
    );
    const slots = PERIODS.map(([n, t]) => [n, '第' + n + '节 · ' + t]);
    const start = select(slots, current?.slot.startSection || 1, '起始节次'),
      end = select(slots, current?.slot.endSection || 2, '结束节次');
    const old = current ? occurrence(c, current.week, current.slot) : null;
    const entry = {
      remove: old,
      prior: current
        ? c.courseName +
          ' · 第' +
          current.week +
          '周 ' +
          DAYS[current.slot.dayOfWeek - 1] +
          ' ' +
          current.slot.startSection +
          '–' +
          current.slot.endSection +
          '节'
        : '',
    };
    const actions = flex(
      btn(
        old ? '保存调课' : '添加课程',
        () => {
          if (!input.value.trim() || !week.value || !week.validity.valid || +end.value < +start.value)
            return notifyUI('请填写课程名并核对周次、节次');
          state.selectedWeek = +week.value;
          commitLesson([
            ...additions(),
            {
              ...entry,
              courseId: 'local-' + crypto.randomUUID(),
              courseName: input.value.trim(),
              teacher: teacher.value,
              room: room.value,
              weeks: [+week.value],
              weeksText: week.value,
              slots: [{ dayOfWeek: +day.value, startSection: +start.value, endSection: +end.value }],
            },
          ]);
        },
        'primary'
      )
    );
    if (old) actions.append(btn('仅停这一次课', () => commitLesson([...additions(), entry])));
    return box(
      'desk-box',
      node('strong', old ? '调整这一次课' : '临时课程或补课'),
      flex(label('课名', input), label('教师', teacher), label('教室', room)),
      flex(label('教学周', week), day, start, '至', end),
      actions
    );
  }
  ${lessonLedger}
  panels.lessons = (current) => {
    const term=viewedTerm();
    if(term?.saved&&!layout.private) {
      main.append(lessonLibrary(term,owner,current?.page==='history'),attendancePanel(term,owner,current?.attend));
    }
    if(!current?.c)current=undefined;
    prefs.autoCheck ??= true;
    main.append(
      help('调整仅在此浏览器生效，关联当前学期。教务同步和原始课表文件保留学校数据，图片和个人日历包含调整。')
    );
    if (!archive && currentTerm()) main.append(editLesson(current));
    else if (!archive) main.append(help('请先设置校历或同步学期课表。'));
    for (const [i, r] of (archive ? [] : additions()).entries()) {
      main.append(
        line(
          r.courseName || '停课',
          [r.prior, r.slots ? lessonText(r) : ''].filter(Boolean).join(' → '),
          btn('撤销', () => commitLesson(additions().filter((_, j) => j !== i)))
        )
      );
    }
    main.append(
      flex(
        btn('检查课表变化', () => compareSchedule(true)),
        btn('变更时间线', () => open('timeline','课表')),
        btn('变更与联动调整',()=>open('impact')),
        state.academic?.autoSync ? help('已开启每 6 小时自动同步') : check('每 12 小时检查课表', 'autoCheck')
      )
    );
    if (differences.length)
      main.append(
        table(['课程', '调整前', '调整后'], differences),
        flex(
          alreadySynced ? help('本地课表已更新') : btn('同步课表', async () => {
            try {
              await partial('schedule');
              notifyUI('已同步教务课表');
            } catch (e) {
              notifyUI(e.message);
            }
          }),
          btn('已查看', () => {
            changeNotice([]);
            prefs.lastCompare = Date.now();
            save();
            open('lessons');
          })
        )
      );
    main.append(help('在课表顶部选择学期，各学期按校历排入日程。'));
  };
  ${termPicker}
  function scheduleView() {
    paintTerm();
    return archive;
  }
  const weekLimit = () => archive ? archive.calendar?.totalWeeks || Math.max(20, ...archive.courses.flatMap(c => c.weeks)) : state.maxWeek;

  function pngWeek() {
    const courses = archive?.courses || state.courses;
    const week = state.selectedWeek;
    const canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d');
    canvas.width = 2520;
    canvas.height = 2880;
    ctx.fillStyle = '#fafaff';
    ctx.fillRect(0, 0, 2520, 2880);
    function draw(x, y, s, size, ink = '#242547', width = 280, weight = 600) {
      ctx.font = weight + ' ' + size + 'px "Microsoft YaHei",sans-serif';
      ctx.fillStyle = ink;
      ctx.fillText(s, x, y, width);
    }
    draw(70, 120, '成电校园    /    第 ' + week + ' 周', 67, '#363377', 1400);
    draw(1760, 120, archive ? termName(archive) : termTitle(state.calendarLabel || '本学期'), 41, '#545174', 680);
    const x0 = 185,
      y0 = 275,
      w = 326,
      h = 207;
    for (let i = 0; i < 12; i++) {
      draw(46, y0 + i * h + 87, '第 ' + (i + 1) + ' 节', 31);
      draw(46, y0 + i * h + 133, periodStart(i + 1), 29, '#63738d');
    }
    const colors = ['#e6e2ff', '#dcefff', '#ddf5eb', '#fff0c5', '#ffe3df'];
    for (let d = 1; d <= 7; d++) {
      const x = x0 + (d - 1) * w;
      draw(x + 100, 221, DAYS[d - 1], 36);
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = '#eef0f8';
        ctx.fillRect(x, y0 + i * h, w - 9, h - 9);
      }
      const active = courses.flatMap((c) =>
        c.weeks.includes(week) ? c.slots.filter((s) => s.dayOfWeek === d).map((s) => ({ c, ...s })) : []
      );
      const groups = [];
      for (const item of active.sort((a, b) => a.startSection - b.startSection)) {
        let g = groups.at(-1);
        if (!g || item.startSection > g.end) {
          g = { end: 0, lanes: [], items: [] };
          groups.push(g);
        }
        let lane = g.lanes.findIndex((end) => end < item.startSection);
        if (lane === -1) lane = g.lanes.length;
        g.lanes[lane] = item.endSection;
        g.items.push({ ...item, lane });
        g.end = Math.max(g.end, item.endSection);
      }
      for (const group of groups)
        for (const item of group.items) {
          const { startSection: a, endSection: b, c } = item;

          const y = y0 + (a - 1) * h;
          const col = w / group.lanes.length,
            left = x + col * item.lane;
          ctx.fillStyle = colors[Array.from(c.courseName).reduce((t, k) => t + k.charCodeAt(0), 0) % colors.length];
          ctx.beginPath();
          ctx.roundRect(left, y, col - 9, (b - a + 1) * h - 9, 22);
          ctx.fill();
          const lines = c.courseName.match(/.{1,8}/gu) || [];
          const lineCount = Math.min(lines.length, 2 + (b - a) * 3);
          for (let i = 0; i < lineCount; i++)
            draw(
              left + 13,
              y + 49 + i * 40,
              i === lineCount - 1 ? lines.slice(i).join('') : lines[i],
              33,
              '#262645',
              col - 34
            );
          draw(left + 13, y + 65 + lineCount * 40, c.room || '', 28, '#2e3872', col - 34);
          draw(left + 13, y + 102 + lineCount * 40, c.teacher || '', 26, '#535e84', col - 34);
        }
    }
    canvas.toBlob((blob) => {
      if (blob) saveBlob(blob, '成电校园-第' + week + '周.png');
    });
  }
  $('btnCoursePlan').onclick = () => open('lessons');
  $('btnWeekPng').onclick = pngWeek;
  $('backCurrent').onclick = () => viewTable(books.find(t => t.current));
  function adjustButton(drawer, c, day, startSection, endSection) {
    drawer.append(btn('课程档案', () => open('dossier', c)));
    if(!layout.private)drawer.append(btn('登记出勤',()=>open('lessons',{attend:occurrence(c,state.selectedWeek,{dayOfWeek:day,startSection,endSection})})));
    if (!archive && currentTerm() && !String(c.courseId).startsWith('local-'))
      drawer.append(
        btn('调课或停课', () =>
          open('lessons', { c, week: state.selectedWeek, slot: { dayOfWeek: day, startSection, endSection } })
        )
      );
  }
  setInterval(() => {
    if (!busy && !document.hidden) compareSchedule();
  }, 1800000);
`;
