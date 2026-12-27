import { it } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readAssistantEvents } from '../src/ui/assistant.js';
import { checkedEnvelope, davTarget, permittedAddress } from '../src/ui/webdav.js';
import { campusPlus } from '../src/ui/campusPlus.js';
import { todoCenter } from '../src/ui/todoCenter.js';

it('sync accepts a dedicated public HTTPS folder and projects the encrypted envelope only', () => {
  assert.equal(davTarget('https://dav.example.com/plan').href,'https://dav.example.com/plan/campus-sync-v1.json');
  for(const address of ['http://dav.example.com','https://127.0.0.1/','https://[::1]/',
    'https://name:pass@dav.example.org/','https://foo.internal/','https://dav.example.org/#pass',
    'file:///tmp','https://dav.example.org:444/']) assert.throws(()=>davTarget(address));
  for(const ip of ['127.0.0.1','10.0.0.1','169.254.1.1','::1','224.1.1.1','192.168.1.100','172.20.0.1','100.68.0.1'])
    assert.equal(permittedAddress(ip),false);
  assert.equal(permittedAddress('1.1.1.1'),true);
  const record={version:1,salt:'a'.repeat(24),iv:'b'.repeat(16),body:'c'.repeat(64)};
  assert.deepEqual(checkedEnvelope(JSON.stringify({...record,unrelated:true})),record);
  assert.throws(()=>checkedEnvelope('{"tasks":[]}'));
});

it('incremental answers handle UTF-8 split over events, redact provider key and reject incomplete output', async () => {
  const fake='not-a-real-key';
  const pieces=['课程计划','not-a-','real-key','已就绪'];
  const wire=pieces.map(content=>'data: '+JSON.stringify({choices:[{delta:{content}}]})+'\r\n\r\n').join('');
  const data=new TextEncoder().encode(wire+'data: [DONE]\n\n');
  const streamed=new Response(new ReadableStream({
    start(c){for(let i=0;i<data.length;i+=3)c.enqueue(data.slice(i,i+3));c.close();}
  }));
  const sent:string[]=[];
  const answer=await readAssistantEvents(streamed,fake,s=>sent.push(s));
  assert.ok(sent.length>0);
  assert.ok(sent.every(s=>!s.includes('not-a-')));
  assert.equal(answer,'课程计划[已隐藏]已就绪');
  await assert.rejects(readAssistantEvents(new Response(wire),fake,()=>{}));
});

it('filters shared slots by every participant, without revealing class names', () => {
  const find=runInNewContext('('+campusPlus.slice(campusPlus.indexOf('function sharedSlots'),campusPlus.indexOf('panels.availability'))+')',
    {examDate:(s:string)=>s==='2026-09-09'});
  const mine=[{date:'2026-09-09',from:'08:00',to:'10:00'},{date:'2026-09-09',from:'14:00',to:'15:30'}];
  const selected=find(mine,['CD1:2026-09-09:0800-1000,1400-1600','CD1:2026-09-09:1400-1530']);
  assert.equal(selected.length,1);
  assert.equal(selected[0],mine[1]);
  assert.throws(()=>find(mine,['CD1:2026-09-09:1234-2960']));
});
it('homework becomes overdue at its deadline even while an ordinary event is still in progress',()=>{
  const group=runInNewContext('('+todoCenter.slice(todoCenter.indexOf('function dueGroup'),todoCenter.indexOf('function todoRows'))+')',
    {nowDay:'2026-09-09',nowTime:'18:00'});
  const t={date:'2026-09-09',from:'18:00',to:'19:00',kind:'作业'};
  assert.equal(group(t),'已逾期');
  assert.equal(group({...t,kind:'实验'}),'今天');
  assert.equal(group({...t,done:true}),'已完成');
});
