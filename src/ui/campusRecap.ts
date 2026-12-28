export const campusRecap = String.raw`
  function insightBox(title, ...children) {
    return box('plus-group', node('h3',title), ...children);
  }
  const validSamples = () => (state.powerHistory || [])
    .filter(s=>Number.isFinite(s.ts) && s.ts>0 && s.ts<=Date.now()+60000 &&
      Number.isFinite(s.remainingEnergy) && Number.isFinite(s.remainingMoney))
    .sort((a,b)=>a.ts-b.ts);
  // Compare only days actually observed. Do not fill a missing day with zero.
  function dayPattern(entries,coverage){
    const buckets=[[],[]];
    for(const [date,n] of entries){
      if(!Number.isFinite(n) || n<0 || !examDate(date)) continue;
      const h=coverage?coverage.get(date):24;
      if(!(h>=18 && h<=24.01))continue;
      buckets[weekDay(date)>=5?1:0].push(n*24/h);
    }
    return buckets.map(v=>({count:v.length,mean:v.length>=3?v.reduce((a,b)=>a+b,0)/v.length:null}));
  }
  function patternView(entries,coverage){
    const rows=dayPattern(entries,coverage);
    const format=n=>coverage?n.toFixed(2)+' 度':billMoney(Math.round(n));
    const labels=['周一至周五','周末'];
    return box('pattern-view',stats(rows.map((v,i)=>[labels[i]+' · '+v.count+' 天',v.mean===null?'样本不足':format(v.mean)])),
      help(coverage?'两组各满 3 天后分别显示日均用电。只取覆盖满 18 小时的日期，折算为 24 小时。':
        '分别统计有支出日期的平均金额，每组至少 3 天。缺失流水和未消费日不计入。'));
  }
  function chargePattern() {
    const suffix = $('view-charger')?.dataset.demo === 'true' ? '-demo' : '';
    const area = select([['qsh','清水河校区'],['sh','沙河校区']],'qsh','充电历史校区');
    try { if (localStorage.getItem('charger-campus'+suffix)==='sh') area.value = 'sh'; } catch {}
    const report = box('plus-results');
    const filter=select([['all','全部日期'],['work','周一至周五'],['rest','周末']],'all','充电历史日期类型');
    function paint() {
      const groups = new Map();
      const samples = read('charger-history-v1-'+area.value+suffix,[]);
      const cutoff = Date.now() - 30 * 86400000;
      const seen = new Set();
      for (const point of Array.isArray(samples)?samples:[]) {
        if (!Array.isArray(point)) continue;
        const [ts,free,total] = point;
        if (![ts,free,total].every(Number.isSafeInteger) || ts < cutoff || ts > Date.now() ||
            total <= 0 || free < 0 || free > total || seen.has(ts)) continue;
        const stamp = new Date(ts+28800000).toISOString();
        const weekend=weekDay(stamp.slice(0,10))>=5;
        if(filter.value!=='all' && (filter.value==='rest')!==weekend)continue;
        seen.add(ts);
        const h = stamp.slice(11,13);
        if (!groups.has(h)) groups.set(h,new Map());
        const days = groups.get(h), date = stamp.slice(0,10);
        if (!days.has(date)) days.set(date,[]);
        days.get(date).push(free/total);
      }
      const mean = xs=>xs.reduce((a,v)=>a+v,0)/xs.length;
      const rows = [...groups].map(([hour,days]) => ({
        hour, count:days.size, ratio:mean([...days.values()].map(mean)),
      })).sort((a,b)=>a.hour.localeCompare(b.hour));
      const comparable = rows.filter(r=>r.count>=3).sort((a,b)=>b.ratio-a.ratio);
      const best = comparable[0];
      report.replaceChildren(help('近 30 天已采样 '+seen.size+' 次，覆盖 '+rows.length+' 个小时段。仅在查看充电站时记录全校区汇总，每 15 分钟至多一次。'));
      if (comparable.length>1) report.append(line('历史空闲率较高 · '+best.hour+' 时段',
        '日均空闲插座占比 '+(best.ratio*100).toFixed(1)+'% · '+best.count+' 天样本 · '+(best.count>=7?'参考度较高':'参考度有限')+'，请以实时状态为准。'));
      else report.append(help('至少两个时段各有 3 天样本后再推荐。未采样的时间不会记作满位。'));
      if (rows.length) report.append(table(['时段','样本天数','日均空闲率'], rows.map(r=>[r.hour+':00',r.count,(r.ratio*100).toFixed(1)+'%'])));
    }
    area.onchange=filter.onchange=paint;
    paint();
    return insightBox('充电站 · 历史空闲规律',flex(area,filter),report);
  }

  panels.watch = () => {
    if (layout.private) return main.append(help('退出隐私模式后查看生活预测。'));
    const seq = fetchId, account = owner;
    const active = ()=>account===owner && seq===fetchId && view==='watch' && !layout.private;
    const power = insightBox('宿舍 · 预计用电');
    const { latest, avg, price, spike, hours,daily,coverage } = energyUsage(validSamples());
    if (latest) power.append(help('最后采样 '+fmt(latest.ts)+' · 同宿舍有效覆盖 '+hours.toFixed(1)+' 小时，充值与超过 36 小时的间隔不参与估算。'));
    if (avg && latest && Date.now()-latest.ts <= 36*3600000) {
      const duration = Math.max(0,latest.remainingEnergy)/avg;
      const until = new Date(latest.ts + duration*86400000 + 28800000);
      const days = Number.isFinite(prefs.powerDays) && prefs.powerDays>0 ? prefs.powerDays : 14;
      power.append(stats([['预计耗尽',Number.isFinite(+until)?dayOf(until):'—'],['日均用电',avg.toFixed(2)+' 度'],
        ['维持 '+days+' 天需补',price>0?'¥'+Math.max(0,days*price-latest.remainingMoney).toFixed(2):'待核对']]),
        help((hours>=168?'参考度较高':'参考度有限')+' · 按最后一次读数及已有日均用量推算，实际用电会变化。'));
      if (spike) power.append(line('用电量偏高','最近一个有效日的用电速率超过此前均值的两倍，请核对设备。'));
    } else power.append(help('数据不足或读数过期。需要最近 36 小时内的读数与至少 24 小时有效用电记录。'));
    if(daily.size)power.append(patternView(daily,coverage));
    const wallet = insightBox('一卡通 · 月末预测'), report = box('plus-results');
    const refresh = btn('读取本月流水', async ()=>{
      const from = nowDay.slice(0,7)+'-01', to = nowDay;
      refresh.disabled = true;
      report.replaceChildren(help('正在查询本月流水…'));
      try {
        const data = await get('bills',{from,to});
        if (!active()) return;
        const all = billRows(data.bills);
        const spent = all.filter(r=>r.expense && r.amt!==null && examDate(r.date)===r.date && r.date>=from && r.date<=to);
        const total = spent.reduce((a,r)=>a+r.amt,0), day = +to.slice(-2);
        const complete = !data.recentOnly && all.every(r=>examDate(r.date)===r.date && r.amt!==null && (r.expense||r.incoming));
        const days = new Date(Date.UTC(+to.slice(0,4),+to.slice(5,7),0)).getUTCDate();
        report.replaceChildren(help(from+' 至 '+to+' · 已识别 '+spent.length+' 笔支出，合计 '+billMoney(total)+'。'));
        if (!complete || !total || day<3) {
          report.append(help('参考度不足 · 仅有近期流水、金额缺失或未满 3 天时，暂不推算。'));
        } else {
          const rate = total/day, future = rate*(days-day), cash = state.brief.ecard?.balanceCny;
          const live = Number.isFinite(cash) && stamps.card && !pendingModules.has('card') && !moduleErrors.has('card') &&
            !__uestcClient.isSessionInactive(state.health) && dayOf(new Date(stamps.card+28800000))===nowDay;
          report.append(stats([['可用天数',live?(Math.max(0,cash*100)/rate).toFixed(1)+' 天':'需刷新余额'],
            ['预计月末余额',live?billMoney(cash*100-future):'需刷新余额'],['本月预计支出',billMoney(total+future)]]),
            help((day>=14 && new Set(spent.map(r=>r.date)).size>=7?'参考度较高':'参考度有限')+
            ' · 以本月前 '+day+' 天的日均消费推算，不计未来充值、退款及其他支付渠道。'));
        }
        const byDay=new Map();
        for(const r of spent)byDay.set(r.date,(byDay.get(r.date)||0)+r.amt);
        if(byDay.size)report.append(patternView(byDay));
        const values = spent.map(r=>r.amt).sort((a,b)=>a-b);
        if (values.length>=5) {
          const mid = (values[Math.floor((values.length-1)/2)] + values[Math.floor(values.length/2)])/2;
          for (const entry of spent.filter(r=>r.amt>=5000 && r.amt>3*mid).slice(0,5)) {
            report.append(line('较大支出 · '+entry.date,billMoney(entry.amt)+' · 单笔超过中位数的 3 倍且不少于 50 元，请核对。'));
          }
        }
      } catch (e) { if (active()) report.replaceChildren(help('本月流水不可用 · '+e.message)); }
      finally { refresh.disabled = false; }
    });
    wallet.append(refresh,report);
    main.append(box('desk-sensitive plus-results',power,wallet,chargePattern()));
  };
  // Only numeric activity counts go into shared PNGs. Never render the dashboard or user-supplied text.
  function recapPicture(year, values) {
    const canvas = el('canvas',{width:900,height:1450,'aria-label':'脱敏校园报告预览'});
    canvas.style.width='min(100%,360px)';
    canvas.style.height='auto';
    canvas.style.borderRadius='20px';
    const ctx = canvas.getContext('2d');
    if (!ctx) return help('当前环境无法生成分享图。');
    const sky = ctx.createLinearGradient(0,0,900,1450);
    sky.addColorStop(0,'#ebe8ff'); sky.addColorStop(.52,'#f2f8ff'); sky.addColorStop(1,'#dbf9ed');
    ctx.fillStyle=sky; ctx.fillRect(0,0,900,1450);
    const text = (value,x,y,size,ink,weight=600) => {
      ctx.fillStyle=ink;
      ctx.font=weight+' '+size+'px system-ui,sans-serif';
      ctx.fillText(String(value),x,y,735);
    };
    text('成电校园    /    UESTC CAMPUS',62,93,28,'#5e50cf',800);
    text('我的校园足迹',62,199,72,'#202746',900);
    text(year+' · 已知记录',65,263,33,'#556384');
    const labels=['上课次数','早八天数','考试场次','已完成任务','已出分课程','食堂消费次数','用电采样天数','最忙一周课次'];
    labels.forEach((label,i)=>{
      const x=60+400*(i%2),y=322+240*Math.floor(i/2);
      ctx.fillStyle='#ffffff';
      ctx.beginPath(); ctx.roundRect(x,y,380,220,32); ctx.fill();
      text(label,x+35,y+66,31,'#54607f');
      const count = values[i];
      text(Number.isSafeInteger(count) && count>=0 ? count : '—', x+35,y+163,68,
        ['#6953db','#087d68','#1760af','#a1510d'][i%4],850);
    });
    text('只统计已获取的安排与记录，未覆盖项显示为 —',62,1347,27,'#3c5571');
    text('课表表示课程安排，不代表实际出勤。',62,1399,25,'#4d6780');
    return canvas;
  }
  panels.recap = () => {
    if (layout.private) return main.append(help('退出隐私模式后查看校园报告。'));
    const account = owner, seq = fetchId;
    const current = () => seq===fetchId && owner===account && view==='recap' && !layout.private;
    const today = nowDay, year = +today.slice(0,4);
    const activeKey = termKey(state.calendarLabel);
    const first = +(activeKey.match(/^\d{4}/)?.[0] || (year-(+today.slice(5,7)<9?1:0)));
    const yearName = y=>y+'–'+(y+1)+' 学年';
    const options = [['year',yearName(first)],['previous',yearName(first-1)],['calendar',year+' 自然年']];
    if (activeKey && state.brief.term?.startDate) options.unshift(['term','本学期']);
    const pick = select(options,options[0][0],'报告范围');
    const output = box('plus-results'), status = help('先展示已加载数据，可补充成绩和流水。');
    status.setAttribute('role','status');
    let marks = gradeStatus, summary = [], receipts = bills, receiptCoverage='仅已加载流水';
    function scope() {
      const startYear = first-(pick.value==='previous'?1:0);
      const calendar = pick.value==='calendar', term=pick.value==='term';
      const from = term ? state.brief.term.startDate : calendar ? year+'-01-01' : startYear+'-09-01';
      const end = term ? dayShift(from,7*(state.brief.term.totalWeeks || 22)+20) :
        calendar ? year+'-12-31' : (startYear+1)+'-08-31';
      return {from,to:end<today?end:today,name:options.find(o=>o[0]===pick.value)[1],inTerm:label=>{
        const key = termKey(label), match = /^(\d{4})-(\d{4})-([123])$/.exec(key);
        if (!match) return false;
        return term ? key===activeKey : calendar ? +(match[3]==='1'?match[1]:match[2])===year : +match[1]===startYear;
      }};
    }
    const run = btn('补充成绩与流水', async ()=>{
      if (!current()) return;
      run.disabled=pick.disabled=true;
      const {from,to} = scope();
      const notices=[];
      try {
        status.textContent='正在核对成绩…';
        try {
          const data = await get('grades',{mode:'all'});
          if (!current()) return;
          marks = data.items.filter(r=>mark(r));
          summary = data.summary || [];
        } catch (e) {
          if (!current()) return;
          notices.push('成绩未刷新 · '+e.message);
          if (e.http202 || ['unauthenticated','security','captcha','mfa_required'].includes(e.kind) || e.name==='AbortError') return;
        }
        const collected=[];
        let through='', partial=false;
        for (let upper=to; upper>=from;) {
          const lower = dayShift(upper,-89)<from?from:dayShift(upper,-89);
          status.textContent='正在汇总 '+lower+' 至 '+upper+' 的流水';
          try {
            const data=await get('bills',{from:lower,to:upper});
            if (!current()) return;
            collected.push(...billRows(data.bills).filter(r=>r.date>=lower && r.date<=upper));
            through=lower;
            if (data.recentOnly) { partial=true; break; }
          } catch (e) { partial=true;notices.push('流水未完整刷新 · '+e.message);break; }
          upper=dayShift(lower,-1);
        }
        if (through && current()) {
          receipts=collected;
          receiptCoverage = partial?'仅部分流水，不能代表整个区间':through+' 至 '+to+' 的已知流水';
        }
      } finally {
        if (current()) {
          status.textContent=notices.join('。') || '查询完成，按实际返回的数据统计。';
          run.disabled=pick.disabled=false;
          draw();
        }
      }
    },'primary');
    pick.onchange=()=>{
      receipts=bills;
      receiptCoverage='仅已加载流水';
      status.textContent='范围已切换，可补充当前区间的成绩和流水。';
      draw();
    };
    main.append(box('desk-sensitive plus-results',flex(pick,run),status,output));
    function draw() {
      const span=scope(), inRange=d=>d>=span.from && d<=span.to;
      const known = n=>n ?? '—';
      const records = planningRows().filter(e=>inRange(e.date));
      const classes = records.filter(r=>r.kind==='课程');
      const exams = records.filter(r=>r.kind==='考试');
      const tasks = records.filter(r=>r.id);
      const completed = tasks.filter(t=>t.done).length;
      function distribution(values) {
        const groups = new Map();
        for (const name of values.filter(Boolean)) groups.set(name,(groups.get(name)||0)+1);
        return [...groups].sort((a,b)=>b[1]-a[1]);
      }
      const busy = distribution(classes.map(c=>dayShift(c.date,-weekDay(c.date))))[0];
      const early = new Set(classes.filter(r=>r.from===periodStart(1)).map(r=>r.date)).size;
      const building = distribution(classes.map(c=>String(c.place||'').match(/[^\s，、/]*?(?:教学楼|大楼|楼|馆|中心)/)?.[0]))[0];
      const activity=insightBox('学习足迹 · '+span.name,
        help(span.from+' 至 '+span.to+' · 仅统计当前已加载的课表和考表，课次不代表实际出勤。'),
        stats([['已排课次',classes.length||'—'],['早八天数',classes.length?early:'—'],['考试场次',exams.length||'—'],
          ['已完成任务',tasks.length?completed+' / '+tasks.length:'—']]),
        line('最忙的一周',busy?busy[0]+' 起 · '+busy[1]+' 次课':'缺少已排课程'),
        line('常去教学楼',building?building[0]+' · '+building[1]+' 次课':'地点待核实'));
      activity.classList.add('plus-recap');
      const rows = marks.filter(r=>span.inTerm(r.semester));
      const terms = [...new Set(rows.map(r=>termKey(r.semester)))].sort();
      const credit = list=>list.reduce((n,r)=>n+(numeric(r.credit)||0),0);
      const gpa = list=>avg(list,r=>r.gpa,r=>r.credit);
      const goal = Number.isFinite(prefs.gpaGoal)?prefs.gpaGoal:null;
      const overall = numeric(summary.find(r=>r.isTotal)?.gpa);
      const academic=insightBox('课程与绩点',
        stats([['出分课程',rows.length||'—'],['对应课程学分',rows.some(r=>numeric(r.credit)!==null)?+credit(rows).toFixed(2):'—'],
          ['加权绩点估算',gpa(rows)],['累计目标',known(goal)]]),
        help('按有成绩的课程汇总，重复修读与认定学分请以教务审核为准。自然年按学期所属的秋季或春季归类。'));
      let previous=null;
      for (const key of terms) {
        const termRows=rows.filter(r=>termKey(r.semester)===key);
        const value=numeric(gpa(termRows)), delta=value!==null && previous!==null?value-previous:null;
        academic.append(line(termTitle(key),termRows.length+' 门 · 绩点 '+known(value)+
          (delta===null?'':' · 较上一记录学期 '+(delta>=0?'+':'')+delta.toFixed(2))));
        previous=value;
      }
      if (goal!==null) academic.append(line('累计目标进度',overall===null?'补充成绩后按教务汇总核对目标':
        '累计绩点 '+overall+' · '+(overall>=goal?'已达目标':'还差 '+(goal-overall).toFixed(2))));
      const spent=receipts.filter(r=>r.expense && r.amt!==null && examDate(r.date)===r.date && inRange(r.date));
      const food=spent.filter(r=>/食堂|餐厅|餐饮中心|学生餐|风味餐|膳食/.test(r.desc));
      const total=list=>list.reduce((n,r)=>n+r.amt,0);
      const meals=insightBox('食堂消费分布',help(receiptCoverage+'，按商户名称识别食堂。'));
      if (food.length) {
        const merchants = new Map();
        for (const r of food) merchants.set(r.desc,(merchants.get(r.desc)||0)+r.amt);
        meals.append(line('食堂已知支出',billMoney(total(food))+' · '+food.length+' 笔'),
          table(['商户','已知支出'],[...merchants].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,v])=>[k,billMoney(v)])));
      } else meals.append(help('暂无可识别的食堂流水。'));
      const energy=energyUsage(validSamples());
      const points=[...energy.daily].filter(([date])=>inRange(date));
      const usage=insightBox('宿舍用电变化');
      if (points.length) {
        const hours=points.reduce((n,[d])=>n+energy.coverage.get(d),0);
        usage.append(line('已覆盖 '+hours.toFixed(1)+' 小时',points.reduce((n,[,kwh])=>n+kwh,0).toFixed(2)+' 度'),
          help('只统计最近宿舍的有效区间，按北京时间分摊。缺失或充值时段不填补。'));
        if (points.length>1) usage.append(plot(points.slice(-14).map(([d,n])=>[d.slice(5),+n.toFixed(2)]),'bar'),
          help('最近 '+Math.min(points.length,14)+' 个有记录的日期 · 单位为度'));
      } else usage.append(help('此范围暂无相邻的有效读数。'));
      const preview=box('');
      const share=btn('预览脱敏长图',()=>{
        if (!current()) return;
        const image=recapPicture(span.name,[classes.length||null,classes.length?early:null,exams.length||null,
          tasks.length?completed:null,rows.length||null,food.length||null,points.length||null,busy?.[1]]);
        preview.replaceChildren(image);
        if (image instanceof HTMLCanvasElement) preview.append(btn('保存分享图',()=>{
          image.toBlob(blob=>{
            if (!current() || !image.isConnected) return;
            if (blob) saveBlob(blob,'成电校园-校园足迹.png');
            else notifyUI('导出失败，请重试。');
          },'image/png');
        },'primary'));
      });
      output.replaceChildren(activity,academic,meals,usage,
        insightBox('分享校园足迹',help('分享图仅含统计次数和报告周期，姓名、学号、课程、成绩、地点、金额和商户已隐藏。'),share,preview));
    }
    draw();
  };
`;
