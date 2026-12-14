import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AppError } from '../src/core/errors.js';
import { extractElementById, parseSafeJsLiteral } from '../src/core/html.js';
import { renderIcs } from '../src/core/ics.js';
import {
  buildExamIcsEvents,
  buildScheduleIcsEvents,
  extractEamsStdIds,
  parseChineseWeekSpec,
  parseEamsExams,
  parseEamsGpa,
  parseEamsGrades,
  parseEamsSchedule,
  parseSemestersLiteral,
} from '../src/modules/eams.js';
import { parseGradExams, parseGradGrades, parseGradSchedule } from '../src/modules/grad.js';

describe('modules/eams + modules/grad + core/ics', () => {
  it('parseSafeJsLiteral parses EAMS JS literals safely and blocks code execution / prototype pollution', () => {
    const raw = `/* comment */ {
      semesters: {
        y0: [
          { id: 423, schoolYear: '2025-2026', name: '1', }, // trailing comma
          { id: 443, schoolYear: '2025-2026', name: '2' }
        ]
      }
    }`;
    const list = parseSemestersLiteral(raw);
    assert.equal(list.length, 2);
    assert.equal(list[0]?.id, '443');
    assert.equal(list[0]?.label, '2025-2026-2');

    // Handles WEngine WebVPN injected <script> tags inside yearDom string
    const webvpnRaw = `{yearDom:"\n<script>\nvar __vpn_hostname_data = "webvpn.uestc.edu.cn";\n</script>\n<script src="/wengine-vpn/js/main.js?ver=1" charset="utf-8"></script>\n<tr></tr>",semesters:{y6:[{id:483,schoolYear:"2025-2026",name:"1"}],y7:[{id:523,schoolYear:"2026-2027",name:"1"}]},semesterId:"183"}`;
    const vpnSemesters = parseSemestersLiteral(webvpnRaw);
    assert.equal(vpnSemesters.length, 2);
    assert.equal(vpnSemesters[0]?.id, '523');
    assert.equal(vpnSemesters[0]?.label, '2026-2027-1');

    // Rejects arbitrary JS execution
    assert.throws(
      () => parseSafeJsLiteral('process.exit(1)'),
      (e: unknown) => e instanceof AppError && e.kind === 'schema_changed'
    );
    assert.throws(
      () => parseSafeJsLiteral('(() => 1)()'),
      (e: unknown) => e instanceof AppError && e.kind === 'schema_changed'
    );

    // Guards against __proto__ / constructor pollution
    const obj = parseSafeJsLiteral('{"__proto__": {"polluted": true}, "ok": 1}') as Record<string, unknown>;
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
    assert.equal(obj.ok, 1);

    // Guards against deep nesting DoS and unclosed block comments
    const deep = '['.repeat(80) + '1' + ']'.repeat(80);
    assert.throws(
      () => parseSafeJsLiteral(deep),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    assert.throws(
      () => parseSafeJsLiteral('/* unclosed'),
      (e: unknown) => e instanceof AppError && e.kind === 'schema_changed'
    );

    // Void tag extractElementById must not swallow trailing HTML
    const voidEl = extractElementById('<input id="pwdEncryptSalt" value="abc"><div>tail</div>', 'pwdEncryptSalt');
    assert.equal(voidEl, '<input id="pwdEncryptSalt" value="abc">');
  });

  it('extractEamsStdIds extracts student ids from bg.form.addInput', () => {
    const html = `<script>bg.form.addInput(form,"ids","189234");</script>`;
    assert.equal(extractEamsStdIds(html), '189234');
  });

  it('parseEamsSchedule parses TaskActivity bitmap and merges contiguous slots', () => {
    // Bitmap index 1..4 = '1' -> weeks 1,2,3,4
    const html = `<script>
      activity = new TaskActivity("101","张老师","CS101","信号与系统(G0101230.01)","201","品学楼C101","01111000000");
      index = 0 * unitCount + 0;
      table0.activities[index][table0.activities[index].length]=activity;
      index = 0 * unitCount + 1;
      table0.activities[index][table0.activities[index].length]=activity;
      table0.marshalTable(2,1,2026);
    </script>`;
    const courses = parseEamsSchedule(html);
    assert.equal(courses.length, 1);
    assert.equal(courses[0]?.courseName, '信号与系统');
    assert.equal(courses[0]?.courseId, 'G0101230.01');
    assert.equal(courses[0]?.teacher, '张老师');
    assert.equal(courses[0]?.room, '品学楼C101');
    assert.deepEqual(courses[0]?.weeks, [1, 2, 3, 4]);
    assert.deepEqual(courses[0]?.slots, [{ dayOfWeek: 1, startSection: 1, endSection: 2 }]);

    // Generate RFC 5545 ICS from courses (2026-03-02 is Monday)
    const events = buildScheduleIcsEvents(courses, '2026-03-02');
    assert.equal(events.length, 4);
    assert.equal(events[0]?.date, '20260302');
    assert.equal(events[0]?.startTime, '0830');
    assert.equal(events[0]?.endTime, '1005');

    const ics = renderIcs('UESTC 课表', events);
    assert.ok(ics.includes('BEGIN:VCALENDAR\r\n'));
    assert.ok(ics.includes('TZID:Asia/Shanghai\r\n'));
    assert.ok(ics.includes('DTSTART;TZID=Asia/Shanghai:20260302T083000\r\n'));
    assert.ok(ics.includes('DTEND;TZID=Asia/Shanghai:20260302T100500\r\n'));

    // Rejects non-Monday start date (2026-03-03 is Tuesday)
    assert.throws(
      () => buildScheduleIcsEvents(courses, '2026-03-03'),
      (e: unknown) => e instanceof AppError && e.kind === 'input'
    );
  });

  it('parseEamsSchedule handles semicolons/HTML entities inside TaskActivity and falls back to TD title with bounded week specs', () => {
    const entityHtml = `<script>
      activity = new TaskActivity("101","张&amp;李","CS102","信号&amp;系统(G0101231.01)","201","品学楼&nbsp;C102","0110000");
      index = 2 * unitCount + 4;
      table0.marshalTable(2,1,2026);
    </script>`;
    const entCourses = parseEamsSchedule(entityHtml);
    assert.equal(entCourses.length, 1);
    assert.equal(entCourses[0]?.courseName, '信号&系统');
    assert.equal(entCourses[0]?.teacher, '张&李');

    assert.deepEqual(parseChineseWeekSpec('连1-4,单7-11,双12-16,18周'), [1, 2, 3, 4, 7, 9, 11, 12, 14, 16, 18]);
    // DoS protection: unbounded week range is clamped safely to <= 60
    const hugeWeeks = parseChineseWeekSpec('1-999999999');
    assert.equal(hugeWeeks.length, 60);
    assert.equal(hugeWeeks[59], 60);

    const tdHtml = `<table><tr>
      <td id="TD12_0" rowspan="2" title="李教授 高等数学(A01001); (连1-3, 品学楼A201)">高等数学</td>
    </tr></table>`;
    const courses = parseEamsSchedule(tdHtml);
    assert.equal(courses.length, 1);
    assert.equal(courses[0]?.courseName, '高等数学');
    assert.equal(courses[0]?.teacher, '李教授');
    assert.equal(courses[0]?.room, '品学楼A201');
    assert.deepEqual(courses[0]?.weeks, [1, 2, 3]);
    assert.deepEqual(courses[0]?.slots, [{ dayOfWeek: 2, startSection: 1, endSection: 2 }]);
  });

  it('parseEamsGrades, parseEamsGpa, parseEamsExams and buildExamIcsEvents parse tables accurately', () => {
    const gradeHtml = `<table>
      <thead><tr>
        <th>学年学期</th><th>课程代码</th><th>课程序号</th><th>课程名称</th>
        <th>课程类别</th><th>学分</th><th>总评成绩</th><th>补考成绩</th><th>最终</th><th>绩点</th>
      </tr></thead>
      <tbody>
        <tr><td>2025-2026 1</td><td>G0101</td><td>01</td><td>数据结构</td><td>核心课</td><td>3.5</td><td>92</td><td>--</td><td>92</td><td>4.0</td></tr>
      </tbody>
    </table>`;
    const grades = parseEamsGrades(gradeHtml);
    assert.equal(grades.length, 1);
    assert.equal(grades[0]?.courseName, '数据结构');
    assert.equal(grades[0]?.finalScore, '92');
    assert.equal(grades[0]?.gpa, '4.0');

    const gpaHtml = `<table>
      <thead><tr><th>学年</th><th>学期</th><th>门数</th><th>总学分</th><th>平均绩点</th></tr></thead>
      <tbody>
        <tr><td>2025-2026</td><td>1</td><td>8</td><td>24.5</td><td>3.88</td></tr>
        <tr><td>在校汇总</td><td>42</td><td>128.0</td><td>3.82</td></tr>
      </tbody>
    </table>`;
    const gpa = parseEamsGpa(gpaHtml);
    assert.equal(gpa.length, 2);
    assert.equal(gpa[1]?.isTotal, true);
    assert.equal(gpa[1]?.gpa, '3.82');

    const examHtml = `<table>
      <thead><tr><th>课程代码</th><th>课程名称</th><th>考试日期</th><th>考试时间</th><th>考试地点</th><th>座位号</th><th>状态</th><th>备注</th></tr></thead>
      <tbody>
        <tr><td>G0101</td><td>数据结构</td><td>2026-01-12</td><td>09:00-11:00(第19周)</td><td>立人楼B201</td><td>18</td><td>正常</td><td></td></tr>
        <tr><td>G0102</td><td>体育</td><td>待定</td><td>未安排</td><td>体育馆</td><td>--</td><td>正常</td><td></td></tr>
      </tbody>
    </table>`;
    const exams = parseEamsExams(examHtml, 1);
    assert.equal(exams.length, 2);
    assert.equal(exams[0]?.timeRange, '09:00-11:00');
    const examIcs = buildExamIcsEvents(exams);
    assert.equal(examIcs.events.length, 1);
    assert.equal(examIcs.skippedUnparseable, 1);
  });

  it('Grad parsers support both HTML tables and GMIS JSON, throwing schema_changed on unknown pages', () => {
    const jsonGrades = JSON.stringify({
      rows: [
        { 学期: '2025秋', 课程编号: 'Y001', 课程名称: '矩阵分析', 学分: '3', 成绩: '91', 绩点: '4.0' },
      ],
    });
    const g = parseGradGrades(jsonGrades, 'http://yjsjy.uestc.edu.cn/pyxx/grgl/xscjcx.aspx');
    assert.equal(g.length, 1);
    assert.equal(g[0]?.courseName, '矩阵分析');

    const htmlSched = `<table>
      <thead><tr><th>课程编号</th><th>课程名称</th><th>任课教师</th><th>教室</th><th>起止周</th><th>星期</th><th>节次</th></tr></thead>
      <tbody><tr><td>Y002</td><td>随机过程</td><td>王教授</td><td>主楼B1-101</td><td>1-16周</td><td>第1周 星期三</td><td>第5节</td></tr></tbody>
    </table>`;
    const sc = parseGradSchedule(htmlSched, 'http://yjsjy.uestc.edu.cn/pyxx/pygl/kbcx.aspx');
    assert.equal(sc.length, 1);
    assert.equal(sc[0]?.slots[0]?.dayOfWeek, 3);
    assert.equal(sc[0]?.slots[0]?.startSection, 5);
    assert.equal(sc[0]?.slots[0]?.endSection, 5);

    const htmlExam = `<table>
      <thead><tr><th>课程名称</th><th>考试日期</th><th>考试时间</th><th>考场</th><th>座位号</th></tr></thead>
      <tbody><tr><td>随机过程</td><td>2026-01-15</td><td>14:30-16:30</td><td>主楼B2-201</td><td>5</td></tr></tbody>
    </table>`;
    const ex = parseGradExams(htmlExam, 'http://yjsjy.uestc.edu.cn/pyxx/pygl/kscx.aspx');
    assert.equal(ex.length, 1);
    assert.equal(ex[0]?.address, '主楼B2-201');

    assert.throws(
      () => parseGradGrades('<html><body>404 页面不存在</body></html>', 'http://yjsjy.uestc.edu.cn/x'),
      (e: unknown) => e instanceof AppError && e.kind === 'schema_changed'
    );
  });
});
