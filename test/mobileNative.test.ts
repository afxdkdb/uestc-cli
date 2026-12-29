import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createHash, randomBytes, webcrypto } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'node:test';
import { runInNewContext } from 'node:vm';
import { createMobileVault } from '../src/ui/mobileVault.js';
import { mobileControls } from '../src/ui/mobileControls.js';

const account = (id: string) => 'uestc-campus-v1-' + createHash('sha256').update(id).digest('base64');
const first = account('first'), second = account('second');
const preference = (op: string) => Buffer.from(JSON.stringify({owner:first,op}));

it('mobile vault is opt-in, device-bound, restart-safe, account scoped and revocable', () => {
  const dir = mkdtempSync(join(tmpdir(), 'campus-mobile-test-'));
  try {
    const device = randomBytes(32).toString('base64');
    const vault = createMobileVault(dir, device);
    const disabled = createMobileVault(dir, undefined);
    assert.equal(disabled.preference(first,preference('status')).available,false);
    assert.throws(() => disabled.preference(first,preference('enable')));
    assert.equal(vault.storage(first),undefined);
    assert.throws(() => vault.preference(second,preference('enable')));
    assert.equal(vault.preference(first,preference('enable')).enabled,true);
    const store = vault.storage(first)!;
    const record = {key:randomBytes(28).toString('hex'),model:'deepseek-flash',id:'test',enabled:true};
    store.save(record);
    const path = join(dir,'mobile-vault');
    const files = readdirSync(path);
    assert.equal(files.length,1);
    const data = readFileSync(join(path,files[0]!), 'utf8');
    assert.ok(!data.includes(record.key) && !data.includes(device) && !data.includes(first));
    assert.equal(vault.storage(second),undefined);
    assert.throws(() => createMobileVault(dir, randomBytes(32).toString('base64')).storage(first));
    assert.deepEqual(createMobileVault(dir,device).storage(first)?.load(),record);
    store.forget();
    assert.equal(store.load(),null);
    store.save(record);
    vault.preference(first,preference('disable'));
    assert.throws(() => store.save(record));
    assert.deepEqual(readdirSync(path),[]);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

it('calendar reconciles the Beijing 30-day window with stable keys and no seats, tasks or credentials', async () => {
  const plan = runInNewContext(mobileControls + '\nphoneCalendar', {
    when:(day:string,time:string) => Date.parse(day+'T'+time+':00+08:00'), crypto:webcrypto, TextEncoder,
  });
  const now = Date.parse('2026-12-28T00:01:00+08:00');
  const event = {kind:'考试',date:'2026-12-28',from:'08:00',to:'10:00',name:'模拟考试',place:'教室 座位 22',teacher:'姓名'};
  const items = [event,event,{...event,date:'2027-01-27'},{...event,id:'task',name:'私人日程'},
    {...event,date:'2026-12-27'},{...event,from:'13:00',to:'15:00'},{...event,to:undefined}];
  const data = await plan(items,first,false,now);
  assert.equal(data.start,now-60000);
  assert.equal(data.events.length,2);
  assert.notEqual(data.events[0].key,data.events[1].key);
  assert.equal(data.events[0].place,'教室');
  const moved = await plan([{...event,place:'另一间',from:'09:00'}],first,false,now);
  assert.equal(moved.events[0].key,data.events[0].key);
  assert.equal(moved.account,data.account);
  assert.equal((await plan(items,first,true,now)).events.length,0);
  assert.notEqual((await plan(items,second,true,now)).account,data.account);
  assert.doesNotMatch(JSON.stringify(data),/座位|私人日程|姓名|uestc-campus-v1/);
});

it('native launch requests can only open the six predefined campus views', () => {
  const calls:string[] = [];
  const context = {state:{brief:null as object|null}, panels:{plan:true,revision:true,room:true,degree:true,knowledge:true,todos:true,other:true},
    open:(key:string)=>calls.push(key)};
  const commands = runInNewContext(mobileControls+'\n({ mobileReply, resume:()=>phoneLaunch(mobileShortcut) })',context);
  commands.mobileReply('route:plan');
  assert.deepEqual(calls,[]);
  context.state.brief = {};
  commands.resume();
  commands.mobileReply('route:revision');
  commands.mobileReply('route:other');
  commands.mobileReply('route:room');
  for(const key of ['degree','knowledge','todos'])commands.mobileReply('route:'+key);
  assert.deepEqual(calls,['plan','revision','room','degree','knowledge','todos']);
});

it('compares only overlapping days and pauses before partial exam or class losses',()=>{
  const loss=runInNewContext(mobileControls+'\ncalendarLoss',{});
  const before={start:1,end:31,counts:{1:[3,1],2:[4,6]}};
  const after=(classes:number,exams:number)=>({start:2,end:32,counts:{2:[classes,exams],31:[10,10]}});
  assert.equal(loss(before,after(4,6)),false);
  assert.equal(loss(before,after(4,1)),true);
  assert.equal(loss(before,after(3,6)),true);
  assert.equal(loss(before,after(4,0)),true);
  assert.equal(loss({classes:true,exams:true},after(4,6)),true);
});

it('opt-in calendar mirror coalesces changes, rejects missing exam data and does not cross accounts',async()=>{
  const config={on:false,review:false};
  const event={kind:'考试',date:'2026-12-28',from:'08:00',to:'09:30',name:'试课'};
  let agenda=[event,{...event,kind:'课程',from:'10:00',to:'11:00'}];
  let trigger:(()=>Promise<void>)|undefined;
  let commands=0;
  const context={owner:first,mobileGeneration:1,mobilePort:{},state:{health:'active'},stamps:{schedule:1,exams:1},
    document:{hidden:false},layout:{private:false},crypto:webcrypto,TextEncoder,notifyUI:()=>{},
    read:()=>config,store:(_key:string,next:object)=>Object.assign(config,next),
    setTimeout:(callback:()=>Promise<void>)=>{trigger=callback;},clearTimeout:()=>{trigger=undefined;},
    phoneAgenda:()=>agenda,when:(day:string,t:string)=>Date.parse(day+'T'+t+':00+08:00'),post:()=>{commands++;return true;}};
  const schedule=runInNewContext(mobileControls+"\nDate.now=()=>Date.parse('2026-12-28T00:01+08:00');phoneCommand=post;scheduleCalendarMirror",context);
  const run=async()=>{schedule();await trigger?.();};
  await run();assert.equal(commands,0);
  config.on=true;
  await run();await run();assert.equal(commands,1);
  agenda=[agenda[1]!];await run();assert.equal(commands,1);assert.ok(config.review);
  agenda.push({...event,name:'调整'});context.layout.private=true;
  await run();assert.equal(commands,1);
  context.layout.private=false;schedule();context.owner=second;await trigger?.();assert.equal(commands,1);
  context.owner=first;await run();assert.equal(commands,2);
});
