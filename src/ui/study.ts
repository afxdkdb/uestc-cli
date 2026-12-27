import { roomFinder } from './roomFinder.js';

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
      placeholder: '搜索课程名、代码或课序号',
      'aria-label': '搜索课程成绩',
      autocomplete: 'off',
    });
    const tip = el('div', { className: 'desk-help', role: 'status' }),
      action = btn(
        '刷新成绩',
        () => {
          fetchTerms();
          load();
        },
        'primary'
      ),
      excel = btn('导出 Excel', download);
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
    const calculator = box('marks-calc');
    const g = inp('number', '', { min: 0, max: 10, step: 0.01 }),
      done = inp('number', '', { min: 0, step: 0.5 }),
      goal = inp('number', '', { min: 0, max: 10, step: 0.01, placeholder:'目标绩点' }),
      left = inp('number', '', { min: 0.1, step: 0.1, placeholder:'待修学分' });
    const output = help('按学分加权估算，实际绩点以教务系统为准。');
    output.setAttribute('role','status');
    calculator.append(
      box('marks-calc-title',icon('sparkle'),node('strong', '目标绩点计算器')),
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
    const layoutView = gradeWorkspace(controls, tip, calculator);
    const {work:results, actions, analysis, simulations} = layoutView;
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
      layoutView.reset();
      const info = [
        keyword ? '匹配 ' + filtered.length + ' / ' + rows.length + ' 门' : '共 ' + rows.length + ' 门',
        fmt(stamp) + ' 更新',
      ];
      if (fetchingTerms) info.push('正在加载学期列表…');
      else if (!termList.length) info.push('学期列表暂不可用，可刷新重试');
      if (keyword) info.push(args.mode === 'usual' ? 'Excel 含全部课程' : 'Excel 含全部课程，PDF 仅含当前筛选结果');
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
        layoutView.emptyView(empty);
        return;
      }
      layoutView.summaryCards(summary, filtered, groups.size, args.mode === 'all' && !keyword);
      const trends = widgets.gradeAnalysis(filtered, summary);
      trends.open = true;
      analysis.append(trends);
      if (args.mode !== 'usual') {
        const report = btn('导出学业分析 PDF',()=>saveGradePdf(filtered,summary));
        report.prepend(icon('download'));
        const block = el('details',{className:'marks-linked'},[node('summary','按学期查看绩点与课程')]);
        block.ontoggle = () => {
          if (block.open && block.childElementCount === 1) block.append(linkedGrades(groups,summary,!!keyword));
        };
        actions.append(report);
        analysis.append(block,advancedGrades(filtered,summary));
        simulations.append(widgets.gradeCenter(filtered,summary),scenarioPanel(filtered,summary));
        if(!keyword && args.mode==='all' && !state.mode && owner)actions.append(btn('加密归档各学期成绩',async()=>{
          if(layout.private||!confirm('将本次全部成绩按学期加密保存到本机？同学期旧版会被替换。'))return;
          try{
            const save=[...groups].map(([term,items])=>({term,rows:items.map(r=>
              [r.courseName,r.credit,mark(r),r.gpa].map(v=>String(v??'—')))}));
            await apiPost('/api/archive',{owner,save});notifyUI('已归档，可在偏好中按学期查看。');
          }catch(e){notifyUI(e.message);}
        }));
      }
      const sorted = [...groups.keys()].sort((a, b) => b.localeCompare(a, 'zh-CN', { numeric: true }));
      layoutView.groupTerms(sorted, groups, termList, args, summary, keyword, id => {
        terms.value = id;
        load();
        (controls.querySelector('.cselect-trigger') || terms).focus();
      });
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
      layoutView.busy(true);
      tip.textContent = '正在查询教务系统…';
      try {
        const [result, module] = await Promise.all([get('grades', args), feature('degree')]);
        if (seq !== fetchId || account !== owner) return;
        widgets = module.createGradeWidgets({prefs, gradeKey, mark, numeric, avg, el, node, inp, flex, label, btn, help, select, box, plot, save, notifyUI});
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
            if (goal.value || left.value) calculator.oninput();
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
          layoutView.busy(false);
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
${roomFinder}
`;
