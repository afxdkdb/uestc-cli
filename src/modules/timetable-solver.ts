import { commuteCheck } from './academicTools.js';
import { planCourses, type PlannerInput } from './course-planner.js';
import { planMetrics, type Preference } from './semester-plans.js';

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
  walk?: number;
};
const code = (id:string)=>id.split('.')[0]!;
const clash = (a:Lesson,b:Lesson) => !!(a.exam && b.exam && a.exam[0]<b.exam[1] && b.exam[0]<a.exam[1]) ||
  a.slots.some(x=>b.slots.some(y=>x.day===y.day && x.start<=y.end && y.start<=x.end &&
    x.weeks.some(w=>y.weeks.includes(w))));

/** Keep every requested course and all platform constraints. Do not treat missing times as free. */
export function solveTimetables(draft:PlannerInput, extra:Section[], criteria:Criteria) {
  const base=planCourses({...draft,alternatives:[]});
  if(base.overLimit)throw Error('当前学分超过上限，请先调整草稿。');
  if(new Set(draft.courses.map(c=>code(c.id))).size!==draft.courses.length)
    throw Error('同一课程只保留一个主班次，其余加入备选。');
  const used=new Set(draft.courses.map(c=>c.id));
  const pool=[...(draft.alternatives || []),...extra].filter(c=>{
    if(used.has(c.id))return false;
    used.add(c.id);
    return true;
  });
  let weeks=16;
  const groups=draft.courses.map((c,index)=>{
    const options=[c];
    if(c.platform!=='fixed'){
      for(const section of pool.filter(x=>code(x.id)===code(c.id))){
        // A different section must supply its own schedule and exam, never inherit the original.
        const { exam, partialSchedule, ...kept }=c;
        const replacement={...kept,id:section.id,teacher:section.teacher,slots:section.slots,
          ...(section.exam?{exam:section.exam}:{}),...(section.partialSchedule?{partialSchedule:true}:{})};
        planCourses({courses:[replacement]});
        options.push(replacement);
      }
    }
    const viable=options.filter(o=>o.slots.length && !o.partialSchedule &&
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

  const picks:Lesson[]=[];
  const outcomes:{plan:PlannerInput; metrics:ReturnType<typeof planMetrics>; score:number; gaps:number; changes:number; commute:ReturnType<typeof commuteCheck>}[]=[];
  let visited=0,solutions=0,limited=false;
  function search(i:number){
    if(i===groups.length){
      const ordered=[...picks];
      groups.forEach((g,k)=>{ordered[g.index]=picks[k]!;});
      const plan:PlannerInput={...draft,courses:ordered,alternatives:[]};
      const metrics=planMetrics(plan,weeks);
      const report=planCourses(plan);
      if(metrics.unknown||metrics.overLimit||metrics.conflicts)return;
      const commute=commuteCheck(plan,criteria.journey,criteria.walk);
      if(criteria.maxPeriods && commute.longest>criteria.maxPeriods)return;
      if(criteria.strictBus && (commute.missed || commute.unknown))return;
      const gaps=report.gapSections/weeks;
      const changes=ordered.filter((c,k)=>c.id!==draft.courses[k]!.id).length;
      const travel=metrics.trips+(metrics.unknownCampus?1:0);
      const focus=criteria.preference==='集中上课'?7-metrics.free:
        criteria.preference==='减少跨校区'?travel:criteria.preference==='毕业优先'?changes:metrics.early;
      const score=focus*5+commute.missed/weeks*5+gaps*0.25+metrics.early+travel+ordered.reduce((v,c)=>v+priority(c),0);
      solutions++;
      outcomes.push({plan,metrics,score,gaps,changes,commute});
      outcomes.sort((a,b)=>a.score-b.score || a.changes-b.changes);
      if(outcomes.length>4)outcomes.pop();
      return;
    }
    for(const next of groups[i]!.viable){
      if(++visited>30000||solutions>=500){limited=true;return;}
      if(picks.some(prev=>clash(prev,next)))continue;
      picks.push(next);
      search(i+1);
      picks.pop();
      if(limited)return;
    }
  }
  search(0);
  // Keep manual backups available even when the winning section replaces one of them.
  for(const result of outcomes){
    const current=new Set(result.plan.courses.map(c=>c.id));
    result.plan.alternatives=[...draft.courses,...(draft.alternatives||[])]
      .filter(c=>!current.has(c.id)).slice(0,100)
      .map(({id,teacher,slots,exam,partialSchedule})=>({id,teacher,slots,...(exam?{exam}:{}),
        ...(partialSchedule?{partialSchedule}:{})}));
  }
  return {outcomes,solutions,limited,weeks};
}
