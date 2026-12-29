import { createHash, randomUUID } from 'node:crypto';
import type { AcademicCacheStore, ConfigStore } from '../core/config.js';
import { AppError } from '../core/errors.js';
import { parseIsoDate } from '../core/ics.js';
import { examDay } from '../modules/examData.js';
import { material, safeCheckpoint, mergeCheckpoint, type StudyCheckpoint } from './courseLibrary.js';
import { pickCourses, pickExams } from './academicSnapshot.js';
import type { StudyMark } from '../modules/learning.js';

type Schedule = NonNullable<AcademicCacheStore['schedule']>;
type Exams = NonNullable<AcademicCacheStore['exams']>;
type Grade = {term:string; at:number; rows:string[][]};
type Book = StudyCheckpoint & {files:ReturnType<typeof material>[]; marks:Record<string,StudyMark>};
type Library = Record<string,Book>;
type Records = { schedules?:Schedule[]; papers?:Exams[]; grades?:Grade[]; library?:Library };
type Term = {id:string; label:string};
type Store = Pick<ConfigStore,'loadAcademicCache'|'saveAcademicCache'|'desktopRecord'>;
const fingerprint = (s:string) => createHash('sha256').update(s).digest('base64');
const compare = (a:string,b:string)=>a===b?0:a<b?-1:1;
const equal = (a:unknown,b:unknown) => JSON.stringify(a)===JSON.stringify(b);

function check(ok:unknown):asserts ok {
  if (!ok) throw new AppError('input','资料不完整、版本已变化或两端记录冲突。请重新核对同步范围与数据。');
}
function stamp(n:number) {
  check(Number.isSafeInteger(n) && n>0 && n<=Date.now()+300000);
  return n;
}
function label(value:string) {
  const m=/^(20\d\d)-(20\d\d)-[12]$/.exec(value);
  return !!m && Number(m[2])===Number(m[1])+1;
}
function gradeRow(g: Grade):Grade {
  check(typeof g?.term==='string' && g.term && g.term.length<=60 &&
    Array.isArray(g.rows) && g.rows.length && g.rows.length<=500);
  return {term:g.term,at:stamp(g.at),rows:g.rows.map(row=>{
    check(Array.isArray(row) && row.length===4 && row.every(s=>typeof s==='string' && s.length<=150));
    return row.slice();
  })};
}
function safeBook(book:Book):Book {
  check(Array.isArray(book?.files) && book.files.length && book.files.length<=24 &&
    book.marks && !Array.isArray(book.marks) && typeof book.marks==='object');
  const files=book.files.map(material);
  const ids=new Set(files.map(f=>f.id));
  check(ids.size===files.length);
  const marks:Book['marks']={};
  for (const [key,m] of Object.entries(book.marks)) {
    const [id,index]=key.split('-');
    check(id && ids.has(id) && index && key===id+'-'+index && /^(0|[1-9]\d{0,2})$/.test(index) &&
      Number(index)<300 && typeof m?.due==='string' && typeof m.last==='boolean' &&
      [m.attempts,m.wrong,m.streak].every(n=>Number.isSafeInteger(n) && n>=0) && m.attempts>=m.streak+m.wrong);
    parseIsoDate(m.due);
    marks[key]={due:m.due,attempts:m.attempts,wrong:m.wrong,streak:m.streak,last:m.last};
  }
  return {files:files.sort((a,b)=>compare(a.id,b.id)),marks:Object.fromEntries(Object.entries(marks).sort(([a],[b])=>compare(a,b))),...safeCheckpoint(book)};
}
function libraryEntries(shelf:Library) {
  check(shelf && typeof shelf==='object' && !Array.isArray(shelf));
  const out:Library={};
  for(const id of Object.keys(shelf).sort()){
    check(/^[A-Za-z0-9+/]{43}=$/.test(id));
    out[id]=safeBook(shelf[id]!);
  }
  return out;
}
function combineBooks(current:Library, other:Library) {
  const out=structuredClone(current);
  for(const [id,remote] of Object.entries(other)){
    const book=out[id]??={files:[],marks:{}};
    for(const file of remote.files)if(!book.files.some(f=>f.id===file.id))book.files.push(file);
    Object.assign(book,mergeCheckpoint(book,remote));
    for(const [key,mark] of Object.entries(remote.marks)){
      const local=book.marks[key];
      if(!local || local.attempts<mark.attempts)book.marks[key]=mark;
      else if(local.attempts===mark.attempts)check(equal(mark,local));
    }
  }
  return libraryEntries(out);
}

const scheduleId=(r:Schedule)=>r.semesterId;
const paperId=(r:Exams)=>r.semesterId+'/'+r.examType;
function latest<T>(rows:T[],id:(r:T)=>string,time:(r:T)=>number,limit:number) {
  const byId=new Map<string,T>();
  for(const row of rows) {
    const prev=byId.get(id(row));
    if(!prev || time(row)>time(prev))byId.set(id(row),row);
    else if(time(row)===time(prev))check(equal(row,prev));
  }
  check(byId.size<=limit);
  return [...byId].sort(([a],[b])=>compare(a,b)).map(([,r])=>r);
}

// Only explicitly selected data is read. The account hashes, revision and
// device key used for local access never form part of the exported records.
export function deviceArchive(store:Store,principal:string,body:Buffer,known:Term[],native:boolean,deviceKey?:string) {
  let req;
  try {
    req=JSON.parse(body.toString(),(k,v)=>{
      if(['__proto__','constructor','prototype'].includes(k))throw Error();
      return v;
    });
  }catch{throw new AppError('input','迁移数据格式无效。');}
  if(!principal || req?.owner!=='uestc-campus-v1-'+fingerprint(principal))
    throw new AppError('security','账号已切换，请重新打开同步中心。');
  const {scope,op}=req;
  check(scope && Object.keys(scope).every(k=>['tables','grades','library'].includes(k) && typeof scope[k]==='boolean') &&
    (scope.tables || scope.grades || scope.library) && ['read','preview','merge'].includes(op));
  const cache:AcademicCacheStore=scope.tables?store.loadAcademicCache():{v:1};
  if (scope.tables && (cache.principal!==principal && (cache.principal || cache.schedule || cache.exams ||
      cache.schedules?.length || cache.papers?.length))) throw new AppError('security','本机课表账号不符，请先核对。');
  const schedules=[...(cache.schedule?[cache.schedule]:[]),...cache.schedules??[]];
  const papers=[...(cache.exams?[cache.exams]:[]),...cache.papers??[]];
  const labels=new Map<string,string>(),ids=new Map<string,string>();
  for(const {id,label:term} of [...known,...schedules.map(t=>({id:t.semesterId,label:t.semesterLabel}))]){
    if(!term || !label(term) || !/^\d{1,10}$/.test(id))continue;
    check(!labels.has(id) || labels.get(id)===term);
    labels.set(id,term);
    ids.set(term,id);
  }
  function termKey(id:string,term?:string){
    check(typeof id==='string' && (label(id) || /^\d{1,10}$/.test(id)));
    const resolved=labels.get(id) || id;
    if(term!==undefined)check(term===resolved);
    return resolved;
  }
  function project(src:Records):Records {
    const records:Records={};
    if(scope.tables){
      check(Array.isArray(src?.schedules) && Array.isArray(src.papers));
      records.schedules=latest(src.schedules.map(s=>({
        semesterId:termKey(s?.semesterId,s?.semesterLabel),syncedAt:stamp(s.syncedAt),courses:pickCourses(s,53),
      })),scheduleId,s=>s.syncedAt,60);
      records.papers=latest(src.papers.map(e=>{
        check(['all','1','2','3','4'].includes(e?.examType));
        return {semesterId:termKey(e.semesterId),examType:e.examType,syncedAt:stamp(e.syncedAt),exams:pickExams(e)};
      }),paperId,e=>e.syncedAt,240);
    }
    if(scope.grades){
      check(Array.isArray(src?.grades));
      records.grades=latest(src.grades.map(gradeRow),g=>g.term,g=>g.at,60);
    }
    if(scope.library)records.library=libraryEntries(src?.library!);
    return records;
  }
  const purpose=native?'courseVault':'courseLibrary';
  if(scope.library && native && !deviceKey)throw new AppError('config','请先启用本机课程资料保护。');
  const shelf=scope.library?store.desktopRecord(principal,purpose,undefined,deviceKey)??{rev:'',courses:{}}:null;
  const grades:Grade[]=scope.grades?store.desktopRecord(principal,'history')??[]:[];
  const local=project({schedules:schedules.filter(r=>r.courses.length),papers:papers.filter(r=>r.exams.length),grades,library:shelf?.courses});
  const checkSize=(data:Records)=>{
    if(Buffer.byteLength(JSON.stringify(data))>20*1024*1024)throw new AppError('input','迁移档案超过 20 MiB，请减少勾选范围。');
  };
  checkSize(local);
  const revision=fingerprint(JSON.stringify([local,shelf?.rev,scope.tables?[schedules,papers]:null]));
  if(op==='read')return {records:local,revision};
  check(req.revision===revision && req.records && typeof req.records==='object');
  const incoming=project({...{schedules:[],papers:[],grades:[],library:{}},...req.records});
  const next=project({
    schedules:[...local.schedules??[],...incoming.schedules??[]],
    papers:[...local.papers??[],...incoming.papers??[]],
    grades:[...local.grades??[],...incoming.grades??[]],
    ...(scope.library?{library:combineBooks(local.library!,incoming.library!)}:{}),
  });
  checkSize(next);
  if(scope.library && Buffer.byteLength(JSON.stringify({rev:'x'.repeat(36),courses:next.library}))>12*1024*1024)
    throw new AppError('input','合并后将超过本机课程资料 12 MiB 上限，请先整理资料。');
  // Rebind a term to the destination's ID, without changing the local calendar,
  // sync preferences or the selected term. Never prune an unselected record.
  const updated={...cache,principal};
  const tableWrites=!equal(next.schedules,local.schedules) || !equal(next.papers,local.papers);
  if(tableWrites){
    const courses=(cache.schedules??[]).slice();
    const tests=(cache.papers??[]).slice();
    for(const row of next.schedules!){
      if(local.schedules!.some(t=>equal(row,t)))continue;
      const term=row.semesterId;
      const entry={...row,imported:true,semesterId:ids.get(term) || term,...(label(term)?{semesterLabel:term}:{})};
      const same=(t:Schedule)=>termKey(t.semesterId)===term;
      const prev=schedules.filter(same);
      check(prev.every(t=>t.syncedAt<entry.syncedAt));
      if(cache.schedule && same(cache.schedule))updated.schedule=entry;
      else {
        const i=courses.findIndex(same);
        if(i<0)courses.unshift(entry);
        else courses[i]=entry;
      }
    }
    for(const row of next.papers!){
      if(local.papers!.some(t=>equal(row,t)))continue;
      const entry={...row,imported:true,semesterId:ids.get(row.semesterId) || row.semesterId};
      const same=(t:Exams)=>termKey(t.semesterId)===row.semesterId && row.examType===t.examType;
      check(papers.filter(same).every(t=>t.syncedAt<entry.syncedAt));
      for(const exam of entry.exams){
        if(!examDay(exam.date))check(/待定|未安排/.test(exam.date));
        if(entry.examType!=='all')check(String(exam.examType)===entry.examType);
      }
      if(cache.exams && same(cache.exams))updated.exams=entry;
      else {
        const i=tests.findIndex(same);
        if(i<0)tests.unshift(entry);
        else tests[i]=entry;
      }
    }
    updated.schedules=courses;
    updated.papers=tests.sort((a,b)=>Number(b.examType==='all')-Number(a.examType==='all'));
  }
  if(op==='preview')return {records:next,revision};
  let wroteGrades=false, wroteBooks=false;
  try{
    if(scope.grades && !equal(next.grades,local.grades)){
      store.desktopRecord(principal,'history',next.grades!.slice().sort((a,b)=>a.at-b.at));
      wroteGrades=true;
    }
    if(scope.library && !equal(next.library,local.library)){
      store.desktopRecord(principal,purpose,{rev:randomUUID(),courses:next.library},deviceKey);
      wroteBooks=true;
    }
    if(tableWrites)store.saveAcademicCache(updated);
  }catch(e){
    if(wroteBooks)store.desktopRecord(principal,purpose,shelf,deviceKey);
    if(wroteGrades)store.desktopRecord(principal,'history',grades);
    throw e;
  }
  return {merged:true,changedTables:tableWrites};
}
