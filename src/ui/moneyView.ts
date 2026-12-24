export const moneyView = String.raw`
  function monthComplete(range) {
    const start = nowDay.slice(0,7) + '-01';
    return !range.recentOnly && range.from <= start && range.to >= nowDay && !bills.some(r =>
      !examDate(r.date) || r.date >= start && r.date <= nowDay && (r.amt === null || !r.expense && !r.incoming)
    );
  }
  function monthlyOutlook(rows, range) {
    const start = nowDay.slice(0,7) + '-01';
    const day = +nowDay.slice(-2);
    const length = new Date(Date.UTC(+nowDay.slice(0,4), +nowDay.slice(5,7), 0)).getUTCDate();
    const out = box('bill-panel bill-forecast');
    const spending = rows.filter(r => r.date >= start && r.date <= nowDay);
    const valid = monthComplete(range) && day >= 3 && spending.length;
    const total = spending.reduce((n,r)=>n+r.amt,0) / 100;
    const future = total / day * (length - day);
    const cash = state.brief.ecard?.balanceCny;
    const live = Number.isFinite(cash) && stamps.card && !pendingModules.has('card') && !moduleErrors.has('card') &&
      !__uestcClient.isSessionInactive(state.health) && dayOf(new Date(stamps.card+28800000)) === nowDay;
    const forecast = x => x >= 0 ? '¥' + x.toFixed(2) : '预计缺 ¥' + (-x).toFixed(2);
    out.append(billHeading('sparkle','月底预计结余'));
    if (valid) {
      out.append(stats([
        ['本月预计总支出', '¥' + (total + future).toFixed(2)],
        ['月预算结余', prefs.budget ? forecast(prefs.budget - total - future) : '未设预算'],
        ['一卡通月底余额', live ? forecast(cash - future) : '需刷新余额']
      ]),help('按本月至今已识别的一卡通日均支出估算，不含未来充值、退款及其他支付渠道。'));
    } else {
      out.append(help('需要覆盖本月 1 日至今天、至少 3 天且可识别的消费流水。近期或缺失记录不推算余额。'));
    }
    const values = rows.map(r=>r.amt).sort((a,b)=>a-b);
    const midpoint = Math.floor(values.length/2);
    const median = !values.length ? 0 : values.length % 2 ? values[midpoint] : (values[midpoint]+values[midpoint-1])/2;
    const unusual = values.length >= 5 ? rows.filter(r=> r.amt >= 5000 && r.amt > 3*median) : [];
    if (unusual.length) {
      out.append(line('有 ' + unusual.length + ' 笔较大支出','单笔不少于 50 元，且超过所选区间中位数的 3 倍。请核对流水。'));
      for (const r of unusual.slice(0,8)) out.append(line(r.desc || '商户未注明',r.date + ' · ¥' + (r.amt/100).toFixed(2)));
    }
    return out;
  }
  function periodTrend(entries, title, label, note, scale = 1, drill) {
    const unit = select([['date','按日'],['week','按周'],['month','按月']],'date',label);
    const body = box('bill-plot');
    const panel = box('bill-panel bill-trend',billHeading(drill?'history':'bolt',title,unit),body);
    const samples = [...entries];
    function draw() {
      const sums = new Map();
      const group = unit.value;
      const key = date => group==='week' ? dayShift(date,-weekDay(date)) : group==='month' ? date.slice(0,7) : date;
      for (const [date,amount] of samples) {
        sums.set(key(date),(sums.get(key(date))||0)+amount);
      }
      const rows = [...sums].sort(([a],[b])=>a.localeCompare(b));
      if (!rows.length) {
        body.replaceChildren(box('bill-zero',icon('history'),'暂无可汇总的记录'));
        return;
      }
      const max = Math.max(.01,...sums.values());
      const suffix = drill ? ' 元' : ' 度';
      const format = amount => (amount/scale).toFixed(2);
      const columns = box('bill-columns');
      const selected = el('span',{'aria-live':'polite'});
      const total = [...sums.values()].reduce((a,b)=>a+b,0);
      const reset = () => {selected.textContent='区间合计 '+format(total)+suffix;};
      reset();
      const size = 7;
      const pages = Math.ceil(rows.length/size);
      let page = pages-1;
      const count = node('small','');
      const direction = (step,name) => el('button',{type:'button','aria-label':name,onclick:()=>{
        page += step;
        display();
      }},[icon(step<0?'left':'right')]);
      const prev = direction(-1,'上一组'+title), next = direction(1,'下一组'+title);
      function display() {
        prev.disabled = page===0;
        next.disabled = page===pages-1;
        count.textContent = (page+1)+' / '+pages;
        columns.replaceChildren();
        reset();
        const end = rows.length-(pages-1-page)*size;
        for (const [i,[date,amount]] of rows.slice(Math.max(end-size,0),end).entries()) {
          const period = date + (group==='week'?' 起的一周':'');
          const text = period+' · '+format(amount)+suffix;
          const bar = el('button',{type:'button','aria-label':text+(drill?'，查看明细':''),
            className:'bill-bar',onclick:()=>{
              if (drill) drill(period,r=>key(r.date)===date);
              else selected.textContent=text;
            }},[box('bill-track',el('i',{},[node('small',String(+(amount/scale).toFixed(2)))])),
              node('span',date.slice(group==='month'?2:5))]);
          bar.style.setProperty('--ratio',amount/max*100+'%');
          if (format(amount).length>6) bar.style.flexBasis=(format(amount).length*7+5)+'px';
          bar.style.setProperty('--delay',Math.min(i,10)*24+'ms');
          bar.onmouseenter = bar.onfocus = () => {selected.textContent=text;};
          bar.onmouseleave = bar.onblur = reset;
          columns.append(bar);
        }
      }
      display();
      const hint = pages>1 ? box('bill-month',prev,count,next) : node('small',drill?'点选柱条查看明细':'仅含有效采样');
      body.replaceChildren(box('bill-caption',selected,hint),
        columns,help((group==='week'?'周一为起始日。':'')+note));
    }
    unit.onchange = draw;
    draw();
    return panel;
  }
  function recommendedTopup(latest,avg) {
    const limit = prefs.lowPower ?? 10;
    if (!latest || !avg || !Number.isFinite(latest.remainingEnergy) || !Number.isFinite(latest.ts) ||
        Date.now() - latest.ts > 36*3600000 || latest.ts > Date.now()+60000)
      return help('需要近 36 小时内的电量读数和至少 24 小时有效用电记录，才能建议充值日期。');
    const at = latest.ts + Math.max(0,latest.remainingEnergy-limit)/avg*86400000;
    if (!Number.isFinite(at) || at-Date.now() > 365*86400000) return help('采样不足以估算近期充值时间。');
    const day = dayOf(new Date(at+28800000));
    return line('建议充值时间', (day <= nowDay ? '今天请核对电量' : day+' 前') +
      ' · 按日均 ' + avg.toFixed(2) + ' 度、预留 ' + limit + ' 度估算');
  }
`;
