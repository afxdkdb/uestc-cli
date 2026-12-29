import { degreeMerit } from './degreeMerit.js';
import { degreeRoute } from './degreeRoute.js';
import { degreeAdvisor } from './degreeAdvisor.js';
import { degreeCoursesView } from './degreeCoursesView.js';

export const degreeView = String.raw`
  ${degreeCoursesView}
  ${degreeAdvisor}
  ${degreeRoute}
  ${degreeMerit}

  const creditDiff = (need, have) => need == null || have == null ? null :
    Math.max(0, Number((need - have).toFixed(5)));

  function degreeOverview(earned, required, gap) {
    const percent = required > 0 && earned != null ? Math.min(100, 100 * earned / required) : null;
    const ring = box('degree-ring');
    ring.setAttribute('aria-hidden', 'true');
    const label = percent == null ? '—' : percent.toFixed(1).replace(/\.0$/, '') + '%';
    ring.append(node('b', label), node('span', '学分进度'));
    const dial = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    dial.setAttribute('viewBox','0 0 100 100');
    for (const part of ['track','value']) {
      const circle = document.createElementNS(dial.namespaceURI,'circle');
      for (const [k,v] of Object.entries({cx:50,cy:50,r:44,pathLength:100,class:part}))
        circle.setAttribute(k, String(v));
      if (part === 'value') {
        if (!percent) continue;
        circle.setAttribute('stroke-dashoffset', String(100 - percent));
      }
      dial.append(circle);
    }
    ring.append(dial);
    const figures = box('degree-figures');
    for (const [key, value] of [['已认定学分',earned],['毕业要求',required],['剩余学分',gap]]) {
      figures.append(box('degree-figure', node('span',key),node('strong',value ?? '待核对')));
    }
    const banner = box('degree-overview',ring,figures,$('degreeArt').content.cloneNode(true));
    banner.setAttribute('role','group');
    banner.setAttribute('aria-label',percent == null ? '学分进度待核对' : '学分进度 ' + label);
    return banner;
  }

  function degreeGoal(module, summary, earned, gap) {
    const field = (name, value, max) => {
      const input = inp('number',value ?? '', {min:0,max,step:'any','aria-label':name,
        inputmode:'decimal',placeholder: name === '目标绩点' ? '输入目标' : '待填写'});
      input.oninput = calc;
      return input;
    };
    const gpa = field('现有绩点',numeric(summary.gpa),10), done = field('计绩学分',earned,800);
    const target = field('目标绩点',prefs.gpaGoal,10), left = field('剩余计绩学分',gap,800);
    const result = node('strong', '', 'degree-result');
    const hint = node('span');
    const forecast = box('degree-forecast',box('',icon('sparkle'),'剩余课程所需平均绩点'),result,hint);
    forecast.setAttribute('role','status');
    forecast.setAttribute('aria-atomic','true');
    const commit = btn('保存目标', () => {
      if (commit.disabled) return;
      const previous = prefs.gpaGoal;
      prefs.gpaGoal = Number(target.value);
      if (save()) calc();
      else if (owner) prefs.gpaGoal = previous;
    },'primary degree-save');
    commit.setAttribute('aria-live','polite');
    const fields = [gpa,done,left,target];
    function calc() {
      const valid = (input) => input.value !== '' && input.validity.valid;
      const saved = !!owner && valid(target) && Number(target.value) === prefs.gpaGoal;
      commit.disabled = !valid(target) || saved;
      commit.replaceChildren(...(saved ? [icon('check'),'已保存'] : ['保存目标']));
      const value = fields.every(valid) ? module.targetGpa(+gpa.value,+done.value,+target.value,+left.value) : null;
      const bad = fields.find(f => !f.validity.valid);
      const missing = fields.find(f => !valid(f));
      const message = bad ? bad.getAttribute('aria-label') + '应在 0 到 ' + bad.max + ' 之间' :
        valid(left) && +left.value === 0 ? '剩余计绩学分需大于零' :
        missing ? '填写' + missing.getAttribute('aria-label') + '后自动计算' :
        '请核对本专业的绩点上限';
      const text = value == null ? '—' : value.toFixed(3);
      if (text !== result.textContent) {
        result.textContent = text;
        if (value != null && !reducedMotion()) result.animate?.(
          [{transform:'translateY(4px)',opacity:.6},{transform:'translateY(0)',opacity:1}],{duration:220});
      }
      hint.textContent = message;
      forecast.classList.toggle('has-value', value != null);
    }
    target.onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) commit.click();
    };
    calc();
    const fieldsBox = box('degree-fields',...fields.map(f => label(f.getAttribute('aria-label'),f)),commit);
    const heading = node('h3','目标绩点反推','degree-headline');
    heading.prepend(icon('sliders'));
    const note = node('small','初值来自培养方案。若有免修或重修，可调整计绩学分。');
    const element = box('degree-goal', box('degree-editor',heading,fieldsBox,note), forecast);
    const snapshot = () => {
      if (!target.value || !target.validity.valid) return '';
      const text = '目标绩点 '+Number(target.value)+'。';
      if (result.textContent === '—') return text;
      return text+'按现有绩点 '+Number(gpa.value)+'、已计绩 '+Number(done.value)+' 学分估算，剩余 '+
        Number(left.value)+' 计绩学分需平均达到 '+result.textContent+'，请核对上限。';
    };
    return {element,snapshot};
  }

  function degreeModules(groups) {
    const root = box('degree-modules');
    if (!groups.length) {
      root.append(box('degree-blank',icon('layers'),'学校暂未返回分组要求，可切换到未修清单查看逐门记录。'));
      return root;
    }
    const search = inp('search','',{'aria-label':'搜索培养模块',placeholder:'搜索模块'});
    const count = node('small');
    count.setAttribute('role','status');
    const list = box('degree-module-list');
    const empty = box('degree-blank',icon('search'),node('span'));
    let onlyGaps = false;
    const rows = groups.map(item => {
      const need = numeric(item.requiredCredits), have = numeric(item.earnedCredits);
      const gap = creditDiff(need,have);
      const pct = need > 0 && have != null ? 100 * have / need : null;
      const note = String(item.gapNote || '').trim();
      const missing = gap > 0 || /缺\s*[0-9.]*[1-9]|未满足|未通过|未达标|^否$/.test(note);
      const verified = !missing && /^(是|通过|已通过|已满足|达标|合格|√)$/.test(note);
      const title = String(item.title || '未命名模块');
      const prefix = title.match(/^(?:[（(][一二三四五六七八九十百\d]+[）)]|[一二三四五六七八九十百]+[、.．\s]+|\d+(?:[.．]\d+)*(?:[、.．\s]+|(?=[\u4e00-\u9fff]|$)))/)?.[0];
      const code = prefix?.replace(/[\s、.．]+$/, '');
      const depth = /^\d/.test(code || '') ? code.split(/[.．]/).length : 0;
      const name = title.slice(prefix?.length || 0).trim() || title;
      const rule = name.match(/[（(]所有子项均应满足要求[）)]$/)?.[0];
      const copy = box('degree-module-copy',node('strong',rule ? name.slice(0,-rule.length).trim() : name));
      if (rule) copy.append(node('small',rule.slice(1,-1)));
      const badge = box('degree-module-id', code || icon('book'));
      if (depth) badge.dataset.level = String(depth);
      else if (code) badge.dataset.level = /^[（(]/.test(code) ? 'section' : 'group';
      const amount = box('degree-amount',node('b',have ?? '—'),' / ' + (need ?? '—') + ' 学分');
      const track = box('degree-track');
      if (pct != null) {
        const fill = node('i');
        fill.style.width = Math.min(100,pct) + '%';
        track.append(fill);
        track.setAttribute('role','progressbar');
        track.setAttribute('aria-label',title);
        track.setAttribute('aria-valuenow',String(Math.min(100,Number(pct.toFixed(1)))));
      }
      const meter = box('degree-meter',box('',amount,node('b',pct == null ? '—' : pct.toFixed(1) + '%')),track);
      const fallback = gap > 0 ? '缺 ' + gap + ' 学分' : pct >= 100 ? '学分已足' : '待核对';
      const stateText = verified ? '已满足' : note === '否' && !gap ? '未满足' :
        note && !/^(是|否|通过|已通过|已满足|达标|合格|√)$/.test(note) ? note : fallback;
      const badgeState = box('degree-state',icon(verified ? 'check' : missing ? 'alert' : 'info'),stateText);
      const row = box('degree-module',badge,copy,meter,badgeState);
      row.dataset.tone = verified ? 'done' : missing ? 'gap' : 'unknown';
      if (badge.dataset.level === 'group') row.classList.add('major');
      if (depth > 1) row.classList.add('minor');
      list.append(row);
      return { title, row, missing };
    });
    const gapButton = btn('只看缺口', () => {
      onlyGaps = !onlyGaps;
      filter();
    }, 'degree-gap');
    gapButton.prepend(icon('check'));
    function filter() {
      let shown = 0;
      for (const item of rows) {
        item.row.hidden = (onlyGaps && !item.missing) || !match(item.title,search.value);
        if (!item.row.hidden) shown++;
      }
      gapButton.setAttribute('aria-pressed',String(onlyGaps));
      count.textContent = shown === rows.length ? '共 ' + shown + ' 项' : shown + ' / ' + rows.length + ' 项';
      empty.hidden = shown > 0;
      empty.querySelector('span').textContent = search.value ? '没有匹配的模块' : '当前记录未显示明确的学分或课程缺口';
    }
    search.oninput = filter;
    root.append(box('degree-module-tools',count,gapButton,box('degree-search',icon('search'),search)),list,empty);
    filter();
    return root;
  }

  function degreeBreakdown(module, groups, courses) {
    const modules = degreeModules(groups);
    const missing = degreeCourses(module, courses);
    const views = [
      ['各模块完成度','layers',modules],
      ['未修清单','tasks',missing],
    ];
    const toggle = box('switch degree-switch');
    const bar = box('degree-bar',toggle);
    const tools = modules.querySelector('.degree-module-tools');
    if (tools) bar.append(tools);
    const detail = box('degree-detail',bar,modules,missing);
    toggle.setAttribute('role','group');
    toggle.setAttribute('aria-label','培养方案明细');
    const buttons = views.map(([name,symbol,panel],i) => {
      const b = btn(name,() => {
        const stuck = detail.getBoundingClientRect().top < main.getBoundingClientRect().top;
        show(i);
        if (stuck) detail.scrollIntoView({block:'start'});
      });
      b.prepend(icon(symbol));
      b.className = '';
      panel.id = 'degree-view-' + i;
      b.setAttribute('aria-controls',panel.id);
      return b;
    });
    function show(index) {
      if (tools) tools.hidden = index !== 0;
      buttons.forEach((b,i) => {
        b.setAttribute('aria-pressed',String(index === i));
        views[i][2].hidden = i !== index;
      });
    }
    toggle.append(...buttons);
    show(0);
    return detail;
  }

  panels.degree = async () => {
    const seq = fetchId, account = owner;
    const prompt = help('正在读取培养方案…');
    prompt.classList.add('degree-loading');
    prompt.setAttribute('role','status');
    prompt.prepend(icon('refresh'));
    main.append(prompt);
    try {
      const [data, module] = await Promise.all([get('plan'), feature('degree')]);
      if (seq !== fetchId || account !== owner || !prompt.isConnected) return;
      const {summary: s, groups, courses} = data;
      if (!s || !Array.isArray(courses) || !Array.isArray(groups)) throw Error('学校暂未提供可识别的培养方案。');
      const required = numeric(s.requiredCredits), earned = numeric(s.earnedCredits);
      const gap = creditDiff(required,earned);
      const status = s.auditResult || '待核对';
      const passed = /^(已通过|通过|合格)$/.test(status);
      const audit = box('degree-audit desk-sensitive',icon(passed ? 'check' : 'info'),'审核状态',node('b',status));
      if (passed) audit.classList.add('passed');
      const header = main.querySelector('h2');
      const privateNote = box('degree-private',icon('privacy'),'隐私模式已隐藏学业数据');
      const goal = degreeGoal(module,s,earned,gap);
      const breakdown = degreeBreakdown(module,groups,courses);
      const section = box('degree-info desk-sensitive',
        degreeOverview(earned,required,gap),
        flex(btn('毕业路径推演',()=>open('pathway',data),'primary'),btn('课程知识库',()=>open('knowledge'))),
        goal.element,degreeMerit(module,s),
        degreeAdvisor(module,courses,groups,earned,required,goal,breakdown),
        breakdown);
      const heading = box('degree-title',header);
      if (s.auditTime) heading.append(node('small','审核时间 ' + s.auditTime,'desk-sensitive'));
      heading.append(audit);
      prompt.replaceWith(heading,privateNote,section);
      requestAnimationFrame(syncAllLeafGroups);
    } catch(e) {
      if (seq !== fetchId || account !== owner) return;
      prompt.classList.remove('degree-loading');
      prompt.textContent = e.message;
      academicHelp(prompt,e);
      prompt.append(btn('重新读取',()=>open('degree')));
    }
  };
`;
