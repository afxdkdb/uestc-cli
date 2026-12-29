import { common } from '@kit.AbilityKit';
import { formBindingData, formProvider } from '@kit.FormKit';
import { store, DAY, CampusEvent, Snapshot, beijingTime, kindAllowed } from './LocalData';

class AgendaCard {
  heading: string = '成电校园';
  time: string = '未开启';
  title: string = '打开应用设置卡片';
  detail: string = '偏好 · 手机提醒与隐私';
  examTime: string = '未开启';
  examName: string = '打开应用设置卡片';
  examPlace: string = '偏好 · 手机提醒与隐私';
  later: string = '';
  following: string = '';
  last: string = '';
  stamp: string = '';
  today: string = '详情已隐藏';
  date: string = '成电校园';
  syncHint: string = '偏好 · 手机提醒与隐私';
}

function clean(text?: string): string {
  return typeof text === 'string' ? text.trim().slice(0, 32) : '';
}

// Only the separately opted-in widget gets titles. The native reminder queue
// has its own storage, with no names, balances, seats or locations.
export function saveWidget(context: common.Context, data: Snapshot): void {
  const db = store(context);
  const entries: string[] = [];
  const now = Date.now();
  if (data.widget === true) {
    for (const item of data.events) {
      if (!Number.isSafeInteger(item.start) || !kindAllowed(item.kind) ||
        item.start < now - DAY || item.start > now + 90 * DAY) continue;
      const entry: CampusEvent = { kind: item.kind, start: item.start };
      if (item.kind !== 'task') {
        entry.name = clean(item.name);
        entry.place = clean(item.place?.split('座位')[0]);
      }
      entries.push(JSON.stringify(entry));
    }
  }
  if (entries.length) db.putSync('events', entries);
  else db.deleteSync('events');
  db.putSync('widgetTime', data.widget === true ? now : 0);
  db.flushSync();
}

function row(item?: CampusEvent): string {
  if (!item) return '';
  const label = item.kind === 'exam' ? '考试' : '课程';
  return beijingTime(item.start) + '  ' + (item.name || label);
}

export function renderCard(context: common.Context): formBindingData.FormBindingData {
  const db = store(context);
  const info = new AgendaCard();
  const now = Date.now();
  const updated = db.getSync('widgetTime', 0) as number;
  if (updated > 0) {
    info.heading = '我的日程';
    info.time = '暂无安排';
    info.title = '打开应用更新';
    info.detail = '记录于 ' + beijingTime(updated);
    info.stamp = info.detail;
    info.examTime = now - updated > 7 * DAY ? '请更新' : '暂无考试';
    info.examName = '打开应用查看考表';
    info.examPlace = info.detail;
    const list = db.getSync('events', []) as string[];
    const events = list.map((value: string) => JSON.parse(value) as CampusEvent);
    const next = events.filter((e: CampusEvent) => e.start >= now && e.kind !== 'task')
      .sort((a: CampusEvent, b: CampusEvent) => a.start - b.start);
    const tasks = events.filter((e: CampusEvent) => e.kind === 'task' &&
      Math.floor((e.start + 28800000) / DAY) === Math.floor((now + 28800000) / DAY));
    const today = events.filter((e: CampusEvent) =>
      Math.floor((e.start + 28800000) / DAY) === Math.floor((now + 28800000) / DAY));
    const lectures = today.filter((e: CampusEvent) => e.kind === 'class').length;
    const tests = today.filter((e: CampusEvent) => e.kind === 'exam').length;
    info.date = '今日 · ' + beijingTime(now).slice(0, 5);
    info.syncHint = info.stamp;
    info.today = now - updated > 7 * DAY ? '请打开应用更新' :
      lectures + ' 节课  ·  ' + tests + ' 场考试  ·  ' + tasks.length + ' 项待办';
    if (next.length > 0 && now - updated <= 7 * DAY) {
      const item = next[0];
      info.heading = item.kind === 'exam' ? '下一场考试' : '下一节课';
      info.time = beijingTime(item.start);
      info.title = item.name || info.heading;
      info.detail = item.place || '地点待确认';
      info.later = row(next[1]);
      info.following = row(next[2]);
      info.last = row(next[3]);
      const exam = next.find((e: CampusEvent) => e.kind === 'exam');
      if (exam) {
        info.examTime = beijingTime(exam.start);
        info.examName = exam.name || '下一场考试';
        info.examPlace = exam.place || '地点待确认';
      }
    }
    if (tasks.length && now - updated <= 7 * DAY) info.detail += ' · 待办 ' + tasks.length;
  }
  return formBindingData.createFormBindingData(info);
}

export async function refreshCards(context: common.Context): Promise<void> {
  const ids = store(context).getSync('cardIds', []) as string[];
  const card = renderCard(context);
  let failed = false;
  for (const id of ids) {
    try {
      await formProvider.updateForm(id, card);
    } catch {
      failed = true;
    }
  }
  if (failed) throw new Error('Card refresh unavailable');
}
