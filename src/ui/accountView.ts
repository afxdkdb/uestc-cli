import { powerPlot } from './powerPlot.js';

export const accountView = String.raw`
  const renderPowerView = (() => {
    const days = document.querySelectorAll('#view-power [data-window-days]');
    const size = 5;
    let owner, room, period = 30, page = 0, records = [], points = [];
    const part = (label, value) => el('div',{},[text('utility-key',label),named('strong','',value)]);
    const number = (value,unit,id) => {
      const fig = figures(value,unit);
      animateFigure(fig,'energy:'+id,value,unit);
      return fig;
    };
    function displayDate(value) {
      return String(value || '—').replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
    }
    function currentTrend() {
      const trend = state.powerTrend;
      return room && trend?.roomName && trend.roomName!==room ? null : trend;
    }
    function balances(power, card) {
      const meter = $('energyReadout'), wallet = $('ecardDetailList');
      if (power) {
        const available = power.estimatedDaysRemaining ?? currentTrend()?.estimatedDaysRemaining;
        const label = el('div',{className:'utility-key'},['剩余电量']);
        if (power.live === false) label.append(text('utility-state','上次记录'));
        meter.replaceChildren(label,number(power.remainingEnergyKwh?.toFixed(1) ?? '—','度','kwh'),
          el('div',{className:'utility-facts'},[
            part('电费余额',money(power.remainingMoneyCny)),
            part('预计可用',available == null ? '待估算' : available+' 天')
          ]));
      } else {
        meter.replaceChildren(named('strong','utility-missing','暂无电量数据'),
          text('utility-key',state.isStatic ? '快照中没有电费记录' : '点击「查询电费」获取读数'));
      }
      if (card) {
        const status = text('utility-state',card.statusText || '状态未知');
        if (card.statusText === '正常') status.classList.add('good');
        if (Number(card.statusCode) === 2 || /挂失|冻结|停用/.test(card.statusText)) status.classList.add('warn');
        wallet.replaceChildren(el('div',{className:'utility-key'},['当前余额',status]),
          number(money(card.balanceCny),'','balance'),
          el('div',{className:'utility-facts'},[
            part('卡号',card.cardNo || '—'),part('有效期',displayDate(card.validUntil))
          ]));
      } else {
        wallet.replaceChildren(named('strong','utility-missing','暂未获取一卡通信息'),
          text('utility-key',state.isStatic ? '快照中没有校园卡记录' : '请检查登录状态后刷新数据'));
      }
    }

    function history() {
      const container = $('powerHistoryTable');
      const pages = Math.ceil(records.length/size);
      page = Math.max(0,Math.min(page,pages-1));
      const total = currentTrend()?.sampleCount;
      $('powerCount').textContent = total>records.length && records.length
        ? '最近 '+records.length+' 次 · 累计 '+total+' 次'
        : records.length ? '共 '+records.length+' 次采样' : '';
      const prev = $('powerPrev'), next = $('powerNext');
      prev.parentElement.hidden = pages<=1;
      if (!pages) return empty(container,'history','暂无电量记录');
      const head = el('thead',{},[el('tr',{},['采样时间','剩余电量','电费余额'].map(v=>el('th',{scope:'col',text:v})))]);
      const body = el('tbody');
      for (const row of records.slice(page*size,(page+1)*size)) {
        const time = el('time',{dateTime:row.stamp || row.date},[
          text('',row.date),row.stamp ? text('utility-hour',row.stamp.slice(11,19)) : null
        ]);
        body.append(el('tr',{},[el('td',{},[time]),
          el('td',{},[row.remainingEnergy.toFixed(2),text('',' 度')]),
          el('td',{text:money(row.remainingMoney)})]));
      }
      container.replaceChildren(el('table',{'aria-label':'宿舍电量采样记录（北京时间）'},[head,body]));
      prev.disabled = page === 0;
      next.disabled = page+1 === pages;
      $('powerPage').textContent = (page+1)+' / '+pages;
    }
    $('powerPrev').onclick = ()=>{page--;history();};
    $('powerNext').onclick = ()=>{page++;history();};

    ${powerPlot}

    function showPeriod(n) {
      period = n;
      for (const button of days) button.setAttribute('aria-pressed',String(Number(button.dataset.windowDays)===n));
      $('view-power').querySelector('.utility-period').classList.toggle('short',n===7);
      drawChart();
    }
    for (const button of days) button.onclick = ()=> showPeriod(Number(button.dataset.windowDays));

    return function renderPowerView() {
      const {power,ecard,principal} = state.brief || {};
      const trend = state.powerTrend;
      const nextRoom = power?.roomName || trend?.roomName;
      if (principal !== owner || nextRoom !== room) {
        owner = principal;
        room = nextRoom;
        page = 0;
        period = 30;
      }
      balances(power,ecard);
      // Some older snapshots have just the Beijing date. Never invent a time for them.
      records = (state.powerHistory || [])
        .filter(s=>(!room || !s.roomName || s.roomName===room) && Number.isFinite(s.remainingEnergy))
        .map(s=>{
          const local = new Date(s.ts+28800000);
          const stamp = Number.isFinite(s.ts) && Number.isFinite(local.getTime()) ? local.toISOString().slice(0,19)+'+08:00' : '';
          return {...s,stamp,date:stamp.slice(0,10) || s.date};
        }).filter(s=>s.date).sort((a,b)=>(b.stamp || b.date).localeCompare(a.stamp || a.date));
      history();
      // A demo or an older local cache may have individual readings but no trend report.
      const byDay = new Map();
      for (const s of records) {
        if (!byDay.has(s.date)) byDay.set(s.date,{date:s.date,
          remainingEnergyKwh:s.remainingEnergy,remainingMoneyCny:s.remainingMoney});
      }
      for (const p of currentTrend()?.dailyPoints || []) {
        if (Number.isFinite(p.remainingEnergyKwh)) byDay.set(p.date,p);
      }
      points = [...byDay.values()].sort((a,b)=>a.date.localeCompare(b.date));
      showPeriod(period);
    };
  })();
`;
