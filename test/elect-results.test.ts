import assert from 'node:assert/strict';
import { it } from 'node:test';
import { EamsService, parseEamsElectLogs, type EamsElectLogItem } from '../src/modules/eams.js';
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
  assert.equal(localElectionResults('1', rows, '').items[1]!.status, 'review');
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
  assert.equal(electionResults('21',[entry('A')],null).items[0]!.status,'review');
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

function service(mode = 'normal') {
  let owner = 'fixture-id', writes = 0;
  const pages: string[] = [];
  const response = (body: string, status = 200) => ({body, status, url:'https://example.org/test', headers:new Headers()});
  const auth = {
    getPrincipal: () => owner,
    getCachedSemesters: () => undefined,
    store: { loadAcademicCache: () => ({v:1}), saveAcademicCache: () => {writes++;} },
    cookies: { setManual: () => {} },
    http: {
      get: async () => response('bg.form.addInput(form,"ids","101")'),
      postForm: async (url: string, body: Record<string,string>) => {
        assert.equal(body['semester.id'],'23');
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
