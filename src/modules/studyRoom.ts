// The initiator serializes edits. Guests never choose their own sender ID.
export interface StudySlot { date: string; from: string; to: string }
interface Attendee { id: number; votes: number[] }
interface Item { id: number; by: number; text: string; done: boolean }
export interface StudyBoard {
  slots: StudySlot[];
  members: Attendee[];
  tasks: Item[];
  next: number;
  fixed: number | null;
}
export type Edit =
  | { op: 'votes'; votes: number[] }
  | { op: 'fix'; slot: number | null }
  | { op: 'add'; text: string }
  | { op: 'mark'; id: number; done: boolean }
  | { op: 'remove'; id: number };

export const capacity = 8;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const numberIn = (n: unknown, max: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < max;
const clean = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= 80 && v.trim() === v &&
  !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v);
const unique = (values: unknown[]) => new Set(values).size === values.length;
function validVotes(v: unknown, n: number): v is number[] {
  return Array.isArray(v) && v.length <= n && v.every(i => numberIn(i, n)) && unique(v);
}
function isSlot(v: unknown): v is StudySlot {
  if (!isObject(v) || typeof v.date !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(v.date)) return false;
  const day = Date.parse(v.date + 'T00:00:00Z');
  const time = (t: unknown): t is string => typeof t === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
  return Number.isFinite(day) && new Date(day).toISOString().startsWith(v.date) &&
    time(v.from) && time(v.to) && v.from < v.to;
}
export function validBoard(v: unknown): v is StudyBoard {
  if (!isObject(v) || !Array.isArray(v.slots) || !v.slots.length || v.slots.length > 24 ||
      !v.slots.every(isSlot) || !unique(v.slots.map(s => s.date+s.from+s.to))) return false;
  const n = v.slots.length, fixed = v.fixed;
  if (fixed !== null && !numberIn(fixed, n)) return false;
  return Array.isArray(v.members) && v.members.length > 0 && v.members.length <= capacity &&
    v.members.every(m => isObject(m) && numberIn(m.id, 10000) && validVotes(m.votes,n) &&
      (fixed === null || m.votes.includes(fixed))) &&
    v.members[0]?.id === 0 && unique(v.members.map(m => m.id)) &&
    numberIn(v.next,1000000) && Array.isArray(v.tasks) && v.tasks.length <= 30 &&
    v.tasks.every(t => isObject(t) && numberIn(t.id, Number(v.next)) && numberIn(t.by,10000) &&
      clean(t.text) && typeof t.done === 'boolean') && unique(v.tasks.map(t => t.id));
}

export function startBoard(slots: StudySlot[]): StudyBoard {
  const board = {
    slots: slots.map(({date,from,to})=>({date,from,to})),
    members: [{id:0,votes:slots.map((_,i)=>i)}], tasks: [], next: 0, fixed: null,
  };
  if (!validBoard(board)) throw Error('请重新选择自习时间');
  return board;
}
export function joinBoard(b: StudyBoard, id: number) {
  if (b.fixed !== null || b.members.length >= capacity || !numberIn(id, 10000) || b.members.some(m=>m.id===id)) return false;
  b.members.push({id,votes:[]});
  return true;
}
export function editBoard(b: StudyBoard, sender: number, e: unknown): boolean {
  const me = b.members.find(m=>m.id===sender);
  if (!me || !isObject(e)) return false;
  switch (e.op) {
    case 'votes':
      if (b.fixed !== null || !validVotes(e.votes,b.slots.length)) return false;
      me.votes = [...e.votes];
      return true;
    case 'fix': {
      const i = e.slot;
      if (sender !== 0 || (i !== null && (b.members.length < 2 || !numberIn(i,b.slots.length) ||
          b.members.some(m=>!m.votes.includes(i))))) return false;
      b.fixed = i;
      return true;
    }
    case 'add':
      if (b.tasks.length >= 30 || b.next >= 999999 || !clean(e.text)) return false;
      b.tasks.push({id:b.next++,by:sender,text:e.text,done:false});
      return true;
    case 'mark':
    case 'remove': {
      const item = b.tasks.find(t=>t.id===e.id);
      if (!item) return false;
      if (e.op==='mark' && typeof e.done==='boolean') item.done=e.done;
      else if (e.op==='remove' && (sender===0 || item.by===sender)) b.tasks.splice(b.tasks.indexOf(item),1);
      else return false;
      return true;
    }
    default: return false;
  }
}
