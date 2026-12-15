import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { Script } from 'node:vm';
import { renderDashboardHtml, type StaticDashboardSnapshot } from '../src/ui/dashboard.js';

const nonce = 'dashboardTestNonce';

function course(courseId: string, dayOfWeek: number, startSection: number, endSection: number) {
  return {
    courseId,
    courseName: '课程 ' + courseId,
    teacher: '任课教师',
    room: '示例教室',
    weeks: [1, 2],
    weeksText: '1-2',
    slots: [{ dayOfWeek, startSection, endSection }],
  };
}

const courses = [
  course('A', 1, 1, 1),
  course('B', 3, 9, 11),
  course('C', 7, 9, 12),
  course('D', 2, 3, 4),
  course('E', 2, 4, 5),
  course('F', 2, 5, 6),
  course('G', 4, 3, 4),
  course('H', 4, 3, 4),
];

const snapshot: StaticDashboardSnapshot = {
  mode: 'static',
  brief: {
    generatedAt: 0,
    beijingDate: '2026-09-07',
    beijingTime: '08:00',
    dayOfWeek: 1,
    weekdayLabel: '星期一',
    principal: null,
    term: {
      academicYear: '2026-2027',
      semester: '第1学期',
      startDate: '2026-09-07',
      totalWeeks: 20,
      currentWeek: 1,
    },
    todayClasses: [],
    tomorrowClasses: [],
    upcomingExams: [],
    cacheStatus: { hasSchedule: true, scheduleCourseCount: courses.length, hasExams: false, examsCount: 0 },
    nextBus: { nowBeijing: '08:00', dayType: 'weekday', departures: [] },
    notices: [],
    alerts: [],
    degraded: [],
  },
  cache: { v: 1, schedule: { semesterId: 'example', syncedAt: 0, courses } },
  powerTrend: null,
  powerHistory: [],
};

it('keeps live and exported dashboard scripts self-contained and nonce protected', () => {
  for (const staticSnapshot of [snapshot, null]) {
    const html = renderDashboardHtml({ nonce, ...(staticSnapshot ? { staticSnapshot } : {}) });
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    assert.ok(scripts.length > 0);
    for (const [, attributes, source] of scripts) {
      assert.equal(attributes?.trim(), 'nonce="' + nonce + '"');
      assert.doesNotThrow(() => new Script(source!));
    }
    assert.doesNotMatch(html, /\sstyle=|<link[^>]+rel="stylesheet"|\s(?:href|src)="https?:/);
    assert.equal(html.includes('http-equiv="Content-Security-Policy"'), Boolean(staticSnapshot));
  }
});

// Set UESTC_TEST_BROWSER to a Chromium executable to exercise layout without a browser dependency.
const browser = process.env.UESTC_TEST_BROWSER;
it('fills each course interval including partial and complete overlaps', { skip: !browser }, () => {
  const html = renderDashboardHtml({ nonce, staticSnapshot: snapshot });
  const probe = `<script nonce="${nonce}">
    const byId = id => document.getElementById(id);
    const rect = node => node.getBoundingClientRect();
    const aligned = (a, b) => Math.abs(a - b) < 1;
    function check() {
      const rows = Array.from(document.querySelectorAll('tbody .tt-period'), rect);
      const columns = Array.from(document.querySelectorAll('thead th'), rect);
      const cells = Array.from(document.querySelectorAll('.tt-block'));
      const expected = window.__UESTC_STATIC__.cache.schedule.courses;
      if (cells.length !== expected.length) throw Error('missing courses');
      for (const course of expected) {
        const { dayOfWeek, startSection, endSection } = course.slots[0];
        const button = cells.find(cell => cell.querySelector('.tt-name').textContent === course.courseName);
        const box = rect(button);
        const column = columns[dayOfWeek];
        if (!aligned(box.top, rows[startSection - 1].top) || !aligned(box.bottom, rows[endSection - 1].bottom))
          throw Error('incorrect period for ' + course.courseName);
        if (box.left < column.left - 1 || box.right > column.right + 1 || box.width === 0)
          throw Error('incorrect day for ' + course.courseName);
        for (const other of cells) {
          if (other === button) continue;
          const b = rect(other);
          if (Math.min(b.right, box.right) > Math.max(b.left, box.left) &&
              Math.min(b.bottom, box.bottom) > Math.max(b.top, box.top))
            throw Error('obscured course ' + course.courseName);
        }
      }
    }
    try {
      byId('nav-schedule').click();
      check();
      window.__UESTC_STATIC__.cache.schedule.courses[0].slots.push({dayOfWeek: 1.5, startSection: 2, endSection: 3});
      byId('btnNextWeek').click();
      check();
      byId('btnThisWeek').click();
      check();
      const exports = document.querySelectorAll('[data-export]');
      if (!byId('btnSync').disabled || exports.length !== 3 || [...exports].some(button => !button.disabled))
        throw Error('offline controls');
      if (byId('busNowMeta').textContent !== '截至 08:00') throw Error('snapshot time changed');
      document.body.textContent = 'layout passed';
    } catch (err) {
      document.body.textContent = err.message;
    }
  </script>`;
  checkInBrowser(html.replace('</body>', probe + '</body>'), 'layout passed');
});

it('filters semester exams at the Beijing end minute without narrowing exports', { skip: !browser }, () => {
  const html = renderDashboardHtml({ nonce });
  const mock = `<script nonce="${nonce}">
    let now = Date.parse('2026-12-31T11:59:40+08:00'), tick, requests = 0;
    Date.now = () => now;
    window.setTimeout = (fn, ms) => { tick = () => { now += ms; fn(); }; return 1; };
    const brief = ${JSON.stringify(snapshot.brief)};
    const exam = (courseName, date, timeRange) => ({ courseName, date, timeRange, status: '正常' });
    const exams = [
      exam('A', '2026/12/9', '10:00-12:00'),
      exam('B', '2026-12-31', '第17周 星期四 10：00–12：00'),
      exam('C', '2026-12-31', '待定'),
      exam('D', '2027-1-1', '8:00 至 9:30'),
    ];
    brief.upcomingExams = [{ ...exams[1], daysLeft: 0 }];
    window.fetch = async () => {
      requests++;
      return { ok: true, json: async () => ({ ok: true, data: { brief, exams } }) };
    };
  </script>`;
  const probe = `<script nonce="${nonce}">
    window.addEventListener('load', () => {
      const byId = id => document.getElementById(id);
      const [all, finished, pending] = byId('examFilter').querySelectorAll('input');
      function check(courses, count) {
        const rows = [...byId('allExamsList').querySelectorAll('.exam')];
        if (rows.map(row => row.querySelector('.row-title').textContent).join('') !== courses)
          throw Error('wrong list for ' + courses);
        const counts = [...byId('examFilter').querySelectorAll('span')].map(n => n.textContent).join(',');
        if (counts !== [4, count, 4 - count].join(',')) throw Error('wrong counts ' + counts);
        for (const row of rows) {
          const done = 'ABCD'.indexOf(row.querySelector('.row-title').textContent) < count;
          if (row.querySelector('.tag').textContent !== (done ? '已考完' : '未考完')) throw Error('wrong badge');
        }
      }
      try {
        byId('nav-schedule').click();
        check('ABCD', 1);
        finished.click();
        check('A', 1);
        tick();
        check('AB', 2);
        pending.click();
        check('CD', 2);
        document.querySelector('#termExams [data-export]').click();
        if (!byId('exportScope').textContent.includes('4 场')) throw Error('filtered export');
        byId('exportDialog').close();
        now = Date.parse('2027-01-01T00:00:00+08:00');
        document.dispatchEvent(new Event('visibilitychange'));
        check('D', 3);
        now = Date.parse('2027-01-01T09:30:00+08:00');
        document.dispatchEvent(new Event('visibilitychange'));
        check('', 4);
        if (!byId('allExamsList').textContent.includes('全部结束')) throw Error('no empty state');
        all.click();
        check('ABCD', 4);
        if (requests !== 1 || !byId('todayExamsList').textContent.includes('今天')) throw Error('side effect');
        document.body.textContent = 'semester passed';
      } catch (err) { document.body.textContent = err.message; }
    });
  </script>`;
  checkInBrowser(html.replace('</head>', mock + '</head>').replace('</body>', probe + '</body>'), 'semester passed');
});

it('filters semester exams using the snapshot clock when offline', { skip: !browser }, () => {
  const exam = {
    courseName: 'A', examType: 1, examTypeName: '期末考试', date: '2026-09-07',
    timeRange: '08:00-10:00', address: '', seat: '', status: '正常',
  };
  const exams = { semesterId: 'example', examType: '1', syncedAt: 0, exams: [exam, { ...exam, date: '待定' }] };
  const staticSnapshot = { ...snapshot, cache: { ...snapshot.cache, exams } };
  const html = renderDashboardHtml({ nonce, staticSnapshot });
  const probe = `<script nonce="${nonce}">
    window.addEventListener('load', () => {
      document.querySelector('#examFilter [value="finished"]').click();
      const empty = document.getElementById('allExamsList').textContent.includes('暂无已考完');
      document.querySelector('#examFilter [value="pending"]').click();
      if (empty && document.querySelectorAll('#allExamsList .exam').length === 2)
        document.body.textContent = 'snapshot passed';
    });
  </script>`;
  checkInBrowser(html.replace('</head>', '<script nonce="' + nonce + '">Date.now = () => 1893456000000</script></head>')
    .replace('</body>', probe + '</body>'), 'snapshot passed');
});

it('updates both shuttle panels at minute boundaries without refetching the dashboard', { skip: !browser }, () => {
  const html = renderDashboardHtml({ nonce });
  const mock = `<script nonce="${nonce}">
    let now = Date.parse('2026-09-11T13:28:45+08:00'), requests = 0;
    const timers = new Map();
    Date.now = () => now;
    window.setTimeout = (fn, ms) => { timers.set(fn, ms); return fn; };
    window.clearTimeout = id => timers.delete(id);
    const brief = ${JSON.stringify(snapshot.brief)};
    brief.beijingDate = '2026-09-11';
    brief.nextBus.departures = [{ direction: 'qsh-sh' }, { direction: 'sh-qsh' }];
    window.fetch = async () => {
      requests++;
      return { ok: true, json: async () => ({ ok: true, data: { brief } }) };
    };
  </script>`;
  const probe = `<script nonce="${nonce}">
    window.addEventListener('load', () => {
      const byId = id => document.getElementById(id);
      function check(time, outbound, inbound) {
        for (const id of ['busNowMeta', 'routeClock']) {
          if (!byId(id).textContent.includes(time)) throw Error(id + ' clock mismatch at ' + time);
        }
        for (const id of ['todayBusList', 'fullBusList']) {
          const routes = byId(id).querySelectorAll('.route');
          if (!routes[0].textContent.includes(outbound) || !routes[1].textContent.includes(inbound))
            throw Error(id + ' departures mismatch at ' + time);
        }
        if (requests !== 1 || timers.size !== 1) throw Error('unexpected requests or timers');
      }
      function tick(delay) {
        const [[fn, ms]] = timers;
        if (ms !== delay) throw Error('timer not aligned to the minute');
        timers.delete(fn);
        now += ms;
        fn();
      }
      try {
        check('13:28', '2 分钟后', '2 分钟后');
        tick(15000);
        check('13:29', '1 分钟后', '1 分钟后');
        tick(60000);
        check('13:30', '16:40', '15:30');
        if (byId('fullBusList').querySelector('.later').textContent.includes('13:30')) throw Error('stale departure');
        let hidden = true;
        Object.defineProperty(document, 'hidden', { get: () => hidden });
        document.dispatchEvent(new Event('visibilitychange'));
        if (timers.size) throw Error('hidden tab kept its timer');
        now = Date.parse('2026-09-11T23:59:30+08:00');
        hidden = false;
        document.dispatchEvent(new Event('visibilitychange'));
        check('23:59', '明日首班 08:00', '明日首班 08:00');
        if (!byId('dayChanged').hidden) throw Error('premature day warning');
        if (!byId('view-schedule').querySelector('[data-export]').disabled) throw Error('empty export');
        tick(30000);
        if (byId('dayChanged').hidden) throw Error('missing day warning');
        check('00:00', '08:00', '08:00');
        if (!byId('busDay').textContent.includes('周末')) throw Error('wrong day type');
        document.body.textContent = 'shuttle passed';
      } catch (err) { document.body.textContent = err.message; }
    });
  </script>`;
  checkInBrowser(html.replace('</head>', mock + '</head>').replace('</body>', probe + '</body>'), 'shuttle passed');
});

it('switches the header emblem and tab icon together in an offline snapshot', { skip: !browser }, () => {
  const html = renderDashboardHtml({ nonce, staticSnapshot: snapshot });
  const probe = `<script nonce="${nonce}">
    window.addEventListener('load', () => {
      try {
        const byId = id => document.getElementById(id);
        const initial = document.documentElement.dataset.theme;
        for (const theme of [initial, initial === 'dark' ? 'light' : 'dark', initial]) {
          if (document.documentElement.dataset.theme !== theme) byId('btnTheme').click();
          const emblem = byId('emblem-' + theme);
          const other = byId('emblem-' + (theme === 'dark' ? 'light' : 'dark'));
          if (!emblem.naturalWidth || !emblem.offsetWidth || other.offsetWidth || emblem.src === other.src)
            throw Error('incorrect emblem for ' + theme);
          if (byId('campusIcon').href !== emblem.src) throw Error('incorrect tab icon for ' + theme);
        }
        document.body.textContent = 'emblems passed';
      } catch (err) { document.body.textContent = err.message; }
    });
  </script>`;
  checkInBrowser(html.replace('</body>', probe + '</body>'), 'emblems passed');
});

it('exports schedules and exams only after confirming the selected format', { skip: !browser }, () => {
  const html = renderDashboardHtml({ nonce });
  const mock = `<script nonce="${nonce}">
    const downloads = [];
    const requests = [];
    const data = { brief: ${JSON.stringify(snapshot.brief)}, courses: ${JSON.stringify(courses)}, exams: [{courseName:'测试'}] };
    HTMLAnchorElement.prototype.click = function () { downloads.push(this.download); };
    window.fetch = async url => {
      if (url === '/api/dashboard') return { ok: true, json: async () => ({ ok: true, data }) };
      requests.push(url);
      const type = url.includes('/csv/') ? 'text/csv; charset=utf-8' : url.includes('/xlsx/')
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/calendar';
      return { ok: true, headers: new Headers({ 'Content-Type': type }), blob: async () => new Blob(['test']) };
    };
  </script>`;
  const probe = `<script nonce="${nonce}">
    window.addEventListener('load', async () => {
      const byId = id => document.getElementById(id);
      const dialog = byId('exportDialog');
      try {
        const buttons = document.querySelectorAll('[data-export]');
        if (buttons.length !== 3) throw Error('missing export button');
        for (const button of buttons) {
          const kind = button.dataset.export;
          byId(button.closest('#view-today') ? 'nav-today' : 'nav-schedule').click();
          button.click();
          if (!dialog.open || !dialog.querySelector('input[value=xlsx]').checked) throw Error('default format');
          byId('cancelExport').click();
          if (dialog.open || requests.length) throw Error('unexpected request after cancel');
          for (const format of ['xlsx', 'csv', 'ics']) {
            button.click();
            dialog.querySelector('input[value=' + format + ']').click();
            if (requests.length) throw Error('request before confirmation');
            byId('downloadExport').click();
            await Promise.resolve();
            await Promise.resolve();
            if (requests.shift() !== '/api/' + format + '/' + kind ||
                downloads.shift() !== 'uestc-' + kind + '.' + format || dialog.open)
              throw Error('incorrect export ' + kind + ' ' + format);
          }
        }
        document.body.textContent = 'exports passed';
      } catch (err) { document.body.textContent = err.message; }
    });
  </script>`;
  checkInBrowser(html.replace('</head>', mock + '</head>').replace('</body>', probe + '</body>'), 'exports passed');
});

function checkInBrowser(html: string, expected: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-ui-layout-'));
  try {
    const file = path.join(dir, 'dashboard.html');
    fs.writeFileSync(file, html);
    const dom = execFileSync(
      browser!,
      [
        '--headless=new',
        '--disable-gpu',
        '--disable-background-networking',
        '--no-first-run',
        '--no-default-browser-check',
        '--user-data-dir=' + path.join(dir, 'profile'),
        '--window-size=1440,900',
        '--dump-dom',
        pathToFileURL(file).href,
      ],
      { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 }
    );
    assert.equal(dom.match(/<body>([^<]+)<\/body>/)?.[1]?.trim(), expected);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}
