import { common } from '@kit.AbilityKit';
import { notificationManager } from '@kit.NotificationKit';
import { reminderAgentManager, workScheduler } from '@kit.BackgroundTasksKit';
import { APP, DAY, store, CampusAlarm, Snapshot, kindAllowed, beijingTime } from './LocalData';

const work: workScheduler.WorkInfo = {
  workId: 221, bundleName: APP, abilityName: 'AgendaWork',
  isRepeat: true, repeatCycleTime: 60 * 60 * 1000, isPersisted: false
};
const MAX_ALARMS: number = 30;
const GROUP: string = 'campus-agenda-';

export async function askPermission(context: common.UIAbilityContext): Promise<boolean> {
  if (await notificationManager.isNotificationEnabled()) return true;
  await notificationManager.requestEnableNotification(context);
  return notificationManager.isNotificationEnabled();
}

export async function testNotification(): Promise<boolean> {
  if (!await notificationManager.isNotificationEnabled()) return false;
  await notificationManager.publish({
    id: 222000, content: {
      notificationContentType: notificationManager.ContentType.NOTIFICATION_CONTENT_BASIC_TEXT,
      normal: { title: '成电校园', text: '测试通知已送达。' }
    }
  });
  return true;
}

export async function countAlarms(): Promise<number> {
  const valid = await reminderAgentManager.getAllValidReminders();
  return valid.filter((item: reminderAgentManager.ReminderInfo) =>
    item.reminderReq.groupId?.startsWith(GROUP) === true).length;
}

function keyFor(item: CampusAlarm): string {
  return GROUP + item.kind + '-' + item.at + '-' + (item.start || 0) + (item.depart ? '-depart' : '');
}

async function addAlarm(item: CampusAlarm): Promise<void> {
  const seconds = Math.ceil((item.at - Date.now()) / 1000);
  if (seconds < 1) return;
  const target = item.kind === 'task' ? 'todos' : item.kind === 'exam' ? 'revision' : 'plan';
  const what = item.kind === 'task' ? '日程' : item.kind === 'exam' ? '考试' : '上课';
  const text = item.start ? what + ' · 北京时间 ' + beijingTime(item.start) + ' 开始' : what + '提醒，请查看安排';
  // Timer offsets are absolute, independent of the device's local timezone.
  const request: reminderAgentManager.ReminderRequestTimer = {
    reminderType: reminderAgentManager.ReminderType.REMINDER_TYPE_TIMER,
    triggerTimeInSeconds: seconds,
    title: item.depart ? '成电校园 · 出发提醒' : '成电校园',
    content: text,
    // A task, an exam and a departure alert can be due in the same minute.
    notificationId: 222001 + (Math.floor(item.at / 60000) % 20000) * 6 +
      (item.kind === 'task' ? 4 : item.kind === 'exam' ? 2 : 0) + (item.depart ? 1 : 0),
    groupId: keyFor(item),
    tapDismissed: true, ringDuration: 0, snoozeTimes: 0,
    wantAgent: { pkgName: APP, abilityName: 'EntryAbility', parameters: { campusTarget: target } }
  };
  await reminderAgentManager.publishReminder(request);
}

let pending: Promise<void> = Promise.resolve();

export function applyAlarms(context: common.Context): Promise<void> {
  // Serialize foreground and scheduled updates. Read the newest plan when
  // execution starts, so a later sign-out always wins over a queued refill.
  const current = pending.then(() => reconcile(context));
  pending = current.catch(() => {});
  return current;
}

async function reconcile(context: common.Context): Promise<void> {
  const db = store(context);
  const now = Date.now();
  const rows = db.getSync('alarms', []) as string[];
  const future = rows.map((row: string) => JSON.parse(row) as CampusAlarm)
    .filter((item: CampusAlarm) => item.at > now && item.at <= now + 7 * DAY)
    .slice(0, MAX_ALARMS);
  const target = new Set<string>(future.map((a: CampusAlarm) => keyFor(a)));
  const valid = await reminderAgentManager.getAllValidReminders();
  for (const row of valid) {
    const key = row.reminderReq.groupId;
    if (key && key.startsWith(GROUP) && !target.delete(key)) {
      await reminderAgentManager.cancelReminder(row.reminderId);
    }
  }
  if (future.length && !await notificationManager.isNotificationEnabled()) {
    throw new Error('Notification permission unavailable');
  }
  for (const item of future) {
    if (target.delete(keyFor(item))) await addAlarm(item);
  }
}

export async function receiveAlarms(context: common.Context, data: Snapshot): Promise<void> {
  const db = store(context);
  const extend = Array.isArray(data.reserve);
  const now = Date.now();
  const clean: CampusAlarm[] = [];
  for (const item of data.alarms.concat(data.reserve || [])) {
    if (!Number.isSafeInteger(item.at) || item.at <= now || item.at > now + 30 * DAY || !kindAllowed(item.kind)) continue;
    const entry: CampusAlarm = { at: item.at, kind: item.kind };
    if (item.start !== undefined && Number.isSafeInteger(item.start) &&
      item.start > item.at && item.start <= item.at + 7 * DAY) entry.start = item.start;
    if (item.depart === true && item.kind !== 'task' && entry.start !== undefined) entry.depart = true;
    clean.push(entry);
  }
  clean.sort((a: CampusAlarm, b: CampusAlarm) => a.at - b.at);
  const rows = clean.slice(0, extend ? 360 : MAX_ALARMS).map((a: CampusAlarm) => JSON.stringify(a));
  const hadAlarms = db.hasSync('alarms') || db.getSync('cleanup', false) === true;
  if (hadAlarms && !rows.length) db.putSync('cleanup', true);
  if (rows.length) db.putSync('alarms', rows);
  else db.deleteSync('alarms');
  const refresh = extend && rows.length > 0;
  db.putSync('refresh', refresh);
  db.flushSync();
  if (!refresh && hadAlarms) {
    try { workScheduler.stopWork(work, true); } catch {}
  }
  if (hadAlarms || rows.length) await applyAlarms(context);
  if (db.getSync('cleanup', false) === true) {
    db.deleteSync('cleanup');
    db.flushSync();
  }
  if (!refresh) return;
  const running = await workScheduler.obtainAllWorks();
  if (!running.some((w: workScheduler.WorkInfo) => w.workId === work.workId)) {
    workScheduler.startWork(work);
  }
}
