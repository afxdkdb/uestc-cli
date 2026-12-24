export interface EamsElectLogItem {
  actor: 'self' | 'system' | 'unknown';
  /** Only populated when the log itself identifies a term. */
  semester?: string;
  courseNo: string;
  courseName: string;
  round: string;
  action: string;
  mode: string;
  studyType: string;
  operatedAt: string;
}

export type ElectStatus = 'selected' | 'dropped' | 'withdrawn' | 'pending' | 'unavailable' | 'review';
export type ElectionCourse = { courseName: string; courseId: string; teacher: string; room: string };
type Group = { courseNo: string; courseName: string; logs: EamsElectLogItem[]; courses: ElectionCourse[] };

function timestamp(log: EamsElectLogItem) {
  const date = log.operatedAt.trim().replace(/\//g, '-').replace(' ', 'T');
  return /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/.test(date) ? Date.parse(date + '+08:00') : NaN;
}

function result(group: Group, logsComplete: boolean, scheduleRead: boolean): [ElectStatus, string] {
  const { logs, courses } = group;
  const last = logs[0];
  const listed = courses.length > 0;
  if (!group.courseNo) return ['review', '缺少课序号，无法区分同名班次'];
  if (logs.length > 1 && (logs.some(log => !Number.isFinite(timestamp(log))) ||
      logs.some(log => timestamp(log) === timestamp(last!) &&
        (log.action !== last!.action || log.actor !== last!.actor)))) {
    return ['review', '操作时间不完整或先后不明，请核对记录'];
  }
  const dropped = last && /^(退课|退选|取消选课|删除)$/.test(last.action.trim());
  if (listed && dropped) return ['review', '课表与最近的退课记录不一致'];
  if (listed) return ['selected', '已出现在该学期的个人课表中'];
  if (!logsComplete) return ['review', '日志不完整，无法确定最近一次操作'];
  if (dropped) {
    if (last.actor === 'system') return ['dropped', '最近一条记录为系统退课'];
    if (last.actor === 'self') return ['withdrawn', '最近一条记录为本人退课'];
    return ['review', '有退课记录，操作来源未确认'];
  }
  if (!last || !/^(选课|选入|选中|补选|加课|选上)$/.test(last.action.trim())) return ['review', '请核对日志中的操作类别'];
  if (!scheduleRead) return ['unavailable', '未获取该学期的个人课表，暂时无法确认选课结果'];
  return ['pending', '有选课记录，尚未在个人课表中查到'];
}

export function sectionKey(no: string) {
  return no.normalize('NFKC').replace(/\s+/g, '').toUpperCase();
}

// Use the full section number, including its suffix. A course title alone is never proof of enrollment.
export function electionResults(semesterId: string, logs: EamsElectLogItem[] | null, courses: ElectionCourse[] | null,
                                complete = true) {
  const groups = new Map<string, Group>();
  function group(no: string, name: string, source: string): Group {
    const id = sectionKey(no);
    const key = id ? 'id:' + id : source + ':' + name;
    if (!groups.has(key)) groups.set(key, {courseNo: no.trim(), courseName: name, logs: [], courses: []});
    return groups.get(key)!;
  }
  for (const log of logs || []) group(log.courseNo, log.courseName, 'log').logs.push(log);
  for (const course of courses || []) group(course.courseId, course.courseName, 'table').courses.push(course);
  const items = Array.from(groups.values(), g => {
    g.logs.sort((a, b) => timestamp(b) - timestamp(a));
    const [status, reason] = result(g, logs !== null && complete, courses !== null);
    return {
      courseNo: g.courseNo, courseName: g.courseName || g.courses[0]?.courseName || '', status, reason,
      teachers: [...new Set(g.courses.map(c => c.teacher).filter(Boolean))],
      rooms: [...new Set(g.courses.map(c => c.room).filter(Boolean))],
      history: g.logs.map(({ action, actor, round, operatedAt }) => ({ action, actor, round, operatedAt })),
    };
  });
  return { semesterId, checkedAt: Date.now(), logsRead: logs !== null, logsComplete: logs !== null && complete,
    scheduleRead: courses !== null, logCount: logs?.length || 0, items };
}

// Plain text taken from the user's own tables. This runs in the browser only.
export function localElectionResults(term: string, text: string, table: string, principal = '') {
  if (text.length + table.length > 500_000) throw Error('内容过长，请只复制该学期的日志和课表。');
  const rows = text.replace(/\r/g, '').split('\n').map(line => line.split('\t').map(v => v.trim()));
  const header = rows.find(row => row.includes('课程名称') && row.includes('操作类别'));
  if (!header) throw Error('请从学校选课日志表格复制，包括表头和数据行。');
  const index = (name: string) => header.indexOf(name);
  const no = header.findIndex(h => h === '课程序号' || h === '课序号');
  const actor = header.findIndex(h => /操作(?:者|人)?[账帐][号户]/.test(h));
  if (no < 0 || index('选课时间') < 0) throw Error('缺少课程序号或选课时间，请复制完整表格。');
  const history: EamsElectLogItem[] = [];
  for (const row of rows.slice(rows.indexOf(header) + 1)) {
    const courseNo = row[no], action = row[index('操作类别')], courseName = row[index('课程名称')];
    if (!courseNo || !action || !courseName || action === '操作类别') continue;
    const value = row[actor] || '';
    history.push({courseNo, courseName, action, mode: '', studyType: '', round: row[index('选课轮次')] || '',
      actor: /^system$/i.test(value) ? 'system' : value && value === principal ? 'self' : 'unknown',
      operatedAt: row[index('选课时间')] || ''});
  }
  if (!history.length) throw Error('没有识别到选课记录，请复制表头和下面的课程行。');
  const courses: ElectionCourse[] = [];
  if (table.trim()) {
    const codes = new Set(table.normalize('NFKC').toUpperCase().match(/[A-Z0-9_-]+(?:\.[A-Z0-9_-]+)*/g) || []);
    for (const {courseNo, courseName} of history) {
      const code = courseNo.normalize('NFKC').toUpperCase();
      if (codes.delete(code)) courses.push({courseId:courseNo, courseName, teacher:'', room:''});
    }
    if (!courses.length) throw Error('没有匹配的课序号。请检查学期和课序号，或留空仅核对日志。');
  }
  return electionResults(term, history, table.trim() ? courses : null);
}
