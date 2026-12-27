// The initiator serializes edits. Guests never choose their own sender ID.
export interface StudySlot { date: string; from: string; to: string }
interface Attendee { id: number; votes: number[]; name?: string }
export type TaskKind = 'task' | 'duty' | 'purchase';
interface Item { id: number; by: number; text: string; done: boolean; assignee?:number; due?:string; kind?:TaskKind }
type Bill =
  | { kind:'pay'; cents:number; split:number[] }
  | { kind:'settle'; cents:number; recipient:number; accepted:boolean }
  | { kind:'power'; units:number };
export type DormRecord = { id:number; by:number; date:string; text:string } & Bill;
export interface StudyBoard {
  slots: StudySlot[];
  roomId?:string;
  members: Attendee[];
  tasks: Item[];
  next: number;
  dorm?: DormRecord[];
  fixed: number | null;
}
export type Edit =
  | { op: 'votes'; votes: number[] }
  | { op: 'fix'; slot: number | null }
  | { op: 'add'; text: string }
  | { op:'assign'; id:number; assignee:number|null; due:string; kind:TaskKind }
  | { op:'rename'; name:string }
  | { op:'record'; text:string; date:string; bill:Bill }
  | { op:'accept'|'cancel'; id:number }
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
const dayOk=(v:unknown):v is string=>typeof v==='string' && /^20\d\d-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
const known=(v:unknown,ids:number[]):v is number=>typeof v==='number' && ids.includes(v);
const money=(v:unknown):v is number=>numberIn(v,100000001) && v>0;
const taskKind=(v:unknown):v is TaskKind=>v==='task'||v==='duty'||v==='purchase';
function billOf(b:unknown,ids:number[],by:number):Bill|undefined {
  if(!isObject(b))return;
  if(b.kind==='pay' && money(b.cents) && Array.isArray(b.split) && b.split.length &&
      b.split.length<=ids.length && unique(b.split) && b.split.every(id=>known(id,ids)))
    return {kind:'pay',cents:b.cents,split:[...b.split].sort((a,b)=>a-b)};
  if(b.kind==='settle' && money(b.cents) && known(b.recipient,ids) && b.recipient!==by)
    return {kind:'settle',cents:b.cents,recipient:b.recipient,accepted:false};
  if(b.kind==='power' && typeof b.units==='number' && b.units>=0 && b.units<=100000)
    return {kind:'power',units:b.units};
}
const only=(row:object,keys:string[])=>Object.keys(row).every(k=>keys.includes(k));
export function validBoard(v: unknown): v is StudyBoard {
  if (!isObject(v) || !Array.isArray(v.slots) || (!v.slots.length && !v.dorm) || v.slots.length > 24 ||
      !v.slots.every(isSlot) || !unique(v.slots.map(s => s.date+s.from+s.to))) return false;
  const n = v.slots.length, fixed = v.fixed;
  if (fixed !== null && !numberIn(fixed, n)) return false;
  if(!only(v,['members','slots','tasks','next','fixed','dorm','roomId']) ||
     v.roomId!==undefined && (typeof v.roomId!=='string' || !/^[a-f0-9-]{36}$/.test(v.roomId)) ||
     v.slots.some(s=>!only(s,['date','from','to'])) ||
     !Array.isArray(v.members) || v.members.length>capacity || !v.members.every(m=>isObject(m) &&
       only(m,['id','name','votes']) && (m.name===undefined || clean(m.name) && m.name.length<=20)))return false;
  const ids=v.members.map(m=>m.id);
  if(v.dorm!==undefined){
    if(!Array.isArray(v.dorm) || v.dorm.length>100 || v.slots.length!==0 || !v.dorm.every(r=>
      isObject(r) && only(r,['id','by','date','kind','text',...(r.kind==='pay'?['cents','split']:r.kind==='settle'?['cents','recipient','accepted']:['units'])]) &&
      numberIn(r.id,Number(v.next)) && known(r.by,ids) && dayOk(r.date) && clean(r.text) &&
      billOf(r,ids,r.by) && (r.kind!=='settle' || typeof r.accepted==='boolean')) ||
      !unique(v.dorm.map(r=>r.id)))return false;
  }
  return Array.isArray(v.members) && v.members.length > 0 && v.members.length <= capacity &&
    v.members.every(m => isObject(m) && numberIn(m.id, 10000) && validVotes(m.votes,n) &&
      (fixed === null || m.votes.includes(fixed))) &&
    v.members[0]?.id === 0 && unique(v.members.map(m => m.id)) &&
    numberIn(v.next,1000000) && Array.isArray(v.tasks) && v.tasks.length <= 30 &&
    v.tasks.every(t => isObject(t) && numberIn(t.id, Number(v.next)) && numberIn(t.by,10000) &&
      only(t,['id','by','text','done','kind','due','assignee']) &&
      (t.kind===undefined || taskKind(t.kind)) && (t.due===undefined || dayOk(t.due)) &&
      (t.assignee===undefined || known(t.assignee,ids)) && clean(t.text) && typeof t.done === 'boolean') && unique(v.tasks.map(t => t.id));
}

export function startBoard(slots: StudySlot[]): StudyBoard {
  const board = {
    slots: slots.map(({date,from,to})=>({date,from,to})),
    members: [{id:0,votes:slots.map((_,i)=>i)}], tasks: [], next: 0, fixed: null,
  };
  if (!validBoard(board)) throw Error('请重新选择自习时间');
  return board;
}
export function startDorm():StudyBoard {
  return {slots:[],members:[{id:0,votes:[]}],tasks:[],next:0,fixed:null,dorm:[]};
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
    case 'rename': {
      if(!clean(e.name) || e.name.length>20 || b.members.some(m=>m.id!==sender && m.name===e.name))return false;
      me.name=e.name;
      return true;
    }
    case 'assign': {
      const item=b.tasks.find(t=>t.id===e.id);
      if(!item || (sender!==0 && item.by!==sender) || !taskKind(e.kind) ||
        (e.assignee!==null && !known(e.assignee,b.members.map(m=>m.id))) ||
        (e.due!=='' && !dayOk(e.due)))return false;
      if(e.assignee===null)delete item.assignee;
      else item.assignee=e.assignee;
      if(e.due==='')delete item.due;
      else item.due=e.due;
      item.kind=e.kind;
      return true;
    }
    case 'record': {
      if(!b.dorm || b.dorm.length>=100 || !clean(e.text) || !dayOk(e.date) || b.next>=999999)return false;
      const bill=billOf(e.bill,b.members.map(m=>m.id),sender);
      if(!bill)return false;
      b.dorm.push({id:b.next++,by:sender,date:e.date,text:e.text,...bill});
      return true;
    }
    case 'accept':
    case 'cancel': {
      const record=b.dorm?.find(r=>r.id===e.id);
      if(!record || record.kind==='settle' && record.accepted)return false;
      if(e.op==='accept'){
        if(record.kind!=='settle' || record.recipient!==sender)return false;
        record.accepted=true;
      } else {
        if(!b.dorm || record.by!==sender)return false;
        b.dorm.splice(b.dorm.indexOf(record),1);
      }
      return true;
    }
    case 'mark':
    case 'remove': {
      const item = b.tasks.find(t=>t.id===e.id);
      if (!item) return false;
      if (e.op==='mark' && typeof e.done==='boolean' && (item.assignee===undefined || sender===0 || sender===item.assignee || sender===item.by)) item.done=e.done;
      else if (e.op==='remove' && (sender===0 || item.by===sender)) b.tasks.splice(b.tasks.indexOf(item),1);
      else return false;
      return true;
    }
    default: return false;
  }
}

// Integer cents only. Lower member numbers receive one cent of any indivisible remainder.
export function dormTotals(board:StudyBoard) {
  const net=new Map(board.members.map(m=>[m.id,0]));
  function post(person:number,delta:number){net.set(person,(net.get(person)??0)+delta);}
  let paid=0, power=0;
  for(const r of board.dorm||[]){
    if(r.kind==='power'){power+=r.units;continue;}
    if(r.kind==='settle'){
      if(r.accepted){post(r.by,r.cents);post(r.recipient,-r.cents);}
      continue;
    }
    paid+=r.cents;
    post(r.by,r.cents);
    const share=Math.floor(r.cents/r.split.length);
    [...r.split].sort((a,b)=>a-b).forEach((id,i)=>post(id,-share-Number(i<r.cents%r.split.length)));
  }
  return {paid,net,power};
}
export function removeAttendee(b:StudyBoard,id:number) {
  if(!id || b.tasks.some(t=>t.by===id || t.assignee===id) ||
     b.dorm?.some(r=>r.by===id || r.kind==='pay' && r.split.includes(id) || r.kind==='settle' && r.recipient===id))return false;
  const idx=b.members.findIndex(m=>m.id===id);
  if(idx<1)return false;
  b.members.splice(idx,1);
  return true;
}
