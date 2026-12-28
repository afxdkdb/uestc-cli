export const academicHub = String.raw`
  const subjects = ['数学', '专业', '外语', '通识', '实践', '其他'];
  function subject(r) {
    const text = r.courseName || '';
    return (
      prefs.subjects?.[gradeKey(r)] ||
      (/数学|概率|代数|统计|微积分|离散|几何|复变|随机过程/.test(text)
        ? '数学'
        : /英语|日语|德语|法语|外语|英文/.test(text)
          ? '外语'
          : /实验|实践|实习|课程设计|实训/.test(text)
            ? '实践'
            : /通识|体育|思政|思想|马克思|形势|历史|创新创业|劳动教育/.test(text + ' ' + r.courseType)
              ? '通识'
              : /专业|计算机|软件|程序|算法|数据|电路|网络|信息|编译|操作系统|信号/.test(text + ' ' + r.courseType)
                ? '专业'
                : '其他')
    );
  }
  function weightedImpact(rows) {
    const valid = rows.filter((r) => numeric(r.gpa) !== null && numeric(r.credit) > 0);
    const weight = valid.reduce((a, r) => a + Number(r.credit), 0);
    const total = valid.reduce((a, r) => a + Number(r.credit) * Number(r.gpa), 0);
    return valid
      .filter((r) => weight > Number(r.credit))
      .map((r) => ({ r, impact: total / weight - (total - r.credit * r.gpa) / (weight - r.credit) }))
      .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));
  }
  function gradeChartTitle(name, glyph) {
    const heading = node('h3',name,'gd-title');
    heading.prepend(icon(glyph));
    return heading;
  }
  function gradeReadout() {
    return el('output',{className:'gd-readout','aria-live':'polite'});
  }
  function radar(values) {
    // SVG keeps the chart crisp under Windows scaling and follows theme changes in place.
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('class','score-radar');
    svg.setAttribute('viewBox','-180 -146 360 292');
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label',subjects.map((v,i) => v + ' ' + values[i]).join('，'));
    function shape(tag, attrs) {
      const part = document.createElementNS(svg.namespaceURI,tag);
      for (const [key,value] of Object.entries(attrs)) part.setAttribute(key,String(value));
      svg.append(part);
      return part;
    }
    const point = (i,r) => [Math.sin(i*Math.PI/3)*r,-Math.cos(i*Math.PI/3)*r];
    for (let i=5;i>0;i--) {
      shape('polygon',{points:subjects.map((_,j)=>point(j,i*20)).join(' '),class:'gd-ring'});
    }
    const points = [];
    subjects.forEach((k,i) => {
      const [x2,y2] = point(i,100);
      shape('line',{x1:0,y1:0,x2,y2});
      const [x,y] = point(i,i%3 ? 146 : 123);
      shape('text',{x,y:y-4}).textContent=k;
      shape('text',{x,y:y+13,class:'gd-value'}).textContent=values[i];
      if (values[i] !== '—') points.push(point(i,Math.max(0,Math.min(100,+values[i]))));
    });
    if (points.length>=3) shape('polygon',{points:points.join(' '),class:'gd-trace'});
    for (const [cx,cy] of points) shape('circle',{cx,cy,r:4});
    return svg;
  }
  function flagsFor(rows){
    const codes = new Map();
    for(const r of rows)if(r.courseCode){
      if(!codes.has(r.courseCode))codes.set(r.courseCode,new Set());
      codes.get(r.courseCode).add(r.semester);
    }
    return rows.flatMap(r=>{
      const n=numeric(mark(r)),tags=[];
      if(n!==null?n<60:/不及格|未通过|不合格/.test(mark(r)))tags.push('未通过');
      if(r.resit && !['--','—'].includes(r.resit))tags.push('补考 '+r.resit);
      if(/重修/.test(r.courseType))tags.push('重修');
      else if(codes.get(r.courseCode)?.size>1)tags.push('跨学期同课号，核对是否重修');
      return tags.length?[[r.courseName,r.semester,tags.join(' · ')]]:[];
    });
  }
  function scenarioPanel(rows,summary){
    const panel=el('details',{className:'desk-box desk-sensitive grade-deep'},[node('summary','学业分析 · 目标反推、情景预测与课程对比')]);
    panel.ontoggle=()=>{
      if(!panel.open||panel.children.length>1)return;
      const total=summary.find(r=>r.isTotal);
      const number=(v,min,max)=>inp('number',v??'',{min,max,step:'any'});
      const start=number(total?.gpa,0,10), weight=number(total?.totalCredits,0,600),
        goal=number('',0,10), extra=number('',0.1,120), expected=number('',0,10), scale=number(4,1,10);
      const result=gradeReadout();
      result.textContent='填写目标绩点、新增学分和预计学期绩点，查看预测结果。';
      function calculate(){
        const [g,w,t,c,a,m]=[start,weight,goal,extra,expected,scale].map(x=>x.valueAsNumber);
        if(![start,weight,goal,extra,expected,scale].every(x=>x.value&&x.validity.valid)||Math.max(g,t,a)>m)
          return result.textContent='请核对绩点上限及各项数值。';
        const need=(t*(w+c)-g*w)/c;
        result.textContent='预测累计绩点 '+((g*w+a*c)/(w+c)).toFixed(3)+' · '+
          (need>m?'按当前上限，本学期无法达到目标':need<=0?'目标已覆盖':'本学期加权绩点至少需 '+(Math.ceil(need*1000-1e-9)/1000).toFixed(3));
      }
      for(const field of [start,weight,goal,extra,expected,scale])field.oninput=calculate;
      const tests=flagsFor(rows);
      const options=rows.map((r,i)=>[String(i),r.courseName+' · '+r.semester]);
      const left=select(options,'0','第一门课'),right=select(options,rows.length>1?'1':'0','第二门课');
      const comparison=box('gd-comparison');
      left.onchange=right.onchange=()=>{
        const selected=[rows[+left.value],rows[+right.value]];
        comparison.replaceChildren(table(['课程','学分','分数','绩点'],selected.map(r=>[r.courseName,r.credit,mark(r),r.gpa])));
        if (selected.every(r=>numeric(mark(r))!==null)) {
          comparison.querySelectorAll('tbody tr').forEach((row,i)=>{
            const bar = node('i','','gd-bar');
            bar.setAttribute('aria-hidden','true');
            bar.style.width = Math.min(100,Number(mark(selected[i]))) + '%';
            row.cells[0].append(bar);
          });
        }
      };
      left.onchange();
      const score=number('',0,100),portion=number('',0,99.9),desired=number('',0,100),lineText=gradeReadout();
      lineText.textContent='填写已有成绩、考核占比和目标总评，计算剩余考核分数。';
      score.oninput=portion.oninput=desired.oninput=()=>{
        if(![score,portion,desired].every(x=>x.value&&x.validity.valid))return lineText.textContent='请核对百分制分数与占比。';
        const n=(100*desired.value-score.value*portion.value)/(100-portion.value);
        lineText.textContent=n>100?'当前权重下无法达到目标':'剩余考核至少需 '+(Math.ceil(Math.max(0,n)*100-1e-9)/100).toFixed(2)+' 分';
      };
      panel.append(
        box('gd-grid',
          box('gd-section',gradeChartTitle('学期绩点预测','sparkle'),
            box('gd-form',label('累计绩点',start),label('已计学分',weight),label('目标绩点',goal),
              label('绩点上限',scale),label('新增学分',extra),label('预计学期绩点',expected)),
            result,help('请按培养方案核对计绩学分和绩点上限。预测值仅供参考。')),
          box('gd-section',gradeChartTitle('按课程权重反推分数','sliders'),
            box('gd-form',label('已有成绩',score),label('占比 %',portion),label('目标总评',desired)),
            lineText, help('按百分制计算，剩余考核占比等于 100% 减去已有考核的占比。')),
          box('gd-section',gradeChartTitle('对比课程','layers'),box('gd-choices',left,right),comparison),
          box('gd-section',gradeChartTitle('未通过、补考与重修核对','tasks'),
            tests.length ? table(['课程','学期','需核对'],tests) :
              box('gd-checked',icon('check'),'当前明细未发现相关标记。'))
        ),
        btn('打印学业分析 / 保存 PDF',()=>gradeReport(rows),'gd-print')
      );
    };
    return panel;
  }
  function gradeReport(rows) {
    if (layout.private) return notifyUI('请先退出隐私模式再打印成绩。');
    const content = box(
      'print-record',
      node('h1', '学期成绩报告'),
      help('加权绩点估算 '+avg(rows,r=>r.gpa,r=>r.credit)+' · 加权分数 '+avg(rows,mark,r=>r.credit)),
      table(['类别','目标学分','已认定','缺口'],Object.entries(prefs.creditPlan||{}).map(([k,v])=>
        [k,v.target,v.done,v.target&&v.done?Math.max(0,v.target-v.done):'待核对'])),
      table(['课程','学期','重点核对'],flagsFor(rows)),
      help('个人学习记录 · ' + nowDay + ' · 仅含当前筛选结果，非官方成绩单'),
      table(
        ['学期', '课程名称', '类别', '学分', '成绩', '绩点'],
        rows.map((r) => [r.semester, r.courseName, subject(r), r.credit, mark(r), r.gpa])
      )
    );
    document.body.append(content);
    document.body.classList.add('printing-scores');
    try {
      window.print();
    } finally {
      content.remove();
      document.body.classList.remove('printing-scores');
    }
  }
  function advancedGrades(rows, summary) {
    const panel = el('details', { className: 'desk-box deep-grades grade-deep' }, [
      node('summary', '学科雷达、学期对比与毕业规划'),
    ]);
    const populate = () => {
      if (!panel.open) return;
      panel.removeEventListener('toggle', populate);
      setupGradeAnalysis(panel, rows, summary);
    };
    panel.addEventListener('toggle', populate);
    return panel;
  }
  function reviewForecast(rows){
    const result=box('learn-list');
    const wrapper=el('details',{className:'gd-goals desk-sensitive'},[
      node('summary','重修影响与奖学金目标'),
      help('使用当前筛选内有绩点和学分的记录，重复修读分别计入。目标由你设置，未核验评奖资格或学校重修政策。'),
      result,btn('按课程测算期末分数',()=>open('dossier'))]);
    const valid=rows.filter(r=>numeric(r.gpa)!==null&&numeric(r.gpa)<=10&&numeric(r.credit)>0);
    if(!valid.length){
      result.append(help('暂无可用于估算的成绩。'));
      return wrapper;
    }
    const scores=valid.map(r=>({credit:+r.credit,gpa:+r.gpa}));
    const pick=select(valid.map((r,i)=>[i,r.courseName+' · '+r.semester+' · 原绩点 '+r.gpa]),0,'模拟重修课程');
    const expected=inp('number',4,{min:0,max:10,step:0.01});
    const minimum=inp('number',3.5,{min:0,max:10,step:0.01});
    const status=box('learn-list');
    wrapper.ontoggle=async()=>{
      if(!wrapper.open||result.childElementCount)return;
      try{
        const module=await feature('degree');
        if(!wrapper.isConnected||layout.private||result.childElementCount)return;
        const compare=()=>{
          const impact=module.retakeImpact(scores,+pick.value,expected.valueAsNumber);
          if(!impact||!minimum.value||!minimum.validity.valid||!expected.validity.valid)
            return status.replaceChildren(help('请输入有效绩点（0–10）。'));
          const goal=minimum.valueAsNumber;
          const gap=n=>n+1e-9>=goal?'已达到':'还差 '+(goal-n).toFixed(3);
          status.replaceChildren(stats([['当前估算',impact.before.toFixed(3)],['替换原成绩',impact.replace.toFixed(3)],['两次都计入',impact.includeBoth.toFixed(3)]]),
            help('目标 '+goal+' · 当前'+gap(impact.before)+' · 替换后'+gap(impact.replace)+' · 两次计入'+gap(impact.includeBoth)+
              '。仅比较绩点门槛，课程达标、排名等条件需另行核对。'));
        };
        result.append(flex(label('重修课程',pick),label('预期绩点',expected),label('目标绩点',minimum)),status);
        pick.onchange=expected.oninput=minimum.oninput=compare;
        compare();
      }catch{result.append(help('暂时无法加载测算模块。'));}
    };
    return wrapper;
  }
  function setupGradeAnalysis(panel, rows, summary) {
    const group = (list) => avg(list, mark, (r) => r.credit);
    const sum = (list) => list.reduce((n, r) => n + (numeric(r.credit) || 0), 0);
    const columns = subjects.map((k) => rows.filter((r) => subject(r) === k));
    const means = columns.map(group);
    const list = box('gd-credits');
    const choose = select(
      rows.map((r, i) => [String(i), r.courseName + ' · ' + r.semester]),
      '0',
      '学科归类课程'
    );
    const category = select(
      subjects.map((s) => [s, s]),
      subject(rows[0]),
      '学科类别'
    );
    choose.onchange = () => (category.value = subject(rows[+choose.value]));
    const reclass = btn('保存学科', () => {
      (prefs.subjects ??= {})[gradeKey(rows[+choose.value])] = category.value;
      save();
      const next = advancedGrades(rows, summary);
      panel.replaceWith(next);
      next.open = true;
    });
    const credits = prefs.creditPlan || {};
    const inputs = [];
    subjects.forEach((k, i) => {
      const accepted = columns[i].filter(
        (r) => numeric(mark(r)) >= 60 || /^(合格|通过|优|优秀|良|良好|中|中等|及格)$/.test(mark(r))
      );
      const target = inp('number', credits[k]?.target ?? '', {
        min: 0,
        max: 500,
        step: 0.5,
        placeholder: '要求',
        'aria-label': k + '要求学分',
      });
      const done = inp('number', credits[k]?.done ?? '', {
        min: 0,
        max: 500,
        step: 0.5,
        placeholder: '已认定',
        'aria-label': k + '认定学分',
      });
      const rest = node('small','','gd-remaining');
      const calc = () =>
        (rest.textContent =
          +target.value>0 && done.value ? Math.min(100,100*done.value/target.value).toFixed(1)+'% · 还差 '+Math.max(0,target.value-done.value)+' 学分':'待填写');
      target.oninput = done.oninput = calc;
      calc();
      list.append(box('gd-credit',
        box('gd-credit-head',node('b',k),node('span','筛选内及格 ' + sum(accepted).toFixed(1) + ' 学分')),
        box('gd-choices',label('要求学分',target),label('认定学分',done)),rest));
      inputs.push([k, target, done]);
    });
    const report = btn('打印 / 保存 PDF', () => gradeReport(rows), 'gd-print');
    const byTerm = Array.from(new Set(rows.map((r) => termKey(r.semester))))
      .sort()
      .reverse()
      .map((k) => {
        const records = rows.filter((r) => termKey(r.semester) === k);
        const official = summary.find((r) => !r.isTotal && termKey(r.schoolYear + ' ' + r.semester) === k);
        return [
          termTitle(k),
          records.length,
          sum(records).toFixed(1),
          group(records),
          official?.gpa ||
            avg(
              records,
              (r) => r.gpa,
              (r) => r.credit
            ),
        ];
      });
    const impact = weightedImpact(rows);
    const creditsPanel = el('details',{className:'gd-goals'},[
      el('summary',{},[icon('cap'),'毕业要求 · 按培养方案填写',icon('chevron')]),
      help('课程按名称初分，可在雷达图下方调整。及格记录可能含重修，剩余学分按手动填写的认定学分计算。'),
      list,
      btn('保存分类学分', () => {
        if (inputs.some(([, t, d]) => !t.validity.valid || !d.validity.valid))
          return notifyUI('请核对学分范围和步长');
        prefs.creditPlan = Object.fromEntries(inputs.map(([k, t, d]) => [k, { target: t.value, done: d.value }]));
        save();
        notifyUI('学分规划已保存');
      },'primary')
    ]);
    const target = inp('number', 85, { min: 0, max: 100, step: 0.1 }),
      future = inp('number', 12, { min: 0.5, max: 500, step: 0.5 }),
      answer = gradeReadout();
    const valid = rows.filter((r) => numeric(mark(r)) !== null && numeric(r.credit) > 0);
    const calc = () => {
      const required =
        ((sum(valid) + Number(future.value)) * Number(target.value) -
          valid.reduce((s, r) => s + r.credit * mark(r), 0)) /
        Number(future.value);
      answer.textContent =
        !valid.length || !target.value || !future.value || !target.validity.valid || !future.validity.valid
          ? '请核对目标、剩余学分及已有成绩'
          : required > 100
            ? '即使剩余科目全部满分也无法达到该目标'
            : '剩余科目所需加权均分 ' + Math.max(0, required).toFixed(2) + ' 分（按当前筛选的百分制课程估算）';
    };
    target.oninput = future.oninput = calc;
    calc();
    panel.append(
      box('gd-grid',
        box('gd-section',gradeChartTitle('学科雷达','layers'),radar(means),
          help('按当前筛选课程的学分加权，未出分和非数字成绩不参与计算。'),
          box('gd-choices gd-subject',choose,category,reclass)),
        box('gd-section',gradeChartTitle('对比学期','calendar'),
          table(['学期','门数','学分','均分','GPA'],byTerm),
          help('学期 GPA 优先采用教务汇总，无汇总时按当前明细估算。')),
        box('gd-section',gradeChartTitle('对绩点影响最大的课程','book'),
          impact.length ? table(['课程','单科绩点','对均值的影响'],
            impact.slice(0,6).map(({r,impact})=>[r.courseName,r.gpa,(impact>=0?'+':'')+impact.toFixed(3)]))
            : help('至少需要两门已提供绩点与学分的课程。'),
          help('影响值为当前加权绩点减去不计该课时的加权绩点，含重修记录。')),
        box('gd-section',gradeChartTitle('目标均分反推','sliders'),
          box('gd-choices',label('目标总均分',target),label('待修学分',future)),answer)
      ),
      reviewForecast(rows),creditsPanel,report
    );
  }
  panels.grad = () => {
    const term = inp('text', '', { placeholder: '学期编号或名称（可选）', maxLength: 40 });
    const out = box('desk-sensitive');
    let request = 0;
    const load = async (mode) => {
      const n = ++request,
        seq = fetchId;
      out.replaceChildren(help('正在查询研究生教务系统…'));
      try {
        const data = await get('graduate', { mode, term: term.value.trim() });
        if (n !== request || seq !== fetchId) return;
        out.replaceChildren();
        if (!data.count) return out.append(help('本次没有返回记录，请核对学期或教务系统。'));
        if (mode === 'grades') {
          const rows = data.items.map((r) => ({ ...r, finalScore: r.score }));
          out.append(
            advancedGrades(rows, []),
            table(
              ['学期', '课程', '学分', '成绩', '绩点'],
              rows.map((r) => [r.semester, r.courseName, r.credit, r.score, r.gpa])
            )
          );
        } else if (mode === 'schedule') {
          out.append(
            table(
              ['课程', '教师', '地点', '周次', '节次'],
              data.courses.map((r) => [
                r.courseName,
                r.teacher,
                r.room,
                r.weeksText || r.weeks?.join('、'),
                r.slots
                  ?.map((x) => '周' + x.dayOfWeek + ' 第' + x.startSection + '–' + x.endSection + '节')
                  .join('、'),
              ])
            )
          );
        } else
          out.append(
            table(
              ['课程', '日期', '时间', '地点', '座位'],
              data.exams.map((r) => [r.courseName, r.date, r.timeRange, r.address, r.seat])
            )
          );
      } catch (e) {
        if (n === request && seq === fetchId) out.replaceChildren(help('查询未完成 · ' + e.message));
      }
    };
    main.append(
      help('使用当前登录账号只读查询，学期参数仅用于课表。'),
      flex(
        term,
        btn('研究生课表', () => load('schedule')),
        btn('研究生考试', () => load('exams')),
        btn('研究生成绩', () => load('grades'))
      ),
      out
    );
  };

  function buildingOf(place) {
    return (
      String(place || '')
        .match(/[\u4e00-\u9fa5]{1,8}(?:楼|馆|中心)/)?.[0]
        ?.replace(/^.*校区/, '') || ''
    );
  }
  function freeSessions(day, hours) {
    const result = [];
    const scheduled = planningRows().filter((r) => r.date === day && !r.done);
    for (const [i, t] of PERIODS) {
      if (day < nowDay || (day === nowDay && t < nowTime)) continue;
      const end = minute(t) + hours * 60;
      if (end > minute(PERIODS.at(-1)[1]) + 45) continue;
      const last = PERIODS.findLast(([, s]) => minute(s) < end);
      if (!last) continue;
      if (scheduled.some((r) => !r.from || !r.to || (minute(r.from) < end && minute(r.to) > minute(t)))) continue;
      const next = scheduled.find((r) => r.kind === '课程' && minute(r.from) >= end);
      result.push({
        first: String(i),
        last: String(last[0]),
        date: day,
        from: t,
        to: clock(end),
        near: buildingOf(next?.place),
      });
    }
    return result;
  }
  function roomTimeline(name, query, first, last, slots) {
    const group = box('room-track');
    if (slots) {
      for (const [i, start] of PERIODS) {
        const taken = slots.get(Number(i));
        const selected = i >= +first && i <= +last;
        group.append(node('span', i + ' ' + start + ' · ' + (taken || '未排课'),
          'room-slot' + (taken ? ' occupied' : '') + (selected ? ' selected' : '')));
      }
      return el('details', {}, [
        node('summary', name + ' · 全天节次'),
        group,
        help('描边为所选节次。考区按公告范围避开，实际开放情况以现场为准。'),
      ]);
    }
    for (const [i, start] of PERIODS) {
      const selected = i >= +first && i <= +last;
      const button = btn(
        i + ' ' + start + ' · ' + (selected ? '可用' : '查空闲'),
        async () => {
          button.disabled = true;
          try {
            const result = await get('rooms', { ...query, sections: String(i) });
            const found = result.rooms.find((r) => Object.values(r).some((x) => x === name));
            const free = found && !/已占用|不可用|使用中|不空闲|未知|待定/.test(String(found['状态'] || ''));
            button.textContent = i + ' ' + start + ' · ' + (free ? '可用' : '待核实');
            button.classList.toggle('available', !!free);
          } catch {
            button.textContent = i + ' · 重试';
          } finally {
            button.disabled = false;
          }
        },
        selected ? 'available' : ''
      );
      group.append(button);
    }
    return el('details', {}, [
      node('summary', name + ' · 全天节次'),
      group,
      help('点击单节查询。未返回的教室标为待核实，教学节次以外的开放时间请以现场为准。'),
    ]);
  }
`;
