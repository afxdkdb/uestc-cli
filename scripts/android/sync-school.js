// Called only in the HTTPS EAMS WebView, after a user has opted in.
// Same-origin, read-only business requests. Do not follow redirects or answer challenges.
async function syncSchool(label, report = () => {}, signal) {
  const base = 'https://eams.uestc.edu.cn/eams/';
  const home = location.pathname === '/eams/home.action';
  const courses = location.pathname === '/eams/courseTableForStd.action';
  const examsPage = location.pathname === '/eams/stdExamTable.action';
  if (location.origin !== new URL(base).origin || !(home || courses || examsPage) || !document.body)
    throw Error('verify');
  // The standalone course selector has no menu, logout link or "我的课表" title.
  // Match its labels only at the corresponding official URL. Never treat labels as identity.
  function checkPage() {
    const text = (document.title + ' ' + document.body.innerText).replace(/\s/g, '');
    if (document.querySelector('input[type=password],form[action*="/authserver/login"],#pwdEncryptSalt') ||
        /安全验证|人机验证|请完成验证|访问验证|重复登录|统一身份认证登录/.test(text)) throw Error('verify');
    if (/退出|注销|教务|课程管理|我的课表|学籍管理/.test(text)) return true;
    if (courses) return /课表类型/.test(text) && /选择教学周|学年学期/.test(text);
    return examsPage && /考试类型|考试类别|我的考试/.test(text) && /学年学期|考试时间/.test(text);
  }
  if (!checkPage()) throw Error('format');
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
  async function liveHeader() {
    return headerNumber(page(await read('home.action')).body.textContent);
  }
  // Use only a complete, unique option from the school form. A blank text box,
  // a preselected future term or an unlabelled hidden ID is not evidence.
  function formTerm(doc) {
    const candidates = new Set();
    for (const option of doc.querySelectorAll('select[name="semester.id"] option')) {
      const text = option.textContent.replace(/\s/g, '').replace(/学年第([12])学期$/, '-$1');
      if (text === label && /^\d{1,10}$/.test(option.value)) candidates.add(option.value);
    }
    if (candidates.size > 1) throw Error('term');
    return Array.from(candidates)[0];
  }
  async function semester() {
    if (!home) {
      // EAMS fills the selector asynchronously after the WebView load callback.
      let selected = formTerm(document);
      if (!selected && document.querySelector('select[name="semester.id"],input[id*="semesterBar"],input[name="semester.id"]')) {
        for (let n = 0; n < 6 && !selected; n++) {
          await new Promise(resolve => setTimeout(resolve, 200));
          if (signal && signal.aborted) throw Error('cancelled');
          if (!checkPage()) throw Error('format');
          selected = formTerm(document);
        }
      }
      // The school also publishes the term options in its course-search menu.
      // Only read the menu, never submit a search or guess an ID from the year.
      if (!selected && courses) selected = formTerm(page(await read('publicSearch.action')));
      if (selected) return selected;
    }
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
    return Array.from(ids)[0];
  }
  report(1);
  const header = home ? headerNumber(document.body.innerText) : await liveHeader();
  const student = await digest(header || await profileNumber());
  report(2);
  const semesterId = await semester();
  report(3);
  // Match the desktop client's semester selection for this private EAMS
  // session. Never read cookies, infer a term ID, or modify authentication.
  if (!/^\d{1,10}$/.test(semesterId)) throw Error('term');
  document.cookie = 'semester.id=' + semesterId + '; Path=/eams; Secure; SameSite=Lax';

  // Only look for the student timetable's own parameter. A student number,
  // semester, project, course or other generic "id" is never a substitute.
  const tablePath = 'courseTableForStd!courseTable.action';
  const candidates = new Set();
  let sawParameter = false;
  function addId(value) {
    sawParameter = true;
    const id = value.trim().replace(/^,|,$/g, '').trim();
    if (!id) return;
    if (!/^[1-9]\d{0,15}$/.test(id)) throw Error('entryConflict');
    candidates.add(id);
    if (candidates.size > 1) throw Error('entryConflict');
  }
  function readScript(source) {
    if (!source || source.length > 2 * 1024 * 1024) return;
    // Parse literal arguments and simple local constants, never run school code.
    const calls = /(?:\bbg\s*\.\s*)?\bform\s*\.\s*addInput\s*\(\s*[^,;]{1,128},\s*["']ids["']\s*,\s*("[\d, ]{0,80}"|'[\d, ]{0,80}'|[^,;)\r\n]{1,100})\s*[,)]/g;
    let match;
    while ((match = calls.exec(source))) {
      sawParameter = true;
      const arg = match[1].trim();
      const value = /^(?:(["'])([\d,\s]*)\1|(\d+))$/.exec(arg);
      if (value) addId(value[2] || value[3] || '');
      else if (/^[A-Za-z_]\w{0,47}$/.test(arg)) {
        const declarations = /\b(?:const|var|let)\s+([A-Za-z_]\w*)\s*=\s*(["']?)(\d+)\2\s*(?=[;,]|$)/g;
        let decl;
        while ((decl = declarations.exec(source))) if (decl[1] === arg) addId(decl[3]);
      }
    }
    // Some versions construct a parameter object instead of calling addInput.
    const fields = /(?:^|[,{;]\s*)(?:["']ids["']|ids)\s*[:=]\s*(["']?)([\d, ]+?)\1\s*(?=[,};]|$)/g;
    if (source.includes(tablePath) || /setting\.kind|^\s*\{?\s*["']ids["']\s*[:=]/.test(source)) {
      while ((match = fields.exec(source))) addId(match[2]);
    }
  }
  function readForm(doc) {
    for (const script of doc.querySelectorAll('script:not([src])')) readScript(script.textContent);
    for (const form of doc.querySelectorAll('form,iframe[src],frame[src]')) {
      const isForm = form.tagName === 'FORM';
      const action = form.getAttribute(isForm ? 'action' : 'src') || '';
      let target;
      try { target = new URL(action, base + 'courseTableForStd.action'); } catch { continue; }
      if (target.origin !== location.origin ||
          !['/eams/' + tablePath, '/eams/courseTableForStd.action'].includes(target.pathname)) continue;
      if (!isForm && target.pathname !== '/eams/' + tablePath) continue;
      if (target.searchParams.has('setting.kind') && target.searchParams.get('setting.kind') !== 'std') continue;
      const kind = form.querySelector('[name="setting.kind"]');
      if (kind && kind.value !== 'std') continue;
      for (const id of target.searchParams.getAll('ids')) addId(id);
      for (const input of form.querySelectorAll('input[type="hidden"][name="ids"],input[type="hidden"]#ids')) {
        if (!input.disabled && input.form === form) addId(input.value);
      }
    }
    // Some versions emit a standalone hidden parameter before creating the
    // submission form. Only accept it on the identified student selector.
    if (/课表类型/.test(doc.body.textContent) && /学生课表/.test(doc.body.textContent)) {
      for (const input of doc.querySelectorAll('input[type="hidden"][name="ids"]')) {
        if (!input.form && !input.hasAttribute('form') && !input.disabled) addId(input.value);
      }
    }
  }
  if (courses) {
    if (!checkPage()) throw Error('format');
    readForm(document);
  }
  if (!candidates.size) {
    // A blank selector can be a pre-initialization shell. Reopen the normal
    // entry once with the confirmed term. Stop immediately on a challenge.
    const entry = await read('courseTableForStd.action');
    if (entry.includes('<')) {
      const doc = new DOMParser().parseFromString(entry, 'text/html');
      if (doc.querySelector('input[type=password],form[action*="/authserver/login"],#pwdEncryptSalt')) throw Error('verify');
      readForm(doc);
    } else readScript(entry);
    if (!candidates.size && courses) {
      // Wait only for a late form update in the existing WebView, no polling
      // of the school server. Recheck the page after every asynchronous turn.
      for (let n = 0; n < 8 && !candidates.size; n++) {
        await new Promise(resolve => setTimeout(resolve, 250));
        if (signal && signal.aborted) throw Error('cancelled');
        if (!checkPage()) throw Error('format');
        readForm(document);
      }
    }
  }
  if (!candidates.size) {
    if (sawParameter) throw Error('entryEmpty');
    if (courses && typeof window !== 'undefined' && !window.bg && document.querySelector('script[src]'))
      throw Error('entryScripts');
    throw Error('entryMissing');
  }
  const ownId = Array.from(candidates)[0];
  report(4);
  const html = await read(tablePath, {
    ignoreHead: '1', 'setting.kind': 'std', startWeek: '', 'semester.id': semesterId, ids: ownId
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
  const fresh = header && await liveHeader();
  if (student !== await digest(fresh || await profileNumber())) throw Error('identity');
  return { student, label, semesterId, schedule, exams };
}
