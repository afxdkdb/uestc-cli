// In the desktop IIFE. Native commands share the dashboard's origin-restricted
// channel. They contain neither WebView credentials nor assistant secrets.
export const mobileControls = String.raw`
  let mobileCallId = 0, mobileShortcut;
  const mobileCalls = new Map();
  function mobileReply(text) {
    if (typeof text !== 'string') return;
    if (text.startsWith('route:')) { phoneLaunch(text.slice(6)); return; }
    const match = /^device:(\d+):(.+)$/.exec(text);
    if (match) mobileCalls.get(Number(match[1]))?.(match[2]);
  }
  function phoneCommand(op, extra = {}) {
    const id = ++mobileCallId;
    const payload = JSON.stringify({op,id,...extra});
    if (!mobilePort) return Promise.resolve(mobileIos()?.postMessage({topic:'campus-device',payload}));
    return new Promise(resolve => {
      const timer = setTimeout(() => mobileCalls.get(id)?.('false'),120000);
      mobileCalls.set(id, value => {
        clearTimeout(timer);
        mobileCalls.delete(id);
        resolve(value === 'true' ? true : value === 'false' ? false : value);
      });
      try { mobilePort.postMessage('device:' + payload); }
      catch { mobileCalls.get(id)('false'); }
    });
  }
  function phoneLaunch(key) {
    if (!['plan','revision','room','knowledge','degree','todos'].includes(key)) return;
    if (!state.brief) { mobileShortcut = key; return; }
    mobileShortcut = undefined;
    if (typeof open === 'function' && typeof panels !== 'undefined' && panels[key]) open(key);
  }
  async function phoneCalendar(items, account, clear, now) {
    const start = now - (now + 28800000) % 86400000, end = start + 30 * 86400000;
    const hash = async text => {
      const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
      return Array.from(new Uint8Array(bytes).slice(0,16), n => n.toString(16).padStart(2,'0')).join('');
    };
    const data = {start,end,account:await hash('campus-calendar-v1|' + account),events:[]};
    if (clear) return data;
    const seen = new Set(), counts = new Map();
    for (const item of items) {
      if (item.id || item.done || !['课程','考试'].includes(item.kind) || !item.name) continue;
      const from = when(item.date,item.from), to = when(item.date,item.to);
      if (!(from >= start && from < end && to > from)) continue;
      const place = String(item.place || '').split('座位')[0].trim().slice(0,120);
      const base = JSON.stringify([item.kind,item.date,item.name]);
      const token = JSON.stringify([base,from,to,place]);
      if (seen.has(token)) continue;
      seen.add(token);
      const ordinal = (counts.get(base) || 0) + 1;
      counts.set(base,ordinal);
      data.events.push({from,to,place,title:(item.kind + ' · ' + item.name).slice(0,120),
        key:await hash(base + '|' + ordinal)});
      if (data.events.length > 250) throw Error('30 天内超过 250 项，已停止写入。');
    }
    return data;
  }
  // A calendar write replaces a whole 30-day range. Never mirror partial loads or an account switch.
  let calendarTimer,calendarWriting=false,calendarPending=false,calendarEpoch=0;
  const calendarSetting=a=>a+'-phone-calendar-v2';
  const calendarReady=()=>!!owner&&!state.mode&&state.health==='active'&&!layout.private&&!document.hidden&&
    !!(mobilePort||mobileIos())&&!!stamps.schedule&&
    (typeof pendingModules==='undefined'||(!pendingModules.has('schedule')&&!pendingModules.has('exams')))&&
    (typeof moduleErrors==='undefined'||(!moduleErrors.has('schedule')&&!moduleErrors.has('exams')));
  function scheduleCalendarMirror(){
    clearTimeout(calendarTimer);
    if(!calendarReady()||!read(calendarSetting(owner),{})?.on)return;
    const account=owner, generation=mobileGeneration,epoch=calendarEpoch;
    const alive=()=>account===owner&&generation===mobileGeneration&&calendarEpoch===epoch&&calendarReady()&&read(calendarSetting(account),{})?.on;
    calendarTimer=setTimeout(async()=>{
      if(!alive())return;
      if(calendarWriting){calendarPending=true;return;}
      calendarWriting=true;
      try{
        const data=await phoneCalendar(phoneAgenda(),account,false,Date.now());
        if(!alive())return;
        const saved=read(calendarSetting(account),{});
        const shape=await calendarShape(data);
        if(!alive())return;
        if(shape.hash===saved.hash){if(saved.review)store(calendarSetting(account),{...saved,review:false});return;}
        if(!data.events.length||calendarLoss(saved,shape)|| (saved.exams&&!stamps.exams)){
          if(!saved.review)notifyUI('课程或考试数量异常减少，已暂停覆盖。请在手机提醒中核对系统日历。');
          store(calendarSetting(account),{...saved,review:true});return;
        }
        if(!await phoneCommand('calendar',data))throw Error();
        if(alive())store(calendarSetting(account),{on:true,...shape,at:Date.now()});
      }catch{
        if(alive()){
          store(calendarSetting(account),{on:false});
          notifyUI('自动更新系统日历已暂停，请检查权限和课表后重新开启。');
        }
      }finally{
        calendarWriting=false;
        if(calendarPending){calendarPending=false;scheduleCalendarMirror();}
      }
    },1800);
  }
  // Compare only the overlapping days of the two rolling windows. No titles, rooms or seat numbers are stored.
  function calendarLoss(before,after){
    if(!before.counts)return !!(before.classes||before.exams);
    const count=(data,i)=>Object.entries(data.counts).reduce((sum,[day,pair])=>
      Number(day)>=Math.max(before.start,after.start)&&Number(day)<Math.min(before.end,after.end)?sum+pair[i]:sum,0);
    return [0,1].some(i=>{
      const old=count(before,i),next=count(after,i);
      return old>0 && (!next || (i===1 && next<old) || next*4<=old*3);
    });
  }
  async function calendarShape(data){
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)));
    const counts={};
    for(const event of data.events){
      const day=event.from-(event.from+28800000)%86400000;
      (counts[day]??=[0,0])[Number(event.title.startsWith('考试'))]++;
    }
    return {start:data.start,end:data.end,counts,hash:Array.from(new Uint8Array(bytes)).join('-'),classes:data.events.some(e=>e.title.startsWith('课程')),
      exams:data.events.some(e=>e.title.startsWith('考试'))};
  }
  function phoneDeviceControls(group, account, generation, available) {
    const current = () => account === owner && generation === mobileGeneration;
    const locked = inp('checkbox',''), capture = inp('checkbox',''), encrypted = inp('checkbox','');
    const report = help('正在检查系统通知设置…');
    const vaultMessage = help('仅在此设备加密保存当前账号的密钥和问答设置。关闭后删除已保存的配置。');
    locked.disabled = capture.disabled = encrypted.disabled = true;
    const status = async () => {
      try {
        const value = await phoneCommand('status');
        const flags = /^([01])([01])\/([01])\/(\d+)$/.exec(value);
        if (!flags) throw Error();
        if (!current()) return;
        locked.checked = flags[1] === '1';
        capture.checked = flags[2] === '1';
        locked.disabled = capture.disabled = false;
        report.textContent = (flags[3] === '1' ? '系统通知已允许' : '系统通知未开启') + ' · 已安排 ' + flags[4] + ' 条提醒';
      } catch { if (current()) report.textContent = '暂时无法读取系统设置，请重新打开偏好。'; }
    };
    const test = btn('发送测试通知', async () => {
      test.disabled = true;
      try {
        if (!await phoneCommand('test')) throw Error();
        notifyUI('已提交测试通知，请查看手机通知栏。');
      } catch { notifyUI('测试未发送，请先允许系统通知。'); }
      finally { test.disabled = false; status(); }
    });
    group.append(report,flex(btn('重新检查',status),test),node('h3','设备隐私'),
      label('回到应用时验证设备身份',locked),
      label(mobileIos() ? '录屏或共享屏幕时遮挡应用' : '阻止截屏、录屏和共享画面',capture),
      help('以上开关对本设备所有账号生效。应用锁使用已设置的系统解锁方式。' +
        (mobileIos() ? 'iOS 不支持阻止单次截屏。' : '部分系统录屏防护效果可能不同。')),
      label('在手机加密保存 DeepSeek 设置',encrypted),vaultMessage);
    status();
    for (const [control,op] of [[locked,'lock'],[capture,'capture']]) {
      control.onchange = async () => {
        control.disabled = true;
        try {
          if (!await phoneCommand(op,{enabled:control.checked})) throw Error();
        } catch { control.checked = !control.checked; notifyUI('设置未更改，请检查手机锁屏设置或重新验证。'); }
        finally { control.disabled = false; }
      };
    }
    async function vault(op) {
      if (!current() || !available) return;
      encrypted.disabled = true;
      try {
        const result = await apiPost('/api/mobile-vault',{op,owner:account});
        if (!current()) return;
        encrypted.checked = result.enabled === true;
        if (!result.available) throw Error();
        encrypted.disabled = false;
        if (op === 'enable') notifyUI('请在校园问答设置中重新填写密钥并保存。');
        if (op === 'disable') notifyUI('已清除本机保存的问答配置。');
      } catch {
        if (current()) {
          vaultMessage.textContent = '未能确认设备加密状态。请先解锁设备并重新打开偏好。';
          encrypted.checked = false;
        }
      }
    }
    vault('status');
    encrypted.onchange = () => {
      if (!encrypted.checked && !confirm('关闭后将删除当前账号已保存的 DeepSeek 密钥和设置，是否继续？')) {
        encrypted.checked = true;
        return;
      }
      vault(encrypted.checked ? 'enable' : 'disable');
    };
    const result = help('按北京时间更新从今天起 30 天内的课程与考试。系统日历可能同步到云端，开启隐私模式不会删除已写入的安排。');
    const sync = btn('更新系统日历', () => write(false), 'primary');
    const erase = btn('清除此范围', () => write(true));
    sync.disabled = !available || layout.private;
    erase.disabled = !available;
    const mirror=inp('checkbox','');
    const last=available?read(calendarSetting(account),{}):{};
    mirror.checked=last?.on===true;
    mirror.disabled=!available||layout.private;
    if(last?.review)result.textContent='部分安排缺失，自动更新已保留原记录。请核对后手动更新。';
    else if(last?.at)result.textContent+=' 上次写入 '+fmt(last.at);
    mirror.onchange=()=>{
      if(!current())return;
      if(!mirror.checked){calendarEpoch++;clearTimeout(calendarTimer);store(calendarSetting(account),{on:false});}
      else {mirror.checked=false;write(false,true);}
    };
    group.append(node('h3','系统日历'),result,flex(sync,erase),label('前台自动更新系统日历',mirror),
      help('仅在登录有效、应用可见时跟随本地安排更新。隐私模式暂停，清除此范围会同时关闭自动更新。'));

    async function write(clear,enable=false) {
      if (!current() || !available || (!clear && layout.private)) return;
      if(calendarWriting)return notifyUI('正在更新系统日历，请稍候。');
      calendarWriting=true;calendarEpoch++;clearTimeout(calendarTimer);
      sync.disabled = erase.disabled = mirror.disabled = true;
      try {
        const data = await phoneCalendar(phoneAgenda(),account,clear,Date.now());
        if (!current() || (!clear && layout.private)) return;
        const n = data.events.length;
        if (!clear && !n) { notifyUI('未找到时间完整的课程或考试，已保留原日历。'); return; }
        if (!confirm(clear ? '清除从今天起 30 天内本应用为当前账号写入的课程和考试？' :
                (enable?'开启自动更新并':'')+'课程 '+data.events.filter(e=>e.title.startsWith('课程')).length+' 项，考试 '+data.events.filter(e=>e.title.startsWith('考试')).length+' 项。按本地课表和考表更新 '+ n +' 项，替换从今天起 30 天内本应用为当前账号写入的安排。请先确认数据完整。系统日历可能同步至云端。继续吗？')) return;
        if (!await phoneCommand(clear ? 'clear' : 'calendar',data)) throw Error();
        if(current()){
          const shape=clear?null:await calendarShape(data);
          if(!current())return;
          const on=!clear&&(enable||mirror.checked);
          if(store(calendarSetting(account),clear?{on:false}:{on,...shape,at:Date.now()}))mirror.checked=on;
          else notifyUI('未能保存自动更新设置，请核对本机存储。');
        }
        if (current()) result.textContent = clear ? '已清除此账号未来 30 天的导入记录。' : '已更新系统日历，共 '+n+' 项。重复更新将按来源去重。';
      } catch { if (current()) notifyUI('日历操作未完成，请检查读写授权和可写日历。单次最多 250 项。'); }
      finally { calendarWriting=false;sync.disabled = mirror.disabled = !available || layout.private; erase.disabled = !available; scheduleCalendarMirror(); }
    }
    return status;
  }
`;
