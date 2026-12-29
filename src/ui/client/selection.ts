import { autoSchedule } from './autoSchedule.js';
import { preferences, maxScenarios, packPlans, publishedTimes, rankPlans, readPlans, type Preference, type Scenario } from '../../modules/semester-plans.js';
export { otherSections } from '../../modules/semester-plans.js';
export { localElectionResults } from '../../modules/elect-results.js';
import { draftProgress, remainingPlan, type PlanCourse } from './degree.js';
import { parsePlannerSchedule, planCourses, type PlannerInput } from '../../modules/course-planner.js';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function initSelection(offline: boolean, downloadFile: (blob: Blob, name: string) => void) {
  const open = document.getElementById('openSelection');
  if (!open) return;
  const dialog = el('dialog');
  dialog.id = 'selectionDialog';
  dialog.setAttribute('aria-label', '选课规划');
  const bar = el('header'),
    pane = el('div'),
    summary = el('div'),
    notice = el('p');
  const coverage = el('p');
  coverage.className = 'desk-sensitive';
  let degree: {courses: PlanCourse[]; required?: number; earned?: number} | undefined;
  function reflectPlan() {
    coverage.replaceChildren();
    if (!degree) return;
    const {matched, credits} = draftProgress(degree.courses, plan.courses);
    const gap = degree.required != null && degree.earned != null ? Math.max(0,degree.required-degree.earned) : null;
    coverage.textContent = '草稿匹配 ' + matched.length + ' 门未完成课程 · 预计覆盖 ' + credits + ' 学分' +
      (gap !== null ? ' · 毕业总学分缺口 ' + gap + '，试排后约余 ' + Math.max(0,gap-credits) : '') +
      (matched.length ? '（' + matched.join('、') + '）' : '') + '。选修组上限、先修资格与学分认定以教务审核为准。';
  }
  const choices = el('div'),
    grid = el('div'),
    compare = el('div');
  pane.className = 'desk-sensitive';
  notice.setAttribute('role', 'status');
  const week = el('select');
  week.setAttribute('aria-label', '教学周');
  const input = el('input');
  input.type = 'file';
  input.accept = '.json';
  input.hidden = true;
  const action = (label: string, run: () => void) => {
    const button = el('button', label);
    button.type = 'button';
    button.className = 'desk-btn';
    button.onclick = run;
    return button;
  };
  const save = action('导出方案', () => {
    try {
      downloadFile(new Blob([JSON.stringify(serialize(), null, 2)], { type: 'application/json' }), 'plan.json');
    } catch (err) {
      notice.textContent = err instanceof Error ? err.message : '导出失败';
    }
  });
  const reset = action('还原', () => load(original));
  bar.append(
    el('h2', '选课规划'),
    action('导入 JSON', () => input.click()),
    reset,
    save,
    action('关闭', () => dialog.close()),
  );
  const when = el('h3', '每周课表　');
  const weekInfo = el('small');
  weekInfo.setAttribute('role', 'status');
  when.append(week, weekInfo);
  pane.append(summary, choices, compare, when, grid);
  dialog.append(
    bar,
    input,
    notice,
    coverage,
    pane,
    el('small', '仅在本页试排，不提交教务系统。本机保存按登录账号隔离。关闭前请保存或导出。'),
  );
  document.body.append(dialog);

  let plan: PlannerInput, original: unknown;
  const showError = (err: unknown) => {
    notice.textContent = err instanceof Error ? err.message : '读取失败，请检查方案';
    persist.disabled = save.disabled = true;
  };
  function table(head: string[], rows: (string | HTMLElement)[][]) {
    const t = el('table'),
      h = t.createTHead().insertRow(),
      b = t.createTBody();
    for (const text of head) h.append(el('th', text));
    for (const row of rows) {
      const tr = b.insertRow();
      for (const v of row) tr.insertCell().append(v);
    }
    return t;
  }
  type Course = PlannerInput['courses'][number];
  let rejectedSection:{term:string;id:string}|undefined;
  let activeLabel = '方案 A', activeTerm = '', saved: Scenario[] = [];
  let preference: Preference = preferences[0];
  const scenarios = el('section');
  scenarios.className = 'desk-sensitive selection-scenarios';
  dialog.insertBefore(scenarios, notice);
  const current = () => ({ label: activeLabel, term: activeTerm, plan });
  const serialize = () => packPlans({ active: current(), saved, preference });
  function uniqueLabel() {
    return Array.from('ABCDEFGH', c => '方案 ' + c)
      .find(name => ![current(), ...saved].some(item => item.label === name))!;
  }
  function selectScenario(next: Scenario) {
    if (plan.courses.length) {
      try { planCourses(plan); }
      catch { status.textContent = '请先修正当前方案的权重。'; return; }
    }
    const position = saved.indexOf(next);
    if (position >= 0) saved.splice(position, 1);
    if (plan.courses.length) saved.push(current());
    activeLabel = next.label;
    activeTerm = next.term;
    plan = next.plan;
    week.replaceChildren();
    if (activeTerm && activeTerm !== term.value) {
      term.value = activeTerm;
      term.dispatchEvent(new Event('change'));
    }
    status.textContent = '当前编辑「' + activeLabel + '」，保存时会一并保存所有方案。';
    render();
  }
  function drawScenarios() {
    scenarios.replaceChildren();
    scenarios.hidden = !saved.length && !plan.courses.length;
    if (scenarios.hidden) return;
    if (!plan.courses.length) {
      scenarios.append(el('b', '当前方案已空，请添加课程或切换到已保留的方案。'),
        ...saved.map(item => action('切换到 ' + item.label, () => selectScenario(item))));
      return;
    }
    const name = el('input');
    name.value = activeLabel;
    name.maxLength = 24;
    name.setAttribute('aria-label', '当前方案名称');
    name.onchange = () => {
      const label = name.value.trim();
      if (!label || saved.some(s => s.label === label)) {
        name.value = activeLabel;
        status.textContent = '方案名称不能为空或重复。';
      } else {
        activeLabel = name.value = label;
        const first = scenarios.querySelector('tbody td');
        if (first) first.textContent = label;
      }
    };
    const preferenceField = el('select');
    preferenceField.setAttribute('aria-label', '方案比较偏好');
    preferences.forEach(p => preferenceField.add(new Option(p, p)));
    preferenceField.value = preference;
    preferenceField.onchange = () => {
      preference = preferenceField.value as Preference;
      drawScenarios();
    };
    const duplicate = action('复制为新方案', () => {
      selectScenario({ label: uniqueLabel(), term: activeTerm, plan: structuredClone(plan) });
    });
    duplicate.disabled = saved.length + 1 >= maxScenarios;
    const controls = el('div');
    controls.className = 'scenario-tools';
    controls.append(el('b','多方案试排'), name, duplicate, preferenceField);
    scenarios.append(controls,autoSchedule({
      draft:plan,term:activeTerm || term.value,preference,offline,saved,
      rejected:rejectedSection?.term===activeTerm ? rejectedSection.id : '',
      lookup:(url,signal)=>request(url,undefined,signal),
      add:next=>selectScenario({label:uniqueLabel(),term:activeTerm || term.value,plan:next}),
    }));
    if (!saved.length) {
      scenarios.append(el('small','复制当前草稿，调整班次后即可对比。最多保存 8 套方案。'));
      return;
    }
    const active = current();
    const plans = [active, ...saved];
    const { rows, leaders, weeks } = rankPlans(plans, preference, degree ?
      value => draftProgress(degree!.courses, value.courses).credits : undefined);
    const mixed = new Set(plans.map(s=>s.term)).size > 1;
    const tip = el('p', mixed ? '各方案学期不一致，暂不推荐。' :
      preference === '毕业优先' && !degree ? '先查询修读进度，比较预计覆盖的缺口学分。' :
      leaders.length ? preference + ' · 优先考虑 ' + leaders.map(r=>r.item.label).join('、') :
      '暂无明显优先方案，请核对冲突、学分和未确认的时段或校区。');
    tip.setAttribute('role','status');
    const list = el('div');
    list.className = 'scenario-scroll';
    list.append(table(['方案','学期','学分','早八 / 周','空闲日 / 周','跨校区 / 周','通勤分钟 / 周','节次 / 周','单日最多','最长连课','最长连空','工作日空闲半天 / 周','固定自习段 / 周','冲突','覆盖学分','操作'],
      rows.map(row => {
        const item = row.item;
        const actions = el('div');
        if (item === active) actions.append(el('b','编辑中'));
        else actions.append(action('切换', () => selectScenario(item)),
          action('删除', () => {
            if (!confirm('移除「' + item.label + '」？保存后生效。')) return;
            saved = saved.filter(s=>s!==item);
            drawScenarios();
          }));
        const termText = [...term.options].find(o=>item.term && o.value===item.term)?.text;
        return [item.label, termText || item.term || '未指定', row.credits + (row.overLimit ? ' 超限' : ''),
          row.early.toFixed(1), row.free.toFixed(1), row.unknownCampus ? '待确认' : row.trips.toFixed(1),
          row.unknownCampus ? '待确认' : (row.trips * 70 + row.moves * 10).toFixed(0),
          row.load.toFixed(1), String(row.peak), String(row.consecutive), String(row.spare),
          row.research.toFixed(1), String(row.fixedPairs), String(row.conflicts) + (row.unknown ? ' · 待排 ' + row.unknown : ''), String(row.coverage ?? '—'), actions];
      })));
    scenarios.append(tip, list, el('small', '按 ' + weeks + ' 周计算已排课周均值。连空只计教学日的上午、下午、晚间各时段内。通勤按同日跨校区 70 分钟、同校区已知换楼 10 分钟估算，未排课不参与统计。选课资格、考试时间请另行核实。'));
  }
  const refreshActions: (() => void)[] = [];
  const teacherName = (text: string) => text.replace(/\s+简介\s*$/, '');
  function calendar(focus?: Course) {
    const w = Number(week.value);
    const days = Array.from('一二三四五六日', (d) => '周' + d);
    const t = table(['节次', ...days], []);
    t.className = 'selection-week';
    const rows = Array.from({ length: 12 }, (_, j) => {
      const tr = t.tBodies[0]!.insertRow();
      const label = el('th', String(j + 1));
      label.scope = 'row';
      tr.append(label);
      return tr;
    });
    const active = plan.courses.map((c, index) => ({
      c, index, slots: c.slots.filter((s) => s.weeks.includes(w)),
    })).filter((item) => item.slots.length);
    weekInfo.textContent = active.length ? '本周 ' + active.length + ' 门课' : '本周暂无已排课程';
    let target: HTMLElement | undefined;
    for (let day = 1; day <= 7; day++) {
      const periods = rows.map((_, j) => active.filter(({ slots }) =>
        slots.some((s) => s.day === day && s.start <= j + 1 && s.end >= j + 1),
      ));
      for (let j = 0; j < rows.length; j++) {
        const cell = rows[j]!.insertCell();
        const lessons = periods[j]!;
        if (!lessons.length) continue;
        // Merge consecutive periods only while the same set of courses occupies them.
        const start = j + 1;
        while (periods[j + 1]?.length === lessons.length &&
          lessons.every((item, i) => periods[j + 1]![i] === item)) j++;
        cell.rowSpan = j + 2 - start;
        const clash = lessons.length > 1;
        cell.className = clash ? 'lesson clash c5' : 'lesson c' + (1 + lessons[0]!.index % 4);
        const range = start === j + 1 ? start : start + '–' + (j + 1);
        if (clash) cell.append(el('span', '时间冲突'));
        cell.append(el('span', days[day - 1] + ' · 第 ' + range + ' 节'));
        for (const { c, slots } of lessons) {
          if (focus === c) target ??= cell;
          const rooms = slots.filter((s) => s.day === day && s.start <= j + 1 && s.end >= start)
            .map((s) => s.room).filter(Boolean);
          const name = el('b', c.name);
          name.title = c.id;
          cell.append(name);
          if (c.teacher) cell.append(el('span', teacherName(c.teacher)));
          if (rooms.length) cell.append(el('span', [...new Set(rooms)].join('、')));
        }
      }
    }
    grid.replaceChildren(t);
    target?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  week.onchange = () => calendar();
  function update(focus?: Course) {
    try {
      const p = planCourses(plan);
      drawScenarios();
      reflectPlan();
      persist.disabled = save.disabled = false;
      summary.replaceChildren(
        ...[
          p.credits + ' / ' + p.creditLimit + ' 学分',
          ...p.budgets.map((b) => b.platform + ' 平台 ' + b.used + '/100'),
          p.gapSections + ' 节空档',
        ].map((x) => el('strong', x)),
      );
      const names = (ids: string[]) =>
        ids.map((id) => p.selections.find((c) => c.id === id)?.name || id).join('、');
      notice.textContent = [
        p.overLimit ? '学分超限' : '',
        p.conflicts.length
          ? p.conflicts
              .map(
                (x) =>
                  x.kind + '冲突 · ' + names(x.ids) + (x.weeks ? ' 第 ' + x.weeks.join('、') + ' 周' : ''),
              )
              .join('；')
          : '已知时段无冲突',
        p.unknownSchedule.length ? '待排时间 · ' + names(p.unknownSchedule) : '',
        p.unknownExams.length ? p.unknownExams.length + ' 门考试时间待核' : '',
      ]
        .filter(Boolean)
        .join('　');
      const results = choices.querySelectorAll('output');
      p.selections.forEach((s, i) => {
        results[i]!.textContent = String(s.weight ?? '—');
      });
      compare.replaceChildren();
      if (p.alternatives.length) {
        compare.append(el('h3', '备选班 · 单独替换后的全学期统计'));
        for (const a of p.alternatives) {
          const candidate = a.candidate!;
          const line = el('p');
          line.append(
            action('试换 ' + candidate.id, () => {
              const alt = plan.alternatives!.find((x) => x.id === candidate.id)!;
              const cur = plan.courses.find((x) => x.id === a.replaces)!;
              const prior = {
                id: cur.id,
                teacher: cur.teacher,
                slots: cur.slots,
                ...(cur.partialSchedule ? { partialSchedule: true } : {}),
                ...(cur.exam ? { exam: cur.exam } : {}),
              };
              delete cur.exam;
              delete cur.partialSchedule;
              Object.assign(cur, {
                id: alt.id,
                teacher: alt.teacher,
                slots: alt.slots,
                ...(alt.partialSchedule ? { partialSchedule: true } : {}),
                ...(alt.exam ? { exam: alt.exam } : {}),
              });
              plan.alternatives![plan.alternatives!.indexOf(alt)] = prior;
              render(cur);
            }),
            '　' +
              candidate.teacher +
              ' · ' +
              a.conflicts.length +
              ' 项冲突 · ' +
              a.occupiedDays +
              ' 天有课 · ' +
              a.gapSections +
              ' 节空档',
          );
          compare.append(line);
        }
      }
      calendar(focus);
    } catch (err) {
      showError(err);
      summary.replaceChildren();
      compare.replaceChildren();
      choices.querySelectorAll('output').forEach((x) => (x.textContent = '—'));
    }
  }
  function render(focus?: Course) {
    for (const refresh of refreshActions) refresh();
    pane.hidden = false;
    reset.disabled = !original;
    const current = week.value;
    week.replaceChildren();
    const weeks = Math.max(
      16,
      ...plan.courses.map((c) => c.slots.reduce((m, s) => Math.max(m, ...s.weeks), 0)),
    );
    for (let w = 1; w <= weeks; w++) week.add(new Option('第 ' + w + ' 周', String(w)));
    if (current && Number(current) <= weeks) week.value = current;
    if (focus || !current) {
      const targetWeeks = (focus ? [focus] : plan.courses).flatMap((c) => c.slots.flatMap((s) => s.weeks));
      if (targetWeeks.length && !targetWeeks.includes(Number(week.value))) {
        week.value = String(targetWeeks.reduce((a, b) => Math.min(a, b)));
      }
    }
    choices.replaceChildren(
      table(
        ['课程', '教师', '课序号', '平台', '锁定分', '分配', '历史最低分范围', ''],
        plan.courses.map((c) => {
          const edit = el('input');
          edit.type = 'number';
          edit.min = '0';
          edit.max = '100';
          edit.placeholder = '自动';
          edit.setAttribute('aria-label', c.name + '锁定权重');
          edit.value = c.weight === undefined ? '' : String(c.weight);
          edit.oninput = () => {
            if (edit.value === '' && !edit.validity.badInput) delete c.weight;
            else {
              delete c.priority;
              c.weight = edit.valueAsNumber;
            }
            update();
          };
          const records = (plan.history ?? []).filter(
            (h) => h.id.split('.')[0] === c.id.split('.')[0] && h.teacher === c.teacher,
          );
          const scores = records.map((h) => h.minimum);
          const info = el('details');
          info.append(el('summary', [...new Set([Math.min(...scores), Math.max(...scores)])].join('–')));
          for (const h of records) info.append(el('div', h.term + ' ' + h.id + ' · ' + h.minimum));
          return [
            c.name,
            teacherName(c.teacher) || '待核',
            c.id,
            c.platform === 'fixed' ? '预排' : c.platform,
            c.platform === 'fixed' ? '—' : edit,
            el('output'),
            scores.length ? info : '未知',
            action('移除', () => {
              plan.courses = plan.courses.filter((x) => x !== c);
              plan.alternatives = (plan.alternatives ?? []).filter(
                (x) => x.id.split('.')[0] !== c.id.split('.')[0],
              );
              status.textContent = '';
              if (plan.courses.length) render();
              else {
                for (const refresh of refreshActions) refresh();
                grid.replaceChildren();
                choices.replaceChildren();
                pane.hidden = true;
                save.disabled = persist.disabled = true;
                reflectPlan();
                drawScenarios();
                notice.textContent = '草稿已空。';
              }
            }),
          ];
        }),
      ),
    );
    update(focus);
  }
  function load(value: unknown) {
    const workspace = readPlans(structuredClone(value));
    original = value;
    plan = workspace.active.plan;
    activeLabel = workspace.active.label;
    activeTerm = workspace.active.term;
    saved = workspace.saved;
    preference = workspace.preference;
    if (activeTerm && term.options.length && term.value !== activeTerm) {
      term.value = activeTerm;
      term.dispatchEvent(new Event('change'));
    }
    week.replaceChildren();
    render();
  }

  let owner = '',
    revision = 0;
  const source = el('div'),
    result = el('div'),
    status = el('p');
  source.className = 'desk-sensitive';
  const term = el('select'),
    keyword = el('input');
  term.setAttribute('aria-label', '教务学期');
  keyword.placeholder = '课程名称';
  const importButton = bar.querySelector('button')!;
  const persist = action('保存到本账号', async () => {
    await run(async () => {
      const snapshot = serialize();
      if (new Blob([JSON.stringify(snapshot)]).size > 1048576) throw Error('方案组过大，请删除部分方案后再保存。');
      await request('save', snapshot);
      original = snapshot;
      reset.disabled = false;
      status.textContent = '已加密保存到当前账号，未提交选课。';
    });
  });
  bar.insertBefore(persist, save);
  const remove = action('删除本账号草稿', async () => {
    if (!confirm('删除当前账号的全部选课方案？不会退选教务系统中的课程。')) return;
    await run(async () => {
      await request('save', null);
      await start();
    });
  });
  dialog.insertBefore(source, notice);
  source.before(status);
  const gate = el('div'),
    localName = el('input'),
    password = el('input');
  let unlocked: { name: string; passphrase: string } | undefined;
  localName.placeholder = '本地档案名';
  password.placeholder = '独立口令（至少 8 位）';
  localName.autocomplete = password.autocomplete = 'off';
  password.type = 'password';
  const localAction = async (
    action: string,
    credentials: { name: string; passphrase: string },
    draft?: unknown,
  ) => {
    const ticket = revision;
    const response = await fetch('/api/local-planner', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'X-Uestc-Ui': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...credentials, draft }),
    });
    const v = await response.json();
    if (ticket !== revision) throw Error('已取消');
    if (!response.ok || !v.ok) throw Error(v.error?.message || '本地操作失败');
    return v.data.draft;
  };
  const localTools = el('div');
  const unlock = (mode: 'open' | 'create') =>
    run(async () => {
      const login = { name: localName.value.trim(), passphrase: password.value };
      password.value = '';
      const draft = await localAction(mode, login);
      if (draft) load(draft);
      unlocked = login;
      owner = 'local';
      gate.hidden = true;
      localTools.hidden = importButton.disabled = false;
      status.textContent = '本机离线档案 · ' + login.name;
      if (!draft) notice.textContent = '当前档案为空，可导入本人 JSON 或手动添加课程。';
    });
  password.onkeydown = (e) => {
    if (e.key === 'Enter') void unlock('open');
  };
  gate.append(
    el('p', '本机离线验证 · 首次使用请创建档案。请勿使用学校密码，遗失口令无法恢复。'),
    localName,
    password,
    action('解锁', () => void unlock('open')),
    action('创建本地档案', () => void unlock('create')),
  );
  const title = el('input'),
    id = el('input'),
    credits = el('input'),
    time = el('input'),
    platform = el('select');
  title.placeholder = '课程名称';
  id.placeholder = '课序号';
  credits.type = 'number';
  credits.placeholder = '学分';
  credits.step = '0.5';
  time.placeholder = '时间（选填）如 周五 9-11 [1-8]';
  time.setAttribute('aria-label', '上课时间');
  for (const v of ['A', 'B', 'C', 'fixed']) platform.add(new Option(v === 'fixed' ? '预排' : v, v));
  localTools.append(
    title,
    id,
    credits,
    time,
    platform,
    action('加入草稿', () => {
      const schedule = parsePlannerSchedule(time.value);
      if (time.value.trim() && (!schedule.slots.length || schedule.partialSchedule)) {
        status.textContent = '请按「周五 9-11 [1-8]」填写，多个时段用 | 分隔，也可暂时留空。';
        return;
      }
      const next = {
        ...plan,
        courses: [
          ...plan.courses,
          {
            id: id.value.trim(),
            name: title.value.trim(),
            credits: credits.value === '' ? NaN : Number(credits.value),
            platform: platform.value,
            teacher: '',
            ...schedule,
          },
        ],
      };
      try {
        planCourses(next);
        plan = next;
        render(next.courses.at(-1));
        status.textContent = '';
        title.value = id.value = credits.value = time.value = '';
      } catch {
        status.textContent = '请检查课程名称、课序号、学分和重复项';
      }
    }),
    action('锁定', () => void start()),
  );
  if (offline) {
    persist.textContent = '保存到本机';
    remove.textContent = '清空本地草稿';
    dialog.insertBefore(gate, source);
    dialog.insertBefore(localTools, source);
  }
  function clear() {
    stopLookup();
    unlocked = undefined;
    degree = undefined;
    coverage.replaceChildren();
    refreshActions.length = 0;
    weekInfo.textContent = '';
    localName.value = password.value = title.value = id.value = credits.value = time.value = '';
    localTools.hidden = gate.hidden = true;
    revision++;
    owner = '';
    original = undefined;
    plan = { courses: [] };
    saved = [];
    activeLabel = '方案 A';
    activeTerm = '';
    rejectedSection=undefined;
    preference = preferences[0];
    drawScenarios();
    for (const node of [term, summary, choices, grid, compare, result, week]) node.replaceChildren();
    input.value = keyword.value = notice.textContent = status.textContent = '';
    pane.hidden =
      source.hidden =
      save.disabled =
      reset.disabled =
      persist.disabled =
      importButton.disabled =
        true;
  }
  async function request(op: string, body?: unknown, signal?: AbortSignal) {
    const ticket = revision;
    if (offline) {
      if (!unlocked) throw Error('请先解锁本地档案');
      if (op === 'check') return { owner };
      if (op === 'save') {
        await localAction('save', unlocked, body);
        return { owner };
      }
      throw Error('离线模式不能查询学校服务');
    }
    const r = await fetch('/api/selection?op=' + op, {
      cache: 'no-store', signal,
      headers: { 'X-Selection-Owner': owner, 'X-Uestc-Ui': '1', 'Content-Type': 'application/json' },
      ...(body !== undefined ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
    const v = await r.json();
    if (ticket !== revision) throw Error('已取消');
    if (!r.ok || !v.ok) {
      const message = v.error?.message || '教务查询失败';
      if (r.status === 401 || v.error?.kind === 'unauthenticated' || op === 'check') {
        clear();
        status.textContent = '请先验证当前账号，再打开选课规划。';
      }
      throw Error(message);
    }
    return v.data;
  }
  async function run(fn: () => Promise<void>) {
    const ticket = revision;
    status.textContent = '正在读取…';
    try {
      await fn();
      if (ticket === revision && status.textContent === '正在读取…') status.textContent = '';
    } catch (err) {
      if (ticket === revision) status.textContent = err instanceof Error ? err.message : '读取失败';
    }
  }
  async function start() {
    clear();
    if (offline) {
      gate.hidden = false;
      localName.focus();
      return;
    }
    await run(async () => {
      const data = await request('open');
      if (!data?.owner) throw Error('请在正式控制台登录后使用');
      owner = data.owner;
      source.hidden = importButton.disabled = false;
      if (data.draft) load(data.draft);
      else notice.textContent = '本账号没有已保存的方案。可查课添加，或手动导入自己的 JSON。';
      const terms = await request('terms');
      term.replaceChildren(...terms.map((t: { id: string; label: string }) => new Option(t.label, t.id)));
      term.prepend(new Option('请选择学期', ''));
      term.value = activeTerm;
      if (!term.value) term.value = '';
      drawScenarios();
    });
  }
  let lookupId = 0;
  let pending: AbortController | undefined;
  const cancel = action('取消查询', () => stopLookup());
  cancel.hidden = true;
  function stopLookup() {
    if (!pending) return;
    ++lookupId;
    pending.abort();
    pending = undefined;
    cancel.hidden = true;
    status.textContent = '已取消查询';
  }
  function lookup(op: string) {
    if (op !== 'plan' && !term.value) {
      status.textContent = '请先选择学期';
      return;
    }
    if (op === 'courses' && !keyword.value.trim()) {
      status.textContent = '请输入课程名称';
      return;
    }
    refreshActions.length = 0;
    result.replaceChildren();
    stopLookup();
    const selected = term.value, lookupTicket = ++lookupId;
    const controller = new AbortController();
    pending = controller;
    cancel.hidden = false;
    void run(async () => {
      let data;
      try {
        data = await request(
          op + '&term=' + encodeURIComponent(selected) + '&keyword=' + encodeURIComponent(keyword.value.trim()),
          undefined, controller.signal
        );
      } catch (error) {
        if (!controller.signal.aborted) throw error;
        return;
      } finally {
        if (pending === controller) { pending = undefined; cancel.hidden = true; }
      }
      if (selected !== term.value || lookupTicket !== lookupId) return;
      if (op !== 'plan' && data.semesterId && String(data.semesterId) !== selected)
        throw Error('返回学期与所选学期不一致，已停止加载。');
      if (op === 'plan') {
        const s = data.summary;
        const courses: PlanCourse[] = data.courses || [];
        degree = {courses, required:s.requiredCredits, earned:s.earnedCredits};
        reflectPlan();
        drawScenarios();
        result.replaceChildren(
          el(
            'p',
            (s.major || '培养方案') +
              ' · 已获 ' +
              (s.earnedCredits ?? '待核') +
              ' / ' +
              (s.requiredCredits ?? '待核') +
              ' 学分',
          ),
          table(
            ['模块', '要求', '已获', '缺口'],
            data.groups.map((g: Record<string, string>) => [
              g.title,
              g.requiredCredits,
              g.earnedCredits,
              g.gapNote,
            ]),
          ),
          table(['待核对课程','模块','先修情况',''], remainingPlan(courses).map(r => [
            r.course.name, r.course.group || '待核对', r.reason,
            action('查开课', () => {
              keyword.value = r.course.name;
              if (term.value) lookup('courses');
              else { term.focus(); status.textContent = '请选择目标学期，再点查全校开课。'; }
            }),
          ])),
        );
        return;
      }
      if (op === 'compare') {
        result.replaceChildren(
          el('p', '个人已排课表 · 不代表可选班级'),
          table(
            ['课程', '课序号', '教师', '时间'],
            data.courses.map(
              (c: {
                courseName: string;
                courseId: string;
                teacher: string;
                weeksText: string;
                slots: { dayOfWeek: number; startSection: number; endSection: number }[];
              }) => [
                c.courseName,
                c.courseId,
                c.teacher,
                c.weeksText +
                  ' ' +
                  c.slots
                    .map((x) => '周' + x.dayOfWeek + ' ' + x.startSection + '–' + x.endSection + '节')
                    .join('、'),
              ],
            ),
          ),
        );
        return;
      }
      result.replaceChildren(
        el('p', '按教务系统核对资格和平台，再点「加入草稿」查看每周课表。未识别的时段不参与冲突检查。'),
        table(
          ['课程', '课序号', '教师', '时间', '平台', ''],
          data.items.map((c: Record<string, string>) => {
            const platform = el('select');
            platform.setAttribute('aria-label', c.courseNo + ' 选课平台');
            for (const label of ['请选择', 'A', 'B', 'C', 'fixed'])
              platform.add(new Option(label === 'fixed' ? '预排' : label, label));
            const schedule = publishedTimes(c);
            const teacher = teacherName(c.teacher || '');
            const find = () => plan.courses.find((x) => x.id === c.courseNo);
            const canFill = (x: Course) => x.name === c.courseName && !x.slots.length && schedule.slots.length > 0;
            const add = action('加入草稿', () => {
              if (!owner) return;
              if (activeTerm && activeTerm !== selected && plan.courses.length) {
                status.textContent = '当前方案已有其他学期课程，请切换方案或移除原课程。';
                return;
              }
              const existing = find();
              if (existing && !canFill(existing)) {
                render(existing);
                return;
              }
              if (!existing && platform.selectedIndex < 1) {
                status.textContent = '请选择平台';
                return;
              }
              if (!existing && (!c.credits?.trim() || !c.courseNo)) {
                status.textContent = '学分或课序号缺失';
                return;
              }
              const item = existing ? { ...existing, ...schedule, partialSchedule: schedule.partialSchedule } : {
                id: c.courseNo || '',
                name: c.courseName || '',
                credits: Number(c.credits),
                teacher,
                platform: platform.value,
                ...schedule,
              };
              const courses = existing
                ? plan.courses.map((x) => x === existing ? item : x)
                : [...plan.courses, item];
              const next = { ...plan, courses };
              try {
                planCourses(next);
              } catch (err) {
                status.textContent = err instanceof Error ? err.message : '请检查课序号和学分';
                return;
              }
              activeTerm = selected;
              plan = next;
              status.textContent = item.name + (existing ? '已补全时间' : '已加入草稿') +
                (!item.slots.length ? '，上课时间待核。' : item.partialSchedule ? '，部分时段待核。' : '。');
              render(item);
            });
            const sameCode = () => plan.courses.filter(x=>x.id.split('.')[0] === c.courseNo?.split('.')[0]);
            const backup = action('加入备选', () => {
              if (!owner || selected !== term.value || sameCode().length !== 1 || !c.courseNo) return;
              if (activeTerm && selected !== activeTerm) {
                status.textContent = '备选班必须与原方案属于同一学期。';
                return;
              }
              const prior = sameCode()[0]!;
              if (prior.name !== c.courseName || !c.credits?.trim() || Number(c.credits)!==prior.credits) {
                status.textContent = '同课号课程的名称或学分不一致，请先核对。';
                return;
              }
              const next = { ...plan, alternatives:[...(plan.alternatives || []),{id:c.courseNo,teacher,...schedule}] };
              try {
                planCourses(next);
                plan = next;
                activeTerm = selected;
                render();
                status.textContent = '已添加备选班，请在下方查看试换结果并核对平台和资格。';
                compare.scrollIntoView({block:'nearest'});
              } catch (e) { status.textContent = e instanceof Error ? e.message : '无法添加备选'; }
            });
            const refresh = () => {
              const existing = find();
              const group = sameCode();
              backup.hidden = !!existing || group.length!==1 || group[0]?.platform==='fixed' ||
                !!plan.alternatives?.some(x=>x.id===c.courseNo);
              platform.disabled = !!existing;
              if (existing) platform.value = existing.platform;
              add.textContent = !existing ? '加入草稿' : canFill(existing) ? '补全时间' :
                existing.slots.length ? '定位课程' : '已加入';
              add.disabled = !!existing && !canFill(existing) && !existing.slots.length;
            };
            refreshActions.push(refresh);
            refresh();
            const controls = el('div');
            controls.append(add,backup);
            return [c.courseName, c.courseNo, teacher, c.schedule || '时间待核', platform, controls];
          }),
        ),
      );
    });
  }
  source.append(
    action('修读进度', () => lookup('plan')),
    term,
    action('个人课表', () => lookup('compare')),
    keyword,
    action('查全校开课', () => lookup('courses')),
    cancel,
    remove,
    result,
  );
  if (offline) localTools.append(remove);
  term.onchange = () => {
    drawScenarios();
    stopLookup();
    lookupId++;
    refreshActions.length = 0;
    result.replaceChildren();
  };
  open.onclick = () => {
    dialog.showModal();
    const intent = open.dataset.course;
    const requestedTerm = open.dataset.choiceTerm;
    const excluded=open.dataset.rejected;
    delete open.dataset.rejected;
    delete open.dataset.course;
    delete open.dataset.choiceTerm;
    const launch = start();
    const ticket = revision;
    void launch.then(() => {
      if (!intent || offline || !owner || ticket !== revision || !dialog.open) return;
      keyword.value = intent;
      term.focus();
      if (requestedTerm) {
        term.value = requestedTerm;
        if (!term.value) status.textContent = '未找到对应学期，请先核对后再查开课。';
        else if(excluded && activeTerm===requestedTerm && plan.courses.some(c=>c.id===excluded && c.platform!=='fixed')){
          rejectedSection={term:requestedTerm,id:excluded};
          drawScenarios();
          const panel=scenarios.querySelector<HTMLDetailsElement>('details.learn-tools');
          if(panel){
            panel.open=true;
            panel.scrollIntoView({block:'nearest'});
            panel.querySelector<HTMLButtonElement>('[data-replace]')?.click();
          }
        } else lookup('courses');
      } else lookup('plan');
    });
  };
  dialog.onclose = () => {
    if (!dialog.open) clear();
  };
  window.addEventListener('pagehide', clear);
  document.addEventListener('selection-reset', () => {
    if (offline) return;
    clear();
    if (dialog.open) dialog.close();
  });
  let checking = false;
  async function checkOwner() {
    if (offline || !owner || checking || !dialog.open) return;
    checking = true;
    const ticket = revision;
    try {
      await request('check');
    } catch {
      if (ticket === revision) {
        clear();
        status.textContent = '无法核实账号，请重新打开。';
      }
    } finally {
      checking = false;
    }
  }
  window.addEventListener('focus', () => void checkOwner());
  setInterval(() => void checkOwner(), 3000);
  input.onchange = async () => {
    const file = input.files?.[0],
      ticket = revision;
    if (!file || !owner) return;
    try {
      if (file.size > 1048576) throw Error();
      const value = JSON.parse(await file.text());
      await request('check');
      if (ticket === revision) load(value);
    } catch {
      if (ticket === revision) notice.textContent = '无法导入，请检查格式和权重。';
    }
    input.value = '';
  };
  clear();
}
