export const spending = String.raw`
  function billRows(rows) {
    return rows.map((record) => {
      const field = (pattern) => String(Object.entries(record).find(([key]) => pattern.test(key))?.[1] ?? '');
      const desc = field(/商户|商家|交易地点|交易设备|消费地点|摘要|交易内容|交易名称|终端/);
      const type = field(/交易类型|收支|业务类型|交易方式|交易类别/);
      const date = (field(/日期/) || field(/交易时间|发生时间|消费时间|时间/))
        .replace(/[./]/g, '-')
        .replace(/^(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')
        .slice(0, 10);
      const raw = field(/交易金额|消费金额|支出金额|^金额$|^支出$/).replace(/[¥￥元,\s]/g, '');
      const text = type + ' ' + desc;
      const amt = /^[+-]?\d+(\.\d{1,2})?$/.test(raw) ? Math.round(Math.abs(Number(raw)) * 100) : null;
      const incoming = /充值|转入|退款|收入|补助|冲正|撤销|退费/.test(text);
      const expense =
        !incoming &&
        (/消费|支出|扣款|支付|购物|缴费/.test(text) ||
          raw.startsWith('-') ||
          Object.keys(record).some((k) => /消费金额|支出/.test(k)));
      const cat = /食堂|餐|饭|饮|咖啡|面包|美食/.test(text)
        ? '餐饮'
        : /超市|商店|便利/.test(text)
          ? '购物'
          : /车|公交|交通/.test(text)
            ? '交通'
            : /水|电费|浴|洗衣/.test(text)
              ? '生活'
              : /打印|图书|复印/.test(text)
                ? '学习'
                : '其他';
      const time=field(/交易时间|发生时间|消费时间|时间/).match(/(?:^|[ T])((?:[01]?\d|2[0-3]):[0-5]\d)/)?.[1];
      return { desc, type, date, time, amt, expense, incoming, autoCat: cat, cat: prefs.merchantRules?.['m:' + desc] || cat, record };
    });
  }
  panels.bill = () => {
    const month = nowDay.slice(0,7)+'-01', week = dayShift(nowDay,-weekDay(nowDay));
    const from = inp('date',week<month?week:month,{'aria-label':'起始日期'}),
      to = inp('date',nowDay,{'aria-label':'结束日期'}),
      limit = inp('number',prefs.budget || '',{min:0,step:1,placeholder:'不限'});
    const tabs = el('div',{className:'bill-tabs',role:'group','aria-label':'消费视图'});
    const indicator = el('i',{'aria-hidden':'true'});
    const overview = box('bill-grid'), ledger = box('bill-grid'), reports = box('bill-grid'), energy = box('bill-grid');
    const totals = box('bill-totals'), query = box('bill-query');
    const status = el('div',{role:'status',className:'bill-status'});
    const note = box('bill-note');
    const pocket=box('bill-grid');
    const forecasts = box('bill-grid'), details = box('bill-grid');
    const wallet = box('bill-grid desk-sensitive',tabs,query,status,note,totals,overview,ledger,reports,energy);
    const views = [
      ['overview','消费概览','home',overview],['ledger','交易明细','list',ledger],
      ['report','预算与报告','sheet',reports],['power','宿舍用电','bolt',energy]
    ];
    let current = 0, range;
    function show(index) {
      const previous = current;
      current = index;
      query.hidden = status.hidden = note.hidden = index===3;
      totals.hidden = index===3 || index===1;
      indicator.style.transform='translateX('+(100*index)+'%)';
      for (const [i,[,,,panel]] of views.entries()) {
        panel.hidden = i!==index;
        tabs.children[i].setAttribute('aria-pressed',String(i===index));
      }
      if (previous!==index && !reducedMotion()) {
        views[index][3].animate?.([{opacity:.2,transform:'translateX('+(previous<index?9:-9)+'px)'},{opacity:1,transform:'none'}],
          {duration:260,easing:'cubic-bezier(.22,1,.36,1)'});
      }
    }
    views.forEach(([key,name,glyph,panel],index)=>{
      panel.id = 'bill-'+key;
      const tab = el('button',{type:'button','data-bill-view':key,'aria-controls':panel.id,onclick:()=>show(index)},[icon(glyph),name]);
      tab.onkeydown = e=>{
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
        e.preventDefault();
        const i = e.key==='Home'?0:e.key==='End'?views.length-1:
          (index+views.length+(e.key==='ArrowLeft'?-1:1))%views.length;
        tabs.children[i].focus();
        show(i);
      };
      tabs.append(tab);
    });
    tabs.append(indicator);
    const presets = box('bill-presets');
    const last = dayShift(month,-1);
    const periods = [['近 7 天',dayShift(nowDay,-6),nowDay],['本月',month,nowDay],['上月',last.slice(0,7)+'-01',last]];
    const sync = () => {
      periods.forEach(([,a,b],i)=>presets.children[i].setAttribute('aria-pressed',String(from.value===a && to.value===b)));
      const stale = range && (range.from!==from.value || range.to!==to.value);
      status.textContent = stale ? '日期已更改，点击「查询流水」更新结果。' : '';
      status.classList.remove('desk-error');
    };
    from.oninput = to.oninput = sync;
    for (const [label,a,b] of periods) presets.append(btn(label,()=>{from.value=a;to.value=b;sync();}));
    sync();
    const picker = box('bill-picker',from,icon('arrow'),to);
    const load = btn('查询流水',async()=>{
      const args = {from:from.value,to:to.value};
      const fail = text => {
        status.classList.add('desk-error');
        status.textContent = text+(range?' · 保留上次成功结果 '+range.from+' 至 '+range.to:'');
      };
      if (!args.from || !args.to || args.from.length!==10 || args.to.length!==10) return fail('请填写有效的起止日期');
      if (args.from>args.to) return fail('起始日期不能晚于结束日期');
      if (Date.parse(args.to)-Date.parse(args.from)>92*86400000) return fail('每次最多查询 93 天流水');
      const account = owner, seq = fetchId;
      const controls = [...query.querySelectorAll('button,input')];
      controls.forEach(n=>n.disabled=true);
      query.setAttribute('aria-busy','true');
      status.classList.remove('desk-error');
      status.textContent='正在查询校园卡…';
      try {
        const data = await get('bills',args);
        if (seq!==fetchId || account!==owner || !wallet.isConnected) return;
        bills = billRows(data.bills);
        range = {...args,recentOnly:!!data.recentOnly};
        stamps.bill = Date.now();
        status.textContent='';
        paint();
      } catch (e) {
        fail(e.message);
      } finally {
        controls.forEach(n=>n.disabled=false);
        query.removeAttribute('aria-busy');
      }
    },'primary');
    load.prepend(icon('search'));
    query.append(presets,picker,load);
    function art(key) { return $('art-'+key).content.firstElementChild.cloneNode(true); }
    const progress = box('bill-budget-state');
    const saved = el('small',{role:'status'});
    let refreshBudget = () => updateBudget();
    const budget = btn('保存月预算',()=>{
      if (!limit.validity.valid || !Number.isSafeInteger(Number(limit.value)*100)) {
        saved.textContent='请输入非负整数';
        return;
      }
      prefs.budget = Number(limit.value) || 0;
      const cash=pocket.querySelector('details');if(cash)cash.dispatchEvent(new Event('budgetchange'));
      saved.textContent=save()?(prefs.budget?'预算已保存':'已取消预算'):'仅本页生效';
      refreshBudget();
    },'primary');
    limit.oninput = ()=>{saved.textContent='';};
    function updateBudget(spent) {
      progress.replaceChildren();
      if (!prefs.budget) {
        progress.append(help('设置月预算后可查看使用进度，留空保存可取消预算。'));
        return;
      }
      if (!spent || range.from>month || range.to<nowDay) {
        progress.append(help('月预算 ¥'+prefs.budget+' · 查询本月 1 日至今的流水查看进度。'));
        return;
      }
      const used = spent.filter(r=>r.date>=month && r.date<=nowDay).reduce((s,r)=>s+r.amt,0);
      const diff = Math.round(prefs.budget*100)-used;
      const ratio = used/prefs.budget;
      const fill = el('i');
      fill.style.width = Math.min(ratio,100)+'%';
      const complete = monthComplete(range) && bills.some(r=>r.date>=month && r.date<=nowDay);
      progress.append(box('bill-caption',node('strong','本月已知支出 '+billMoney(used)),node('span',ratio.toFixed(1)+'%')),
        box('bill-meter',fill),node('span',diff<0?'已超出预算 '+billMoney(-diff):complete?
        '剩余预算 '+billMoney(diff):'流水不完整，暂不估算剩余预算',diff<0?'desk-error':''));
      if (diff<0) alertOnce('budget'+month,'消费已超出月预算','请查看校园卡流水');
    }
    updateBudget();
    reports.append(box('bill-panel bill-budget',billHeading('card','月预算',saved),
      flex(label('月预算（元）',limit),budget),progress),forecasts,details,pocket);
    pocket.append(cashTools([],{from:nowDay.slice(0,7)+'-01',to:nowDay,recentOnly:true}));
    function placeholder(message) {
      const blank = box('bill-empty',art('purse'),box('',node('strong',message),
        help('选择日期后点击「查询流水」，每次最多查询 93 天。')));
      overview.replaceChildren(blank);
      ledger.replaceChildren(blank.cloneNode(true));
    }
    placeholder('查看校园卡消费');
    let drillReport;
    function renderReport(spent) {
      const open = details.querySelector('details')?.open;
      const report = expenseReport(spent,()=>{
        bills = billRows(bills.map(b=>b.record));
        paint(true);
      },(name,predicate)=>drillReport(name,predicate),art('receipt'));
      report.open = !!open;
      details.replaceChildren(report);
    }
    renderReport([]);
    function paint(keepReport = false) {
      const {from:start,to:end,recentOnly} = range;
      const counted = r=>r.amt!==null && r.expense && examDate(r.date)===r.date && r.date>=start && r.date<=end;
      const spent = bills.filter(counted);
      pocket.replaceChildren(cashTools(spent,range));
      const identified = bills.some(r=>r.amt!==null && (r.expense||r.incoming) && examDate(r.date)===r.date && r.date>=start && r.date<=end);
      const metric = d=>start<=d && end>=nowDay && identified
        ? (spent.filter(r=>r.date>=d && r.date<=nowDay).reduce((s,r)=>s+r.amt,0)/100).toFixed(2) : '—';
      const days = Object.create(null), cats = Object.create(null);
      for (const b of spent) {
        days[b.date] = (days[b.date] || 0)+b.amt;
        cats[b.cat] = (cats[b.cat] || 0)+b.amt;
      }
      note.replaceChildren(icon(recentOnly?'info':'check'),
        node('span',start+' 至 '+end+' · 支出 '+spent.length+' / '+bills.length+' 笔'));
      note.classList.toggle('bill-partial',recentOnly);
      if (recentOnly) note.append(node('span','门户仅返回近期流水，仅统计已知支出。'),
        el('a',{href:'https://ecard.uestc.edu.cn/web/guest/personal',target:'_blank',rel:'noopener noreferrer',text:'查看一卡通门户',className:'link'}));
      totals.replaceChildren();
      if (!bills.length) {
        refreshBudget = () => updateBudget();
        refreshBudget();
        forecasts.replaceChildren();
        renderReport([]);
        placeholder(recentOnly?'近期记录未覆盖所选时段，请在一卡通门户核对':'这个时段没有可读取的流水');
        return;
      }
      const suffix = recentOnly?'已知支出':'支出';
      // Saving the budget must not reset ledger filters, chart period or the annual report.
      refreshBudget = () => {
        updateBudget(spent);
        const cards = stats([
          ['今日'+suffix,metric(nowDay)],['本周'+suffix,metric(week)],['本月'+suffix,metric(month)],
          ['本月预算',prefs.budget || '未设']
        ]);
        [...cards.children].forEach((tile,i)=>{
          const value = tile.querySelector('b');
          if (value.textContent.length>7) tile.classList.add('bill-long');
          if (!['—','未设'].includes(value.textContent)) value.prepend(node('small','¥'));
          tile.append(art(['receipt','card','purse','savings'][i]));
        });
        totals.replaceChildren(cards);
        forecasts.replaceChildren(monthlyOutlook(spent,range),spendSummary(range,spent,month,metric));
      };
      refreshBudget();
      const records = billLedger(bills,billDownload(range));
      ledger.replaceChildren(records.panel,help('商户和交易文字用于估算分类。入账、退款、未识别的收支及余额变动不计入支出。Excel 导出整个查询区间。'));
      const showRows = (name,predicate) => {
        records.apply(name,predicate);
        show(1);
        tabs.children[1].focus({preventScroll:true});
        tabs.scrollIntoView({block:'nearest',behavior:reducedMotion()?'auto':'smooth'});
      };
      const drill = (name,predicate)=>showRows(name,r=>counted(r) && predicate(r));
      drillReport = drill;
      overview.replaceChildren(
        box('bill-pair',periodTrend(Object.entries(days),'支出趋势 · 元','消费趋势粒度',
          '仅汇总有记录的已知支出，未返回日期不计为零。',100,drill),billCategories(cats,drill)),
        box('bill-pair',billCalendar(range,days,showRows),frequentShops(spent,drill)),
        help('分类按商户和交易文字估算。仅统计所选区间，未覆盖的时段显示为「—」。'));
      // Category changes only affect the ledger and breakdown, not the open report or its request.
      if (!keepReport) renderReport(spent);
    }
    const samples = [...state.powerHistory].sort((a,b)=>a.ts-b.ts);
    const changes = [];
    for (let i=1;i<samples.length;i++) {
      const a=samples[i-1], b=samples[i], money=b.remainingMoney-a.remainingMoney;
      if (money>0 && a.roomName===b.roomName)
        changes.push([fmt(b.ts),'+'+money.toFixed(2),(b.remainingEnergy-a.remainingEnergy).toFixed(2)]);
    }
    const trend = btn('查看用电趋势',()=>{modal.close();navigate('power');});
    trend.append(icon('right'));
    energy.append(energyDetails(samples),powerTools(samples,art('power')),
      box('bill-panel',billHeading('history','电费充值与消耗',trend),
        help('仅按相邻电费记录估算净增加，可能低于实际充值金额。'),
        changes.length?table(['采样时间','净增余额（元）','净增电量（度）'],changes.reverse()):help('未检测到余额增加。')));
    show(0);
    main.append(box('bill',wallet,box('bill-private',icon('privacy'),'隐私模式已隐藏消费与用电信息')));
  };
`;
