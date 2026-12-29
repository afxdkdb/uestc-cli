import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'node:test';
import { Script, runInNewContext } from 'node:vm';
import { ConfigStore } from '../src/core/config.js';
import { markStudyCard, studyCards } from '../src/modules/learning.js';
import { coverage, createPaper, objectiveCorrect, paperComparison, paperTemplates, prerequisiteCards, reviewRoute,
  scoringSteps, studyRequest, type Card, type Reflection } from '../src/modules/learningStudio.js';
import { reviewChapters } from '../src/modules/reviewStudio.js';
import { courseLibrary, material, mergeCheckpoint, safeCheckpoint } from '../src/ui/courseLibrary.js';
import { knowledgeView } from '../src/ui/knowledgeView.js';
import { studyPlanner } from '../src/ui/studyPlanner.js';

const hash=(text:string)=>createHash('sha256').update(text).digest('base64');
const passages=[
  {ref:'幻灯片 1',text:'操作系统\n进程是运行中的程序实例。'},
  {ref:'幻灯片 2',text:'操作系统\n线程是进程中的一个执行单元。'},
  {ref:'幻灯片 4',text:'存储结构\n缓存容量示例 17×4=68。'},
];
const id=hash(passages.map(p=>p.text).join('\n'));
const file={name:'A.pptx',id,passages,missingSlides:[3]};
const cards:Card[]=studyCards(passages).map((c,i)=>({...c,id:id+'-'+i,name:file.name,chapter:String(i)}));
const day='2026-07-07';
const note:Reflection={at:Date.now(),flag:'question',reason:'concept'};
const key=cards[1]!.id;

it('recognizes a bounded study preview and refuses ambiguous courses or impossible durations',()=>{
  const names=['编译','编译原理','数据结构'];
  const q='七天后考编译原理、每天三小时';
  assert.deepEqual(studyRequest(q,names),{days:7,minutes:180,index:1});
  assert.deepEqual(studyRequest('１２天后考数据结构，每日九十分钟',names),{days:12,minutes:90,index:2});
  assert.deepEqual(studyRequest('十天后考试，每天两小时',names),{days:10,minutes:120,index:-1});
  assert.equal(studyRequest(q,[...names,'编译原理']),null);
  for(const bad of ['九小时','十分钟','0分钟'])assert.equal(studyRequest(q.replace('三小时',bad),names),null);
  assert.equal(studyRequest(q.replace('七天','181天'),names),null);
  assert.equal(studyRequest(q.replace('编译原理','其他课程'),names),null);
  assert.equal(studyRequest(q.replace('编译原理','编译原理和数据结构'),names),null);
});

it('groups slides by title, surfaces sparse or missing pages and links to earlier supporting definitions',()=>{
  const toc=reviewChapters([file]);
  assert.equal(toc.chapters.size,2);
  assert.deepEqual(coverage(material(file)).missing,['幻灯片 3']);
  const pdf=coverage({passages:[{ref:'第 2 / 3 页',text:'例题'}]});
  assert.deepEqual(pdf,{missing:['第 1 页','第 3 页'],sparse:['第 2 / 3 页']});
  assert.deepEqual(prerequisiteCards(cards[1]!,cards),[cards[0]]);
  assert.deepEqual(prerequisiteCards(cards[0]!,cards),[]);
  assert.throws(()=>material({...file,missingSlides:[1.5]}));
});

it('persists encrypted annotations independently of grades, reconciles stale flags and erases the file references',()=>{
  const root=mkdtempSync(join(tmpdir(),'learning224-'));
  try{
    const device=randomBytes(32).toString('hex');
    const send=(change:Parameters<typeof courseLibrary>[2])=>
      courseLibrary(new ConfigStore(root),'demo',{course:hash('term'),...change},device);
    const rev=send({action:'add',rev:'',add:file}).rev;
    const result=send({action:'checkpoint',rev,reflections:{[key]:note}});
    const state=send({action:'read'});
    assert.ok('book' in state);
    assert.deepEqual(state.book.marks,{});
    assert.deepEqual(state.book.reflections,{[key]:note});
    assert.throws(()=>send({action:'checkpoint',rev:result.rev,reflections:{[key]:note}}));
    const cleared:Reflection={at:note.at+1,flag:'',reason:''};
    const local={reflections:{[key]:cleared}};
    assert.deepEqual(mergeCheckpoint(local,state.book),local);
    assert.throws(()=>mergeCheckpoint(local,{reflections:{[key]:{...note,at:cleared.at}}}));
    assert.throws(()=>safeCheckpoint({files:[file],reflections:{[key]:{...note,reason:'constructor'} as unknown as Reflection}}));
    assert.throws(()=>safeCheckpoint({files:[file],reflections:{[hash('other')+'-1']:note}}));
    send({action:'remove',rev:result.rev,remove:id});
    const empty=send({action:'read'});
    assert.ok('book' in empty);
    assert.deepEqual(empty.book,{marks:{},files:[]});
  }finally{rmSync(root,{recursive:true,force:true});}
});

it('uses unresolved questions in scheduling, weak-first quizzes and recall spacing',()=>{
  const marks={},notes={[key]:note};
  const groups=new Map(cards.map(c=>[c.chapter,[c]]));
  const route=reviewRoute(cards.map(c=>({id:c.chapter,value:null,wrong:0})),groups,marks,notes,new Map(),day,8);
  assert.equal(route[0]!.card.id,key);
  const quiz=createPaper(cards,[{kind:'blank',count:1,points:1}],marks,day,true,0,new Map(),false,notes);
  assert.equal(quiz.questions[0]!.id,key);
  const correct=markStudyCard(undefined,'A','A',day);
  assert.ok(markStudyCard(correct,'A','A',day,note).due<markStudyCard(correct,'A','A',day).due);
  assert.equal(markStudyCard(correct,'A','B',day,note).due,day);
});

it('compares known scores only, checks arithmetic variants, and caps partial grading at the question total',()=>{
  const files=['一、计算题（共 5 小题，每题 10 分）','一、简答题（共 4 题，每题 15 分）'].map((text,i)=>({
    name:'试卷'+i,passages:[{text,ref:'卷首'}]}));
  assert.deepEqual(paperComparison(paperTemplates(files))[0]!.values,[{count:5,points:50},null]);
  const result=createPaper(cards,[{kind:'calculate',count:1,points:6}],{},day,false,0,new Map(),true);
  const q=result.questions[0]!;
  const left=Number(/计算 (\d+)/.exec(q.title)![1]);
  assert.notEqual(left,17);
  assert.equal(objectiveCorrect({...q,reply:String(left*4)}),true);
  for(const kind of ['short','code'] as const)for(const total of [1,2,7,10,100]){
    assert.equal(scoringSteps(kind,total).reduce((sum,x)=>sum+x.points,0),total);
  }
});

it('orders unsorted busy times before finding study gaps and enforces a per-day cap',()=>{
  assert.doesNotThrow(()=>new Script(knowledgeView));
  const run=runInNewContext(studyPlanner+'\n({studyBlocks,chooseSessions})',{
    panels:{},prefs:{},nowDay:day,dayShift:()=> '2026-07-08',
    minute:(t:string)=>Number(t.slice(0,2))*60+Number(t.slice(3)),clock:String,
    when:(d:string,t:string)=>Date.parse(d+'T'+t+'Z'),Date:{now:()=>Date.parse(day+'T00:00Z')},
    index:[{date:day,from:'12:00',to:'13:00'},{date:day,from:'09:00',to:'10:00'}],
  });
  const blocks=run.studyBlocks({day,start:'14:00'},['08:00','14:00']);
  assert.deepEqual(JSON.parse(JSON.stringify(blocks)),[
    {date:day,start:480,end:540},{date:day,start:600,end:720},{date:day,start:780,end:810}
  ]);
  assert.equal(run.chooseSessions(blocks,30,10,60).length,2);
});
