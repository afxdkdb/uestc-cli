// Evaluated only after the user taps Read. Construct a minimal table from visible
// cells, never page HTML, input fields, inline scripts or session information.
(schedule) => {
  const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const visible = cell => cell.getClientRects().length > 0 && cell.ownerDocument.defaultView
    .getComputedStyle(cell).visibility === 'visible';
  const matches = [];
  function visit(doc, depth) {
    const here = doc.location;
    if (here.origin !== 'https://eams.uestc.edu.cn' || !here.pathname.startsWith('/eams/') ||
        doc.readyState === 'loading' || Array.from(doc.querySelectorAll('input[type=password]')).some(visible)) return;
    for (const table of doc.querySelectorAll('table')) {
      if (!visible(table)) continue;
      if (schedule) {
        const cells = Array.from(table.querySelectorAll('td[title]')).filter(cell =>
          /^TD\d{1,2}_0$/.test(cell.id) && cell.closest('table') === table && visible(cell) && cell.title.trim());
        if (cells.length) matches.push(cells.map(cell =>
          '<td id="' + cell.id + '" rowspan="' + cell.rowSpan + '" title="' + escape(cell.title) + '">').join('\n'));
      } else {
        if (table.querySelector('table')) continue;
        const rows = Array.from(table.rows).filter(visible).map(row =>
          Array.from(row.cells).map(cell => visible(cell) ? cell.innerText.trim() : ''));
        const index = rows.findIndex(row => ['课程名称','考试日期'].every(name => row.some(s => s.includes(name))) &&
          row.some(s => /考试时间|^考试安排$/.test(s)));
        if (index < 0 || index + 1 >= rows.length) continue;
        const keep = rows[index].map(name => /课程序号|课程代码|编号|课程名称|考试日期|考试时间|^考试安排$|考试地点|考场|教室|座位|情况|状态/.test(name));
        matches.push('<table>' + rows.slice(index).map((cells, n) => {
          const tag = n ? 'td' : 'th';
          return '<tr>' + cells.map((text, i) => '<' + tag + '>' + (keep[i] ? escape(text) : '') + '</' + tag + '>').join('') + '</tr>';
        }).join('') + '</table>');
      }
    }
    if (depth < 4) for (const frame of doc.querySelectorAll('iframe,frame')) {
      if (visible(frame) && frame.contentDocument) visit(frame.contentDocument, depth + 1);
    }
  }
  visit(document, 0);
  return matches.length === 1 && matches[0].length <= 120000 ? matches[0] : '';
}
