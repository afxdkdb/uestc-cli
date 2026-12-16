export const gradeAnalytics = String.raw`
  const scoreKey = (r) => gradeKey(r) + '|' + mark(r);
  let newMarks = new Set(),
    gradeStatus = [];
  async function recordMarks(rows) {
    const current = owner;
    const marks = rows.filter((r) => mark(r));
    const hashes = await Promise.all(marks.map((r) => digest(scoreKey(r))));
    if (!current || current !== owner) return;
    newMarks = new Set(
      marks.filter((_, i) => prefs.viewedScores && !prefs.viewedScores.includes(hashes[i])).map(scoreKey)
    );
    if (hashes.length) {
      prefs.viewedScores = [...new Set([...hashes, ...(prefs.viewedScores || [])])].slice(0, 1500);
      save();
    }
    gradeStatus = marks;
  }
  const gradeKind = (r) =>
    prefs.kinds?.[gradeKey(r)] ||
    (/必修/.test(r.courseType) ? '必修' : /选修/.test(r.courseType) ? '选修' : '未分类');
  function gradeCenter(rows, summary) {
    const total = summary.find((s) => s.isTotal),
      credit = (r) => r.credit;
    const final = rows.filter((r) => mark(r));
    const credits = (a) => a.reduce((s, r) => s + (numeric(r.credit) || 0), 0);
    const groups = ['必修', '选修', '未分类'].map((k) => {
      const list = final.filter((r) => gradeKind(r) === k);
      return [k, list.length, credits(list), avg(list, mark, credit)];
    });
    const center = el('details', { className: 'desk-box center' }, [node('summary', '学分进度与单科绩点模拟')]);
    const target = inp('number', prefs.requiredCredits || '', {
      min: 1,
      max: 500,
      step: 0.5,
      placeholder: '总学分',
    });
    const earned = inp('number', prefs.earnedCredits ?? total?.totalCredits ?? '', { min: 0, max: 500, step: 0.5 });
    const bar = el('progress', { max: 100, value: 0 }),
      progress = help('');
    function calc() {
      const n = +target.value,
        c = +earned.value;
      const ok = target.value && earned.value && target.validity.valid && earned.validity.valid;
      bar.value = ok ? Math.min(100, (100 * c) / n) : 0;
      progress.textContent = ok
        ? '已完成 ' + ((100 * c) / n).toFixed(1) + '% · 还需 ' + Math.max(0, n - c) + ' 学分'
        : '请按培养方案填写目标和已认定学分。';
    }
    target.oninput = earned.oninput = calc;
    calc();
    center.append(
      flex(
        label('培养方案学分', target),
        label('认定学分', earned),
        btn('保存进度', () => {
          if (!target.value || !earned.value || !target.validity.valid || !earned.validity.valid)
            return notifyUI('请核对学分');
          prefs.requiredCredits = +target.value;
          prefs.earnedCredits = +earned.value;
          save();
          notifyUI('学分目标已保存');
        })
      ),
      bar,
      progress,
      help('初始值取自教务总学分，请按培养方案核对。分类统计按成绩记录累加，含重修。'),
      ...groups.map(([type, n, credits, mean]) =>
        line(type, n + ' 门已出分 · ' + credits + ' 学分 · 加权均分 ' + mean)
      )
    );
    const which = select(
      rows.map((r, i) => [i, (r.semester || '') + ' ' + r.courseName]),
      0,
      '选择课程'
    );
    const kind = select(
      ['必修', '选修', '未分类'].map((x) => [x, x]),
      gradeKind(rows[0]),
      '课程性质'
    );
    const point = inp('number', '', { min: 0, max: 10, step: 0.01, placeholder: '新绩点' });
    const previous = inp('number', '', { min: 0, max: 10, step: 0.01, placeholder: '未计入' });
    const base = inp('number', total?.gpa || '', { min: 0, max: 10, step: 0.001 });
    const sum = inp('number', total?.totalCredits || '', { min: 0, max: 600, step: 0.5 });
    const impact = help('');
    function update() {
      const r = rows[+which.value],
        c = +r.credit;
      const before = +base.value,
        w = +sum.value;
      const value = (before * w + c * (+point.value - Number(previous.value))) / (w + (previous.value ? 0 : c));
      impact.textContent =
        c > 0 &&
        [base, sum, point].every((x) => x.value && x.validity.valid) &&
        previous.validity.valid &&
        (!previous.value || w >= c) &&
        value >= 0 &&
        value <= 10
          ? '预计总绩点 ' +
            value.toFixed(3) +
            ' · 变化 ' +
            (value >= before ? '+' : '') +
            (value - before).toFixed(3)
          : '请核对参数，已计入的课程须填写原绩点。';
    }
    which.onchange = () => {
      const r = rows[+which.value];
      kind.value = gradeKind(r);
      previous.value = numeric(r.gpa) ?? '';
      update();
    };
    for (const n of [point, previous, base, sum]) n.oninput = update;
    which.onchange();
    center.append(
      flex(
        which,
        kind,
        btn('调整分类', () => {
          prefs.kinds ??= {};
          prefs.kinds[gradeKey(rows[+which.value])] = kind.value;
          save();
          const fresh = gradeCenter(rows, summary);
          fresh.open = true;
          center.replaceWith(fresh);
        })
      ),
      flex(
        label('原总绩点', base),
        label('计绩学分', sum),
        label('原单科绩点', previous),
        label('模拟绩点', point)
      ),
      impact,
      help('按学分加权估算。原单科绩点留空按新增课程计算，填写后按替换计算，不改变教务成绩。')
    );
    return center;
  }
  function distribution(rows) {
    const labels = ['低于 60', '60–69', '70–79', '80–89', '90 以上'],
      bins = labels.map(() => 0);
    for (const r of rows) {
      const n = numeric(mark(r));
      if (n !== null) bins[Math.max(0, Math.min(4, Math.floor((n - 50) / 10)))]++;
    }
    const max = Math.max(1, ...bins);
    return box(
      'distribution',
      ...bins.map((n, i) =>
        box(
          '',
          node('strong', n + ' 门'),
          el('span', { style: 'height:' + Math.max(2, (95 * n) / max) + 'px' }),
          node('small', labels[i])
        )
      )
    );
  }
`;
