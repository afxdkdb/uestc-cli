/** Planning estimates only. An empty grade or an unknown prerequisite is never proof of eligibility. */
export interface PlanCourse {
  code: string;
  name: string;
  group?: string;
  note?: string;
  passed?: string;
  credits: string;
  earnedCredits: string;
  prerequisite?: string;
}
export type RuleBook = Record<string, string>;
const clean = (s?: string) => String(s || '').normalize('NFKC').replace(/\s/g, '').toUpperCase();
const value = (s: string) => /^\d+(\.\d+)?$/.test(s.trim()) ? Number(s) : 0;
export function creditState(c: PlanCourse) {
  const state = clean(c.passed);
  if (/^(是|已通过|通过|合格|免修|Y|YES|√)$/.test(state)) return 'done';
  if (/^(否|未通过|不通过|不合格|未修|N|NO|×)$/.test(state)) return 'missing';
  const earned = value(c.earnedCredits);
  if (value(c.credits) > 0 && earned >= value(c.credits)) return 'done';
  return c.earnedCredits.trim() && !earned && /^0+(\.0+)?$/.test(c.earnedCredits.trim()) ? 'missing' : 'unknown';
}

export function remainingPlan(courses: PlanCourse[], overrides: RuleBook = {}, passed: string[] = []) {
  const completed = courses.filter(c => creditState(c) === 'done');
  const have = new Set([...completed.flatMap(c => [c.code,c.name]), ...passed].map(clean).filter(Boolean));
  const list = [];
  for (const c of courses) {
    const status = creditState(c);
    if (status === 'done') continue;
    const key = 'course:' + clean(c.code || c.name);
    const note = c.note?.match(/(?:先修|前置)(?:课程)?\s*[:：]\s*([^;；。\n]+)/)?.[1];
    const rule = (overrides[key] ?? (c.prerequisite?.trim() || note || '')).trim();
    const noPrereq = /^(无|无先修要求|无先修课程|不要求|无要求)$/.test(rule);
    const unclear = !rule || /[或/+|（）()]|任选|至少|及以上|同等|建议/.test(rule);
    const required = rule.split(/[，、,;；\n]+/).map(s => s.trim()).filter(Boolean);
    const missing = noPrereq || unclear ? [] : required.filter(s => !have.has(clean(s)));
    const ready = status === 'missing' && !unclear && (noPrereq || required.length > 0 && missing.length === 0);
    const reason = status === 'unknown' ? '修读状态待核对' :
      unclear ? '先修要求待核对' : missing.length ? '缺先修 · ' + missing.join('、') :
      ready ? (noPrereq ? '无先修要求' : '已满足先修') : '先修要求待核对';
    const compulsory = /必修/.test([c.group, c.note].join(' '));
    list.push({course:c, key, rule, status, ready, reason, priority:(ready ? 0 : missing.length ? 4 : 2) + (compulsory ? 0 : 1)});
  }
  return list.sort((a,b) => a.priority - b.priority);
}

export function draftProgress(courses: PlanCourse[], draft: {id:string; name:string; credits:number}[]) {
  const covered = new Set<string>(), matched: string[] = [];
  let credits = 0;
  for (const row of draft) {
    const id = clean(row.id).split('.')[0];
    const exact = courses.filter(c => c.code && clean(c.code) === id);
    const candidates = exact.length ? exact : courses.filter(c => clean(c.name) === clean(row.name));
    const course = candidates[0];
    if (candidates.length !== 1 || !course || creditState(course) !== 'missing') continue;
    const key = clean(course.code || course.name);
    const left = value(course.credits) - value(course.earnedCredits);
    if (covered.has(key) || left <= 0 || !(row.credits > 0)) continue;
    covered.add(key);
    credits += Math.min(left, row.credits);
    matched.push(course.name);
  }
  return {matched, credits: Math.round(credits * 100) / 100};
}

export function targetGpa(gpa:number, earned:number, target:number, left:number) {
  if (![gpa,earned,target,left].every(n => Number.isFinite(n) && n >= 0) || !left) return null;
  return Math.max(0,(target * (earned + left) - gpa * earned) / left);
}

type Enrollment = {
  courseName: string;
  courseNo: string;
  status: import('../../modules/elect-results.js').ElectStatus;
};
type TermResults = { semesterId: string; scheduleRead: boolean; items: Enrollment[] };
type Focus = 'graduate' | 'balanced' | 'gpa';

// Only this semester's reconciled rows are evidence. Drafts, unassigned logs,
// past enrolments and user-edited lessons must never add to recognised credits.
export function academicPlan(
  courses: PlanCourse[], term: string, result: TermResults | null, focus: Focus,
  overrides: RuleBook = {}, passed: string[] = []
) {
  const scoped = result && result.semesterId && (!term || term === result.semesterId) &&
    Array.isArray(result.items) ? result : null;
  const verified = scoped?.scheduleRead === true;
  const rows = scoped?.items ?? [];
  const code = (s: string) => clean(s).split('.')[0];
  const selected = rows.filter(r => verified && r.status === 'selected');
  const pending = rows.filter(r => r.status === 'review' || r.status === 'pending' ||
    r.status === 'unavailable' || (!verified && r.status === 'selected'));
  const completed = new Set([...passed, ...courses.filter(c => creditState(c) === 'done')
    .flatMap(c => [c.code, c.name])].map(clean).filter(Boolean));
  const taken = (c: PlanCourse) => completed.has(clean(c.code)) || completed.has(clean(c.name));
  const covered = new Set<string>();
  let credits = 0;
  for (const r of selected) {
    const exact = courses.filter(c => c.code && clean(c.code) === code(r.courseNo));
    const matches = exact.length ? exact : courses.filter(c =>
      (!c.code || !r.courseNo) && c.name && clean(c.name) === clean(r.courseName));
    const c = matches[0];
    if (matches.length !== 1 || !c || taken(c) || creditState(c) !== 'missing') continue;
    const key = clean(c.code || c.name);
    const left = value(c.credits) - value(c.earnedCredits);
    if (!key || covered.has(key) || left <= 0) continue;
    covered.add(key);
    credits += left;
  }

  // Exclude all current attempts (including withdrawals) from fresh suggestions.
  const seen = new Set(rows.flatMap(r => [code(r.courseNo), clean(r.courseName)]).filter(Boolean));
  const remaining = remainingPlan(courses, overrides, passed).filter(({course: c}) => {
    const id = clean(c.code), name = clean(c.name);
    if (!name || taken(c) || seen.has(id) || seen.has(name)) return false;
    if (id) seen.add(id);
    seen.add(name);
    return true;
  });
  const ready = remaining.filter(r => r.ready);
  const check = remaining.filter(r => !r.ready);
  if (focus === 'gpa') {
    // A smaller first step limits extra load. Credits are not a measure of difficulty.
    ready.sort((a, b) => (value(a.course.credits) || Infinity) - (value(b.course.credits) || Infinity));
  } else if (focus === 'balanced') {
    const modules = new Set<string>();
    const first = ready.filter(r => {
      const group = r.course.group || '';
      if (modules.has(group)) return false;
      modules.add(group);
      return true;
    });
    ready.splice(0, ready.length, ...first, ...ready.filter(r => !first.includes(r)));
  }
  return {
    verified, scoped: !!scoped, selected: selected.map(r => r.courseName || r.courseNo),
    pending: pending.map(r => ({ name: r.courseName || r.courseNo, status:
      r.status === 'review' ? '待核对' : !verified || r.status === 'unavailable' ? '课表未获取' : '待确认' })),
    credits: Math.round(credits * 100) / 100, matched: covered.size,
    ready: ready.slice(0, 6), check: check.slice(0, 5)
  };
}
