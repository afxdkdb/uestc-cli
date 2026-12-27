import type { PlannerInput } from '../../modules/course-planner.js';
import { maxScenarios, publishedTimes, type Preference, type Scenario } from '../../modules/semester-plans.js';
import { solveTimetables } from '../../modules/timetable-solver.js';

type Selection = {
  draft:PlannerInput;
  term:string;
  preference:Preference;
  offline:boolean;
  saved:Scenario[];
  add:(plan:PlannerInput)=>void;
  lookup:(url:string,signal:AbortSignal)=>Promise<{semesterId?:string;items:Record<string,string>[]}>;
};
function make<K extends keyof HTMLElementTagNameMap>(tag:K,text=''){
  const n=document.createElement(tag);
  n.textContent=text;
  return n;
}
function button(text:string,onClick:()=>void){
  const b=make('button',text);
  b.type='button';
  b.className='desk-btn';
  b.onclick=onClick;
  return b;
}

export function autoSchedule(input:Selection){
  const {draft,term,offline,preference}=input;
  const root=make('details');
  root.className='learn-tools';
  const heading=make('summary','自动排课 · '+preference);
  const teacher=make('input');
  teacher.placeholder='偏好教师（可选）';
  teacher.setAttribute('aria-label','偏好教师');
  const day=make('select');
  day.setAttribute('aria-label','整日留空');
  ['不指定留空日',...Array.from('一二三四五六日',c=>'周'+c+'不上课')].forEach((d,i)=>day.add(new Option(d,String(i))));
  const campus=make('select');
  campus.setAttribute('aria-label','优先校区');
  for(const c of ['','清水河','沙河'])campus.add(new Option(c?'优先'+c:'不限校区',c));
  const early=make('input');
  early.type='checkbox';
  const avoid=make('label','不排早八');
  avoid.prepend(early);
  const status=make('p');
  status.setAttribute('role','status');
  const list=make('div');
  list.className='learn-list';
  const tools=make('div');
  tools.className='scenario-tools';
  const solve=button('本地生成课表',()=>void run(false));
  const more=button('查齐同课班次并生成',()=>void run(true));
  more.hidden=offline;
  let controller:AbortController|undefined;
  const cancel=button('停止排课',()=>reset('已停止，不修改草稿。'));
  cancel.hidden=true;
  function reset(text=''){
    controller?.abort();
    controller=undefined;
    solve.disabled=more.disabled=false;
    cancel.hidden=true;
    status.textContent=text;
    list.replaceChildren();
  }
  for(const field of [teacher,campus,day,early])field.oninput=()=>reset();
  root.ontoggle=()=>{if(!root.open)reset();};
  tools.append(teacher,campus,day,avoid,solve,more,cancel);
  root.append(heading,make('p','将意向课程加入草稿，自动组合备选班次。保留所有课程和预排课，排除未排完整的班次。按上方比较偏好排序，毕业优先时尽量保留原班。'),tools,status,list);
  async function run(online:boolean){
    reset();
    if(online&&!term){status.textContent='请先选择本方案的学期。';return;}
    solve.disabled=more.disabled=true;
    cancel.hidden=false;
    const task=controller=new AbortController();
    const live=()=>root.isConnected && !task.signal.aborted && controller===task && !!root.closest('dialog[open]');
    const extra:NonNullable<PlannerInput['alternatives']>=[];
    try{
      if(online){
        const pool=draft.courses.filter(c=>c.platform!=='fixed');
        if(pool.length>20)throw Error('一次最多查询 20 门课，可改用本地备选班。');
        for(const [i,c] of pool.entries()){
          if(!live())return;
          status.textContent='正在核对同学期班次 '+(i+1)+' / '+pool.length+' · '+c.name;
          const data=await input.lookup('courses&term='+encodeURIComponent(term)+'&keyword='+encodeURIComponent(c.name),task.signal);
          if(!live())return;
          if(data.semesterId&&String(data.semesterId)!==term)throw Error('开课记录学期不一致，已停止。');
          for(const item of data.items.slice(0,80)){
            if(!item.courseNo||item.courseNo.split('.')[0]!==c.id.split('.')[0]||
              item.courseName!==c.name||!item.credits?.trim()||Number(item.credits)!==c.credits)continue;
            extra.push({id:item.courseNo,teacher:(item.teacher||'').replace(/\s+简介\s*$/,''),...publishedTimes(item)});
          }
        }
      }
      const result=solveTimetables(draft,extra,{preference,dayOff:+day.value,campus:campus.value,
        skipEarly:early.checked,teacher:teacher.value});
      if(!live())return;
      const {solutions,outcomes,weeks,limited}=result;
      status.textContent=(limited?'已达到搜索上限，当前':'')+(solutions?
        '找到 '+solutions+' 套已知时段无冲突的课表，展示前 '+outcomes.length+' 套。按 '+weeks+' 周计算，未知考试、校区通勤及选课资格需另核对。':
        '暂无满足条件的组合。可增加备选，或调整留空日和早八限制。');
      if(!solutions)return;
      const descriptions:string[]=[];
      outcomes.forEach(({plan,metrics,gaps,changes},i)=>{
        const row=make('section');
        const title='方案 '+(i+1)+' · 换 '+changes+' 个班';
        const meta='周均早八 '+metrics.early.toFixed(1)+' 次 · 空闲 '+metrics.free.toFixed(1)+' 天 · 跨校区 '+
          (metrics.unknownCampus?'待核对':metrics.trips.toFixed(1)+' 次')+' · 空档 '+gaps.toFixed(1)+' 节';
        descriptions.push(title+' '+meta);
        const courses=make('details');
        courses.append(make('summary','查看班次 · '+plan.courses.length+' 门'));
        for(const c of plan.courses)courses.append(make('p',c.name+' · '+c.id+' · '+(c.teacher||'待核实')+
          ' · '+c.slots.map(s=>'周'+'一二三四五六日'[s.day-1]+' '+s.start+'–'+s.end+' 节').join('、')));
        const use=button('加入对比并试排',()=>{
          if(live())input.add(structuredClone(plan));
        });
        use.disabled=!changes || input.saved.length+1>=maxScenarios;
        if(!changes)use.textContent='当前班次';
        else if(use.disabled)use.textContent='对比方案已满';
        row.append(make('b',title),make('p',meta),courses,use);
        list.append(row);
      });
      if(!offline){
        const reply=make('p');
        const explain=button('DeepSeek 解读指标',()=>{});
        explain.onclick=e=>{
          if(!e.isTrusted||!live())return;
          explain.dispatchEvent(new CustomEvent('selection-explain',{bubbles:true,
            detail:{text:preference+'\n'+descriptions.join('\n'),reply}}));
        };
        list.append(explain,make('small','仅在点击时发送偏好和汇总指标，需启用 DeepSeek 与校园摘要。'),reply);
      }
    }catch(e){
      if(live())status.textContent=e instanceof Error?e.message:'无法生成课表，请核实草稿。';
    }finally{
      if(live()){solve.disabled=more.disabled=false;cancel.hidden=true;}
    }
  }
  return root;
}
