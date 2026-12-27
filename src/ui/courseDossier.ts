import { knowledgeView } from './knowledgeView.js';

export const courseDossier = String.raw`
  ${knowledgeView}
  panels.dossier = (requested) => {
    if (layout.private) return main.append(help('退出隐私模式后查看课程档案。'));
    const rows = archive?.courses || state.courses || [];
    const keyOf = c => JSON.stringify([c.courseId || '', c.courseName]);
    const groups = [...new Map(rows.map(c => [keyOf(c), c])).values()];
    if (!groups.length) return main.append(help('同步课表后即可查看课程档案。'));
    const course = requested && rows.includes(requested) ? requested : groups[0];
    const matching = rows.filter(c => keyOf(c) === keyOf(course));
    const account = owner, seq = fetchId;
    const termId = archive?.semesterId || currentTerm();
    const term = archive ? termKey(termList.find(t=>t.id===termId)?.label || archive.label) :
      termKey(state.calendarLabel || assistantTerm('本学期'));
    const live = () => seq === fetchId && owner === account && !layout.private && view === 'dossier';
    const chooser = select(groups.map((c, i) => [i, [c.courseName, c.courseId].filter(Boolean).join(' · ')]),
      groups.findIndex(c => keyOf(c) === keyOf(course)), '切换课程档案');
    chooser.onchange = () => open('dossier', groups[+chooser.value]);
    const card = (title, ...children) => box('desk-box dossier-card', node('h3',title), ...children);
    const head = box('dossier-cover', node('small',termTitle(term) || '学期待核对'), chooser);
    head.append(btn('课程知识库',()=>open('knowledge',course),'primary'));
    const page = box('desk-sensitive dossier-page',head);
    main.append(page);
    const meetings = card('授课安排');
    for (const c of matching) meetings.append(line([c.teacher, c.room].filter(Boolean).join(' · ') || '教师与教室待定',
      c.slots?.map(s => DAYS[s.dayOfWeek-1] + ' 第 ' + s.startSection + '–' + s.endSection + ' 节').join('、') +
      ' · 第 ' + (c.weeksText || c.weeks?.join(',') || '待定') + ' 周'));
    const left = new Set(), start = !archive && state.brief.term?.startDate;
    if (start) for (const c of matching) for (const w of c.weeks || []) for (const s of c.slots || []) {
      const date = dayShift(start, 7 * (w - 1) + s.dayOfWeek - 1);
      const time = periodStart(s.endSection);
      if (time && when(date, time) + 45 * 60000 > Date.now()) left.add([date,s.startSection,s.endSection].join('/'));
    }
    const courseCode = gradeText(course.courseCode || course.courseId).split('.')[0];
    const same = r => {
      const code = gradeText(r.courseCode).split('.')[0];
      return code && courseCode && !courseCode.startsWith('local-') ? code === courseCode :
        gradeText(r.courseName) === gradeText(course.courseName);
    };
    const grades = card('最终成绩与绩点'), gradeResult = box('');
    function showGrades() {
      const matches = gradeStatus.filter(r => term && termKey(r.semester) === term && same(r));
      gradeResult.replaceChildren(...matches.map(r => line(r.courseName,
        '最终成绩 ' + ([r.finalScore,r.overall].find(v => v && !['--','—'].includes(v)) || '待公布') +
        ' · 绩点 ' + (r.gpa || '待公布') + ' · ' + (r.credit || '—') + ' 学分')));
      if (!matches.length) gradeResult.append(help('暂无本学期匹配成绩。'));
    }
    showGrades();
    const lookup = (label, readData, render) => {
      const output = node('span','','desk-help');
      const action = btn(label, async () => {
        if (!live()) return;
        action.disabled = true;
        output.textContent = '正在查询…';
        try {
          const data = await readData();
          if (!live()) return;
          render(data);
          output.textContent = '';
        } catch (e) {
          if (live()) output.textContent = e.message;
        } finally { action.disabled = false; }
      });
      return flex(action,output);
    };
    grades.append(gradeResult,lookup('核对成绩', () => get('grades',{mode:'all'}), data => {
      gradeStatus = data.items.filter(r => mark(r));
      showGrades();
    }));
    page.append(meetings,grades);
    const taskButton = (title,name,deadline) => btn(title, () => {
      const parts = /^(\d{4}-\d\d-\d\d)(?:[ T]([01]\d|2[0-3]):([0-5]\d))?/.exec(deadline || '');
      const from = parts?.[2] && parts[2]+':'+parts[3];
      open('reviewTask',{name:(course.courseName+' · '+name).slice(0,90),date:parts?.[1] || nowDay,kind:'作业',
        ...(from ? {from,to:clock(Math.min(1439,minute(from)+30))} : {})});
    });
    if (!archive) {
      const compatible = !state.examScope?.term || !termId || state.examScope.term === termId;
      const exams = compatible ? state.exams.filter(same).map(toExam) : [];
      const IDs = new Set(exams.map(e => examKey(e)));
      const from = state.brief.term?.startDate;
      const until = from && dayShift(from, 7 * (state.brief.term.totalWeeks || 22) + 21);
      const tasks = (prefs.tasks || []).filter(t => t.exam ? IDs.has(t.exam) :
        (!from || (t.date >= from && t.date <= until)) && gradeText(t.name).includes(gradeText(course.courseName)));
      const review = tasks.filter(t => t.kind === '复习' || t.exam);
      const done = review.filter(t => t.done).length;
      const planned = card('作业与日程',help('按本学期课程名称和已关联考试匹配。'));
      for (const t of tasks) planned.append(line(t.name, t.date + ' ' + t.from + ' · ' +
          (t.done ? '已完成' : '待办'),btn('编辑', () => open('reviewTask', t))));
      planned.append(taskButton('添加作业','',nowDay));
      const tests = card('考试与复习');
      for (const e of exams) tests.append(line(e.examTypeName || '考试',
        [e.day || e.date, e.timeRange, e.address, e.seat && '座位 ' + e.seat, remaining({date:e.day,from:e.start,to:e.end})]
          .filter(Boolean).join(' · '), btn('复习计划', () => open('revision', examKey(e)))));
      if (!exams.length) tests.append(help('当前考表未匹配到考试，请核对教务安排。'));
      if (review.length) tests.append(el('progress', {max:review.length, value:done, 'aria-label':'复习任务完成进度'}));
      const mooc = card('成电学堂待办'), items = box('');
      mooc.append(lookup('查询同名课程待办', () => get('mooc-todos'), data => {
        const matches = data.todos.filter(t => gradeText(t.courseName) === gradeText(course.courseName));
        items.replaceChildren(...matches.map(t => line(t.title, t.endTime || '截止时间待核对',
          taskButton('预填日程', t.title || '作业', t.endTime))));
        items.prepend(help(matches.length ? '请核实学堂课程学期及截止时间。' : '暂未查到同名课程待办。'));
      }),items);
      head.append(stats([['剩余课次',start?left.size:'待核对'],['待办',tasks.filter(t=>!t.done).length],
        ['复习完成',done+' / '+review.length]]));
      page.append(planned,tests,mooc);
    } else page.append(help('历史课表仅关联对应学期的成绩和笔记。'));
    const noteKey = JSON.stringify([termId || term,keyOf(course)]);
    const saved = prefs.courseNotes?.[noteKey];
    const notes = el('textarea', {rows:5,maxlength:5000,placeholder:'课堂重点、阅读清单或复习笔记', 'aria-label':'课程笔记'});
    const links = el('textarea', {rows:3,maxlength:2500,placeholder:'每行一条 HTTPS 资料链接', 'aria-label':'课程资料链接'});
    notes.value = saved?.notes || '';
    links.value = saved?.links || '';
    const resources = box('dossier-links');
    function drawLinks(values) {
      resources.replaceChildren();
      for (const link of values) {
        try {
          const url = new URL(link);
          if (url.protocol !== 'https:' || url.username || url.password) return false;
          resources.append(el('a',{className:'link',href:url.href,target:'_blank',rel:'noopener noreferrer',text:url.hostname+url.pathname}));
        } catch { return false; }
      }
      return true;
    }
    const values = () => links.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    drawLinks(values());
    const saveNotes = btn('保存笔记与资料', () => {
      if (!live() || !account || !(termId || term)) return notifyUI('请先确认账号和学期。');
      if (!drawLinks(values())) return notifyUI('仅支持不含账号密码的 HTTPS 链接。');
      const prior = prefs.courseNotes;
      const next = {...prior};
      if (notes.value.trim() || values().length) next[noteKey] = {notes:notes.value, links:values().join('\n')};
      else delete next[noteKey];
      prefs.courseNotes = next;
      if (save()) notifyUI('已保存到本账号');
      else prefs.courseNotes = prior;
    },'primary');
    page.append(card('笔记与资料',notes,links,resources,saveNotes));
  };
`;
