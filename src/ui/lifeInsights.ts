export const lifeInsights = String.raw`
  function expenseReport(transactions, refresh, selected) {
    const panel = el('details', { className: 'desk-box' }, [el('summary',{},[icon('sliders'),'消费分类、趋势与年度报告',icon('chevron')])]);
    const totals = new Map(),
      merchants = new Set(),
      daily = new Map();
    for (const r of transactions) {
      if (r.desc) merchants.add(r.desc);
      const month = r.date.slice(0, 7);
      totals.set(month, (totals.get(month) || 0) + r.amt);
      daily.set(r.date, (daily.get(r.date) || 0) + r.amt);
    }
    const selectShop = select(
      [...merchants].map((m) => [m, m]),
      selected || [...merchants][0] || '',
      '选择商户'
    );
    const category = inp('text', '', { 'aria-label':'自定义分类', placeholder: '自定义分类', maxlength: 16 });
    selectShop.onchange = () => {category.value = prefs.merchantRules?.['m:'+selectShop.value] || '';};
    selectShop.onchange();
    const saveCategory = btn('保存分类', () => {
      const shop = selectShop.value;
      if (!shop) return notifyUI('当前没有可分类的商户');
      const key = 'm:' + shop;
      const rules = (prefs.merchantRules ??= {});
      if (category.value.trim()) rules[key] = category.value.trim();
      else delete rules[key];
      save();
      refresh(shop);
    });
    const baseline = Array.from(daily.values()).sort((a, b) => a - b);
    const median = baseline[Math.floor(baseline.length / 2)];
    const peaks = baseline.length >= 5 ? [...daily].filter(([, n]) => n > 2 * median) : [];
    const totalsTable = (data) =>
      table(
        ['月份', '已知支出（元）'],
        [...data].sort().map(([m, n]) => [m, (n / 100).toFixed(2)])
      );
    panel.append(
      flex(selectShop, category, saveCategory),
      help('分类规则按商户保存到当前账号，留空恢复自动识别。'),
      totalsTable(totals),
      help('至少 5 个有消费的日期后，列出支出超过中位数两倍的日期。')
    );
    for (const [date, n] of peaks) panel.append(line(date, '支出偏高 · ¥' + (n / 100).toFixed(2)));
    const year = inp('number', nowDay.slice(0, 4), { min: 2000, max: +nowDay.slice(0, 4), step: 1 });
    const report = box('');
    const run = btn('生成年度报告', async () => {
      if (!year.value || !year.validity.valid) return notifyUI('请填写有效年份');
      const y = year.value,
        seq = fetchId,
        current = owner;
      const months = new Map();
      let partial = false;
      run.disabled = year.disabled = true;
      try {
        for (let m = 1; m <= 12; m += 3) {
          const from = y + '-' + two(m) + '-01';
          if (from > nowDay) break;
          const end = dayOf(new Date(Date.UTC(+y, m + 2, 0))),
            to = end < nowDay ? end : nowDay;
          report.replaceChildren(help('正在查询 ' + from + ' 至 ' + to));
          const r = await get('bills', { from, to });
          if (seq !== fetchId || current !== owner || !report.isConnected) return;
          if (r.recentOnly) partial = true;
          for (const b of billRows(r.bills)) {
            if (!b.expense || b.amt === null || b.date < from || b.date > to) continue;
            const month = b.date.slice(0, 7);
            months.set(month, (months.get(month) || 0) + b.amt);
          }
          if (partial) break;
        }
        report.replaceChildren(
          node(
            'strong',
            y + ' 年 · 已知支出 ¥' + ([...months.values()].reduce((a, b) => a + b, 0) / 100).toFixed(2)
          ),
          totalsTable(months),
          help(
            partial
              ? '门户只提供近期记录，已停止查询，不能据此推算全年。'
              : '按季度查询并汇总。缺失月份不按零计算。'
          )
        );
      } catch (e) {
        report.replaceChildren(help('年度数据不完整 · ' + e.message));
      } finally {
        run.disabled = year.disabled = false;
      }
    });
    panel.append(node('h3','年度消费报告'),flex(label('年份', year), run), report);
    return panel;
  }
  function powerTools(samples) {
    const info = energyUsage(samples);
    const out = el('details', { className: 'desk-box' }, [el('summary',{},[icon('book'),'宿舍缴费簿与假期用电',icon('chevron')])]);
    const days = inp('number', prefs.powerDays ?? 14, { min: 1, max: 90, step: 1 });
    const hint = help('');
    const update = () => {
      const row = info.latest;
      const rate = info.price;
      hint.textContent =
        rate > 0 && Number.isFinite(row?.remainingMoney) && days.value && days.validity.valid
          ? '按上次余额和日均电费估算，还需充值约 ¥' +
            Math.max(0, rate * Number(days.value) - row.remainingMoney).toFixed(2) +
            '。实际用电会波动。'
          : '需要至少 24 小时有效记录和有效天数。';
    };
    days.oninput = update;
    update();
    const date = inp('date', nowDay, {'aria-label':'缴费日期'}),
      who = inp('text', '', { placeholder: '成员昵称', maxlength: 16 });
    const amount = inp('number', '', { min: 0.01, max: 100000, step: 0.01, placeholder: '金额' });
    const log = box('');
    const room = info.latest?.roomName || '';
    const draw = () => {
      const records = (prefs.payments || []).filter((p) => p.room === room);
      log.replaceChildren(
        help('本地登记合计 ¥' + (records.reduce((n, p) => n + p.cents, 0) / 100).toFixed(2) + '，仅作记账。')
      );
      for (const p of records)
        log.append(
          line(
            p.who,
            p.date + ' · ¥' + (p.cents / 100).toFixed(2),
            btn('删除', () => {
              prefs.payments = prefs.payments.filter((x) => x.id !== p.id);
              save();
              draw();
            })
          )
        );
    };
    draw();
    const start = inp('date', prefs.awayFrom || nowDay),
      end = inp('date', prefs.awayTo || dayShift(nowDay, 7)),
      limit = inp('number', prefs.awayLimit ?? 2, { min: 0, max: 1000, step: 0.1 });
    const result = help('');
    const check = () => {
      const high = info.bars.filter(([d, k]) => d >= start.value && d <= end.value && k > +limit.value);
      result.textContent = high.length
        ? '超过阈值的日期 · ' + high.map(([d, k]) => d + ' ' + k.toFixed(1) + ' 度').join('，')
        : '最近 14 个采样日中未发现超限记录，缺失日期不作判断。';
    };
    check();
    out.append(
      flex(label('希望够用的天数', days)),
      hint,
      node('h3','宿舍缴费簿'),
      flex(
        date,
        who,
        amount,
        btn('登记缴费', () => {
          if (!date.value || !who.value.trim() || !amount.value || !amount.validity.valid)
            return notifyUI('请填写日期、昵称和金额');
          (prefs.payments ??= []).unshift({
            id: crypto.randomUUID(),
            room,
            date: date.value,
            who: who.value.trim(),
            cents: Math.round(+amount.value * 100),
          });
          save();
          draw();
          dayGuide();
          amount.value = '';
        })
      ),
      log,
      node('h3', '假期用电'),
      flex(
        label('离校', start),
        label('返校', end),
        label('每日阈值（度）', limit),
        btn('保存并核对', () => {
          if (
            !start.value ||
            !end.value ||
            end.value < start.value ||
            !limit.value ||
            !limit.validity.valid ||
            !days.value ||
            !days.validity.valid
          )
            return notifyUI('请核对日期和数值');
          Object.assign(prefs, {
            awayFrom: start.value,
            awayTo: end.value,
            awayLimit: +limit.value,
            powerDays: +days.value,
          });
          save();
          check();
        })
      ),
      result
    );
    return out;
  }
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
      const bookings = index.filter(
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
          const next = backup ? '下一班 ' + backup + ' 预计迟到' : '当天没有更晚的班车';
          advice.append(node('small',best ? next : backup ? '最近一班 ' + backup + ' 无法按时到达' : '没有可乘班次'));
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
