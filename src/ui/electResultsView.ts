export const electResultsView = String.raw`
  panels.elections = async () => {
    if (layout.private) {
      main.append(help('已隐藏选课信息，退出隐私模式后可查看。'));
      return;
    }
    const seq = fetchId, account = owner;
    const live = () => seq === fetchId && account === owner && !layout.private && view === 'elections';
    const statusTypes = [
      ['all','全部','purple'], ['selected','已选中','green'], ['pending','待确认','blue'],
      ['dropped','系统退课','c5'], ['withdrawn','本人退课','c6'], ['review','待核对','yellow']
    ];
    const scope = select([], '', '选课结果学期');
    const refresh = btn('刷新结果', () => termsFailed ? open('elections') : load(), 'election-refresh');
    refresh.prepend(icon('refresh'));
    const search = inp('search', '', {placeholder:'搜索课程或课序号','aria-label':'搜索选课结果'});
    const toolbar = box('election-bar', scope, search, refresh);
    const feedback = node('p', '正在加载教务学期…', 'desk-help');
    feedback.setAttribute('role','status');
    const filters = box('election-filters'), list = box('election-list');
    const source = help('按课序号核对个人课表和选课日志。结果分批更新，以教务系统最终公布为准。');
    const alternate = el('details', {className:'election-local'}, [node('summary', '打开教务网页或粘贴记录核对')]);
    const school = (path, title) => el('a', {className:'link', text:title, target:'_blank', rel:'noopener noreferrer',
      href:'https://eams.uestc.edu.cn/eams/'+path});
    const pasted = el('textarea', {'aria-label':'选课日志表格', placeholder:'粘贴选课日志，包含表头和各页记录', rows:3, spellcheck:false});
    const table = el('textarea', {'aria-label':'个人课表或课序号', placeholder:'粘贴同学期课表或已出现的完整课序号（选填）', rows:2, spellcheck:false});
    const localNote = node('div','','desk-help');
    localNote.setAttribute('role','status');
    const compare = btn('在本机核对', async () => {
      const term = scope.value;
      const raw = pasted.value, schedule = table.value;
      try {
        const module = await feature('selection');
        if (!live() || scope.value !== term || refresh.getAttribute('aria-busy') === 'true') return;
        const result = module.localElectionResults(term, raw, schedule, state.brief?.principal || '');
        pasted.value = table.value = localNote.textContent = search.value = '';
        items = result.items;
        previous = null;
        filter = 'all';
        search.disabled = filters.hidden = alternate.open = false;
        feedback.textContent = '本机核对 · 仅依据粘贴的 '+result.logCount+' 条记录' +
          (result.scheduleRead ? '和课序号' : '，未对照个人课表')+'。请以学校最终结果为准。';
        draw();
      } catch (error) {
        if (live()) localNote.textContent = error.message;
      }
    }, 'election-refresh');
    alternate.append(help('先登录学校教务系统，再打开以下页面。复制同一学期的选课日志和课表，粘贴内容仅在本页处理。'),
      flex(school('login.action','教务登录'),school('stdElectLog!search.action','选课日志'),school('courseTableForStd.action','个人课表')),
      pasted, table, localNote, flex(compare,btn('清空',()=>{pasted.value = table.value = localNote.textContent = '';})));
    const area = box('desk-sensitive election-area', toolbar, feedback, alternate, filters, list, source);
    main.append(area);
    modal.addEventListener('close', () => {
      pasted.value = table.value = '';
      area.remove();
    }, {once:true});
    let items = [], filter = 'all', previous = null, termsFailed = false;
    function draw() {
      const q = search.value.trim().normalize('NFKC').toLowerCase();
      const matching = items.filter(r => (r.courseName+' '+r.courseNo).normalize('NFKC').toLowerCase().includes(q));
      list.replaceChildren();
      for (const button of filters.children) {
        const key = button.dataset.status;
        button.setAttribute('aria-pressed', String(filter === key));
        button.querySelector('b').textContent = String(matching.filter(r => key === 'all' || r.status === key).length);
      }
      for (const row of matching) {
        if (filter !== 'all' && row.status !== filter) continue;
        const [,label,tone] = statusTypes.find(t => t[0] === row.status);
        const details = el('details', {className:'election-row '+tone});
        const title = node('strong', row.courseName || '未命名课程');
        if (row.changed) title.append(node('span','有变化','election-changed'));
        const last = row.history[0];
        const sub = [row.courseNo, last?.round ? (/^\d+$/.test(last.round) ? '第 '+last.round+' 轮' : last.round) : '',
          ...row.teachers, ...row.rooms].filter(Boolean).join(' · ');
        const info = box('election-info', title, node('small', sub || '课序号待核实'));
        const arrow = icon('chevron');
        details.append(el('summary', {}, [info, node('span',label,'election-status'),arrow]));
        const timeline = box('election-history', node('strong',row.reason));
        for (const op of row.history) {
          const role = ({self:'本人',system:'系统',unknown:'来源待核实'})[op.actor] || '来源待核实';
          const round = op.round && /^\d+$/.test(op.round) ? '第 '+op.round+' 轮' : op.round;
          timeline.append(box('election-event',node('time',op.operatedAt || '时间未知'),
            node('span',[round, role, op.action].filter(Boolean).join(' · '))));
        }
        if (!last) timeline.append(help('本次没有匹配到该课序号的操作记录。'));
        details.append(timeline);
        list.append(details);
      }
      if (!list.children.length) list.append(help(items.length
        ? '没有匹配的课程，请更换筛选条件。' : '本次未查到课程记录，请确认学期或稍后刷新。'));
    }
    for (const [key,label,tone] of statusTypes) {
      const choice = btn('', () => { filter = key; draw(); }, 'election-filter '+tone);
      choice.dataset.status = key;
      choice.append(node('span', label),node('b', '0'));
      filters.append(choice);
    }
    function loading(value) {
      scope.disabled = refresh.disabled = search.disabled = compare.disabled = value;
      refresh.setAttribute('aria-busy', String(value));
      refresh.lastChild.textContent = value ? '正在核对' : '刷新结果';
      filters.hidden = value;
    }
    async function load() {
      const term = scope.value;
      if (previous?.semesterId !== term) {
        previous = null;
        filter = 'all';
        search.value = '';
      }
      loading(true);
      feedback.textContent = '正在核对该学期的选课日志和个人课表…';
      list.replaceChildren();
      try {
        const result = await apiGet('/api/campus/elect-results' + (term ? '?term=' + encodeURIComponent(term) : ''));
        if (!live() || scope.value !== term) return;
        if (!Array.isArray(result?.items) || (term && result.semesterId !== term))
          throw Error('返回学期不一致，请重新查询。');
        const old = previous && previous.semesterId === result.semesterId
          ? new Map(previous.items.map(x => [x.courseNo,x.status])) : null;
        items = result.items.map(r => ({...r, changed: !!(old && r.courseNo && old.get(r.courseNo) !== r.status)}));
        previous = result;
        alternate.open = !result.scheduleRead || !result.logsComplete;
        const messages = [fmt(result.checkedAt)+' 更新',
          !result.logsRead ? '选课日志不可用' : (result.logsComplete ? '' : '仅部分')+'日志 '+result.logCount+' 条',
          result.scheduleRead ? '已核对课表' : '个人课表不可用'];
        if (old) messages.push(items.filter(r => r.changed).length+' 门课程有变化');
        if (termsFailed) messages.push('未能加载全部学期');
        feedback.textContent = messages.join(' · ');
        loading(false);
        draw();
      } catch (err) {
        if (!live()) return;
        unavailable(err);
      }
    }
    function unavailable(error) {
      loading(false);
      filters.hidden = search.disabled = true;
      alternate.open = error.name !== 'AbortError';
      feedback.textContent = error.message || '查询失败，请稍后重试。';
      if (error.kind === 'unauthenticated') academicHelp(feedback,error);
    }
    loading(true);
    search.oninput = draw;
    if (state.mode === 'offline') {
      scope.append(el('option', {text:'本机核对', value:''}));
      unavailable(Error('离线模式下可粘贴同一学期的记录核对。'));
      refresh.hidden = true;
      return;
    }
    const chosen = ($('main').dataset.page === 'schedule' && archive?.semesterId) || currentTerm();
    let terms = [], termError;
    try {
      terms = await controlledRead('学期查询', signal => apiGet('/api/campus/terms', signal));
      if (!Array.isArray(terms) || !terms.length) throw Error('没有学期');
      if (!live()) return;
      termList = terms;
    } catch (error) {
      termsFailed = true;
      termError = error;
      terms = termList;
    }
    if (!live()) return;
    for (const t of terms) scope.append(el('option',{ value:t.id, text:termTitle(t.label) }));
    const initial = terms.find(t => t.id === chosen) || terms.find(t => t.label === state.calendarLabel);
    if (initial) scope.value = initial.id;
    else {
      const id = /^\d{1,10}$/.test(chosen) ? chosen : '';
      scope.prepend(el('option', {value:id,text:id ? '当前课表学期' : '教务默认学期'}));
      scope.value = id;
    }
    scope.onchange = () => {
      pasted.value = table.value = localNote.textContent = '';
      return load();
    };
    if (termError && (termError.name === 'AbortError' || termError.http202 ||
        ['unauthenticated','security','captcha','mfa_required'].includes(termError.kind) ||
        /202|403|登录|验证/.test(termError.message))) return unavailable(termError);
    await load();
  };
`;
