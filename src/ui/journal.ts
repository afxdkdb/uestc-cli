export const journal = String.raw`
  // A bounded journal belongs to the same account as its preferences. No scores, bodies or credentials.
  function rememberChanges(kind, rows, context = '') {
    if (!owner || prefs.historyOff || !rows?.length) return;
    const items = prefs.activity || [];
    const added = [];
    for (const row of rows) {
      const [name,field,detail,changeId]=row;
      const active=books.find(t=>t.current);
      const target=row.target, term=currentTerm(), termKey=active?.key || state.calendarLabel;
      const termStart=kind==='课表' ? active?.calendar?.startDate : undefined;
      const title = String(name || kind).slice(0,100);
      const note = [context, field, detail].filter(Boolean).join(' · ').slice(0,360);
      const last = [...added, ...items].find(x => x.kind===kind && x.term===term && x.termStart===termStart && x.title===title && x.field===field && JSON.stringify(x.target)===JSON.stringify(target));
      if (last?.note === note && last.changeId === changeId) continue;
      added.push({ term, termKey, termStart, target, kind, title, note, field, changeId, at: Date.now(), id: crypto.randomUUID() });
    }
    if (!added.length) return;
    prefs.activity = [...added, ...items].slice(0,120);
    store(owner,prefs);
    paintFeed();
  }
  function previousAcademics() {
    if (!owner || !state.brief) return;
    return {owner, term:currentTerm(), courses:original, scope:state.examScope, exams:state.exams,
      schedule:hasSched(), papers:hasExams()};
  }
  function compareAcademics(before) {
    if (!before || before.owner !== owner || !before.term || before.term !== currentTerm()) return;
    if (before.schedule && hasSched()) {
      const diff = comparePlans(before.courses, original);
      if (diff.length) {
        changeNotice(diff, true);
        rememberChanges('课表', diff, '已更新');
      }
    }
    if (before.papers && hasExams() && before.scope?.type === state.examScope?.type &&
        before.scope?.term === state.examScope?.term) {
      rememberChanges('考表', examDiff(before.exams.map(toExam), state.exams.map(toExam)), '已更新');
    }
  }
  panels.timeline = (kind = '全部') => {
    const filter = select(['全部','课表','考表','成绩'].map(n => [n,n]),kind,'变更类型');
    const out = box('desk-sensitive journal');
    const render = () => {
      const list = (prefs.activity || []).filter(i => filter.value === '全部' || i.kind === filter.value);
      out.replaceChildren();
      if (!list.length) out.append(help('暂无记录。首次读取以现有数据为基准。'));
      let date = '';
      for (const item of list) {
        const day = dayOf(new Date(item.at + 28800000));
        if (day !== date) out.append(node('h3', date = day));
        out.append(line(item.title, [fmt(item.at).slice(-5), item.kind, item.note].join(' · ')));
      }
    };
    filter.onchange = render;
    const toggle = btn('', () => {
      prefs.historyOff = !prefs.historyOff;
      save();
      open('timeline',filter.value);
    });
    toggle.textContent = prefs.historyOff ? '继续记录' : '暂停记录';
    const clearLog = btn('清空记录', () => {
      if (!window.confirm('清空本账号在此浏览器的变更记录？课程、成绩和日程会保留。')) return;
      prefs.activity = [];
      save();
      render();
      paintFeed();
    });
    main.append(help('仅记录本机检测到的变化和手动调整，按账号保留最近 120 条。时间是发现时间，成绩不保存分数。'),
      flex(filter, toggle, clearLog, btn('分析影响',()=>open('impact')), btn('管理课表', () => open('lessons'))), out);
    render();
  };
`;
