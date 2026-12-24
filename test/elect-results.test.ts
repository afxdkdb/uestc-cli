import assert from 'node:assert/strict';
import { it } from 'node:test';
import { EamsService, parseEamsElectLogs, type EamsElectLogItem } from '../src/modules/eams.js';
import { reconcileElections } from '../src/modules/elect-schedules.js';
import { electionResults, localElectionResults } from '../src/modules/elect-results.js';

const entry = (courseNo: string, action = '选课', actor: EamsElectLogItem['actor'] = 'self', day = 1): EamsElectLogItem =>
  ({courseNo, courseName: '测试课', action, actor, round: String(day), mode: '', studyType: '',
    operatedAt: '2026-01-0' + day + ' 12:00:00'});
const section = (courseId: string) => ({courseId, courseName: '测试课', teacher:'示例教师', room:'模拟教室'});

it('matches pasted tables locally, ignoring operator IDs, IPs and partial section numbers', () => {
  const rows = '课程序号\t课程名称\t操作类别\t操作者账号\tOperator IP\t选课时间\n' +
    'A.01\t示例课\t退课\tsystem\t192.0.2.1\t2026-01-03 10:00\n' +
    'A.02\t示例课\t选课\towner-id\t192.0.2.2\t2026-01-01 10:00';
  const data = localElectionResults('1', rows, '示例课（A.02）', 'owner-id');
  assert.deepEqual(data.items.map(r => r.status), ['dropped','selected']);
  assert.doesNotMatch(JSON.stringify(data), /owner-id|192\.0\.2/);
  assert.throws(() => localElectionResults('1', rows, 'A.020'), /没有匹配/);
  assert.throws(() => localElectionResults('1', '课程名称', ''), /表头/);
  assert.equal(localElectionResults('1', rows, '').items[1]!.status, 'unavailable');
});

it('uses only the newest decision per section, keeping retakes, withdrawals and conflicts distinct', () => {
  const logs = [entry('A.01'), entry('A.02', '退课', 'system', 2), entry('A.02'),
    entry('B', '退课'), entry('C','退课','system'), entry('C','选课','self',2), entry('D','退课','unknown'),
    entry('E','退课','system'), entry('F','退课','system'),entry('F'),entry('G')];
  const result = electionResults('21', logs, [section('a.01'),section('A.01'),section('E'),section('H')]);
  assert.deepEqual(result.items.map(r => r.status),
    ['selected','dropped','withdrawn','pending','review','review','review','pending','selected']);
  assert.equal(result.items[3]!.history[0]!.round,'2');
  assert.equal(result.items[0]!.teachers.length,1);
  assert.equal(electionResults('21',[entry('A')],null).items[0]!.status,'unavailable');
  assert.equal(electionResults('21',[entry('A','退课','system')],[],false).items[0]!.status,'review');
  assert.equal(electionResults('21',[entry('')],[section('')]).items[0]!.status,'review');
  assert.equal(electionResults('21',null,[section('A')]).items[0]!.status,'selected');
});

function page(actor: string, no: string, action: string, paging: string) {
  return '<table><thead><tr><th>课程序号</th><th>课程名称</th><th>操作类别</th><th>操作者账号</th>' +
    '<th>Operator IP</th><th>选课时间</th></tr></thead><tbody><tr><td>' + no + '</td><td>模拟课</td><td>' +
    action + '</td><td>' + actor + '</td><td>192.0.2.2</td><td>2026-01-01 12:30</td></tr></tbody></table>' + paging;
}

it('keeps roles without returning operator accounts or network addresses', () => {
  for (const [actor, role] of [['System','system'],['fixture-id','self'],['other-id','unknown']] as const) {
    const logs = parseEamsElectLogs(page(actor,'A','退课',''),'fixture-id');
    assert.equal(logs[0]?.actor, role);
    assert.doesNotMatch(JSON.stringify(logs), /fixture-id|other-id|192\.0\.2\.2/);
  }
});

it('attributes a shared log once across terms and keeps unresolved records out of term totals', () => {
  const first = {semesterId:'21',label:'2026-2027-1',courses:[section('C.01')]};
  const second = {semesterId:'22',label:'2026-2027-2',courses:[section('C.07'),section('C.07')]};
  const missing = {semesterId:'23',label:'2027-2028-1',courses:null};
  const logs = [entry('Ｃ.０７'),entry('C.02'),entry('D','退课'),{...entry('E'),semester:'2026-2027 1'},
    {...entry('F'),semester:'2027-2028-1'}];
  const terms = [first,second,missing];
  const a = reconcileElections('21',terms,logs,true);
  const b = reconcileElections('22',terms,logs,true);
  assert.equal(a.items.some(r=>r.courseNo==='Ｃ.０７'),false);
  assert.deepEqual(a.otherCourses.map(r=>r.courseNo),['C.07']);
  assert.equal(a.items.find(r=>r.courseNo==='E')?.status,'pending');
  assert.equal(b.items.length,1);
  assert.equal(b.items[0]?.status,'selected');
  assert.equal(b.items[0]?.history.length,1);
  assert.equal(b.schedules[1]?.count,1);
  assert.equal(b.schedules[2]?.read,false);
  assert.deepEqual(a.unassigned,b.unassigned);
  assert.deepEqual(b.unassigned.map(r=>r.status),['unavailable','withdrawn']);
  assert.equal(reconcileElections('23',terms,logs,true).items[0]?.status,'unavailable');
  assert.equal(reconcileElections('21',[first,second],[entry('C.02')],true).unassigned[0]?.status,'pending');
  assert.equal(reconcileElections('21',terms,[entry('C.02')],false).unassigned[0]?.status,'review');
  assert.equal(reconcileElections('21',[first],[entry('C.02')],true,false).unassigned[0]?.status,'unavailable');
});

it('separates reused sections and respects semester columns even on identical section numbers', () => {
  const html = page('demo','A.01','退课','').replace('<tr><th>','<tr><th>学年学期</th><th>')
    .replace('<tr><td>','<tr><td>2026-2027 1</td><td>');
  const logs = parseEamsElectLogs(html,'demo');
  const terms = [1,2].map(n=>({semesterId:String(20+n),label:'2026-2027-'+n,
    courses:[{...section('A.01'),teacher:'教师'+n}]}));
  assert.equal(reconcileElections('21',terms,logs,true).items[0]?.status,'review');
  const result = reconcileElections('22',terms,[...logs,entry('A.01')],true);
  assert.deepEqual(result.items[0]?.teachers,['教师2']);
  assert.equal(result.items[0]?.history.length,0);
  assert.equal(result.unassigned[0]?.status,'review');
});

function service(mode = 'normal') {
  let owner = 'fixture-id', writes = 0;
  const pages: string[] = [];
  const response = (body: string, status = 200) => ({body, status, url:'https://example.org/test', headers:new Headers()});
  const auth = {
    getPrincipal: () => owner,
    getCachedSemesters: () => ({items:(mode==='multi'?['23','24']:['23']).map(id=>({id,label:id}))}),
    store: { loadAcademicCache: () => ({v:1}), saveAcademicCache: () => {writes++;} },
    cookies: { setManual: () => {} },
    http: {
      get: async () => response('bg.form.addInput(form,"ids","101")'),
      postForm: async (url: string, body: Record<string,string>) => {
        if (mode!=='multi') assert.equal(body['semester.id'],'23');
        if (url.includes('stdElectLog')) {
          pages.push(body.pageNo!);
          if (mode === 'denied') return response('denied',403);
          if (mode === 'switch') owner = 'changed';
          if (body.pageNo === '1' || mode === 'repeated')
            return response(page('system','A.01','退课','<script>table.pageInfo(1,1,2)</script>'));
          return response(page(owner,'A.02','选课','2 - 2 of 2'));
        }
        assert.ok(url.endsWith('courseTableForStd!courseTable.action'));
        return response('<script>activity = new TaskActivity("1","模拟","2","模拟课(A.02)","3","A","011");' +
          'index = 0 * unitCount + 1; table0.activities[index][table0.activities[index].length]=activity;</script>');
      },
    },
  };
  const subs = {withReadRetry: (_name:string, fn: () => Promise<unknown>) => fn()};
  type Init = ConstructorParameters<typeof EamsService>;
  const eams = new EamsService(auth as unknown as Init[0],subs as unknown as Init[1]);
  return {eams,pages,writes:()=>writes};
}

it('reads all reported pages and the same live semester without replacing the schedule', async () => {
  const {eams,pages,writes} = service();
  const result = await eams.getElectResults({semesterId:'23'});
  assert.deepEqual(pages,['1','2']);
  assert.equal(result.logsComplete,true);
  assert.equal(result.scheduleRead,true);
  assert.deepEqual(result.items.map(r=>r.status),['dropped','selected']);
  assert.equal(writes(),0);
});

it('stops on a repeated page, account switch, cancellation or access denial', async () => {
  const {eams,pages} = service('repeated');
  const result = await eams.getElectResults({semesterId:'23'});
  assert.deepEqual(pages,['1','2']);
  assert.equal(result.logsComplete,false);
  assert.equal(result.items[0]?.status,'review');
  await assert.rejects(service('switch').eams.getElectResults({semesterId:'23'}),/同一校园账号/);
  await assert.rejects(service('denied').eams.getElectResults({semesterId:'23'}),/403/);
  const cancelled = service();
  await assert.rejects(cancelled.eams.getElectResults({semesterId:'23',signal:AbortSignal.abort()}),{name:'AbortError'});
  assert.equal(cancelled.pages.length,0);
});

it('loads the term catalog before logs, reuses previews on switch and retries missing schedules on refresh', async () => {
  const {eams,writes} = service('multi');
  const reads: string[] = [];
  let first = true;
  eams.getSchedule = async (opts = {}) => {
    assert.equal(opts.preview,true);
    assert.equal(opts.refresh,true);
    const id = opts.semesterId!;
    reads.push(id);
    if (id==='24' && first) throw new Error('unavailable');
    return {semesterId:id, count:0, courses:[],fromCache:false};
  };
  const result = await eams.getElectResults({semesterId:'23'});
  assert.deepEqual(reads,['23','24']);
  assert.equal(result.scheduleRead,false);
  assert.equal(result.unassigned.find(r=>r.courseNo==='A.02')?.status,'unavailable');
  first=false;
  await eams.getElectResults({semesterId:'24',reuseSchedules:true});
  assert.deepEqual(reads,['23','24']);
  await eams.getElectResults({semesterId:'23'});
  assert.deepEqual(reads,['23','24','23','24']);
  assert.equal(writes(),0);
  const abort = new AbortController();
  eams.getSchedule = async () => { abort.abort(); throw new Error('stopped'); };
  await assert.rejects(eams.getElectResults({semesterId:'23',signal:abort.signal}),{name:'AbortError'});
});
