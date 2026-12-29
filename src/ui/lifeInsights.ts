import { expenseTools } from './expenseTools.js';
import { dormPower } from './dormPower.js';

export const lifeInsights = String.raw`
  ${expenseTools}
  ${dormPower}
  function tripAdvice(direction, date, ready, deadline, minutes, kind) {
    const options = (shuttleTimes[direction]?.[kind] || []).filter((t) => minute(t) >= ready);
    const possible = options.filter((t) => minute(t) + minutes <= deadline);
    return { best: possible.at(-1), backup: options.find((t) => t > (possible.at(-1) || '')) };
  }
  function tripPlanner() {
    const heading = node('h3','跨校区通勤','trip-title');
    heading.prepend(icon('calendar'));
    heading.append(node('small','未来七天'));
    let dirty = false;
    let origin = prefs.fromCampus === 'sh-qsh' ? 'sh-qsh' : 'qsh-sh';
    const campus = box('switch trip-campus');
    campus.setAttribute('role','group');
    campus.setAttribute('aria-label','出发校区');
    const mins = inp('number', prefs.transit ?? 60, { min:1, max:240, step:1, inputmode:'numeric' });
    const weekend = inp('date', prefs.holiday || '', {'aria-label':'假日按周末班次（可选）'});
    const dateField = el('span',{className:'trip-date'},[icon('calendar'),weekend,text('trip-placeholder','选择假日'),icon('chevron')]);
    const syncDate = () => dateField.classList.toggle('is-empty', !weekend.value && !weekend.validity.badInput);
    weekend.addEventListener('input',syncDate);
    weekend.addEventListener('blur',syncDate);
    syncDate();
    const results = box('trip-results');
    const status = el('span',{className:'trip-status',role:'status'});
    const apply = btn('推荐班次', () => {
      if (!mins.value || !mins.validity.valid) {
        mins.focus();
        return notifyUI('请输入 1 至 240 分钟的整数');
      }
      if (!weekend.validity.valid) {
        weekend.focus();
        return notifyUI('请补全假日日期或清空日期');
      }
      Object.assign(prefs,{transit:+mins.value,holiday:weekend.value,fromCampus:origin});
      save();
      refresh(true);
      dayGuide();
    }, 'primary trip-run');
    apply.prepend(icon('sparkle'));
    function changed() {
      dirty = true;
      results.replaceChildren();
      status.textContent = '设置已修改，请重新推荐';
    }
    for (const [key, name] of [['qsh-sh','清水河'],['sh-qsh','沙河']]) {
      const b = btn(name, () => {
        if (origin === key) return;
        origin = key;
        for (const item of campus.querySelectorAll('button'))
          item.setAttribute('aria-pressed', String(item === b));
        changed();
      });
      b.className = '';
      b.dataset.direction = key;
      b.setAttribute('aria-pressed', String(key === origin));
      campus.append(b);
    }
    mins.oninput = weekend.oninput = changed;
    const fields = box('trip-fields', box('trip-origin',node('span','出发校区'),campus),
      label('通勤时长（含步行）',box('trip-time',mins,node('span','分钟'))),
      label('假日按周末班次（可选）',dateField),apply);
    const guide = box('trip-hint',icon('info'),'按课表和内置时刻估算，每天从所选校区出发。实际班次和预约请以企业微信为准。');
    const panel = box('trip-planner',box('trip-header',heading,status),fields,guide,results);
    const area = box('trip-area',box('trip-private',icon('privacy'),'隐私模式已隐藏通勤规划'),panel);
    area.id = 'tripPlan';
    panel.classList.add('desk-sensitive');
    // Reuse the form on clock ticks. A partially entered date or duration is not a saved preference.
    function refresh(submitted = false) {
      if (submitted) dirty = false;
      if (dirty || !prefs.fromCampus || (!submitted && results.contains(document.activeElement))) return;
      const bookings = planningRows().filter(
        r => r.kind === '课程' && r.date + r.from > nowDay + nowTime && r.date <= dayShift(nowDay,7)
      );
      const expanded = new Map([...results.children].map(day => [day.dataset.day, day.open]));
      results.replaceChildren();
      if (!bookings.length) {
        status.textContent = '';
        results.append(box('trip-empty',icon('calendar'),'未来七天暂无可用的课程安排。'));
        return;
      }
      let route, previous, group, count, total = 0;
      let selectIndex = 0;
      for (const c of bookings) {
        if (previous?.date !== c.date) {
          route = origin;
          group = el('details',{className:'trip-day'});
          group.dataset.day = c.date;
          group.open = expanded.get(c.date) ?? !results.childElementCount;
          const day = c.date === nowDay ? '今天' : c.date === dayShift(nowDay,1) ? '明天' : '周' + '一二三四五六日'[weekDay(c.date)];
          count = node('small');
          group.append(el('summary',{},[node('b',day), c.date.slice(5).replace('-','/'),count,icon('chevron')]));
          results.append(group);
        }
        const place = c.place || '';
        const known = /清水河|沙河/.test(place);
        const dest = known ? (place.includes('清水河') ? 'sh-qsh' : 'qsh-sh') : prefs.destinations?.['r:' + place];
        const ready = Math.max(c.date === nowDay ? minute(nowTime)+1 : 0, previous?.date === c.date ? minute(previous.to) : 0);
        const kind = c.date === weekend.value ? 'weekend' : busDayType(new Date(c.date + 'T00:00Z').getUTCDay());
        const {best,backup} = tripAdvice(route,c.date,ready,minute(c.from),+mins.value,kind);
        const cross = route === dest;
        const row = box('trip-course',node('time',c.from),box('trip-name',node('strong',c.name),node('small',place || '地点待定')));
        if (!known && place) {
          const target = select([['','选择上课校区'],['sh-qsh','清水河'],['qsh-sh','沙河']],dest || '', c.name+' 的上课校区');
          const idx = selectIndex++;
          target.onchange = () => {
            (prefs.destinations ??= {})['r:'+place] = target.value;
            save();
            refresh(true);
            dayGuide();
            requestAnimationFrame(() => {
              const next = results.querySelectorAll('select')[idx];
              (next?.parentElement.querySelector('.cselect-trigger') || next)?.focus({preventScroll:true});
            });
          };
          row.append(target);
        }
        const text = !dest ? '待确认校区' : !cross ? '同校区' : best ? '建议 ' + best + ' 发车' : '时间冲突';
        const advice = box('trip-advice',node('b',text));
        advice.dataset.tone = !dest || cross && !best ? 'warn' : cross ? 'ok' : 'same';
        if (cross) {
          total++;
          const deadline=minute(c.from),transit=+mins.value;
          const next=backup?'错过后 '+backup+' 发车，预计晚 '+(minute(backup)+transit-deadline)+' 分钟':'当天没有更晚的班车';
          advice.append(node('small',best?'最晚可乘，预留 '+(deadline-minute(best)-transit)+' 分钟 · '+next:
            backup?'最近 '+backup+' 发车，预计晚 '+(minute(backup)+transit-deadline)+' 分钟':'没有可乘班次'));
          if(backup||!best)advice.append(node('small',deadline>ready?'改乘其他交通，路程需在 '+(deadline-ready)+' 分钟内':'已无衔接时间，请核对上课安排'));
          route = route === 'sh-qsh' ? 'qsh-sh' : 'sh-qsh';
        }
        row.append(advice);
        group.append(row);
        count.textContent = (group.childElementCount-1) + ' 节课';
        previous = c;
      }
      status.textContent = results.childElementCount + ' 天有课 · ' + total + ' 次跨校区';
    }
    refresh();
    return {area,refresh,account:owner,settings:prefs};
  }
  let trips;
  function resetTrips() {
    trips?.area.remove();
    trips = null;
  }
  function updateTrips() {
    if (trips && trips.account === owner && trips.settings === prefs && trips.area.isConnected) return trips.refresh();
    const old = $('tripPlan');
    trips = tripPlanner();
    if (old) old.replaceWith(trips.area);
    else $('routes').append(trips.area);
    requestAnimationFrame(syncAllLeafGroups);
  }
`;
