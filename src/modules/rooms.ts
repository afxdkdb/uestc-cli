import { AppError } from '../core/errors.js';
import { extractHtmlTables, parseAttributes, stripHtmlTags } from '../core/html.js';

type Room = { name: string; campus: string; busy: Set<number> };
type Day = { date: string; term: string; week: number; weekday: number };
type ReadPage = (params?: URLSearchParams) => Promise<string>;

function incomplete(): never {
  throw new AppError('schema_changed', '全校开课表不完整，暂不推荐教室。请稍后重查或到教务系统核实。');
}

function optionsOf(html: string, name: string) {
  const options = new Map<string, string>();
  for (const m of html.matchAll(/(<select\b[^>]*>)([\s\S]*?)<\/select>/gi)) {
    if (parseAttributes(m[1]!).name !== name) continue;
    for (const option of m[2]!.matchAll(/(<option\b[^>]*>)([\s\S]*?)<\/option>/gi)) {
      const value = parseAttributes(option[1]!).value;
      if (value && /^\d+$/.test(value)) options.set(value, stripHtmlTags(option[2]!).replace(/\s/g, ''));
    }
  }
  return options;
}

// Public search uses a trailing parity flag per range, e.g. [1-3单,4-6双,7-17].
function hasWeek(spec: string, week: number) {
  let found = false;
  for (const part of spec.split(',')) {
    const m = /^(\d{1,2})(?:-(\d{1,2}))?([单双]?)$/.exec(part);
    if (!m) return undefined;
    const start = Number(m[1]),
      end = Number(m[2] ?? m[1]);
    if (start < 1 || start > end || end > 60) return undefined;
    if (week >= start && week <= end && (!m[3] || week % 2 === (m[3] === '单' ? 1 : 0))) found = true;
  }
  return found;
}

// Keep the original line positions, including missing locations. One lesson can
// occupy different rooms in different weeks and on different days.
const lines = (value: string) =>
  value
    .replace(/\|\s*$/, '')
    .split('|')
    .map((x) => x.trim());
const roomName = (value: string) => value.normalize('NFKC').replace(/\s/g, '').toUpperCase();

async function readDay(day: Day, read: ReadPage, campusId: string) {
  const menu = await read();
  const semester = [...optionsOf(menu, 'semester.id')].find(([, text]) => text === day.term)?.[0];
  const campusName = campusId && optionsOf(menu, 'lesson.campus.id').get(campusId);
  if (campusId && !campusName) throw new AppError('input', '全校开课表中没有该校区编号，请核对编号。');
  if (!semester) throw new AppError('input', '教务系统未列出所选日期对应的学期，请检查日期和校历。');
  const rooms = new Map<string, Room>();
  const weekday = '一二三四五六日'[day.weekday - 1];
  const rejected = new Set<string>();
  let total: number | undefined;
  let size: number | undefined;
  let seen = 0;
  for (let page = 1; page <= 25; page++) {
    const params = new URLSearchParams({
      'lesson.semester.id': semester,
      'fake.time.weekday': String(day.weekday),
      pageNo: String(page),
      pageSize: '100',
    });
    if (campusId) params.set('lesson.campus.id', campusId);
    const html = await read(params);
    const info = /\.pageInfo\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/.exec(html);
    const table = extractHtmlTables(html.replace(/<br\s*\/?>/gi, '|')).find((t) => t.headers.includes('上课时间'));
    if (!table) incomplete();
    const time = table.headers.indexOf('上课时间'),
      place = table.headers.indexOf('上课地点'),
      campus = table.headers.indexOf('校区');
    if (place < 0 || campus < 0) incomplete();
    if (page === 1 && !table.rows.length && !info && /\.fillEmpty\([^)]*没有查询结果/.test(html)) break;
    if (!info || Number(info[1]) !== page) incomplete();
    size ??= Number(info[2]);
    total ??= Number(info[3]);
    if (
      !size ||
      size > 100 ||
      total > 25 * size ||
      size !== Number(info[2]) ||
      total !== Number(info[3]) ||
      table.rows.length !== Math.min(total - seen, size)
    )
      incomplete();
    seen += table.rows.length;
    for (const row of table.rows) {
      if (row.length !== table.headers.length) incomplete();
      if (campusName && row[campus] !== campusName) incomplete();
      const times = lines(row[time]!);
      const places = lines(row[place]!).map(roomName);
      if (times.length !== places.length || !row[campus]) {
        for (const name of places) rejected.add(name);
        continue;
      }
      for (const [i, name] of places.entries()) {
        // Only ordinary teaching blocks. A lab, online room or office is not a study room.
        if (!/^(?:品学楼|立人楼|主楼|(?:第[一二三四五]|公共)?教学楼)[A-Z]?\d{2,4}[A-Z]?$/.test(name)) continue;
        const when = /^星期([一二三四五六日天])\s*(\d{1,2})-(\d{1,2})\s*\[([^\]]+)\]$/.exec(times[i]!);
        if (!when) {
          rejected.add(name);
          continue;
        }
        if (weekday !== when[1]!.replace('天', '日')) continue;
        const first = Number(when[2]),
          last = Number(when[3]),
          inWeek = hasWeek(when[4]!, day.week);
        const room: Room = rooms.get(name) ?? { name, campus: row[campus]!, busy: new Set<number>() };
        if (first < 1 || last > 12 || first > last || inWeek === undefined || room.campus !== row[campus]) {
          rejected.add(name);
          continue;
        }
        if (inWeek) for (let n = first; n <= last; n++) room.busy.add(n);
        rooms.set(name, room);
      }
    }
    if (seen === total) break;
  }
  if (seen !== (total ?? 0)) incomplete();
  for (const name of rejected) rooms.delete(name);
  return { semester, rooms: [...rooms.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true })) };
}

// Per EAMS client. Share concurrent lookups and never cache failed or partial pages.
export class RoomSchedule {
  private last?: { key: string; expires: number; data: ReturnType<typeof readDay> };
  async query(day: Day, owner: string | undefined, campusId: string, first: number, last: number, read: ReadPage) {
    const key = JSON.stringify([owner, day, campusId]);
    if (!owner || !this.last || this.last.key !== key || Date.now() >= this.last.expires) {
      const data = readDay(day, read, campusId);
      this.last = { key, expires: Date.now() + 5 * 60000, data };
      data.catch(() => {
        if (this.last?.data === data) delete this.last;
      });
    }
    const { rooms, semester } = await this.last.data;
    const classrooms = rooms
      .filter((room) => ![...room.busy].some((n) => n >= first && n <= last))
      .map((room) => ({
        教室名称: room.name,
        校区: room.campus,
        状态: '未排课',
        有课节次: [...room.busy].sort((a, b) => a - b).join(','),
      }));
    const note =
      day.date +
      ' · 第 ' +
      day.week +
      ' 周 · 第 ' +
      (first === last ? first : first + '–' + last) +
      ' 节 · 本科全校开课表。' +
      (rooms.length ? '' : '该日没有可核对的普通教学楼教室。');
    return { date: day.date, semester, classrooms, note };
  }
}
