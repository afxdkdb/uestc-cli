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
    const left = new Set(), lessons=new Set(), start = archive ? archive.calendar?.startDate : state.brief.term?.startDate;
    if (start) for (const c of matching) for (const w of c.weeks || []) for (const s of c.slots || []) {
      const date = dayShift(start, 7 * (w - 1) + s.dayOfWeek - 1);
      const time = periodStart(s.endSection);
      if (time) lessons.add([date,s.startSection,s.endSection].join("/"));
      if (time && when(date, time) + 45 * 60000 > Date.now()) left.add([date,s.startSection,s.endSection].join('/'));
    }
    const courseCode = gradeText(course.courseCode || course.courseId).split('.')[0];
    const same = r => {
      const code = gradeText(r.courseCode).split('.')[0];
      return code && courseCode && !courseCode.startsWith('local-') ? code === courseCode :
        gradeText(r.courseName) === gradeText(course.courseName);
    };
    if(lessons.size){
      meetings.append(help('按课表已过 '+(lessons.size-left.size)+' / '+lessons.size+' 次 · 余 '+left.size+' 次'),
        el('progress',{max:lessons.size,value:lessons.size-left.size,'aria-label':'课表时间进度'}));
    }
    const key=JSON.stringify([termId||term,keyOf(course)]);
    const prior=prefs.courseTargets?.[key]||{};
    const targetResult=help(''),actual=help('');
    const targetPanel=box('desk-box dossier-card',targetResult,actual);
    const grades = card('最终成绩与绩点'), gradeResult = box('');
    feature('degree').then(module=>{
      if(!live())return;
      const fields=flex(),values={};
      for(const [id,title,fallback] of [['target','目标总评',85],['usualWeight','平时占比 %',30],['usual','平时分',''],
        ['midWeight','期中占比 %',0],['mid','期中分','']]){
        const field=values[id]=inp('number',prior[id]??fallback,{min:0,max:100,step:0.01});
        field.oninput=calculate;
        fields.append(label(title,field));
      }
      function calculate(){
        const input=Object.fromEntries(Object.entries(values).map(([id,field])=>[id,field.value===''?NaN:Number(field.value)]));
        if(input.usualWeight===0)input.usual=0;
        if(input.midWeight===0)input.mid=0;
        const result=module.estimateFinal(input);
        targetResult.textContent=!result?'请填入已有成绩和百分比，期末权重须大于零。':
          '已获得 '+result.secured.toFixed(2)+' 分 · 期末占 '+result.finalWeight.toFixed(2)+'% · '+
          (result.required>100?'即使满分最多得 '+result.maximum.toFixed(2)+' 分':'期末至少需要 '+result.required.toFixed(2)+' 分');
        const matched=gradeStatus.filter(r=>term&&termKey(r.semester)===term&&same(r));
        const score=matched.length===1?numeric(matched[0].overall)??numeric(matched[0].finalScore):null;
        actual.textContent=score===null||!result?'':('已公布 '+score+' 分 · '+
          (score>=input.target?'达到目标':'差 '+(input.target-score).toFixed(2)+' 分'));
        return result?input:null;
      }
      const saveTarget=btn('保存目标',()=>{
        const input=calculate();
        if(!input||!live()||!account||!(termId||term))return notifyUI('请先核对成绩、账号和学期。');
        const old=prefs.courseTargets;
        if(key.length>1024||(!old?.[key]&&Object.keys(old||{}).length>=1000))return notifyUI('课程标识过长或课程目标超过 1000 条，未保存。');
        prefs.courseTargets={...old,[key]:input};
        if(save())notifyUI('已保存该学期课程目标');
        else prefs.courseTargets=old;
      },'primary');
      targetPanel.prepend(node('h3','课程成绩目标'),help('按百分制和自填比例估算，未设期中考试可将占比设为 0。'),fields);
      targetPanel.append(saveTarget);
      updateTarget=calculate;
      calculate();
    }).catch(()=>{if(live())targetResult.textContent='暂时无法加载成绩测算。';});
    let updateTarget=()=>{};
    function showGrades() {
      updateTarget();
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
    page.append(meetings,grades,targetPanel);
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
    } else {
      const papers = (archive.papers || []).filter(same);
      const whenStart = archive.calendar?.startDate;
      const whenEnd = whenStart && dayShift(whenStart,7 * archive.calendar.totalWeeks);
      const tasks = (prefs.tasks || []).filter(t => whenStart && t.date>=whenStart && t.date<whenEnd &&
        gradeText(t.name).includes(gradeText(course.courseName)));
      const records = card('学期记录',help('按学期、课程和实际日期匹配，仅显示本机已保存的内容。'));
      for (const p of papers) records.append(line(p.examTypeName || '考试',[p.date,p.timeRange,p.address].filter(Boolean).join(' · ')));
      for (const t of tasks) records.append(line(t.name,t.date+' · '+(t.done?'已完成':'未完成')));
      if (!papers.length && !tasks.length) records.append(help('未匹配到该课的考试或任务记录。'));
      page.append(records);
    }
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
