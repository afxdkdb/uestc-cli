export const spending = String.raw`
  function billRows(rows) {
    return rows.map((record) => {
      const field = (pattern) => String(Object.entries(record).find(([key]) => pattern.test(key))?.[1] ?? '');
      const desc = field(/商户|商家|交易地点|交易设备|消费地点|摘要|交易内容|交易名称|终端/);
      const type = field(/交易类型|收支|业务类型|交易方式|交易类别/);
      const date = (field(/日期/) || field(/交易时间|发生时间|消费时间|时间/))
        .replace(/[./]/g, '-')
        .replace(/^(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')
        .slice(0, 10);
      const raw = field(/交易金额|消费金额|支出金额|^金额$|^支出$/).replace(/[¥￥元,\s]/g, '');
      const text = type + ' ' + desc;
      const amt = /^[+-]?\d+(\.\d{1,2})?$/.test(raw) ? Math.round(Math.abs(Number(raw)) * 100) : null;
      const incoming = /充值|转入|退款|收入|补助|冲正|撤销|退费/.test(text);
      const expense =
        !incoming &&
        (/消费|支出|扣款|支付|购物|缴费/.test(text) ||
          raw.startsWith('-') ||
          Object.keys(record).some((k) => /消费金额|支出/.test(k)));
      const cat = /食堂|餐|饭|饮|咖啡|面包|美食/.test(text)
        ? '餐饮'
        : /超市|商店|便利/.test(text)
          ? '购物'
          : /车|公交|交通/.test(text)
            ? '交通'
            : /水|电费|浴|洗衣/.test(text)
              ? '生活'
              : /打印|图书|复印/.test(text)
                ? '学习'
                : '其他';
      return { desc, type, date, amt, expense, incoming, cat: prefs.merchantRules?.['m:' + desc] || cat, record };
    });
  }
  panels.bill = () => {
    let range;
    const month = nowDay.slice(0, 7) + '-01',
      week = dayShift(nowDay, -weekDay(nowDay));
    const from = inp('date', week < month ? week : month),
      to = inp('date', nowDay),
      limit = inp('number', prefs.budget || '', { min: 0, step: 1, placeholder: '不限' });
    const out = box('desk-sensitive'),
      msg = help('按学校返回的流水计算，可查询最多 93 天。未识别的收支单独列出。');
    const history = box('desk-sensitive');
    const load = btn(
      '查询流水',
      async () => {
        load.disabled = true;
        msg.textContent = '正在查询校园卡…';
        out.setAttribute('aria-busy','true');
        try {
          const args = { from: from.value, to: to.value };
          const account = owner,
            seq = fetchId;
          const data = await get('bills', args);
          if (seq !== fetchId || account !== owner) return;
          range = { ...args, recentOnly: !!data.recentOnly };
          bills = billRows(data.bills);
          stamps.bill = Date.now();
          paint(range.from, range.to);
        } catch (e) {
          msg.textContent = e.message + (range ? ' · 保留上次成功结果 ' + range.from + ' 至 ' + range.to : '');
        } finally {
          out.removeAttribute('aria-busy');
          load.disabled = false;
        }
      },
      'primary'
    );
    const budget = btn('保存月预算', () => {
      if (!limit.validity.valid) return notifyUI('请输入有效金额');
      prefs.budget = Number(limit.value) || 0;
      save();
      if (range && bills.length) paint(range.from, range.to);
    });
    const paint = (start, end) => {
      const spent = bills.filter(
        (r) => r.amt !== null && r.expense && /^\d{4}-\d\d-\d\d$/.test(r.date) && r.date >= start && r.date <= end
      );
      const sum = (d) => spent.filter((r) => r.date >= d && r.date <= nowDay).reduce((s, r) => s + r.amt, 0) / 100;
      const metric = (d) =>
        start <= d && end >= nowDay && bills.some((r) => r.amt !== null && (r.expense || r.incoming) && r.date)
          ? sum(d).toFixed(2)
          : '—';
      const days = {},
        cats = Object.create(null);
      for (const b of spent) {
        days[b.date] = (days[b.date] || 0) + b.amt;
        cats[b.cat] = (cats[b.cat] || 0) + b.amt;
      }
      const pairs = (obj) =>
        Object.keys(obj)
          .sort()
          .map((k) => [k, obj[k] / 100]);
      msg.textContent =
        (range.recentOnly ? '门户仅返回近期流水，统计为已知支出，可能不完整。' : '') +
        '已返回 ' +
        bills.length +
        ' 条，计入支出 ' +
        spent.length +
        ' 条。分类按商户和交易文字估算，余额变动不计入。';
      if (range.recentOnly)
        msg.append(
          el('a', {
            href: 'https://ecard.uestc.edu.cn/web/guest/personal',
            target: '_blank',
            rel: 'noopener noreferrer',
            text: '查看一卡通门户',
            className: 'link',
          })
        );
      if (!bills.length) {
        out.replaceChildren(
          help(
            range.recentOnly ? '近期记录没有覆盖这个时段，请在一卡通门户核对完整账单。' : '该区间没有可读取的流水。'
          )
        );
        return;
      }
      out.replaceChildren(
        stats([
          [range.recentOnly ? '今日已知 · 元' : '今日 · 元', metric(nowDay)],
          [range.recentOnly ? '本周已知 · 元' : '本周 · 元', metric(week)],
          [range.recentOnly ? '本月已知 · 元' : '本月 · 元', metric(month)],
          ['本月预算 · 元', prefs.budget || '未设'],
        ])
      );
      if (prefs.budget && metric(month) !== '—') {
        const diff = prefs.budget - sum(month);
        out.append(
          node(
            'strong',
            range.recentOnly && diff >= 0
              ? '流水不完整，暂不估算剩余预算'
              : (diff < 0 ? '已超出预算 ' : '剩余预算 ') + Math.abs(diff).toFixed(2) + ' 元',
            diff < 0 ? 'desk-error' : ''
          )
        );
        if (diff < 0) alertOnce('budget' + month, '消费已超出月预算', '请查看校园卡流水');
      }
      out.append(
        monthlyOutlook(spent, range),
        box(
          'desk-pair',
          periodTrend(Object.entries(days),'支出趋势 · 元','消费趋势粒度',
            (range.recentOnly ? '仅近期记录。' : '') + '仅汇总所选区间的已知支出，未返回日期不计为零。', 100),
          box('desk-box', node('strong', '分项支出'), plot(pairs(cats), 'pie'))
        ),
        expenseReport(spent, () => {
          bills = billRows(bills.map((b) => b.record));
          paint(start, end);
        }),
        spendSummary(range, spent, days, month, metric),
        node('h3', '交易记录'),
        table(
          ['日期', '商户或摘要', '交易类型', '分类', '金额（元）'],
          bills.map((r) => [
            r.date,
            r.desc || Object.values(r.record).join(' · '),
            r.type,
            r.expense ? r.cat : r.incoming ? '入账 / 退款' : '未分类',
            r.amt === null ? '—' : (r.amt / 100).toFixed(2),
          ])
        )
      );
    };
    const samples = [...state.powerHistory].sort((a, b) => a.ts - b.ts);
    const changes = [];
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1],
        b = samples[i],
        money = b.remainingMoney - a.remainingMoney;
      if (money > 0 && a.roomName === b.roomName)
        changes.push([fmt(b.ts), '+' + money.toFixed(2), (b.remainingEnergy - a.remainingEnergy).toFixed(2)]);
    }
    history.append(
      node('h3', '电费充值与消耗'),
      energyDetails(samples),
      powerTools(samples),
      help('仅按相邻电费记录估算净增加，可能低于实际充值金额。'),
      changes.length
        ? table(['采样时间', '净增余额（元）', '净增电量（度）'], changes.reverse())
        : help('未检测到余额增加。'),
      btn('查看用电趋势', () => {
        modal.close();
        navigate('power');
      })
    );
    main.append(
      flex(label('从', from), label('到', to), load),
      box('desk-sensitive', flex(label('月预算（元）', limit), budget)),
      msg,
      out,
      history
    );
  };
`;
