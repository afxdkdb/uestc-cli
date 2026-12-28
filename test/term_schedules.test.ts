import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { AcademicCacheStore } from '../src/core/config.js';
import type { UiServerDeps } from '../src/ui/server.js';
import { currentAcademic } from '../src/modules/terms.js';
import { scheduleLibrary, saveScheduleTerm } from '../src/ui/termSchedules.js';

const current = { academicYear: '2026-2027', semester: '第1学期' };
const terms = [{ id:'102', label:'2026-2027-1' }, { id:'101', label:'2025-2026-2' }];
const course = {
  courseId: 'data', courseName: '数据结构', weeks: [2], weeksText: '2',
  teacher: '示例教师', room: '示例教室', slots: [{ dayOfWeek:1, startSection:1, endSection:2 }],
};
function fixture() {
  let cache: AcademicCacheStore = { v:1, principal:'example' };
  let user = 'example', calls = 0;
  const reply = { courses:[course], semesterId:'101', syncedAt:123, fromCache:false };
  const deps = {
    auth:{
      getPrincipal:()=>user, getCachedSemesters:()=>({items:terms}),
      store:{loadAcademicCache:()=>({...cache}),saveAcademicCache:(data:AcademicCacheStore)=>{cache=data;}},
    },
    eams:{getSchedule:async (options:object)=>{
      calls++;
      assert.deepEqual(options,{semesterId:'101', preview:true, refresh:true});
      return reply;
    }},
    life:{getCalendar:()=>({currentTerm:current})},
  } as unknown as UiServerDeps;
  return { deps, reply, cache:()=>cache, calls:()=>calls, switchUser:()=>{user='other';} };
}

it('saves historical schedules as archives without activating them or losing current records', async()=>{
  const f = fixture();
  await saveScheduleTerm(f.deps,'101');
  assert.equal(f.cache().schedule,undefined);
  assert.equal(f.cache().schedules?.[0]?.semesterLabel,'2025-2026-2');
  assert.equal(currentAcademic(f.cache(),current,terms).schedule,undefined);
  const live = {semesterId:'102',semesterLabel:'2026-2027-1',syncedAt:987,courses:[course]};
  const exams = {semesterId:'102',syncedAt:988,examType:'all',exams:[]};
  f.cache().schedule=live;
  f.cache().exams=exams;
  await saveScheduleTerm(f.deps,'101');
  assert.equal(f.cache().schedules?.length,1);
  assert.equal(f.cache().schedule,live);
  assert.equal(f.cache().exams,exams);
  const library=scheduleLibrary(f.cache(),terms);
  assert.deepEqual(library.map(t=>t.id),['102','101']);
  assert.deepEqual(library.map(t=>t.syncedAt),[987,123]);
});

it('deduplicates local labels and numeric semester IDs, including offline',()=>{
  const s={semesterId:'2026-2027-1',courses:[course],syncedAt:90};
  const cache:AcademicCacheStore={v:1,schedule:s,schedules:[{...s,semesterId:'102',semesterLabel:s.semesterId,syncedAt:89}]};
  assert.equal(scheduleLibrary(cache).length,1);
  const entries=scheduleLibrary(cache,terms);
  assert.equal(entries.length,2);
  assert.equal(entries[0]?.id,'102');
  assert.equal(entries[0]?.syncedAt,90);
  assert.equal(entries[1]?.courses,undefined);
});

it('does not save unknown, empty, mismatched or cross-account semester reads', async()=>{
  const f=fixture(), before=f.cache();
  await assert.rejects(saveScheduleTerm(f.deps,'999'),/学期/);
  assert.equal(f.calls(),0);
  f.reply.semesterId='102';
  await assert.rejects(saveScheduleTerm(f.deps,'101'),/学期/);
  f.reply.semesterId='101';
  f.reply.courses=[];
  assert.equal((await saveScheduleTerm(f.deps,'101')).count,0);
  f.reply.courses=[course];
  const pending=saveScheduleTerm(f.deps,'101');
  f.switchUser();
  await assert.rejects(pending,/切换/);
  assert.equal(f.cache(),before);
});

it('uses the latest all-type exam archive for its own semester only',()=>{
  const paper={semesterId:'101',syncedAt:51,examType:'all',exams:[]};
  const entries=scheduleLibrary({v:1,exams:paper,papers:[
    {...paper,syncedAt:58,examType:'final'}, {...paper,syncedAt:55},
    {...paper,semesterId:'39',syncedAt:60},
  ]},terms);
  assert.equal(entries.length,2);
  assert.equal(entries[0]?.paperTime,undefined);
  assert.equal(entries[1]?.paperTime,55);
  assert.deepEqual(entries[1]?.papers,[]);
});
