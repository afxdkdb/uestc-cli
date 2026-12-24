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
    const account = owner;
    const marked = rows.filter((r) => numeric(mark(r)) !== null || /优秀|良好|合格|及格|中等/.test(mark(r)));
    const ids = await Promise.all(
      marked.map((r) => digest(gradeKey(r) + mark(r)))
    );
    if (account !== owner || !prefs.newGrades || !prefs.reminders) return;
    if (prefs.gradeIds) {
      const first=ids.findIndex(id=>!prefs.gradeIds.includes(id));
      if(first>=0) {
        const row=marked[first];
        alertOnce('grades'+ids[first], '有新的成绩公布', '点击查看课程成绩',
          ()=>open('grade',row.courseCode || row.courseName));
      }
    }
    if (ids.length || !prefs.gradeIds) {
      prefs.gradeIds = ids;
      save();
    }
  }
  // EAMS uses "2025-2026 1" in grade rows and "2025-2026-1" in its term list.
  const termKey = (s) =>
    String(s || '')
      .trim()
      .replace(/^(\d{4}-\d{4})\s+/, '$1-');
  const termTitle = (s) => termKey(s).replace(/^(\d{4}-\d{4})-(\d+)$/, '$1 学年 · 第 $2 学期');
  const gradeText = (s) =>
    String(s || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/\s+/g, '');
  function gradeTable(title, rows, mode) {
    const cols = [
      ['courseName', '课程名称'],
      ['courseType', '课程类别'],
      ['credit', '学分'],
    ];
    if (mode === 'usual') cols.push(['usualScore', '平时成绩']);
    else {
      if (mode === 'term') cols.push(['examScore', '期末成绩']);
      cols.push(['overall', '总评成绩']);
      if (mode === 'term' || rows.some((r) => r.resit && r.resit !== '--')) cols.push(['resit', '补考总评']);
      cols.push(['finalScore', '最终成绩']);
      if (mode === 'term' || rows.some((r) => r.gpa)) cols.push(['gpa', '绩点']);
    }
    const body = el('tbody');
    for (const r of rows) {
      const name = node('th', r.courseName);
      name.scope = 'row';
      if (newMarks.has(scoreKey(r))) name.append(chip('新公布', 'ok'));
      const codes = [r.courseCode, r.courseSerial].filter(Boolean);
      if (codes.length) name.append(node('small', codes.join(' · ')));
      const tr = el('tr', {}, [name]);
      for (const [key, label] of cols.slice(1)) {
        const value = r[key] && r[key] !== '--' ? r[key] : '—';
        const cell = el('td', { 'data-label': label });
        const final = key === 'finalScore' || key === 'usualScore';
        const n = numeric(value);
        const tone = n === null ? '' : n < 60 ? ' low' : n >= 90 ? ' high' : n >= 80 ? ' good' : '';
        cell.append(node('span', value, final && value !== '—' ? 'grade-score' + tone : ''));
        tr.append(cell);
      }
      body.append(tr);
    }
    const grid = el('table', { className: 'grade-table', 'aria-label': title }, [
      el('thead', {}, [
        el(
          'tr',
          {},
          cols.map(([, text]) => el('th', { scope: 'col', text }))
        ),
      ]),
      body,
    ]);
    const original = Array.from(body.rows);
    const headers = Array.from(grid.tHead.rows[0].cells);
    const sortFields=[];
    headers.forEach((th, i) => {
      const [field, text] = cols[i];
      if (i === 1) return;
      const toggle = btn(text + ' ↕', (ev) => {
        const up = th.getAttribute('aria-sort') === 'descending';
        if(!ev.shiftKey) sortFields.length=0;
        const old = sortFields.findIndex(x=>x.field===field);
        if(old>=0)sortFields.splice(old,1);
        sortFields.push({field,up});
        headers.forEach((h,j) => {
          const button=h.querySelector('button');
          if(!button)return;
          h.removeAttribute('aria-sort');
          const n=sortFields.findIndex(x=>x.field===cols[j][0]);
          if(n>=0)h.setAttribute('aria-sort',sortFields[n].up?'ascending':'descending');
          button.textContent=button.dataset.caption+(n<0?' ↕':(sortFields[n].up?' ↑':' ↓')+(sortFields.length>1?n+1:''));
        });
        const order=rows.map((r,id)=>({id,r})).sort((a,b)=>{
          for(const k of sortFields){
            const av=a.r[k.field],bv=b.r[k.field],na=numeric(av),nb=numeric(bv);
            if ((na===null)!==(nb===null))return na===null?1:-1;
            const delta=na===null?String(av||'').localeCompare(String(bv||''),'zh-CN'):na-nb;
            if(delta)return k.up?delta:-delta;
          }
          return a.id-b.id;
        });
        body.replaceChildren(...order.map(x=>original[x.id]));
      });
      toggle.title='按住 Shift 点击以增加排序列';
      toggle.dataset.caption = text;
      th.replaceChildren(toggle);
    });
    return box('grade-scroll', grid);
  }
  panels.grade = (initial = '') => {
    const terms = select(
      [
        ['all', '全部学期'],
        ['', '当前学期'],
      ],
      'all',
      '选择学期'
    );
    const mode = select(
      [
        ['grades', '课程成绩'],
        ['usual', '平时成绩'],
      ],
      'grades',
      '成绩类型'
    );
    let targets = Array.isArray(initial) ? new Set(initial) : null;
    const query = inp('search', targets ? '' : initial, {
      placeholder: '搜索课程名称、代码或课程序号',
      'aria-label': '搜索课程成绩',
      autocomplete: 'off',
    });
    const results = box('desk-sensitive'),
      tip = el('div', { className: 'desk-help', role: 'status' }),
      action = btn(
        '刷新成绩',
        () => {
          fetchTerms();
          load();
        },
        'primary'
      ),
      excel = btn('导出 Excel', download);
    main.append(flex(btn('学业规划中心', () => open('degree'), 'primary'), btn('研究生教务', () => open('grad'))));
    const search = box('grade-search', icon('search'), query);
    action.prepend(icon('refresh'));
    excel.prepend(icon('download'));
    const controls = box('grade-controls', search, terms, mode, action, excel);
    let rows = [],
      summary = [],
      args,
      stamp,
      ready = false,
      fetchingTerms = false,
      widgets, lastArgs;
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
    main.append(controls, tip, results, calculator);
    function setTerms(list) {
      for (const s of list) terms.append(el('option', { value: s.id, text: termTitle(s.label) }));
    }
    setTerms(termList);
    async function fetchTerms() {
      if (fetchingTerms || termList.length) return;
      fetchingTerms = true;
      const account = owner;
      const list = await get('terms').catch(() => null);
      fetchingTerms = false;
      if (account !== owner || !controls.isConnected || view !== 'grade') return;
      if (Array.isArray(list)) {
        termList = list;
        setTerms(list);
      }
      if (ready) render();
    }
    function change() {
      if (mode.value === 'usual' && terms.value === 'all') {
        if (this === terms) mode.value = 'grades';
        else terms.value = '';
      }
      load();
    }
    terms.onchange = mode.onchange = change;
    query.oninput = () => {
      main.scrollTop = 0;
      if (ready) render();
    };
    async function download() {
      const seq = fetchId;
      excel.disabled = true;
      try {
        const blob = await controlledRead('成绩导出', async signal => {
          const resp = await fetch('/api/campus/grades.xlsx?' + new URLSearchParams(args),{signal});
          if (!resp.ok) throw Error('导出失败，请检查登录或网络');
          return resp.blob();
        });
        if (seq !== fetchId) return;
        downloadFile(blob, 'uestc-grades.xlsx');
      } catch (e) {
        if (seq === fetchId) notifyUI(e.message);
      } finally {
        if (seq === fetchId) excel.disabled = false;
      }
    }
    function render() {
      const keyword = gradeText(query.value);
      const filtered = keyword
        ? rows.filter((r) =>
            [r.courseName, r.courseCode, r.courseSerial].some((v) => gradeText(v).includes(keyword))
          )
        : rows;
      const groups = new Map();
      for (const r of filtered) {
        const key = termKey(r.semester || (args.mode === 'all' ? '学期未标注' : terms.selectedOptions[0].text));
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(r);
      }
      results.replaceChildren();
      const info = [
        keyword ? '匹配 ' + filtered.length + ' / ' + rows.length + ' 门' : '共 ' + rows.length + ' 门',
        fmt(stamp) + ' 更新',
      ];
      if (fetchingTerms) info.push('正在加载学期列表…');
      else if (!termList.length) info.push('学期列表暂不可用，可刷新重试');
      if (keyword) info.push('Excel 含全部课程，PDF 仅含当前筛选结果');
      tip.textContent = info.join(' · ');
      if (!filtered.length) {
        const empty = box(
          'desk-box grade-empty',
          node('strong', rows.length ? '没有匹配的课程' : '教务系统未返回成绩')
        );
        if (rows.length)
          empty.append(
            btn('清空搜索', () => {
              query.value = '';
              render();
              query.focus();
            })
          );
        else empty.append(help('请核对学期和成绩类型，或稍后刷新。'));
        if (args.mode !== 'all' && keyword)
          empty.append(
            btn(
              '搜索全部学期',
              () => {
                terms.value = 'all';
                mode.value = 'grades';
                load();
              },
              'selected'
            )
          );
        results.append(empty);
        return;
      }
      const total = summary.find((s) => s.isTotal);
      if (args.mode === 'all' && !keyword && total) {
        results.append(
          stats([
            ['在校平均绩点', total.gpa || '—'],
            ['总学分', total.totalCredits || '—'],
            ['课程门数', total.courseCount || rows.length],
            ['学期数', groups.size],
          ])
        );
      }
      if (args.mode !== 'usual') {
        const report = btn('导出学业分析 PDF',()=>saveGradePdf(filtered,summary));
        const block=el('details',{className:'desk-box'},[node('summary','按学期查看绩点与课程')]);
        block.ontoggle=()=>{
          if(block.open && block.childElementCount===1)block.append(linkedGrades(groups,summary,!!keyword));
        };
        results.append(flex(report,btn('查看培养方案',()=>open('degree'))),block);
      }
      if (args.mode !== 'usual') results.append(widgets.gradeCenter(filtered, summary), advancedGrades(filtered, summary));
      if(args.mode!=='usual'){
        results.append(scenarioPanel(filtered,summary));
        if(!keyword && args.mode==='all' && !state.mode && owner)results.append(btn('加密归档各学期成绩',async()=>{
          if(layout.private||!confirm('将本次全部成绩按学期加密保存到本机？同学期旧版会被替换。'))return;
          try{
            const save=[...groups].map(([term,items])=>({term,rows:items.map(r=>
              [r.courseName,r.credit,mark(r),r.gpa].map(v=>String(v??'—')))}));
            await apiPost('/api/archive',{owner,save});notifyUI('已归档，可在偏好中按学期查看。');
          }catch(e){notifyUI(e.message);}
        }));
      }
      const sorted = [...groups.keys()].sort((a, b) => b.localeCompare(a, 'zh-CN', { numeric: true }));
      for (const key of sorted) {
        const list = groups.get(key),
          title = termTitle(key);
        const term = termList.find((s) => termKey(s.label) === key);
        const totals = summary.find((s) => !s.isTotal && termKey(s.schoolYear + ' ' + s.semester) === key);
        const meta = [list.length + ' 门'];
        if (totals && !keyword && args.mode !== 'usual') {
          if (totals.totalCredits) meta.push(totals.totalCredits + ' 学分');
          if (totals.gpa) meta.push('平均绩点 ' + totals.gpa);
        }
        const head = box('grade-heading', node('strong', title), node('span', meta.join(' · ')));
        if (args.mode === 'all' && term) {
          const details = btn(
            '学期明细',
            () => {
              terms.value = term.id;
              load();
              terms.focus();
            },
            'selected'
          );
          details.setAttribute('aria-label', title + ' 学期明细');
          details.append(icon('right'));
          head.append(details);
        }
        results.append(el('section', { className: 'grade-term' }, [head, gradeTable(title, list, args.mode)]));
      }
      results.append(widgets.gradeAnalysis(filtered, summary));
    }
    async function load() {
      const seq = ++fetchId,
        account = owner;
      const all = terms.value === 'all';
      args = { mode: all ? 'all' : mode.value === 'usual' ? 'usual' : 'term', term: all ? '' : terms.value };
      const previous = {args: lastArgs, ready: !!lastArgs};
      ready = false;
      main.scrollTop = 0;
      action.disabled = excel.disabled = true;
      results.setAttribute('aria-busy','true');
      tip.textContent = '正在查询教务系统…';
      try {
        const [result, module] = await Promise.all([get('grades', args), feature('degree')]);
        if (seq !== fetchId || account !== owner) return;
        widgets = module.createGradeWidgets({prefs, gradeKey, mark, numeric, avg, el, node, inp, flex, label, btn, help, select, line, box, stats, plot, save, notifyUI});
        rows = result.items;
        if (targets && all && !query.value) {
          const keys=await Promise.all(rows.map(async r=>{
            const digest64=await digest(JSON.stringify([r.semester,r.courseCode,r.courseName,r.finalScore]));
            return Array.from(atob(digest64),c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');
          }));
          if(seq!==fetchId || account!==owner)return;
          const matches=rows.filter((r,i)=>targets.has(keys[i]));
          targets=null;
          if(matches.length && !query.value){
            query.value=matches[0].courseCode || matches[0].courseName;
            const jump=flex(node('strong','本次更新'),...matches.map(r=>btn(r.courseName,()=>{
              query.value=r.courseCode || r.courseName;
              render();
            })));
            controls.after(jump);
          }
        }
        if (all) {
          await recordMarks(rows);
          renderTermExams();
          if (seq !== fetchId || account !== owner) return;
          summary = result.summary || [];
          const total = summary.find((s) => s.isTotal);
          if (total) {
            g.value = total.gpa;
            done.value = total.totalCredits;
          }
        }
        lastArgs = args;
        try { if (tabKey && !initial) sessionStorage.setItem(tabKey+'-grade',JSON.stringify(args)); } catch {}
        stamp = stamps.grade = Date.now();
        ready = true;
        excel.disabled = !rows.length;
        render();
        if (all) await checkGrades(rows);
      } catch (e) {
        if (seq === fetchId && account === owner) {
          if (previous.ready && previous.args) {
            args = previous.args;
            terms.value = args.mode === 'all' ? 'all' : args.term;
            mode.value = args.mode === 'usual' ? 'usual' : 'grades';
            ready = true;
            excel.disabled = !rows.length;
          }
          tip.textContent = e.message + (ready ? ' · 保留上次成功结果 ' + fmt(stamp) : '');
          academicHelp(tip, e);
        }
      } finally {
        if (seq === fetchId) {
          action.disabled = false;
          results.removeAttribute('aria-busy');
        }
      }
    }
    let saved;
    if (!initial && tabKey) {
      try { saved = JSON.parse(sessionStorage.getItem(tabKey+'-grade')); } catch {}
    }
    if (saved && saved.mode !== 'all') {
      const restore = async () => {
        await fetchTerms();
        if (!controls.isConnected || args) return;
        choice(terms, saved.term, 'all');
        if (terms.value !== 'all' && saved.mode === 'usual') mode.value = 'usual';
        load();
      };
      restore();
    } else {
      fetchTerms();
      load();
    }
  };
  panels.room = (keyword = '') => {
    const campus = select(
      [
        ['', '全部校区'],
        ['清水河', '清水河'],
        ['沙河', '沙河'],
        ['海南', '海南'],
      ],
      '',
      '校区'
    );
    const suggested = typeof keyword === 'object' ? keyword : null;
    const date = inp('date', suggested?.date || nowDay),
      building = inp('search', suggested ? '' : keyword, { placeholder: '楼名或教室，如 立人楼' });
    const choices = PERIODS.map(([i, s]) => [i, '第 ' + i + ' 节 · ' + s]);
    const first = select(choices, '1', '开始节次'),
      last = select(choices, '2', '结束节次');
    const custom = inp('text', '', { placeholder: '教务校区编号', maxlength: 10, size: 12 });
    const buildingId = inp('text', '', { placeholder: '教务楼栋编号', maxlength: 10, size: 12 });
    const ids = el('details', {}, [
      node('summary', '按教务编号查询（楼栋编号需额外权限）'),
      flex(label('校区', custom), label('楼栋', buildingId)),
    ]);
    const out = box(''),
      msg = help('核对本科排课、个人考表和本人已批借用。未覆盖全校实时占用。');
    const search = btn('查询空教室', load, 'primary');
    const now = btn('查当前或下一节', () => {
      const current = bj();
      const n = PERIODS.findIndex((p) => minute(p[1]) + 45 > minute(current.slice(11, 16)));
      if (n < 0) {
        msg.textContent = '今天的课程时段已结束。';
        return;
      }
      session = null;
      hints.replaceChildren();
      date.value = current.slice(0, 10);
      first.value = last.value = String(n + 1);
      load();
    });
    const duration = select(
      [
        ['2', '2 小时'],
        ['3', '3 小时'],
        ['4', '4 小时'],
      ],
      '2',
      '自习时长'
    );
    const hints = box('desk-flex');
    let session, requested;
    const recommend = btn('按课表推荐', () => {
      const slots = freeSessions(date.value, Number(duration.value));
      hints.replaceChildren();
      if (!slots.length) hints.append(help('当天没有符合要求的空档，试试其他日期或时长。'));
      for (const slot of slots)
        hints.append(
          btn(slot.from + '–' + slot.to + (slot.near ? ' · 靠近' + slot.near : ''), () => {
            if (search.disabled) return;
            first.value = slot.first;
            last.value = slot.last;
            session = slot;
            load();
          })
        );
    });
    duration.onchange = () => {
      session = null;
      hints.replaceChildren();
      invalidate();
    };
    main.append(
      flex(duration, recommend),
      hints,
      help('选择空档后查询覆盖该时段的教学节次，优先显示下一节课附近的教室。午休和课间开放情况需现场核实。')
    );
    main.append(flex(campus, label('日期', date), first, '至', last), flex(building, search, now), ids, msg, out);
    let rooms = [],
      page = 1,
      queried = false;
    const pageSize = 10;
    // Only keep room and period information in the current account's local preferences.
    const holds = () => (Array.isArray(prefs.roomHolds) ? prefs.roomHolds : []).filter(h =>
      h?.date >= bj().slice(0, 10) && Number.isInteger(h.start) && Number.isInteger(h.end) &&
      h.start >= 1 && h.start <= h.end && h.end <= 12);
    const changeHolds = (items) => {
      prefs.roomHolds = items;
      save();
      render();
    };
    const render = () => {
      const fav = prefs.rooms || [];
      const marked = holds().filter(h => h.date === requested?.date);
      const matches = (r, h) => h.name === r.name && h.campus === r.campus;
      const list = rooms.filter(
        (r) =>
          !marked.some(h => matches(r, h) && h.start <= +last.value && h.end >= +first.value) &&
          (!campus.value || !r.campus || r.campus.includes(campus.value)) &&
          (r.schedule ? r.name : r.text).toUpperCase().includes(building.value.trim().toUpperCase())
      );
      if (session?.near)
        list.sort((a, b) => Number(b.name.includes(session.near)) - Number(a.name.includes(session.near)));
      const favs = box('desk-flex');
      for (const name of fav)
        favs.append(
          btn(
            '★ ' + name,
            () => {
              building.value = name;
              page = 1;
              render();
            },
            'selected'
          )
        );
      out.replaceChildren(node('h3', '常用自习室'), favs);
      if (!fav.length) favs.append(help('点查询结果中的星号收藏教室。'));
      if (!queried) return;
      if (marked.length) {
        const hidden = box('desk-flex', node('strong', '本机已标记'));
        for (const h of marked)
          hidden.append(btn(h.name + ' · 第 ' + h.start + '–' + h.end + ' 节 · 撤销',
            () => changeHolds(holds().filter(item => item !== h))));
        out.append(hidden);
      }
      if (requested.date >= bj().slice(0, 10))
        out.append(help('遇到临时占用，可点「标记占用」在本机排除所选节次，随时可撤销。'));
      if (!list.length) {
        out.append(help('未找到匹配的教室。试试其他节次，或放宽校区和楼名筛选。'));
        return;
      }
      const pages = Math.ceil(list.length / pageSize);
      page = Math.min(page, pages);
      const heading = node('h3', '匹配 ' + list.length + ' 间');
      const turn = (step) => {
        page += step;
        render();
        out.querySelector('.room-page')?.scrollIntoView({ block: 'nearest' });
      };
      const prev = btn('上一页', () => turn(-1)), next = btn('下一页', () => turn(1));
      prev.disabled = page === 1;
      next.disabled = page === pages;
      out.append(pages > 1 ? box('desk-flex room-page', heading, prev,
        el('span', { text: page + ' / ' + pages, 'aria-live': 'polite' }), next) : heading);
      for (const r of list.slice((page - 1) * pageSize, page * pageSize)) {
        const slots = new Map(r.slots);
        for (const h of marked.filter(h => matches(r, h)))
          for (let i = h.start; i <= h.end; i++) if (!slots.has(i)) slots.set(i, '已标记');
        const taken = /已占用|不可用|使用中|不空闲/.test(r.status),
          unknown = (campus.value && !r.campus && !custom.value) || /未知|待定/.test(r.status);
        out.append(
          line(
            r.name,
            r.schedule ? r.campus + ' · ' + (slots.size ? '当天 ' + slots.size + ' 节有安排' : '当天未见安排') : r.text,
            node(
              'span',
              taken ? '占用' : unknown ? '校区或状态待核实' : r.schedule ? '未排课' : '空闲',
              'desk-room ' + (taken ? 'taken' : unknown || r.schedule ? 'unknown' : '')
            ),
            ...(!taken && !unknown
              ? [
                  btn('加入自习日程', () =>
                    open('reviewTask', {
                      name: '自习 · ' + r.name,
                      kind: '其他',
                      date: requested.date,
                      place: r.name,
                      from: session?.from || periodStart(+first.value),
                      to: session?.to || clock(minute(periodStart(+last.value)) + 45),
                    })
                  ),
                ]
              : []),
            ...(!taken && !unknown && requested.date >= bj().slice(0, 10)
              ? [btn('标记占用', () => changeHolds([...holds(), {
                  date: requested.date, name: r.name, campus: r.campus, start: +first.value, end: +last.value,
                }]))] : []),
            btn(fav.includes(r.name) ? '★ 取消' : '☆ 收藏', () => {
              prefs.rooms = fav.includes(r.name) ? fav.filter((v) => v !== r.name) : [...fav, r.name];
              save();
              render();
            })
          )
        );
        if (!taken && !unknown) out.append(roomTimeline(r.name, requested, first.value, last.value, r.schedule ? slots : null));
      }
    };
    campus.onchange = building.oninput = () => {
      page = 1;
      render();
    };
    const invalidate = () => {
      session = null;
      requested = null;
      msg.textContent = '条件已更改，请重新查询。';
      hints.replaceChildren();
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
      page = 1;
      queried = false;
      render();
      msg.textContent = buildingId.value ? '正在按楼栋编号查询…' : '正在核对全校开课表，首次查询需要几秒钟…';
      const account = owner;
      const query = {
        date: date.value,
        sections: first.value + '-' + last.value,
        campus: custom.value,
        building: buildingId.value,
      };
      try {
        requested = query;
        const res = await get('rooms', query);
        if (requested !== query || account !== owner) return;
        rooms = res.rooms.map((r) => {
          const schedule = r['状态'] === '未排课';
          const pick = (pat) => Object.entries(r).find(([k]) => pat.test(k))?.[1] || '';
          const slots = new Map();
          for (const kind of ['有课', '考区', '借用', '考试']) {
            for (const i of String(r[kind + '节次'] || '').split(',').map(Number))
              if (i >= 1 && i <= 12) slots.set(i, kind);
          }
          const text = Object.entries(r).filter(([key]) => !key.endsWith('节次')).map(([,v]) => v).join(' · ');
          return {
            text, schedule, slots,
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
        if (res.examNotice) msg.append(' ', el('a', {
          href: res.examNotice.url, target: '_blank', rel: 'noopener noreferrer',
          text: '查看' + res.examNotice.title + '公告', className: 'link',
        }));
        render();
      } catch (e) {
        if (requested !== query || account !== owner) return;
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
    if (suggested) {
      session = suggested;
      first.value = suggested.first;
      last.value = suggested.last;
      campus.value = suggested.campus || '';
      hints.append(help(suggested.from + '–' + suggested.to + (suggested.near ? ' · 优先显示' + suggested.near + '附近的教室' : ' · 按课表空档查询')));
      load();
    }
  };
`;
