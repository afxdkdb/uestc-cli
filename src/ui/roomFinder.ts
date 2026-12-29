// The room query lives inside the desk closure alongside the agenda and date helpers.
export const roomFinder = String.raw`
  panels.room = (keyword = '') => {
    const suggested = keyword && typeof keyword === 'object' ? keyword : null;
    const startKey = typeof keyword === 'string' ? keyword : '';
    const account = owner;
    const campus = select([['', '全部校区'],['清水河','清水河'],['沙河','沙河'],['海南','海南']],
      suggested?.campus || '', '校区');
    const date = inp('date', suggested?.date || bj().slice(0,10), {'aria-label':'自习日期'});
    const building = inp('search', startKey, {placeholder:'楼栋或教室，如品 C', 'aria-label':'楼栋或教室'});
    const choices = PERIODS.map(([i, s]) => [i, '第 ' + i + ' 节 · ' + s]);
    const first = select(choices, suggested?.first || '1', '开始节次');
    const last = select(choices, suggested?.last || '1', '结束节次');
    const custom = inp('text', '', {placeholder:'校区编号', inputmode:'numeric', maxlength:10});
    const buildingId = inp('text', '', {placeholder:'楼栋编号', inputmode:'numeric', maxlength:10});
    const ids = el('details', {className:'rf-advanced'}, [
      node('summary','按教务编号查询'),flex(label('校区',custom),label('楼栋',buildingId)),
      help('按楼栋编号查询需额外权限。清空编号可恢复全校查询。'),
    ]);
    const clean = name => String(name).normalize('NFKC').toUpperCase().replace(/[\s()·._—-]/g,'')
      .replace(/品(?:学楼?|楼)/g,'品').replace(/品([A-D])(?:区|座)?/g,'品$1');
    const isC = r => /品C(?:\d|$)/.test(clean(r.name));
    let scope = suggested || startKey ? 'all' : 'c';
    let session = suggested, requested, queried = false, rooms = [], page = 1;
    const pageSize = 10;
    const withIcon = (button,key) => {button.prepend(icon(key));return button;};
    const hints = box('rf-hints desk-sensitive');
    const msg = el('div',{className:'rf-message',role:'status'});
    const out = box('rf-output'), count = node('span','','rf-total');
    const duration = select([['2','2 小时'],['3','3 小时'],['4','4 小时']],'2','自习时长');
    const recommend = withIcon(btn('按课表推荐', () => {
      hints.replaceChildren();
      if(!date.value) {hints.append(help('请先选择自习日期。'));return;}
      const slots = freeSessions(date.value, Number(duration.value));
      if (!slots.length) hints.append(help('当天没有符合要求的空档，试试其他日期或时长。'));
      for (const slot of slots) {
        const b = btn(slot.from + '–' + slot.to + (slot.near ? ' · 靠近' + slot.near : ''), () => {
          if (search.disabled) return;
          first.value = slot.first;
          last.value = slot.last;
          session = slot;
          scope = 'all';
          building.value = '';
          for (const child of hints.querySelectorAll('button')) child.setAttribute('aria-pressed', String(child===b));
          load();
        });
        hints.append(b);
      }
      if(slots.length) hints.append(help('按空档覆盖的教学节次查询，优先显示下一节课附近的教室。'));
    },'rf-recommend'),'sparkle');
    const join = withIcon(btn('约同学自习',()=>open('availability')),'people');
    duration.onchange = () => {hints.replaceChildren(); if(session) invalidate();};
    const title = main.querySelector('h2');
    const header = box('rf-heading',title,box('rf-actions',duration,recommend,join));
    const now = withIcon(btn('查当前或下一节',current,'rf-now'),'history');
    const search = withIcon(btn('查询空教室',load,'primary rf-search'),'search');
    const time = node('strong',''), tag = node('span','','rf-when');
    const periodBar = el('div',{className:'rf-periods',role:'group','aria-label':'快速查询单节空教室'});
    for(const [n,t] of PERIODS) {
      const b = btn('',()=>{
        if(search.disabled) return;
        first.value = last.value = n;
        session = null;
        hints.replaceChildren();
        load();
      });
      b.append(node('b',n),node('small',t));
      b.setAttribute('aria-label','查询第 '+n+' 节 '+t);
      periodBar.append(b);
    }
    function updateTime(){
      const today = bj().slice(0,10);
      const day = date.value===today?'今天':date.value===dayShift(today,1)?'明天':date.value.slice(5).replace('-','月')+'日';
      const from = session?.from || periodStart(+first.value);
      const to = session?.to || clock(minute(periodStart(+last.value))+45);
      time.textContent = from + ' – ' + to;
      tag.textContent = date.value ? day+' · 第 '+first.value+(first.value===last.value?'':'–'+last.value)+' 节' : '请选择日期';
      Array.from(periodBar.children).forEach((b,i)=>{
        b.setAttribute('aria-pressed',String(i+1>=+first.value && i+1<=+last.value));
        b.disabled = search.disabled;
      });
    }
    const panel = box('rf-panel',
      box('rf-top',box('rf-time',time,tag),now),
      periodBar,
      box('rf-fields',date,first,node('span','至'),last,search));
    const tabs = box('rf-tabs');
    const groups = [['c','品 C'],['all','全部教室'],['fav','我的收藏']];
    for(const [key,text] of groups){
      const b = btn(text,()=>{
        scope = key;
        building.value = '';
        if(key==='c') campus.value = '';
        page = 1;
        render();
      });
      b.dataset.scope = key;
      if(key==='fav') b.prepend(icon('star'));
      tabs.append(b);
    }
    const bar = box('rf-bar',tabs,box('rf-filter',campus,box('rf-keyword',icon('search'),building)));
    const footer = box('rf-foot',box('rf-source',icon('info'),node('span','核对本科排课、个人考试和已批借用。未排课的教室也可能临时占用，请现场核实。')),ids);
    const finder = box('room-finder',header,panel,hints,bar,msg,out,footer);
    main.append(finder);
    const holds = () => (Array.isArray(prefs.roomHolds) ? prefs.roomHolds : []).filter(h =>
      h?.date >= bj().slice(0, 10) && Number.isInteger(h.start) && Number.isInteger(h.end) &&
      h.start >= 1 && h.start <= h.end && h.end <= 12);
    const changeHolds = items => { prefs.roomHolds = items; save(); render(); };
    const matches = (r,h) => h.name === r.name && h.campus === r.campus;
    function availability(r){
      if (/已占用|不可用|使用中|不空闲/.test(r.status)) return 'taken';
      if (campus.value && !r.campus && !custom.value || /未知|待定/.test(r.status)) return 'unknown';
      return '';
    }
    const longest=inp('checkbox','');
    longest.onchange=()=>{page=1;render();};
    const uninterrupted=new Map();
    function freeRun(room,marked){
      if(!room.schedule||availability(room))return null;
      const start=+first.value;
      let end=start-1;
      for(let n=start;n<=12;n++){
        if(room.slots.has(n)||marked.some(h=>matches(room,h)&&h.start<=n&&h.end>=n))break;
        end=n;
      }
      if(end<+last.value)return null;
      const stop=minute(periodStart(end))+45;
      const from=Math.max(minute(session?.from||periodStart(start)),requested.date===nowDay?minute(nowTime):0);
      if(from>=stop)return null;
      const crosses=start<=4&&end>4||start<=8&&end>8;
      return {end,until:clock(stop),duration:stop-from,crosses};
    }
    function card(r,marked,fav){
      const flag = availability(r);
      const slots = new Map(r.slots);
      for (const h of marked.filter(h=>matches(r,h)))
        for(let i=h.start;i<=h.end;i++) if(!slots.has(i))slots.set(i,'已标记');
      const stamp = node('span',flag==='taken'?'占用':flag?'待核实':r.schedule?'未排课':'空闲','desk-room '+flag);
      const saved = fav.includes(r.name);
      const star = withIcon(btn('',()=>{
        prefs.rooms = saved ? fav.filter(v=>v!==r.name) : [...fav,r.name];
        save();
        render();
        const target = Array.from(out.querySelectorAll('.rf-star')).find(b=>b.dataset.room===r.name);
        (target || tabs.querySelector('[aria-pressed=true]')).focus({preventScroll:true});
      },'rf-star'),'star');
      star.dataset.room = r.name;
      star.setAttribute('aria-label',(saved?'取消收藏':'收藏')+r.name);
      star.title = saved?'取消收藏':'收藏';
      star.setAttribute('aria-pressed',String(saved));
      const next = PERIODS.find(([n])=>+n>+last.value && slots.has(+n));
      const description = r.schedule ? [r.campus, next ? next[1]+' 起'+slots.get(+next[0]) : '之后未见排课'].filter(Boolean).join(' · ') : r.text;
      const item = box('rf-card',box('rf-card-head',node('strong',r.name),stamp,star),node('div',description,'rf-detail'));
      const run=uninterrupted.get(r);
      if(run)item.append(node('small','排课空档至 '+run.until+' · '+run.duration+' 分钟'+(run.crosses?'（含用餐时段）':''),'rf-duration'));
      if(!flag){
        const details = roomTimeline(r.name,requested,first.value,last.value,r.schedule?slots:null);
        const summary = details.querySelector('summary');
        summary.replaceChildren(node('span','全天节次'),icon('chevron'));
        summary.setAttribute('aria-label',r.name+' · 全天节次');
        if(r.schedule){
          const timeline = box('rf-strip');
          timeline.setAttribute('aria-hidden','true');
          for(const [n,t] of PERIODS){
            const state = slots.get(+n);
            const active = +n>=+first.value && +n<=+last.value;
            const step = node('span',n,active?'chosen':state?'busy':'');
            step.title = '第 '+n+' 节 · '+t+' · '+(state || '未排课');
            timeline.append(step);
          }
          summary.prepend(timeline);
        }
        const add = withIcon(btn('加入自习日程',()=>open('reviewTask',{
          name:'自习 · '+r.name,kind:'其他',date:requested.date,place:r.name,
          from:session?.from || periodStart(+first.value),to:session?.to || clock(minute(periodStart(+last.value))+45),
        }),'rf-add'),'calendar');
        const actions = box('rf-card-actions',add);
        if(requested.date >= bj().slice(0,10))
          actions.append(btn('标记占用',()=>changeHolds([...holds(),{
            date:requested.date,name:r.name,campus:r.campus,start:+first.value,end:+last.value,
          }]),'rf-hold'));
        const roomKey=JSON.stringify([r.campus||'',r.name]);
        const prior=prefs.roomNotes?.[roomKey]||{};
        const walk=inp('number',prior.walk??'',{min:0,max:180,step:1,placeholder:'步行分钟','aria-label':'步行分钟'});
        const quiet=select([['','安静度未知'],['静','安静'],['中','适中'],['闹','嘈杂']],prior.quiet||'','安静程度');
        const tags=['有插座','有空调','常坐'].map(t=>{const c=inp('checkbox','');c.checked=prior.tags?.includes(t)||false;return [t,c];});
        const note=el('details',{className:'rf-room-note'},[node('summary',[prior.walk!=null?'步行约 '+prior.walk+' 分钟':'',prior.quiet&&'安静度 '+prior.quiet,...(prior.tags||[])].filter(Boolean).join(' · ')||'记录教室体验'),
          flex(walk,quiet),flex(...tags.map(([t,c])=>label(t,c))),btn('保存体验',()=>{
            if(!walk.validity.valid||layout.private)return notifyUI('请核对步行时间与隐私模式。');
            const copy={...prefs.roomNotes,[roomKey]:{quiet:quiet.value,tags:tags.filter(v=>v[1].checked).map(v=>v[0]),walk:walk.value?+walk.value:null}};
            if(Object.keys(copy).length>300)return notifyUI('最多记录 300 间教室。');
            if(savePersonal('roomNotes',copy))render();
          })]);
        if(run&&requested.date+run.until>nowDay+nowTime){
          const current=prefs.roomAlarm;
          const active=current?.name===r.name&&current.date===requested.date&&current.until===run.until;
          note.append(btn(active?'取消离场提醒':'结束前 10 分钟提醒',()=>{
            if(savePersonal('roomAlarm',active?null:{name:r.name,date:requested.date,until:run.until})){
              notifyUI(active?'已取消':'保留最近设置的一处提醒。后台通知需启用提醒并保持控制台运行。');render();
            }
          }));
        }
        item.append(details,actions,note);
      }
      return item;
    }
    function render(){
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(scope===b.dataset.scope));
      updateTime();
      out.replaceChildren();
      if(!queried)return;
      const fav = prefs.rooms || [];
      const marked = holds().filter(h=>h.date===requested.date);
      const key = clean(building.value);
      const filtered = rooms.filter(r=>
        !marked.some(h=>matches(r,h) && h.start<=+last.value && h.end>=+first.value) &&
        (!campus.value || !r.campus || r.campus.includes(campus.value)) &&
        clean(r.schedule?r.name:r.text).includes(key));
      const list = filtered.filter(r=>scope==='fav'?fav.includes(r.name):scope==='c'?isC(r):true);
      const rank = r => (availability(r)?4:0)+(session?.near&&!r.name.includes(session.near)?2:0)+(isC(r)?0:1);
      uninterrupted.clear();
      for(const room of list){
        const run=freeRun(room,marked);
        if(run)uninterrupted.set(room,run);
      }
      const duration=r=>uninterrupted.get(r)?.duration||0;
      const rating=r=>{const t=prefs.roomNotes?.[JSON.stringify([r.campus||'',r.name])];
        return (t?.tags?.includes('常坐')?-200:0)+(t?.walk??181);};
      list.sort((a,b)=>(longest.checked?duration(b)-duration(a):0)||rank(a)-rank(b)||rating(a)-rating(b));
      if(marked.length){
        const hidden = box('rf-holds',node('strong','本机已标记'));
        for(const h of marked)
          hidden.append(btn(h.name+' · 第 '+h.start+'–'+h.end+' 节 · 撤销',
            ()=>changeHolds(holds().filter(item=>item!==h))));
        out.append(hidden);
      }
      const heading = node('h3',scope==='c'?'品学楼 C 区':scope==='fav'?'常用自习室':campus.value || '全部校区');
      count.textContent = '匹配 '+list.length+' 间';
      const top = box('rf-results room-page',heading,count);
      if(list.some(r=>r.schedule && !availability(r)))top.append(box('rf-legend',
        node('span','所选','rf-key'),node('span','未排课','rf-key free'),node('span','有安排','rf-key busy')));
      out.append(top);
      if(!list.length){
        const empty = box('rf-empty',icon(scope==='fav'?'star':'search'),
          node('strong',scope==='fav'&&!fav.length?'还没有收藏的教室':'当前条件下没有匹配的教室'),
          help(scope==='fav'&&!fav.length?'点击教室右上角的星号，下次可直接查看。':'可切换节次或查看其他楼栋，缺少排课记录时无法判断是否可用。'));
        if(scope!=='all' || key || campus.value)empty.append(btn('查看全部教室',()=>{
          campus.value = '';tabs.querySelector('[data-scope=all]').click();
        },'selected'));
        out.append(empty);
        return;
      }
      if(uninterrupted.size){
        const sorted=[...uninterrupted.keys()].sort((a,b)=>duration(b)-duration(a)||rank(a)-rank(b));
        const firstRoom=sorted[0];
        const run=uninterrupted.get(firstRoom);
        const same=sorted.slice(1).filter(r=>r.campus===firstRoom.campus&&r.name!==firstRoom.name).slice(0,2);
        const tip=box('rf-longest',
          box('',node('small','最长排课空档'),node('strong',firstRoom.name+' · 至 '+run.until),
          help(same.length?'备选  '+same.map(r=>r.name+' 至 '+uninterrupted.get(r).until).join('、'):'暂无同校区备选教室')),
          label('按空档时长排序',longest));
        out.append(tip,help('按当天排课和已知借用估算，含课间和午晚休。教室是否开放请现场确认。'));
      }
      const floors=new Map();
      for(const row of list){
        if(availability(row))continue;
        const m=clean(row.name).match(/^(.*?)([1-9]\d?)\d{2}[A-Z]?$/);
        if(!m || !m[1])continue;
        const label=m[1]+' · '+m[2]+' 楼';
        if(!floors.has(label))floors.set(label,[]);
        floors.get(label).push(row);
      }
      if(floors.size>1){
        const group=box('room-floors');
        const info=el('details',{className:'rf-floor-summary'},[node('summary','按楼层查看 · '+floors.size+' 个楼层'),group,
          help('按教室编号推测楼层，仅统计当前结果中未标为占用或待核实的教室，实际开放请现场确认。')]);
        const names=node('p','','desk-help');
        const sorted=[...floors].sort((a,b)=>b[1].length-a[1].length);
        for(const [k,values] of sorted){
          const b=btn(k+' · '+values.length+' 间',()=>{
            for(const child of group.children)child.setAttribute('aria-pressed',String(child===b));
            names.textContent=values.map(v=>v.name).join('、');
          });
          group.append(b);
        }
        info.append(names);
        out.append(info);
      }
      const pages = Math.ceil(list.length/pageSize);
      page = Math.min(page,pages);
      if(pages>1){
        const turn = step=>{
          page+=step;render();
          out.querySelector('.room-page').scrollIntoView({block:'nearest'});
        };
        const prev=btn('上一页',()=>turn(-1)),next=btn('下一页',()=>turn(1));
        prev.disabled=page===1;next.disabled=page===pages;
        top.append(prev,el('span',{text:page+' / '+pages,'aria-live':'polite'}),next);
      }
      const grid = box('rf-grid');
      for(const r of list.slice((page-1)*pageSize,page*pageSize))grid.append(card(r,marked,fav));
      out.append(grid);
    }
    building.oninput = () => {
      if(building.value.trim())scope = 'all';
      page = 1; render();
    };
    campus.onchange = () => {
      if(scope==='c' && campus.value && campus.value!=='清水河')scope = 'all';
      page=1;render();
    };
    function invalidate(){
      session=null; requested=null; queried=false;
      hints.replaceChildren();
      msg.textContent='条件已更改，请重新查询。';
      render();
    }
    for(const f of [date,custom,buildingId]) f.onchange=()=>{
      if(f!==date && f.value)scope='all';
      invalidate();
    };
    first.onchange=()=>{if(+first.value>+last.value)last.value=first.value;invalidate();};
    last.onchange=()=>{if(+first.value>+last.value)first.value=last.value;invalidate();};
    function current(){
      if(search.disabled)return;
      const t=bj();
      const slot=PERIODS.find(([,start])=>minute(start)+45>minute(t.slice(11,16)));
      date.value=dayShift(t.slice(0,10),slot?0:1);
      first.value=last.value=slot?.[0] || '1';
      session=null;hints.replaceChildren();
      load();
    }
    building.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(!queried)load();}
    };
    function loginPrompt(){
      msg.replaceChildren();
      const login=withIcon(btn('登录校园账号',()=>{
        modal.close();
        $('loginButton').click();
      },'selected'),'person');
      out.replaceChildren(box('rf-empty',icon('cap'),node('strong','登录后查看教室安排'),
        help('需要教务系统确认排课。登录后再次打开自习室，即可查询品学楼 C 区。'),login));
    }
    async function load(){
      if(search.disabled)return;
      if(!date.value || !first.value || !last.value || +last.value<+first.value){
        msg.textContent='请核对日期和节次顺序';return;
      }
      const query={date:date.value,sections:first.value+'-'+last.value,campus:custom.value,building:buildingId.value};
      requested=query;page=1;queried=false;rooms=[];
      if(!state.mode && (state.health==='signed-out' || state.health==='expired')){
        render();loginPrompt();return;
      }
      search.disabled=now.disabled=true;
      out.setAttribute('aria-busy','true');
      msg.textContent=buildingId.value?'正在按楼栋编号查询…':'正在核对'+(scope==='c'?'品学楼 C 区':'教室')+'排课…';
      render();
      try{
        const res=await get('rooms',query);
        if(requested!==query || account!==owner || !finder.isConnected || view!=='room')return;
        rooms=res.rooms.map(r=>{
          const schedule=r['状态']==='未排课';
          const pick=pat=>String(Object.entries(r).find(([k])=>pat.test(k))?.[1] || '');
          const slots=new Map();
          for(const kind of ['有课','考区','借用','考试']){
            for(const i of String(r[kind+'节次']||'').split(',').map(Number))
              if(i>=1 && i<=12)slots.set(i,kind);
          }
          const text=Object.entries(r).filter(([k])=>!k.endsWith('节次')).map(([,v])=>v).join(' · ');
          return {text,schedule,slots,name:pick(/教室名称|房间|地点|^教室$|教室号/) || text,
            campus:pick(/校区/) || text.match(/清水河|沙河|海南/)?.[0] || '',status:pick(/状态|占用/)};
        });
        queried=true;
        stamps.room=Date.now();
        msg.textContent=res.note || fmt(stamps.room)+' 查询 · 未返回的教室不推断为占用。';
        if(res.examNotice)msg.append(' ',el('a',{href:res.examNotice.url,target:'_blank',rel:'noopener noreferrer',
          text:'查看'+res.examNotice.title+'公告',className:'link'}));
        render();
      }catch(e){
        if(requested!==query || account!==owner || !finder.isConnected)return;
        if(!state.mode && e.kind==='unauthenticated'){
          if(e.authScope==='webvpn'){
            msg.textContent='查询教室前请先完成学校 WebVPN 验证。';
            academicHelp(msg,e);
          }else loginPrompt();
          return;
        }
        const message=String(e.message || '未收到教室安排，请稍后重试。').replace(/https?:\/\/\S+/g,'学校页面');
        msg.replaceChildren(document.createTextNode(message+' '),btn('重试',load,'selected'),el('a',{
          href:'https://eams.uestc.edu.cn/eams/home.action',target:'_blank',rel:'noopener noreferrer',text:'打开教务系统',className:'link',
        }));
      }finally{
        search.disabled=now.disabled=false;
        out.removeAttribute('aria-busy');
        updateTime();
      }
    }
    if(suggested){
      hints.append(help(suggested.from+'–'+suggested.to+(suggested.near?' · 优先显示'+suggested.near+'附近的教室':' · 按课表空档查询')));
      load();
    }else current();
  };
`;
