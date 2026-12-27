import { it } from 'node:test';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ConfigStore } from '../src/core/config.js';
import { desktopChannel } from '../src/ui/desktopService.js';
import assert from 'node:assert/strict';
import { deflateRawSync,deflateSync } from 'node:zlib';
import { graduationRoute, type PlanCourse } from '../src/ui/client/degree.js';
import { solveTimetables } from '../src/modules/timetable-solver.js';
import { readLearningFile,studyCards,markStudyCard } from '../src/modules/learning.js';
import { planCourses, type PlannerInput } from '../src/modules/course-planner.js';

const c=(code:string,prerequisite:string,group='必修'):PlanCourse=>({
  code,name:'课程'+code,credits:'3',earnedCredits:'0',passed:'否',prerequisite,group,
});
it('separates earned, in-progress, prior terms and projected prerequisite chains',()=>{
  const courses=[c('A','无'),c('B','A'),c('C','课程B'),c('D','D'),c('E','无','选修'),c('F','')];
  const options={semesters:2,cap:3,start:2,gap:9,mode:'graduate' as const,enrolled:['course:A']};
  const {baseline,result,shifted}=graduationRoute(courses,{...options,drop:'course:A'});
  assert.equal(baseline.short,0);
  assert.equal(result.short,3);
  assert.equal(result.taken.get('course:A'),1);
  assert.equal(result.taken.get('course:B'),2);
  assert.deepEqual(shifted.map(r=>r.course.code).sort(),['A','B','C']);
  assert.match(result.missing.find(r=>r.course.code==='F')!.blocked,/先修/);
  assert.match(result.missing.find(r=>r.course.code==='D')!.blocked,/循环/);
  assert.equal(result.terms[0]!.season,2);
  assert.equal(result.terms[1]!.season,1);
  assert.deepEqual(graduationRoute(courses,{...options,passed:['A']}).result.current,[]);
  assert.throws(()=>graduationRoute(courses,{...options,cap:0}));
});
it('uses positive offering evidence as a preference, prioritizes retakes but never promotes unknown credits',()=>{
  const courses=[c('X','无','选修'),c('Y','无','选修'),{...c('Z','无'),earnedCredits:'',passed:''}];
  const options={semesters:1,cap:3,start:2,gap:3,mode:'balanced' as const,
    history:{'course:Y':['2025-2026-2']}};
  assert.equal(graduationRoute(courses,options).result.taken.get('course:Y'),1);
  const retake=graduationRoute(courses,{...options,failed:['course:X']});
  assert.equal(retake.result.taken.get('course:X'),1);
  assert.equal(retake.result.taken.has('course:Z'),false);
});

const lesson=(id:string,day:number,start:number,platform='A',weeks=[1,3])=>({
  id,platform,name:id.split('.')[0]!,teacher:'甲',credits:2,
  slots:[{day,start,end:start+1,weeks,room:'清水河'}],
});
it('solves jointly conflicting sections with fixed classes, hard preferences and examination guards',()=>{
  const draft:PlannerInput={courses:[lesson('A.1',1,1),lesson('B.1',1,1),lesson('C.1',1,1,'fixed',[2])],
    alternatives:[lesson('A.2',2,3),lesson('B.2',3,3),lesson('A.3',4,1)]};
  const initial=JSON.stringify(draft);
  const result=solveTimetables(draft,[],{preference:'减少早八',dayOff:4});
  assert.ok(result.solutions>1);
  assert.equal(result.outcomes[0]!.changes,2);
  for(const {plan,metrics} of result.outcomes){
    assert.equal(planCourses(plan).conflicts.length,0);
    assert.equal(plan.courses[2]!.platform,'fixed');
    assert.equal(metrics.unknown,0);
    assert.ok(!plan.courses.some(t=>t.id==='A.3'));
  }
  assert.equal(JSON.stringify(draft),initial);
  assert.throws(()=>solveTimetables(draft,[],{preference:'集中上课',skipEarly:true}));
  assert.throws(()=>solveTimetables({...draft,creditLimit:1},[],{preference:'集中上课'}));
  const exam:['2027-01-01T09:00','2027-01-01T10:00']=['2027-01-01T09:00','2027-01-01T10:00'];
  const examPlan={courses:[{...lesson('A.1',1,1),exam},{...lesson('B.1',1,4),exam}]};
  assert.equal(solveTimetables(examPlan,[],{preference:'减少早八'}).solutions,0);
  const alt={...lesson('A.2',2,2),partialSchedule:true};
  assert.equal(solveTimetables(examPlan,[alt],{preference:'减少早八'}).solutions,0);
  assert.equal(solveTimetables(examPlan,[lesson('A.3',2,2)],{preference:'减少早八'}).solutions,1);
});

function office(path:string,xml:string){
  const compressed=deflateRawSync(xml);
  const name=Buffer.from(path);
  const local=Buffer.alloc(30),central=Buffer.alloc(46),end=Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50);central.writeUInt32LE(0x02014b50);end.writeUInt32LE(0x06054b50);
  for(const [b,n] of [[local,0],[central,2]] as const){
    b.writeUInt16LE(8,8+n);b.writeUInt32LE(compressed.length,18+n);
    b.writeUInt32LE(Buffer.byteLength(xml),22+n);b.writeUInt16LE(name.length,26+n);
  }
  end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);
  end.writeUInt32LE(central.length+name.length,12);
  end.writeUInt32LE(local.length+name.length+compressed.length,16);
  return Uint8Array.from(Buffer.concat([local,name,compressed,central,name,end])).buffer;
}
it('reads only slide and paragraph text with references and rejects unsupported input',async()=>{
  const doc=await readLearningFile('notes.docx',office('word/document.xml',
    '<w:p><w:t>进程</w:t><w:t>是正在运行的程序实例</w:t></w:p><w:p><w:t>A &amp; B</w:t></w:p>'));
  assert.deepEqual(doc,[{ref:'段落 1',text:'进程是正在运行的程序实例'},{ref:'段落 2',text:'A & B'}]);
  const slides=await readLearningFile('slides.pptx',office('ppt/slides/slide2.xml',
    '<a:p><a:t>文件系统</a:t><a:t>是管理文件的软件。</a:t></a:p>'));
  assert.equal(slides[0]!.ref,'幻灯片 2');
  await assert.rejects(readLearningFile('bad.docx',new ArrayBuffer(32)));
  await assert.rejects(readLearningFile('file.exe',new ArrayBuffer(32)));
  await assert.rejects(readLearningFile('scan.pdf',new TextEncoder().encode('%PDF-1.5').buffer));
  await assert.rejects(readLearningFile('large.txt',new ArrayBuffer(13*1024*1024)));
});

it('extracts page-linked compressed PDF text with an embedded Chinese ToUnicode map',async()=>{
  const body=deflateSync('BT /F1 12 Tf <00010002> Tj ET');
  const raw=Buffer.concat([Buffer.from('%PDF-1.4\n'+
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n'+
    '2 0 obj << /Type /Pages /Kids [3 0 R 7 0 R] >> endobj\n'+
    '3 0 obj << /Type /Page /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n'+
    '4 0 obj << /Filter /FlateDecode >> stream\n'),body,Buffer.from('\nendstream endobj\n'+
    '5 0 obj << /Type /Font /ToUnicode 6 0 R >> endobj\n'+
    '6 0 obj << >> stream\n2 beginbfchar <0001> <5B66> <0002> <4E60> endbfchar\nendstream endobj\n'+
    '7 0 obj << /Type /Page /Contents 8 0 R >> endobj\n'+
    '8 0 obj << >> stream\nBT /F2 12 Tf (CPU cache) Tj ET\nendstream endobj\n%%EOF')]);
  const result=await readLearningFile('lesson.pdf',Uint8Array.from(raw).buffer);
  assert.deepEqual(result,[{ref:'第 1 / 2 页',text:'学习'},{ref:'第 2 / 2 页',text:'CPU cache'}]);
});
it('keeps the source for each cloze and resets spacing on incorrect answers',async()=>{
  const text='课堂笔记\n进程是正在运行的程序实例。\nCPU 是中央处理器。';
  const rows=await readLearningFile('notes.md',new TextEncoder().encode(text).buffer);
  const cards=studyCards(rows);
  assert.equal(cards[0]!.ref,'行 2');
  assert.equal(cards[0]!.answer,'进程');
  assert.ok(!cards[0]!.prompt.includes('进程'));
  const first=markStudyCard(undefined,'CPU','Ｃｐｕ','2026-12-31');
  assert.equal(first.due,'2027-01-01');
  const second=markStudyCard(first,'CPU',' c p U ','2027-01-01');
  assert.equal(second.due,'2027-01-04');
  const failed=markStudyCard(second,'CPU','GPU','2027-01-04');
  assert.equal(failed.streak,0);
  assert.equal(failed.wrong,1);
  assert.equal(failed.due,'2027-01-04');
});

it('isolates encrypted materials across profiles, device authorizations and preference snapshots', () => {
  const principal = 'demo-user';
  const hash = (text: string) => createHash('sha256').update(text).digest('base64');
  const owner = 'uestc-campus-v1-' + hash(principal);
  const course = hash('term-one');
  const text = '模拟课程文本与复习记录';
  const file = { id: hash(text), name: 'demo.md', passages: [{ text, ref: '行 1' }] };
  const record = (change: object) => Buffer.from(JSON.stringify({ op: 'knowledge', owner, course, ...change }));
  const root = mkdtempSync(join(tmpdir(), 'course-vault-'));
  try {
    const store = new ConfigStore(root);
    const device = randomBytes(32).toString('hex');
    const desktop = (key: string) => {
      const shell = desktopChannel();
      if (key) shell.receive('device ' + key);
      return shell;
    };
    const mac = desktopChannel('web');
    const read = record({ action: 'read' });
    const initial = desktop(device);
    assert.throws(() => desktop('').vault(store, principal, read));
    assert.throws(() => initial.vault(store, 'other', read));
    const add = record({ action: 'add', rev: '', add: file });
    const rev = initial.vault(store, principal, add).rev;
    assert.throws(() => initial.vault(store, principal, add), /另一个窗口/);
    assert.throws(() => desktop(randomBytes(32).toString('hex')).vault(store, principal, read));
    const reopened = desktop(device);
    const inspect = (channel = reopened, term = course) => {
      const result = channel.vault(store, principal, record({ action: 'read', course: term }));
      assert.ok('book' in result);
      return result.book as { files: typeof file[]; marks: Record<string, ReturnType<typeof markStudyCard>> };
    };
    assert.deepEqual(inspect().files, [file]);
    assert.equal(inspect(mac).files.length, 0);
    assert.equal(inspect(reopened, hash('term-two')).files.length, 0);
    const other = mac.vault(store, principal, add);
    assert.ok(other.rev);
    const prefs = reopened.vault(store, principal, Buffer.from(JSON.stringify({ op: 'load', owner })));
    assert.ok(!JSON.stringify(prefs).includes(text));
    assert.ok(readdirSync(root).every(filename => !readFileSync(join(root, filename), 'utf8').includes(text)));
    const marks = { [file.id + '-0']: markStudyCard(undefined, 'abc', 'def', '2026-12-31') };
    const after = reopened.vault(store, principal, record({ action: 'grade', rev, marks }));
    assert.deepEqual(inspect().marks, marks);
    assert.throws(() => reopened.vault(store, principal, record({ action: 'grade', rev: after.rev, marks })));
    const empty = reopened.vault(store, principal, record({ action: 'remove', rev: after.rev, remove: file.id }));
    assert.deepEqual(inspect(), { marks: {}, files: [] });
    const changed = reopened.vault(store, principal, record({ action: 'add', rev: empty.rev, add: file }));
    assert.throws(() => reopened.vault(store, principal, record({ action: 'clear' })));
    reopened.vault(store, principal, record({ action: 'clear', confirm: true }));
    assert.equal(inspect().files.length, 0);
    assert.deepEqual(inspect(mac).files, [file]);
    assert.throws(() => reopened.vault(store, principal, record({ action: 'add', rev: changed.rev, add: file })));
    assert.throws(() => mac.vault(store, principal, record({ action: 'add', rev: other.rev, add: { ...file, id: 'fake' } })));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('does not turn duplicate course names into evidence of passing a different course', () => {
  const lessons = [
    { ...c('A', '无'), name: '同名课', passed: '是' },
    { ...c('B', '无'), name: '同名课' },
    c('C', '同名课'),
    c('D', 'A'),
  ];
  const options = { semesters: 2, cap: 8, start: 1, gap: 9, mode: 'graduate' as const };
  const path = graduationRoute(lessons, options).result;
  assert.equal(path.taken.get('course:B'), 1);
  assert.equal(path.taken.get('course:D'), 1);
  assert.equal(path.taken.get('course:C'), undefined);
  const fixed = graduationRoute(lessons, { ...options, rules: {'course:C': 'B'} }).result;
  assert.equal(fixed.taken.get('course:C'), 2);
});

it('reads compressed PDF page dictionaries and inherited typeface resources', async () => {
  const elements = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Resources << /Font << /F1 4 0 R >> >> >>',
    '<< /Type /Page /Parent 2 0 R /Contents 5 0 R >>',
    '<< /Type /Font /ToUnicode 6 0 R >>',
  ];
  let header = '', body = '';
  elements.forEach((value, i) => {
    header += (i + 1) + ' ' + body.length + ' ';
    body += value + ' ';
  });
  const packed = deflateSync(header + body);
  const pdf = Buffer.concat([
    Buffer.from('%PDF-1.7\n7 0 obj << /Type/ObjStm /N 4 /First ' + header.length +
      ' /Filter /FlateDecode /Length ' + packed.length + ' >> stream\n'),
    packed,
    Buffer.from('\nendstream endobj\n5 0 obj << >> stream\nBT /F1 10 Tf <0001> Tj ET\nendstream endobj\n' +
      '6 0 obj << >> stream\n1 beginbfchar <0001> <4E66> endbfchar\nendstream endobj\n%%EOF'),
  ]);
  const result = await readLearningFile('pages.pdf', Uint8Array.from(pdf).buffer);
  assert.deepEqual(result, [{ref:'第 1 / 1 页', text:'书'}]);
});
