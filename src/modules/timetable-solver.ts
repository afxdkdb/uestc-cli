import { commuteCheck } from './academicTools.js';
import { planCourses, type PlannerInput } from './course-planner.js';
import { planMetrics, rhythmCost, type Preference } from './semester-plans.js';

type Lesson = PlannerInput['courses'][number];
type Section = NonNullable<PlannerInput['alternatives']>[number];
type Criteria = {
  preference: Preference;
  dayOff?: number;
  skipEarly?: boolean;
  teacher?: string;
  campus?: string;
  fridayFree?: boolean;
  maxPeriods?: number;
  strictBus?: boolean;
  journey?: number;
  rejected?: string[];
  preserveOthers?: boolean;
  deadline?: () => boolean;
  walk?: number;
};
const code = (id:string)=>id.split('.')[0]!;
// One bit per period of a particular week and weekday. Reuse footprints across DFS branches.
function footprint(course:Lesson) {
  const mask=new Map<number,number>();
  for(const s of course.slots)for(const week of s.weeks){
    const day=week*10+s.day;
    mask.set(day,(mask.get(day)||0)|((1<<s.end)-(1<<(s.start-1))));
  }
  return mask;
}

/** Keep every requested course and all platform constraints. Do not treat missing times as free. */
export function solveTimetables(draft:PlannerInput, extra:Section[], criteria:Criteria) {
  const base=planCourses({...draft,alternatives:[]});
  if(base.overLimit)throw Error('当前学分超过上限，请先调整草稿。');
  if(new Set(draft.courses.map(c=>code(c.id))).size!==draft.courses.length)
    throw Error('同一课程只保留一个主班次，其余加入备选。');
  const rejected=new Set(criteria.rejected||[]);
  if(draft.courses.some(c=>rejected.has(c.id)&&c.platform==='fixed'))throw Error('不能排除预排课程。');
  const used=new Set(draft.courses.map(c=>c.id));
  const pool=[...(draft.alternatives || []),...extra].filter(c=>{
    if(used.has(c.id))return false;
    used.add(c.id);
    return true;
  });
  let weeks=16;
  const groups=draft.courses.map((c,index)=>{
    const options=[c];
    if(c.platform!=='fixed' && (!criteria.preserveOthers || !rejected.size || rejected.has(c.id))){
      for(const section of pool.filter(x=>code(x.id)===code(c.id))){
        // A different section must supply its own schedule and exam, never inherit the original.
        const { exam, partialSchedule, ...kept }=c;
        const replacement={...kept,id:section.id,teacher:section.teacher,slots:section.slots,
          ...(section.exam?{exam:section.exam}:{}),...(section.partialSchedule?{partialSchedule:true}:{})};
        planCourses({courses:[replacement]});
        options.push(replacement);
      }
    }
    const viable=options.filter(o=>!rejected.has(o.id) && o.slots.length && !o.partialSchedule &&
      !o.slots.some(s=>s.day===criteria.dayOff || (criteria.fridayFree && s.day===5 && s.end>=5) || criteria.skipEarly && s.start===1));
    if(!viable.length)throw Error(c.name+' 暂无符合条件的完整排课时间，请补全备选班或放宽限制。');
    viable.forEach(o=>o.slots.forEach(s=>{weeks=Math.max(weeks,...s.weeks);}));
    return {index,viable};
  }).sort((a,b)=>a.viable.length-b.viable.length);
  const teacher=criteria.teacher?.trim();
  const priority=(c:Lesson)=> (teacher && !c.teacher.includes(teacher)?4:0) +
    (criteria.campus && c.slots.some(s=>!s.room?.includes(criteria.campus!))?2:0)+
    (criteria.preference==='减少早八' && c.slots.some(s=>s.start===1)?1:0);
  for(const g of groups)g.viable.sort((a,b)=>priority(a)-priority(b));

  const masks=new Map(groups.flatMap(g=>g.viable.map(c=>[c,footprint(c)] as const)));
  const occupied=new Map<number,number>();
  const picks:Lesson[]=[];
  const lowerBound=Array<number>(groups.length+1).fill(0);
  const cost=(i:number,c:Lesson)=>priority(c)+(criteria.preference==='毕业优先' && c.id!==draft.courses[groups[i]!.index]!.id ? 5 : 0);
  for(let i=groups.length-1;i>=0;i--)
    lowerBound[i]=lowerBound[i+1]!+Math.min(...groups[i]!.viable.map(c=>cost(i,c)));
  const outcomes:{plan:PlannerInput; metrics:ReturnType<typeof planMetrics>; score:number; gaps:number; changes:number; commute:ReturnType<typeof commuteCheck>}[]=[];
  let visited=0,solutions=0,limited=false,pruned=0,assessed=0;
  function search(i:number,partial:number){
    if(i===groups.length){
      const ordered=[...picks];
      groups.forEach((g,k)=>{ordered[g.index]=picks[k]!;});
      const plan:PlannerInput={...draft,courses:ordered,alternatives:[]};
      const metrics=planMetrics(plan,weeks);
      assessed++;
      if(metrics.unknown||metrics.overLimit||metrics.conflicts)return;
      const commute=commuteCheck(plan,criteria.journey,criteria.walk);
      if(criteria.maxPeriods && commute.longest>criteria.maxPeriods)return;
      if(criteria.strictBus && (commute.missed || commute.unknown))return;
      const gaps=metrics.gapSections/weeks;
      const changes=ordered.filter((c,k)=>c.id!==draft.courses[k]!.id).length;
      const travel=metrics.trips+(metrics.unknownCampus?1:0);
      const focus=criteria.preference==='毕业优先'?changes:
        rhythmCost(metrics,criteria.preference,(criteria.journey??60)+(criteria.walk??10))+
        (metrics.unknownCampus&&['减少跨校区','通勤优先'].includes(criteria.preference)?10:0);
      const score=focus*5+commute.missed/weeks*5+gaps*0.25+metrics.early+travel+ordered.reduce((v,c)=>v+priority(c),0);
      solutions++;
      outcomes.push({plan,metrics,score,gaps,changes,commute});
      outcomes.sort((a,b)=>a.score-b.score || a.changes-b.changes);
      if(outcomes.length>8)outcomes.pop();
      return;
    }
    for(const next of groups[i]!.viable){
      if(++visited>240000 || assessed>=4096 || (visited%32===0 && criteria.deadline?.())){limited=true;return;}
      const bound=partial+cost(i,next);
      if(outcomes.length===8 && bound+lowerBound[i+1]!>outcomes[7]!.score){pruned++;continue;}
      if(next.exam && picks.some(prev=>prev.exam && prev.exam[0]<next.exam![1] && next.exam![0]<prev.exam[1]))continue;
      const mask=masks.get(next)!;
      let overlap=false;
      for(const [key,bits] of mask)if((occupied.get(key)||0)&bits){overlap=true;break;}
      if(overlap)continue;
      for(const [key,bits] of mask)occupied.set(key,(occupied.get(key)||0)|bits);
      picks.push(next);
      search(i+1,bound);
      picks.pop();
      for(const [key,bits] of mask)occupied.set(key,occupied.get(key)! & ~bits);
      if(limited)return;
    }
  }
  search(0,0);
  // Keep manual backups available even when the winning section replaces one of them.
  for(const result of outcomes){
    const current=new Set(result.plan.courses.map(c=>c.id));
    result.plan.alternatives=[...draft.courses,...(draft.alternatives||[])]
      .filter(c=>!current.has(c.id)&&!rejected.has(c.id)).slice(0,100)
      .map(({id,teacher,slots,exam,partialSchedule})=>({id,teacher,slots,...(exam?{exam}:{}),
        ...(partialSchedule?{partialSchedule}:{})}));
  }
  return {outcomes,solutions,limited,weeks,visited,pruned};
}
