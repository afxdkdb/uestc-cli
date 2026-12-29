import type { Card, Kind } from './learningStudio.js';
import type { Passage, StudyMark } from './learning.js';

export const errorGuides = {
  concept: ['概念不清','先合上原文，用一句话复述定义，再比较一个相近概念。'],
  formula: ['公式记错','默写公式和适用条件，逐个核对变量的单位。'],
  arithmetic: ['计算错误','分行写出中间结果，用逆运算检查关键一步。'],
  reading: ['审题错误','标出限定条件和所求量，再用自己的话重述题意。'],
  approach: ['方法错误','列出解题步骤，与原文对照，找到第一处偏差。'],
  unseen: ['尚未学习','从前置概念开始，读完原文后先做一道基础题。'],
} as const;
export type Reflection = {
  at: number;
  flag: '' | 'understood' | 'question';
  reason: '' | keyof typeof errorGuides;
};

// These are references to the imported text, never generated "missing" material.
export function coverage(file:{passages:Passage[]; missingSlides?:number[]}) {
  const pages=new Set<number>();
  let total=0;
  const sparse:string[]=[];
  for(const passage of file.passages) {
    const ref=/^第 (\d+) \/ (\d+) 页/.exec(passage.ref);
    if(ref && Number(ref[2])<=6000){
      total=Math.max(total,Number(ref[2]));
      pages.add(Number(ref[1]));
    }
    if((ref||passage.ref.startsWith('幻灯片 '))&&passage.text.replace(/\s/g,'').length<16)sparse.push(passage.ref);
  }
  const missing=(file.missingSlides||[]).map(n=>'幻灯片 '+n);
  for(let n=1;n<=total;n++)if(!pages.has(n))missing.push('第 '+n+' 页');
  return {missing,sparse};
}

const fold=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
// A term that occurs in this definition and was introduced earlier is a reading suggestion.
// Retain the source identity even if two textbooks have a section with the same name.
export function prerequisiteCards(card:Card, all:Card[]) {
  const source=fold(card.source),key=fold(card.answer);
  const matches=new Map<string,Card>();
  for(const prev of all){
    if(prev.id===card.id)break;
    const term=fold(prev.answer);
    if(term.length>=2 && !key.includes(term) && source.includes(term))matches.set(term,prev);
  }
  return [...matches.values()].sort((a,b)=>b.answer.length-a.answer.length).slice(0,4);
}

export function paperComparison(files:{name:string;sections:{kind:Kind;points:number;count:number}[]}[]) {
  const kinds=new Set(files.flatMap(f=>f.sections.map(row=>row.kind)));
  return [...kinds].map(kind=>({
    kind,
    values:files.map(f=>{
      const rows=f.sections.filter(row=>row.kind===kind);
      return rows.length?{
        count:rows.reduce((n,row)=>n+row.count,0),
        points:rows.reduce((n,row)=>n+row.count*row.points,0),
      }:null;
    })
  }));
}

export function scoringSteps(kind:Kind,points:number) {
  if(!['short','code'].includes(kind)||!Number.isSafeInteger(points)||points<1||points>100)return [];
  const labels=kind==='short'?['概念准确','条件齐全','结论或示例正确']:['逻辑正确','输入输出可复现','覆盖边界情况'];
  const count=Math.min(points,labels.length);
  return labels.slice(0,count).map((title,i)=>({title,points:Math.floor(points/count)+Number(i<points%count)}));
}

/** Rebalance across chapters without assigning the same title to both chapters of two books. */
export function reviewRoute(
  chapters:{id:string;value:number|null;wrong:number}[],groups:Map<string,Card[]>,
  marks:Record<string,StudyMark>,notes:Record<string,Reflection>,topics:Map<string,Set<string>>,day:string,slots:number
) {
  if(!Number.isInteger(slots)||slots<0||slots>40)throw Error('最多安排 40 次复习。');
  const pool=chapters.map(row=>{
    const cards=groups.get(row.id)||[];
    const priorities=cards.map(card=>{
      const mark=marks[card.id],flag=notes[card.id]?.flag;
      const hits=topics.get(fold(card.answer))?.size||0;
      const rank=(flag==='question'?7:flag==='understood'?-1:0)+
        (!mark?3:!mark.last?6:mark.due<=day?4:0)+Math.min(4,hits);
      return {card,rank,hits};
    }).sort((a,b)=>b.rank-a.rank);
    const weight=Math.sqrt(cards.length)*(1.2-(row.value??0)/100)+Math.min(4,row.wrong)+(priorities[0]?.rank||0)/2;
    return {row,priorities,weight,assigned:0};
  }).filter(c=>c.priorities.length);
  const route=[];
  for(let i=0;i<slots&&pool.length;i++){
    const best=pool.reduce((a,b)=>a.weight/(a.assigned+1)>=b.weight/(b.assigned+1)?a:b);
    const item=best.priorities[(best.assigned++)%best.priorities.length]!;
    route.push({...item,chapter:best.row.id});
  }
  return route;
}

/** Local, bounded instruction grammar. Only prefill a preview for one unambiguous class. */
export function studyRequest(text: string, names: string[]) {
  const clean = (s:string) => s.normalize('NFKC').replace(/\s+/g,'').toLowerCase();
  const q=clean(text.slice(0,300));
  const number=(s:string) => {
    if (/^\d+$/.test(s)) return Number(s);
    const digit=(v:string) => '零一二三四五六七八九'.indexOf(v.replace('两','二'));
    if (/^[一二两三四五六七八九]$/.test(s)) return digit(s);
    const m=s.match(/^([一二两三四五六七八九]?)十([一二三四五六七八九]?)$/);
    return m ? (m[1]?digit(m[1]):1)*10+(m[2]?digit(m[2]):0) : NaN;
  };
  const dates=[...q.matchAll(/([0-9一二两三四五六七八九十]+)天后/g)];
  const caps=[...q.matchAll(/每(?:日|天)(?:复习|学习|最多|上限)?([0-9一二两三四五六七八九十]+)(小时|分钟)/g)];
  if (dates.length!==1 || caps.length!==1) return null;
  const days=number(dates[0]![1]!);
  const minutes=number(caps[0]![1]!)*(caps[0]![2]==='小时'?60:1);
  if (!(days>=1 && days<=180 && minutes>=25 && minutes<=480)) return null;
  const normalized=names.map(clean);
  const hits=normalized.map((_,i)=>i).filter(i=>normalized[i] && q.includes(normalized[i]!));
  const matches=hits.filter(i=>!hits.some(j=>normalized[i]!==normalized[j] && normalized[j]!.includes(normalized[i]!)));
  if (matches.length===1) return {days,minutes,index:matches[0]!};
  if (!matches.length && /^天后考试[,、]?每/.test(q.replace(dates[0]![0],'天后'))) return {days,minutes,index:-1};
  return null;
}
