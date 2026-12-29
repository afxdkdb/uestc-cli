export const billCharts = String.raw`
  const billMoney = cents => '¥' + (cents / 100).toFixed(2);
  const billHeading = (glyph, title, ...actions) =>
    box('bill-heading', el('h3',{},[icon(glyph),title]), ...actions);

  // Pass predicates for the exact rows used by each visualization, including custom categories.
  function billLedger(rows, download) {
    const search = inp('search','',{'aria-label':'搜索交易记录',placeholder:'搜索商户、摘要、日期或分类'});
    const kind = select([['all','全部交易'],['expense','支出'],['incoming','入账 / 退款'],['other','未识别']],'all','交易方向');
    const summary = el('span',{'aria-live':'polite'});
    const list = box('bill-rows');
    const clear = btn('清除筛选',()=>apply());
    const scope = box('bill-scope');
    const title = billHeading('list','交易记录',download);
    const toolbar = box('bill-search',box('bill-text',icon('search'),search),kind);
    const panel = box('bill-panel bill-ledger',title,toolbar,box('bill-caption',scope,summary,clear),list);
    const labelOf = r => r.expense ? r.cat : r.incoming ? '入账 / 退款' : '未分类';
    const description = r => r.desc || Object.values(r.record).join(' · ') || '商户未注明';
    const ordered = [...rows].sort((a,b)=>b.date.localeCompare(a.date));
    let match, page = 0;
    const size = 12;
    function apply(name, condition) {
      match = condition;
      scope.textContent = name || '';
      search.value = '';
      kind.value = 'all';
      kind.dispatchEvent(new Event('change',{bubbles:true}));
    }
    function render() {
      const kw = search.value.trim().toLowerCase();
      const filtered = ordered.filter(r=>
        (!match || match(r)) &&
        (kind.value==='all' || (kind.value==='other' ? !r.incoming && !r.expense : r[kind.value])) &&
        (!kw || [r.date,description(r),r.type,labelOf(r)].join(' ').toLowerCase().includes(kw)));
      const known = filtered.filter(r=>r.expense && r.amt !== null);
      summary.textContent = filtered.length+' 笔'+(known.length?' · 已知支出 '+billMoney(known.reduce((v,r)=>v+r.amt,0)):'');
      clear.hidden = !match && !kw && kind.value==='all';
      if (!filtered.length) {
        list.replaceChildren(box('bill-zero',icon('search'),'没有符合条件的交易'));
        return;
      }
      const body = el('tbody');
      const head = el('thead',{},[el('tr',{},['日期','商户或摘要','交易类型','分类','金额（元）'].map(t=>node('th',t)))]);
      for (const r of filtered.slice(page*size,(page+1)*size)) {
        const cls = r.expense ? 'out' : r.incoming ? 'in' : 'unknown';
        const sign = r.amt && r.incoming ? '+' : r.amt && r.expense ? '−' : '';
        body.append(el('tr',{className:'bill-'+cls},[
          node('td',r.date||'日期未知'),node('td',description(r)),node('td',r.type||'—'),
          el('td',{},[node('span',labelOf(r))]),node('td',r.amt===null?'—':sign+(r.amt/100).toFixed(2))
        ]));
      }
      list.replaceChildren(el('table',{className:'bill-table','aria-label':'校园卡交易记录'},[head,body]));
      const pages = Math.ceil(filtered.length/size);
      if (pages > 1) {
        const turn = delta => {
          page += delta;
          render();
          search.focus({preventScroll:true});
          toolbar.scrollIntoView({block:'nearest'});
        };
        const prev = btn('上一页',()=>turn(-1)), next = btn('下一页',()=>turn(1));
        prev.disabled = page===0;
        next.disabled = page===pages-1;
        list.append(box('bill-pages',prev,node('span',(page+1)+' / '+pages),next));
      }
    }
    search.oninput = kind.onchange = () => { page=0; render(); };
    download.title = '导出整个查询区间的流水，不受当前筛选影响';
    render();
    return {panel,apply};
  }

  function billCategories(cats, drill) {
    const list = box('bill-key');
    const entries = Object.entries(cats).sort((a,b)=>b[1]-a[1]);
    const total = entries.reduce((n,[,v])=>n+v,0);
    const block = box('bill-panel',billHeading('layers','分项支出'));
    if (!total) {
      block.append(box('bill-zero',icon('card'),'暂无可分类的支出'));
      return block;
    }
    const palette = ['#7968ec','#53bfa8','#6dacfa','#ffbd5c','#e783a4','#7990bf'];
    const readout = node('strong',billMoney(total));
    const caption = node('small','已知支出');
    const ring = box('bill-ring',box('',caption,readout));
    const svgNS = 'http://www.w3.org/2000/svg';
    const chart = document.createElementNS(svgNS,'svg');
    chart.setAttribute('viewBox','0 0 100 100');
    chart.setAttribute('aria-hidden','true');
    ring.prepend(chart);
    let sum = 0;
    for (const [i,[category,cents]] of entries.entries()) {
      const color = palette[i%palette.length];
      const start = sum/total*100;
      sum += cents;
      const slice = document.createElementNS(svgNS,'circle');
      for (const [attr,value] of Object.entries({
        cx:50,cy:50,r:42,pathLength:100,stroke:color,'stroke-dashoffset':-start,
        'stroke-dasharray':(cents/total*100)+' 100',transform:'rotate(-90 50 50)'
      })) slice.setAttribute(attr,String(value));
      chart.append(slice);
      const row = btn('',()=>drill(category,r=>r.expense && r.amt!==null && r.cat===category),'bill-key-row');
      row.style.setProperty('--slice',color);
      const percent = (cents*100/total).toFixed(1)+'%';
      row.append(node('span',category),node('small',percent),node('b',billMoney(cents)),icon('right'));
      row.onmouseenter = row.onfocus = slice.onmouseenter = ()=>{
        caption.textContent=category;
        readout.textContent=percent;
        slice.classList.add('active');
      };
      row.onmouseleave = row.onblur = slice.onmouseleave = ()=>{
        caption.textContent='已知支出';
        readout.textContent=billMoney(total);
        slice.classList.remove('active');
      };
      slice.onclick = ()=>row.click();
      list.append(row);
    }
    block.append(box('bill-breakdown',ring,list));
    return block;
  }

  function billCalendar(range, days, drill) {
    const months = new Map();
    const max = Math.max(1,...Object.values(days));
    for (let day=range.from;day<=range.to;day=dayShift(day,1)) {
      const key = day.slice(0,7);
      if (!months.has(key)) months.set(key,[]);
      months.get(key).push(day);
      if (day===range.to) break;
    }
    const groups = [...months.values()];
    let index = groups.length-1;
    const grid = box('heat');
    const month = el('strong',{'aria-live':'polite'});
    const arrow = (title,step) => el('button',{type:'button','aria-label':title,
      onclick:()=>{index+=step;draw();}},[icon(step<0?'left':'right')]);
    const prev = arrow('上一个消费月份',-1), next = arrow('下一个消费月份',1);
    const nav = box('bill-month',prev,month,next);
    const legend = box('bill-legend','少',...Array.from({length:4},()=>el('i')),'多');
    function draw() {
      const group = groups[index];
      const first = group[0];
      month.textContent = first.slice(0,4)+' 年 '+Number(first.slice(5,7))+' 月';
      prev.disabled = !index;
      next.disabled = index===groups.length-1;
      grid.replaceChildren(...Array.from('一二三四五六日',name=>node('small',name)));
      for (let j=0;j<weekDay(first);j++) grid.append(el('span'));
      for (const day of group) {
        const value = days[day];
        const info = day+(value===undefined?' · 无已识别支出':' · 已知支出 '+billMoney(value));
        const cell = btn(String(Number(day.slice(8))),()=>drill(day,r=>r.date===day),'heat-'+Math.ceil((value||0)*4/max));
        cell.title = info;
        cell.setAttribute('aria-label',info);
        if(day===nowDay) cell.setAttribute('aria-current','date');
        grid.append(cell);
      }
    }
    draw();
    return box('bill-panel bill-calendar',billHeading('calendar','消费日历',nav),grid,
      box('bill-caption','选择日期查看流水',legend));
  }

  function frequentShops(spent, drill) {
    const visits = new Map();
    for (const r of spent) {
      const key = r.desc || '商户未注明';
      const item = visits.get(key) || {times:0,total:0};
      item.times++;
      item.total+=r.amt;
      visits.set(key,item);
    }
    const list = box('bill-shops');
    const order=select([['visits','按消费次数排序'],['amount','按已知支出排序']],'visits','商户排名方式');
    order.onchange=()=>{
      list.replaceChildren();
      for (const [i,[name,item]] of [...visits].sort(([,a],[,b])=>order.value==='amount'?b.total-a.total||b.times-a.times:b.times-a.times||b.total-a.total).slice(0,10).entries()) {
        const row = btn('',()=>drill(name,r=>r.expense && r.amt!==null && (r.desc||'商户未注明')===name),'bill-shop');
        row.append(node('i',two(i+1)),node('span',name),node('small',item.times+' 次'),node('b',billMoney(item.total)),icon('right'));
        list.append(row);
      }
      if (!visits.size) list.append(box('bill-zero',icon('list'),'暂无已识别的消费商户'));
    };
    order.onchange();
    return box('bill-panel',billHeading('pin','常去商户',order),list);

  }
`;
