export const examWatch = String.raw`
  const examBase = (e) => JSON.stringify([e.courseCode || e.courseName, e.examTypeName || e.examType]);
  const oldExamKey = (e) => [e.courseCode, e.courseName, e.examTypeName, e.day, e.start].join('|');
  function examKey(e, rows = state.exams) {
    const scope = state.examScope?.term || state.calendarLabel || e.day?.slice(0, 4);
    const repeated = rows.filter((r) => examBase(r) === examBase(e)).length > 1;
    return JSON.stringify([scope, examBase(e), repeated ? oldExamKey(e) : '']);
  }
  function bindReviews() {
    const exams = state.exams.map(toExam);
    const first = state.brief.term?.startDate;
    const last = first && dayShift(first, 7 * (state.brief.term.totalWeeks || 22) + 21);
    let changed = false;
    for (const t of prefs.tasks || []) {
      if (!t.exam || t.exam.startsWith('[')) continue;
      const exact = exams.filter((e) => oldExamKey(e) === t.exam);
      // A pre-0.4 task has no term identifier. Match a moved paper only within this term.
      const parts = t.exam.split('|');
      const candidates = exact.length
        ? exact
        : exams.filter(
            (e) =>
              first &&
              parts.length === 5 &&
              parts[3] >= first &&
              parts[3] <= last &&
              e.day >= first &&
              e.day <= last &&
              e.examTypeName === parts[2] &&
              (parts[0] ? e.courseCode === parts[0] : e.courseName === parts[1])
          );
      if (candidates.length === 1) {
        t.exam = examKey(candidates[0]);
        changed = true;
      }
    }
    if (changed) save();
  }
  function examDiff(before, after) {
    const out = [];
    const previous = new Map(before.map((e) => [examKey(e, before), e]));
    for (const e of after) {
      const key = examKey(e, after),
        old = previous.get(key);
      previous.delete(key);
      const bind=cells=>Object.assign(cells,{target:{examId:key,date:e.day,from:e.start}});
      if (!old) {
        out.push(bind([e.courseName, '新增考试', [e.day, e.timeRange, e.address, e.seat].filter(Boolean).join(' · ')]));
        continue;
      }
      for (const [title, field] of [
        ['时间', (x) => [x.day || x.date, x.start ? x.start + '–' + x.end : x.timeRange].join(' ').trim()],
        ['地点', (x) => x.address],
        ['座位', (x) => x.seat],
        ['状态', (x) => x.status],
      ]) {
        const a = field(old) || '待定',
          b = field(e) || '待定';
        if (a !== b) out.push(bind([e.courseName, title, a + ' → ' + b]));
      }
    }
    for (const e of previous.values())
      out.push([e.courseName, '本次未列出', [e.day, e.timeRange, '请核实是否取消'].filter(Boolean).join(' · ')]);
    return out;
  }

  let examCheck = {};
  function resetExamCheck(scope) {
    state.examScope = scope;
    const key = JSON.stringify([owner, scope, state.brief.cacheStatus?.examsSyncedAt, state.exams]);
    if (examCheck.key !== key) examCheck = { key, changes: [] };
    bindReviews();
    showExamChange();
  }
  function showExamChange() {
    const count = examCheck.changes.length;
    for (const id of ['examUpdate', 'termUpdate']) {
      const bar = $(id);
      if (!bar) continue;
      bar.hidden = !count && !examCheck.empty;
      bar.replaceChildren();
      if (!bar.hidden)
        bar.append(
          flex(
            node('b', count ? '考表有 ' + count + ' 处变动' : '本次核对未返回考试，请核实'),
            btn('查看核对结果', () => open('revision'))
          )
        );
    }
  }
  function examControls() {
    const checkNow = btn(examCheck.busy ? '正在核对…' : '核对考表', () => checkExams(true));
    checkNow.disabled = !!examCheck.busy || !state.examScope?.term;
    const boxEl = box(
      'desk-box',
      flex(checkNow, check('每 6 小时自动核对考表', 'watchExams')),
      help(
        examCheck.message ||
          (state.examScope?.term
            ? '按已缓存的学期和考试类型核对。自动核对需要保持页面打开并登录，桌面提醒遵循偏好设置。'
            : '请先在本学期考试中更新考表。')
      )
    );
    if (examCheck.changes.length) {
      for (const [name, title, detail] of examCheck.changes) boxEl.append(line(name + ' · ' + title, detail));
      if (!examCheck.applied) boxEl.append(
        btn(
          '更新本地考表',
          async () => {
            const seq = fetchId;
            try {
              await partial('exams', state.examScope.type, state.examScope.term);
              if (seq === fetchId) open('revision');
            } catch (e) {
              notifyUI(e.message);
            }
          },
          'primary'
        )
      );
    }
    return boxEl;
  }
  async function notifyExamChanges(result, account) {
    if (!result.changes.length) return;
    const token = await digest(JSON.stringify(result.changes));
    if (result === examCheck && account === owner)
      alertOnce('ev-check-' + token, '考表有 ' + result.changes.length + ' 处变动', result.changes[0].join(' · '));
  }
  async function checkExams(manual = false) {
    const scope = state.examScope,
      result = examCheck,
      account = owner;
    if (!scope?.term || !owner || result.busy || $('loginDialog').open) return;
    if (!/^\d+$/.test(scope.term)) return manual && notifyUI('本地导入的考表暂无教务编号，请先在线同步');
    if (
      !manual &&
      (state.academic?.autoSync || !prefs.watchExams ||
        state.health !== 'active' ||
        Date.now() - (result.checked || 0) < 21600000 ||
        Date.now() - (result.attempt || 0) < 900000)
    )
      return;
    result.busy = true;
    result.attempt = Date.now();
    if (manual) open('revision');
    try {
      const fresh = await get('exam-check', scope);
      if (result !== examCheck || owner !== account) return;
      if (fresh.semesterId !== scope.term || !Array.isArray(fresh.exams)) throw Error('返回的学期或考表格式不一致');
      result.applied = false;
      result.checked = Date.now();
      result.empty = !fresh.exams.length && state.exams.length > 0;
      result.changes = result.empty ? [] : examDiff(state.exams.map(toExam), fresh.exams.filter(__uestcClient.isActiveExam).map(toExam));
      result.message =
        fmt(result.checked) +
        ' · ' +
        (result.empty
          ? '教务系统没有返回考试，已保留本地安排，请核实。'
          : result.changes.length
            ? '请核对下列差异。更新后才会替换本地考表。'
            : '与本地考表一致');
      showExamChange();
      rememberChanges('考表',result.changes,'待核对');
      await notifyExamChanges(result, account);
    } catch (e) {
      result.message = '核对未完成，已保留本地考表和上次结果。' + e.message;
    } finally {
      result.busy = false;
      if (result === examCheck && modal.open && view === 'revision') open('revision');
    }
  }
`;
