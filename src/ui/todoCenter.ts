export const todoCenter = String.raw`
  function dueGroup(t) {
    if (t.done) return '已完成';
    const due = t.kind === '作业' ? t.from : t.to;
    if (t.date < nowDay || (t.date === nowDay && due && due <= nowTime)) return '已逾期';
    if (t.date === nowDay) return '今天';
    if (t.date === dayShift(nowDay, 1)) return '明天';
    return '以后';
  }
  function todoRows() {
    return index.filter((e) => e.id || (e.kind === '考试' && e.date + (e.to || '23:59') > nowDay + nowTime));
  }
  function todoSummary() {
    const rows = todoRows();
    const group = (k) => rows.filter((t) => dueGroup(t) === k).length;
    return '今天 ' + group('今天') + ' · 明天 ' + group('明天') + ' · 已逾期 ' + group('已逾期');
  }
  function pendingNotices() {
    const news = new Map(state.notices.map((n) => [n.key, n]));
    for (const { n } of indexed.values()) news.set(n.key, n);
    const out = [];
    for (const n of news.values()) {
      const dates = indexed.get(n.key)?.dates || detectDates(n.title, n.publishTime);
      const deadlines=dates.filter(t=>t.type==='截止');
      for (const t of deadlines) {
        if(t.date+t.from<nowDay+nowTime)continue;
        const match=noticeTaskMatch(prefs.tasks||[],n,t,deadlines.length===1);
        if(!match || match.change)out.push({...t,n,old:match?.task});
      }
    }
    return out.sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from));
  }
  function portalJobs() {
    const inbox = state.brief.inbox,
      seq = fetchId;
    const section = box('desk-box');
    const draw = (items, page, limit) => {
      const total = items?.todoCount || 0;
      section.replaceChildren(node('strong', '云中成电待办 · ' + total));
      if (!items) section.append(help('收件箱尚未加载，请在首页刷新。'));
      for (const t of items?.todos || [])
        section.append(
          line(
            t.title || '校园待办',
            [t.status, t.time].filter(Boolean).join(' · '),
            btn('安排时间', () => open('reviewTask', { name: t.title || '校园待办', kind: '其他', date: nowDay }))
          )
        );
      const move = async (n) => {
        const fields = section.querySelectorAll('button');
        fields.forEach((b) => (b.disabled = true));
        try {
          const data = await get('inbox', { page: n, limit: 6 });
          if (seq === fetchId) draw(data, n, 6);
        } catch (e) {
          if (seq === fetchId) notifyUI(e.message);
        } finally {
          fields.forEach((b) => (b.disabled = false));
        }
      };
      const controls = flex(
        el('a', {
          className: 'link',
          href: 'https://eportal.uestc.edu.cn/new/index.html?browser=no',
          target: '_blank',
          rel: 'noopener noreferrer',
          text: '前往云中成电办理',
        })
      );
      if (page > 1) controls.append(btn('上一页', () => move(page - 1)));
      if (page * limit < total) controls.append(btn('下一页', () => move(page + 1)));
      section.append(controls);
    };
    draw(inbox, taskPage, taskLimit);
    return section;
  }
  panels.todos = (filter = '全部') => {
    const rows = todoRows();
    const options = ['全部', '已逾期', '今天', '明天', '以后', '已完成', '待核实'];
    const notices = pendingNotices();
    const filters = flex();
    filters.classList.add('todo-filter');
    for (const k of options) {
      const n =
        k === '待核实' ? notices.length : rows.filter((r) => (k === '全部' ? !r.done : dueGroup(r) === k)).length;
      const button = btn(k + ' ' + n, () => open('todos', k), filter === k ? 'primary' : '');
      button.setAttribute('aria-pressed', String(k === filter));
      filters.append(button);
    }
    main.append(
      flex(
        btn('新增日程', () => open('reviewTask', { date: nowDay })),
        btn('查看日程', () => open('plan')),
        btn('复习计划', () => open('revision'))
      ),
      filters
    );
    const tomorrow=dayShift(nowDay,1);
    const kanban=btn('四象限',()=>open('todos','四象限'),filter==='四象限'?'primary':'');
    kanban.setAttribute('aria-pressed',String(filter==='四象限'));
    filters.append(kanban);
    if(filter!=='已完成' && filter!=='待核实' && rows.some(t=>t.id && !t.done)){
      const targets=flex(node('small','拖动未完成任务改期，或选择编辑'));
      targets.classList.add('task-days');
      for(let i=0;i<7;i++){
        const date=dayShift(nowDay,i);
        const target=node('span',i===0?'今天':i===1?'明天':date.slice(5));
        dropTask(target,date,()=>open('todos',filter));
        targets.append(target);
      }
      main.append(targets);
    }
    const taskCard=t=>{
      const again=()=>open('todos',filter);
      const actions = t.id ? [
        btn(t.done ? '撤销完成' : '完成', () => {
          if(!changeTask(t,{done:!t.done}))return;
          again();
          const receipt=node('div',!t.done?'待办已完成':'已撤销完成','task-receipt'+(!t.done?'':' undone'));
          receipt.setAttribute('role','status');
          const current=main.querySelector('.todo-filter');
          current?.after(receipt);
          current?.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
          setTimeout(()=>receipt.remove(),1800);
        }, t.done ? 'task-check was-done' : 'task-check'),
        btn('编辑', () => open('reviewTask', t))
      ]:[btn('复习计划', () => open('revision', t.examId))];
      const priority=taskPriorities.find(([k])=>k===t.priority)?.[1];
      const repeat=taskRepeats.find(([k])=>k===t.repeat)?.[1];
      const card=box('task-card',line(t.name,[priority,repeat,t.kind,t.date,t.from,t.place,remaining(t)].filter(Boolean).join(' · '),...actions));
      dragTask(card,t);
      if(t.dependsOn?.length){
        const deps=t.dependsOn.map(id=>prefs.tasks.find(x=>x.id===id));
        card.append(help('前置 · '+deps.map(x=>(x?.done?'✓ ':'')+(x?.name||'已移除')).join('、')));
      }
      if(t.subtasks?.length){
        const done=t.subtasks.filter(s=>s.done).length;
        const list=el('details',{open:!t.done},[node('summary','子任务 '+done+' / '+t.subtasks.length)]);
        t.subtasks.forEach((step,i)=>{
          const check=inp('checkbox','1');
          check.checked=step.done;check.disabled=t.done;
          check.onchange=()=>{
            if(changeTask(t,{subtasks:t.subtasks.map((item,j)=>i===j?{...item,done:!item.done}:item)}))again();
            else check.checked=step.done;
          };
          list.append(label(step.name,check));
        });
        card.append(list);
      }
      if(t.notice){
        const source=indexed.get(t.notice)?.n || state.notices.find(n=>n.key===t.notice);
        const details=flex(help('来自 '+(t.sourceTitle||source?.title||'校园通知')+
          (t.sourceWhen?' · '+(t.sourcePrevious?t.sourcePrevious+' → ':'')+t.sourceWhen:'')));
        if(source)details.append(btn('查看原文',()=>{modal.close();openNotice(source);}));
        else details.append(help('原文尚未加载，可前往消息中心查询。'));
        card.append(details);
      }
      return card;
    };
    if(filter==='四象限'){
      main.append(help('未手动设置紧急程度的任务，明天或更早到期就归为紧急。考试默认重要。'));
      const board=box('task-board');
      for(const [i,title] of ['重要且紧急','重要不紧急','紧急不重要','不紧急不重要'].entries()){
        const list=rows.filter(t=>!t.done && taskQuadrant(t,tomorrow)===i);
        const quadrant=box('plus-group',node('strong',title+' · '+list.length));
        for(const item of list)quadrant.append(taskCard(item));
        if(!list.length)quadrant.append(help('暂无待办'));
        board.append(quadrant);
      }
      main.append(board);
      return;
    }
    if (filter !== '待核实') {
      let shown = 0;
      for (const k of options.slice(1, -1)) {
        if (filter === '全部' ? k === '已完成' : filter !== k) continue;
        const items = rows.filter((r) => dueGroup(r) === k);
        if (!items.length) continue;
        shown += items.length;
        const group = box('desk-box', node('strong', k, k === '已逾期' ? 'desk-error' : ''));
        for (const t of items)group.append(taskCard(t));
        main.append(group);
      }
      if (!shown) main.append(help('当前范围内没有日程或考试。'));
    }
    if (filter === '全部' || filter === '待核实') {
      const area = box(
        'desk-box',
        node('strong', '通知截止日期 · 待核实'),
        help('来自已加载的标题和已查看的正文。请核对原文，确认后加入日程。')
      );
      const groups=new Map();
      for (const t of notices){
        const k=t.n.title.normalize('NFKC').replace(/^\s*(?:转发|转载|转)\s*[：:]?|\s/g,'')+'|'+t.date+t.from;
        if(!groups.has(k))groups.set(k,[]);
        groups.get(k).push(t);
      }
      for(const entries of groups.values()){
        const t=entries.find(v=>v.old)||entries[0];
        const clues=noticeClues(t.n);
        area.append(
          line(
            t.n.title,
            (t.old?'可能变更 · '+t.old.date+' '+t.old.from+' → ':'')+t.date + ' ' + t.from + (t.guess ? ' · 日期或时间含推测' : ''),
            btn('查看原文', () => {
              modal.close();
              openNotice(t.n);
            }),
            btn('整理为清单',()=>open('growth',{track:'notice',record:{...clues,title:t.n.title.slice(0,120),start:nowDay,due:t.date,time:t.from}})),
            btn(t.old?'核对并更新':'加入日程', () => addNoticeTask(t.n, t))
          )
        );
        if(clues.note)area.append(node('p',clues.note,'pulse-note'));
        if(entries.length>1)area.append(el('details',{},[node('summary','同名同截止时间 · 核对其余 '+(entries.length-1)+' 个来源'),
          ...entries.filter(e=>e!==t).map(v=>btn(v.n.title,()=>{modal.close();openNotice(v.n);}))]));
      }
      if (!notices.length) area.append(help('未识别到待核实的截止日期。'));
      main.append(area);
      if (filter === '全部') {
        main.append(portalJobs());
        if (state.brief.loans?.currentLoanCount)
          main.append(
            line(
              '在借 ' + state.brief.loans.currentLoanCount + ' 本',
              '请按实际到期日设置提醒',
              btn('添加还书提醒', () => open('reviewTask', { date: nowDay, kind: '其他', name: '归还图书' }))
            )
          );
      }
    }
  };
`;
