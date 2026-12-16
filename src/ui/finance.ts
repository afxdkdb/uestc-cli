export const finance = String.raw`
  function saveBlob(blob, name) {
    const href = URL.createObjectURL(blob);
    el('a', { href, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(href), 20000);
  }
  function spendSummary(range, spent, days, month, metric) {
    const out = box('desk-box');
    const amount = (rows) => rows.reduce((s, r) => s + r.amt, 0);
    const c = amount(spent.filter((r) => /食堂|餐厅|餐饮中心|学生餐|风味餐|膳食/.test(r.desc)));
    const total = amount(spent);
    const visits = new Map();
    for (const r of spent) {
      const merchant = r.desc || '商户未注明';
      const item = visits.get(merchant) || [merchant, 0, 0];
      item[1]++;
      item[2] += r.amt;
      visits.set(merchant, item);
    }
    const till = +nowDay.slice(-2);
    const monthDays = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const year = +nowDay.slice(0, 4),
      m = +nowDay.slice(5, 7) - 1;
    const current = metric(month);
    const known = !range.recentOnly && current !== '—';
    const available =
      known && prefs.budget ? Math.max(0, prefs.budget - Number(current)) / (monthDays(year, m) - till + 1) : null;
    out.append(
      stats([
        ['食堂占已知支出 · 估算', total ? ((c * 100) / total).toFixed(1) + '%' : '—'],
        ['含今日可用 · 元/天', available === null ? '—' : available.toFixed(2)],
      ])
    );
    const tip = help('按商户文字识别食堂。月度比较按同月前相同天数计算，缺少完整区间时不作推算。');
    const compare = btn('查看本月同比和环比', async () => {
      compare.disabled = true;
      const seq = fetchId;
      const result = [];
      try {
        for (const [title, offset] of [
          ['环比', 1],
          ['同比', 12],
        ]) {
          const from = dayOf(new Date(Date.UTC(year, m - offset, 1)));
          const n = Math.min(till, monthDays(year, m - offset));
          const data = await get('bills', { from, to: dayShift(from, n - 1) });
          if (seq !== fetchId || !out.isConnected) return;
          const prior = billRows(data.bills).filter(
            (r) => r.amt !== null && r.expense && r.date >= from && r.date <= dayShift(from, n - 1)
          );
          const last = amount(prior),
            cur = amount(spent.filter((r) => r.date >= month && r.date <= dayShift(month, n - 1)));
          result.push(
            title +
              '（前 ' +
              n +
              ' 天）' +
              (data.recentOnly || !last
                ? '暂无完整可比数据'
                : (cur >= last ? '+' : '') +
                  (((cur - last) * 100) / last).toFixed(1) +
                  '% · 对比 ' +
                  from.slice(0, 7) +
                  ' ¥' +
                  (last / 100).toFixed(2))
          );
        }
        tip.textContent = result.join(' ｜ ');
      } catch (e) {
        tip.textContent = e.message;
      } finally {
        compare.disabled = false;
      }
    });
    compare.disabled = !known;
    const download = btn('流水 Excel', async () => {
      download.disabled = true;
      try {
        const r = await fetch('/api/campus/bills.xlsx?' + new URLSearchParams({ from: range.from, to: range.to }));
        if (!r.ok) throw Error('导出失败，请检查网络或登录状态');
        if (out.isConnected) saveBlob(await r.blob(), '校园卡流水-' + range.from + '-' + range.to + '.xlsx');
      } catch (e) {
        notifyUI(e.message);
      } finally {
        download.disabled = false;
      }
    });
    out.append(flex(compare, download), tip);
    const charts = box('heat-grid'),
      max = Math.max(1, ...Object.values(days));
    let grid;
    for (let day = range.from; day <= range.to; day = dayShift(day, 1)) {
      if (!grid || day.endsWith('-01')) {
        grid = box('heat');
        charts.append(box('', node('h4', day.slice(0, 7)), grid));
        for (const name of '一二三四五六日') grid.append(node('small', name));
        for (let j = 0; j < weekDay(day); j++) grid.append(node('span', ''));
      }
      const val = days[day] || 0;
      const cell = node('button', String(+day.slice(8)), 'heat-' + Math.ceil((val * 4) / max));
      cell.title = day + (val ? ' · 已知支出 ¥' + (val / 100).toFixed(2) : ' · 无已识别支出');
      cell.setAttribute('aria-label', cell.title);
      cell.onclick = () => (tip.textContent = cell.title);
      grid.append(cell);
    }
    out.append(
      node('h3', '消费日历 · 颜色越深支出越多'),
      charts,
      node('h3', '常去商户'),
      table(
        ['商户或摘要', '次数', '支出（元）'],
        [...visits.values()]
          .sort((a, b) => b[1] - a[1] || b[2] - a[2])
          .slice(0, 10)
          .map(([name, n, v]) => [name, n, (v / 100).toFixed(2)])
      )
    );
    return out;
  }
  function energyUsage(samples) {
    const daily = new Map(),
      coverage = new Map(),
      topups = new Map();
    let used = 0,
      cost = 0,
      hours = 0;
    const latest = samples.at(-1);
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1],
        b = samples[i];
      if (a.roomName !== b.roomName || b.roomName !== latest.roomName) continue;
      const kwh = a.remainingEnergy - b.remainingEnergy,
        delta = a.remainingMoney - b.remainingMoney;
      const elapsed = (b.ts - a.ts) / 3600000;
      if (![kwh, delta, elapsed].every(Number.isFinite) || elapsed <= 0) continue;
      const day = dayOf(new Date(b.ts + 28800000)),
        month = day.slice(0, 7);
      if (delta < 0) topups.set(month, (topups.get(month) || 0) - delta);
      if (kwh < 0 || delta < 0 || elapsed > 36) continue;
      used += kwh;
      cost += delta;
      hours += elapsed;
      // Allocate the interval once, in proportion to its overlap with each Beijing date.
      for (let t = a.ts; t < b.ts; ) {
        const d = dayOf(new Date(t + 28800000));
        const stop = Math.min(b.ts, Date.parse(d + 'T00:00:00+08:00') + 86400000);
        const h = (stop - t) / 3600000;
        daily.set(d, (daily.get(d) || 0) + (kwh * h) / elapsed);
        coverage.set(d, (coverage.get(d) || 0) + h);
        t = stop;
      }
    }
    const bars = [...daily.entries()].slice(-14);
    const avg = hours >= 24 && used > 0 ? (used * 24) / hours : 0;
    const rates = bars.map(([date, v]) => (coverage.get(date) >= 18 ? (v * 24) / coverage.get(date) : null));
    const base = rates.slice(0, -1).filter((v) => v !== null);
    const spike =
      base.length >= 3 &&
      rates.at(-1) !== null &&
      rates.at(-1) > Math.max(1, (2 * base.reduce((a, v) => a + v, 0)) / base.length);
    return { latest, topups, bars, avg, spike, price: avg ? (cost * 24) / hours : 0 };
  }
  function energyDetails(samples) {
    const { latest, topups, bars, avg, spike, price } = energyUsage(samples);
    const days = new Date(Date.UTC(+nowDay.slice(0, 4), +nowDay.slice(5, 7), 0)).getUTCDate();
    const end = avg ? latest.ts + (Math.max(0, latest.remainingEnergy) / avg) * 86400000 : null;
    const panel = box(
      'desk-box',
      node('strong', '每日用电 · 度'),
      help(
        '按北京时间跨日分摊，假设两次读数间均匀用电。间隔超过 36 小时或余额增加时跳过，空缺不计为零。至少 24 小时有效记录后按日均用量估算。'
      )
    );
    if (bars.length)
      panel.append(
        plot(
          bars.map(([d, v]) => [d.slice(5), +v.toFixed(2)]),
          'bar'
        )
      );
    if (spike)
      panel.append(
        node('strong', '最近采样日用电速率超过此前均值两倍（仅比较覆盖至少 18 小时的日期）。', 'desk-error')
      );
    panel.append(
      stats([
        [
          '预计耗尽',
          end && end > Date.now() && end - Date.now() < 31536000000 ? dayOf(new Date(end + 28800000)) : '—',
        ],
        ['本月预计电费 · 元', price ? (price * days).toFixed(2) : '—'],
        ['日均 · 度', avg ? avg.toFixed(2) : '—'],
      ])
    );
    if (topups.size)
      panel.append(
        table(
          ['月份', '净充值估算（元）'],
          [...topups].reverse().map(([k, v]) => [k, v.toFixed(2)])
        )
      );
    const money = inp('number', '', { min: 0.01, max: 100000, step: 0.01, placeholder: '充值金额' });
    const count = inp('number', '4', { min: 1, max: 50, step: 1 });
    const result = help('');
    const calculate = () => {
      if (!money.value || !count.value || !money.validity.valid || !count.validity.valid) {
        result.textContent = '输入金额和人数，按分均摊。';
        return;
      }
      const n = +count.value,
        cents = Math.round(+money.value * 100),
        r = cents % n,
        share = (cents - r) / n;
      result.textContent =
        n -
        r +
        ' 人每人 ¥' +
        (share / 100).toFixed(2) +
        (r ? '，另 ' + r + ' 人每人 ¥' + ((share + 1) / 100).toFixed(2) : '');
    };
    money.oninput = count.oninput = calculate;
    calculate();
    panel.append(node('h3', '电费均摊'), flex(label('金额（元）', money), label('人数', count)), result);
    return panel;
  }
`;
