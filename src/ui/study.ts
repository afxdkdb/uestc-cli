export const study = String.raw`
  const numeric = (v) => (/^\d+(?:\.\d+)?$/.test(String(v ?? '').trim()) ? Number(v) : null);
  const avg = (rows, score, weight = () => 1) => {
    let a = 0,
      b = 0;
    for (const r of rows) {
      const v = numeric(score(r)),
        w = numeric(weight(r));
      if (v !== null && w > 0) {
        a += v * w;
        b += w;
      }
    }
    return b ? (a / b).toFixed(2) : '—';
  };
  const gradeKey = (r) => [r.semester, r.courseCode, r.courseName].join('|');
  const mark = (r) => [r.finalScore, r.overall, r.usualScore].find((v) => v && v !== '--' && v !== '—');
  const digest = async (s) => {
    if (!crypto.subtle) return '';
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return btoa(String.fromCharCode(...new Uint8Array(b)));
  };
  async function checkGrades(rows) {
    if (!owner || !prefs.reminders || !prefs.newGrades) return;
    const ids = await Promise.all(
      rows
        .filter((r) => numeric(mark(r)) !== null || /优秀|良好|合格|及格|中等/.test(mark(r)))
        .map((r) => digest(gradeKey(r) + mark(r)))
    );
    if (prefs.gradeIds && ids.some((id) => !prefs.gradeIds.includes(id)))
      alertOnce(
        'grades' + ids.find((id) => !prefs.gradeIds.includes(id)),
        '有新的成绩公布',
        '请打开成绩与绩点查看'
      );
    if (ids.length || !prefs.gradeIds) {
      prefs.gradeIds = ids;
      save();
    }
  }
  panels.grade = () => {
    const terms = select([['', '当前学期'], ...termList.map((s) => [s.id, s.label])], '', '选择学期');
    const mode = select(
      [
        ['all', '历年成绩'],
        ['term', '学期成绩'],
        ['usual', '平时成绩'],
      ],
      'all',
      '成绩类型'
    );
    terms.disabled = true;
    const results = box('desk-sensitive'),
      tip = help(''),
      action = btn('查询成绩', load, 'primary');
    const calculator = box('desk-box desk-sensitive');
    const g = inp('number', '', { min: 0, max: 10, step: 0.01 }),
      done = inp('number', '', { min: 0, step: 0.5 }),
      goal = inp('number', '', { min: 0, max: 10, step: 0.01 }),
      left = inp('number', '', { min: 0.1, step: 0.5 });
    const output = help('按学分加权估算，实际绩点以教务系统为准。');
    calculator.append(
      node('strong', '目标绩点计算器'),
      flex(label('已有绩点', g), label('已修学分', done), label('目标绩点', goal), label('待修学分', left)),
      output
    );
    calculator.oninput = () => {
      if ([g, done, goal, left].some((v) => !v.value || !v.validity.valid))
        return (output.textContent = '请填写有效的绩点和学分。');
      const need = (+goal.value * (+done.value + +left.value) - g.value * done.value) / left.value;
      output.textContent =
        '剩余课程需要的加权平均绩点约为 ' + Math.max(0, need).toFixed(2) + '，请同时核对本专业最高绩点。';
    };
    main.append(flex(mode, terms, action), tip, results, calculator);
    mode.onchange = async () => {
      terms.disabled = mode.value === 'all';
      if (!terms.disabled && !termList.length) {
        try {
          termList = await get('terms');
          termList.forEach((s) => terms.append(el('option', { text: s.label, value: s.id })));
        } catch {
          tip.textContent = '学期列表暂不可用，可先查当前学期。';
        }
      }
    };
    async function load() {
      const seq = ++fetchId,
        args = { mode: mode.value, term: mode.value === 'all' ? '' : terms.value };
      action.disabled = true;
      terms.disabled = true;
      mode.disabled = true;
      tip.textContent = '正在查询教务系统…';
      try {
        const result = await get('grades', args);
        if (seq !== fetchId) return;
        const rows = result.items;
        if (args.mode === 'all') await checkGrades(rows);
        const gpa = await get('gpa').catch(() => ({ items: [] }));
        if (seq !== fetchId) return;
        const summary = gpa.items;
        const total = summary.find((s) => s.isTotal);
        const numericRows = rows.filter((r) => numeric(mark(r)) !== null);
        const byCredit = (r) => r.credit;
        const calc = avg(rows, (r) => r.gpa, byCredit);
        const all = summary
          .filter((r) => !r.isTotal && numeric(r.gpa) !== null)
          .sort((a, b) => (a.schoolYear + a.semester).localeCompare(b.schoolYear + b.semester));
        const excel = btn('导出 Excel', async () => {
          try {
            const resp = await fetch('/api/campus/grades.xlsx?' + new URLSearchParams(args));
            if (!resp.ok) throw Error('导出失败，请检查登录或网络');
            const href = URL.createObjectURL(await resp.blob());
            el('a', { href, download: 'uestc-grades.xlsx' }).click();
            setTimeout(() => URL.revokeObjectURL(href), 20000);
          } catch (e) {
            notifyUI(e.message);
          }
        });
        excel.disabled = !rows.length;
        const bins = [0, 0, 0, 0, 0];
        for (const r of numericRows) bins[Math.max(0, Math.min(4, Math.floor((Number(mark(r)) - 50) / 10)))]++;
        const chart = box(
          'desk-pair',
          box(
            'desk-box',
            node('strong', '历年学期 GPA'),
            plot(all.map((r) => [r.schoolYear.slice(0, 4) + '-' + r.semester.slice(-1), Number(r.gpa)]))
          ),
          box(
            'desk-box',
            node('strong', '分数段 · 课程数'),
            plot(bins.map((n, i) => [['<60', '60–69', '70–79', '80–89', '≥90'][i], n]))
          )
        );
        results.replaceChildren(
          stats([
            ['总 GPA', total?.gpa || '—'],
            ['所选绩点估算', calc],
            ['平均分', avg(rows, mark)],
            ['加权平均分', avg(rows, mark, byCredit)],
          ]),
          chart,
          flex(node('strong', '成绩明细 · ' + rows.length + ' 门'), excel),
          table(
            ['学期', '课程', '学分', '平时', '总评', '补考', '最终成绩', '绩点'],
            rows.map((r) => [
              r.semester || terms.selectedOptions[0]?.text,
              r.courseName,
              r.credit,
              r.usualScore,
              r.overall,
              r.resit,
              r.finalScore,
              r.gpa,
            ])
          )
        );
        tip.textContent = rows.length
          ? '仅统计可识别数字成绩，所选绩点按课程学分加权。查询于 ' + fmt(Date.now())
          : '暂无成绩记录或教务页面未能解析。';
        if (total) {
          g.value = total.gpa;
          done.value = total.totalCredits;
        }
        stamps.grade = Date.now();
      } catch (e) {
        tip.textContent = e.message;
      } finally {
        action.disabled = false;
        mode.disabled = false;
        terms.disabled = mode.value === 'all';
      }
    }
  };
  panels.room = () => {
    const campus = select(
      [
        ['', '全部校区'],
        ['清水河', '清水河'],
        ['沙河', '沙河'],
      ],
      '',
      '校区'
    );
    const date = inp('date', nowDay),
      building = inp('search', '', { placeholder: '楼名或教室，如 立人楼' });
    const choices = PERIODS.map(([i, s]) => [i, '第 ' + i + ' 节 · ' + s]);
    const first = select(choices, '1', '开始节次'),
      last = select(choices, '2', '结束节次');
    const custom = inp('text', '', { placeholder: '教务校区编号', maxlength: 10, size: 12 });
    const buildingId = inp('text', '', { placeholder: '教务楼栋编号', maxlength: 10, size: 12 });
    const ids = el('details', {}, [
      node('summary', '按教务系统编号精确查询（可选）'),
      flex(label('校区', custom), label('楼栋', buildingId)),
    ]);
    const out = box(''),
      msg = help('选择日期、时段查询，绿色表示在空闲列表中，黄色表示状态待核实。');
    const search = btn('查询空教室', load, 'primary');
    const now = btn('现在可用', () => {
      const n = PERIODS.findIndex((p) => minute(p[1]) + 45 > minute(nowTime));
      if (n < 0) {
        msg.textContent = '今天的课程时段已结束。';
        return;
      }
      date.value = nowDay;
      first.value = last.value = String(n + 1);
      load();
    });
    main.append(flex(campus, label('日期', date), first, '至', last), flex(building, search, now), ids, msg, out);
    let rooms = [],
      queried = false;
    const render = () => {
      const fav = prefs.rooms || [];
      const list = rooms.filter(
        (r) =>
          (!campus.value || !r.campus || r.campus.includes(campus.value)) && r.text.includes(building.value.trim())
      );
      const favs = box('desk-flex');
      for (const name of fav)
        favs.append(
          btn(
            '★ ' + name,
            () => {
              building.value = name;
              render();
            },
            'selected'
          )
        );
      out.replaceChildren(node('h3', '常用自习室'), favs);
      if (!fav.length) favs.append(help('点查询结果中的星号收藏教室。'));
      if (!queried) return;
      out.append(node('h3', '匹配 ' + list.length + ' 间'));
      for (const r of list) {
        const taken = /已占用|不可用|使用中|不空闲/.test(r.status),
          unknown = (campus.value && !r.campus && !custom.value) || /未知|待定/.test(r.status);
        out.append(
          line(
            r.name,
            r.text,
            node(
              'span',
              taken ? '占用' : unknown ? '校区或状态待核实' : '空闲',
              'desk-room ' + (taken ? 'taken' : unknown ? 'unknown' : '')
            ),
            btn(fav.includes(r.name) ? '★ 取消' : '☆ 收藏', () => {
              prefs.rooms = fav.includes(r.name) ? fav.filter((v) => v !== r.name) : [...fav, r.name];
              save();
              render();
            })
          )
        );
      }
    };
    campus.onchange = building.oninput = render;
    const invalidate = () => {
      queried = false;
      render();
    };
    for (const f of [date, last, custom, buildingId]) f.onchange = invalidate;
    first.onchange = () => {
      if (+first.value > +last.value) last.value = first.value;
      invalidate();
    };
    async function load() {
      if (search.disabled) return;
      if (!date.value || +last.value < +first.value) {
        msg.textContent = '请核对日期和节次顺序';
        return;
      }
      search.disabled = now.disabled = true;
      rooms = [];
      queried = false;
      render();
      msg.textContent = '查询中…';
      const query = {
        date: date.value,
        sections: first.value + '-' + last.value,
        campus: custom.value,
        building: buildingId.value,
      };
      try {
        const res = await get('rooms', query);
        rooms = res.rooms.map((r) => {
          const pick = (pat) => Object.entries(r).find(([k]) => pat.test(k))?.[1] || '';
          const text = Object.values(r).join(' · ');
          return {
            text,
            name: pick(/教室名称|房间|地点|^教室$|教室号/) || text,
            campus: pick(/校区/) || text.match(/沙河|清水河/)?.[0] || '',
            status: pick(/状态|占用/),
          };
        });
        queried = true;
        stamps.room = Date.now();
        msg.textContent =
          res.note ||
          query.date +
            ' · 第 ' +
            query.sections +
            ' 节 · ' +
            fmt(stamps.room) +
            ' 查询。未返回的教室不推断为占用。';
        render();
      } catch (e) {
        msg.replaceChildren(
          document.createTextNode(e.message + ' '),
          el('a', {
            href: 'https://eams.uestc.edu.cn/eams/home.action',
            target: '_blank',
            rel: 'noopener noreferrer',
            text: '打开教务系统',
            className: 'link',
          })
        );
      } finally {
        search.disabled = now.disabled = false;
      }
    }
    render();
  };
`;
