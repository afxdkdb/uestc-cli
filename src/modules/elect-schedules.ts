import { electionResults, sectionKey, type EamsElectLogItem, type ElectionCourse } from './elect-results.js';

export interface ElectionTable {
  semesterId: string;
  label: string;
  courses: ElectionCourse[] | null;
}

function termKey(value: string) {
  return value.normalize('NFKC').trim()
    .replace(/^(\d{4})\s*[-–—]\s*(\d{4})(?:学年)?[\s-]*第?\s*(\d+)\s*(?:学期)?$/, '$1-$2-$3');
}

// EAMS may return the same account-wide log for every requested semester.
// An operation date can be months before a class starts. It cannot identify a term.
export function reconcileElections(semesterId: string, tables: ElectionTable[],
                                   logs: EamsElectLogItem[] | null, complete: boolean, catalogRead = true) {
  const current = tables.find(t => t.semesterId === semesterId)!;
  const sections = new Map<string, Set<string>>();
  const otherCourses: { semesterId: string; courseNo: string; courseName: string }[] = [];
  const schedules = tables.map(t => {
    const seen = new Set<string>();
    for (const course of t.courses || []) {
      const key = sectionKey(course.courseId);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (!sections.has(key)) sections.set(key,new Set());
      sections.get(key)!.add(t.semesterId);
      if (t !== current) otherCourses.push({
        semesterId:t.semesterId, courseNo:course.courseId, courseName:course.courseName
      });
    }
    return {semesterId:t.semesterId, label:t.label, read:t.courses !== null, count:seen.size};
  });
  const scoped: EamsElectLogItem[] = [];
  const unassigned: EamsElectLogItem[] = [];
  for (const log of logs || []) {
    if (log.semester) {
      const term = termKey(log.semester);
      const source = tables.find(t => t.semesterId === term || termKey(t.label) === term);
      if (source === current) scoped.push(log);
      else if (!source) unassigned.push(log);
      continue;
    }
    const matches = sections.get(sectionKey(log.courseNo));
    if (matches?.size === 1) {
      if (matches.has(semesterId)) scoped.push(log);
    } else if (catalogRead && tables.length === 1) scoped.push(log);
    else unassigned.push(log);
  }
  const result = electionResults(semesterId, logs === null ? null : scoped, current.courses, complete);
  const allRead = catalogRead && schedules.every(t => t.read);
  const unknown = electionResults('', unassigned, allRead ? [] : null, complete).items;
  for (const row of unknown) {
    if (sections.has(sectionKey(row.courseNo))) {
      row.status = 'review';
      row.reason = '无法将这条日志归入唯一学期，请按各学期课表核实';
    } else if (row.status === 'unavailable') {
      row.reason = '日志未明确所属学期，且部分课表未获取，暂时无法核实';
    } else if (row.status === 'pending') {
      row.reason = '已获取的各学期课表均未列出该课序号，日志未明确所属学期';
    }
  }
  return { ...result, logCount: logs?.length ?? 0, catalogRead, schedules, otherCourses, unassigned:unknown };
}
