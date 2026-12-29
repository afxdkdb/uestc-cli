import { createHash, randomUUID } from 'node:crypto';
import type { ConfigStore } from '../core/config.js';
import { AppError } from '../core/errors.js';
import type { Passage, StudyMark } from '../modules/learning.js';

import { errorGuides, type Reflection } from '../modules/learningPath.js';
import { paperKinds, type Question } from '../modules/learningStudio.js';

type Material = { id: string; name: string; passages: Passage[]; kind?: 'paper'|'notes'|'book'; missingSlides?:number[] };
type Removed = { at:number; removed:true };
export type StudyCheckpoint = {
  reflections?:Record<string,Reflection>;
  progress?: Removed | { at:number; file:string; ref:string };
  draft?: Removed | { at:number; deadline:number; questions:Question[] };
};
type Book = StudyCheckpoint & { files: Material[]; marks: Record<string, StudyMark> };
type Shelf = { rev: string; courses: Record<string, Book> };
type Change = StudyCheckpoint & {
  action: string;
  course?: string;
  rev?: string;
  add?: Material;
  remove?: string;
  marks?: Book['marks'];
  confirm?: boolean;
};
const hash = /^[A-Za-z0-9+/]{43}=$/;
function check(ok: unknown): asserts ok {
  if (!ok) throw new AppError('input', '课程资料格式无效，请核实后重试。');
}
export function material(item: Material) {
  check(typeof item?.name === 'string' && item.name.length > 0 && item.name.length <= 300 &&
    Array.isArray(item.passages) && item.passages.length && item.passages.length <= 6000);
  const passages: Passage[] = [];
  let length = 0;
  for (const p of item.passages) {
    check(typeof p?.ref === 'string' && p.ref.length <= 64 && typeof p.text === 'string' && p.text.trim());
    length += p.text.length;
    check(length <= 300000);
    passages.push({ ref: p.ref, text: p.text });
  }
  const id = createHash('sha256').update(passages.map(p => p.text).join('\n')).digest('base64');
  check(item.id === id);
  if(item.kind!==undefined)check(['paper','notes','book'].includes(item.kind));
  const missing=item.missingSlides;
  if(missing!==undefined)check(Array.isArray(missing)&&missing.length<=5000&&
    missing.every(n=>Number.isSafeInteger(n)&&n>=0));
  return {id,name:item.name,passages,...(item.kind?{kind:item.kind}:{}),...(missing?.length?{missingSlides:[...missing]}:{})};
}
function grades(book: Book, updates?: Book['marks']) {
  check(updates && !Array.isArray(updates) && typeof updates === 'object');
  const entries = Object.entries(updates);
  check(entries.length > 0 && entries.length <= 40);
  for (const [k, v] of entries) {
    const [id, index] = k.split('-');
    check(k === id + '-' + index && book.files.some(f => f.id === id) && index != null && /^(0|[1-9]\d{0,2})$/.test(index) && Number(index) < 300);
    check(typeof v?.due === 'string' && /^\d{4}-\d\d-\d\d$/.test(v.due) && typeof v.last === 'boolean' &&
      [v.attempts, v.wrong, v.streak].every(n => Number.isSafeInteger(n) && n >= 0) &&
      v.attempts >= v.streak + v.wrong && v.attempts === (book.marks[k]?.attempts || 0) + 1);
    book.marks[k] = { due: v.due, attempts: v.attempts, streak: v.streak, wrong: v.wrong, last: v.last };
  }
}

function shortText(s:string,max:number){
  check(typeof s==='string'&&s.length<=max);
  return s;
}
function studyQuestion(q:Question,ids:Set<string>):Question{
  const [id,index]=shortText(q?.id,48).split('-');
  check(id&&ids.has(id)&&index&&q.id===id+'-'+index&&/^(0|[1-9]\d{0,2})$/.test(index)&&Number(index)<300);
  check(paperKinds.includes(q.kind)&&Number.isInteger(q.points)&&q.points>=1&&q.points<=100);
  const count=q.kind==='choice'||q.kind==='multiple'?4:q.kind==='compare'?2:0;
  check(Array.isArray(q.options)&&q.options.length===count);
  return {id:q.id,kind:q.kind,points:q.points,title:shortText(q.title,640),
    options:q.options.map(s=>shortText(s,80)),key:shortText(q.key,320),
    explanation:shortText(q.explanation,640),reply:shortText(q.reply,2400)};
}
// Both local writes and incoming encrypted archives use the same constraints.
// A submitted draft keeps a timestamp so an older backup cannot revive it.
export function safeCheckpoint(book:StudyCheckpoint & {files:Material[]}):StudyCheckpoint {
  const out:StudyCheckpoint={};
  const stamp=(at:number)=>{
    check(Number.isSafeInteger(at)&&at>0&&at<=Date.now()+300000);
    return at;
  };
  const notes=book.reflections;
  if(notes!==undefined){
    check(notes&&typeof notes==='object'&&!Array.isArray(notes));
    const ids=new Set(book.files.map(f=>f.id));
    const entries=Object.entries(notes);
    check(entries.length<=300*ids.size);
    const clean:Record<string,Reflection>={};
    for(const [key,note] of entries){
      const [id,index]=key.split('-');
      check(id&&index&&key===id+'-'+index&&ids.has(id)&&/^(0|[1-9]\d{0,2})$/.test(index)&&Number(index)<300);
      check(note&&['','understood','question'].includes(note.flag)&&
        typeof note.reason==='string'&&(!note.reason||Object.hasOwn(errorGuides,note.reason)));
      clean[key]={at:stamp(note.at),flag:note.flag,reason:note.reason};
    }
    if(entries.length)out.reflections=clean;
  }
  const d=book.draft;
  if(d!==undefined){
    const at=stamp(d?.at);
    if('removed' in d){check(d.removed===true);out.draft={at,removed:true};}
    else{
      check(Number.isSafeInteger(d.deadline)&&d.deadline>=0&&d.deadline<=at+4*3600000);
      check(Array.isArray(d.questions)&&d.questions.length>0&&d.questions.length<=40);
      const ids=new Set(book.files.map(f=>f.id));
      const questions=d.questions.map(q=>studyQuestion(q,ids));
      check(new Set(questions.map(q=>q.id)).size===questions.length);
      out.draft={at,deadline:d.deadline,questions};
    }
  }
  const p=book.progress;
  if(p!==undefined){
    const at=stamp(p?.at);
    if('removed' in p){check(p.removed===true);out.progress={at,removed:true};}
    else{
      check(book.files.some(f=>f.id===p.file&&f.passages.some(row=>row.ref===p.ref)));
      out.progress={at,file:p.file,ref:p.ref};
    }
  }
  return out;
}
export function mergeCheckpoint(local:StudyCheckpoint,remote:StudyCheckpoint):StudyCheckpoint{
  function latest<T extends {at:number}>(a:T|undefined,b:T|undefined){
    if(a&&b&&a.at===b.at)check(JSON.stringify(a)===JSON.stringify(b));
    return !a||b&&b.at>a.at?b:a;
  }
  const draft=latest(local.draft,remote.draft);
  const progress=latest(local.progress,remote.progress);
  const reflections={...local.reflections};
  for(const [key,note] of Object.entries(remote.reflections||{}))reflections[key]=latest(reflections[key],note)!;
  return {...(draft?{draft}:{}),...(progress?{progress}:{}),...(Object.keys(reflections).length?{reflections}:{})};
}

// Authenticated by desktopChannel.vault. The library is separate from preferences
// and only included in an explicitly selected device archive. Each write uses a revision
// and sends one file or one quiz delta, independent of the size of other courses.
export function courseLibrary(store: ConfigStore, principal: string, req: Change, deviceKey?: string) {
  const purpose = deviceKey ? 'courseVault' : 'courseLibrary';
  const shelf: Shelf = store.desktopRecord(principal, purpose, undefined, deviceKey) || { rev: '', courses: {} };
  const commit = () => {
    shelf.rev = randomUUID();
    if (Buffer.byteLength(JSON.stringify(shelf)) > 12 * 1024 * 1024)
      throw new AppError('input', '本账号课程资料已达到本机 12 MB 上限，请先移除部分资料。');
    store.desktopRecord(principal, purpose, shelf, deviceKey);
    return { rev: shelf.rev, history: [], at: Date.now() };
  };
  if (req.action === 'clear') {
    check(req.confirm === true);
    shelf.courses = {};
    // Retain a fresh revision so stale windows cannot restore a cleared shelf.
    return commit();
  }
  const course = req.course;
  check(typeof course === 'string' && hash.test(course));
  const book = shelf.courses[course] || { files: [], marks: {} };
  if (req.action === 'read') return { rev: shelf.rev, history: [], at: Date.now(), book };
  if (req.rev !== shelf.rev) throw new AppError('input', '另一个窗口已修改资料库，请重新打开。');
  if (req.action === 'add') {
    check(req.add && book.files.length < 24);
    const next = material(req.add);
    check(!book.files.some(f => f.id === next.id));
    book.files.push(next);
  } else if (req.action === 'remove') {
    check(req.remove && book.files.some(f => f.id === req.remove));
    book.files = book.files.filter(f => f.id !== req.remove);
    for (const id of Object.keys(book.marks)) if (id.startsWith(req.remove + '-')) delete book.marks[id];
    if(book.reflections){
      for(const id of Object.keys(book.reflections))if(id.startsWith(req.remove+'-'))delete book.reflections[id];
      if(!Object.keys(book.reflections).length)delete book.reflections;
    }
    if(book.draft&&'questions' in book.draft&&book.draft.questions.some(q=>q.id.startsWith(req.remove+'-')))
      book.draft={at:Math.max(Date.now(),book.draft.at+1),removed:true};
    if(book.progress&&'file' in book.progress&&book.progress.file===req.remove)
      book.progress={at:Math.max(Date.now(),book.progress.at+1),removed:true};
  } else if (req.action === 'grade'||req.action==='checkpoint'){
    if(req.action==='grade')grades(book,req.marks);
    else check(req.draft||req.progress||req.reflections);
    if(req.draft||req.progress||req.reflections){
      check(book.files.length>0);
      const update=safeCheckpoint({...req,files:book.files});
      if(update.draft)check(!book.draft||update.draft.at>book.draft.at);
      if(update.progress)check(!book.progress||update.progress.at>book.progress.at);
      if(update.reflections){
        const keys=Object.keys(update.reflections);
        check(keys.length===1);
        const id=keys[0]!;
        check((book.reflections?.[id]?.at||0)<update.reflections[id]!.at);
        update.reflections={...book.reflections,...update.reflections};
      }
      Object.assign(book,update);
    }
  }
  else throw new AppError('input', '不支持该资料库操作。');
  if (book.files.length) shelf.courses[course] = book;
  else delete shelf.courses[course];
  return commit();
}
