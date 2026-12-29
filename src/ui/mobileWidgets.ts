import { mobileControls } from './mobileControls.js';

// Runs in the local dashboard only. Native reminders never contain a student's
// name, account, course title, classroom, balance, or notification contents.
export const mobileWidgets = String.raw`
  let mobilePort, harmonyDevice = false, mobilePermission, mobileLast = '', mobileTimer, mobileGeneration = 0;
  const phoneAgenda = () => typeof agendaIndex !== 'undefined' && agendaIndex.length ? agendaIndex : index;
  const mobileIos = () => window.webkit?.messageHandlers?.campus;
  ${mobileControls}
  let mobileWidgetLast = '';
  function sendIphoneWidget(data) {
    const {alarms, reserve, ...snapshot} = data;
    if (snapshot.widget) snapshot.live = mobileOptions().live === true;
    const payload = snapshot.widget ? JSON.stringify(snapshot) : 'clear';
    if (payload === mobileWidgetLast) return;
    mobileWidgetLast = payload;
    const failure = () => {
      if (mobileWidgetLast !== payload) return;
      mobileWidgetLast = '';
      notifyUI(payload === 'clear' ? '小组件清理失败，请先移除桌面小组件。'
        : '小组件更新失败，请确认签名包含扩展和相同的 App Group。');
    };
    try {
      mobileIos().postMessage({topic:'campus-widget',payload}).then(ok => { if (!ok) failure(); },failure);
    } catch { failure(); }
  }
  function mobileOptions() {
    return owner && state.mode !== 'demo' && state.health !== 'signed-out'
      ? read(owner + '-phone-v1', {}) : {};
  }
  function departureMinutes(options,kind) {
    const minutes=kind==='class'?options.leaveClass:options.leaveExam;
    return Number.isInteger(minutes)&&minutes>=0&&minutes<=180?minutes:
      kind==='class'?20:Number.isInteger(prefs.travel)&&prefs.travel>=0&&prefs.travel<=180?prefs.travel:30;
  }
  function phoneSnapshot(items, options, now, diagnostic) {
    if(diagnostic)Object.assign(diagnostic,{quiet:0,merged:0,overflow:0});
    const events = [], alarms = [];
    const show = options.widget === true && !layout.private;
    const quietFrom = prefs.quietStart || '22:30', quietTo = prefs.quietEnd || '07:30';
    const week = now + 7 * 86400000;
    const horizon = options.extend === true ? now + 30 * 86400000 : week;
    const midnight = now - (now + 28800000) % 86400000;
    const brief = state.brief || {};
    const value = (n, places) => Number.isFinite(n) ? n.toFixed(places) : '';
    let hasExam = false, hasClass = false;
    for (const e of items) {
      if (e.done || !e.from) continue;
      const start = when(e.date, e.from);
      if (!Number.isFinite(start) || start > now + 90 * 86400000) continue;
      if (start < midnight) continue;
      const kind = e.id ? 'task' : e.kind === '课程' ? 'class' : e.kind === '考试' ? 'exam' : 'task';
      if (show && ((start <= week && events.length < 100) ||
          (kind === 'class' && !hasClass) || (kind === 'exam' && !hasExam))) {
        // The desktop only needs today's task count, never task names or notes.
        events.push(kind === 'task' ? {start,kind} : {start,kind,
          name: String(e.name || e.kind).slice(0,40),
          place: String(e.place || '').split('座位')[0].trim().slice(0,32)});
        if (kind === 'exam' && start > now) hasExam = true;
        if (kind === 'class' && start > now) hasClass = true;
      }
      if (options.notify !== true) continue;
      const leads = kind === 'exam' ? [prefs.examDay ?? 1440, prefs.examSoon ?? 120] :
        [kind === 'class' ? prefs.classLead ?? 15 : prefs.taskLead ?? 60];
      const depart = options.depart===true && kind!=='task' ? departureMinutes(options,kind) : 0;
      if (depart) leads.push(depart);
      for (const minutes of new Set(leads)) {
        if (!(minutes > 0 && minutes <= 10080)) continue;
        const at = start - minutes * 60000;
        if (at <= now || at > horizon) continue;
        const t = new Date(at + 28800000).toISOString().slice(11, 16);
        if (quietFrom < quietTo ? t >= quietFrom && t < quietTo :
            quietFrom !== quietTo && (t >= quietFrom || t < quietTo)) {
          if(diagnostic)diagnostic.quiet++;
          continue;
        }
        alarms.push({at, kind, start, ...(depart===minutes?{depart:true}:{})});
      }
    }
    alarms.sort((a,b) => a.at - b.at || Number(!!b.depart)-Number(!!a.depart) || a.start-b.start);
    const unique = alarms.filter((a,i) => !i || alarms[i-1].at !== a.at);
    const plan = unique.slice(0,360);
    const active = plan.filter(alarm => alarm.at <= week).slice(0,harmonyDevice?30:60);
    if(diagnostic) {
      diagnostic.merged=alarms.length-unique.length;
      diagnostic.overflow=unique.length-(options.extend===true?plan:active).length;
    }
    return {
      alarms: active,
      reserve: options.extend === true ? plan.slice(active.length) : undefined,
      events, widget: show,
      scheduleAt: show ? stamps.schedule || 0 : 0,
      examsAt: show ? stamps.exams || 0 : 0,
      power: show ? value(brief.power?.remainingEnergyKwh, 1) : '',
      balance: show ? value(brief.ecard?.balanceCny, 2) : ''
    };
  }
  function sendPhoneSnapshot(clear) {
    if (!mobilePort && !mobileIos()) return;
    const options = clear ? {} : mobileOptions();
    const data = phoneSnapshot(options.notify || options.widget ? phoneAgenda() : [], options, Date.now());
    if (!mobilePort) sendIphoneWidget(data);
    const {widget,events,alarms,reserve} = data;
    const payload = JSON.stringify(harmonyDevice ? {widget,events,alarms,reserve}
      : mobilePort ? data : {alarms,reserve});
    if (payload === mobileLast) return;
    mobileLast = payload;
    const failure = () => {
      if (mobileLast !== payload) return;
      mobileLast = '';
      notifyUI('手机提醒更新失败，请检查系统通知权限后重试。');
    };
    try {
      if (mobilePort) mobilePort.postMessage(payload);
      else mobileIos().postMessage({topic:'campus-reminders',payload}).then(ok => { if (!ok) failure(); },failure);
    } catch { failure(); }
  }
  function scheduleMobileWidgets() {
    if (!state.brief || !$('phoneLogin')) return;
    scheduleCalendarMirror();
    if (mobileShortcut) phoneLaunch(mobileShortcut);
    clearTimeout(mobileTimer);
    if (layout.private || !owner || state.health === 'signed-out') sendPhoneSnapshot(false);
    else mobileTimer = setTimeout(() => sendPhoneSnapshot(false), 0);
  }
  if ($('phoneLogin')) {
    document.addEventListener('campus-launch', e => phoneLaunch(e.detail));
    window.addEventListener('message', e => {
      if (!['campus-reminders','campus-harmony'].includes(e.data) ||
          e.ports?.length !== 1 || !e.ports[0] || e.source ||
          (e.origin && e.origin !== 'null' && e.origin !== location.origin)) return;
      mobilePort?.close();
      harmonyDevice = e.data === 'campus-harmony';
      mobilePort = e.ports[0];
      mobilePort.onmessage = msg => {
        mobileReply(msg.data);
        if (msg.data === 'timers-failed' || msg.data === 'cards-failed') {
          mobileLast = '';
          notifyUI(msg.data === 'timers-failed'
            ? '系统未完成定时提醒更新。请检查通知与代理提醒权限，或改用系统日历。'
            : '桌面卡片更新失败，请先移除卡片再重新添加。');
        } else if (msg.data === 'failed') {
          mobileLast = '';
          notifyUI('手机桌面或提醒更新失败，请稍后重试');
        } else if (msg.data === 'granted' || msg.data === 'denied') mobilePermission?.(msg.data === 'granted');
      };
      mobileLast = '';
      scheduleMobileWidgets();
    });
    const clearPhoneData = () => {
      clearTimeout(mobileTimer);
      clearTimeout(calendarTimer);calendarEpoch++;
      mobileGeneration++;
      mobileShortcut = undefined;
      for (const finish of mobileCalls.values()) finish('false');
      mobilePermission?.(false);
      sendPhoneSnapshot(true);
    };
    document.addEventListener('selection-reset', clearPhoneData);
    document.addEventListener('mobile-account-cleared', clearPhoneData);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        if (mobileIos() && mobileOptions().live) mobileWidgetLast = '';
        scheduleMobileWidgets();
      }
    });
  }
  function mobileReminderControls(timesBox, quietBox) {
    const options = mobileOptions(), account = owner, generation = mobileGeneration;
    const available = !!owner && state.mode !== 'demo' && state.health !== 'signed-out';
    const group = box('desk-box', node('h3','手机提醒与隐私'));
    const option = (title,key) => {
      const toggle = inp('checkbox','');
      toggle.checked = options[key] === true;
      toggle.disabled = !available;
      toggle.onchange = async () => {
        if (toggle.checked && key === 'widget' && mobileIos()) {
          toggle.disabled = true;
          try {
            if (!await mobileIos().postMessage({topic:'campus-widget',payload:'available'})) throw Error();
          } catch {
            toggle.checked = false;
            if (account === owner && generation === mobileGeneration)
              notifyUI('当前安装包未启用小组件共享，请为应用和扩展配置相同的 App Group。');
            return;
          } finally { toggle.disabled = false; }
        }
        if (toggle.checked && key === 'notify') {
          toggle.disabled = true;
          try {
            const ok = mobilePort ? await new Promise(resolve => {
              mobilePermission?.(false);
              const timer = setTimeout(() => mobilePermission?.(false), 60000);
              mobilePermission = granted => { clearTimeout(timer); mobilePermission = null; resolve(granted); };
              mobilePort.postMessage('permission');
            }) : await mobileIos()?.postMessage({topic:'campus-reminders',payload:'permission'});
            if (!ok) throw Error();
          } catch {
            toggle.checked = false;
            if (account === owner && generation === mobileGeneration)
              notifyUI('请在系统设置中允许「成电校园」发送通知后重试。');
            return;
          } finally { toggle.disabled = false; }
        }
        if (owner !== account || generation !== mobileGeneration) return;
        const next={...mobileOptions(),[key]:toggle.checked};
        if (!store(owner + '-phone-v1', next)) { toggle.checked = !toggle.checked; return; }
        sendPhoneSnapshot(false);
        audit();
        if (key === 'notify' || key === 'extend' || key === 'depart') setTimeout(() => {
          if (group.isConnected && owner === account && generation === mobileGeneration) checkDevice();
        }, 500);
      };
      return label(title,toggle);
    };
    const preview=box('desk-box');
    preview.setAttribute('aria-live','polite');
    function audit(){
      if(owner!==account||generation!==mobileGeneration)return;
      const live=mobileOptions();
      preview.replaceChildren(node('strong','提醒排期预览'));
      if(!live.notify)return void preview.append(help('系统定时提醒已关闭。桌面卡片可单独使用。'));
      if(layout.private)return void preview.append(help('隐私模式已隐藏提醒时间和数量。已开启的匿名提醒继续生效。'));
      const info={};
      const plan=phoneSnapshot(phoneAgenda(),live,Date.now(),info);
      const next=plan.alarms[0];
      const title=next?(next.kind==='exam'?'考试':next.kind==='class'?'上课':'日程')+(next.depart?'出发':''):'';
      const titleLine=next?'下一条 · '+title+' · '+fmt(next.at)+' 提醒 · '+fmt(next.start)+' 开始':'未来七天没有可预约的时点，请核对课程、免打扰和提前量。';
      preview.append(help(titleLine),
        help('未来七天计划 '+plan.alarms.length+' 条 · 后台候补 '+(plan.reserve?.length||0)+' 条 · 免打扰跳过 '+info.quiet+' 条'+
          (info.merged?' · 同时提醒合并 '+info.merged+' 条':'')+(info.overflow?' · 超出容量 '+info.overflow+' 条，请稍后打开应用补充。':'')),
        help('以上为本机估算。系统允许通知或已有预约均不能确认送达。请用测试通知检查通知栏和锁屏，若有延迟，请检查省电限制和应用后台运行设置。'));
    }
    function leaveField(title,key,kind){
      const input=inp('number',departureMinutes(options,kind),{min:0,max:180,step:1,required:true});
      input.disabled=!available;
      input.onchange=()=>{
        if(owner!==account||generation!==mobileGeneration)return;
        const current=mobileOptions();
        if(!input.validity.valid||!input.value||!store(account+'-phone-v1',{...current,[key]:Number(input.value)})){
          input.value=String(departureMinutes(current,kind));
          notifyUI('未保存，请填写 0 到 180 的整数分钟并检查本机存储。');return;
        }
        sendPhoneSnapshot(false);audit();
      };
      return label(title,input);
    }
    for(const box of [timesBox,quietBox])box.addEventListener('change',audit);
    if (!available) group.append(help('请先登录校园账号。'));
    group.append(option('允许桌面小组件显示详情','widget'),
      help(harmonyDevice ? '鸿蒙桌面可添加下一项安排、下一场考试或四项日程概览。开启隐私模式会清除卡片详情。'
        : '在桌面添加成电校园小组件，可显示课表、考试、待办、电量和余额。开启隐私模式会清除组件详情。'));
    if(harmonyDevice)group.append(help('锁屏提醒只含类型和开始时间，依赖系统代理提醒与锁屏通知权限。当前未启用实况窗。'));
    else if(!mobileIos())group.append(help('下节课、下场考试和倒计时组件支持 24 小时内倒计时。支持锁屏组件的系统可添加 4×1 时间条。课程或考试开始前两小时内的通知可显示倒计时，取决于系统样式和锁屏权限。'));
    if (mobileIos()) group.append(help('iPhone 需要保留小组件扩展并配置共享权限。锁屏小组件显示时间，系统可能延迟刷新。'),
      option('允许课程和考试实时活动','live'),
      help('需先启用桌面小组件。在应用中更新时，为未来 2 小时内最近的课程或考试开启倒计时。'));
    group.append(option('系统定时提醒','notify'),
      help(harmonyDevice ? '按北京时间安排未来 7 天内最早 30 条提醒，不显示个人详情。需系统支持代理提醒，省电模式可能延迟送达。'
        : '按北京时间安排未来 7 天内最早 60 条上课、考试和日程提醒，通知不显示个人详情。打开应用补充新安排，省电模式可能延迟通知。'),
      option('后台补充本地提醒','extend'),
      help('需开启系统定时提醒。最多准备未来 30 天的 360 条提醒，仅保留时间和类型。系统允许时自动补充未来 7 天的提醒，不会后台登录学校。'),
      timesBox, quietBox, help('提前量以分钟计，填 0 停用。休息时段内不推送。'),
      option('额外提醒出发','depart'),
      box('desk-flex pref-reminder-fields',leaveField('上课前出发','leaveClass','class'),leaveField('考试前出发','leaveExam','exam')),
      help('需开启系统定时提醒。按上课或考试开始时间提前 1 到 180 分钟，填 0 停用相应出发提醒。遵守免打扰，同一时刻只发一条。'),
      preview,btn('更新排期预览',audit));
    audit();
    const checkDevice = phoneDeviceControls(group, account, generation, available);
    return group;
  }
`;
