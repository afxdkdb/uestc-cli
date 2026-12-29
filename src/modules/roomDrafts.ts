import { editBoard, type Edit, type StudyBoard } from './studyRoom.js';

// Reopening the same data channel may deliver buffered snapshots before
// the host has processed the reconnect. Only a matching reply releases it.
export class RoomSnapshotGate {
  private nonce='';
  ready=false;
  disconnect(){
    this.ready=false;
    this.nonce=crypto.randomUUID();
  }
  refresh(){
    return this.nonce?{op:'refresh',nonce:this.nonce}:null;
  }
  accept(reply:unknown){
    if(this.nonce && reply!==this.nonce)return false;
    this.nonce='';
    this.ready=true;
    return true;
  }
}

// Keep only guest intentions that are idempotent or can be recognized on replay.
// Financial and destructive edits always require a current connection.
type Change=Extract<Edit,{op:'votes'|'add'|'mark'}>;
export interface OfflineIntent { action:Change; before:string; room:string; by:number }

function normalized(input:unknown):Change|undefined {
  if(!input||typeof input!=='object')return;
  const e=input as Edit;
  if(e.op==='add' && typeof e.text==='string')return {op:'add',text:e.text};
  if(e.op==='mark'&&Number.isInteger(e.id)&&typeof e.done==='boolean')return {op:'mark',id:e.id,done:e.done};
  if(e.op==='votes'&&Array.isArray(e.votes)&&e.votes.every(Number.isSafeInteger))return {op:'votes',votes:e.votes.slice()};
}
function before(board:StudyBoard,by:number,action:Change){
  if(action.op==='mark')return JSON.stringify(board.tasks.find(t=>t.id===action.id));
  if(action.op==='votes')return JSON.stringify(board.members.find(m=>m.id===by)?.votes);
  return '';
}
export function saveOfflineIntent(board:StudyBoard,by:number,value:unknown):OfflineIntent|undefined {
  const action=normalized(value);
  if(!board.roomId || !by || !action || !editBoard(structuredClone(board),by,action))return;
  return {room:board.roomId,by,action,before:before(board,by,action)};
}
export function evaluateIntent(board:StudyBoard,by:number,row:OfflineIntent) {
  const action=normalized(row?.action);
  if(!board.roomId||board.roomId!==row?.room||row.by!==by||!by||!action||
    JSON.stringify(action)!==JSON.stringify(row.action)||!board.members.some(m=>m.id===by))return 'conflict';
  if(action.op==='add'&&board.tasks.some(t=>t.by===by&&t.text===action.text))return 'done';
  if(action.op==='mark'&&board.tasks.some(t=>t.id===action.id&&t.done===action.done))return 'done';
  if(action.op==='votes'&&JSON.stringify(board.members.find(m=>m.id===by)?.votes)===JSON.stringify(action.votes))return 'done';
  if(before(board,by,action)!==row.before||!editBoard(structuredClone(board),by,action))return 'conflict';
  return 'ready';
}
