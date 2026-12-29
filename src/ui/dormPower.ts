// Render inside the existing account-scoped, privacy-aware spending workspace.
export const dormPower = String.raw`
  function powerTools(samples, art) {
    const info = energyUsage(samples);
    // The overview may have rendered another copy of the same SVG.
    const gradient = art.querySelector('linearGradient');
    if (gradient) {
      const ref = 'url(#'+gradient.id+')';
      gradient.id = 'dormPowerGradient';
      for (const path of art.querySelectorAll('path')) {
        for (const attr of ['fill','stroke']) {
          if (path.getAttribute(attr) === ref) path.setAttribute(attr,'url(#'+gradient.id+')');
        }
      }
    }
    const title = el('summary',{},[icon('book'),'宿舍缴费簿与假期用电',icon('chevron')]);
    const tools = el('details',{className:'dorm-tools',open:''},[title]);
    tools.append(box('dorm-body',topupEstimate(info,art),box('dorm-pair',
      paymentBook(info.latest?.roomName || ''),holidayUsage([...info.daily],info.coverage))));
    return tools;
  }

  function topupEstimate(info, art) {
    const days = inp('number',prefs.powerDays ?? 14,{
      'aria-label':'计划用电天数',min:1,max:90,step:1,inputmode:'numeric'
    });
    const total = el('output',{'aria-live':'polite'});
    const note = help('');
    const badge = node('span','','dorm-badge');
    const minus = btn('−',()=>step(-1)), plus = btn('+',()=>step(1));
    minus.setAttribute('aria-label','减少一天');
    plus.setAttribute('aria-label','增加一天');
    const presets = el('div',{className:'dorm-presets',role:'group','aria-label':'常用天数'});
    const thumb = el('i',{className:'leaf-thumb','aria-hidden':'true'});
    const choices = [7,14,30];
    const options = choices.map(n=>btn(n+' 天',()=>setDays(n)));
    presets.append(thumb,...options);
    const balance = info.latest?.remainingMoney;
    const rate = info.price;
    function update() {
      const n = days.valueAsNumber;
      const valid = Number.isFinite(n) && days.validity.valid;
      minus.disabled = valid && n <= 1;
      plus.disabled = valid && n >= 90;
      const selected = choices.indexOf(n);
      thumb.style.opacity = selected < 0 ? '0' : '1';
      if (selected >= 0) thumb.style.transform = 'translateX('+selected*100+'%)';
      options.forEach((option,i)=>option.setAttribute('aria-pressed',String(i===selected)));
      const ready = valid && Number.isFinite(balance) && rate > 0;
      const due = ready ? Math.round(Math.max(0,rate*n-balance)*100) : null;
      const amount = ready ? billMoney(due) : '—';
      if (total.textContent !== amount) {
        total.textContent = amount;
        if (total.isConnected && !reducedMotion()) {
          total.animate?.([{opacity:.35,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
        }
      }
      badge.hidden = !ready;
      badge.textContent = due ? '余额不足' : '余额充足';
      badge.classList.toggle('is-high',!!due);
      note.textContent = !valid ? '请输入 1 至 90 的整数天数。' :
        ready ? '上次余额 ¥'+balance.toFixed(2)+' · 日均电费 ¥'+rate.toFixed(2) :
        '需有余额和至少 24 小时有效用电记录才能估算。';
      return valid;
    }
    function commitDays() {
      if (update() && prefs.powerDays !== days.valueAsNumber) {
        prefs.powerDays = days.valueAsNumber;
        save();
      }
    }
    function setDays(n) {
      days.value = n;
      commitDays();
    }
    function step(by) {
      const current = days.validity.valid && days.value ? days.valueAsNumber : 14;
      setDays(Math.max(1,Math.min(90,current+by)));
    }
    days.oninput = update;
    days.onchange = commitDays;
    update();
    return box('dorm-estimate',
      box('dorm-figure',art,box('dorm-copy',box('dorm-kicker','预计需充值',badge),total,note)),
      box('dorm-controls',
        box('dorm-duration',node('span','计划用电'),box('dorm-stepper',minus,days,node('span','天'),plus)),
        presets));
  }

  function dormField(name, input) {
    return el('label',{className:'dorm-field'},[node('span',name),input]);
  }

  function paymentBook(room) {
    const date = inp('date',nowDay,{'aria-label':'缴费日期'});
    const who = inp('text','',{placeholder:'成员昵称',maxlength:16,autocomplete:'off'});
    const amount = inp('number','',{min:0.01,max:100000,step:0.01,placeholder:'0.00',inputmode:'decimal'});
    const total = node('span','','dorm-badge');
    const log = box('dorm-log');
    const heading = billHeading('people','宿舍缴费簿',total);
    const members=inp('text','',{placeholder:'如 小张、小王',maxlength:160,'aria-label':'未垫付成员'});
    const net=box('dorm-log');
    const settlement=el('details',{},[node('summary','按总额自动分摊'),help('按本宿舍全部记录均分，已登记的垫付人自动计入。未垫付的成员可临时补充，余分依次分配。'),members,net]);
    members.oninput=draw;
    total.setAttribute('aria-live','polite');
    const add = btn('登记缴费',record,'primary');
    add.prepend(icon('sheet'));
    function record() {
      if (!date.value || !who.value.trim() || !amount.value || !amount.validity.valid)
        return notifyUI('请填写日期、成员昵称和有效金额');
      (prefs.payments ??= []).unshift({
        id:crypto.randomUUID(), room, date:date.value, who:who.value.trim(),
        cents:Math.round(amount.valueAsNumber*100)
      });
      save();
      draw();
      dayGuide();
      amount.value = '';
    }
    function draw() {
      const records = (prefs.payments || []).filter(p=>p.room===room);
      total.textContent = '合计 '+billMoney(records.reduce((sum,p)=>sum+p.cents,0));
      log.replaceChildren();
      net.replaceChildren();
      const names=[...new Set([...records.map(v=>v.who),...members.value.split(/[,，、\s]+/)].filter(Boolean))].sort();
      const sum=records.reduce((s,v)=>s+v.cents,0);
      if(names.length<2)net.append(help('至少需要两位不同的成员。'));
      else names.forEach((name,i)=>{
        const owed=Math.floor(sum/names.length)+Number(i<sum%names.length);
        const delta=records.filter(v=>v.who===name).reduce((s,v)=>s+v.cents,0)-owed;
        net.append(line(name,'应分 '+billMoney(owed)+' · '+(delta===0?'已平账':(delta>0?'应收 ':'应补 ')+billMoney(Math.abs(delta)))));
      });
      if (!records.length) log.append(box('dorm-empty',icon('sheet'),'还没有缴费记录'));
      for (const p of records) {
        const remove = btn('',async()=>{
          if (!await askConfirm('删除这笔记录？',p.date+' · '+p.who+' · '+billMoney(p.cents)+'。仅删除本机账目。','删除记录')) return;
          if (!log.isConnected || !prefs.payments?.includes(p)) return;
          prefs.payments = prefs.payments.filter(item=>item!==p);
          save();
          draw();
          dayGuide();
        },'dorm-remove');
        remove.setAttribute('aria-label','删除 '+p.date+' '+p.who+' 的缴费记录');
        remove.append(icon('bin'));
        log.append(box('dorm-payment',node('span',Array.from(p.who)[0] || '记','dorm-avatar'),
          box('',node('strong',p.who),node('small',p.date)),node('b',billMoney(p.cents)),remove));
      }
      log.scrollTop = 0;
    }
    draw();
    return box('bill-panel dorm-book',heading,
      box('dorm-fields',dormField('缴费日期',date),dormField('缴费成员',who),dormField('缴费金额（元）',amount),add),
      help('仅在本机记账，不会发起支付或改变电费余额。'),settlement,log);
  }

  function holidayUsage(samples,coverage) {
    const start = inp('date',prefs.awayFrom || nowDay);
    const end = inp('date',prefs.awayTo || dayShift(nowDay,7));
    const limit = inp('number',prefs.awayLimit ?? 2,{min:0,max:1000,step:0.1,inputmode:'decimal'});
    const badge = node('span','','dorm-badge');
    const result = box('dorm-log');
    const status = el('p',{className:'desk-help',role:'status'});
    const apply = btn('保存并核对',()=>{
      if (!preview()) return;
      Object.assign(prefs,{awayFrom:start.value,awayTo:end.value,awayLimit:limit.valueAsNumber});
      if (save()) {
        apply.replaceChildren(icon('check'),'已保存');
      }
    },'primary');
    apply.prepend(icon('check'));
    function preview() {
      const valid = start.value && end.value && end.value>=start.value && limit.value && limit.validity.valid;
      result.replaceChildren();
      badge.hidden = !valid;
      if (!valid) {
        status.textContent = !start.value || !end.value || end.value<start.value
          ? '请选择离校和返校日期，返校不能早于离校。'
          : '每日阈值为 0 至 1000 度，最多一位小数。';
        return false;
      }
      const range = samples.filter(([d])=>d>=start.value && d<=end.value);
      const partial=range.filter(([d])=>(coverage?.get(d)??24)<23.99).length;
      const high = range.filter(([,k])=>k>limit.valueAsNumber);
      badge.textContent = !range.length ? '暂无采样' : high.length ? high.length+' 天超限' : '未见超限';
      badge.classList.toggle('is-high',!!high.length);
      badge.classList.toggle('is-unknown',!range.length);
      status.textContent = '最近 14 个采样日中，所选时段有 '+range.length+' 天记录。';
      if(range.length){
        const sum=range.reduce((v,p)=>v+p[1],0);
        const expected=Math.floor((Date.parse(end.value)-Date.parse(start.value))/86400000)+1;
        result.append(help('无人期间已采样 '+range.length+' / '+expected+' 天，共 '+sum.toFixed(2)+' 度。其中 '+partial+' 天覆盖不全，缺失时段不计为零。'));
      }
      if (!range.length) result.append(box('dorm-empty',icon('calendar'),'所选时段暂无用电记录'));
      else if (!high.length) result.append(box('dorm-empty',icon('check'),'已采样时段用电未超过阈值'));
      else {
        const max = Math.max(...high.map(([,k])=>k));
        for (const [day,k] of high.reverse()) {
          const over = k - limit.valueAsNumber;
          const excess = over < .01 ? '不足 0.01' : over.toFixed(2);
          const bar = el('div',{className:'dorm-meter','aria-hidden':'true'});
          bar.style.setProperty('--used',k/max*100+'%');
          bar.style.setProperty('--limit',limit.valueAsNumber/max*100+'%');
          const row = box('dorm-over',node('time',day),bar,
            node('b',k.toFixed(2)+' 度'),node('small','超出 '+excess+' 度'));
          result.append(row);
        }
      }
      return true;
    }
    for (const control of [start,end,limit]) control.oninput = ()=>{
      apply.replaceChildren(icon('check'),'保存并核对');
      preview();
    };
    preview();
    return box('bill-panel dorm-away',billHeading('calendar','假期用电',badge),
      box('dorm-fields',dormField('离校日期',start),dormField('返校日期',end),dormField('每日阈值（度）',limit),apply),
      status,result);
  }
`;
