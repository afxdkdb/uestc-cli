export const dayGuide = String.raw`
  function campusOf(place) {
    if (!place) return '';
    if (place.includes('清水河')) return '清水河';
    if (place.includes('沙河')) return '沙河';
    return ({'qsh-sh':'沙河', 'sh-qsh':'清水河'})[prefs.destinations?.['r:' + place]] || '';
  }
  function nextTrip(target, before) {
    if (!target) return '';
    const dest = campusOf(target.place);
    const origin = before ? campusOf(before.place) :
      ({'qsh-sh':'清水河', 'sh-qsh':'沙河'})[prefs.fromCampus];
    if (!dest) return '上课校区待确认';
    if (!origin) return '请在班车页确认出发校区';
    if (origin === dest) return '同校区 · ' + dest;
    const ready = Math.max(before?.to ? minute(before.to) : 0, target.date === nowDay ? minute(nowTime) + 1 : 0);
    const route = origin === '清水河' ? 'qsh-sh' : 'sh-qsh';
    const kind = target.date === prefs.holiday ? 'weekend' : busDayType(new Date(target.date + 'T00:00Z').getUTCDay());
    const duration = prefs.transit ?? 60;
    const {best} = tripAdvice(route, target.date, ready, minute(target.from), duration, kind);
    return origin + ' → ' + dest + (best ? ' · 建议乘 ' + best + ' 班车' : ' · 没有能按时到达的班车') +
      '（按 ' + duration + ' 分钟估算）';
  }
  function dayGuide() {
    const area = $('dayGuide');
    const day = state.classDay === 'today' ? nowDay : dayShift(nowDay, 1);
    area.replaceChildren();
    if (!hasSched() || !state.brief.term?.startDate) return;
    const agenda = planningRows().filter(e => e.date === day && !e.done);
    const courses = agenda.filter(e => e.kind === '课程');
    const until = day === nowDay ? nowTime : '00:00';
    const left = courses.filter(e => e.to > until);
    const last = courses.map(e => e.to).sort().at(-1);
    const next = courses.find(e => e.from > until);
    const prior = next && agenda.filter(e => ['课程','考试'].includes(e.kind) && e.from && e.from < next.from).at(-1);
    const commute = nextTrip(next, prior);
    const available = freeSessions(day, 0.75).filter(s => {
      const after = agenda.find(e => e.from >= s.to && ['课程','考试'].includes(e.kind));
      const source = agenda.filter(e => e.to <= s.from && ['课程','考试'].includes(e.kind)).at(-1);
      if (!after || !campusOf(source?.place) || !campusOf(after.place) || campusOf(source.place) === campusOf(after.place)) return true;
      return minute(after.from) - minute(s.to) >= (prefs.transit ?? 60);
    });
    const names = available.map(s => s.first);
    const ranges = [];
    for (const n of names) {
      if (ranges.at(-1)?.[1] === +n - 1) ranges.at(-1)[1] = +n;
      else ranges.push([+n,+n]);
    }
    const gap = ranges.map(([a,b]) => a === b ? a : a + '–' + b).join('、');
    const summary = last && !left.length ? '今日课程已结束 · ' + last + ' 下课' :
      (day === nowDay ? '剩余 ' : '共 ') + left.length + ' 次课' + (last ? ' · 最晚 ' + last + ' 下课' : '');
    area.append(node('strong', summary), node('span', gap ? '可自习 · 第 ' + gap + ' 节' : '无完整空闲节次'));
    const actions = flex();
    if (available.length) {
      const slot = available[0];
      const nextClass = courses.find(e => e.from >= slot.to);
      actions.append(btn('查第 ' + slot.first + ' 节空教室', () => {
        open('room', {...slot, campus: campusOf(nextClass?.place)});
      }));
    }
    if (commute) {
      area.append(node('span', '下一节 · ' + commute));
      actions.append(btn('查看班车', () => navigate('bus','tripPlan')));
    }
    actions.append(btn('调课与变更', () => open('timeline','课表')));
    area.append(actions);
  }
`;
