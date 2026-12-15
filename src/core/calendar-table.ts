import type { IcsEvent } from './ics.js';
import { AppError } from './errors.js';

export const calendarHeaders = ['日期', '星期', '开始时间', '结束时间', '日程', '地点', '备注'] as const;

// Excel and CSV must use the same Beijing-local order and day of the week.
export function calendarRows(events: readonly IcsEvent[]) {
  if (events.length > 100000) throw new AppError('input', '单次导出日程过多，请缩小学期范围');
  return [...events]
    .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? ''))
    .map(event => {
      const d = event.date;
      const date = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6)));
      return { event, date, weekday: '周' + '日一二三四五六'[date.getUTCDay()] };
    });
}

function csvCell(value: string): string {
  const text = value.replace(/\0/g, '').replace(/\r\n?|\n/g, '\r\n');
  // Quoting alone does not stop spreadsheet applications from evaluating formulas.
  const literal = /^[\s\u200b-\u200f]*[=+\-@＝＋－＠]/u.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + literal.replace(/"/g, '""') + '"';
}

function time(hhmm?: string): string {
  return hhmm ? hhmm.slice(0, 2) + ':' + hhmm.slice(2) : '全天';
}

export function renderCalendarCsv(events: readonly IcsEvent[]): string {
  const rows = calendarRows(events).map(({ event, date, weekday }) =>
    [date.toISOString().slice(0, 10), weekday, time(event.startTime), time(event.endTime),
      event.summary, event.location ?? '', event.description ?? ''].map(csvCell).join(',')
  );
  // A UTF-8 BOM lets desktop Excel recognize Chinese when a CSV is opened directly.
  return '\uFEFF' + [calendarHeaders.join(','), ...rows, ''].join('\r\n');
}
