import { searchCatalog } from './searchCatalog.js';

export const globalSearch = String.raw`
  ${searchCatalog}

  function localMatches(query,catalog) {
    const groups = new Map();
    function add(kind,item) {
      if (!groups.has(kind)) groups.set(kind,[]);
      groups.get(kind).push(item);
    }
    const includes = (...values)=>match(values.join(' '),query);
    const seen = new Set();
    for (const term of books) for (const c of term.courses || []) {
      if (!includes(c.courseName,c.courseId,c.courseCode,c.teacher,c.room,term.key,termName(term))) continue;
      const identity = JSON.stringify([term.key,c.courseId,c.courseName,c.room,c.teacher,c.slots,c.weeks]);
      if (seen.has(identity)) continue;
      seen.add(identity);
      const {week} = findLesson(c,term);
      const note = [termName(term),'第 '+week+' 周',c.teacher,c.room,c.weeksText].filter(Boolean).join(' · ');
      add('课程',{title:c.courseName,note,glyph:'book',tone:'blue',go:()=>locateLesson(c,term)});
    }
    for (const r of gradeStatus) {
      if (!includes(r.courseName,r.courseCode)) continue;
      const note = '成绩 · '+r.semester+' · '+(layout.private?'已隐藏':mark(r));
      add('成绩',{title:r.courseName,note,glyph:'cap',tone:'purple',go:()=>open('grade',r.courseName)});
    }
    for (const e of planningRows()) {
      if (e.kind==='课程' && !match(e.date,query)) continue;
      if (!includes(e.name,e.place,e.teacher,e.date)) continue;
      const note = [e.kind,e.date,e.from,e.place].filter(Boolean).join(' · ');
      add('日程',{title:e.name,note,glyph:'calendar',tone:'gold',go:()=>{
        anchor = e.date;
        period = 'day';
        open('plan');
      }});
    }
    for (const n of state.notices) {
      if (!includes(n.title,bodies.get(n.key))) continue;
      add('通知',{title:n.title,note:sourceOf(n),glyph:'mail',tone:'green',go:()=>{
        modal.close();
        openNotice(n);
      }});
    }
    for (const room of prefs.rooms || []) {
      if (match(room,query)) add('收藏教室',{title:room,note:'查看空闲时段',glyph:'pin',tone:'blue',go:()=>open('room',room)});
    }
    for (const [kind,items] of [['工具',catalog.tools],['页面',catalog.pages],['友情链接',catalog.sites]]) {
      // Keep a title match ahead of entries that only mention the term in a hint.
      for (const item of items) if (match(item.title,query)) add(kind,item);
      for (const item of items) if (!match(item.title,query) && match(item.note,query)) add(kind,item);
    }
    return groups;
  }

  function searchResults(query,catalog,reset) {
    const groups = localMatches(query,catalog);
    const total = [...groups.values()].reduce((n,items)=>n+items.length,0);
    if (!total) {
      return box('finder-empty',icon('search'),node('strong','没有找到匹配内容'),
        node('span','试试更短的关键词，或点「查成绩」检索其他学期。'),btn('返回快捷入口',reset));
    }
    const filters = el('div',{className:'finder-filters',role:'group','aria-label':'筛选搜索结果'});
    const body = box('finder-groups');
    const status = el('small',{role:'status',className:'finder-count'});
    function filter(name) {
      for (const item of filters.children) item.setAttribute('aria-pressed',String(item.dataset.scope===name));
      for (const group of body.children) group.hidden = name!=='全部' && group.dataset.scope!==name;
      status.textContent = (name==='全部'?total:groups.get(name).length)+' 条结果';
    }
    const option = (name,count)=>el('button',{type:'button','data-scope':name,onclick:()=>filter(name)},[name,node('small',count)]);
    filters.append(option('全部',total));
    for (const [name,items] of groups) {
      filters.append(option(name,items.length));
      const list = box('finder-list');
      const more = btn('查看更多',()=>append(true),'finder-more');
      let offset = 0;
      function append(focus) {
        const next = items.slice(offset,offset+6).map(item=>searchItem(item,query));
        list.append(...next);
        offset+=next.length;
        more.hidden = offset===items.length;
        if (!more.hidden) more.textContent = '更多'+name+' · 还有 '+(items.length-offset)+' 条';
        if (focus) next[0]?.focus();
      }
      append(false);
      body.append(el('section',{'data-scope':name},[node('h3',name),list,more]));
    }
    filter('全部');
    return box('finder-results',box('finder-heading',filters,status),body);
  }

  panels.find = (initial='')=>{
    const q = inp('search','',{placeholder:main.clientWidth<480?'搜课程、成绩、通知…':'搜索课程、成绩、教师、考试、通知、日程或功能',
      'aria-label':'全局搜索',autocomplete:'off',spellcheck:'false'});
    const course = ()=>q.value.trim().replace(/^成绩[：:\s]+|的?成绩$/g,'').trim();
    const lookup = btn('查成绩',()=>open('grade',course()),'primary');
    lookup.title = '按课程名称、代码或课程序号查询全部学期';
    lookup.prepend(icon('cap'));
    const clear = el('button',{type:'button',className:'finder-clear','aria-label':'清空搜索',onclick:reset},[icon('close')]);
    const search = box('finder-input',icon('search'),q,clear,lookup);
    const hint = box('finder-keys',node('kbd','↑'),node('kbd','↓'),'选择',node('kbd','Enter'),'打开');
    const top = box('finder-head',box('finder-heading',main.querySelector('h2'),hint),search);
    const catalog = searchCatalog();
    const home = searchHome(catalog);
    const out = box('finder-content');
    const root = box('finder',top,out);
    main.append(root);
    function reset() {
      q.value = '';
      paint();
      q.focus();
    }
    function paint() {
      const query = q.value.trim();
      clear.hidden = !q.value;
      out.replaceChildren(query ? searchResults(query,catalog,reset) : home);
      main.scrollTop = 0;
    }
    root.onkeydown = event=>{
      if (event.isComposing) return;
      const key = event.key;
      if (key==='Escape' && q.value) {
        event.preventDefault();
        reset();
        return;
      }
      const active = event.target.closest('.finder-item');
      if (!active && event.target!==q) return;
      if (key==='Enter' && !active) {
        event.preventDefault();
        if (course()!==q.value.trim()) lookup.click();
        else if (q.value.trim()) out.querySelector('section:not([hidden]) .finder-item')?.click();
        return;
      }
      if (key!=='ArrowDown' && key!=='ArrowUp') return;
      event.preventDefault();
      const rows = [...out.querySelectorAll('.finder-item')].filter(item=>!item.closest('[hidden]'));
      const i = active ? rows.indexOf(active)+(key==='ArrowDown'?1:-1) : key==='ArrowDown'?0:rows.length-1;
      (rows[i] || q).focus();
    };
    q.value = initial;
    q.oninput = paint;
    paint();
    q.focus();
  };
`;
