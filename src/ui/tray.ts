import { createHash } from 'node:crypto';
import type { AcademicCacheStore } from '../core/config.js';
import { buildExamIcsEvents, buildScheduleIcsEvents } from '../modules/eams.js';
import { AppError } from '../core/errors.js';

export type TraySink = (payload: object) => void;
// Never send the name or the student number to the tray or back to the browser for matching.
export function profileFingerprint(number: string, name: string) {
  const normalize = (s: string) => s.normalize('NFKC').replace(/\s+/gu, '').toUpperCase();
  const id = normalize(number), fullName = normalize(name);
  if (!/^[A-Z0-9]{5,32}$/.test(id) || !/\d/.test(id) || !fullName ||
      /[*＊•…]/u.test(fullName) || id === fullName || /^\d+$/.test(fullName)) return;
  return createHash('sha256').update(JSON.stringify(['campus-profile-v1', id, fullName])).digest('hex');
}

const validClock = (s: unknown) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

// Only accept display data. Never pass through an arbitrary line or URL to the launcher.
export function trayPayload(body: Buffer, owner: string) {
  let data;
  const invalid = new AppError('input', '无效的托盘配置');
  try {
    data = JSON.parse(body.toString());
  } catch {
    throw invalid;
  }
  if (
    !owner ||
    data?.owner !== owner ||
    typeof data.balance !== 'string' ||
    !/^(\-?\d{1,8}\.\d\d)?$/.test(data.balance) ||
    !Array.isArray(data.quiet) ||
    data.quiet.length !== 2 ||
    !data.quiet.every(validClock) ||
    !Array.isArray(data.events) ||
    data.events.length > 72
  )
    throw invalid;
  const events = data.events.map((r: unknown) => {
    if (
      !Array.isArray(r) ||
      (r.length !== 4 && r.length !== 6) ||
      (r.length === 6 &&
        (typeof r[4] !== 'string' ||
          !/^[A-Za-z0-9+/]{16}$/.test(r[4]) ||
          !Number.isSafeInteger(r[5]) ||
          r[5] < r[1] ||
          r[5] > r[1] + 86400000)) ||
      !['上课', '考试', '日程', '班车', '出发', '消息'].includes(r[0]) ||
      !Number.isSafeInteger(r[1]) ||
      r[1] < 0 ||
      r[1] > 4102444800000 ||
      typeof r[2] !== 'string' ||
      r[2].length > 60 ||
      !Number.isInteger(r[3]) ||
      r[3] < 0 ||
      r[3] > 10080
    )
      throw invalid;
    return [r[0], r[1], r[2].replace(/[\x00-\x1f&]/g, ' '), r[3], ...r.slice(4)];
  });
  const health = ['active', 'expired', 'signed-out', 'unknown'].includes(data.health) ? data.health : undefined;
  return {
    owner,
    persist: data.persist === true && health === 'active',
    details: data.details === true,
    events,
    quiet: data.quiet,
    balance: data.balance,
    ...(data.widget === true ? {
      private: data.private === true, enabled: data.enabled === true, adjusted: data.adjusted === true,
      leads: [0,1,2].map(i => Math.max(0, Math.min(10080, Math.floor(Number(data.leads?.[i]) || 0)))),
      power: typeof data.power==='string' && /^-?\d{1,8}(\.\d{1,2})?$/.test(data.power) ? String(data.power) : '',
      tasks: Number.isSafeInteger(data.tasks) && data.tasks >= 0 ? Math.min(data.tasks, 999) : 0,
    } : {}),
    ...(health ? { health } : {}),
  };
}

// The companion applies its own display/privacy settings and retains user tasks.
export function academicQueue(before: AcademicCacheStore, after: AcademicCacheStore, start: string, tables: string[]) {
  const owner = 'uestc-campus-v1-' + createHash('sha256').update(after.principal!).digest('base64');
  const stamp = (date: string, hm?: string) => Date.parse(date.replace(/(....)(..)(..)/, '$1-$2-$3') +
    'T' + hm?.slice(0,2) + ':' + hm?.slice(2) + ':00+08:00');
  const items = (data: AcademicCacheStore, kind: string) => (kind === '上课'
    ? buildScheduleIcsEvents(data.schedule?.courses || [], start)
    : buildExamIcsEvents(data.exams?.exams || []).events)
    .map(e => ({name: e.summary.slice(0,50), room: (e.location || '').slice(0,30),
      start: stamp(e.date,e.startTime), end: stamp(e.date,e.endTime)}))
    .filter(e => e.end > Date.now() && Number.isFinite(e.start)).sort((a,b) => a.start-b.start);
  const changes: string[] = [];
  const entries = tables.flatMap(kind => {
    const rows = items(after, kind);
    const same = kind === '上课' ? before.schedule?.semesterId === after.schedule?.semesterId :
      before.exams?.semesterId === after.exams?.semesterId && before.exams?.examType === after.exams?.examType;
    if (same) {
      const old = items(before,kind);
      const format = (e: typeof rows[number]) => new Date(e.start+28800000).toISOString().slice(5,16).replace('T',' ') + ' ' + e.room;
      const key = (e: typeof rows[number]) => JSON.stringify([e.start,e.end,e.name,e.room]);
      const a = new Set(old.map(key)), b = new Set(rows.map(key));
      const added = rows.filter(r => !a.has(key(r)));
      for (const prev of old.filter(r => !b.has(key(r)))) {
        const i = added.findIndex(r => r.name === prev.name);
        changes.push(prev.name + ' ' + format(prev) + ' → ' + (i < 0 ? '已移除' : format(added.splice(i,1)[0]!)));
      }
      for (const r of added) changes.push('新增 ' + r.name + ' ' + format(r));
    }
    return rows.slice(0,72).map(r => [kind,r.start,(r.name+' · '+r.room).replace(/[\x00-\x1f&]/g,' '),0,
      createHash('sha256').update(JSON.stringify([kind,r.name,r.room,r.start])).digest('base64').slice(0,16),r.end]);
  });
  return {owner, tables, entries, changes: changes.slice(0,8).map(s=>s.replace(/[\x00-\x1f&]/g,' '))};
}
