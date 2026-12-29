import type { PlannerInput } from '../../modules/course-planner.js';
import { maxScenarios, publishedTimes, type Preference, type Scenario } from '../../modules/semester-plans.js';
import { solveTimetables } from '../../modules/timetable-solver.js';

import { selectionOptions } from '../../modules/selectionInsight.js';

type Selection = {
  rejected:string;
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
  const friday=make('input'),strict=make('input');
  friday.type=strict.type='checkbox';
  const fridayLabel=make('label','周五下午及晚上留空'),strictLabel=make('label','仅保留班车可达且衔接校区明确的方案');
  fridayLabel.prepend(friday);
  strictLabel.prepend(strict);
  const maximum=make('select');
  maximum.setAttribute('aria-label','连续节次限制');
  maximum.add(new Option('不限连续节次','0'));
  for(const n of [2,3,4,5,6,8])maximum.add(new Option('最多连续 '+n+' 节',String(n)));
  function duration(name:string,initial:number,min:number,max:number){
    const n=make('input');
    n.type='number';n.value=String(initial);n.min=String(min);n.max=String(max);n.step='1';
    n.setAttribute('aria-label',name);
    const label=make('label',name);
    label.append(n);
    return {n,label};
  }
  const walk=duration('到站步行（分）',10,0,90),journey=duration('乘车至教室（分）',60,1,240);
  const status=make('p');
  status.setAttribute('role','status');
  const list=make('div');
  list.className='learn-list';
  const tools=make('div');
  tools.className='scenario-tools';
  const solve=button('本地生成课表',()=>void run(false));
  const more=button('查齐同课班次并生成',()=>void run(true));
  more.hidden=offline;
  more.dataset.replace='true';
  const extra:NonNullable<PlannerInput['alternatives']>=[];
  const published:Record<string,string>[]=[];
  const rejected=new Set(input.rejected?[input.rejected]:[]);
  const hold=make('input');
  hold.type='checkbox';hold.checked=true;
  const lock=make('label','排除落选班时，锁定其余主班');
  lock.prepend(hold);
  const sectionList=make('details');
  sectionList.open=!!input.rejected;
  sectionList.className='learn-tools';
  function preview(focusId?:string){
    const groups=selectionOptions(draft,extra,published,rejected);
    sectionList.replaceChildren(make('summary','主选与备选 · '+groups.length+' 门'+(rejected.size?' · 排除 '+rejected.size+' 班':'')),
      make('p','勾选已落选或不想选的教学班，再点生成课表。优先参考已知报名与容量之比，再比较同教师历史最低权重的最高值。保底仅指第二备选，未知数据保持原序。'),
      make('small','历史仅统计草稿已收录的班次。现有报名、历史权重均不能折算为录取概率。缺班次时可查齐同课班次。'),lock);
    for(const group of groups){
      const row=make('section');
      row.className='learn-block';
      const info=group.terms.map(t=>t.term+' · '+t.count+' 班').join('，');
      row.append(make('b',group.name),make('p',info?'历史收录 '+info:'暂无历史班次记录'));
      for(const c of group.choices){
        const tier=c.main?'主选':rejected.has(c.id)?'已排除':!c.valid?'时段待核对':group.reserve===c.id?'优先备选':group.backup===c.id?'保底备选':'其他班次';
        const wrap=make('label',[tier,c.id,c.teacher||'教师待定',c.campus||'校区待定',c.time].filter(Boolean).join(' · '));
        const skip=make('input');
        skip.type='checkbox';skip.checked=rejected.has(c.id);
        skip.setAttribute('aria-label','排除 '+c.id);
        skip.onchange=()=>{
          if(skip.checked)rejected.add(c.id);else rejected.delete(c.id);
          reset();
          preview(c.id);
        };
        if(focusId===c.id)queueMicrotask(()=>skip.focus({preventScroll:true}));
        wrap.prepend(skip);
        row.append(wrap,make('p',c.demand.label+(c.scores.length?
          ' · 同教师最低权重 '+Math.min(...c.scores)+'–'+Math.max(...c.scores)+'（'+c.scores.length+' 条）':' · 无同教师历史')));
      }
      sectionList.append(row);
    }
  }
  preview();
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
  for(const field of [hold,teacher,campus,day,early,friday,maximum,strict,walk.n,journey.n])field.oninput=()=>reset();
  root.ontoggle=()=>{
    if(root.open)status.before(tools);
    else{reset();tools.remove();}
  };
  tools.append(teacher,campus,day,avoid,fridayLabel,maximum,walk.label,journey.label,strictLabel,solve,more,cancel);
  root.append(heading,make('p','将意向课程加入草稿，自动组合备选班次。保留所有课程和预排课，排除未排完整的班次。按上方比较偏好排序，毕业优先时尽量保留原班。连续节次按节号计算，跨午休也计入。班车按周内及周末参考时刻估算，节假日和临时调整请另行核实。'),make('small','均衡学习降低单日高峰，科研优先保留工作日整上午或整下午，考研优先保留每周同一时间的工作日双节空档。通勤优先按跨校区时长及已知同校区换楼每次 10 分钟估算，不含等车。'),sectionList,status,list);
  // Only mount form controls when visible. A dropped-section launch opens it immediately.
  if(input.rejected)status.before(tools);
  async function run(online:boolean){
    reset();
    if(online&&!term){status.textContent='请先选择本方案的学期。';return;}
    if([walk.n,journey.n].some(n=>!n.value||!n.validity.valid)){status.textContent='到站步行需为 0–90 分钟，乘车至教室需为 1–240 分钟。';return;}
    solve.disabled=more.disabled=true;
    cancel.hidden=false;
    const task=controller=new AbortController();
    const live=()=>root.isConnected && !task.signal.aborted && controller===task && !!root.closest('dialog[open]');
    try{
      if(online){
        const pool=draft.courses.filter(c=>c.platform!=='fixed' && (!hold.checked || !rejected.size || rejected.has(c.id)));
        const additions:typeof extra=[],observations:typeof published=[];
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
            observations.push(item);
            additions.push({id:item.courseNo,teacher:(item.teacher||'').replace(/\s+简介\s*$/,''),...publishedTimes(item)});
          }
        }
        if(!live())return;
        if(pool.length){
          published.splice(0,published.length,...observations);
          extra.splice(0,extra.length,...additions);
          preview();
        }
      }
      const until=performance.now()+650;
      const result=solveTimetables(draft,extra,{preference,dayOff:+day.value,campus:campus.value,
        skipEarly:early.checked,teacher:teacher.value,fridayFree:friday.checked,maxPeriods:+maximum.value,
        rejected:[...rejected],preserveOthers:hold.checked,deadline:()=>performance.now()>until,
        strictBus:strict.checked,walk:walk.n.valueAsNumber,journey:journey.n.valueAsNumber});
      if(!live())return;
      const {solutions,outcomes,weeks,limited}=result;
      status.textContent='考察 '+result.visited+' 个分支 · 剪枝 '+result.pruned+' 次。'+(limited?'已达到搜索上限，当前':'')+(solutions?
        '已评估 '+solutions+' 套已知时段无冲突的课表，展示前 '+outcomes.length+' 套。按 '+weeks+' 周计算，未知考试、校区通勤及选课资格需另核对。':
        '暂无满足条件的组合。可增加备选，或调整留空日、连续节次和班车限制。');
      if(!solutions)return;
      const descriptions:string[]=[];
      outcomes.forEach(({plan,metrics,gaps,changes,commute},i)=>{
        const row=make('section');
        const title=(rejected.size?'替换方案 ':'方案 ')+(i+1)+' · 换 '+changes+' 个班';
        const meta='周均早八 '+metrics.early.toFixed(1)+' 次 · 空闲 '+metrics.free.toFixed(1)+' 天 · 跨校区 '+
          (metrics.unknownCampus?'待核对':metrics.trips.toFixed(1)+' 次')+' · 空档 '+gaps.toFixed(1)+' 节';
        const daily='周均 '+metrics.load.toFixed(1)+' 节 · 单日最多 '+metrics.peak+' 节 · 教学日最长连空 '+metrics.spare+
          ' 节 · 工作日周均空闲 '+metrics.research.toFixed(1)+' 个半天 · 固定双节自习 '+metrics.fixedPairs+
          ' 段/周 · 周均通勤 '+(metrics.unknownCampus?'校区待确认':(metrics.trips*(+walk.n.value+ +journey.n.value)+metrics.moves*10).toFixed(0)+' 分钟');
        const summary='最长连续 '+commute.longest+' 节 · 无可达班车 '+commute.missed+' 次 · 待核实衔接 '+commute.unknown+' 次';
        descriptions.push(title+' '+meta+' · '+summary+' · '+daily);
        const timetable=make('details');
        timetable.append(make('summary','核对班车 · '+summary));
        for(const ride of commute.transfers){
          timetable.append(make('p','周'+'一二三四五六日'[ride.day-1]+' 第 '+ride.after+' → '+ride.before+' 节 · '+
            ride.origin+' → '+ride.dest+' · '+(ride.bus?'最晚乘 '+ride.bus:'无可达班车')+' · 第 '+ride.weeks.join('、')+' 周'));
        }
        if(!commute.transfers.length)timetable.append(make('p','已知时段未发现跨校区衔接。未标校区的地点请手动核实。'));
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
        row.append(make('b',title),make('p',meta),make('small',daily),timetable,courses,use);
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
