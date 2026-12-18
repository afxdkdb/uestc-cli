// Called only in the HTTPS EAMS WebView, after a user has opted in.
// Same-origin, read-only business requests. Do not follow redirects or answer challenges.
async function syncSchool(label, report = () => {}, signal) {
  const base = 'https://eams.uestc.edu.cn/eams/';
  if (location.origin !== new URL(base).origin || !location.pathname.startsWith('/eams/') ||
      !document.body || document.querySelector('input[type=password]') ||
      !/退出|注销|教务|课程管理|我的课表|学籍管理/.test(document.title + ' ' + document.body.innerText) ||
      /安全验证|人机验证|请完成验证|访问验证|重复登录/.test(document.body.innerText)) throw Error('verify');
  function page(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,style,noscript,template').forEach(node => node.remove());
    return doc;
  }
  async function read(path, fields) {
    const response = await fetch(base + path, {
      signal, mode: 'same-origin', credentials: 'same-origin', redirect: 'manual', cache: 'no-store',
      ...(fields ? { method: 'POST', body: new URLSearchParams(fields) } : {})
    });
    if (response.status === 403) throw Error('denied');
    if (response.status === 202 || response.status === 401 || response.type === 'opaqueredirect') throw Error('verify');
    if (response.status !== 200) throw Error('network');
    const text = await response.text();
    if (text.length > 2 * 1024 * 1024) throw Error('format');
    // A link to SSO in a menu or a script does not mean the session expired.
    if (/pwdEncryptSalt|authserver\/login|type\s*=\s*["']?password|重复登录|安全验证|人机验证|请完成验证|访问验证/i.test(text)) {
      const doc = page(text);
      if (doc.querySelector('input[type=password],form[action*="/authserver/login"],#pwdEncryptSalt') ||
          /安全验证|人机验证|请完成验证|访问验证|重复登录/.test(doc.body.textContent)) throw Error('verify');
    }
    return text;
  }
  function rows(html) {
    // Detached document only. Never attach school markup to the dashboard or run its scripts.
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return Array.from(doc.querySelectorAll('tr'), tr =>
      Array.from(tr.cells, td => td.textContent.replace(/\s+/g, ' ').trim()));
  }
  // The EAMS home header identifies the logged-in student before the logout
  // link. Do not scan course tables, scripts, or arbitrary numbers on the page.
  function headerNumber(text) {
    const header = text.slice(0, 512);
    const end = header.search(/退出|注销/);
    if (end < 0) return null;
    const before = header.slice(0, end);
    const numbers = before.match(/[（(]\s*\d{8,16}\s*[)）]/g) || [];
    if (numbers.length > 1) throw Error('identity');
    if (numbers.length !== 1 || !/[)）]\s*本科/.test(before)) return null;
    return numbers[0].replace(/\D/g, '');
  }
  async function profileNumber() {
    const lines = rows(await read('stdDetail.action'));
    for (const line of lines) {
      const n = line.findIndex(key => /^学号[:：]?$/.test(key.replace(/\s/g, '')));
      if (n >= 0 && line[n + 1] && /^[a-zA-Z0-9_-]{3,40}$/.test(line[n + 1])) return line[n + 1];
    }
    throw Error('identity');
  }
  async function digest(number) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(number));
    return btoa(String.fromCharCode(...new Uint8Array(bytes)));
  }
  report(1);
  const header = location.pathname === '/eams/home.action' && headerNumber(document.body.innerText);
  const student = await digest(header || await profileNumber());
  report(2);
  const calendar = await read('dataQuery.action', {
    tagId: 'semesterBar00000000000Semester', dataType: 'semesterCalendar', value: '183', empty: 'false'
  });
  const ids = new Set();
  for (const block of calendar.match(/\{[^{}]{1,1200}\}/g) || []) {
    const year = /["']?\bschoolYear["']?\s*:\s*["'](\d{4}-\d{4})["']/.exec(block);
    const name = /["']?\bname["']?\s*:\s*["']?([12])\b/.exec(block);
    const id = /["']?\bid["']?\s*:\s*["']?(\d{1,10})\b/.exec(block);
    if (year && name && id && year[1] + '-' + name[1] === label) ids.add(id[1]);
  }
  if (ids.size !== 1) throw Error('term');
  const semesterId = Array.from(ids)[0];
  report(3);
  const entry = await read('courseTableForStd.action');
  const own = /bg\.form\.addInput\s*\([^,]+,\s*["']ids["']\s*,\s*["'](\d+)["']\s*\)/.exec(entry) ||
    /["']ids["']\s*[:,=]\s*["']?(\d{3,})/.exec(entry);
  if (!own) throw Error('format');
  report(4);
  const html = await read('courseTableForStd!courseTable.action', {
    ignoreHead: '1', 'setting.kind': 'std', startWeek: '', 'semester.id': semesterId, ids: own[1]
  });
  // Keep only course constructors and numerical slot indices, never page scripts or hidden fields.
  const marker = /activity\s*=\s*new\s+TaskActivity\s*\(/g;
  const fragments = html.split(marker).slice(1);
  if (!fragments.length || fragments.length > 250) throw Error('format');
  const schedule = fragments.map(part => {
    const args = /^((?:"(?:[^"\x5c]|\x5c.)*"|'(?:[^'\x5c]|\x5c.)*'|[^'"()])*)\)\s*;/.exec(part);
    const slots = part.match(/index\s*=\s*\d+\s*\*\s*unitCount\s*\+\s*\d+\s*;/g);
    if (!args || args[1].length > 2048 || !slots) throw Error('format');
    return 'activity = new TaskActivity(' + args[1] + ');\n' + slots.join('\n');
  }).join('\n');

  const escape = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function exam(html) {
    const table = rows(html);
    const index = table.findIndex(cols => ['课程名称','考试日期','考试时间'].every(s => cols.some(c => c.includes(s))));
    if (index < 0) {
      const message = new DOMParser().parseFromString(html, 'text/html').body.textContent.trim();
      if (/^(?:暂无|没有|无)(?:考试安排|考试记录|符合条件的记录|数据|记录)[。！!]?$/.test(message)) return null;
      throw Error('format');
    }
    if (table[index].length < 7) throw Error('format');
    const header = table[index];
    const records = table.slice(index + 1).filter(cols => cols.length >= 7);
    if (!records.length) {
      if (table.slice(index + 1).every(row => !row.join('').trim() || /暂无|没有|无记录|无数据|未安排考试/.test(row.join('')))) return null;
      throw Error('format');
    }
    const keep = header.map(key => /课程序号|课程代码|编号|课程名称|考试日期|考试时间|考试地点|考场|教室|座位|情况|状态/.test(key));
    return '<table>' + [header, ...records].map((cols, n) => {
      const tag = n ? 'td' : 'th';
      return '<tr>' + cols.map((value,i) => '<' + tag + '>' + (keep[i] ? escape(value) : '') + '</' + tag + '>').join('') + '</tr>';
    }).join('') + '</table>';
  }
  const exams = [];
  for (let kind = 1; kind <= 4; kind++) {
    if (kind !== 1) await new Promise(resolve => setTimeout(resolve, 350));
    report(4 + kind);
    exams.push(exam(await read('stdExamTable!examTable.action?examType.id=' + kind + '&semester.id=' + semesterId)));
  }
  report(9);
  // Reconfirm the account with a fresh response. Never trust a stale header
  // twice, even if the visible page did not navigate during the requests.
  const fresh = header && headerNumber(page(await read('home.action')).body.textContent);
  if (student !== await digest(fresh || await profileNumber())) throw Error('identity');
  return { student, label, semesterId, schedule, exams };
}
