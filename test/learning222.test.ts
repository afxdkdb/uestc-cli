import { Script } from 'node:vm';
import { courseDossier } from '../src/ui/courseDossier.js';
import { degreeRoute } from '../src/ui/degreeRoute.js';
import { academicHub } from '../src/ui/academicHub.js';
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { auditGroups, commuteCheck, estimateFinal, retakeImpact } from '../src/modules/academicTools.js';
import { readLearningFile, officeText, markStudyCard, studyCards } from '../src/modules/learning.js';
import { solveTimetables } from '../src/modules/timetable-solver.js';
import { answerEvidence, reviewChapters, reviewLines, reviewMarkdown, reviewWord, studySummary } from '../src/modules/reviewStudio.js';

const lesson=(name:string,room:string,start:number,day=1,weeks=[1,3])=>({
  id:name+'.01',platform:'A',name,teacher:'甲',credits:2,slots:[{day,start,end:start+1,room,weeks}],
});

it('uses only same-week transfers, handles unknown rooms, and considers the applicable bus timetable',()=>{
  const q=lesson('A','清水河',1),s=lesson('B','沙河',5);
  const day=commuteCheck({courses:[s,q]});
  assert.equal(day.missed,0);
  assert.equal(day.transfers[0]!.bus,'13:30');
  assert.deepEqual(day.transfers[0]!.weeks,[1,3]);
  assert.equal(commuteCheck({courses:[q,lesson('B','沙河',3,1,[2])]}).transfers.length,0);
  assert.equal(commuteCheck({courses:[q,lesson('B','未知',3)]}).unknown,2);
  assert.equal(commuteCheck({courses:[lesson('A','清水河',1,7),lesson('B','沙河',5,7)]}).transfers[0]!.bus,'12:30');
  assert.equal(commuteCheck({courses:[q,s]},61).transfers[0]!.bus,'12:15');
  assert.throws(()=>commuteCheck({courses:[q]},60,-1),/步行/);
});

it('can exclude unreachable buses and consecutive or late Friday periods while preserving alternative sections',()=>{
  const a=lesson('A','清水河',1),b=lesson('B','沙河',3);
  const plan={courses:[a,b]};
  const preference='集中上课' as const;
  const relaxed=solveTimetables(plan,[],{preference}).outcomes[0]!;
  assert.equal(relaxed.commute.longest,4);
  assert.equal(relaxed.commute.missed,2);
  assert.equal(solveTimetables(plan,[],{preference,strictBus:true}).solutions,0);
  assert.equal(solveTimetables(plan,[],{preference,maxPeriods:3}).solutions,0);
  assert.throws(()=>solveTimetables({courses:[lesson('C','沙河',5,5)]},[],{preference,fridayFree:true}));
  const replacement={...lesson('B','沙河',5),id:'B.02'};
  assert.equal(solveTimetables(plan,[replacement],{preference,strictBus:true}).outcomes[0]!.plan.courses[1]!.id,'B.02');
});

it('separates module credit shortfalls, noncredit rules and missing evidence without summing nested modules',()=>{
  const audit=auditGroups([
    {title:'A',requiredCredits:'10',earnedCredits:'10',gapNote:'缺0分 缺0门'},
    {title:'B',requiredCredits:'10',earnedCredits:'12',gapNote:'缺1门'},
    {title:'C',requiredCredits:'',earnedCredits:'0'},
    {title:'D',requiredCredits:'6.5',earnedCredits:'4'},
  ]);
  assert.deepEqual(audit.map(a=>[a.group.title,a.gap,a.priority]),[['D',2.5,2],['B',0,2],['C',null,1],['A',0,0]]);
});

it('rounds grade requirements upward, exposes impossible targets and computes two retake outcomes',()=>{
  const score={target:85,usual:80,mid:0,usualWeight:30,midWeight:0};
  assert.deepEqual(estimateFinal(score),{finalWeight:70,secured:24,maximum:94,required:87.15});
  assert.equal(estimateFinal({...score,midWeight:70}),null);
  assert.equal(estimateFinal({...score,target:20})!.required,0);
  assert.ok(estimateFinal({...score,target:100})!.required>100);
  assert.equal(estimateFinal({...score,usual:NaN}),null);
  const courses=[{credit:2,gpa:2},{credit:3,gpa:4}];
  assert.deepEqual(retakeImpact(courses,0,4),{before:3.2,replace:4,includeBoth:24/7});
  assert.equal(retakeImpact(courses,2,3),null);
});

it('extracts table cells and readable math fragments without attaching Office XML',()=>{
  const text=officeText('<w:tbl><w:tr><w:tc><w:p><w:t>变量</w:t></w:p></w:tc>'+
    '<w:tc><w:p><m:t>x</m:t><m:sup><m:t>2</m:t></m:sup></w:p></w:tc></w:tr></w:tbl>'+
    '<w:p><m:num><m:t>a</m:t></m:num><m:den><m:t>b</m:t></m:den></w:p>',false);
  assert.equal(text[0]!.replace(/\s/g,''),'变量|x^(2)');
  assert.equal(text[1],'(a)/(b)');
});

it('separates duplicate section names, retains source references and counts attempts without grading free text',()=>{
  const passages=[{ref:'1',text:'# 概念'},{ref:'2',text:'线程是进程中的执行单元。'},{ref:'3',text:'第2章 同步'}];
  const {locate,chapters}=reviewChapters(['a','b'].map(id=>({id,name:'笔记',passages})));
  assert.equal(chapters.size,4);
  assert.equal(locate('a','1'),locate('a','2'));
  assert.notEqual(locate('a','2'),locate('b','2'));
  assert.notEqual(locate('a','2'),locate('a','3'));
  const sentence=studyCards(passages)[0]!;
  assert.equal(sentence.ref,'2');
  assert.deepEqual(answerEvidence(sentence.source,'只提到线程'),{present:['线程'],missing:['进程中的执行单元']});
  const today='2026-01-02';
  const wrong=markStudyCard(undefined,'A','B',today);
  const correct=markStudyCard(markStudyCard(wrong,'A','Ａ',today),'A','a',today);
  const summary=studySummary([{id:'1'},{id:'2'},{id:'3'}],{'1':wrong,'2':correct},today);
  assert.deepEqual(summary,{stable:1,newCards:1,again:1,due:1,attempts:4,wrong:2,accuracy:50});
});

it('exports literal text as a readable DOCX and Markdown, omits answers from blank papers and enforces limits',async()=>{
  const q={prompt:'______是进程中的执行单元',answer:'线程',source:'线程是进程中的执行单元',ref:'行 1',name:'<资料>&\n![link](file)'};
  const paper=reviewLines('操作系统',[q],'paper');
  assert.ok(!paper.join('').includes('线程'));
  const lines=reviewLines('操作系统',[q],'both');
  const md=reviewMarkdown(lines);
  assert.match(md,/\n    出处 · <资料>& !\[link\]\(file\) · 行 1/);
  const content=await readLearningFile('review.docx',await reviewWord(lines).arrayBuffer());
  assert.deepEqual(content.map(p=>p.text),lines.filter(Boolean));
  assert.throws(()=>reviewLines('题库',Array(301).fill(q),'both'),/300/);
  assert.throws(()=>reviewLines('题库',[],'paper'),/300/);
});

it('parses the inline study, course and graduation controls together in the dashboard scope',()=>{
  assert.doesNotThrow(()=>new Script([courseDossier,degreeRoute,academicHub].join(String.fromCharCode(10))));
});
