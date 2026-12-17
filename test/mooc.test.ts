import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { UestcAuth } from '../src/auth/idas.js';
import { SubsystemManager } from '../src/auth/subsystem.js';
import { ConfigStore } from '../src/core/config.js';
import { AppError } from '../src/core/errors.js';
import { MoocService } from '../src/modules/mooc.js';

function createTestMooc(handler: (url: string) => { status?: number; body: string }) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-mooc-test-'));
  const store = new ConfigStore(tmpDir);
  const auth = new UestcAuth({
    store,
    httpConfig: {
      allowLoopbackForTest: true,
      fetchImpl: async (input) => {
        const url = String(input);
        const res = handler(url);
        return new Response(res.body, {
          status: res.status ?? 200,
          headers: { 'content-type': 'application/json' },
        });
      },
    },
  });
  auth.markSubsystemReady('mooc');
  const subs = new SubsystemManager(auth);
  return {
    mooc: new MoocService(auth, subs, 'https://mooc2.uestc.edu.cn'),
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
  };
}

test('MoocService parses semesters, courses, todos, and course summary', async () => {
  const { mooc, cleanup } = createTestMooc((url) => {
    if (url.includes('/user/index')) return { body: '<html>ok</html>' };
    if (url.includes('/api/my-semesters')) {
      return {
        body: JSON.stringify({
          semesters: [{ id: 25, name: '2026-2027第1学期', real_name: '第1学期', academic_year_id: 13, is_active: true }],
        }),
      };
    }
    if (url.includes('/api/my-courses')) {
      return {
        body: JSON.stringify({
          courses: [
            {
              id: 1001,
              name: '微积分（一）',
              course_code: 'MATH101',
              credit: 5,
              department: { name: '数学科学学院' },
              semester: { id: 25, name: '2026-2027第1学期' },
              academic_year: { name: '2026-2027' },
              instructors: [{ name: '张老师' }],
              start_date: '2026-09-01',
              end_date: '2027-01-15',
              compulsory: true,
              course_attributes: { student_count: 120 },
            },
          ],
        }),
      };
    }
    if (url.includes('/api/todos')) {
      return {
        body: JSON.stringify({
          todo_list: [
            {
              id: 901,
              title: '第三章在线作业',
              type: 'homework',
              course_id: 1001,
              course_name: '微积分（一）',
              end_time: '2026-12-20T23:59:00Z',
              is_locked: false,
              status: 'pending',
            },
          ],
        }),
      };
    }
    if (url.includes('/homework-activities')) {
      return { body: JSON.stringify({ homework_activities: [{ id: 11, title: '作业1', end_time: '2026-12-21' }] }) };
    }
    if (url.includes('/exams')) {
      return { body: JSON.stringify({ exams: [{ id: 22, title: '期中测验', status: 'finished' }] }) };
    }
    if (url.includes('/bulletins')) {
      return { body: JSON.stringify({ bulletins: [{ id: 33, title: '课程通知', content: '请按时提交' }] }) };
    }
    return { status: 404, body: '{}' };
  });

  try {
    const sems = await mooc.listSemesters();
    assert.equal(sems.count, 1);
    assert.equal(sems.semesters[0]?.name, '2026-2027第1学期');

    const courses = await mooc.listCourses({ semesterId: 25 });
    assert.equal(courses.count, 1);
    assert.equal(courses.courses[0]?.instructors[0], '张老师');

    const todos = await mooc.listTodos();
    assert.equal(todos.count, 1);
    assert.equal(todos.todos[0]?.title, '第三章在线作业');

    const detail = await mooc.getCourseSummary('1001');
    assert.equal(detail.homeworks.length, 1);
    assert.equal(detail.exams.length, 1);
    assert.equal(detail.bulletins.length, 1);

    await assert.rejects(() => mooc.getCourseSummary('bad-id'), (err: unknown) => err instanceof AppError && err.kind === 'input');
  } finally {
    cleanup();
  }
});
