/** Planning estimates only. An empty grade or an unknown prerequisite is never proof of eligibility. */
export interface PlanCourse {
  code: string;
  name: string;
  group?: string;
  note?: string;
  passed?: string;
  credits: string;
  earnedCredits: string;
  prerequisite?: string;
}
export type RuleBook = Record<string, string>;
const clean = (s?: string) => String(s || '').normalize('NFKC').replace(/\s/g, '').toUpperCase();
const value = (s: string) => /^\d+(\.\d+)?$/.test(s.trim()) ? Number(s) : 0;
export function creditState(c: PlanCourse) {
  const state = clean(c.passed);
  if (/^(是|已通过|通过|合格|免修|Y|YES|√)$/.test(state)) return 'done';
  if (/^(否|未通过|不通过|不合格|未修|N|NO|×)$/.test(state)) return 'missing';
  const earned = value(c.earnedCredits);
  if (value(c.credits) > 0 && earned >= value(c.credits)) return 'done';
  return c.earnedCredits.trim() && !earned && /^0+(\.0+)?$/.test(c.earnedCredits.trim()) ? 'missing' : 'unknown';
}

export function remainingPlan(courses: PlanCourse[], overrides: RuleBook = {}, passed: string[] = []) {
  const completed = courses.filter(c => creditState(c) === 'done');
  const have = new Set([...completed.flatMap(c => [c.code,c.name]), ...passed].map(clean).filter(Boolean));
  const list = [];
  for (const c of courses) {
    const status = creditState(c);
    if (status === 'done') continue;
    const key = 'course:' + clean(c.code || c.name);
    const note = c.note?.match(/(?:先修|前置)(?:课程)?\s*[:：]\s*([^;；。\n]+)/)?.[1];
    const rule = (overrides[key] ?? (c.prerequisite?.trim() || note || '')).trim();
    const noPrereq = /^(无|无先修要求|无先修课程|不要求|无要求)$/.test(rule);
    const unclear = !rule || /[或/+|（）()]|任选|至少|及以上|同等|建议/.test(rule);
    const required = rule.split(/[，、,;；\n]+/).map(s => s.trim()).filter(Boolean);
    const missing = noPrereq || unclear ? [] : required.filter(s => !have.has(clean(s)));
    const ready = status === 'missing' && !unclear && (noPrereq || required.length > 0 && missing.length === 0);
    const reason = status === 'unknown' ? '修读状态待核对' :
      unclear ? '先修要求待核对' : missing.length ? '缺先修 · ' + missing.join('、') :
      ready ? (noPrereq ? '无先修要求' : '已满足先修') : '先修要求待核对';
    const compulsory = /必修/.test([c.group, c.note].join(' '));
    list.push({course:c, key, rule, status, ready, reason, priority:(ready ? 0 : missing.length ? 4 : 2) + (compulsory ? 0 : 1)});
  }
  return list.sort((a,b) => a.priority - b.priority);
}

export function draftProgress(courses: PlanCourse[], draft: {id:string; name:string; credits:number}[]) {
  const covered = new Set<string>(), matched: string[] = [];
  let credits = 0;
  for (const row of draft) {
    const id = clean(row.id).split('.')[0];
    const exact = courses.filter(c => c.code && clean(c.code) === id);
    const candidates = exact.length ? exact : courses.filter(c => clean(c.name) === clean(row.name));
    const course = candidates[0];
    if (candidates.length !== 1 || !course || creditState(course) !== 'missing') continue;
    const key = clean(course.code || course.name);
    const left = value(course.credits) - value(course.earnedCredits);
    if (covered.has(key) || left <= 0 || !(row.credits > 0)) continue;
    covered.add(key);
    credits += Math.min(left, row.credits);
    matched.push(course.name);
  }
  return {matched, credits: Math.round(credits * 100) / 100};
}

export function targetGpa(gpa:number, earned:number, target:number, left:number) {
  if (![gpa,earned,target,left].every(n => Number.isFinite(n) && n >= 0) || !left) return null;
  return Math.max(0,(target * (earned + left) - gpa * earned) / left);
}

type Enrollment = {
  courseName: string;
  courseNo: string;
  status: import('../../modules/elect-results.js').ElectStatus;
};
type TermResults = { semesterId: string; scheduleRead: boolean; items: Enrollment[] };
type Focus = 'graduate' | 'balanced' | 'gpa';

// Only this semester's reconciled rows are evidence. Drafts, unassigned logs,
// past enrolments and user-edited lessons must never add to recognised credits.
export function academicPlan(
  courses: PlanCourse[], term: string, result: TermResults | null, focus: Focus,
  overrides: RuleBook = {}, passed: string[] = []
) {
  const scoped = result && result.semesterId && (!term || term === result.semesterId) &&
    Array.isArray(result.items) ? result : null;
  const verified = scoped?.scheduleRead === true;
  const rows = scoped?.items ?? [];
  const code = (s: string) => clean(s).split('.')[0];
  const selected = rows.filter(r => verified && r.status === 'selected');
  const pending = rows.filter(r => r.status === 'review' || r.status === 'pending' ||
    r.status === 'unavailable' || (!verified && r.status === 'selected'));
  const completed = new Set([...passed, ...courses.filter(c => creditState(c) === 'done')
    .flatMap(c => [c.code, c.name])].map(clean).filter(Boolean));
  const taken = (c: PlanCourse) => completed.has(clean(c.code)) || completed.has(clean(c.name));
  const covered = new Set<string>();
  let credits = 0;
  for (const r of selected) {
    const exact = courses.filter(c => c.code && clean(c.code) === code(r.courseNo));
    const matches = exact.length ? exact : courses.filter(c =>
      (!c.code || !r.courseNo) && c.name && clean(c.name) === clean(r.courseName));
    const c = matches[0];
    if (matches.length !== 1 || !c || taken(c) || creditState(c) !== 'missing') continue;
    const key = clean(c.code || c.name);
    const left = value(c.credits) - value(c.earnedCredits);
    if (!key || covered.has(key) || left <= 0) continue;
    covered.add(key);
    credits += left;
  }

  // Exclude all current attempts (including withdrawals) from fresh suggestions.
  const seen = new Set(rows.flatMap(r => [code(r.courseNo), clean(r.courseName)]).filter(Boolean));
  const remaining = remainingPlan(courses, overrides, passed).filter(({course: c}) => {
    const id = clean(c.code), name = clean(c.name);
    if (!name || taken(c) || seen.has(id) || seen.has(name)) return false;
    if (id) seen.add(id);
    seen.add(name);
    return true;
  });
  const ready = remaining.filter(r => r.ready);
  const check = remaining.filter(r => !r.ready);
  if (focus === 'gpa') {
    // A smaller first step limits extra load. Credits are not a measure of difficulty.
    ready.sort((a, b) => (value(a.course.credits) || Infinity) - (value(b.course.credits) || Infinity));
  } else if (focus === 'balanced') {
    const modules = new Set<string>();
    const first = ready.filter(r => {
      const group = r.course.group || '';
      if (modules.has(group)) return false;
      modules.add(group);
      return true;
    });
    ready.splice(0, ready.length, ...first, ...ready.filter(r => !first.includes(r)));
  }
  return {
    verified, scoped: !!scoped, selected: selected.map(r => r.courseName || r.courseNo),
    pending: pending.map(r => ({ name: r.courseName || r.courseNo, status:
      r.status === 'review' ? '待核对' : !verified || r.status === 'unavailable' ? '课表未获取' : '待确认' })),
    credits: Math.round(credits * 100) / 100, matched: covered.size,
    ready: ready.slice(0, 6), check: check.slice(0, 5)
  };
}

import { choiceRules, projectChoices } from '../../modules/degreeChoices.js';

type RouteOptions = {
  groups?: Parameters<typeof choiceRules>[0];
  exchange?: number;
  suspend?: string;
  suspendAt?: number;
  repeat?: string;
  seasonal?: boolean;
  semesters: number;
  cap: number;
  start: number;
  gap: number | null;
  mode: Focus;
  rules?: RuleBook;
  passed?: string[];
  enrolled?: string[];
  failed?: string[];
  // Historical terms are an observation, not a future offering or a registration guarantee.
  history?: Record<string,string[]>;
  drop?: string;
  relaxUnknown?: boolean;
};
const rounded=(n:number)=>Math.round(n*100)/100;

export function graduationRoute(courses:PlanCourse[],options:RouteOptions){
  const {semesters,cap,start,mode,gap}=options;
  if(!Number.isInteger(semesters)||semesters<1||semesters>12||!Number.isFinite(cap)||cap<1||cap>60||
    ![1,2].includes(start))throw Error('请设置 1–12 个学期、每学期 1–60 学分。');
  // A repeated name is insufficient evidence for either passing or fulfilling
  // a prerequisite. The user can disambiguate with the exact course code.
  const names = new Map<string, Set<string>>();
  for (const c of courses) {
    const name = clean(c.name);
    if (!names.has(name)) names.set(name, new Set());
    names.get(name)!.add(clean(c.code));
  }
  const unique = (label: string) => (names.get(label)?.size ?? 0) <= 1;
  const proof=new Set([...(options.passed||[]),...courses.filter(c=>creditState(c)==='done')
    .flatMap(c=>[c.code,c.name])].map(clean).filter(n=>n && unique(n)));
  const seen=new Set<string>();
  const nodes=remainingPlan(courses,options.rules,options.passed)
    .filter(r=>{
      if(seen.has(r.key)||proof.has(clean(r.course.code))||proof.has(clean(r.course.name)))return false;
      seen.add(r.key);
      return true;
    }).map(r=>{
      const c=r.course;
      const history=(options.history?.[r.key]||[]).filter(t=>/^\d{4}-\d{4}-[12]$/.test(t));
      const need=rounded(value(c.credits)-value(c.earnedCredits));
      const uncertain=r.reason==='先修要求待核对';
      const requires=uncertain || /^(无|无先修要求|无先修课程|不要求|无要求)$/.test(r.rule) ? [] : r.rule.split(/[，、,;；\n]+/).map(clean).filter(n=>n&&!proof.has(n));
      const retake=(options.failed||[]).includes(r.key);
      return {...r,need,requires,history,retake,uncertain,
        required:retake || /必修/.test([c.group,c.note].join(' ')),
        enrolled:(options.enrolled||[]).includes(r.key)};
    });
  const byLabel=new Map<string,typeof nodes>();
  for(const row of nodes)for(const n of new Set([clean(row.course.name),clean(row.course.code)].filter(Boolean))){
    const entries=byLabel.get(n)||[];
    entries.push(row);
    byLabel.set(n,entries);
  }
  const identify=(n:string)=>unique(n)&&byLabel.get(n)?.length===1?byLabel.get(n)![0]:undefined;
  const leads=new Map<string,number>();
  for(const row of nodes)for(const n of row.requires){
    const from=identify(n);
    if(from)leads.set(from.key,(leads.get(from.key)||0)+1);
  }
  const mandatory=new Set(nodes.filter(r=>r.required).map(r=>r.key));
  const stack=nodes.filter(r=>r.required);
  while(stack.length){
    for(const pre of stack.pop()!.requires){
      const parent=identify(pre);
      if(parent&&!mandatory.has(parent.key)){mandatory.add(parent.key);stack.push(parent);}
    }
  }
  const elective=choiceRules(options.groups||[],courses,c=>{
    const row=c as PlanCourse;
    return creditState(row)==='done' || proof.has(clean(c.code)) || proof.has(clean(c.name));
  });
  const seasonOf=(k:number)=>1+(start+k-2)%2;
  function project(scenario=false){
    const repeat=scenario?options.repeat:'';
    const drop=scenario?options.drop:'';
    const exchange=scenario?options.exchange:0;
    const blocked=(r:typeof nodes[number],n:number)=>scenario && (
      exchange===n ||
      options.suspend===r.key && (!options.suspendAt || options.suspendAt===n) ||
      options.seasonal && r.history.length && !r.history.some(t=>t.endsWith('-'+seasonOf(n))));
    const obligations=new Set(mandatory);
    if(repeat){
      const queue=[repeat], expanded=new Set<string>();
      while(queue.length){
        const key=queue.pop()!;
        if(expanded.has(key))continue;
        expanded.add(key);obligations.add(key);
        const row=nodes.find(r=>r.key===key);
        if(row)for(const pre of row.requires){
          const before=identify(pre);
          if(before)queue.push(before.key);
        }
      }
    }
    const choices=projectChoices(elective.result);
    const taken=new Map<string,number>();
    let total=0;
    const pending=nodes.filter(r=>r.status==='missing'&&r.need>0);
    const current=pending.filter(r=>r.enrolled&&r.key!==drop&&r.key!==repeat);
    const add=(r:typeof nodes[number],k:number)=>{taken.set(r.key,k);total=rounded(total+choices.accept(r.course.group||'',r.need));};
    for(const r of current)add(r,0);
    // Propagate each mandatory successor's deadline backwards through its prerequisites.
    // A zero window means its remaining prerequisites cannot fit in the simulated horizon.
    const latest=new Map<string,number>();
    const allowed=(r:typeof nodes[number],limit:number)=>{
      if(taken.has(r.key))return 0;
      if(r.status!=='missing'||r.need<=0||r.need>cap||r.uncertain&&!options.relaxUnknown||
        r.requires.some(label=>!identify(label)))return 0;
      for(let k=limit;k>0;k--)if(!blocked(r,k))return k;
      return 0;
    };
    for(const r of nodes)latest.set(r.key,allowed(r,semesters));
    for(let turn=0;turn<=semesters;turn++){
      let changed=false;
      for(const r of nodes)if(obligations.has(r.key)&&!taken.has(r.key)){
        for(const pre of r.requires){
          const before=identify(pre);
          if(!before||taken.has(before.key))continue;
          const k=allowed(before,latest.get(r.key)!-1);
          if(k<latest.get(before.key)!){latest.set(before.key,k);changed=true;}
        }
      }
      if(!changed)break;
    }
    const terms=[];
    for(let n=1;n<=semesters;n++){
      const season=seasonOf(n);
      const offered=(r:typeof nodes[number])=>r.history.some(t=>t.endsWith('-'+season));
      const ready=pending.filter(r=>!taken.has(r.key)&&!blocked(r,n)&&(!r.uncertain||options.relaxUnknown)&&
        r.requires.every(s=>taken.has(identify(s)?.key||'')));
      const score=(r:typeof nodes[number])=>(obligations.has(r.key)?1000:0)+(r.retake||repeat===r.key?500:0)+
        (latest.get(r.key)===n?300:0)+(choices.remaining(r.course.group||'')?350:0)+
        Math.min(leads.get(r.key)||0,10)*25+(offered(r)?18:r.history.length?-18:0)+
        (mode==='gpa'?-r.need:r.need)-(r.uncertain?30:0);
      ready.sort((a,b)=>score(b)-score(a));
      let load=0;
      const rows:typeof nodes=[];
      const target=mode==='balanced'&&gap!=null?Math.min(cap,Math.max(0,(gap-total)/(semesters-n+1))):
        mode==='gpa'?cap*0.75:cap;
      for(const r of ready){
        const group=choices.groups.get(r.course.group||'');
        if(!obligations.has(r.key)&&!choices.remaining(r.course.group||'')){
          if(gap!=null&&total>=gap)continue;
          if(group?.cap!=null&&group.projectedCredits>=group.cap)continue;
        }
        if(rounded(load+r.need)>cap)continue;
        if(n<semesters&&rows.length&&load>=target&&(mode==='gpa'||mode==='balanced'))continue;
        rows.push(r);load=rounded(load+r.need);add(r,n);
      }
      terms.push({season,load,rows,away:n===exchange});
    }
    const missing=nodes.filter(r=>!taken.has(r.key)).map(r=>({...r,blocked:r.status!=='missing'?'修读状态待确认':
      r.need<=0?'学分待核实':r.uncertain&&!options.relaxUnknown?'先修要求待核实':
      r.requires.some(s=>!identify(s))?'先修缺失或重名':r.requires.some(s=>!taken.has(identify(s)?.key||''))?
        '先修尚未完成或存在循环':r.need>cap?'超出单学期上限':scenario&&options.suspend===r.key?'模拟停开或无可用学期':obligations.has(r.key)?'剩余学期不足或开课受限':'备选'}));
    return {terms,current,taken,total,missing,latest,electives:[...choices.groups.values()],
      review:elective.review,requiredLeft:missing.filter(r=>obligations.has(r.key)).length,
      short:gap==null?null:rounded(Math.max(0,gap-total))};
  }
  const baseline=project();
  const result=options.drop||options.exchange||options.repeat||options.seasonal||options.suspend ? project(true) : baseline;
  const shifted=nodes.filter(r=>(baseline.taken.get(r.key)??Infinity)<(result.taken.get(r.key)??Infinity));
  return {nodes,baseline,result,shifted};
}

export { estimateFinal, retakeImpact, auditGroups } from '../../modules/academicTools.js';
export { reviewChapters, studySummary, answerEvidence, reviewLines, reviewMarkdown, reviewWord } from '../../modules/reviewStudio.js';
export { readLearningFile, studyCards, markStudyCard } from '../../modules/learning.js';

export * from '../../modules/learningStudio.js';

export { meritForecast } from '../../modules/meritForecast.js';
