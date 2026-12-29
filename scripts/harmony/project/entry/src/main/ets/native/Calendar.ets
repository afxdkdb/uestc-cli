import { abilityAccessCtrl, common, Permissions } from '@kit.AbilityKit';
import { calendarManager } from '@kit.CalendarKit';
import { APP, DAY } from './LocalData';

interface CalendarItem {
  key: string;
  from: number;
  to: number;
  title: string;
  place: string;
}

export interface DeviceRequest {
  id: number;
  op: string;
  enabled?: boolean;
  start?: number;
  end?: number;
  account?: string;
  events?: CalendarItem[];
}

const tag: RegExp = /^[a-f0-9]{32}$/;

export async function editCalendar(context: common.UIAbilityContext, data: DeviceRequest): Promise<boolean> {
  const start = data.start ?? 0;
  const end = data.end ?? 0;
  const items = data.events;
  if (!tag.test(data.account ?? '') || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
    (start + 28800000) % DAY !== 0 || Math.abs(Date.now() - start) > DAY ||
    end !== start + 30 * DAY || !items || items.length > 250 ||
    (data.op === 'clear' ? items.length !== 0 : items.length === 0)) return false;
  const prefix = APP + '.' + data.account + '.';
  const incoming = new Map<string, calendarManager.Event>();
  for (const item of items) {
    const key = prefix + item.key;
    if (!tag.test(item.key) || incoming.has(key) || !Number.isSafeInteger(item.from) ||
      !Number.isSafeInteger(item.to) || item.from < start || item.from >= end || item.to <= item.from ||
      item.to > item.from + DAY || !item.title || item.title.length > 120 || item.place.length > 120) return false;
    incoming.set(key, {
      identifier: key, title: item.title, type: calendarManager.EventType.NORMAL,
      startTime: item.from, endTime: item.to, timeZone: 'Asia/Shanghai',
      location: { location: item.place }, reminderTime: []
    });
  }
  const permissions: Permissions[] = ['ohos.permission.READ_CALENDAR', 'ohos.permission.WRITE_CALENDAR'];
  const result = await abilityAccessCtrl.createAtManager().requestPermissionsFromUser(context, permissions);
  if (result.authResults.length !== 2 || result.authResults.some((code: number) => code !== 0)) return false;

  const calendar = await calendarManager.getCalendarManager(context).getCalendar();
  const range = calendarManager.EventFilter.filterByTime(start, end);
  const existing = await calendar.getEvents(range,
    ['id', 'identifier', 'startTime', 'endTime', 'title', 'location', 'reminderTime']);
  const unchanged = new Set<string>();
  const remove: number[] = [];
  for (const event of existing) {
    const id = event.id;
    const key = event.identifier;
    if (!key || !key.startsWith(prefix) || !tag.test(key.substring(prefix.length)) ||
      id === undefined || event.startTime < start || event.startTime >= end) continue;
    const change = incoming.get(key);
    if (change && change.id === undefined) {
      change.id = id;
      // Preserve alerts configured in the system calendar when a class moves.
      if (event.reminderTime !== undefined) change.reminderTime = event.reminderTime;
      if (event.startTime === change.startTime && event.endTime === change.endTime &&
        event.title === change.title && (event.location?.location ?? '') === (change.location?.location ?? '')) {
        unchanged.add(key);
      }
    } else remove.push(id);
  }
  // Remove old entries only after the new items have been accepted.
  for (const item of incoming.values()) {
    if (item.identifier && unchanged.has(item.identifier)) continue;
    if (item.id === undefined) await calendar.addEvent(item);
    else await calendar.updateEvent(item);
  }
  if (remove.length) await calendar.deleteEvents(remove);
  return true;
}
