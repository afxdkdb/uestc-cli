// Mounted in the degree panel. Only explicit generation can start a paid request.
export const degreeAdvisor = String.raw`
  function degreeAdvisor(module, courses, groups, earned, required, goal, breakdown) {
    const seq = fetchId, account = owner;
    const priorities = [['graduate','毕业要求优先'],['balanced','均衡安排'],['gpa','绩点优先']];
    const focus = select(priorities,'graduate','规划侧重');
    const current = String(currentTerm());
    const term = select([], '', '规划学期');
    const heading = node('h3','智能规划','degree-headline');
    heading.prepend(icon('sparkle'));
    const settings = btn('DeepSeek 设置',helper.openSettings,'advisor-settings');
    settings.hidden = !!state.mode;
    const generate = btn('生成规划',run,'primary advisor-go');
    generate.prepend(icon('sparkle'));
    const message = el('div',{className:'advisor-status',role:'status'});
    const result = box('advisor-output');
    const panel = box('degree-advisor',box('advisor-head',heading,settings),
      node('p','结合已选课程、培养方案和绩点目标，安排学习重点和后续选课。'),
      box('advisor-controls',term,focus,generate),
      node('small',state.mode ? '当前模式仅生成本地建议。' :
        '点击生成时，若已启用 DeepSeek 和「发送相关校园摘要」，将发送脱敏学业摘要，可能消耗 API 额度。'),
      message,result);
    let revision = 0;
    const live = () => seq === fetchId && account === owner && !layout.private &&
      view === 'degree' && modal.open && panel.isConnected;
    function populate(terms) {
      const initial = terms.find(t=>String(t.id)===current) ||
        terms.find(t=>t.label===state.calendarLabel);
      const id = String(initial?.id || (/^\d{1,10}$/.test(current) ? current : ''));
      const options = terms.map(t=>el('option',{value:t.id,text:termTitle(t.label)}));
      if (!initial) options.unshift(el('option',{value:id,text:id ? '当前课表学期' : '教务默认学期'}));
      term.replaceChildren(...options);
      term.value = id;
    }
    populate(termList);
    if (!termList.length && state.mode !== 'offline' && !layout.private) {
      generate.disabled = term.disabled = true;
      requestAnimationFrame(async () => {
        try {
          if (!live()) return;
          const list = await get('terms');
          if (live() && Array.isArray(list) && list.length) {
            termList = list;
            populate(list);
          }
        } catch {
          // The reconciled response also provides an authorised semester catalogue.
        } finally {
          generate.disabled = term.disabled = false;
        }
      });
    }
    function invalidate() {
      revision++;
      result.replaceChildren();
      message.textContent = generate.disabled ? '规划条件已变更，请重新生成。' : '';
    }
    goal.element.addEventListener('input',invalidate,true);
    breakdown.addEventListener('prerequisite-change',invalidate);
    focus.onchange = term.onchange = invalidate;
    const describe = r => [r.course.name,r.course.group, numeric(r.course.credits)>0 ?
      r.course.credits+' 学分' : '',r.reason.split(' · ')[0]].filter(Boolean).join(' · ');
    const gaps = groups.map(g=>[g.title,creditDiff(numeric(g.requiredCredits),numeric(g.earnedCredits))])
      .filter(([,n])=>n>0).slice(0,10).map(([title,n])=>title+' 缺 '+n+' 学分');
    function facts(plan, preference, semester, gpa) {
      const section = (title,lines) => ({title,text:lines.join('\n'),share:true});
      return [
        section('规划依据', [semester+' · '+preference,
          '培养方案已认定 '+(earned??'未知')+'，要求 '+(required??'未知')+' 学分。'+gpa,
          '课表已选 '+plan.selected.length+' 门。其中 '+plan.matched+' 门匹配未修课程，约 '+plan.credits+' 学分，尚未认定。',
          '待确认或待核对 '+plan.pending.length+' 门，均不计入。',...gaps]),
        section('所选学期课表已选',plan.selected),
        section('不可视为已选',plan.pending.map(r=>r.status+' · '+r.name)),
        section('培养方案中的备选与限制', [...plan.ready,...plan.check].map(describe))
      ];
    }
    function render(plan,gpa,preference,semester) {
      const intro = node('strong',semester+' · '+preference);
      const tags = box('advisor-counts',
        node('span',plan.verified ? '已选 '+plan.selected.length+' 门' : '课表未获取'),
        node('span','待确认或核对 '+plan.pending.length+' 门'),
        node('span',required == null || earned == null ? '学分缺口待核对' : '学分缺口 '+creditDiff(required,earned)+' 分'));
      const advice = box('advisor-answer');
      const steps = box('advisor-steps');
      const tip = focus.value==='gpa' ? '优先看学分较少的备选，先核实考核方式和实际负担。' :
        focus.value==='balanced' ? '从不同模块各选一门比较，再核对时间冲突。' :
        '优先核对未完成的必修课，再补足选修模块。';
      const step = (title,body) => steps.append(box('advisor-step',node('b',title),node('span',body)));
      step('本学期',!plan.verified ? '无法确认已选班次，请先核对课表。以下仅按培养方案列出备选。' :
        plan.selected.length ? plan.selected.join('、')+'。'+ (plan.matched ?
        '其中 '+plan.matched+' 门匹配未修课程，约 '+plan.credits+' 学分，尚未认定。' :
        '暂未匹配到可估算的未修学分。') : '课表中暂无已确认的课程。');
      if (plan.pending.length) step('先核对',plan.pending.map(r=>r.name+'（'+r.status+'）').join('、'));
      step('下一步', (gpa ? gpa+' ' : '')+(plan.ready.length ? tip :
        '暂无可直接推荐的备选。请在下方「未修清单」核对修读状态和先修条件。'));
      if (gaps.length) step('模块缺口',gaps.slice(0,3).join('、')+'。上下级模块可能重叠。');
      if (plan.ready.length) step('备选课程',plan.ready.slice(0,3).map(describe).join('\n'));
      if (plan.check.length) step('需核实',plan.check.slice(0,3).map(describe).join('\n'));
      result.replaceChildren(intro,tags,advice,steps,
        node('small','未归属学期的记录不计入。开课、限选和学分认定以教务系统为准。规划不会代你选退课。'));
      return advice;
    }
    async function run() {
      if (!live() || generate.disabled) return;
      const token = ++revision;
      const active = () => live() && revision === token;
      const id = term.value;
      const preference = focus.selectedOptions[0].textContent;
      const gpa = goal.snapshot();
      generate.disabled = true;
      panel.setAttribute('aria-busy','true');
      result.replaceChildren();
      message.textContent = '正在核对所选学期的课表与选课记录…';
      try {
        let rows = null;
        if (state.mode !== 'offline') {
          try {
            rows = await get('elect-results',id ? {term:id} : {});
          } catch (e) {
            if (e.name === 'AbortError') {
              if (active()) message.textContent = '已取消规划。';
              return;
            }
          }
        }
        if (!active()) return;
        const plan = module.academicPlan(courses,id,rows,focus.value,prefs.prereqs,degreeProof());
        if (plan.scoped && !termList.length && rows.schedules?.length) {
          termList = rows.schedules.map(t=>({id:t.semesterId,label:t.label}));
          populate(termList);
          if (termList.some(t=>t.id===rows.semesterId)) term.value = rows.semesterId;
        }
        const semester = term.selectedOptions[0].textContent;
        const advice = render(plan,gpa,preference,semester);
        if (!plan.verified || state.mode) {
          message.textContent = '本地规划 · '+(!plan.verified ? '所选学期课表未获取，未调用 DeepSeek' : '演示数据');
          return;
        }
        message.textContent = '已生成本地规划，正在检查 DeepSeek 设置…';
        const prompt = '请按「'+preference+'」为我做学业规划。用三小段中文纯文本，分别给出本学期学习重点、下一学期备选顺序和需要核实的风险，约 300 字。'+
          '结合已选课程、模块学分缺口和已填写的绩点目标说明具体理由。只从摘要中的备选课程推荐，先修或修读不明的仅提示核实。'+
          '不重复推荐已选课，不把待核对课程当作已选，不把在修学分计为已认定，不累加嵌套模块缺口。不得推测开课、资格、课表冲突、课程难度或保证毕业。';
        const reply = await helper.advise(facts(plan,preference,semester,gpa),prompt,active,()=>{
          message.textContent = 'DeepSeek 正在分析，先看看下方的本地核对结果…';
        });
        if (!active()) return;
        if (reply.answer) {
          message.textContent = 'DeepSeek · 智能规划';
          advice.textContent = reply.answer;
        } else {
          message.textContent = '本地规划 · '+(reply.reason || 'DeepSeek 暂不可用');
        }
      } catch {
        if (active()) message.textContent = result.childElementCount ?
          '本地规划 · DeepSeek 暂不可用' : '暂时无法生成规划，请稍后再试。';
      } finally {
        generate.disabled = false;
        panel.removeAttribute('aria-busy');
      }
    }
    return panel;
  }
`;
