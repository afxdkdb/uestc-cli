import { planCourses, type PlannerInput } from '../../modules/course-planner.js';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function initSelection(seed: unknown) {
  const open = document.getElementById('openSelection');
  if (!open) return;
  const dialog = el('dialog');
  dialog.id = 'selectionDialog';
  dialog.setAttribute('aria-label', '选课规划');
  const bar = el('header'),
    pane = el('div'),
    summary = el('div'),
    notice = el('p');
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
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' }));
    a.download = 'plan.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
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
  when.append(week);
  pane.append(summary, choices, compare, when, grid);
  dialog.append(
    bar,
    input,
    notice,
    pane,
    el('small', '仅在本页试排，不提交教务系统。刷新前请导出修改后的方案。'),
  );
  document.body.append(dialog);
  open.onclick = () => dialog.showModal();
  let plan: PlannerInput, original: unknown;
  const showError = (err: unknown) => {
    notice.textContent = err instanceof Error ? err.message : '读取失败，请检查方案';
    save.disabled = true;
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
  function calendar() {
    const cells = Array.from({ length: 12 }, (_, j) => [
      String(j + 1),
      ...Array.from({ length: 7 }, (_, i) => {
        const active = plan.courses.filter((c) =>
          c.slots.some(
            (s) =>
              s.day === i + 1 && s.weeks.includes(Number(week.value)) && s.start <= j + 1 && s.end >= j + 1,
          ),
        );
        const cell = el('span', active.map((c) => c.name).join(' / '));
        if (active.length) cell.className = active.length > 1 ? 'clash' : 'lesson';
        cell.title = active.map((c) => c.id + ' ' + c.teacher).join(' / ');
        return cell;
      }),
    ]);
    grid.replaceChildren(table(['节次', ...'一二三四五六日'], cells));
  }
  week.onchange = calendar;
  function update() {
    try {
      const p = planCourses(plan);
      save.disabled = false;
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
                ...(cur.exam ? { exam: cur.exam } : {}),
              };
              delete cur.exam;
              Object.assign(cur, {
                id: alt.id,
                teacher: alt.teacher,
                slots: alt.slots,
                ...(alt.exam ? { exam: alt.exam } : {}),
              });
              plan.alternatives![plan.alternatives!.indexOf(alt)] = prior;
              render();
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
      calendar();
    } catch (err) {
      showError(err);
      summary.replaceChildren();
      compare.replaceChildren();
      choices.querySelectorAll('output').forEach((x) => (x.textContent = '—'));
    }
  }
  function render() {
    pane.hidden = false;
    reset.disabled = false;
    const current = week.value;
    week.replaceChildren();
    const weeks = Math.max(
      16,
      ...plan.courses.map((c) => c.slots.reduce((m, s) => Math.max(m, ...s.weeks), 0)),
    );
    for (let w = 1; w <= weeks; w++) week.add(new Option('第 ' + w + ' 周', String(w)));
    if (current && Number(current) <= weeks) week.value = current;
    choices.replaceChildren(
      table(
        ['课程', '教师', '课序号', '平台', '锁定分', '分配', '历史最低分范围'],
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
            c.teacher || '待核',
            c.id,
            c.platform === 'fixed' ? '预排' : c.platform,
            c.platform === 'fixed' ? '—' : edit,
            el('output'),
            scores.length ? info : '未知',
          ];
        }),
      ),
    );
    update();
  }
  function load(value: unknown) {
    planCourses(value);
    original = value;
    plan = structuredClone(value) as PlannerInput;
    render();
  }
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 1048576) throw Error('方案文件不能超过 1 MB');
      load(JSON.parse(await file.text()));
    } catch {
      notice.textContent = '导入失败，请检查 JSON 格式、权重和课序号。原方案已保留。';
    }
    input.value = '';
  };
  save.disabled = reset.disabled = pane.hidden = true;
  notice.textContent = '导入 eams planner 格式的 JSON，在本机查看权重、备选教学班和周课表。';
  if (seed)
    try {
      load(seed);
    } catch (err) {
      showError(err);
    }
}
