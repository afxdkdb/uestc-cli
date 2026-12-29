import assert from 'node:assert/strict';
import { it } from 'node:test';
import { randomBytes, createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Script,runInNewContext } from 'node:vm';
import { ConfigStore } from '../src/core/config.js';
import { pdfText } from '../src/modules/learning-pdf.js';
import { markStudyCard, officeText, studyCards } from '../src/modules/learning.js';
import { createPaper, examLines, objectiveCorrect, paperKinds, paperTopics, pastFormat,
  chapterScore, weightedChapters, type Card } from '../src/modules/learningStudio.js';
import { courseLibrary, mergeCheckpoint, safeCheckpoint } from '../src/ui/courseLibrary.js';
import { knowledgeView } from '../src/ui/knowledgeView.js';
import { studyPlanner } from '../src/ui/studyPlanner.js';

const source=['线程是进程中的执行单元。','进程是运行中的程序实例。','时间片是一段可用的处理时间。','作业是系统中的任务集合。','系统是互相协作的组件集合。','操作系统的作用是管理软硬件资源。','缓存容量计算示例 17×4=68。','查找算法应在有序数组中返回目标索引。'];
const passages=source.map((text,i)=>({ref:'题 '+i,text}));
const hash=(s:string)=>createHash('sha256').update(s).digest('base64');
const id=hash(source.join('\n'));
const file={id,name:'教材.md',passages};
const cards:Card[]=studyCards(passages).map((c,i)=>({...c,id:id+'-'+i,chapter:'A',name:file.name}));
const day='2026-03-03';
const sections=paperKinds.map(kind=>({kind,count:1,points:10}));

it('constructs a mixed seven-part paper with no repeated source IDs, and separates answer keys from student copies',()=>{
  const {questions,shortage}=createPaper(cards,sections,{},day,true,0);
  assert.deepEqual(shortage,[]);
  assert.deepEqual(questions.map(q=>q.kind),paperKinds);
  assert.equal(new Set(questions.map(q=>q.id)).size,7);
  for(const q of questions){
    assert.equal(objectiveCorrect(q),['short','code'].includes(q.kind)?null:false);
    q.reply=q.kind==='calculate'?'68.0':q.kind==='multiple'?q.key.split('').reverse().join(''):q.key;
    assert.equal(objectiveCorrect(q),['short','code'].includes(q.kind)?null:true);
  }
  const meta=()=>file.name;
  const plain=examLines('试卷',questions,meta,'paper').join('\n');
  assert.doesNotMatch(plain,/答案与解析|评分参考|出处 ·/);
  assert.match(plain,/70 分/);
  assert.match(examLines('试卷',questions,meta,'key').join('\n'),/出处 · 教材/);
  assert.equal(createPaper(cards,[{kind:'code',count:10,points:8}],{},day,true,0).shortage.length,1);
  assert.throws(()=>createPaper(cards,[{kind:'blank',count:41,points:1}],{},day,true,0));
});

it('maps source phrases to distinct exam names, only accepts explicit scores, and allocates extra sessions to weak chapters',()=>{
  const test={name:'真题1',passages:[{ref:'卷首',text:'一、单项选择题（共 10 小题，每小题 2 分）\n二、计算题（每题 8 分）\n进程与线程，进程与线程'}]};
  assert.deepEqual(pastFormat(test),[{kind:'choice',count:10,points:2}]);
  assert.deepEqual([...(paperTopics([test,{...test,name:'试卷2'},file],cards).get('进程')||[])],['真题1','试卷2']);
  assert.equal(chapterScore(cards,{},day).value,null);
  const correct=markStudyCard(markStudyCard(undefined,'a','a',day),'a','a',day);
  const grades=Object.fromEntries(cards.map(c=>[c.id,correct]));
  assert.equal(chapterScore(cards,grades,day).value,100);
  assert.ok(chapterScore(cards,grades,'2026-04-03').value!<100);
  const names=weightedChapters([{name:'A',value:98,count:12,wrong:0},{name:'B',value:56,count:8,wrong:1}],8);
  assert.equal(names.length,8);
  assert.ok(names.filter(x=>x==='B').length>4);
});

it('preserves an encrypted attempt across restart and drops stale drafts after grading or removal',()=>{
  const root=mkdtempSync(join(tmpdir(),'learning223-'));
  try{
    const key=randomBytes(32).toString('hex');
    const course=hash('course');
    const write=(change:Parameters<typeof courseLibrary>[2])=>courseLibrary(new ConfigStore(root),'demo',{course,...change},key);
    const rev=write({action:'add',rev:'',add:file}).rev;
    const {questions}=createPaper(cards,sections,{},day,true,0);
    questions[0]!.reply='answer-never-cleartext-223';
    const progress={at:Date.now(),file:id,ref:passages[0]!.ref};
    const draft={at:Date.now(),deadline:Date.now()+10000,questions};
    const saved=write({rev,action:'checkpoint',draft,progress});
    const state=write({action:'read'});
    assert.ok('book' in state);
    assert.deepEqual(state.book.draft,draft);
    assert.deepEqual(state.book.progress,progress);
    assert.ok(readdirSync(root).every(f=>!readFileSync(join(root,f),'utf8').includes('answer-never-cleartext-223')));
    assert.throws(()=>write({rev,action:'checkpoint',draft}));
    assert.throws(()=>safeCheckpoint({files:[file],progress:{...progress,ref:'其他'}}));
    assert.throws(()=>safeCheckpoint({files:[file],draft:{...draft,questions:[...questions,questions[0]!]}}));
    assert.throws(()=>mergeCheckpoint({draft},{draft:{...draft,deadline:0}}));
    const removed={at:draft.at+1,removed:true as const};
    const marked=write({action:'grade',rev:saved.rev,marks:{[questions[0]!.id]:markStudyCard(undefined,'a','b',day)},draft:removed});
    assert.deepEqual(mergeCheckpoint({draft:removed},{draft}),{draft:removed});
    const next=write({action:'read'});
    assert.ok('book'in next);assert.deepEqual(next.book.draft,removed);
    write({action:'remove',rev:marked.rev,remove:id});
    const empty=write({action:'read'});
    assert.ok('book'in empty);assert.deepEqual(empty.book,{marks:{},files:[]});
  }finally{rmSync(root,{recursive:true,force:true});}
});

it('keeps JPEG scan OCR local to the matching page and renders Office math operators',async()=>{
  const data=Buffer.concat([Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n'+
  '2 0 obj << /Type /Pages /Kids [3 0 R] >> endobj\n'+
  '3 0 obj << /Type /Page /Resources << /XObject << /I 4 0 R >> >> >> endobj\n'+
  '4 0 obj << /Type /XObject /Subtype /Image /Width 480 /Height 720 /Filter /DCTDecode /Length 4 >> stream\n'),
  Buffer.from([255,216,255,217]),Buffer.from('\nendstream endobj\n%%EOF')]);
  const expand=async(b:Uint8Array)=>b;
  assert.deepEqual(await pdfText(data,expand),[]);
  assert.deepEqual(await pdfText(data,expand,async image=>{
    assert.equal(image.byteLength,4);
    return '示例';
  }),[{ref:'第 1 / 1 页 · 识别',text:'示例'}]);
  assert.equal(officeText('<w:p><m:rad><m:t>x</m:t></m:rad></w:p>',false)[0],'√(x)');
});

it('parses embedded knowledge controls and measures focus with month boundaries',()=>{
  assert.doesNotThrow(()=>new Script(knowledgeView));
  const fn=runInNewContext(studyPlanner+'\nfocusTotals',{panels:{},dayShift:(d:string,n:number)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10)});
  const stats=fn({'2026-02-26':25,'2026-03-01':50,'2026-03-03':25,'2026-03-04':300},day);
  assert.equal(stats.month,75);assert.equal(stats.current,100);assert.equal(stats.today,25);
});
