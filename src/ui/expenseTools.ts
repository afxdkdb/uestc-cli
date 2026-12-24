import { annualReport } from './annualReport.js';

export const expenseTools = String.raw`
  function expenseReport(transactions, refresh, drill, receipt) {
    const merchants = new Map(), daily = new Map(), months = new Map();
    for (const r of transactions) {
      if (r.desc) {
        if (!merchants.has(r.desc)) merchants.set(r.desc,{count:0,total:0,auto:r.autoCat});
        const shop = merchants.get(r.desc);
        shop.count++;
        shop.total += r.amt;
      }
      const month = r.date.slice(0,7);
      months.set(month,(months.get(month)||0)+r.amt);
      daily.set(r.date,(daily.get(r.date)||0)+r.amt);
    }
    const title = el('summary',{},[
      icon('sliders'),'消费分类、趋势与年度报告',icon('chevron')
    ]);
    const pair = box('expense-pair',merchantEditor(merchants,refresh),expenseMonths(months,daily,drill));
    return el('details',{className:'expense-tools'},[title,box('expense-body',pair,yearlySpending(daily,receipt))]);
  }

  function merchantEditor(merchants, refresh) {
    const heading = billHeading('layers','商户分类',node('small',merchants.size+' 家商户'));
    const card = box('bill-panel expense-editor',heading);
    if (!merchants.size) {
      card.append(help('查询带有商户名称的消费流水后，即可在这里设置分类。'));
      return card;
    }
    const items = [...merchants.keys()].map(name=>[name,name]);
    const shop = select(items,items[0][0],'选择商户');
    const hint = box('expense-rule');
    const category = inp('text','',{'aria-label':'自定义分类',placeholder:'输入自定义分类',maxlength:16});
    const feedback = el('small',{role:'status'});
    const choices = el('div',{className:'expense-chips',role:'group','aria-label':'常用分类'});
    const rule = () => prefs.merchantRules?.['m:'+shop.value] || '';
    function draft() {
      feedback.textContent = '分类仅用于当前账号';
      for (const item of choices.children) {
        item.setAttribute('aria-pressed',String(item.textContent===category.value.trim()));
      }
    }
    for (const name of ['餐饮','购物','交通','生活','学习','其他']) {
      const chip = btn(name,()=>{
        category.value = category.value===name ? '' : name;
        draft();
      });
      choices.append(chip);
    }
    function syncShop() {
      const item = merchants.get(shop.value);
      category.value = rule();
      hint.replaceChildren(node('span',item.count+' 笔 · '+billMoney(item.total)),
        node('strong',rule()?'自定义 · '+rule():'自动 · '+item.auto));
      draft();
    }
    function commit(value) {
      const key = 'm:'+shop.value;
      const rules = (prefs.merchantRules ??= {});
      if (value) rules[key] = value;
      else delete rules[key];
      const saved = save();
      refresh();
      syncShop();
      if (!reducedMotion()) feedback.animate?.([{opacity:0,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:220});
      feedback.textContent = saved ? (value?'已保存':'已恢复自动分类') : '仅本页生效';
    }
    const saveButton = btn('保存分类',()=>commit(category.value.trim()),'primary');
    const reset = btn('恢复自动分类',()=>commit(''),'expense-reset');
    category.oninput = draft;
    category.onkeydown = e=>{
      if (e.key==='Enter' && !e.isComposing) { e.preventDefault(); saveButton.click(); }
    };
    shop.onchange = syncShop;
    syncShop();
    card.append(box('expense-select',shop),hint,choices,box('expense-save',category,saveButton),
      box('expense-actions',feedback,reset));
    return card;
  }

  function expenseMonths(months,daily,drill) {
    const card = box('bill-panel expense-months',billHeading('calendar','月度支出',node('small','所选时段')));
    if (!months.size) {
      card.append(help('查询消费流水后，这里会显示月度支出和偏高支出日期。'));
      return card;
    }
    const total = [...months.values()].reduce((a,b)=>a+b,0);
    const highest = Math.max(1,...months.values());
    const rows = box('expense-rows');
    for (const [month,n] of [...months].sort()) {
      const fill = el('i');
      fill.style.width = (100*n/highest)+'%';
      const button = el('button',{type:'button','aria-label':'查看 '+month+' 已知支出 '+billMoney(n)+' 的明细',
        onclick:()=>drill(month,r=>r.date.slice(0,7)===month)},[
        node('span',month),box('expense-line',fill),node('b',billMoney(n)),icon('right')
      ]);
      rows.append(button);
    }
    const cost = box('expense-amount',node('strong',billMoney(total)),node('span','已知支出'));
    const values = [...daily.values()].sort((a,b)=>a-b);
    const count = values.length;
    // Twice the median, including the mean of both middle values for even samples.
    const threshold = count<5 ? null : values[Math.floor((count-1)/2)]+values[Math.floor(count/2)];
    const peaks = count<5 ? [] : [...daily].filter(([,amount])=>amount>threshold).sort().reverse();
    const note = count<5 ? '已有 '+count+' 天记录，再有 '+(5-count)+' 个消费日即可比较。'
      : '日支出超过消费日中位数的两倍（'+billMoney(threshold)+'）时标记。';
    const detail = box('expense-peaks',box('expense-caption',icon('sparkle'),node('strong','偏高支出'),
      node('span',count<5?'样本不足':peaks.length+' 天')),help(note));
    if (peaks.length) {
      const list = box('expense-days');
      for (const [date,n] of peaks) {
        list.append(btn(date+' · '+billMoney(n),()=>drill(date,r=>r.date===date)));
      }
      detail.append(list);
    }
    card.append(cost,rows,detail);
    return card;
  }

  ${annualReport}
`;
