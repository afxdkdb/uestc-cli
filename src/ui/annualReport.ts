export const annualReport = String.raw`
  function yearlySpending(knownDays,receipt) {
    // The matching illustration in the overview owns the original gradient.
    receipt.querySelector('linearGradient').id = 'annualReceipt';
    receipt.querySelector('[fill="url(#freceipt)"]').setAttribute('fill','url(#annualReceipt)');
    const latest = +nowDay.slice(0,4);
    const year = inp('number',latest,{min:2000,max:latest,step:1,'aria-label':'报告年份'});
    const prev = el('button',{type:'button','aria-label':'上一年'},[icon('left')]);
    const next = el('button',{type:'button','aria-label':'下一年'},[icon('right')]);
    const run = btn('生成年度报告',generate,'primary');
    run.prepend(icon('sparkle'));
    const result = box('annual-result');
    const status = el('div',{className:'annual-notice',role:'status'});
    const header = box('annual-heading',receipt,box('annual-title',node('h3','年度消费报告'),
      node('span','按月汇总校园卡已知支出')),box('annual-actions',
        box('annual-picker',prev,year,next),run));
    const section = box('annual',header,status,result);
    function syncYear() {
      prev.disabled = +year.value<=2000;
      next.disabled = +year.value>=latest;
      status.classList.remove('limited');
      status.replaceChildren();
      result.replaceChildren();
    }
    function step(delta) {
      const value = year.valueAsNumber;
      year.value = Math.max(2000,Math.min(latest,Number.isFinite(value)?value+delta:latest));
      syncYear();
      if (!reducedMotion()) year.animate?.([{transform:'translateY('+(delta*4)+'px)',opacity:.36},
        {transform:'none',opacity:1}],{duration:200,easing:'ease-out'});
    }
    year.oninput = syncYear;
    prev.onclick = ()=>step(-1);
    next.onclick = ()=>step(1);
    syncYear();

    async function generate() {
      status.classList.remove('limited');
      if (!/^\d{4}$/.test(year.value) || !year.validity.valid) {
        status.textContent = '请输入 2000 至 '+latest+' 之间的年份。';
        return;
      }
      const y = year.value, seq = fetchId, current = owner;
      const active = ()=>seq===fetchId && current===owner && section.isConnected;
      const daily = new Map();
      let partial = false;
      result.replaceChildren();
      run.disabled = prev.disabled = next.disabled = year.disabled = true;
      run.setAttribute('aria-busy','true');
      try {
        // Start with the most recent quarter. Some portals can only supply the latest transactions.
        for (let m=10;m>=1;m-=3) {
          const from = y+'-'+two(m)+'-01';
          if (from>nowDay) continue;
          const end = dayOf(new Date(Date.UTC(+y,m+2,0)));
          const to = end<nowDay ? end : nowDay;
          status.textContent = '正在查询 '+from+' 至 '+to;
          const response = await get('bills',{from,to});
          if (!active()) return;
          for (const b of billRows(response.bills)) {
            if (!b.expense || b.amt===null || examDate(b.date)!==b.date || b.date<from || b.date>to) continue;
            daily.set(b.date,(daily.get(b.date)||0)+b.amt);
          }
          if (response.recentOnly) {
            partial = true;
            // A recent-only page can truncate a day. Keep the larger known subtotal
            // for overlapping days, never add both copies of the same transactions.
            for (const [day,amount] of knownDays) {
              if (day.slice(0,4)===y && day<=nowDay && (!daily.has(day) || daily.get(day)<amount)) {
                daily.set(day,amount);
              }
            }
            break;
          }
        }
        const months = new Map();
        for (const [day,amount] of daily) {
          const key = +day.slice(5,7);
          months.set(key,(months.get(key)||0)+amount);
        }
        status.replaceChildren(icon(partial?'alert':'info'),node('span',partial
          ? '门户仅返回近期流水。重叠日期取较高的已知支出，未覆盖月份不计入合计。'
          : '仅统计已识别的支出，未取得记录的月份用「—」表示。'));
        status.classList.toggle('limited',partial);
        if (months.size) result.append(annualChart(y,months));
        else result.append(node('strong',y+' 年暂无可核实的支出记录'));
      } catch (e) {
        if (active()) status.textContent='年度报告未生成 · '+e.message;
      } finally {
        run.removeAttribute('aria-busy');
        run.disabled = year.disabled = false;
        prev.disabled = +year.value<=2000;
        next.disabled = +year.value>=latest;
      }
    }
    return section;
  }

  function annualChart(year, months) {
    const known = [...months.values()];
    const total = known.reduce((sum,n)=>sum+n,0);
    const max = Math.max(1,...known);
    const active = el('output',{'aria-live':'polite'});
    const summary = box('annual-totals',box('expense-amount',
      node('strong',billMoney(total)),node('span',year+' 年已知支出 · '+months.size+' 个月有记录')),active);
    const bars = el('div',{className:'annual-bars',role:'group','aria-label':year+' 年各月已知支出'});
    function highlight(m) {
      for (const [index,item] of [...bars.children].entries()) {
        if (months.has(index+1)) item.setAttribute('aria-pressed',String(index+1===m));
      }
      active.textContent = m+' 月 · '+billMoney(months.get(m));
    }
    for (let m=1;m<=12;m++) {
      const caption = node('span',m+'月');
      if (!months.has(m)) {
        bars.append(el('div',{className:'annual-blank',title:m+' 月未取得支出记录'},[node('span','—'),caption]));
        continue;
      }
      const fill = el('i');
      const amount = months.get(m);
      fill.style.height = Math.max(0,amount/max*100)+'%';
      const item = el('button',{type:'button','aria-label':m+' 月已知支出 '+billMoney(amount),
        onclick:()=>highlight(m)},[box('annual-track',fill),caption]);
      item.onfocus = ()=>highlight(m);
      item.onpointerenter = event=>{if (event.pointerType==='mouse') highlight(m);};
      bars.append(item);
    }
    highlight(Math.max(...months.keys()));
    return box('annual-chart',summary,bars);
  }
`;
