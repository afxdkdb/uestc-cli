import type { PlannerInput } from './course-planner.js';
import { SHUTTLE_DEPARTURES } from './shuttleSchedule.js';

const starts = [510, 560, 620, 670, 870, 920, 980, 1030, 1170, 1220, 1270, 1320];
const minutes = (s:string) => Number(s.slice(0,2)) * 60 + Number(s.slice(3));

/** Compare actual day/week pairs, never a superposition of odd and even weeks. */
export function commuteCheck(plan:PlannerInput, journey = 60, walk = 10) {
  if (![journey,walk].every(Number.isInteger) || journey<1 || journey>240 || walk<0 || walk>90)
    throw Error('请核对乘车时间和前往站点的步行时间。');
  type Slot = PlannerInput['courses'][number]['slots'][number];
  const days = new Map<number,Slot[]>();
  for(const course of plan.courses) for(const s of course.slots) for(const w of new Set(s.weeks)){
    const key = w*10+s.day;
    if(!days.has(key)) days.set(key,[]);
    days.get(key)!.push(s);
  }
  const transfers = new Map<string,{day:number;weeks:number[];after:number;before:number;origin:string;dest:string;bus:string}>();
  let longest=0, missed=0, unknown=0;
  for(const [key,slots] of days){
    const day=key%10, week=Math.floor(key/10);
    slots.sort((a,b)=>a.start-b.start);
    let consecutive=0;
    for(const [i,s] of slots.entries()){
      const prev=slots[i-1];
      // Count adjacent numbered periods even when the next one follows lunch.
      for(let n=s.start;n<=s.end;n++){
        if(n===s.start&&prev?.end!==n-1)consecutive=0;
        longest=Math.max(longest,++consecutive);
      }
      if (!prev)continue;
      const origin=prev.room?.match(/清水河|沙河/)?.[0], dest=s.room?.match(/清水河|沙河/)?.[0];
      if(!origin||!dest){unknown++;continue;}
      if(origin===dest)continue;
      const id=[day,origin,dest,prev.end,s.start].join('-');
      let transfer=transfers.get(id);
      if(!transfer){
        const ready=starts[prev.end-1]!+45+walk;
        const deadline=starts[s.start-1]!-journey;
        const times=SHUTTLE_DEPARTURES[origin==='清水河'?'qsh-sh':'sh-qsh'][day>=6?'weekend':'weekday'];
        const bus=times.filter(t=>minutes(t)>=ready && minutes(t)<=deadline).at(-1)||'';
        transfer={day,weeks:[],after:prev.end,before:s.start,origin,dest,bus};
        transfers.set(id,transfer);
      }
      transfer.weeks.push(week);
      if(!transfer.bus)missed++;
    }
  }
  return {longest, missed, unknown, transfers:[...transfers.values()].map(r=>({...r,weeks:r.weeks.sort((a,b)=>a-b)}))};
}

export type ScorePlan = {target:number;usual:number;mid:number;usualWeight:number;midWeight:number};
export function estimateFinal(p:ScorePlan){
  const {target,usual,mid,usualWeight,midWeight}=p;
  const finalWeight=100-usualWeight-midWeight;
  if(![target,usual,mid,usualWeight,midWeight].every(n=>Number.isFinite(n)&&n>=0&&n<=100)||finalWeight<=0) return null;
  const secured=(usual*usualWeight+mid*midWeight)/100;
  const required=Math.max(0,(target-secured)*100/finalWeight);
  return {finalWeight, secured, maximum:secured+finalWeight, required:Math.max(0,Math.ceil(required*100-1e-8)/100)};
}

// Two common grading hypotheses, both using the same sample of credit-bearing attempts.
export function retakeImpact(rows:{credit:number;gpa:number}[],i:number,expected:number){
  const valid=(n:number)=>Number.isFinite(n)&&n>=0&&n<=10;
  const course=rows[i];
  if(!course || !valid(expected) || rows.some(r=>!valid(r.gpa)||!Number.isFinite(r.credit)||r.credit<=0))return null;
  const credits=rows.reduce((s,r)=>s+r.credit,0);
  const points=rows.reduce((s,r)=>s+r.credit*r.gpa,0);
  return {before:points/credits,replace:(points+course.credit*(expected-course.gpa))/credits,
    includeBoth:(points+course.credit*expected)/(credits+course.credit)};
}

type AuditGroup = { title:string; requiredCredits?:string; earnedCredits?:string; gapNote?:string };
export function auditGroups(groups:AuditGroup[]){
  const number=(s?:string)=>s && /^\d+(?:\.\d+)?$/.test(s.trim()) ? Number(s) : null;
  return groups.map((group,i)=>{
    const required=number(group.requiredCredits),earned=number(group.earnedCredits);
    const gap=required==null || earned==null ? null : Math.max(0, +(required-earned).toFixed(4));
    const note=(group.gapNote||'').normalize('NFKC').trim();
    const hasRuleGap=/未满足|未通过|不合格|^否$/.test(note) ||
      [...note.matchAll(/缺\s*(\d+(?:\.\d+)?)/g)].some(m=>Number(m[1])>0);
    const action=hasRuleGap?'核对门数和分项要求':gap===null?'核实认定学分':
      gap>0?'核对缺口和替代规则':'学分已够，仍以分项审核为准';
    return {group,i,gap,hasRuleGap,action,priority:hasRuleGap||!!gap?2:gap===null?1:0};
  }).sort((a,b)=>b.priority-a.priority || (b.gap||0)-(a.gap||0) || a.i-b.i);
}
