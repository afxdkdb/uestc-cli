import { AppError } from '../core/errors.js';
import { parsePlannerSchedule, planCourses, type PlannerInput } from './course-planner.js';

export type Scenario = { label: string; term: string; plan: PlannerInput };
export const preferences = ['减少早八', '集中上课', '减少跨校区', '毕业优先', '均衡学习', '科研优先', '考研优先', '通勤优先'] as const;
export type Preference = typeof preferences[number];
export const maxScenarios = 8;
type Workspace = { active: Scenario; saved: Scenario[]; preference: Preference };
type Portfolio = { label: string; term: string; saved: Scenario[]; preference: Preference };

// Keep the active plan at the root so older clients and the CLI still understand it.
export function readPlans(raw: unknown): Workspace {
  planCourses(raw);
  const { comparison, ...plan } = raw as PlannerInput & { comparison?: Portfolio };
  if (comparison === undefined)
    return { active: { label: '方案 A', term: '', plan }, saved: [], preference: preferences[0] };
  if (!comparison || !preferences.includes(comparison.preference) || !Array.isArray(comparison.saved) ||
      comparison.saved.length >= maxScenarios) throw new AppError('input', '方案组格式无效');
  const { label, term, saved, preference } = comparison;
  const active = { label, term, plan };
  const labels = new Set<string>();
  for (const entry of [active, ...saved]) {
    if (!entry || typeof entry.label !== 'string' || !entry.label.trim() || entry.label.length > 24 ||
        labels.has(entry.label.trim()) || typeof entry.term !== 'string' || !/^\d{0,10}$/.test(entry.term) ||
        !entry.plan || Object.hasOwn(entry.plan, 'comparison')) throw new AppError('input', '请核对方案名称和学期');
    labels.add(entry.label.trim());
    if (entry !== active) planCourses(entry.plan);
  }
  return { active, saved, preference };
}

export function packPlans({ active, saved, preference }: Workspace) {
  const result = { ...active.plan, comparison: { label: active.label, term: active.term, saved, preference } };
  readPlans(result);
  return structuredClone(result);
}

// Stable pairs stay free at the same time every week. Count continuous
// study blocks within morning, afternoon and evening separately.
function studyRhythm(plan: PlannerInput, weeks: number) {
  const masks = new Map<number, number>();
  const routine = new Array<number>(5).fill(0);
  let sections = 0;
  for (const course of plan.courses) for (const slot of course.slots) {
    const bits = (1 << slot.end) - (1 << (slot.start - 1));
    if (slot.day <= 5) routine[slot.day - 1] = routine[slot.day - 1]! | bits;
    for (const week of slot.weeks) {
      const key = week * 10 + slot.day;
      masks.set(key, (masks.get(key) || 0) | bits);
      sections += slot.end - slot.start + 1;
    }
  }
  let peak = 0, consecutive = 0, spare = 0, squares = 0, halfDays = weeks * 10;
  for (const [key, bits] of masks) {
    let load = 0, run = 0, gap = 0;
    if (key % 10 <= 5) halfDays -= Number(!!(bits & 15)) + Number(!!(bits & 240));
    for (let i = 0; i < 12; i++) {
      if (i % 4 === 0) gap = 0;
      if (bits & (1 << i)) {
        load++;
        gap = 0;
        consecutive = Math.max(consecutive, ++run);
      } else {
        run = 0;
        spare = Math.max(spare, ++gap);
      }
    }
    peak = Math.max(peak, load);
    squares += load * load;
  }
  let fixedPairs = 0;
  for (const mask of routine) for (let i = 0; i < 12; i += 2)
    if (!(mask & (3 << i))) fixedPairs++;
  return { peak, consecutive, spare, fixedPairs, research: halfDays / weeks,
    load: sections / weeks, pressure: squares / Math.max(sections, 1) };
}

export function planMetrics(plan: PlannerInput, weeks: number, coverage?: number) {
  const summary = planCourses({ ...plan, alternatives: [] });
  const first = new Set<string>();
  const byDay = new Map<string, { start: number; campus: string; building: string }[]>();
  let moves = 0;
  let unknownCampus = false;
  for (const course of plan.courses) {
    for (const slot of course.slots) {
      const campus = slot.room?.match(/清水河|沙河/)?.[0];
      if (!campus) unknownCampus = true;
      for (const week of slot.weeks) {
        const key = week + '/' + slot.day;
        if (slot.start === 1) first.add(key);
        const visits = byDay.get(key) ?? [];
        const building = (slot.room || '').replace(/清水河|沙河|校区|[·\s]/g, '').replace(/\d{2,4}[a-z]?$/i, '');
        visits.push({ start: slot.start, campus: campus || '', building });
        byDay.set(key, visits);
      }
    }
  }
  let trips = 0;
  for (const visits of byDay.values()) {
    visits.sort((a, b) => a.start - b.start);
    for (let i = 1; i < visits.length; i++) {
      const before = visits[i - 1]!, after = visits[i]!;
      if (!before.campus || !after.campus) continue;
      if (before.campus !== after.campus) trips++;
      else if (before.building && after.building && before.building !== after.building) moves++;
    }
  }
  return {
    ...studyRhythm(plan, weeks), moves: moves / weeks, credits: summary.credits, gapSections:summary.gapSections, early: first.size / weeks, free: 7 - summary.occupiedDays / weeks,
    trips: trips / weeks, unknownCampus, coverage, conflicts: summary.conflicts.length,
    unknown: summary.unknownSchedule.length, overLimit: summary.overLimit,
  };
}

export function rhythmCost(metrics: ReturnType<typeof planMetrics>, preference: Preference, tripMinutes = 70) {
  switch (preference) {
    case '均衡学习': return metrics.pressure + metrics.peak;
    case '科研优先': return Math.max(0, 10 - metrics.research);
    case '考研优先': return 30 - metrics.fixedPairs;
    case '通勤优先': return metrics.trips * tripMinutes / 10 + metrics.moves;
    case '集中上课': return 7 - metrics.free;
    case '减少跨校区': return metrics.trips;
    default: return metrics.early;
  }
}

export function rankPlans(plans: Scenario[], preference: Preference, coverage?: (plan: PlannerInput) => number) {
  const weeks = plans.reduce((n, item) => item.plan.courses.reduce((m, c) =>
    c.slots.reduce((max, slot) => Math.max(max, ...slot.weeks), m), n), 16);
  const rows = plans.map(item => ({ item, ...planMetrics(item.plan, weeks, coverage?.(item.plan)) }));
  const candidates = rows.filter(r => !r.overLimit && !r.conflicts && !r.unknown &&
    (!['减少跨校区','通勤优先'].includes(preference) || !r.unknownCampus) && (preference !== '毕业优先' || r.coverage !== undefined));
  const score = (r: typeof rows[number]) => preference === '毕业优先' ? -r.coverage! : rhythmCost(r, preference);
  const best = Math.min(...candidates.map(score));
  const leaders = candidates.filter(r => score(r) === best);
  return { rows, weeks, leaders: leaders.length < rows.length || rows.length === 1 ? leaders : [] };
}

export function publishedTimes(item: Record<string, string>) {
  const parsed = parsePlannerSchedule(item.schedule || '', item.room);
  const campus = item.campus?.match(/清水河|沙河/)?.[0];
  if (campus) {
    for (const slot of parsed.slots) {
      if (!/清水河|沙河/.test(slot.room || '')) slot.room = [campus, slot.room].filter(Boolean).join(' · ');
    }
  }
  return parsed;
}

type Meeting = { courseId: string; courseName: string; weeks: number[];
  slots: { dayOfWeek: number; startSection: number; endSection: number }[] };
export function otherSections(id: string, rows: Record<string, string>[], courses?: Meeting[]) {
  const code = id.trim().split('.')[0];
  if (!code) return [];
  const others = courses?.filter(c => c.courseId !== id);
  return rows.filter(r => r.courseNo && r.courseNo !== id && r.courseNo.split('.')[0] === code)
    .map(item => {
      const { slots, partialSchedule } = publishedTimes(item);
      const clashes = others?.filter(c => c.courseId?.split('.')[0] === code ||
        c.slots?.some(t => slots.some(s => s.day === t.dayOfWeek && s.start <= t.endSection &&
          t.startSection <= s.end && s.weeks.some(w => c.weeks?.includes(w)))));
      const incomplete = !others || !slots.length || !!partialSchedule || others.some(c => !c.slots?.length || !c.weeks?.length);
      return { item, conflicts: [...new Set(clashes?.map(c => c.courseName))], incomplete };
    }).sort((a, b) => a.conflicts.length - b.conflicts.length || Number(a.incomplete) - Number(b.incomplete));
}
