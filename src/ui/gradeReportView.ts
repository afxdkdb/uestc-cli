export const gradeReportView = String.raw`
  // Render on the user's device so the PDF uses the same Chinese fonts on all platforms.
  // Each page is a JPEG, and offsets are byte counts, independent of locale.
  function campusPdf(pages) {
    const parts = [],
      offsets = [0];
    let position = 0;
    function put(s) {
      const bytes = typeof s === 'string' ? new TextEncoder().encode(s) : s;
      parts.push(bytes);
      position += bytes.length;
    }
    function object(index, data) {
      offsets[index] = position;
      put(index + ' 0 obj\n' + data + '\nendobj\n');
    }
    put('%PDF-1.4\n');
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(
      2,
      '<< /Type /Pages /Count ' +
        pages.length +
        ' /Kids [' +
        pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ') +
        '] >>'
    );
    pages.forEach((jpeg, i) => {
      const id = 3 + i * 3;
      const drawing = 'q\n595 0 0 842 0 0 cm\n/Image Do\nQ\n';
      object(
        id,
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Image ' +
          (id + 2) +
          ' 0 R >> >> /Contents ' +
          (id + 1) +
          ' 0 R >>'
      );
      object(id + 1, '<< /Length ' + drawing.length + ' >>\nstream\n' + drawing + 'endstream');
      offsets[id + 2] = position;
      put(
        id +
          2 +
          ' 0 obj\n<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
          jpeg.length +
          ' >>\nstream\n'
      );
      put(jpeg);
      put('\nendstream\nendobj\n');
    });
    const start = position;
    put('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
    for (const x of offsets.slice(1)) put(String(x).padStart(10, '0') + ' 00000 n \n');
    put('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n');
    return new Blob(parts, { type: 'application/pdf' });
  }

  function saveGradePdf(rows, summary) {
    if (layout.private || !rows.length) return notifyUI('请先退出隐私模式并查询成绩。');
    try {
      const list = [...rows].sort((a, b) => termKey(b.semester).localeCompare(termKey(a.semester)));
      const flags = flagsFor(list);
      const pages = [],
        canvas = el('canvas', { width: 1190, height: 1684 }),
        ctx = canvas.getContext('2d');
      const perPage = 20,
        count = Math.ceil(list.length / perPage);
      const gpa = avg(
        list,
        (r) => r.gpa,
        (r) => r.credit
      );
      const score = avg(list, mark, (r) => r.credit);
      const official = summary.find((s) => s.isTotal)?.gpa;
      const text = (s, x, y, size, width, color = '#222949', bold = false) => {
        ctx.fillStyle = color;
        ctx.font = (bold ? 'bold ' : '') + size + 'px system-ui, sans-serif';
        ctx.fillText(String(s === '' || s == null ? '—' : s), x, y, width);
      };
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, 1190, 1684);
        text('成电校园   /   个人学业分析', 64, 94, 40, 830, '#272454', true);
        text(nowDay, 938, 92, 26, 200, '#545d79');
        const stats = [
          ['当前筛选', list.length + ' 门'],
          ['估算绩点', gpa],
          ['加权均分', score],
          ['需核对', flags.length + ' 条'],
        ];
        stats.forEach(([title, n], j) => {
          const x = 64 + j * 270;
          ctx.fillStyle = ['#efecff', '#e3f3ff', '#e1f7ef', '#fff3cf'][j];
          ctx.fillRect(x, 135, 250, 124);
          text(title, x + 20, 180, 24, 206, '#4c536e');
          text(n, x + 20, 231, 34, 206, '#233357', true);
        });
        text(
          (official != null && official !== '' ? '教务累计绩点 ' + official + '     ' : '') +
            '估算仅按有对应数值和有效学分的记录加权，含重修。',
          64,
          311,
          22,
          1050,
          '#525d7e'
        );
        const row = (cells, y, bold) =>
          cells.forEach((s, j) =>
            text(
              s,
              [76, 281, 698, 811, 925, 1020][j],
              y,
              22,
              [184, 390, 99, 92, 82, 100][j],
              bold ? '#5455a5' : '#262e51',
              bold
            )
          );
        row(['学期', '课程', '学分', '成绩', '绩点', '核对'], 378, true);
        list.slice(i * perPage, (i + 1) * perPage).forEach((r, j) => {
          const y = 428 + j * 57;
          if (!(j % 2)) {
            ctx.fillStyle = '#f4f6fc';
            ctx.fillRect(64, y - 33, 1062, 54);
          }
          const rule = flags.find((f) => f[0] === r.courseName && f[1] === r.semester);
          row(
            [termKey(r.semester), r.courseName, r.credit, mark(r), r.gpa, rule ? rule[2].split(' · ')[0] : ''],
            y
          );
        });
        text('仅供个人学习规划。正式成绩及学分认定请以教务系统为准。', 64, 1608, 21, 900, '#5c647e');
        text(i + 1 + ' / ' + count, 1020, 1608, 21, 110, '#5c647e');
        const encoded = canvas.toDataURL('image/jpeg', 0.9);
        if (!encoded.startsWith('data:image/jpeg;base64,')) throw Error();
        pages.push(un64(encoded.split(',')[1]));
      }
      saveBlob(campusPdf(pages), 'campus-grades-' + nowDay + '.pdf');
    } catch (e) {
      notifyUI('无法保存报告，请缩小成绩范围或使用打印功能。');
    }
  }

  function linkedGrades(groups, summary, filtered) {
    const data = [...groups]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([term, items]) => {
        const known =
          !filtered &&
          summary.find(
            (s) => !s.isTotal && termKey(s.schoolYear + ' ' + s.semester) === term && numeric(s.gpa) !== null
          );
        const gpa = known
          ? Number(known.gpa)
          : numeric(
              avg(
                items,
                (r) => r.gpa,
                (r) => r.credit
              )
            );
        return { term, items, gpa, source: known ? '教务绩点' : '学分加权估算' };
      })
      .filter((d) => d.gpa !== null);
    if (!data.length) return help('当前记录暂无可核对的学期绩点。');
    const selector = select(
      data.map((d, i) => [String(i), termTitle(d.term)]),
      String(data.length - 1),
      '联动查看学期'
    );
    // Separate term buttons keep point labels legible and keyboard-selectable on narrow screens.
    const values = data.map(d => d.gpa);
    const top = Math.max(...values), span = Math.max(1, top - Math.min(...values));
    const y = d => 22 + (top - d.gpa) * 82 / span;
    const chart = box('gv-chart');
    chart.style.setProperty('--terms', String(data.length));
    if (data.length > 1) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 ' + (data.length - 1) * 100 + ' 120');
      svg.setAttribute('preserveAspectRatio','none');
      svg.setAttribute('aria-hidden','true');
      const line = document.createElementNS(svg.namespaceURI,'polyline');
      line.setAttribute('points', data.map((d,i) => i * 100 + ',' + y(d)).join(' '));
      svg.append(line);
      chart.append(svg);
    }
    const points = data.map((d, i) => {
      const point = btn('', () => {
        selector.value = String(i);
        selector.dispatchEvent(new Event('change',{bubbles:true}));
      }, 'gv-term');
      const label = termTitle(d.term) + ' · ' + d.source + ' ' + d.gpa.toFixed(2);
      point.title = label;
      point.setAttribute('aria-label',label);
      point.style.setProperty('--y', y(d) + 'px');
      point.append(node('b', d.gpa.toFixed(2)), node('small', d.term.replace(/^(\d{4})-\d{4}-(\d+)$/, '$1-$2')));
      return point;
    });
    chart.append(...points);
    const viewport = box('gv-viewport', chart);
    const readout = box('linked-readout');
    const content = box('grade-focus gv-body',
      box('gv-columns', box('gv-trend', flex(node('strong', '学期绩点'), selector), viewport,
        help('点选学期切换课程，点击课程查看完整成绩。')), readout)
    );
    const reveal = () => {
      const selected = points[+selector.value];
      if (selected && viewport.clientWidth)
        viewport.scrollLeft = selected.offsetLeft + (selected.offsetWidth - viewport.clientWidth) / 2;
    };
    const update = () => {
      const d = data[+selector.value];
      points.forEach((p,i) => p.setAttribute('aria-pressed',String(i === +selector.value)));
      reveal();
      const ordered = [...d.items].sort((a,b)=>(numeric(mark(b))??-1) - (numeric(mark(a))??-1));
      const links = box('gv-course-links');
      const more = btn('', () => display(!expanded),'gv-more');
      let expanded = false;
      function display(all) {
        expanded = all;
        links.replaceChildren(...ordered.slice(0,all ? ordered.length : 6).map(r=>{
          const action = btn('', () => open('grade', r.courseName));
          action.title = r.courseName + ' · 查看完整成绩';
          action.append(node('span', r.courseName), node('b', mark(r) || '待公布'), icon('right'));
          return action;
        }));
        more.textContent = all ? '收起课程' : '查看全部 ' + ordered.length + ' 门';
        more.setAttribute('aria-expanded',String(all));
      }
      display(false);
      readout.replaceChildren(
        stats([
          [d.source, d.gpa.toFixed(2)],
          ['所选课程', d.items.length + ' 门'],
          ['需核对', flagsFor(d.items).length + ' 条'],
        ]),
        links, ...(ordered.length>6?[more]:[])
      );
    };
    selector.onchange = update;
    update();
    requestAnimationFrame(reveal);
    return content;
  }
`;
