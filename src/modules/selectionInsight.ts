import type { PlannerInput } from './course-planner.js';

const id=(s:string)=>s.normalize('NFKC').replace(/\s/g,'').toUpperCase();
const code=(s:string)=>id(s).split('.')[0];
const count=(s?:string)=>s && /^\d{1,6}$/.test(s.trim()) ? Number(s) : null;
type RecordRow=Record<string,string>;

// Observed demand is not an acceptance probability. Never mistake enrolment for applications.
export function demandEvidence(item:RecordRow) {
  const capacity=count(item.capacity), applicants=count(item.applicants), enrolled=count(item.enrolled);
  if(!capacity)return {label:'容量未提供',ratio:null};
  const load=applicants==null ? null : applicants/capacity;
  const label=load==null ? '报名人数未知' : load>1 ? '报名超容量' : load===1 ? '报名达到容量' : '报名低于容量';
  return {
    label:[label,'容量 '+capacity, applicants!=null?'报名 '+applicants:'',enrolled!=null?'已选 '+enrolled:'',
      load!=null?'报名 / 容量 '+load.toFixed(2):''].filter(Boolean).join(' · '),
    ratio:load
  };
}

export function selectionOptions(draft:PlannerInput, sections:NonNullable<PlannerInput['alternatives']>, published:RecordRow[], excluded?:ReadonlySet<string>) {
  const available=new Map(published.map(row=>[id(row.courseNo||''),row]));
  return draft.courses.filter(c=>c.platform!=='fixed').map(main=>{
    const classes=new Map<string,typeof sections[number]>();
    for(const c of [main,...draft.alternatives||[],...sections]){
      if(code(c.id)===code(main.id)&&!classes.has(id(c.id)))classes.set(id(c.id),c);
    }
    const history=(draft.history||[]).filter(r=>code(r.id)===code(main.id));
    const terms=new Map<string,Set<string>>();
    for(const row of history){
      if(!terms.has(row.term))terms.set(row.term,new Set());
      terms.get(row.term)!.add(id(row.id));
    }
    const choices=[...classes.values()].map(c=>{
      const observed=available.get(id(c.id));
      const same=observed?.courseName===main.name && id(observed.teacher?.replace(/\s+简介\s*$/,'')||'')===id(c.teacher);
      const demand=demandEvidence(same ? observed : {});
      const scores=history.filter(r=>c.teacher && id(r.teacher)===id(c.teacher)).map(h=>h.minimum);
      const campus=[...new Set(c.slots.map(s=>s.room?.match(/清水河|沙河/)?.[0]).filter(Boolean))].join(' / ');
      return {id:c.id,teacher:c.teacher,campus,demand,scores,main:c.id===main.id,
        valid:c.slots.length>0&&!c.partialSchedule,
        time:c.slots.map(s=>'周'+'一二三四五六日'[s.day-1]+' '+s.start+'–'+s.end+' 节').join('、')};
    });
    const eligible=choices.filter(c=>!c.main && c.valid && !excluded?.has(c.id)).sort((a,b)=>
      (a.demand.ratio??Infinity)-(b.demand.ratio??Infinity) ||
      Math.max(...(a.scores.length?a.scores:[Infinity]))-Math.max(...(b.scores.length?b.scores:[Infinity])));
    return {name:main.name,id:main.id,terms:[...terms].map(([term,v])=>({term,count:v.size})),choices,
      reserve:eligible[0]?.id,backup:eligible[1]?.id};
  });
}
