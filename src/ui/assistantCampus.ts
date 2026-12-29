export const assistantCampus = String.raw`
  // A complete number token is required. Never reinterpret 十二 as 二 or 0 as a missing value.
  function assistantNumber(token){
    if(/^\d+(?:\.\d+)?$/.test(token))return Number(token);
    const value=token.replace(/两/g,'二').replace(/〇/g,'零');
    if(!/^(?:[零一二三四五六七八九]|[一二三四五六七八九]?十[一二三四五六七八九]?)$/.test(value))return NaN;
    const digit=c=>'零一二三四五六七八九'.indexOf(c);
    const [t,u]=value.split('十');
    return u===undefined?digit(t):(t?digit(t):1)*10+(u?digit(u):0);
  }
  function assistantDuration(input,atStart=false){
    const text=input.replace(/\s/g,'');
    const match=/([零〇一二两三四五六七八九十百]+|\d+(?:\.\d+)?|半)(个?半|个)?(小时|分钟)(?:([零〇一二两三四五六七八九十百]+|\d+)分(?:钟)?|(半))?/.exec(text);
    if(!match||atStart&&match.index!==0||match.index>0&&/[.\d]/.test(text[match.index-1]))return null;
    const [raw,n,half,unit,mins,tail]=match;
    const amount=n==='半'?0.5:assistantNumber(n);
    const extra=mins?assistantNumber(mins):0;
    const plus=half?.includes('半')||tail;
    const exact=unit==='小时'?(amount+(plus?0.5:0))*60+extra:amount;
    const value=Math.round(exact);
    if(Math.abs(exact-value)>1e-8)return {raw,minutes:NaN};
    if(extra>=60||unit==='分钟'&&(plus||mins)||plus&&(!Number.isInteger(amount)||mins)||
       !Number.isSafeInteger(value)||value<=0)return {raw,minutes:NaN};
    return {raw,minutes:value};
  }
  function requestedDays(text) {
    text=text.replace(/(最近|近|过去|未来|接下来(?:的)?)\s*([一二两三四五六七八九十]+)\s*天/g,
      (whole,prefix,n)=>Number.isInteger(assistantNumber(n))?prefix+assistantNumber(n)+'天':whole);
    const one = (date) => ({ from: date, to: date });
    const named = /(?:(\d{4})[-年/])?(\d{1,2})[-月/](\d{1,2})(?:日|号)?/.exec(
      text.replace(/\d{4}-\d{4}-[12]/g, '')
    );
    if (named) return one((named[1] || nowDay.slice(0, 4)) + '-' + two(+named[2]) + '-' + two(+named[3]));
    for (const [word, delta] of [
      ['今天', 0],
      ['今日', 0],
      ['明天', 1],
      ['明日', 1],
      ['大后天', 3],
      ['后天', 2],
      ['昨天', -1],
      ['昨日', -1],
    ])
      if (text.includes(word)) return one(dayShift(nowDay, delta));
    const monday = dayShift(nowDay, -weekDay(nowDay));
    const match = /(上|下|本|这)?(?:个)?(?:周|星期|礼拜)([一二三四五六日天末])?/.exec(text);
    const week = /第\s*(\d+)\s*周/.exec(text);
    if ((week && state.brief.term?.startDate) || match) {
      const numbered = week && state.brief.term?.startDate;
      const start = numbered
        ? dayShift(state.brief.term.startDate, (Number(week[1]) - 1) * 7)
        : dayShift(monday, match[1] === '下' ? 7 : match[1] === '上' ? -7 : 0);
      const weekday = numbered
        ? /^\s*(?:的\s*)?(?:周|星期|礼拜)?([一二三四五六日天末])/.exec(text.slice(week.index + week[0].length))?.[1]
        : match[2];
      if (weekday && weekday !== '末')
        return one(dayShift(start, Math.min('一二三四五六日天'.indexOf(weekday), 6)));
      return { from: weekday === '末' ? dayShift(start, 5) : start, to: dayShift(start, 6) };
    }
    if (/本月|这个月|上月|上个月|下月|下个月/.test(text)) {
      const d = new Date(nowDay + 'T00:00:00Z');
      d.setUTCMonth(d.getUTCMonth() + (/上个?月/.test(text) ? -1 : /下个?月/.test(text) ? 1 : 0), 1);
      const from = dayOf(d);
      d.setUTCMonth(d.getUTCMonth() + 1, 0);
      return { from, to: dayOf(d) };
    }
    const n = /(?:最近|近|过去|未来|接下来(?:的)?)(\d+)天/.exec(text);
    if (n) {
      const days = Math.min(92, Math.max(0, +n[1] - 1));
      return /未来|接下来/.test(text)
        ? { from: nowDay, to: dayShift(nowDay, days) }
        : { from: dayShift(nowDay, -days), to: nowDay };
    }
    return null;
  }
  function assistantTerm(q) {
    const term = state.brief.term;
    const explicit = /(\d{4})[-至](\d{4})(?:学年)?[- ]?第?([12一二])/.exec(q);
    if (explicit) return explicit[1] + '-' + explicit[2] + '-' + (/[1一]/.test(explicit[3]) ? '1' : '2');
    if (!term || !/本学期|这个?学期|当前学期|上个?学期|下个?学期/.test(q)) return '';
    const year = Number(term.academicYear?.slice(0, 4)),
      second = /2|二/.test(term.semester);
    if (!year) return '';
    if (/下个?学期/.test(q))
      return second ? year + 1 + '-' + (year + 2) + '-1' : year + '-' + (year + 1) + '-2';
    if (/上个?学期/.test(q)) return second ? year + '-' + (year + 1) + '-1' : year - 1 + '-' + year + '-2';
    return year + '-' + (year + 1) + (second ? '-2' : '-1');
  }
  const courseQuery = (q) => gradeText(q).replace(/高数/g, '高等数学').replace(/大英/g, '大学英语');
  function courseMatchRank(q, name, code) {
    const norm = courseQuery(q);
    const id = gradeText(code);
    if (id.length >= 3 && norm.includes(id)) {
      const pos = norm.indexOf(id);
      if (!/[a-z0-9]/.test(norm[pos - 1] || '') && !/[a-z0-9]/.test(norm[pos + id.length] || '')) return 3;
    }
    const full = gradeText(name);
    if (!full) return 0;
    const base = full.replace(/\(.*$/, '').replace(/(?:i{1,3}|[一二三])$/, '');
    const at = norm.indexOf(base);
    if (at < 0 || !base) return 0;
    const tail = norm.slice(at + base.length);
    if (norm.includes(full) && base !== full && !/^i{1,3}$/.test(full.slice(base.length))) return 2;
    const edition = /^\(([^)]+)\)|^(i{1,3}(?![a-z])|[一二三]|[上下](?!个?学期|课|午|周|个月|次))/.exec(tail);
    if (edition) {
      const suffix = full.slice(base.length).replace(/^\(|\)$/g, '');
      return suffix === (edition[1] || edition[2]) ? 2 : 0;
    }
    if (base !== full && base.length >= 3) return 1;
    return norm.includes(full) ? 2 : 0;
  }
  const campusCourseMatch = (q, name, code) => courseMatchRank(q, name, code) > 0;
  function assistantGradeReport(data, q) {
    const term = assistantTerm(q);
    const all = data.items || [];
    const target=/(?:绩点|gpa)(?:目标|达到|提升到|提高到|想要|想达到|到|为|是)?\s*(\d+(?:\.\d+)?)/i.exec(q);
    if(target&&/目标|达到|提升|提高|想要|我想/.test(q)){
      const rows=all.filter(r=>(!term||termKey(r.semester)===term)&&numeric(r.credit)>0&&numeric(r.gpa)!=null);
      const credits=rows.reduce((sum,r)=>sum+Number(r.credit),0);
      const total=rows.reduce((sum,r)=>sum+Number(r.credit)*Number(r.gpa),0);
      const left=/(?:还剩|剩余|还有)(?:计绩)?\s*(\d+(?:\.\d+)?)\s*学分/.exec(q);
      if(!(credits>0))return '暂无可核实的计绩学分，请打开学业规划中心手动填写。';
      const goal=Number(target[1]);
      if(!(goal>0&&goal<=10))return '请核实目标绩点和计绩学分。';
      const intro=(term||'累计')+' · 已知计绩 '+credits+' 学分，估算绩点 '+(total/credits).toFixed(2)+'，目标 '+goal+'。';
      if(!left||!(+left[1]>0))return intro+'请补充「剩余计绩 12 学分」这类条件，再反推目标。';
      const needed=(goal*(credits+Number(left[1]))-total)/Number(left[1]);
      return intro+'剩余 '+left[1]+' 学分需平均达到 '+Math.max(0,Math.ceil((needed-1e-10)*100)/100).toFixed(2)+
        '。按已有数值估算，请核对绩点上限、免修和重修规则。';
    }
    const ranks = all.map((r) => courseMatchRank(q, r.courseName, r.courseCode));
    const best = Math.max(0, ...ranks);
    const matches = best ? all.filter((_, i) => ranks[i] === best) : [];
    // Match subjects before narrowing the term. An empty intersection must not expose other grades.
    let rows = matches.length ? matches : all;
    if (!matches.length) {
      if (/\([上下]|[上下]册/.test(gradeText(q))) return '未找到对应课程，请用课程全名或课号再试。';
      const keyword = gradeText(q).replace(
        /(?:\d{4}[-至]\d{4}(?:学年)?-?第?[12一二]|帮我|你能|给出|查查|查下|看下|可以|请问|请|给我|查一下|看一下|一下|查询|看看|查看|告诉|列出|显示|总结|分析|对比|所有|各科|每门|全部|历年|各个|每个|各|科目|课程|累计|总共|综合|均分|平均分|平均|加权|学分|学期|这个|上个|下个|当前|本|上|这|我|的|期末|平时|本科|大学|研究生|考试|考了|得分|分数|成绩|绩点|挂科|有几门|最高|最低|不及格|多少分?|怎么样|如何|是多少|排名|是哪门|是|了|有|吗|呢|gpa|[?？。！,，])/g,
        ''
      );
      if (keyword.length >= 2) {
        const partial = all.filter(
          (r) => gradeText(r.courseName).includes(keyword) || gradeText(r.courseCode).includes(keyword)
        );
        if (partial.length) rows = partial;
        else if (
          /(?:多少分|成绩|分数|得分|考了|绩点|均分|gpa)/i.test(q) &&
          !/概览|汇总|情况|趋势|表现|提升|建议|学期|明细|详细|对比|分析|排名|课表|考表|日程|哪|最好|最差|进步|退步|统计/.test(
            keyword
          )
        )
          return '未找到对应课程，请用课程全名或课号再试。';
      }
    }
    const specific = rows !== all;
    rows = rows.filter((r) => !term || termKey(r.semester) === term);
    if (!rows.length) return (term || '当前') + ' 暂无可核实的成绩。';
    const summary = (data.summary || []).find((s) =>
      term ? !s.isTotal && termKey(s.schoolYear + ' ' + s.semester) === term : s.isTotal
    );
    const failedOnly = /挂科|不及格|没过|未通过/.test(q);
    const total = rows.length;
    if (failedOnly)
      rows = rows.filter((r) =>
        numeric(mark(r)) != null ? numeric(mark(r)) < 60 : /不合格|未通过|不及格/.test(mark(r))
      );
    const report = [(term || '全部学期') + ' · ' +
      (failedOnly ? '共 ' + total + ' 门，未通过 ' : '') + rows.length + ' 门'];
    if (!specific && !failedOnly) {
      if (summary)
        report.push(
          '教务汇总 · 绩点 ' + (summary.gpa || '—') + ' · ' + (summary.totalCredits || '—') + ' 学分'
        );
      else
        report.push(
          '按有效学分估算绩点 ' +
            avg(
              rows,
              (r) => r.gpa,
              (r) => r.credit
            )
        );
      report.push('加权均分 ' + avg(rows, mark, (r) => r.credit) + '（仅计有数值成绩及学分的课程）');
    }
    if (!term && !/最高|最低|排名/.test(q))
      rows.sort((a, b) => termKey(b.semester).localeCompare(termKey(a.semester)));
    if (/最高|最低|排名/.test(q))
      rows = rows
        .filter((r) => numeric(mark(r)) != null)
        .sort((a, b) => (numeric(mark(a)) - numeric(mark(b))) * (/最低/.test(q) ? 1 : -1));
    if (!rows.length) return report.join('\n') + '\n没有符合条件的成绩记录。';
    if (!specific && /绩点|均分|平均分|gpa/i.test(q) && !/每|各|明细|详细|哪些|排名|分析|最高|最低/.test(q))
      return report.join('\n');
    let heading = '';
    for (const r of rows) {
      const semester = termKey(r.semester);
      if (!term && semester && semester !== heading) {
        heading = semester;
        report.push('\n' + semester);
      }
      report.push(
        [r.courseName, mark(r) || '未出分', r.credit && r.credit + ' 学分', r.gpa && '绩点 ' + r.gpa]
          .filter(Boolean)
          .join(' · ')
      );
    }
    return report.join('\n');
  }
  function assistantDropImpact(q,plan) {
    const courses=plan?.courses||[];
    if(!courses.length)return '未能取得培养方案明细，无法核实退课影响。请在学业规划中心刷新。';
    const ranked=courses.map(c=>({c,rank:courseMatchRank(q,c.name,c.code)}));
    const best=Math.max(0,...ranked.map(r=>r.rank));
    const matches=ranked.filter(r=>best&&r.rank===best);
    if(matches.length!==1)return (matches.length?'匹配到多门课程或多个模块':'未找到对应课程')+'，请提供培养方案中的准确课号。';
    const {c}=matches[0];
    const selected=state.courses.some(row=>{
      const code=gradeText(row.courseCode).replace(/\.\d+$/,'');
      return code&&c.code?code===gradeText(c.code):gradeText(row.courseName||row.name)===gradeText(c.name);
    });
    const credit=numeric(c.credits),recognized=numeric(c.earnedCredits);
    const passed=/^(是|已通过|通过)$/.test(c.passed)||recognized>0;
    const items=[c.name+' · '+(credit==null?'学分未核实':credit+' 学分')+' · '+(c.group||'归属模块待核实'),
      selected?'当前课表中有这门课。':'当前课表未核实在修状态，以下仅作假设。'];
    const gap=(item)=>{
      const required=numeric(item?.requiredCredits),earned=numeric(item?.earnedCredits);
      return required==null||earned==null?null:Math.max(0,Number((required-earned).toFixed(2)));
    };
    const groups=(plan.groups||[]).filter(g=>c.group&&gradeText(g.title)===gradeText(c.group));
    const moduleGap=groups.length===1?gap(groups[0]):null;
    const totalGap=gap(plan.summary);
    if(totalGap!=null)items.push('按已认定学分，毕业总学分还差 '+totalGap+' 学分。');
    items.push(moduleGap==null?'模块剩余学分未核实。':'所属模块还差 '+moduleGap+' 学分。');
    if(passed)items.push('已有通过或学分认定记录，重修和替代认定需单独核对，不能直接扣减已获学分。');
    else {
      if(credit>0&&totalGap!=null)items.push('若保留、通过并全额认定，总缺口可降至 '+
        Number(Math.max(0,totalGap-credit).toFixed(2))+' 学分。退掉后仍差 '+totalGap+' 学分（其他课程不变）。');
      if(/必修/.test(c.group||'')&&!/非必修|选修/.test(c.group))
        items.push('该模块标为必修，退课有毕业风险，请先确认是否需要补修或能否替代。');
      else items.push('请先确认同模块可替代课程、最低门数与开课时间。');
    }
    items.push('仅作退课影响测算，能否毕业以学校审核为准。未执行退课。');
    return items.join('\n');
  }
  async function assistantStudyRoom(q,range,query) {
    const date=range?.from||nowDay;
    if(range&&range.from!==range.to||date<nowDay)return '请指定今天或之后的某一天和自习时长。';
    const duration=assistantDuration(q)?.minutes??120;
    const [begin,end]=/下午/.test(q)?[840,1110]:/上午|早上/.test(q)?[510,750]:/晚上|晚间/.test(q)?[1140,1365]:[510,1365];
    const time=/(\d{1,2})[:：](\d{2})/.exec(q);
    const earliest=date===nowDay?minute(nowTime):0;
    const from=time?(+time[1]+(/下午|晚上/.test(q)&&+time[1]<12?12:0))*60+(+time[2]):Math.max(begin,earliest);
    const to=from+duration;
    if(!Number.isInteger(duration)||duration<1||from<earliest||from<begin||to>end||(time&&+time[2]>59))
      return '所选时段没有足够的后续时间，请调整日期、开始时间或自习时长。';
    const sections=PERIODS.filter(([,t])=>minute(t)<to&&minute(t)+45>from).map(([n])=>+n);
    if(!sections.length)return '这段时间未覆盖教学节次，无法通过排课核实教室开放情况。';
    const first=sections[0],last=sections[sections.length-1];
    const interval=date+' '+clock(from)+'–'+clock(to)+' · 第 '+first+'–'+last+' 节';
    const data=await query('rooms',{date,sections:first+'-'+last});
    if(!Array.isArray(data?.rooms))return interval+'，暂未取得教室排课，请在自习室页面核对。';
    const clean=s=>String(s).normalize('NFKC').toUpperCase().replace(/[\s()·._—-]/g,'')
      .replace(/品(?:学楼?|楼)/g,'品').replace(/品([A-D])(?:区|座)?/g,'品$1');
    const building=clean(q).match(/品[A-D]\d*|立人楼|教学楼/)?.[0];
    const campus=q.match(/清水河|沙河|海南/)?.[0];
    const choices=new Set();
    for(const r of data.rooms){
      const name=r['教室名称'],area=r['校区']||'';
      if(!name||r['状态']!=='未排课'||campus&&!area.includes(campus)||building&&!clean(name).includes(building))continue;
      if(['有课','考区','借用','考试'].some(k=>String(r[k+'节次']||'').split(',').some(n=>sections.includes(+n))))continue;
      if((prefs.roomHolds||[]).some(h=>h.date===date&&clean(h.name)===clean(name)&&
        (!area||!h.campus||h.campus===area)&&h.start<=last&&h.end>=first))continue;
      choices.add([area,name].filter(Boolean).join(' '));
      if(choices.size>=5)break;
    }
    return [interval,choices.size?'覆盖时段内各教学节次均未排课：'+[...choices].join('、'):'没有核实到符合整段要求的教室。',
      '仅核对已知排课和占用。课间、午晚休及临时借用需现场确认，无法保证连续开放。'].join('\n');
  }
  async function assistantMonthChange(query,available) {
    const [year,month,day]=nowDay.split('-').map(Number);
    const count=Math.min(day,new Date(Date.UTC(year,month-1,0)).getUTCDate());
    async function read(offset){
      const from=dayOf(new Date(Date.UTC(year,month-1-offset,1))),to=dayShift(from,count-1);
      const result=await query('bills',{from,to});
      if(!available())return null;
      const records=Array.isArray(result?.bills)?billRows(result.bills):bills;
      const rows=records.filter(r=>r.date>=from&&r.date<=to);
      const days=new Set(rows.map(r=>r.date.slice(8,10)));
      return {rows,days,partial:!result||result.recentOnly||rows.some(r=>r.expense&&r.amt==null)};
    }
    const current=await read(0);
    if(!current)return '';
    const previous=await read(1);
    if(!previous)return '';
    const dates=[...current.days].filter(d=>previous.days.has(d)).sort();
    const notes=['两月前 '+count+' 天中，本月有流水 '+current.days.size+' 天，上月 '+previous.days.size+' 天。'];
    if(!dates.length)return notes[0]+'没有两月都有记录的同日，无法核实支出是否上升。缺失日期不按零支出处理。';
    const changes=new Map();
    function sum(rows,sign){
      let total=0;
      for(const row of rows){
        if(!dates.includes(row.date.slice(8,10))||!row.expense||!Number.isSafeInteger(row.amt))continue;
        const category=row.autoCat||'其他';
        total+=row.amt;
        changes.set(category,(changes.get(category)||0)+sign*row.amt);
      }
      return total;
    }
    const here=sum(current.rows,1),last=sum(previous.rows,-1),delta=here-last;
    notes.push('仅按同日都有记录的 '+dates.length+' 天比较已知支出。本月 '+money(here/100)+'，上月 '+money(last/100)+
      (delta===0?'，持平。':(delta>0?'，增加 ':'，减少 ')+money(Math.abs(delta)/100)+'。'));
    for(const [name,value] of [...changes].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]))){
      if(value)notes.push(name+(value>0?'多支出 ':'少支出 ')+money(Math.abs(value)/100));
    }
    if(current.partial||previous.partial||dates.length<count)notes.push('流水覆盖不完整，缺失日期不补零，不能据此推断整月变化。');
    notes.push('按商户文字估算分类，差额只能说明支出分布，不能确认个人消费原因。');
    return notes.join('\n');
  }
  // Only explicit read operations. No DOM scraping, mail opens or writes through the assistant.
  async function campusFacts(q, scope, signal) {
    const brief = state.brief,
      account = owner;
    const available = () => !signal.aborted && account === owner && !layout.private;
    const query = async (route, args = {}) => {
      if (!available() || state.mode === 'offline' || ['expired', 'signed-out'].includes(state.health))
        return null;
      try {
        const result = await apiGet('/api/campus/' + route + '?' + new URLSearchParams(args), signal);
        return available() ? result : null;
      } catch {
        return null;
      }
    };
    if (
      scope === 'auto' &&
      /如何导出|怎么导出|如何使用|怎么使用|怎么查|如何查|打开设置|如何同步|怎么同步|导入|备份|设置密钥|(?:DeepSeek|API).*余额/i.test(
        q
      )
    )
      return [];
    const overview =
      scope === 'overview' ||
      (scope === 'auto' &&
        /校园概览|今日总览|我的全部内容|我的全部数据|我的所有数据|综合分析我的校园|我的校园情况/.test(q));
    const wanted = (name, rule) => scope === name || (scope === 'auto' && rule.test(q));
    const parts = [];
    const add = (title, body, share = true) => {
      if (!body || !available()) return;
      const text = String(body).trim();
      if (text) parts.push({ title, text, share });
    };
    const range = requestedDays(q);
    if (!available()) return [];
    if (wanted('plan', /毕业|培养方案|学分/) && /退掉|退选|退课|退了|不再修|不修/.test(q)) {
      const plan=await query('plan');
      if(available())add('退课影响 · 培养方案',assistantDropImpact(q,plan),!!plan?.courses?.length);
      return parts;
    }
    if (scope==='auto' && /教室|品\s*(?:学楼?)?\s*[A-D]/i.test(q) && /自习|空教室|连续.*小时/.test(q)) {
      add('自习室 · 排课核对',await assistantStudyRoom(q,range,query),false);
      return parts;
    }
    if (wanted('spending', /消费|花费|支出|开销|花销|花了|账单/) &&
        /本月|这[个]?月/.test(q) && /上个?月|环比/.test(q)) {
      add('本月与上月 · 同日消费',await assistantMonthChange(query,available));
      return parts;
    }
    const term = assistantTerm(q);
    const otherTerm = term && term !== assistantTerm('本学期');
    let terms;
    const termId = async () => {
      if (!otherTerm) return '';
      terms ??= termList.length ? termList : await query('terms');
      return Array.isArray(terms) ? terms.find((s) => termKey(s.label) === term)?.id : undefined;
    };
    const now = nowDay + nowTime;
    const upcoming = (e) => !e.done && e.date + (e.to || e.from || '23:59') > now;
    const grades = wanted('grades', /成绩|绩点|学分绩|gpa|均分|平均分|考了|多少分|分数|挂科|不及格|没过|未通过|出分/i);
    const tasks =
      wanted('tasks', /待办|作业|任务|日程|截止|提醒/) && !/网课|网络课程|慕课|mooc|通知|公告/i.test(q);
    const exams =
      wanted('exams', /考试|正在考|考表|备考|复习|考场|什么时候考|哪天考|考什么|考哪|哪门考/) &&
      (!grades || /考表|考试安排|考试时间|考场/.test(q));
    const courses =
      (!grades || /课表|课程安排|课程表|上课/.test(q)) &&
      wanted('courses', /课表|课程安排|上课|节课|正在上|有课|什么课|哪些课|几节|排课|有空|空档|调课|课在哪|课程表/);
    const subject = (e) => campusCourseMatch(q, e.courseName || e.name, e.courseCode);
    const namedCourse = state.courses.some(subject);
    const schedule =
      scope === 'auto' &&
      !grades &&
      !exams &&
      !tasks &&
      !/网课|网络课程|mooc|通知|消息|公告|邮件|教材|选课|评教|培养方案/i.test(q) &&
      ((namedCourse && /时间|几时|几点|在哪|哪天|地点|教室|老师|周几|哪节/.test(q)) ||
        /我的课程|的课|周.*课|星期.*课|[今明后]天.*课|教室在哪/.test(q));
    const agenda =
      scope === 'auto' &&
      !grades &&
      !exams &&
      !courses &&
      !namedCourse &&
      /日程|时间冲突|[今明后]天有什么[？?。]?$|[今明后]天干什么|有什么安排|[今明后]天的?安排|[本下这]周的?安排|今日安排/.test(
        q
      );
    if (courses || tasks || exams || overview || schedule || agenda) {
      const cached = otherTerm && typeof books !== 'undefined' && books.find(t=>t.key===term && t.saved);
      const id = otherTerm && (!cached || (exams && !cached.papers)) ? await termId() : '';
      const courseRows = !otherTerm ? state.courses : cached ? cached.courses :
        (id && (courses || schedule) ? (await query('week', { term: id }))?.courses : null) || [];
      const examRows = !otherTerm
        ? state.exams
        : cached?.papers || ((id && exams ? (await query('exam-check', { term: id, type: 'all' }))?.exams : null) || []).filter(__uestcClient.isActiveExam);
      const filterSubject = namedCourse || courseRows.some(subject) || examRows.some(subject);
      const dateMatch = (e) => !range || (e.date >= range.from && e.date <= range.to);
      const period = (e) =>
        !e.from ||
        (/上午/.test(q)
          ? e.from < '12:00'
          : /下午/.test(q)
            ? e.from >= '12:00' && e.from < '18:00'
            : /晚上/.test(q)
              ? e.from >= '18:00'
              : true);
      const full = /全部|所有|本学期|整个学期/.test(q);
      const recent =
        /已考完|考过|已结束|已完成/.test(q) && !range
          ? '已结束'
          : range
            ? range.from + (range.to === range.from ? '' : ' 至 ' + range.to)
            : full
              ? '本学期'
              : '接下来';
      const event = (e) =>
        [
          e.date,
          DAYS[weekDay(e.date)],
          e.from && e.from + (e.to ? '–' + e.to : ''),
          e.name,
          e.place,
          e.teacher,
          e.done ? '已完成' : e.conflict ? '时间冲突' : '',
        ]
          .filter(Boolean)
          .join(' ');
      const timed = (title, kind) => {
        const named = kind && filterSubject;
        const events = range && !term && typeof planningRows === 'function' ? planningRows() : index;
        let rows = events.filter(
          (e) =>
            (kind ? e.kind === kind : !['考试', '课程'].includes(e.kind)) &&
            (!named || subject(e)) &&
            dateMatch(e) &&
            period(e)
        );
        if (/下一?节|下一场/.test(q))
          rows = rows.filter((e) => !e.done && e.from && e.date + e.from > now)
            .sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from));
        else if (/正在上|正在考/.test(q))
          rows = rows.filter((e) => !e.done && e.from && e.to && e.date + e.from <= now && e.date + e.to > now);
        else if (/已考完|考过|已结束/.test(q)) rows = rows.filter((e) => !upcoming(e));
        else if (/已完成/.test(q)) rows = rows.filter((e) => e.done);
        else if (!full && !range) rows = rows.filter(upcoming);
        const cap = /下一?节|下一场|最近一场/.test(q) ? 1 : overview ? 4 : range || full ? 120 : 12;
        const selected = rows.slice(0, cap);
        const caption =
          recent + ' · ' + rows.length + ' 项' + (rows.length > cap ? '，列出前 ' + cap + ' 项' : '');
        if (selected.length) add(title, [caption, ...selected.map(event)].join('\n'));
        else add(title, recent + '在已加载数据中没有匹配记录。', false);
      };
      const dayPlan = overview || agenda;
      if (courses || schedule || dayPlan) {
        if (otherTerm || (!dayPlan && !range && !/正在上|下[一]?节|接下来|近期|最近|还有|上午|下午|晚上/.test(q))) {
          const week = /第\s*(\d+)\s*周/.exec(q);
          const list = courseRows
            .filter((c) => (!filterSubject || subject(c)) && (!week || c.weeks?.includes(+week[1])))
            .map((c) =>
              [
                c.courseName,
                c.teacher,
                c.room,
                c.weeksText || (c.weeks?.length ? '第' + c.weeks.join('、') + '周' : ''),
                ...(c.slots || []).map(
                  (s) =>
                    DAYS[s.dayOfWeek - 1] +
                    ' 第' +
                    s.startSection +
                    '–' +
                    s.endSection +
                    '节 ' +
                    (periodStart(s.startSection) || '')
                ),
              ]
                .filter(Boolean)
                .join(' · ')
            );
          add(
            otherTerm ? term + ' 课表' : '课表',
            list.join('\n') || '当前没有匹配的课程记录。',
            !!list.length
          );
        } else timed('课表', '课程');
      }
      if (exams || dayPlan) {
        if (otherTerm) {
          const lines = examRows
            .filter((e) => !filterSubject || subject(e))
            .map((e) => [e.courseName, e.date, e.timeRange, e.address].filter(Boolean).join(' · '));
          add(term + ' 考试', lines.join('\n') || '暂无该学期对应的考试记录。', !!lines.length);
        } else timed('考试', '考试');
      }
      if (tasks || dayPlan) {
        timed('日程与待办', '');
        const portal = brief.inbox?.todos || [];
        if (portal.length && !range)
          add(
            '门户待办',
            portal
              .slice(0, 10)
              .map((r) => [r.title, r.status].filter(Boolean).join(' · '))
              .join('\n')
          );
      }
    }
    if (grades || overview) {
      const usual = /平时成绩/.test(q);
      const selected = usual && otherTerm ? await termId() : '';
      const data =
        usual && otherTerm && !selected
          ? null
          : await query(/研究生/.test(q) ? 'graduate' : 'grades', {
              mode: /研究生/.test(q) ? 'grades' : usual ? 'usual' : 'all',
              ...(selected ? { term: selected } : {}),
            });
      let result = data,
        source = '教务成绩';
      if (!data && !/研究生|平时成绩/.test(q)) {
        if (gradeStatus.length) {
          result = { items: gradeStatus };
          source = '成绩 · 已加载记录';
        } else if (!state.mode && account && available()) {
          try {
            const archive = await apiPost('/api/archive', { owner: account });
            const items = archive.grades.flatMap((g) =>
              g.rows.map(([courseName, credit, finalScore, gpa]) => ({
                courseName,
                credit,
                finalScore,
                gpa,
                semester: g.term,
              }))
            );
            if (items.length) {
              result = { items };
              source = '成绩 · 本机归档';
            }
          } catch {}
        }
      }
      if (result?.items?.length) {
        const rows = result.items.map((r) => ({
          ...r,
          semester: r.semester || (usual ? term : ''),
          finalScore: r.finalScore ?? r.score,
        }));
        const report = assistantGradeReport({ ...result, items: rows }, overview && !grades ? '累计绩点' : q);
        add(source, report, !/未找到对应课程|暂无可核实/.test(report));
      } else add('成绩', '暂未取得成绩。请检查登录或教务验证，稍后在成绩页刷新。', false);
    }
    if (wanted('profile', /我是谁|我的姓名|我的名字|我的个人信息|个人资料|我的专业|我的年级|我的学院/)) {
      const profile = (await query('plan'))?.summary;
      const fields = [
        brief.displayName,
        profile?.level,
        profile?.grade && profile.grade + ' 级',
        profile?.department,
        profile?.major,
      ].filter(Boolean);
      add('个人资料 · 仅本机', fields.join(' · ') || '未取得个人资料。', false);
    }
    if (
      wanted('plan', /培养方案|毕业|修读|学分要求|我的学分|学业进度|还差.*学分|缺.*学分|已修|必修课|选修课/) ||
      overview
    ) {
      const plan = await query('plan'),
        s = plan?.summary;
      const missing =
        numeric(s?.requiredCredits) != null && numeric(s?.earnedCredits) != null
          ? Math.max(0, Number(s.requiredCredits) - Number(s.earnedCredits))
          : null;
      if (s)
        add(
          '培养方案',
          [
            '已修 ' +
              (s.earnedCredits ?? '未知') +
              ' / ' +
              (s.requiredCredits ?? '未知') +
              ' 学分' +
              (missing == null ? '' : '，还差 ' + Number(missing.toFixed(2)) + ' 学分'),
            ...(plan.groups || []).map((g) =>
              [g.title, g.earnedCredits + ' / ' + g.requiredCredits, g.gapNote].filter(Boolean).join(' · ')
            ),
            ...(/缺课|还要修|未完成|没修|还有哪些/.test(q)
              ? (plan.courses || [])
                  .filter((c) => c.passed === '否')
                  .map((c) => [c.group, c.name, c.credits + ' 学分'].join(' '))
              : []),
          ].join('\n')
        );
      else add('培养方案', '暂无培养方案数据。', false);
    }
    if (wanted('inbox', /邮件|邮箱|收件箱|通知|公告|消息|未读|变更/) || overview) {
      const box = brief.inbox;
      const type = /邮件|邮箱/.test(q)
        ? 'mail'
        : /通知|公告/.test(q)
          ? 'notice'
          : /群发/.test(q)
            ? 'broadcast'
            : /变更/.test(q)
              ? 'change'
              : '';
      const loaded = feedRows()
        .filter((m) => (!type || m.group === type) && (!/未读/.test(q) || m.unread))
        .sort((a, b) => b.time - a.time);
      const only = loaded.filter((m) => m.title && q.includes(m.title));
      const rows = (only.length ? only : loaded).filter(
        (m) => !range || (String(m.date).slice(0, 10) >= range.from && String(m.date).slice(0, 10) <= range.to)
      );
      const counts =
        (!type || type === 'mail') && box?.unreadEmails != null ? '邮件未读 ' + box.unreadEmails + ' 封' : '';
      const list = rows
        .slice(0, overview ? 3 : 12)
        .map((m) => [m.source, m.date, m.unread ? '未读' : '', m.title].filter(Boolean).join(' · '));
      add(
        '消息中心 · 已加载',
        [counts, ...list].filter(Boolean).join('\n') || '没有匹配的标题。',
        !!(counts || list.length)
      );
    }
    if (wanted('spending', /花费|花了|开销|消费|流水|支出|花销|账单|预算|用了多少钱/)) {
      const from = range?.from || nowDay.slice(0, 7) + '-01',
        to = range?.to < nowDay ? range.to : nowDay;
      const raw = from <= to ? await query('bills', { from, to }) : null;
      const rows = (raw?.bills ? billRows(raw.bills) : bills).filter(
        (r) => r.date >= from && r.date <= to && r.expense && r.amt != null
      );
      const cats = new Map();
      let total = 0;
      for (const r of rows) {
        total += r.amt;
        cats.set(r.cat, (cats.get(r.cat) || 0) + r.amt);
      }
      if (rows.length || raw?.bills?.length)
        add(
          '消费汇总',
          [
            from + ' 至 ' + to + (raw && !raw.recentOnly ? '' : '（仅已取得的流水）'),
            rows.length + ' 笔支出，共 ' + money(total / 100),
            ...[...cats].map(([name, value]) => name + ' ' + money(value / 100)),
          ].join('\n')
        );
      else add('消费', '此期间暂无可核实的流水。', false);
    }
    if (
      wanted('card', /一卡通|饭卡|校园卡|余额/) &&
      !/DeepSeek|API|电费|电量/i.test(q) &&
      (!/消费|花费|支出|流水|账单/.test(q) || /余额/.test(q))
    ) {
      const c = brief.ecard?.balanceCny != null ? brief.ecard : await query('card');
      add(
        '一卡通',
        c?.balanceCny != null ? '最近记录余额 ' + money(c.balanceCny) : '暂未读取到余额。',
        c?.balanceCny != null
      );
    }
    if (wanted('power', /电量|电费|用电|还剩几度/)) {
      const p = brief.power;
      add(
        '宿舍用电',
        p
          ? [
              p.remainingEnergyKwh != null ? '剩余 ' + p.remainingEnergyKwh + ' 度' : '',
              p.remainingMoneyCny != null ? '余额 ' + money(p.remainingMoneyCny) : '',
              p.estimatedDaysRemaining != null ? '预计可用 ' + p.estimatedDaysRemaining + ' 天' : '',
              /趋势|历史|最近/.test(q)
                ? (state.powerHistory || [])
                    .slice(-7)
                    .map((h) => fmt(h.ts) + ' ' + h.remainingEnergy + ' 度')
                    .join('\n')
                : '',
            ]
              .filter(Boolean)
              .join(' · ')
          : '暂无电量记录。',
        !!p
      );
    }
    if (wanted('bus', /班车|校车|跨校区/)) {
      const bus = brief.nextBus?.departures;
      add(
        '校车',
        bus?.map((d) => d.routeName + ' · ' + (d.nextTime || '今天暂无后续班次')).join('\n') ||
          '暂无班车信息。',
        !!bus?.length
      );
    }
    if (wanted('library', /借阅|借书|借了几本|图书馆|研修室|研讨室|余座/)) {
      if (!/座位|余座|研修室|研讨室/.test(q)) {
        const loans = brief.loans || (await query('loans'));
        add(
          '图书馆',
          loans?.currentLoanCount != null ? '当前借阅 ' + loans.currentLoanCount + ' 本' : '暂无借阅记录。',
          loans?.currentLoanCount != null
        );
      }
      if (/座|自习/.test(q)) {
        const seats = await query('lib-seats');
        add(
          '图书馆座位',
          seats?.remainSeats != null
            ? '剩余 ' + seats.remainSeats + ' / ' + seats.totalSeats + ' 座'
            : '未取得座位信息。',
          !!seats
        );
      }
      if (/研修室|研讨室/.test(q)) {
        const rooms = await query('lib-rooms');
        add('研修室', rooms?.rooms?.map((r) => r.kindName).join('、') || '暂无研修室数据。', !!rooms);
      }
    }
    if (wanted('online', /慕课|网课|mooc|网络课程/i)) {
      const todo = /待办|作业|截止|测验/.test(q);
      const result = await query(todo ? 'mooc-todos' : 'mooc-courses');
      const records = todo ? result?.todos : result?.courses;
      add(
        '网络课程',
        records
          ?.map((r) =>
            [r.name || r.title, r.courseName, r.endTime || r.endDate, r.status].filter(Boolean).join(' · ')
          )
          .join('\n') || '未取得对应网课信息。',
        !!records?.length
      );
    }
    if (wanted('fees', /学费|欠费|缴费情况|助学金/)) {
      const fees = await query('payment');
      add(
        '缴费情况',
        fees
          ? '应缴 ' +
              (fees.totalAmount ?? '待核') +
              '，欠费 ' +
              (fees.arrears ?? '待核') +
              '，资助 ' +
              (fees.aidAmount ?? '待核')
          : '暂无缴费信息。',
        !!fees
      );
    }
    for (const [test, route, title] of [
      [/办事进度|我的申请|办事流程|办事记录/, 'flows', '办事进度'],
      [/选课记录|选课日志|退课记录/, 'elect-log', '选课记录'],
      [/重修申请/, 'restudy', '重修申请'],
      [/评教/, 'eval', '评教'],
      [/教材/, 'textbooks', '教材'],
    ]) {
      if (!wanted(route, test)) continue;
      const d = await query(route);
      const details = d?.items
        ?.slice(0, 25)
        .map((r) =>
          [
            r.courseName || r.title || r.bookName,
            r.action,
            r.operatedAt,
            r.nodeName,
            r.updated,
            r.status || r.statusName,
          ]
            .filter(Boolean)
            .join(' · ')
        )
        .filter(Boolean);
      add(
        title,
        d
          ? [
              d.message,
              d.pendingCount != null ? '待评 ' + d.pendingCount + ' 门' : '',
              d.count != null ? '共 ' + d.count + ' 条' : '',
              ...(details || []),
            ]
              .filter(Boolean)
              .join('\n') || '暂无明细'
          : '暂时无法获取。',
        !!d
      );
    }
    return parts;
  }

  function assistantSummary(parts, q) {
    const personal = [state.brief?.principal, state.brief?.displayName].filter(
      (x) => typeof x === 'string' && x.length >= 2
    );
    const clean = (value) => {
      let text = String(value).replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+|\b\d{8,}\b/gi, '[已隐藏]');
      for (const item of personal) text = text.replaceAll(item, '[已隐藏]');
      return text
        .split('\n')
        .filter(
          (line) =>
            !/(?:密码|密钥|验证码|身份证|学号|卡号|账号|令牌|口令|动态码|sk-[\w-]{6,}|cookie|token|bearer|authorization|sessionid|castgc)/i.test(
              line
            )
        )
        .join('\n');
    };
    const include = parts.filter((p) => p.share);
    const limit = Math.floor(3000 / Math.max(1, include.length));
    const summaries = include
      .map((p) => {
        const data = clean(p.text);
        if (!data) return '';
        const excerpt =
          data.length > limit ? data.slice(0, limit).replace(/[^\n]*$/, '') + '（仅列部分记录）' : data;
        return '【' + p.title + '】\n' + excerpt;
      })
      .filter(Boolean);
    return { question: clean(q), context: summaries.join('\n') };
  }
`;
