import { extractHtmlTables } from '../core/html.js';
import { UESTC_PERIOD_TIMES, parseIsoDate, type IcsEvent } from '../core/ics.js';

type Slot = { start: string; end: string };
type Loan = { rooms: string[]; from: string; to: string; time: string };
type Loans = { items: Loan[]; complete: boolean };
type Row = Record<string, string>;
const normalize = (s: string) =>
  s
    .normalize('NFKC')
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/([A-Z楼])-(?=\d)/g, '$1');
function locations(value: string): string[] {
  const text = normalize(value);
  const names = text.match(/(?:品学楼|立人楼|研究院大楼|研究院楼|主楼|(?:第[一二三四五]|公共)?教学楼)[A-Z]?\d{2,4}[A-Z]?(?![A-Z0-9])/g);
  // Keep the building on both sides. A room number alone must not exclude another building.
  return names ?? text.split(/[,、;，；/]/).filter(s => /^[\u4e00-\u9fffA-Z]+[楼馆区栋][A-Z]?\d{2,4}[A-Z]?$/.test(s));
}
const overlaps = (a: Slot, b: Slot) => a.start < b.end && b.start < a.end;
const interval = (first: number, last: number): Slot => ({
  start: UESTC_PERIOD_TIMES[first - 1]!.start,
  end: UESTC_PERIOD_TIMES[last - 1]!.end,
});

function iso(value: string) {
  const m = /^(\d{4})年(\d{1,2})月(\d{1,2})日?$/.exec(value);
  if (!m) return;
  const date = [m[1], m[2]!.padStart(2, '0'), m[3]!.padStart(2, '0')].join('-');
  try {
    parseIsoDate(date);
    return date;
  } catch {
    return;
  }
}

// Only the columns needed for an occupancy check leave this parser. The EAMS
// filter row sometimes precedes the actual header row.
export function parseLoanPage(html: string, page: number) {
  const tables = extractHtmlTables(html);
  const table = tables.find((t) => t.headers.includes('使用教室') || t.rows[0]?.includes('使用教室'));
  if (!table) return;
  const headers = table.headers.includes('使用教室') ? table.headers : table.rows.shift()!;
  const [place, date, time, approval] = ['使用教室', '借用日期', '借用时间', '教务处审核'].map((h) =>
    headers.indexOf(h)
  ) as [number, number, number, number];
  if (Math.min(place, date, time, approval) < 0) return;
  const info = /\.pageInfo\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/.exec(html);
  if (!info && page === 1 && !table.rows.length && /\.fillEmpty\([^)]*没有查询结果/.test(html))
    return { items: [], complete: true, total: 0, size: 100 };
  const size = Number(info?.[2]),
    total = Number(info?.[3]);
  if (
    !info ||
    Number(info[1]) !== page ||
    !size ||
    size > 100 ||
    table.rows.length !== Math.min(size, total - (page - 1) * size)
  )
    return;
  const items: Loan[] = [];
  let complete = true;
  for (const row of table.rows) {
    if (row.length !== headers.length) {
      complete = false;
      continue;
    }
    if (row[approval] !== '审核通过' || row.some((v) => /^(?:已取消|已撤销|已作废)$/.test(v))) continue;
    const parts = row[date]!.replace(/\s/g, '').split(/[~～至]/);
    const from = iso(parts[0]!),
      to = iso(parts[1] ?? parts[0]!);
    const rooms = locations(row[place]!);
    if (!from || !to || from > to || parts.length > 2 || !rooms.length) {
      complete = false;
      continue;
    }
    items.push({ rooms, from, to, time: row[time]!.normalize('NFKC') });
  }
  return { items, complete, size, total };
}

// Per account and connection. Never cache the raw application list, authorization
// details or descriptions. An unavailable list must not look like zero loans.
export class StudentLoans {
  private last?: { owner: string; until: number; result: Promise<Loans> };
  get(owner: string, read: (page: number) => Promise<string>) {
    if (this.last?.owner === owner && Date.now() < this.last.until) return this.last.result;
    const result = this.load(read);
    this.last = { owner, until: Date.now() + 60000, result };
    return result;
  }
  private async load(read: (page: number) => Promise<string>): Promise<Loans> {
    const items: Loan[] = [];
    let complete = true,
      total: number | undefined,
      size: number | undefined;
    for (let page = 1; page <= 5; page++) {
      const html = await read(page).catch(() => undefined);
      if (!html) break;
      const result = parseLoanPage(html, page);
      if (!result || (total !== undefined && (total !== result.total || size !== result.size))) break;
      total = result.total;
      size = result.size;
      items.push(...result.items);
      complete &&= result.complete;
      if (page * size >= total) return { items, complete };
    }
    return { items, complete: false };
  }
}

// Announced exam areas are broader than individual rooms. Avoid those areas
// conservatively, only on the published dates and during the specified windows.
function examArea(date: string) {
  if (date === '2026-12-12')
    return {
      title: '四六级考区',
      url: 'https://www.jwc.uestc.edu.cn/info/1121/24603.htm',
      rooms: /^(?:品学楼[AB]|立人楼B|第二教学楼)/,
      slots: [
        { start: '0900', end: '1120' },
        { start: '1500', end: '1725' },
      ],
    };
  if (['2026-12-18', '2026-12-19', '2026-12-20'].includes(date))
    return {
      title: date === '2026-12-18' ? '研考考场查看' : '研考考区',
      url: 'https://yz.uestc.edu.cn/info/1007/6091.htm',
      rooms: /^(?:品学楼A[1-3]|品学楼B[1-4]|第二教学楼1)\d{2}[A-Z]?$/,
      slots:
        date === '2026-12-18'
          ? [{ start: '1700', end: '1800' }]
          : [
              { start: date === '2026-12-19' ? '0750' : '0755', end: '1130' },
              { start: '1325', end: '1700' },
            ],
    };
}

function loanSlots(loan: Loan, date: string, week: number | null) {
  const weekday = '日一二三四五六'[parseIsoDate(date).getUTCDay()];
  const slots: Slot[] = [];
  const matches = [...loan.time.matchAll(/星期([一二三四五六日天])\s*(\d{1,2})\s*[-~至–—]\s*(\d{1,2})/g)];
  if (!matches.length) return;
  if (loan.from !== loan.to) {
    const weeks = /第\[(\d{1,2})(?:-(\d{1,2}))?\]周/.exec(loan.time);
    if (!weeks || !week) return;
    if (week < Number(weeks[1]) || week > Number(weeks[2] ?? weeks[1])) return slots;
  }
  for (const m of matches) {
    if (m[1]!.replace('天', '日') !== weekday) continue;
    const first = Number(m[2]),
      last = Number(m[3]);
    if (first < 1 || last > 12 || last < first) return;
    slots.push(interval(first, last));
  }
  return slots.length || loan.from !== loan.to ? slots : undefined;
}

export function excludeOccupancy(
  rows: Row[],
  date: string,
  week: number | null,
  first: number,
  last: number,
  exams: IcsEvent[] | undefined,
  loans: Loans
) {
  const area = examArea(date),
    selected = interval(first, last);
  const tests = new Map<string, Slot[]>(),
    bookings = new Map<string, Slot[]>();
  const add = (map: Map<string, Slot[]>, name: string, slot: Slot) => {
    const list = map.get(name) ?? [];
    list.push(slot);
    map.set(name, list);
  };
  let incomplete = !loans.complete;
  let unknownExamRoom = false;
  for (const exam of exams ?? []) {
    if (exam.date !== date.replaceAll('-', '') || !exam.startTime || !exam.endTime) continue;
    const names = locations(exam.location ?? '');
    if (!names.length && overlaps({ start: exam.startTime, end: exam.endTime }, selected)) unknownExamRoom = true;
    for (const name of names) add(tests, name, { start: exam.startTime, end: exam.endTime });
  }
  for (const loan of loans.items) {
    if (date < loan.from || date > loan.to) continue;
    const slots = loanSlots(loan, date, week);
    if (!slots) {
      incomplete = true;
      continue;
    }
    for (const name of loan.rooms) for (const slot of slots) add(bookings, name, slot);
  }
  const classrooms: Row[] = [];
  for (const room of rows) {
    const raw =
      room['教室名称'] || room['名称'] || room['教室'] || room['房间'] || room['地点'] || room['教室号'] || '';
    const name = locations(raw)[0] ?? normalize((room['教学楼'] ?? '') + raw);
    const restrictions = [
      ['考试节次', tests.get(name)],
      ['借用节次', bookings.get(name)],
      ['考区节次', area?.rooms.test(name) ? area.slots : undefined],
    ] as const;
    if (restrictions.some(([, slots]) => slots?.some((s) => overlaps(s, selected)))) continue;
    const row = { ...room };
    for (const [key, slots] of restrictions) {
      if (slots?.length)
        row[key] = UESTC_PERIOD_TIMES.filter((p) => slots.some((s) => overlaps(s, p)))
          .map((p) => p.section)
          .join(',');
    }
    classrooms.push(row);
  }
  const removed = rows.length - classrooms.length;
  const note =
    [exams ? '个人考表缓存' : '未同步个人考表', unknownExamRoom && '部分考场未核实', incomplete ? '个人借用未完全核实' : '本人已批借用', area?.title]
      .filter(Boolean)
      .join(' · ') +
    '。额外排除 ' +
    removed +
    ' 间。其他考试、临时借用和开放情况请现场确认。';
  return { classrooms, note, ...(area ? { examNotice: { title: area.title, url: area.url } } : {}) };
}
