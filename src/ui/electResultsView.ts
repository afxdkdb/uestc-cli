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
      ['dropped','系统退课','c5'], ['withdrawn','本人退课','c6'], ['review','待核对','yellow'],
      ['unavailable','课表未获取','election-missing']
    ];
    const scope = select([], '', '选课结果学期');
    const refresh = btn('刷新结果', () => termsFailed && !previous ? open('elections') : load(), 'election-refresh');
    refresh.prepend(icon('refresh'));
    const search = inp('search', '', {placeholder:'搜索课程或课序号','aria-label':'搜索选课结果'});
    const toolbar = box('election-bar', scope, search, refresh);
    const feedback = node('p', '正在加载教务学期…', 'desk-help');
    feedback.setAttribute('role','status');
    const filters = box('election-filters'), list = box('election-list');
    const source = help('按完整课序号核对各学期课表。切换学期可复用 3 分钟内的课表，刷新结果会重新读取。最终结果以教务系统为准。');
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
        unknown = otherCourses = [];
        unassigned = false;
        showCoverage([]);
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
    const coverage = el('details', {className:'election-coverage'});
    const groups = box('election-groups');
    const elsewhere = box('election-elsewhere');
    const note = node('div','','desk-help');
    const area = box('desk-sensitive election-area', toolbar, feedback, coverage, alternate,
      groups, note, filters, elsewhere, list, source);
    main.append(area);
    modal.addEventListener('close', () => {
      pasted.value = table.value = '';
      area.remove();
    }, {once:true});
    let items = [], unknown = [], otherCourses = [], filter = 'all', previous = null, termsFailed = false;
    let unassigned = false;
    const currentGroup = btn('', () => group(false));
    const unknownGroup = btn('', () => group(true));
    groups.append(currentGroup,unknownGroup);
    function group(value) {
      unassigned = value;
      filter = 'all';
      draw();
    }
    function showCoverage(schedules) {
      coverage.replaceChildren();
      coverage.hidden = !schedules.length;
      if (coverage.hidden) return;
      const read = schedules.filter(t=>t.read).length;
      const summary = node('summary','已获取课表 '+read+' / '+schedules.length+' 个学期'+
        (read<schedules.length?' · '+(schedules.length-read)+' 个学期未获取':''));
      const grid = box('election-terms');
      for (const t of schedules) {
        const row = box(t.read?'green':'election-missing',node('span',t.label),
          node('b',t.read?t.count+' 门':'课表未获取'));
        grid.append(row);
      }
      coverage.append(summary,grid);
    }
    function sectionFinder(row) {
      const id = scope.value;
      const results = box('election-options');
      const searchMore = btn('查看同课号备选班', async () => {
        if (!live() || id !== scope.value || !searchMore.isConnected) return;
        const active = () => live() && id === scope.value && searchMore.isConnected;
        searchMore.disabled = true;
        results.replaceChildren(help('正在核对同学期开课与课表…'));
        try {
          const rules = await feature('selection');
          if (!active()) return;
          const data = await get('courses',{term:id,keyword:row.courseName,limit:'50'});
          if (!active()) return;
          let courses;
          if (data.semesterId && String(data.semesterId)!==id)
            throw Error('开课学期与选课结果不一致，请重新选择学期。');
          if (previous?.scheduleRead) {
            try {
              const table = await get('week',{term:id});
              if (!active()) return;
              if (table.semesterId === id && Array.isArray(table.courses)) courses = table.courses;
            } catch { if (!active()) return; }
          }
          const sections = rules.otherSections(row.courseNo, data.items || [], courses);
          results.replaceChildren(help('按本次返回的同课号班次比较，不含考试冲突。余量、资格及限选条件以学校为准。'));
          for (const {item, conflicts, incomplete} of sections) {
            const info = conflicts.length ? '时间或课程冲突 · '+conflicts.join('、') :
              incomplete ? '课表或时段待核对' : '已知上课时段无冲突';
            results.append(line([item.courseNo,item.teacher,item.campus].filter(Boolean).join(' · '),
              [item.schedule || '时间待定',info].join(' · ')));
          }
          if (!sections.length) results.append(help('本次未查到其他班次，可进入选课规划继续查找。'));
          const rejected=row.status==='dropped' && row.courseNo;
          const trial=(skip=false) => {
            if (!active()) return;
            const planner = $('openSelection');
            planner.dataset.course = row.courseName;
            planner.dataset.choiceTerm = id;
            if(skip&&rejected)planner.dataset.rejected=rejected;
            else delete planner.dataset.rejected;
            modal.close();
            planner.click();
          };
          results.append(btn('进入选课规划试排',()=>trial()));
          if(rejected)results.append(btn('排除此班并试排备选',()=>trial(true)));
        } catch (e) {
          if (active()) results.replaceChildren(help(e.message));
        } finally { searchMore.disabled = false; }
      });
      return box('', searchMore, results);
    }
    function draw() {
      const q = search.value.trim().normalize('NFKC').toLowerCase();
      const matches = r => (r.courseName+' '+r.courseNo).normalize('NFKC').toLowerCase().includes(q);
      const local = items.filter(matches);
      const unresolved = unknown.filter(matches);
      groups.hidden = !unknown.length;
      currentGroup.textContent = '所选学期 '+local.length;
      unknownGroup.textContent = '学期未明确 '+unresolved.length;
      currentGroup.setAttribute('aria-pressed',String(!unassigned));
      unknownGroup.setAttribute('aria-pressed',String(unassigned));
      note.hidden = !unassigned;
      note.textContent = '这些操作记录未能归入唯一学期，不计入所选学期。展开课程可查看原因。';
      elsewhere.replaceChildren();
      const links = q ? otherCourses.filter(matches) : [];
      for (const id of new Set(links.map(row=>row.semesterId))) {
        const target = [...scope.options].find(option=>option.value===id);
        if (!target) continue;
        const hits = links.filter(row=>row.semesterId===id);
        const label = hits.length===1 ? hits[0].courseName+' · '+hits[0].courseNo : hits.length+' 门课程';
        const link = btn('',()=>{
          scope.value = id;
          changeTerm(true);
        });
        link.append(icon('calendar'),node('span',label+' 在 '+target.textContent+' 的课表中'),icon('right'));
        elsewhere.append(link);
      }
      elsewhere.hidden = !elsewhere.childElementCount;
      const matching = unassigned ? unresolved : local;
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
        if (!unassigned && previous && previous.semesterId === scope.value && row.courseNo && row.courseName &&
            row.status !== 'selected' && state.mode !== 'offline') timeline.append(sectionFinder(row));
        details.append(timeline);
        list.append(details);
      }
      if (!list.children.length && elsewhere.hidden) list.append(help(!unassigned && q && unresolved.length
        ? '「学期未明确」中有匹配记录，可切换查看。' : matching.length
        ? '当前状态下没有匹配的课程。' : '未查到匹配记录，请检查学期或关键词。'));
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
    async function load(reuse=false, keepQuery=false) {
      const term = scope.value;
      if (previous?.semesterId !== term) {
        previous = null;
        filter = 'all';
        if (!keepQuery) search.value = '';
      }
      loading(true);
      groups.hidden = note.hidden = coverage.hidden = elsewhere.hidden = true;
      feedback.textContent = reuse ? '正在核对所选学期…' : '正在获取各学期课表，随后核对选课日志…';
      list.replaceChildren();
      try {
        const params = new URLSearchParams();
        if (term) params.set('term',term);
        if (reuse) params.set('reuse','1');
        const result = await apiGet('/api/campus/elect-results?'+params);
        if (!live() || scope.value !== term) return;
        if (!Array.isArray(result?.items) || (term && result.semesterId !== term))
          throw Error('返回学期不一致，请重新查询。');
        const changed = (rows,prior) => {
          const old = prior ? new Map(prior.map(x=>[x.courseNo,x.status])) : null;
          return rows.map(r=>({...r,changed:!!(old && r.courseNo && old.get(r.courseNo)!==r.status)}));
        };
        items = changed(result.items,previous?.items);
        unknown = changed(result.unassigned || [],previous?.unassigned);
        const schedules = result.schedules || [];
        otherCourses = result.otherCourses || [];
        if (termsFailed && schedules.length) {
          scope.replaceChildren(...schedules.map(t=>el('option',{value:t.semesterId,text:termTitle(t.label)})));
          scope.value = result.semesterId;
        }
        showCoverage(schedules);
        unassigned = !!previous && unassigned && unknown.length>0;
        alternate.open = !result.logsComplete || (!result.scheduleRead && !schedules.some(t=>t.read));
        const messages = [fmt(result.checkedAt)+' 更新',
          !result.logsRead ? '选课日志不可用' : (result.logsComplete ? '' : '仅部分')+'日志 '+result.logCount+' 条',
          result.scheduleRead ? '已核对所选学期课表' : '所选学期课表未获取'];
        if (previous) messages.push([...items,...unknown].filter(r => r.changed).length+' 门课程有变化');
        previous = result;
        if (result.catalogRead === false) messages.push('学期目录不完整');
        else if (termsFailed) messages.push('学期目录未能刷新');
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
    groups.hidden = note.hidden = coverage.hidden = elsewhere.hidden = true;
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
    function changeTerm(keepQuery) {
      pasted.value = table.value = localNote.textContent = '';
      return load(true,keepQuery);
    }
    scope.onchange = () => changeTerm(false);
    if (termError && (termError.name === 'AbortError' || termError.http202 ||
        ['unauthenticated','security','captcha','mfa_required'].includes(termError.kind) ||
        /202|403|登录|验证/.test(termError.message))) return unavailable(termError);
    await load();
  };
`;
