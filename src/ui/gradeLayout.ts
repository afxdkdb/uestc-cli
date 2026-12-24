// The grade workspace is also opened from global search in a dialog.
// Service cards belong to the full page and keep their own on-demand queries.
export const gradeLayout = String.raw`
  function gradeWorkspace(controls, tip, calculator) {
    const page = main.closest('#view-grade');
    const heading = main.querySelector('h2');
    heading.prepend(icon('exam'));
    const degree = btn('学业规划中心', () => open('degree'), 'selected');
    const grad = btn('研究生教务', () => open('grad'));
    degree.prepend(icon('cap'));
    grad.append(icon('right'));
    const head = box('marks-head', heading, degree, grad);
    const totals = box('marks-totals');
    const tabs = el('div',{className:'marks-tabs', role:'group', 'aria-label':'成绩视图'});
    const actions = box('marks-actions');
    const tools = box('marks-filters',controls,box('marks-meta',tip,actions));
    const courses = box('marks-list');
    const analysis = box('marks-analysis');
    const simulations = box('marks-models');
    const forecast = box('marks-analysis',calculator,simulations);
    const work = box('marks-work desk-sensitive',totals,tabs,tools,courses,analysis,forecast);
    const privacy = box('marks-private',icon('privacy'),'隐私模式已隐藏成绩与学业信息');
    main.append(box('marks',head,privacy,work));
    const options = [
      ['scores','课程成绩','list',courses],
      ['analytics','成绩分析','layers',analysis],
      ['simulate','绩点模拟','sparkle',forecast],
    ];
    if (page) options.push(['services','教务服务','services',null]);
    let section = 'scores';
    const underline = el('i',{'aria-hidden':'true'});
    function show(key, animate = false) {
      const previous = section;
      section = key;
      work.dataset.section = section;
      const service = section === 'services';
      if (page) page.classList.toggle('marks-show-services',service);
      tools.hidden = service;
      for (const [i,[value,,,panel]] of options.entries()) {
        const selected = value === key;
        tabs.children[i].setAttribute('aria-pressed',String(selected));
        if (panel) panel.hidden = !selected;
        if (!selected) continue;
        underline.style.transform = 'translateX(' + i*100 + '%)';
        if (animate && panel && previous !== section && !reducedMotion()) {
          const side = i > options.findIndex(([k])=>k===previous) ? 1 : -1;
          panel.animate?.([{opacity:.2,transform:'translateX(' + 8*side + 'px)'},{opacity:1,transform:'none'}],
            {duration:220,easing:'cubic-bezier(.22,1,.36,1)'});
        }
      }
    }
    options.forEach(([key,title,glyph,panel],i) => {
      const target = panel ? 'grades-' + key : 'gradeServices';
      if (panel) panel.id = target;
      const button = el('button',{type:'button','aria-controls':target,'data-grade-view':key,
        onclick:()=>show(key,true)},[icon(glyph),title]);
      button.onkeydown = e => {
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
        e.preventDefault();
        const index = e.key === 'Home' ? 0 : e.key === 'End' ? options.length-1 :
          (i + options.length + (e.key === 'ArrowLeft' ? -1 : 1)) % options.length;
        tabs.children[index].focus({preventScroll:true});
        show(options[index][0],true);
      };
      tabs.append(button);
    });
    tabs.append(underline);
    show(section);
    function busy(loading) {
      if (!analysis.childElementCount && loading) analysis.append(help('正在加载成绩…'));
      if (!loading && !analysis.querySelector('details')) {
        analysis.replaceChildren(box('marks-no-results',icon('exam'),'暂无可分析的成绩'));
      }
    }

    function reset() {
      for (const area of [actions,totals,courses,analysis,simulations]) area.replaceChildren();
    }
    function summaryCards(summary, rows, termCount, unfiltered) {
      const total = summary.find(r=>r.isTotal);
      const data = unfiltered && total ? [
        ['在校平均绩点', total.gpa || '—', 'honors'],
        ['总学分', total.totalCredits || '—', 'credits'],
        ['课程门数', total.courseCount || rows.length, 'courses'],
        ['学期数', termCount, 'exam'],
      ] : [
        ['加权均分', avg(rows,mark,r=>r.credit), 'honors'],
        ['所选学分', rows.every(r=>numeric(r.credit)!==null) ?
          Number(rows.reduce((n,r)=>n+Number(r.credit),0).toFixed(2)) : '—','credits'],
        ['课程门数', rows.length,'courses'],
        ['已出分', rows.filter(r=>mark(r)).length + ' 门','exam'],
      ];
      const insights = [
        ['总 GPA', total?.gpa || '—'],
        ['所选绩点估算', avg(rows, r=>r.gpa, r=>r.credit)],
        ['平均分', avg(rows,mark)],
        ['加权平均分', avg(rows,mark,r=>r.credit)],
      ];
      const pair = ([label,value],cls) => box(cls,node('span',label),node('strong',value));
      data.forEach((v,i) => {
        const picture = $('art-'+v[2]).content.firstElementChild.cloneNode(true);
        totals.append(box('marks-stat',pair(v,'marks-base'),pair(insights[i],'marks-insight'),picture));
      });
    }
    function emptyView(empty) {
      if (section !== 'services') show('scores');
      courses.append(empty);
      busy(false);
    }
    function groupTerms(sorted, groups, termList, args, summary, keyword, onDetail) {
      const all = [];
      const toggle = btn('',()=>{
        const expand = all.some(x=>!x.open);
        for (const d of all) d.open = expand;
        sync();
      },'marks-all');
      function sync() {
        const expanded = all.every(d=>d.open);
        toggle.replaceChildren(icon('chevron'),expanded?'收起全部':'展开全部');
        toggle.setAttribute('aria-expanded',String(expanded));
      }
      for (const key of sorted) {
        const list = groups.get(key), title = termTitle(key);
        const term = termList.find(s=>termKey(s.label)===key);
        const totals = summary.find(s=>!s.isTotal && termKey(s.schoolYear + ' ' + s.semester)===key);
        const meta = [list.length+' 门'];
        if (totals && !keyword && args.mode !== 'usual') {
          if (totals.totalCredits) meta.push(totals.totalCredits+' 学分');
          if (totals.gpa) meta.push('平均绩点 '+totals.gpa);
        }
        const head = el('summary',{className:'grade-heading'},[icon('calendar'),node('strong',title),node('span',meta.join(' · '))]);
        if (args.mode === 'all' && term) {
          const details = btn('学期明细',ev=>{
            ev.preventDefault();
            onDetail(term.id);
          },'selected');
          details.setAttribute('aria-label',title+' 学期明细');
          details.append(icon('right'));
          head.append(details);
        }
        head.append(icon('chevron'));
        const termPanel = el('details',{},[head,gradeTable(title,list,args.mode)]);
        termPanel.open = !all.length || !!keyword;
        termPanel.ontoggle = sync;
        all.push(termPanel);
        courses.append(el('section',{className:'grade-term'},[termPanel]));
      }
      if (all.length>1) {
        sync();
        actions.append(toggle);
      }
    }
    return {work,actions,analysis,simulations,busy,reset,summaryCards,emptyView,groupTerms};
  }
`;
