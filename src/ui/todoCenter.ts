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
      for (const t of dates)
        if (
          t.type === '截止' &&
          t.date + t.from >= nowDay + nowTime &&
          !(prefs.tasks || []).some((task) => task.notice === n.key && task.date === t.date)
        )
          out.push({ ...t, n });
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
    if (filter !== '待核实') {
      let shown = 0;
      for (const k of options.slice(1, -1)) {
        if (filter === '全部' ? k === '已完成' : filter !== k) continue;
        const items = rows.filter((r) => dueGroup(r) === k);
        if (!items.length) continue;
        shown += items.length;
        const group = box('desk-box', node('strong', k, k === '已逾期' ? 'desk-error' : ''));
        for (const t of items) {
          const actions = t.id
            ? [
                btn(t.done ? '撤销完成' : '完成', () => {
                  t.done = !t.done;
                  commitTasks(prefs.tasks);
                  open('todos', filter);
                  const receipt = node('div',t.done ? '待办已完成' : '已撤销完成','task-receipt' + (t.done ? '' : ' undone'));
                  receipt.setAttribute('role','status');
                  const current = main.querySelector('.todo-filter');
                  current?.after(receipt);
                  current?.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
                  setTimeout(()=>receipt.remove(),1800);
                }, t.done ? 'task-check was-done' : 'task-check'),
                btn('编辑', () => open('reviewTask', t)),
              ]
            : [btn('复习计划', () => open('revision', t.examId))];
          group.append(
            line(t.name, [t.kind, t.date, t.from, t.place, remaining(t)].filter(Boolean).join(' · '), ...actions)
          );
        }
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
      for (const t of notices)
        area.append(
          line(
            t.n.title,
            t.date + ' ' + t.from + (t.guess ? ' · 日期或时间含推测' : ''),
            btn('查看原文', () => {
              modal.close();
              openNotice(t.n);
            }),
            btn('加入日程', () => addNoticeTask(t.n, t))
          )
        );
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
