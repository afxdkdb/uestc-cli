import type { Passage, StudyMark } from './learning.js';

export * from './learningPath.js';
export type Card = {
  id: string; answer: string; source: string; prompt: string;
  chapter: string; ref: string; name: string;
};
type Source = { name: string; passages: Passage[]; kind?: string };
export const questionNames = {
  blank:'填空',choice:'单选',multiple:'多选',compare:'判断',short:'简答',calculate:'计算',code:'编程',
};
export type Kind = keyof typeof questionNames;
export type Question = {
  id: string; kind: Kind; points: number; title: string; options: string[];
  key: string; explanation: string; reply: string;
};
type Recipe = { kind: Kind; count: number; points: number };
export const paperKinds = Object.keys(questionNames) as Kind[];

const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
const isPaper=(f:Source)=>f.kind==='paper'||(!f.kind&&/试卷|真题|试题|往年|exam|past.paper/i.test(f.name));
const sectionNames:Record<string,Kind>={
  '单项选择':'choice','单选':'choice','选择':'choice','多项选择':'multiple','多选':'multiple',
  '填空':'blank','判断':'compare','辨析':'compare','简答':'short','问答':'short',
  '名词解释':'short','计算':'calculate','程序设计':'code','编程':'code',
};

/** Accept only explicit headings. Do not guess a mark scheme from isolated numbers. */
export function pastFormat(file:Source) {
  const sections:Recipe[]=[];
  for(const p of file.passages)for(const raw of p.text.split('\n')){
    const line=raw.normalize('NFKC').trim();
    if(line.length>120)continue;
    const heading=/^(?:[ #一二三四五六七八九十\d.、:()]+)?(单项选择|多项选择|单选|多选|选择|填空|判断|辨析|简答|问答|名词解释|计算|程序设计|编程)题?(?=\s|[，,:。(]|$)/.exec(line);
    if(!heading)continue;
    const kind=sectionNames[heading[1]!]!;
    const count=Number(/(\d{1,2})\s*(?:小)?题/.exec(line)?.[1]);
    const points=Number(/每(?:小)?题\s*(\d{1,3})\s*分/.exec(line)?.[1]);
    if(count>=1&&count<=40&&points>=1&&points<=100)sections.push({kind,count,points});
  }
  return sections;
}
export function paperTemplates(files:Source[]) {
  return files.filter(isPaper).map(f=>({name:f.name,sections:pastFormat(f)}));
}

// Search all distinct terms in one pass per previous paper, capped by the 300-card source limit.
export function paperTopics(files:Source[],cards:Card[]){
  const terms=new Set(cards.map(c=>normalize(c.answer)).filter(t=>t.length>=2));
  type Prefix = {next:Map<string,Prefix>;term?:string};
  const tree:Prefix={next:new Map()};
  for(const term of terms){
    let prefix=tree;
    for(const ch of term){
      if(!prefix.next.has(ch))prefix.next.set(ch,{next:new Map()});
      prefix=prefix.next.get(ch)!;
    }
    prefix.term=term;
  }
  const hits=new Map<string,Set<string>>();
  for(const file of files.filter(isPaper)){
    const matched=new Set<string>();
    for(const p of file.passages){
      const text=normalize(p.text);
      for(let i=0;i<text.length;i++){
        let node=tree.next.get(text[i]!);
        for(let j=i+1;node;j++){
          if(node.term)matched.add(node.term);
          node=node.next.get(text[j]!);
        }
      }
    }
    for(const term of matched){
      if(!hits.has(term))hits.set(term,new Set());
      hits.get(term)!.add(file.name);
    }
  }
  return hits;
}

export function learningType(source:string) {
  if(/计算|推导|求解|方程|[=<>±×÷∑∫√]|[\d)]\s*[-+*/]/.test(source))return '计算';
  if(/应用|举例|算法|设计|实现|编程|代码|操作步骤/.test(source))return '应用';
  if(/原因|作用|区别|联系|因为|原理|影响|解释/.test(source))return '理解';
  return '背诵';
}
export function cardLevel(card:Card) {
  const type=learningType(card.source);
  return type==='计算'||type==='应用'||card.source.length>=86?3:
    type==='理解'||card.source.length>=42?2:1;
}
/** Weighted attempts and spacing, with unseen concepts left at zero. */
export function chapterScore(cards:Card[],marks:Record<string,StudyMark>,day:string){
  let weight=0,total=0,seen=0,missing=0;
  for(const c of cards){
    const factor=cardLevel(c)+1;
    const m=marks[c.id];
    weight+=factor;
    if(!m?.attempts)continue;
    if(!m.last)missing++;
    seen++;
    const overdue=Math.max(0,(Date.parse(day)-Date.parse(m.due))/86400000);
    const accuracy=1-m.wrong/m.attempts;
    total+=factor*(0.6*accuracy+0.4*Math.min(1,m.streak/2))*(1-Math.min(.5,overdue/30));
  }
  const value=weight&&seen?Math.round(100*total/weight):null;
  const coverage=cards.length?Math.round(100*seen/cards.length):0;
  const advice=!cards.length?'补充资料':value===null?'先做摸底题':missing?'重练错题':
    value<45?'回看原文':value<75?'重点复习':value<90?'补充练习':'考前回顾';
  return {value,coverage,advice,seen,missing};
}

export function weightedChapters(chapters:{name:string;value:number|null;count:number;wrong:number}[],slots:number){
  const ranked=chapters.filter(c=>c.count>0).map(c=>({
    ...c,weight: Math.sqrt(c.count)*(1.2-(c.value??0)/100)+Math.min(5,c.wrong),assigned:0
  }));
  const result:string[]=[];
  if(!Number.isInteger(slots)||slots<0||slots>40)throw Error('复习次数须在 0–40 之间。');
  for(let i=0;i<slots&&ranked.length;i++){
    const best=ranked.reduce((a,b)=>a.weight/(a.assigned+1)>=b.weight/(b.assigned+1)?a:b);
    best.assigned++;
    result.push(best.name);
  }
  return result;
}

function shuffled<T>(pool:T[]) {
  const a=pool.slice();
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j]!,a[i]!];
  }
  return a;
}
const letter=(i:number)=>String.fromCharCode(65+i);
function buildQuestion(c:Card,kind:Kind,points:number,alternatives:string[],variant:boolean):Question|null{
  const q:Question={id:c.id,kind,points,title:c.prompt,options:[],key:c.answer,explanation:c.source,reply:''};
  if(kind==='choice'||kind==='compare'){
    if(alternatives.length<(kind==='choice'?3:1))return null;
    if(kind==='choice'){
      q.options=shuffled([c.answer,...alternatives.slice(0,3)]);
      q.key=letter(q.options.indexOf(c.answer));
    }else{
      const same=Math.random()<.5;
      q.title='下面表述是否与资料原句一致？ '+c.prompt.replaceAll('______',()=>same?c.answer:alternatives[0]!);
      q.options=['一致','不同'];
      q.key=same?'A':'B';
    }
  }else if(kind==='multiple'){
    // Two source terms and distractors absent from the entire sentence.
    const terms=[...new Set(c.source.replaceAll(c.answer,' ').match(/[A-Za-z][A-Za-z0-9_]{1,19}|[\u4e00-\u9fff]{2,6}/g)||[])];
    const second=terms.find(t=>normalize(t)!==normalize(c.answer)&&!c.prompt.includes('______'+t)&&!c.prompt.includes(t+'______'));
    const other=alternatives.filter(t=>!normalize(c.source).includes(normalize(t)));
    if(!second||other.length<2)return null;
    q.title='选择能填入这句话的全部原文片段（两项） '+c.prompt.replaceAll(second,'______');
    q.options=shuffled([c.answer,second,...other.slice(0,2)]);
    q.key=q.options.flatMap((s,i)=>s===c.answer||s===second?[letter(i)]:[]).join('');
  }else if(kind==='calculate'){
    // Only ask for a known numerical datum or computation explicitly given in the text.
    const expr=/(-?\d{1,6}(?:\.\d{1,4})?)\s*([+×÷*/-])\s*(-?\d{1,6}(?:\.\d{1,4})?)\s*=\s*(-?\d+(?:\.\d+)?)/.exec(c.source);
    if(!expr)return null;
    const x=Number(expr[1]),y=Number(expr[3]),op=expr[2]!;
    const value=op==='+'?x+y:op==='-'?x-y:op==='×'||op==='*'?x*y:x/y;
    if(!Number.isFinite(value)||Math.abs(value-Number(expr[4]))>1e-8)return null;
    if(variant){
      // Vary only verifiable integer arithmetic. No code or expression evaluation.
      if(![x,y,value].every(Number.isSafeInteger))return null;
      const division=op==='÷'||op==='/';
      if((op==='×'||op==='*')&&y===0)return null;
      const delta=1+Math.floor(Math.random()*5);
      const left=x+(division?y:1)*delta;
      const result=op==='+'?left+y:op==='-'?left-y:division?left/y:left*y;
      if(![left,result].every(Number.isSafeInteger))return null;
      q.title='同类变式 · 计算 '+left+' '+op+' '+y+' 的结果。';
      q.key=String(result);
      q.explanation='本题替换了原式的第一个数。'+left+' '+op+' '+y+' = '+result+'。原文给出 '+expr[0]+'。';
      return q;
    }
    q.title='计算 '+expr[1]+' '+op+' '+expr[3]+' 的结果。';
    q.key=expr[4]!;
    q.explanation='按原式计算 '+expr[0]+'。'+c.source;
  }else if(kind==='short'){
    q.title='结合资料说明「'+c.answer+'」的含义和关键要点。';
    q.key=c.source;
    q.explanation='先说明概念，再补充原文中的条件和结论。';
  }else if(kind==='code'){
    if(!/算法|函数|编程|程序设计|代码|排序|查找|递归|遍历|循环|数据结构|实现/.test(c.source))return null;
    q.title='围绕下面的资料写出可复现的示例程序，给出输入、输出及一个边界用例。\n'+c.source;
    q.key='程序应体现原文描述的行为，给出可复现的输入、输出和边界处理。';
    q.explanation='按实现逻辑、样例和边界处理逐一核对，系统不会运行代码。';
  }
  return q;
}

export function createPaper(
  pool:Card[], sections:Recipe[], marks:Record<string,StudyMark>, day:string, weak:boolean, difficulty:number,
  topics=new Map<string,Set<string>>(),variant=false,notes:Record<string,import('./learningPath.js').Reflection>={}
){
  if(!sections.length||!sections.every(s=>paperKinds.includes(s.kind)&&Number.isInteger(s.count)&&s.count>0&&
    Number.isInteger(s.points)&&s.points>=1&&s.points<=100)||sections.reduce((s,r)=>s+r.count,0)>40)
    throw Error('每卷合计 1–40 题，每题 1–100 分。');
  const candidates=shuffled(pool.filter(c=>!difficulty||cardLevel(c)===difficulty));
  const rank=(c:Card)=>{
    const m=marks[c.id];
    return (weak?(notes[c.id]?.flag==='question'?-1:!m?2:!m.last?0:m.due<=day?1:3):0)*100-(topics.get(normalize(c.answer))?.size||0);
  };
  const ranks=new Map(candidates.map(c=>[c.id,rank(c)]));
  candidates.sort((a,b)=>ranks.get(a.id)!-ranks.get(b.id)!);
  const terms=[...new Map(shuffled(pool).map(c=>[normalize(c.answer),c.answer])).values()];
  const used=new Set<string>(), questions:Question[][]=sections.map(()=>[]);
  const order:Kind[]=['calculate','code','multiple','choice','compare','short','blank'];
  for(const kind of order)sections.forEach((s,i)=>{
    if(kind!==s.kind)return;
    for(const c of candidates){
      if(used.has(c.id))continue;
      const alternatives=['compare','choice','multiple'].includes(kind)?
        terms.slice(0,20).filter(t=>normalize(t)!==normalize(c.answer)):[];
      const q=buildQuestion(c,kind,s.points,shuffled(alternatives),variant);
      if(!q)continue;
      questions[i]!.push(q);
      used.add(c.id);
      if(questions[i]!.length===s.count)break;
    }
  });
  return {questions:questions.flat(),shortage:sections.flatMap((s,i)=>questions[i]!.length<s.count?
    [questionNames[s.kind]+'少 '+(s.count-questions[i]!.length)+' 题']:[])};
}
export function objectiveCorrect(q:Question){
  if(q.kind==='short'||q.kind==='code')return null;
  const reply=normalize(q.reply);
  if(!reply)return false;
  if(q.kind==='calculate')return /^-?\d+(?:\.\d+)?$/.test(reply)&&Number(reply)===Number(q.key);
  if(q.kind==='multiple')return [...reply].sort().join('')===normalize(q.key);
  return reply===normalize(q.key);
}
export function examLines(course:string,questions:Question[],metadata:(id:string)=>string,mode:'paper'|'key'|'both'){
  const lines=[course+' · '+questions.length+' 题 · '+questions.reduce((s,q)=>s+q.points,0)+' 分'];
  if(mode!=='key'){
    lines.push('模拟试卷');
    questions.forEach((q,i)=>{
      lines.push((i+1)+'. 【'+questionNames[q.kind]+' · '+q.points+' 分】'+q.title);
      q.options.forEach((value,index)=>lines.push(letter(index)+'. '+value));
      lines.push(...Array<string>(['code','short'].includes(q.kind)?6:1).fill(''));
    });
  }
  if(mode!=='paper'){
    lines.push('答案与解析');
    questions.forEach((q,i)=>lines.push((i+1)+'. '+(objectiveCorrect(q)===null?'评分参考':'答案')+' · '+q.key,
      q.explanation,'出处 · '+metadata(q.id),''));
  }
  return lines.flatMap(s=>s.split('\n').map(line=>line.replace(/[\u0000-\u001f\ufffe\uffff\u2028\u2029]/g,' ')));
}
