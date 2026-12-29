export const living = String.raw`
  function houseReport(members,items){
    const net=new Map(members.map(s=>[s,0]));
    const credit=(who,amt)=>net.set(who,(net.get(who)||0)+amt);
    let total=0;
    for(const b of items){
      if(!b.people.length)continue;
      credit(b.by,b.cents);
      if(b.type!=='结算')total+=b.cents;
      b.people.forEach((s,i)=>credit(s,-Math.floor(b.cents/b.people.length)-Number(i<b.cents%b.people.length)));
    }
    const from=[...net].filter(x=>x[1]<0),to=[...net].filter(x=>x[1]>0),moves=[];
    for(const a of from)for(const b of to){
      const cents=Math.min(-a[1],b[1]);
      if(cents>0){moves.push({by:a[0],people:[b[0]],cents});a[1]+=cents;b[1]-=cents;}
    }
    return {net,moves,total};
  }
  const yuan=c=>'¥'+(c/100).toFixed(2);
  panels.house=()=>{
    if(layout.private){main.append(help('退出隐私模式后查看分摊信息。'));return;}
    const account=owner;
    const {members=[],items=[]}=prefs.house||{};
    const saveHouse=(people,rows)=>{
      if(account===owner&&!layout.private&&savePersonal('house',{members:people,items:rows}))open('house');
    };
    const names=inp('text',members.join('、'),{maxlength:240,placeholder:'成员昵称，用顿号分隔'});
    const saveMembers=btn('保存成员',()=>{
      const list=Array.from(new Set(names.value.split(/[，,、]/).map(v=>v.trim()).filter(Boolean)));
      if(list.length<2||list.length>12||list.some(s=>s.length>20))return notifyUI('请填写 2 至 12 位成员，每个昵称不超过 20 字。');
      if(items.some(i=>!list.includes(i.by)||i.people.some(p=>!list.includes(p))))return notifyUI('账本仍有这位成员的记录，请保留昵称。');
      saveHouse(list,items);
    });
    const report=houseReport(members,items);
    const body=box('pulse-panel desk-sensitive',
      box('pulse-head',box('',node('small','共同支出 · '+members.length+' 人'),node('h3',yuan(report.total))),
        flex(btn('轮值与实时协作',()=>open('availability')),btn('宿舍用电',()=>leaveFor('bill')))),
      flex(label('室友',names),saveMembers));
    main.append(body);
    if(!members.length){body.append(help('先添加室友昵称，再按实际参与人分摊水电费或采购支出。'));return;}
    const by=select(members.map(k=>[k,k]),members[0],'垫付人');
    const kind=select(['电费','水费','公共用品','其他'].map(k=>[k,k]),'电费','支出类型');
    const amount=inp('number','',{min:.01,max:100000,step:.01,placeholder:'金额'});
    const day=inp('date',nowDay,{max:nowDay});
    const note=inp('text','',{maxlength:80,placeholder:'用途（选填）'});
    const participants=members.map(s=>{const c=inp('checkbox','');c.checked=true;return [s,c];});
    function add(details){
      if(items.length>=512||items.length>=500&&details.type!=='结算')return notifyUI('账本已满，请先完成结算，导出对账单后归档。');
      saveHouse(members,[{...details,id:crypto.randomUUID()},...items]);
    }
    const record=btn('记一笔',()=>{
      const people=participants.filter(x=>x[1].checked).map(x=>x[0]);
      if(!people.length||!amount.value||!amount.validity.valid||!examDate(day.value)||day.value>nowDay)return notifyUI('请核对日期、金额和参与人。');
      add({date:day.value,by:by.value,type:kind.value,cents:Math.round(+amount.value*100),people,note:note.value.trim()});
    },'primary');
    body.append(box('pulse-form',label('日期',day),label('垫付人',by),label('类别',kind),label('金额（元）',amount),label('说明',note),flex(record)),
      flex(node('small','参与分摊'),...participants.map(([name,c])=>label(name,c))),
      help('按分均摊，零头按所列顺序分配。仅在本机记账，确认已转账后再登记结算。'),
      table(['成员','实际垫付','应收 / 应付'],[...report.net].map(([s,n])=>[s,yuan(items.filter(i=>i.type!=='结算'&&i.by===s).reduce((x,i)=>x+i.cents,0)),n===0?'结清':(n<0?'付 ':'收 ')+yuan(Math.abs(n))])));
    for(const m of report.moves){
      const desc=m.by+' → '+m.people[0]+' · '+yuan(m.cents);
      body.append(line(desc,'建议结算',btn('登记已转账',async()=>{
        if(await askConfirm('确认已转账？',desc+'，只更新本机账本。','已转账',false))add({...m,type:'结算',date:nowDay,note:''});
      })));
    }
    body.append(flex(node('strong','流水 · '+items.length),btn('导出对账单',async()=>{
      if(!await askConfirm('导出明文账单？','文件含成员昵称、明细与应收应付，请仅分享给相关成员。','导出',false)||owner!==account||layout.private)return;
      const body=['宿舍账单 '+nowDay,...items.map(i=>[i.date,i.type,i.by,yuan(i.cents),i.people.join('、'),i.note].join(' · ')),
        ...report.moves.map(m=>m.by+' → '+m.people[0]+' '+yuan(m.cents))];
      saveBlob(new Blob([body.join('\n')],{type:'text/plain;charset=utf-8'}),'宿舍对账单-'+nowDay+'.txt');
    })));
    if(items.length&&!report.moves.length)body.append(btn('清空已结清账本',async()=>{
      if(await askConfirm('清空已结清账本？','请先导出对账单，清空后无法撤回。成员名单保留。','确认清空',true))saveHouse(members,[]);
    }));
    for(const i of items)body.append(line(i.by+' · '+i.type+' '+yuan(i.cents),[i.date,i.people.join('、'),i.note].filter(Boolean).join(' · '),
      btn('撤销',async()=>{if(await askConfirm('撤销这条记录？',i.by+' · '+yuan(i.cents),'撤销',true))saveHouse(members,items.filter(x=>x.id!==i.id));})));
  };
  function mealSummary(spent){
    const totals=new Map(),shops=new Map();
    for(const r of spent){
      if(!/餐饮|食堂|餐厅|学生餐|膳食/.test(r.cat+' '+r.desc))continue;
      const time=r.time||'',h=time?parseInt(time,10):-1;
      const meal=h<0?'时间未知':h<5?'夜宵':h<10?'早餐':h<15?'午餐':h<21?'晚餐':'夜宵';
      for(const [group,k] of [[totals,meal],[shops,r.desc||'未注明']]){
        const t=group.get(k)||[0,0];t[0]++;t[1]+=r.amt;group.set(k,t);
      }
    }
    return {totals,shops};
  }
  function cashTools(campus,range){
    const panel=el('details',{className:'bill-panel pulse-panel desk-sensitive'},[node('summary','三餐与储蓄计划 · 补记其他支出')]);
    const target=inp('number',prefs.spendTarget||'',{min:0,max:100000,step:.01,placeholder:'每月预留金额'});
    const date=inp('date',nowDay,{max:nowDay}),time=inp('time',nowTime);
    const type=select([['餐饮','餐饮'],['交通','交通'],['购物','购物'],['其他','其他']],'餐饮','用途');
    const desc=inp('text','',{maxlength:80,placeholder:'如 手机支付午餐'}),amt=inp('number','',{min:.01,max:100000,step:.01});
    const body=box('pulse-list');
    const account=owner;
    const update=(k,v)=>{
      if(account!==owner||layout.private||!savePersonal(k,v))return false;
      draw();
      return true;
    };
    panel.append(flex(label('每月储蓄目标（元）',target),btn('保存目标',()=>{
      if(!target.value||!target.validity.valid)return notifyUI('请核对金额，填 0 取消。');
      update('spendTarget',Math.round(+target.value*100)/100);
    })),box('pulse-form',label('日期',date),label('时间',time),label('用途',type),label('金额（元）',amt),label('商户或说明',desc),btn('补记支出',()=>{
      if(!amt.value||!amt.validity.valid||!validTime(time.value)||!examDate(date.value)||date.value>nowDay)return notifyUI('请核对日期、时间和金额。');
      if((prefs.pocket||[]).length>=600)return notifyUI('补记已满 600 条。');
      if(!update('pocket',[{id:crypto.randomUUID(),date:date.value,time:time.value,cat:type.value,desc:desc.value.trim(),amt:Math.round(+amt.value*100)},...(prefs.pocket||[])]))return;
      amt.value='';desc.value='';
    },'primary')),body);
    function draw(){
      const extra=(prefs.pocket||[]).filter(r=>r.date>=range.from&&r.date<=range.to);
      const all=[...campus,...extra], sum=items=>items.reduce((s,r)=>s+r.amt,0);
      const {totals,shops}=mealSummary(all);
      const week=dayShift(nowDay,-weekDay(nowDay));
      const month=nowDay.slice(0,7);
      const used=sum(all.filter(r=>r.date.startsWith(month)&&r.date<=nowDay));
      const end=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate();
      const net=prefs.budget?Math.round((prefs.budget-(prefs.spendTarget||0))*100)-used:null;
      const ok=monthComplete(range)&&campus.length>0&&net!==null;
      const tableRows=group=>[...group].sort((a,b)=>b[1][1]-a[1][1]).map(([k,[n,c]])=>[k,n,yuan(c),yuan(Math.round(c/n))]);
      body.replaceChildren(help('仅汇总查询区间内的一卡通已知支出与本机补记。餐次按交易时间估计。补记不改变官方流水。'),
        stats([['本周已知',yuan(sum(all.filter(r=>r.date>=week&&r.date<=nowDay)))],['本月已知',yuan(used)],['储蓄后每日可用',ok?yuan(Math.max(0,Math.floor(net/(end-Number(nowDay.slice(-2))+1)))):'—']]),
        help(ok?(net<0?'已超出预留后的额度 '+yuan(-net):'预留后剩余 '+yuan(net)):'需设置预算并查询完整本月流水后估算。'));
      if(totals.size)body.append(table(['餐次','笔数','合计','笔均'],tableRows(totals)),table(['餐饮商户','笔数','合计','笔均'],tableRows(shops).slice(0,15)));
      for(const r of extra)body.append(line(r.desc||r.cat,r.date+' '+r.time+' · '+yuan(r.amt),btn('删除补记',()=>update('pocket',prefs.pocket.filter(x=>x.id!==r.id)))));
    }
    panel.addEventListener('budgetchange',draw);draw();return panel;
  }
`;
