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
    const chart = plot(data.map((d) => [d.term.slice(2, 4) + '–' + d.term.slice(7), d.gpa]));
    const readout = box('linked-readout');
    const content = box('desk-box grade-focus', flex(node('strong', '学期绩点'), selector), chart, readout);
    const update = () => {
      const d = data[+selector.value];
      const valid = d.items
        .filter((r) => numeric(mark(r)) !== null)
        .sort((a, b) => numeric(mark(b)) - numeric(mark(a)));
      readout.replaceChildren(
        stats([
          [d.source, d.gpa.toFixed(2)],
          ['所选课程', d.items.length + ' 门'],
          ['需核对', flagsFor(d.items).length + ' 条'],
        ]),
        help('点击折线节点或选择学期可切换。点击课程查看完整成绩。'),
        flex(
          ...(valid.length ? valid : d.items)
            .slice(0, 6)
            .map((r) => btn(r.courseName + ' · ' + (mark(r) || '待公布'), () => open('grade', r.courseName)))
        )
      );
    };
    selector.onchange = update;
    chart.onclick = (e) => {
      const r = chart.getBoundingClientRect();
      const pos = (((e.clientX - r.left) / r.width) * 760 - 48) / 664;
      selector.value = String(Math.max(0, Math.min(data.length - 1, Math.round(pos * (data.length - 1)))));
      update();
    };
    update();
    return content;
  }
`;
