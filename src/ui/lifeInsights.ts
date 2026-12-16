export const lifeInsights = String.raw`
  function expenseReport(transactions, range, refresh) {
    const panel = el('details', { className: 'desk-box' }, [node('summary', '消费分类、趋势与年度报告')]);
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
      [...merchants][0] || '',
      '选择商户'
    );
    const category = inp('text', '', { placeholder: '自定义分类', maxlength: 16 });
    const saveCategory = btn('保存分类', () => {
      const shop = selectShop.value;
      if (!shop) return notifyUI('当前没有可分类的商户');
      const key = 'm:' + shop;
      const rules = (prefs.merchantRules ??= {});
      if (category.value.trim()) rules[key] = category.value.trim();
      else delete rules[key];
      save();
      refresh();
    });
    const month = nowDay.slice(0, 7);
    const count = +nowDay.slice(-2);
    const daysInMonth = new Date(Date.UTC(+nowDay.slice(0, 4), +nowDay.slice(5, 7), 0)).getUTCDate();
    const complete = range.from <= month + '-01' && range.to >= nowDay && !range.recentOnly;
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
      line(
        '本月预计支出',
        complete && count >= 3 && totals.has(month)
          ? '¥' + ((totals.get(month) * daysInMonth) / count / 100).toFixed(2) + ' · 按本月日均估算'
          : '需覆盖本月至今至少 3 天的流水'
      ),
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
    panel.append(flex(label('年份', year), run), report);
    return panel;
  }
  function powerTools(samples) {
    const info = energyUsage(samples);
    const out = el('details', { className: 'desk-box' }, [node('summary', '宿舍缴费簿与假期用电')]);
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
    const date = inp('date', nowDay),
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
    const area = box('desk-box');
    const campus = select(
      [
        ['qsh-sh', '从清水河出发'],
        ['sh-qsh', '从沙河出发'],
      ],
      prefs.fromCampus || 'qsh-sh',
      '出发校区'
    );
    const mins = inp('number', prefs.transit ?? 60, { min: 1, max: 240, step: 1 });
    const weekend = inp('date', prefs.holiday || '');
    const out = box('');
    const draw = () => {
      if (!mins.value || !mins.validity.valid) return notifyUI('请核对通勤时间');
      const bookings = index.filter(
        (r) => r.kind === '课程' && r.date + r.from > nowDay + nowTime && r.date <= dayShift(nowDay, 7)
      );
      let route = campus.value,
        previous;
      out.replaceChildren();
      for (const c of bookings) {
        if (previous?.date !== c.date) route = campus.value;
        const place = c.place || '',
          known = place.includes('清水河')
            ? 'sh-qsh'
            : place.includes('沙河')
              ? 'qsh-sh'
              : prefs.destinations?.['r:' + place];
        const target = select(
          [
            ['', '选择上课校区'],
            ['sh-qsh', '清水河'],
            ['qsh-sh', '沙河'],
          ],
          known || '',
          '上课校区'
        );
        target.onchange = () => {
          (prefs.destinations ??= {})['r:' + place] = target.value;
          save();
          draw();
        };
        const ready = Math.max(
          c.date === nowDay ? minute(nowTime) + 1 : 0,
          previous?.date === c.date ? minute(previous.to) : 0
        );
        const kind = c.date === weekend.value ? 'weekend' : busDayType(new Date(c.date + 'T00:00Z').getUTCDay());
        const { best, backup } = tripAdvice(route, c.date, ready, minute(c.from), +mins.value, kind);
        const text = !known
          ? '待确认校区'
          : known !== route
            ? '同校区'
            : best
              ? '建议 ' +
                best +
                ' 发车' +
                (backup ? ' · 错过后下一班 ' + backup + '，预计会迟到' : ' · 当天没有更晚的班车')
              : '时间冲突，未找到能按时到达的班车' + (backup ? ' · 最近一班 ' + backup : '');
        const item = line(c.name, [c.date, c.from, place, text].filter(Boolean).join(' · '));
        if (!/清水河|沙河/.test(place) && place) item.append(target);
        if (known === route) route = route === 'sh-qsh' ? 'qsh-sh' : 'sh-qsh';
        previous = c;
        out.append(item);
      }
      if (!bookings.length) out.append(help('未来七天暂无可用的课程安排。'));
    };
    area.append(
      node('strong', '跨校区通勤 · 未来七天'),
      flex(
        campus,
        label('路程含步行（分钟）', mins),
        label('按周末班次估算的假日', weekend),
        btn('推荐班次', () => {
          if (!mins.value || !mins.validity.valid) return notifyUI('请核对通勤时间');
          Object.assign(prefs, { transit: +mins.value, holiday: weekend.value, fromCampus: campus.value });
          save();
          draw();
        })
      ),
      help('按内置时刻和上课地点估算，每天从所选校区出发。实际班次、节假日调整和预约请核对企业微信。'),
      out
    );
    if (prefs.fromCampus) draw();
    return area;
  }
  function updateTrips() {
    if ($('tripPlan')?.contains(document.activeElement)) return;
    const panel = tripPlanner();
    panel.id = 'tripPlan';
    if ($('tripPlan')) $('tripPlan').replaceWith(panel);
    else $('routes').append(panel);
  }
`;
