export const accountView = `
  function renderPowerView() {
    const power = state.brief?.power;
    const bar = $('energyReadout');
    clear(bar);
    if (power) {
      const metric = (k, v, u, id) => {
        const fig = figures(v, u);
        if (id) animateFigure(fig, 'energy:' + id, v, u);
        return el('div', {}, [text('meta', k), fig]);
      };
      bar.append(
        metric(
          power.live === false ? '剩余电量 · 上次记录' : '剩余电量',
          power.remainingEnergyKwh?.toFixed(1) ?? '—',
          '度',
          'kwh'
        ),
        metric('电费余额', money(power.remainingMoneyCny), '', 'money')
      );
      if (power.estimatedDaysRemaining != null) bar.append(metric('预计可用', power.estimatedDaysRemaining, '天', 'days'));
    }

    const chartBox = document.getElementById('powerChartBox');
    const summaryEl = document.getElementById('powerTrendSummary');
    clear(chartBox);

    const trend = state.powerTrend;
    const pts = trend && trend.dailyPoints ? trend.dailyPoints : [];
    if (pts.length === 0) {
      empty(chartBox, 'history', '暂无历史记录', state.isStatic ? '' : '查询电费后可在这里查看剩余电量。', 'green');
      summaryEl.textContent = '';
    } else {
      const W = Math.min(640, Math.max(300, window.innerWidth - 64)), H = 240, padL = 56, padR = 28, padT = 22, padB = 34;
      const vals = pts.map((p) => p.remainingEnergyKwh);
      const rawMin = Math.min(...vals);
      const rawMax = Math.max(...vals);
      const minV = rawMin >= 0 ? Math.max(0, Math.floor(rawMin * 0.9)) : Math.floor(rawMin * 1.1 - 2);
      const maxV = Math.ceil(Math.max(rawMax, minV + 10) * 1.05);
      const spanV = Math.max(1, maxV - minV);
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', '近 30 天剩余电量，最高 ' + rawMax + ' 度，最低 ' + rawMin + ' 度');
      // Horizontal grid lines (3 ticks)
      for (let i = 0; i <= 2; i++) {
        const y = padT + (plotH * i) / 2;
        const val = maxV - (spanV * i) / 2;
        const line = document.createElementNS(svgNS, 'line');
        line.setAttribute('x1', String(padL));
        line.setAttribute('x2', String(W - padR));
        line.setAttribute('y1', String(y));
        line.setAttribute('y2', String(y));
        line.setAttribute('stroke', 'var(--border)');
        line.setAttribute('stroke-width', '1');
        svg.appendChild(line);

        const txt = document.createElementNS(svgNS, 'text');
        txt.setAttribute('x', String(padL - 8));
        txt.setAttribute('y', String(y + 4));
        txt.setAttribute('text-anchor', 'end');
        txt.setAttribute('fill', 'var(--muted)');
        txt.setAttribute('font-size', '12');
        txt.textContent = val.toFixed(0);
        svg.appendChild(txt);
      }

      const coords = pts.map((p, idx) => {
        const x = pts.length === 1 ? padL + plotW / 2 : padL + (plotW * idx) / (pts.length - 1);
        const y = padT + plotH - ((p.remainingEnergyKwh - minV) / spanV) * plotH;
        return { x, y, p };
      });

      if (coords.length > 1) {
        const area = document.createElementNS(svgNS, 'polygon');
        area.setAttribute('fill', 'var(--accent-soft)');
        area.setAttribute(
          'points',
          padL + ',' + (H - padB) + ' ' + coords.map((c) => c.x + ',' + c.y).join(' ') + ' ' + (W - padR) + ',' + (H - padB)
        );
        area.setAttribute('opacity', '.62');
        svg.appendChild(area);

        const poly = document.createElementNS(svgNS, 'polyline');
        poly.setAttribute('fill', 'none');
        poly.setAttribute('stroke', 'var(--accent)');
        poly.setAttribute('stroke-width', '2.25');
        poly.setAttribute('stroke-linecap', 'round');
        poly.setAttribute('stroke-linejoin', 'round');
        poly.setAttribute('class', 'power-curve');
        poly.setAttribute('points', coords.map((c) => c.x.toFixed(1) + ',' + c.y.toFixed(1)).join(' '));
        svg.appendChild(poly);
      }

      // 挑选 X 轴日期标签索引，确保相邻标签中心间距 >= 54px，杜绝尾部碰撞
      const minLabelGap = 62;
      const pickedIdx = [];
      for (let idx = 0; idx < coords.length; idx++) {
        if (pickedIdx.length === 0) {
          pickedIdx.push(idx);
          continue;
        }
        const prevIdx = pickedIdx[pickedIdx.length - 1];
        if (idx === coords.length - 1) {
          if (coords[idx].x - coords[prevIdx].x < minLabelGap && pickedIdx.length > 1) {
            pickedIdx.pop();
          }
          if (coords[idx].x - coords[pickedIdx[pickedIdx.length - 1]].x >= 38) {
            pickedIdx.push(idx);
          }
        } else if (coords[idx].x - coords[prevIdx].x >= minLabelGap) {
          pickedIdx.push(idx);
        }
      }
      const pickedSet = new Set(pickedIdx);

      coords.forEach((c, idx) => {
        const dot = document.createElementNS(svgNS, 'circle');
        dot.setAttribute('cx', c.x.toFixed(1));
        dot.setAttribute('cy', c.y.toFixed(1));
        dot.setAttribute('r', coords.length > 12 ? '3' : '4');
        dot.setAttribute('fill', c.p.recharged ? 'var(--ok)' : 'var(--accent)');
        const title = document.createElementNS(svgNS, 'title');
        title.textContent = c.p.date + '：' + c.p.remainingEnergyKwh + ' 度 / ¥' + c.p.remainingMoneyCny + (c.p.recharged ? '（充值）' : '');
        dot.appendChild(title);
        svg.appendChild(dot);

        if (pickedSet.has(idx)) {
          const xlbl = document.createElementNS(svgNS, 'text');
          xlbl.setAttribute('x', c.x.toFixed(1));
          xlbl.setAttribute('y', String(H - 10));
          xlbl.setAttribute('text-anchor', 'middle');
          xlbl.setAttribute('fill', 'var(--muted)');
          xlbl.setAttribute('font-size', '12');
          xlbl.textContent = c.p.date.slice(5);
          svg.appendChild(xlbl);
        }
      });

      chartBox.appendChild(svg);
      summaryEl.textContent =
        '宿舍 ' + trend.roomName +
        ' · 采集 ' + trend.sampleCount + ' 次' +
        ' · 日均消耗 ' + (trend.avgDailyEnergyKwh != null ? (trend.avgDailyEnergyKwh + ' 度') : '待多日数据') +
        ' · 预计可用 ' + (trend.estimatedDaysRemaining != null ? (trend.estimatedDaysRemaining + ' 天') : '待估算');
    }

    // Ecard detail
    const ecBox = document.getElementById('ecardDetailList');
    clear(ecBox);
    const ec = state.brief && state.brief.ecard;
    if (!ec) {
      ecBox.appendChild(el('div', { className: 'empty', text: '暂未获取到一卡通信息。' }));
    } else {
      const pairs = [
        ['当前余额', ec.balanceCny !== undefined ? ('¥ ' + ec.balanceCny.toFixed(2)) : '-'],
        ['卡状态', ec.statusText || '-'],
        ['卡号', ec.cardNo || '—'],
        ['有效期', ec.validUntil || '-'],
      ];
      for (const [k, v] of pairs) {
        ecBox.appendChild(el('div', { className: 'row' }, [
          el('span', { className: 'meta', text: k }),
          el('span', { className: 'row-title num', text: v }),
        ]));
      }
    }

    // Power history table
    const histBox = document.getElementById('powerHistoryTable');
    clear(histBox);
    const snaps = (state.powerHistory || []).slice(-8).reverse();
    if (snaps.length === 0) {
      histBox.appendChild(el('div', { className: 'empty', text: '暂无历史记录。' }));
    } else {
      const tbl = el('table', { className: 'data-table num' });
      tbl.appendChild(el('thead', null, [
        el('tr', null, [el('th', { text: '日期' }), el('th', { text: '剩余电量' }), el('th', { text: '余额' })]),
      ]));
      const tb = el('tbody');
      for (const s of snaps) {
        tb.appendChild(el('tr', null, [
          el('td', { text: s.date }),
          el('td', { text: s.remainingEnergy.toFixed(2) + ' 度' }),
          el('td', { text: '¥ ' + s.remainingMoney.toFixed(2) }),
        ]));
      }
      tbl.appendChild(tb);
      histBox.appendChild(tbl);
    }
  }
`;
