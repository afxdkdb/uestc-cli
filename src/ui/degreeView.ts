export const degreeView = String.raw`
  panels.degree = async () => {
    const seq = fetchId, account = owner;
    const prompt = help('正在读取培养方案…');
    main.append(prompt);
    try {
      const [data, module] = await Promise.all([get('plan'), feature('degree')]);
      if (seq !== fetchId || account !== owner || !prompt.isConnected) return;
      const {summary: s, groups, courses} = data;
      if (!s || !Array.isArray(courses) || !Array.isArray(groups)) throw Error('学校暂未提供可识别的培养方案。');
      const required = numeric(s.requiredCredits), earned = numeric(s.earnedCredits);
      const gap = required != null && earned != null ? Math.max(required-earned,0) : null;
      const section = box('degree-info desk-sensitive');
      const field = (name, value, max) => {
        const input = inp('number',value ?? '', {min:0,max,step:'any','aria-label':name});
        input.oninput = calc;
        return input;
      };
      const gpa = field('现有绩点',s.gpa,10), done = field('计绩学分',earned,800);
      const target = field('目标绩点',prefs.gpaGoal,10), left = field('剩余计绩学分',gap,800);
      const forecast = help('');
      function calc() {
        const valid = [gpa,done,target,left].every(x => x.value && x.validity.valid);
        const value = valid ? module.targetGpa(+gpa.value,+done.value,+target.value,+left.value) : null;
        forecast.textContent = value != null ? '剩余课程需要的加权平均绩点约为 ' + value.toFixed(3) +
          '。请核对本专业的绩点上限。' : '请填入目标绩点和计绩学分，剩余学分需大于零。';
      }
      calc();
      const goals = box('desk-box',node('h3','目标绩点反推'),
        flex(label('现有绩点',gpa),label('计绩学分',done),label('目标绩点',target),label('剩余计绩学分',left),
          btn('保存目标',()=>{
            if (!target.value || !target.validity.valid) return notifyUI('请核对目标绩点');
            prefs.gpaGoal = +target.value;
            save();
            notifyUI('已保存目标绩点');
          })),forecast,help('初值取自培养方案。免修、重修等可能影响计绩学分，可自行修正。'));
      section.append(stats([['已认定学分',earned??'待核对'],['毕业要求',required??'待核对'],
        ['剩余学分',gap??'待核对'],['审核状态',s.auditResult || '待核对']]),goals,node('h3','各模块完成度'));
      for (const item of groups) {
        const need = numeric(item.requiredCredits), current = numeric(item.earnedCredits);
        const bar = line(item.title,[item.earnedCredits || '—','/ ' + (item.requiredCredits || '—') + ' 学分',need > 0 && current != null ? (100*current/need).toFixed(1)+'%' : '',item.gapNote].filter(Boolean).join(' '));
        if (need > 0 && current != null) bar.append(el('progress',{max:need,value:Math.min(current,need),'aria-label':item.title}));
        section.append(bar);
      }
      if (!groups.length) section.append(help('暂未取得专业必修、专业选修或通识等分组要求。'));
      const filter = select([['all','未完成与待核对'],['ready','下学期优先核对'],['unknown','修读状态待核对']], 'all','修读筛选');
      const query = inp('search','',{'aria-label':'检索未完成课程',placeholder:'按课程、代码、模块搜索'});
      const list = box('degree-list'), total = help('');
      const proof = gradeStatus.filter(r=> {
        const score = r.finalScore || r.overall;
        return /^(通过|合格|及格|优秀|良好|中等|免修)$/.test(score) || numeric(score) >= 60;
      }).flatMap(r=>[r.courseCode,r.courseName]).filter(Boolean);
      let page = 1;
      function paint() {
        const remaining = module.remainingPlan(courses,prefs.prereqs,proof);
        const rows = remaining.filter(r => (filter.value === 'all' || (filter.value === 'ready' ? r.ready : r.status === 'unknown')) &&
          match([r.course.name,r.course.code,r.course.group].join(' '),query.value));
        const pages = Math.max(1,Math.ceil(rows.length/8));
        page = Math.min(page,pages);
        total.textContent = '匹配 ' + rows.length + ' 门 · 下学期优先核对 ' + remaining.filter(r=>r.ready).length + ' 门';
        list.replaceChildren();
        for (const r of rows.slice((page-1)*8,page*8)) {
          const c = r.course;
          const rule = inp('text',r.rule,{placeholder:'以顿号分隔，确认无先修可填“无”',maxlength:240,'aria-label':c.name+' 的先修课程'});
          const editor = el('details',{},[node('summary', '核对先修要求'),flex(rule,btn('保存规则',()=>{
            prefs.prereqs ??= {};
            if (rule.value.trim()) prefs.prereqs[r.key] = rule.value.trim();
            else delete prefs.prereqs[r.key];
            save();
            paint();
          }))]);
          const openDraft = btn('去选课规划',()=>{
            modal.close();
            const open = $('openSelection');
            open.dataset.course = c.name;
            open.click();
          });
          list.append(box('degree-row',line(c.name,[c.code,c.group,c.credits ? c.credits+' 学分' : '',c.note].filter(Boolean).join(' · '),
            chip(r.reason,r.ready?'ok':'warn'),openDraft),editor));
        }
        if (!rows.length) list.append(help(!courses.length ? '学校未返回逐门明细，暂不能生成未修清单。' : '当前范围没有匹配的课程。'));
        if (pages>1) {
          const prev=btn('上一页',()=>{page--;paint();}), next=btn('下一页',()=>{page++;paint();});
          prev.disabled=page===1;
          next.disabled=page===pages;
          list.append(flex(prev,help(page+' / '+pages),next));
        }
      }
      query.oninput=filter.onchange=()=>{page=1;paint();};
      section.append(node('h3','未修清单与下学期建议'),
        help('按学校逐门记录和已经查询的成绩核对。先修满足的必修课排在前面。手动规则仅保存在本机，清空恢复学校记录。选修模块不要求修完全部课程，开课与资格以教务系统为准。'),
        flex(filter,query),total,list);
      prompt.replaceWith(section);
      paint();
    } catch(e) {
      if (seq !== fetchId || account !== owner) return;
      prompt.textContent = e.message;
      academicHelp(prompt,e);
      prompt.append(btn('重新读取',()=>open('degree')));
    }
  };
`;
