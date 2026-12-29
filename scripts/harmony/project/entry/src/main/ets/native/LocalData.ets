import { common } from '@kit.AbilityKit';
import { preferences } from '@kit.ArkData';

export const APP: string = 'io.github.uestccli.campus';
export const DAY: number = 86400000;

export function store(context: common.Context): preferences.Preferences {
  return preferences.getPreferencesSync(context, { name: 'campus_native_v1' });
}

export interface CampusEvent {
  start: number;
  kind: string;
  name?: string;
  place?: string;
}

export interface CampusAlarm {
  at: number;
  start?: number;
  depart?: boolean;
  kind: string;
}

export interface Snapshot {
  widget: boolean;
  events: CampusEvent[];
  alarms: CampusAlarm[];
  reserve?: CampusAlarm[];
}

export function kindAllowed(kind: string): boolean {
  return kind === 'class' || kind === 'exam' || kind === 'task';
}

export function two(value: number): string {
  return value < 10 ? '0' + value : value.toString();
}

export function beijingTime(timestamp: number): string {
  const date = new Date(timestamp + 28800000);
  return two(date.getUTCMonth() + 1) + '/' + two(date.getUTCDate()) + ' ' +
    two(date.getUTCHours()) + ':' + two(date.getUTCMinutes());
}

export function isCampusShortcut(target: string): boolean {
  return ['plan', 'room', 'revision', 'knowledge', 'degree', 'todos'].includes(target);
}
