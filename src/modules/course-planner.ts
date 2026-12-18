import { AppError } from '../core/errors.js';

type Slot = { day: number; start: number; end: number; weeks: number[]; room?: string };
type Course = {
  id: string;
  name: string;
  credits: number;
  teacher: string;
  platform: string;
  weight?: number;
  priority?: number;
  slots: Slot[];
  partialSchedule?: boolean;
  exam?: [string, string];
};
type History = { id: string; teacher: string; term: string; minimum: number };
type Input = { courses: Course[]; history?: History[]; creditLimit?: number };
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new AppError('input', msg);
}
const integer = (v: number, max: number) => Number.isInteger(v) && v >= 1 && v <= max;
const label = (s: unknown) => typeof s === 'string' && s.trim().length > 0;
const validId = (id: string) => label(id) && /^[^.\s]+(?:\.[^.\s]+)?$/.test(id);
const code = (id: string) => id.split('.')[0];
function parseWeeks(spec: string) {
  const weeks = new Set<number>();
  for (const part of spec.split(/[,、]/)) {
    const m = /^(\d{1,2})(?:\s*[-~至–—]\s*(\d{1,2}))?\s*([单双]?)周?$/.exec(part.trim());
    if (!m) return [];
    const first = Number(m[1]), last = Number(m[2] ?? m[1]);
    if (!integer(first, 53) || !integer(last, 53) || first > last) return [];
    for (let w = first; w <= last; w++) {
      if (!m[3] || m[3] === (w % 2 ? '单' : '双')) weeks.add(w);
    }
  }
  return [...weeks].sort((a, b) => a - b);
}

// EAMS renders one line per meeting, often with an extra trailing <br>.
export function parsePlannerSchedule(schedule: string, room = ''): Pick<Course, 'slots' | 'partialSchedule'> {
  const lines = (text: string) => text.normalize('NFKC').trim()
    .replace(/[|;]\s*$/, '').split(/[|;\n]/).map((x) => x.trim());
  const times = lines(schedule);
  const rooms = lines(room);
  const slots: Slot[] = [];
  let missing = false;
  for (const [i, text] of times.entries()) {
    if (!text) continue;
    const m = /^(?:星期|周)([一二三四五六日天1-7])\s*第?\s*(\d{1,2})(?:\s*[-~至–—]\s*(\d{1,2}))?\s*节?\s*\[([^\]]+)\]$/.exec(text);
    const start = Number(m?.[2]), end = Number(m?.[3] ?? m?.[2]);
    const weeks = parseWeeks(m?.[4] ?? '');
    if (!m || !integer(start, 12) || !integer(end, 12) || end < start || !weeks.length) {
      missing = true;
      continue;
    }
    const day = Number(m[1]) || '一二三四五六日'.indexOf(m[1]!.replace('天', '日')) + 1;
    // Don't guess a room when rows can't be matched to meetings.
    const location = rooms.length === times.length ? rooms[i] : undefined;
    slots.push({ day, start, end, weeks, ...(location ? { room: location } : {}) });
  }
  return { slots, ...(missing && slots.length ? { partialSchedule: true } : {}) };
}

function validDate(s: string) {
  return (
    typeof s === 'string' &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s + 'Z')) &&
    new Date(s + 'Z').toISOString().slice(0, 16) === s
  );
}
function validate(raw: unknown): asserts raw is Input {
  const p = raw as Input;
  check(Array.isArray(p?.courses) && p.courses.length && p.courses.length <= 200, 'courses 须包含 1–200 项');
  check(p.creditLimit === undefined || (Number.isFinite(p.creditLimit) && p.creditLimit > 0), '学分上限无效');
  const ids = new Set<string>();
  for (const c of p.courses) {
    check(
      validId(c?.id) && label(c.name) && typeof c.teacher === 'string' && !ids.has(c.id),
      '课程字段缺失或教学班重复',
    );
    ids.add(c.id);
    check(
      ['A', 'B', 'C', 'fixed'].includes(c.platform) && Number.isFinite(c.credits) && c.credits >= 0,
      c.id + ' 平台或学分无效',
    );
    check(
      c.platform === 'fixed'
        ? c.weight === undefined && c.priority === undefined
        : (c.weight === undefined ||
            (typeof c.weight === 'number' && integer(c.weight + 1, 101) && c.priority === undefined)) &&
            (c.priority === undefined || integer(c.priority, 1000)),
      c.id + ' 权重或优先级无效',
    );
    check(Array.isArray(c.slots), c.id + ' 缺少 slots，未知时间请填 []');
    check(c.partialSchedule === undefined || typeof c.partialSchedule === 'boolean', c.id + ' 排课标记无效');
    for (const s of c.slots) {
      check(
        integer(s?.day, 7) &&
          integer(s.start, 12) &&
          integer(s.end, 12) &&
          s.start <= s.end &&
          (s.room === undefined || typeof s.room === 'string') &&
          Array.isArray(s.weeks) &&
          s.weeks.length && new Set(s.weeks).size === s.weeks.length &&
          s.weeks.every((w) => integer(w, 53)),
        c.id + ' 周次或节次无效',
      );
    }
    if (c.exam !== undefined)
      check(
        Array.isArray(c.exam) && c.exam.length === 2 && c.exam.every(validDate) && c.exam[0] < c.exam[1],
        c.id + ' 考试时间无效',
      );
  }
  check(p.history === undefined || Array.isArray(p.history), 'history 应为数组');
  for (const h of p.history ?? [])
    check(
      validId(h?.id) &&
        label(h.teacher) &&
        label(h.term) &&
        typeof h.minimum === 'number' &&
        integer(h.minimum + 1, 101),
      '历史权重记录无效',
    );
}

function evaluate(raw: unknown) {
  validate(raw);
  const { courses, history = [], creditLimit = 32 } = raw;
  const conflicts: { kind: string; ids: string[]; weeks?: number[]; day?: number }[] = [];
  const byDay = new Map<string, Set<number>>();
  const weights = new Map<string, number>();
  const selections = courses.map((c, i) => {
    for (const s of c.slots)
      for (const w of s.weeks) {
        const key = w + '-' + s.day;
        const occupied = byDay.get(key) ?? new Set<number>();
        for (let j = s.start; j <= s.end; j++) occupied.add(j);
        byDay.set(key, occupied);
      }
    for (const b of courses.slice(0, i)) {
      const ids = [b.id, c.id];
      if (code(c.id) === code(b.id)) conflicts.push({ kind: '重复课程', ids });
      if (c.exam && b.exam && c.exam[0] < b.exam[1] && b.exam[0] < c.exam[1])
        conflicts.push({ kind: '考试', ids });
      for (const x of b.slots)
        for (const y of c.slots) {
          if (x.day !== y.day || x.end < y.start || y.end < x.start) continue;
          const weeks = x.weeks.filter((w) => y.weeks.includes(w));
          if (weeks.length) conflicts.push({ kind: '上课', ids, day: x.day, weeks });
        }
    }
    const records = history.filter((h) => code(h.id) === code(c.id) && h.teacher === c.teacher);
    const reference = records.length ? Math.max(...records.map((h) => h.minimum)) : null;
    return { id: c.id, name: c.name, platform: c.platform, teacher: c.teacher, records, reference };
  });
  const budgets = ['A', 'B', 'C'].map((platform) => {
    const group = selections.filter((c) => c.platform === platform);
    let left = 100;
    const auto = [];
    for (const row of group) {
      const c = courses.find((x) => x.id === row.id)!;
      if (c.weight !== undefined) {
        weights.set(c.id, c.weight);
        left -= c.weight;
      } else auto.push({ id: c.id, score: c.priority ?? (row.reference === null ? 10 : row.reference + 1) });
    }
    check(left >= 0, platform + ' 平台锁定权重超过 100');
    // Largest remainder allocation keeps the total exact, including tied scores.
    const sum = auto.reduce((n, x) => n + x.score, 0);
    const ranked = auto.map((x) => ({
      ...x,
      points: Math.floor((left * x.score) / sum),
      rest: (left * x.score) % sum,
    }));
    for (const x of ranked) {
      weights.set(x.id, x.points);
      left -= x.points;
    }
    for (const x of ranked.sort((a, b) => b.rest - a.rest)) {
      if (!left) break;
      weights.set(x.id, x.points + 1);
      left--;
    }
    return { platform, used: 100 - left, remaining: left };
  });
  const credits = courses.reduce((n, c) => n + c.credits, 0);
  const gaps = Array.from(byDay.values()).reduce(
    (n, set) => n + Math.max(...set) - Math.min(...set) + 1 - set.size,
    0,
  );
  return {
    credits,
    creditLimit,
    overLimit: credits > creditLimit,
    budgets,
    conflicts,
    unknownSchedule: courses.filter((c) => !c.slots.length || c.partialSchedule).map((c) => c.id),
    unknownExams: courses.filter((c) => !c.exam).map((c) => c.id),
    occupiedDays: byDay.size,
    gapSections: gaps,
    selections: selections.map((c) => ({ ...c, weight: weights.get(c.id) ?? null })),
  };
}

// Rank single substitutions only. Recompute scores with the original platform budget.
export function planCourses(raw: unknown) {
  const baseline = evaluate(raw);
  const input = raw as Input & { alternatives?: Course[] };
  const alternatives = input.alternatives === undefined ? [] : input.alternatives;
  check(Array.isArray(alternatives) && alternatives.length <= 100, 'alternatives 最多 100 项');
  const seen = new Set<string>();
  const ranked = alternatives.map((candidate) => {
    check(validId(candidate?.id) && !seen.has(candidate.id), '备选班号无效或重复');
    seen.add(candidate.id);
    const group = input.courses.filter((c) => code(c.id) === code(candidate.id));
    const original = group[0];
    check(
      group.length === 1 && original && original.platform !== 'fixed' && candidate.id !== original.id,
      '备选班必须对应唯一的非预排课程',
    );
    const replacement = { ...original, id: candidate.id, teacher: candidate.teacher, slots: candidate.slots };
    delete replacement.partialSchedule;
    if (candidate.partialSchedule !== undefined) replacement.partialSchedule = candidate.partialSchedule;
    delete replacement.exam;
    if (candidate.exam !== undefined) replacement.exam = candidate.exam;
    const result = evaluate({
      ...input,
      courses: input.courses.map((c) => (c === original ? replacement : c)),
    });
    return {
      replaces: original.id,
      platformWeights: result.selections
        .filter((row) => row.platform === original.platform)
        .map(({ id, weight }) => ({ id, weight })),
      candidate: result.selections.find((c) => c.id === candidate.id),
      conflicts: result.conflicts,
      unknownSchedule: result.unknownSchedule,
      unknownExams: result.unknownExams,
      occupiedDays: result.occupiedDays,
      gapSections: result.gapSections,
    };
  });
  ranked.sort(
    (a, b) =>
      a.conflicts.length - b.conflicts.length ||
      a.unknownSchedule.length - b.unknownSchedule.length ||
      a.unknownExams.length - b.unknownExams.length ||
      a.occupiedDays - b.occupiedDays ||
      a.gapSections - b.gapSections,
  );
  return { ...baseline, alternatives: ranked };
}
export type PlannerInput = Input & { alternatives?: Pick<Course, 'id' | 'teacher' | 'slots' | 'partialSchedule' | 'exam'>[] };
