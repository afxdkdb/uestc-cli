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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-ui-layout-'));
  try {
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
        byId('btnNextWeek').click();
        check();
        byId('btnThisWeek').click();
        check();
        const exports = document.querySelectorAll('[data-export]');
        if (!byId('btnSync').disabled || exports.length !== 3 || [...exports].some(button => !button.disabled))
          throw Error('offline controls');
        document.body.textContent = 'layout passed';
      } catch (err) {
        document.body.textContent = err.message;
      }
    </script>`;
    const file = path.join(dir, 'dashboard.html');
    fs.writeFileSync(file, html.replace('</body>', probe + '</body>'));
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
    assert.equal(dom.match(/<body>([^<]+)<\/body>/)?.[1]?.trim(), 'layout passed');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
