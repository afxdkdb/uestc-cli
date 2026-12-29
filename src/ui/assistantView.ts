import { assistantInsights } from './assistantInsights.js';
import { assistantThreads } from './assistantThreads.js';
export const assistantView = String.raw`
  ${assistantInsights}
  // Only the chosen identifier reaches campusFacts. Searching the catalog stays local.
  function questionScopes(changePage, question) {
    const groups = [
      [
        '学业',
        [
          ['courses', '我的课表', 'calendar', 'lilac', '课程 上课'],
          ['grades', '成绩与绩点', 'cap', 'blue', '分数 GPA'],
          ['exams', '考试', 'exam', 'amber', '考表 考场'],
          ['plan', '培养方案', 'university', 'mint', '学分 毕业'],
          ['online', '网络课程', 'software', 'blue', '网课 慕课'],
          ['elect-log', '选课记录', 'list', 'lilac', '选课日志'],
          ['restudy', '重修申请', 'history', 'peach', '重修'],
          ['eval', '评教', 'speaker', 'mint', '评价'],
        ],
      ],
      [
        '生活',
        [
          ['card', '一卡通', 'card', 'blue', '校园卡 余额'],
          ['spending', '消费', 'history', 'amber', '账单 流水'],
          ['power', '宿舍用电', 'bolt', 'lilac', '电量 电费'],
          ['bus', '校车', 'bus', 'mint', '班车 通勤'],
          ['library', '图书馆', 'book', 'peach', '借阅 还书'],
          ['textbooks', '教材', 'layers', 'blue', '课本'],
        ],
      ],
      [
        '事务',
        [
          ['overview', '校园概览', 'home', 'lilac', '总览 首页'],
          ['profile', '个人资料', 'person', 'blue', '姓名 本机'],
          ['tasks', '日程与待办', 'tasks', 'peach', '日历 任务'],
          ['inbox', '消息中心', 'mail', 'mint', '通知 邮件 收件箱'],
          ['fees', '学费', 'sheet', 'amber', '缴费'],
          ['flows', '办事进度', 'history', 'lilac', '办理 申请'],
        ],
      ],
    ];
    const auto = ['auto', '自动匹配', 'layers', 'lilac', '自动 相关'];
    const all = [auto, ...groups.flatMap(([, items]) => items)];
    const common = ['courses', 'grades', 'exams', 'tasks', 'card', 'bus'];
    groups.unshift(['常用', common.map((id) => all.find(([key]) => key === id))]);
    let current = auto,
      group = 0;

    const trigger = btn('', () => changePage(picker.hidden ? 'scope' : 'chat'), 'helper-range');
    trigger.setAttribute('aria-controls', 'assistantScopes');
    const search = inp('text', '', {
      'aria-label': '搜索问答范围',
      placeholder: '搜索范围，如课表、绩点、班车',
      autocomplete: 'off',
      spellcheck: 'false',
      enterkeyhint: 'search',
      maxlength: 40,
    });
    const erase = btn(
      '',
      () => {
        search.value = '';
        render();
        search.focus({ preventScroll: true });
      },
      'helper-erase'
    );
    erase.setAttribute('aria-label', '清空搜索');
    erase.append(icon('close'));
    const tabs = box(
      'helper-categories',
      ...groups.map(([name], i) =>
        btn(name, () => {
          group = i;
          render();
        })
      )
    );
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', '范围分类');
    const results = node('span', '', 'helper-result-count');
    results.setAttribute('role', 'status');
    const grid = box('helper-choices');
    const empty = box(
      'helper-no-results',
      icon('search'),
      node('strong', '没有匹配的范围'),
      node('span', '换个关键词，或清空搜索查看全部分类')
    );
    const scroll = box('helper-scope-list', grid, empty);
    const picker = box(
      'helper-picker',
      box('helper-filter', icon('search'), search, erase),
      tabs,
      results,
      scroll
    );
    picker.id = 'assistantScopes';
    picker.hidden = true;

    function selectItem(item) {
      current = item;
      const [id, name, symbol] = item;
      const text = name + (id === 'profile' ? '（仅本机）' : '');
      trigger.replaceChildren(icon(symbol), node('output', text), icon('chevron'));
      trigger.setAttribute('aria-label', '问答数据范围，' + text);
      trigger.classList.toggle('is-specified', item !== auto);
    }
    function choose(item) {
      selectItem(item);
      if (owner && !layout.private) {
        prefs.assistantScope = item[0];
        save();
      }
      changePage('chat');
      if (matchMedia('(pointer:fine)').matches) question.focus({ preventScroll: true });
    }
    function option(item) {
      const [id, name, symbol, tint] = item;
      const choice = btn('', () => choose(item), 'helper-choice');
      choice.dataset.scope = id;
      choice.setAttribute('aria-pressed', String(item === current));
      const label = box('helper-choice-label', node('span', name));
      if (item === auto) label.append(node('small', '根据问题选择相关数据'));
      if (id === 'profile') label.append(node('small', '仅本机'));
      choice.append(box('helper-symbol ' + tint, icon(symbol)), label);
      if (item === current) choice.append(box('helper-tick'));
      return choice;
    }
    function render() {
      const term = search.value.trim().toLowerCase();
      const matches = term
        ? all.filter(([, name, , , tags]) => (name + ' ' + tags).toLowerCase().includes(term))
        : [auto, ...groups[group][1]];
      erase.hidden = !search.value;
      tabs.hidden = !!term;
      results.hidden = !term;
      results.textContent = term ? '全部分类 · ' + matches.length + ' 个结果' : '';
      Array.from(tabs.children).forEach((b, i) => b.setAttribute('aria-pressed', String(i === group)));
      grid.classList.toggle('is-dense', !term && matches.length > 7);
      grid.replaceChildren(...matches.map(option));
      empty.hidden = !!matches.length;
      scroll.scrollTop = 0;
    }
    function setOpen(open) {
      picker.hidden = !open;
      trigger.setAttribute('aria-expanded', String(open));
      search.value = '';
      if (open) {
        if (current === auto) group = 0;
        else if (!groups[group][1].includes(current))
          group = groups.findIndex(([, items]) => items.includes(current));
        render();
      }
    }
    search.oninput = render;
    search.onkeydown = (e) => {
      if (e.isComposing || !grid.firstChild) return;
      if (e.key === 'ArrowDown' || (e.key === 'Enter' && search.value.trim())) {
        e.preventDefault();
        if (e.key === 'Enter') grid.firstChild.click();
        else grid.firstChild.focus();
      }
    };
    grid.onkeydown = (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }[e.key];
      if (!step) return;
      e.preventDefault();
      const index = Array.from(grid.children).indexOf(e.target);
      if (index === 0 && step === -2) search.focus();
      else {
        const next = index === 0 && step === 2 && e.target.dataset.scope === 'auto' ? 1 : index + step;
        grid.children[Math.max(0, Math.min(next, grid.childElementCount - 1))]?.focus();
      }
    };
    selectItem(auto);
    return {
      picker,
      trigger,
      search,
      setOpen,
      get value() {
        return current[0];
      },
      restore: (id) => selectItem(all.find(([key]) => key === id) || auto),
    };
  }

  function campusAssistant() {
    const root = box('campus-helper');
    // Real text stays available to screen readers and keyboard users.
    function action(text, symbol, run, cls = '') {
      const button = btn('', run, 'helper-icon ' + cls);
      button.append(icon(symbol), node('span', text, 'helper-sr'));
      button.title = text;
      button.setAttribute('aria-label', text);
      return button;
    }
    const mascot = () => el('span', { className: 'helper-bot', 'aria-hidden': 'true' });
    const bubble = btn('', toggle, 'helper-bubble');
    bubble.append(mascot(), node('span', '校园问答', 'helper-sr'));
    bubble.title = '校园问答 · 拖动调整位置';
    bubble.setAttribute('aria-controls', 'campusAssistant');
    bubble.setAttribute('aria-expanded', 'false');
    const panel = el('section', {
      id: 'campusAssistant',
      className: 'helper-body',
      'aria-label': '校园问答',
      hidden: true,
    });
    const status = node('span', '本地问答', 'helper-mode');
    const title = node('strong', '校园问答');
    const grip = box('helper-title', title, status);
    grip.title = '拖动调整位置';
    const back = action('返回问答', 'left', () => showPage('chat'));
    const clear = action('清空', 'bin', () => reset(false));
    clear.title = '清空对话';
    const gear = action('设置', 'sliders', () => showPage('settings'));
    gear.setAttribute('aria-controls', 'assistantSettings');
    const fold = action('收起', 'minimize', toggle);
    const heading = box('helper-top', back, grip, clear, gear, fold);
    const key = inp('password', '', {
      autocomplete: 'off',
      spellcheck: 'false',
      autocapitalize: 'none',
      placeholder: 'DeepSeek API 密钥',
      'aria-label': 'DeepSeek API 密钥',
      maxlength: 240,
    });
    const use = inp('checkbox', '', {}),
      model = select(
        [
          ['deepseek-flash', 'DeepSeek Flash'],
          ['deepseek-v4-pro', 'DeepSeek V4 Pro'],
        ],
        'deepseek-flash',
        'DeepSeek 模型'
      );
    const analyze = inp('checkbox', '', {});
    analyze.checked = true;
    let reading;
    const note = help('请勿在问答中输入密钥或口令。');
    const checkBalance = btn('查询余额', queryBalance);
    const balanceInfo = el('div', { className: 'helper-balance', role: 'status', 'aria-live': 'polite' });
    const toggleRow = (name, message, field) =>
      el('label', { className: 'helper-option' }, [
        box('', node('strong', name), node('small', message)),
        field,
      ]);
    const getKey = el(
      'a',
      {
        href: 'https://platform.deepseek.com/api_keys',
        target: '_blank',
        rel: 'noopener noreferrer',
        text: '获取密钥',
      },
      [icon('external')]
    );
    key.id = 'assistantApiKey';
    const keyLabel = el('label', { for: key.id, text: 'API 密钥' });
    const preference = box(
      'helper-options',
      toggleRow('启用 DeepSeek', '关闭后使用本地问答', use),
      el('label', { className: 'helper-model' }, [node('strong', '模型'), model]),
      toggleRow('发送相关校园摘要', '仅发送与本次问题有关的数据，可能包含成绩、时间和地点。', analyze)
    );
    const keyCard = box(
      'helper-key',
      box('helper-between', keyLabel, getKey),
      key,
      box(
        'helper-between',
        checkBalance,
        btn('清除密钥', () => configure('forget'), 'helper-forget')
      ),
      balanceInfo
    );

    const displayMode=select([['float','悬浮窗'],['side','靠右停放'],['work','问答工作区']],layout.chatDisplay||'float','问答窗口');
    function setDisplay(value,saveMode=false){
      displayMode.value=value;
      root.dataset.display=value;
      if(saveMode){layout.chatDisplay=value;store(shared,layout);}
      if(root.isConnected)fit();
    }
    displayMode.onchange=()=>setDisplay(displayMode.value,true);
    const memorySwitch=inp('checkbox','');
    const localModel=inp('text','',{maxlength:79,placeholder:'例如 qwen3:4b','aria-label':'Ollama 本机模型'});
    const localSwitch=inp('checkbox','',{'aria-label':'优先使用本机 Ollama'});
    const auditList=box('chat-ledger');
    const savedList=box('chat-ledger');
    const savedQuery=inp('search','',{placeholder:'搜索本机对话',maxlength:80,'aria-label':'搜索本机对话'});
    const memoryState=el('span',{role:'status',className:'desk-help'});
    const lifetime=select([['1','1 天'],['7','7 天'],['30','30 天'],['0','仅限条数']],'30','历史保留期限');
    function retained(rows){
      const days=prefs.chatDays??30;
      return days?rows.filter(item=>item.when>=Date.now()-days*86400000):rows;
    }
    function expireHistory(){
      const account=owner, version=historyVersion;
      if(!account||layout.private||!prefs.chatRemember||state.mode)return;
      writing=writing.catch(()=>{}).then(async()=>{
        const records=await readHistory(account);
        const next=retained(records);
        if(next.length===records.length)return;
        const k=historyKey(account), value=next.length?await sealDeviceSettings(k,next):null;
        if(account===owner && !layout.private && version===historyVersion)await deviceConfigStore(k,{value});
      }).catch(()=>{if(account===owner)memoryState.textContent='暂时无法清理过期历史。';});
    }
    lifetime.onchange=()=>{
      if(!owner||state.mode||layout.private)return;
      prefs.chatDays=Number(lifetime.value);save();expireHistory();showSaved();
    };
    const historyKey=a=>'qa-v1/'+a;
    let writing=Promise.resolve(), historyVersion=0;
    const secretLine=/(?:sk-[\w-]{6,}|(?:密码|口令|动态码|验证码|令牌|密钥|cookie|token|sessionid|castgc|authorization)\s*[是为：:=]|bearer\s+)/i;
    const noteKey=a=>'qa-notes-v1/'+a;
    async function readHistory(a,k=historyKey(a)) {
      const rec=await deviceConfigStore(k);
      if(!rec)return [];
      const raw=await crypto.subtle.decrypt(deviceAAD(k,rec.iv),rec.key,rec.data);
      return JSON.parse(new TextDecoder().decode(raw));
    }
    const noteText=inp('text','',{placeholder:'例如，周三下午参加组会',maxLength:180,'aria-label':'添加记忆'});
    const noteTopic=inp('text','',{placeholder:'课程或场景（可选）',maxlength:40,'aria-label':'记忆所属课程或场景'});
    const noteList=box('helper-notes'),editList=box('helper-edits');
    const notesPanel=el('details',{},[node('summary','长期记忆'),help('最多 20 条，仅加密保存在本设备，直至删除或关闭历史。点「带入提问」后可编辑，发送时随问题一同使用。'),
      noteTopic,noteText,btn('保存记忆',()=>editNotes('add')),noteList]);
    const editsPanel=el('details',{},[node('summary','日程执行记录'),help('最近 30 次已确认操作，仅记录时间和条数。'),editList,btn('清除记录',()=>{prefs.assistantEdits=[];save();editList.replaceChildren();})]);
    function editNotes(action,id,item){
      const a=owner,v=historyVersion,k=noteKey(a),text=(item?.text??noteText.value).trim(),topic=(item?.topic??noteTopic.value).trim();
      const valid=()=>a&&owner===a&&historyVersion===v&&!state.mode&&!layout.private&&prefs.chatRemember;
      if(!valid())return;
      if(['add','update'].includes(action)&&(!text||text.length>180||topic.length>40||secretLine.test(topic+' '+text)))return notifyUI('请输入简短偏好，请勿填写登录信息。');
      writing=writing.catch(()=>{}).then(async()=>{
        if(!valid())return;
        let rows=await readHistory(a,k);
        if(!valid())return;
        if(action==='add'){
          if(rows.length>=20)return notifyUI('已达 20 条，请先删除不用的记忆。');
          rows.unshift({text,topic,id:crypto.randomUUID()});
        }else if(action==='update'){
          const i=rows.findIndex(r=>r.id===id);
          if(i<0)return;
          rows[i]={id,text,topic};
        }else if(action==='remove')rows=rows.filter(r=>r.id!==id);
        if(action){
          const value=rows.length?await sealDeviceSettings(k,rows):null;
          if(!valid())return;
          await deviceConfigStore(k,{value});
          if(!valid())return;
          if(action==='add'&&text===noteText.value.trim())noteText.value='';
        }
        noteList.replaceChildren();
        for(const r of rows){
          const topic=inp('text',r.topic||'',{maxlength:40,placeholder:'所属课程或场景','aria-label':'修改记忆所属课程'});
          const body=inp('text',r.text,{maxlength:180,'aria-label':'修改记忆内容'});
          noteList.append(el('details',{className:'helper-thread-edit'},[node('summary',(r.topic?'「'+r.topic+'」':'')+r.text),
            topic,body,btn('更新记忆',()=>editNotes('update',r.id,{text:body.value,topic:topic.value}))]),flex(btn('带入提问',()=>{
          if(!valid())return;
          const next=question.value+'\n参考偏好：'+r.text;
          if(question.maxLength>0&&next.length>question.maxLength)return notifyUI('请先缩短问题。');
          question.value=next.trim();showPage('chat');resizeInput();question.focus();
        }),btn('删除',()=>editNotes('remove',r.id))));
        }
      }).catch(()=>{if(valid())memoryState.textContent='暂时无法访问本机加密记忆。';});
    }
    notesPanel.ontoggle=()=>{if(notesPanel.open)editNotes();};
    function forgetHistory(account,withNotes=false){
      historyVersion++;resetTurns();
      savedList.replaceChildren();savedQuery.value='';
      if(!account||!window.indexedDB)return Promise.resolve();
      return writing=writing.catch(()=>{}).then(()=>Promise.all([deviceConfigStore(historyKey(account),{}),withNotes&&deviceConfigStore(noteKey(account),{})])).catch(()=>{
        if(account===owner)memoryState.textContent='清空失败，请检查浏览器存储。';
      });
    }
    function archive(who,text,contextAllowed=false){
      if(!prefs.chatRemember||!owner||state.mode||layout.private||!text||secretLine.test(text))return;
      const account=owner, id=historyVersion, thread=threadKey ||= crypto.randomUUID();
      const live=()=>account===owner && !layout.private&&prefs.chatRemember&&id===historyVersion;
      writing=writing.catch(()=>{}).then(async()=>{
        if(!live())return;
        const rows=retained(await readHistory(account));
        const meta=rows.find(r=>(r.thread||'legacy')===thread);
        rows.unshift({when:Date.now(),thread,who,text:text.slice(0,6000),contextAllowed,
          pinned:!!meta?.pinned,caption:meta?.caption,topic:meta?.topic});
        const k=historyKey(account), value=await sealDeviceSettings(k,rows.slice(0,60));
        if(live())await deviceConfigStore(k,{value});
      }).catch(()=>{if(live())memoryState.textContent='当前设备无法加密保存对话，未写入明文。';});
    }
    async function showSaved(){
      const account=owner,id=++historyVersionForView;
      savedList.replaceChildren();
      if(!account||!prefs.chatRemember||layout.private)return;
      try {
        await writing;
        const rows=retained(await readHistory(account));
        if(owner!==account||!prefs.chatRemember||layout.private||id!==historyVersionForView)return;
        const threads=new Map();
        for(const row of rows){
          const id=row.thread||'legacy';
          if(!threads.has(id))threads.set(id,[]);
          threads.get(id).push(row);
        }
        for(const [key,items] of [...threads].sort((a,b)=>Number(!!b[1][0].pinned)-Number(!!a[1][0].pinned))){
          const hits=items.filter(r=>[r.text,r.caption,r.topic].join(' ').toLowerCase().includes(savedQuery.value.toLowerCase()));
          if(!hits.length)continue;
          const caption=items.findLast?.(r=>r.who==='我')||items.at(-1);
          savedList.append(el('details',{},[
            node('summary',(items[0].pinned?'置顶 · ':'')+(items[0].topic?'「'+items[0].topic+'」':'')+
              (items[0].caption||caption.text.slice(0,26))+' · '+items.length+' 条'),
            help(fmt(items[0].when)),threadControls(key,items),
            flex(btn('打开对话',()=>{if(!layout.private&&owner===account&&prefs.chatRemember)newThread(items,key);}),
              btn('删除对话',()=>removeThread(key))),
            ...hits.map(r=>node('p',r.who+' · '+r.text))]));
        }
        if(!savedList.childElementCount)savedList.append(help('没有匹配的历史消息。'));
      }catch{if(account===owner)memoryState.textContent='无法读取此设备上的加密历史。';}
    }
    let historyVersionForView=0;
    savedQuery.oninput=showSaved;
    const policyBox=el('details',{className:'helper-policy'});
    const costReason='本次预计超过本机每日或每月 DeepSeek 预算';
    const modelSpend=()=>assistantSpending(prefs,bj());
    let balanceWindow=null;
    function lowCredit(d){
      const warn=prefs.cloudRates?.warning;
      const cny=d?.balances?.find(b=>b.currency==='CNY');
      if(warn>0&&cny&&Number(cny.total)*100<warn&&!d.insufficientBalance){
        const message='DeepSeek 可用余额低于提醒值 ¥'+(warn/100).toFixed(2)+'。可在设置中查询或充值。';
        notifyUI(message);
        return message;
      }
      return '';
    }
    // The optional low-credit alert fetches no more than once in each 15-minute window.
    async function warnBeforeCloud(active){
      if(!remoteAllowed()||!active()||!(prefs.cloudRates?.warning>0))return true;
      const id=owner,seq=configSeq;
      if(!balanceWindow||balanceWindow.id!==id||balanceWindow.until<Date.now()){
        balanceWindow={id,until:Date.now()+900000,check:apiPost('/api/assistant',{op:'balance',owner:id})
          .then(data=>{
            if(id!==owner||seq!==configSeq||!remoteAllowed())return;
            if(data.insufficientBalance)return true;
            lowCredit(data);return false;
          }).catch(()=>false)};
      }
      if(await balanceWindow.check){
        if(active()&&id===owner&&seq===configSeq&&remoteAllowed()){display({enabled:false});showCredit(false);}
        return false;
      }
      return active()&&id===owner&&seq===configSeq&&remoteAllowed();
    }
    function editPolicy(enabled){
      policyBox.hidden=!enabled;
      policyBox.replaceChildren();
      if(!enabled)return;
      const memory=rememberedStudy();
      const duration=select([['','不记忆'],...[25,45,50,60,90].map(n=>[String(n),n+' 分钟'])],String(memory.minutes||''),'默认学习时长');
      const late=inp('checkbox',''),week=inp('checkbox','');
      late.checked=!!memory.late;
      week.checked=!!memory.weekdays;
      const {used,count,unit,limit,input,output,today,daily}=modelSpend();
      const amount=c=>inp('number',c?String(c/100):'',{min:0,max:100000,step:0.01,placeholder:'未设置'});
      const price=amount(unit),cap=amount(limit),dailyCap=amount(daily),warning=amount(prefs.cloudRates?.warning);
      const rounds=select([['0','仅本次问题'],['1','最近 1 轮'],['2','最近 2 轮'],['4','最近 4 轮']],String(prefs.chatRounds||0),'追问上下文');
      const simple=inp('checkbox','',{'aria-label':'简单查询优先本机'});
      simple.checked=prefs.chatSimple!==false;
      const lock=()=>late.disabled=week.disabled=!duration.value;
      duration.onchange=lock;lock();
      const log=node('small','本月已发起 '+count+' 次 · 预估 ¥'+(used/100).toFixed(2)+(limit?' / ¥'+(limit/100).toFixed(2):''));
      const dailyLog=node('small','今天 '+today.count+' 次 · 预估 ¥'+(today.used/100).toFixed(2)+(daily?' / ¥'+(daily/100).toFixed(2):'')+
        ' · 今日 / 本月回执 '+(today.input+today.output)+' / '+(input+output)+' Token');
      const persist=btn('保存学习偏好与预算',()=>{
        if(!owner||layout.private||state.mode)return;
        if([price,cap,dailyCap,warning].some(f=>!f.validity.valid)||((+cap.value>0||+dailyCap.value>0)&&!(+price.value>0)))return notifyUI('请填写单次费用，金额最多两位小数。');
        if(duration.value)prefs.studyMemory={late:late.checked,weekdays:week.checked,minutes:+duration.value};
        else delete prefs.studyMemory;
        prefs.cloudRates={unit:Math.round(+price.value*100),limit:Math.round(+cap.value*100),
          daily:Math.round(+dailyCap.value*100),warning:Math.round(+warning.value*100)};
        prefs.chatSimple=simple.checked;
        prefs.chatRounds=Number(rounds.value);
        if(!prefs.chatRounds)resetTurns();
        balanceWindow=null;
        if(save())notifyUI('已保存，下一次自动排期生效。');
        editPolicy(true);
      });
      policyBox.append(node('summary','学习偏好与云端预算'),label('默认学习时长',duration),label('自动排期避开上午十点前',late),
        label('仅在周一到周五自动排期',week),help('偏好只在本机用于选择候选时段。选择不记忆并保存即可清除。'),
        label('每次预估（元）',price),label('每月上限（元）',cap),label('每日上限（元）',dailyCap),dailyLog,log,
        label('低余额提醒（元）',warning),help('设置后，云端调用前至多每 15 分钟查询一次人民币余额。留空关闭自动查询。'),
        label('简单查询优先本机',simple),label('追问上下文',rounds),
        help('开启追问后，仅对本对话中普通模型问答做本地摘录。请同时开启相关摘要授权，每次发送前核对摘录。'),
        help('按自填单价估算，发起请求即计入。超过上限时使用本地回答。留空上限表示不限，实际费用以平台账单为准。'),persist);
    }
    function audit(provider,summary){
      if(!owner||state.mode||layout.private)return;
      const row={when:Date.now(),provider,size:(summary?.context||'').length};
      if(provider.startsWith('DeepSeek')){
        const cost=accountForAssistantRequest(prefs,new Date(row.when+28800000).toISOString());
        if(cost===null)throw Error(costReason);
        row.cost=cost;
      }
      prefs.modelCalls=[row,...(Array.isArray(prefs.modelCalls)?prefs.modelCalls:[])].slice(0,30);
      save();return row;
    }
    const auditPanel=el('details',{},[node('summary','模型调用记录'),help('最近 30 次请求。输入输出量采用模型返回的 Token 数，无回执时不估算。'),auditList,btn('清空调用记录',()=>{prefs.modelCalls=[];save();auditList.replaceChildren();})]);
    const archivePanel=el('details',{},[node('summary','历史对话'),savedQuery,savedList,btn('清空历史',async()=>{await forgetHistory(owner);showSaved();})]);
    archivePanel.ontoggle=()=>{if(archivePanel.open)showSaved();};
    memorySwitch.onchange=async()=>{
      if(!owner||layout.private||state.mode){memorySwitch.checked=false;return;}
      prefs.chatRemember=memorySwitch.checked;lifetime.disabled=!memorySwitch.checked;save();
      notesPanel.hidden=!memorySwitch.checked;
      if(!memorySwitch.checked){noteList.replaceChildren();noteText.value=noteTopic.value='';notesPanel.open=false;await forgetHistory(owner,true);archivePanel.open=false;}
      archivePanel.hidden=!memorySwitch.checked;
    };
    localSwitch.onchange=localModel.onchange=()=>{
      if(!owner||layout.private||state.mode)return;
      prefs.ollama=localSwitch.checked;prefs.localModel=localModel.value.trim();save();
    };
    function loadExtras(){
      const enabled=!!owner&&!layout.private&&!state.mode;
      editPolicy(enabled);
      editsPanel.hidden=!enabled;
      editList.replaceChildren();
      if(enabled&&Array.isArray(prefs.assistantEdits))for(const row of prefs.assistantEdits)editList.append(node('p',fmt(row.when)+' · '+(row.undo?'撤销':'确认')+' '+row.count+' 项'));
      memorySwitch.disabled=!enabled||!window.indexedDB||!crypto.subtle;
      memorySwitch.checked=enabled&&!!prefs.chatRemember;
      lifetime.value=String(prefs.chatDays??30);lifetime.disabled=!memorySwitch.checked;expireHistory();
      archivePanel.hidden=!memorySwitch.checked;
      notesPanel.hidden=!memorySwitch.checked;
      if(notesPanel.open&&memorySwitch.checked)editNotes();
      localModel.disabled=localSwitch.disabled=!enabled||!!$('phoneLogin');
      localSwitch.checked=!localSwitch.disabled&&!!prefs.ollama;
      localModel.value=enabled?prefs.localModel||'':'';
      auditList.replaceChildren();
      if(enabled){
        const days=new Map(),charges=new Map();
        for(const item of prefs.modelCalls||[]){
          if(item.cost>0){const k=fmt(item.when).slice(0,5);charges.set(k,(charges.get(k)||0)+item.cost);}
          if(!Number.isSafeInteger(item.input)||!Number.isSafeInteger(item.output))continue;
          const day=fmt(item.when).slice(0,5);
          days.set(day,(days.get(day)||0)+item.input+item.output);
        }
        const peak=Math.max(...days.values(),1);
        for(const [day,cents] of charges)auditList.append(box('chat-token-row',day,el('meter',{min:0,max:Math.max(...charges.values()),value:cents,'aria-label':day+' 预估费用'}),'约 ¥'+(cents/100).toFixed(2)));
        for(const [day,tokens] of days)auditList.append(box('chat-token-row',day,el('meter',{min:0,max:peak,value:tokens,'aria-label':day+' 用量'}),tokens+' Token'));
        for(const item of (prefs.modelCalls||[]) )auditList.append(node('small',fmt(item.when)+' · '+item.provider+(item.provider.startsWith('DeepSeek')?' · '+(item.cost?'约 ¥'+(item.cost/100).toFixed(2):'费用未配置'):'')+' · 摘要 '+item.size+' 字'+(item.input!=null?' · 输入 '+item.input+' / 输出 '+item.output:'')));
      }
    }
    const extras=box('helper-options helper-extras',label('问答窗口',displayMode),
      toggleRow('加密保存历史','本设备保留最近 60 条消息。关闭时删除历史与长期记忆。',memorySwitch),label('历史保留期限',lifetime),memoryState,archivePanel,notesPanel,policyBox,editsPanel,auditPanel,
      toggleRow('优先使用本机 Ollama','仅普通问答，失败后使用内置回答。请使用已下载的本地模型。',localSwitch),localModel,
      help('本机服务使用 127.0.0.1:11434。校园摘要仍需开启数据授权。云端规划由 DeepSeek 开关单独控制。'));
    function openWorkspace(){
      if(layout.private)return notifyUI('先退出隐私模式再使用问答。');
      if(modal.open)modal.close();
      if(panel.hidden)toggle();
      setDisplay('work');showPage('chat');question.focus();
    }
    function richAnswer(body,text){
      body.replaceChildren();
      // Deliberately small text-only subset. Never execute model HTML, URLs or TeX.
      const tokens=text.split(/(\*\*[^*\n]{1,200}\*\*|\x60[^\x60\n]{1,300}\x60|\$[^$\n]{1,300}\$)/g);
      tokens.forEach((v,i)=>{
        if(i%2===0)body.append(v.replace(/^#{1,5}\s+/gm,'').replace(/^[-*]\s+/gm,'• '));
        else if(v.startsWith('**'))body.append(node('strong',v.slice(2,-2)));
        else if(v[0]==='$'){
          const math=node('span','','chat-math');
          const expression=v.slice(1,-1).replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g,'($1)/($2)').replace(/\\times/g,'×').replace(/\\cdot/g,'·').replace(/\\sqrt\{([^{}]+)\}/g,'√($1)');
          expression.split(/([\^_](?:\{[^{}]+\}|\w))/g).forEach((t,j)=>{
            if(j%2)math.append(node(t[0]==='^'?'sup':'sub',t.slice(1).replace(/[{}]/g,'')));else math.append(t);
          });
          body.append(math);
        }else body.append(node('code',v.slice(1,-1)));
      });
    }

    const settings = box(
      'helper-config',
      box('helper-options-scroll', preference, keyCard, box('helper-notice', icon('shield'), note),extras),
      box(
        'helper-actions',
        btn('恢复位置', () => position(null), 'helper-restore'),
        btn('保存设置', () => configure('set'), 'primary')
      )
    );
    settings.id = 'assistantSettings';
    note.setAttribute('role', 'status');
    const messages = el('div', {
      className: 'helper-messages',
      role: 'log',
      'aria-label': '问答记录',
      'aria-live': 'polite',
      tabindex: 0,
    });
    const question = el('textarea', {
      rows: 1,
      maxlength: 1200,
      placeholder: '输入你的问题…',
      'aria-label': '向校园助手提问',
      title: 'Enter 发送，Shift + Enter 换行',
    });
    const send = action('发送', 'sendUp', () => ask(), 'helper-send');
    const welcome = box(
      'helper-welcome',
      box('helper-scene', mascot()),
      el('h2', {}, ['你好，我是', node('span', '成电小助手')]),
      node('p', '可以问我课程，也可以说「安排未来三天的期末复习」。')
    );
    const shortcuts = [
      ['下一节课', 'calendar', 'lilac'],
      ['近期考试', 'exam', 'amber'],
      ['我的成绩', 'cap', 'blue'],
      ['班车', 'bus', 'mint'],
      ['待办', 'tasks', 'peach'],
      ['一卡通', 'card', 'sky'],
    ];
    const quick = box(
      'helper-prompts',
      box('helper-between', node('strong', '快捷查询'), box('helper-local', icon('shield'), '仅在本机查询')),
      box(
        'helper-grid',
        ...shortcuts.map(([q, symbol, tint]) => {
          const choice = btn(
            '',
            () => {
              if (send.disabled) return;
              ask(true, q);
            },
            'helper-prompt'
          );
          choice.append(box('helper-symbol ' + tint, icon(symbol)), node('span', q), icon('right'));
          return choice;
        })
      )
    );
    const starters = box('helper-starters', welcome, quick);
    const scope = questionScopes(showPage, question);
    ${assistantThreads}
    const composer = box('helper-compose', chooser, fileList, question, box('helper-between', scope.trigger,
      box('helper-tools',startChat,attach,stopAnswer,send)));
    const thread = box('helper-thread', messages, starters, scope.picker, box('helper-foot', composer));
    function showPage(page, focus = true) {
      const wasPicking = !scope.picker.hidden;
      const picking = page === 'scope';
      const config = page === 'settings';
      if(config)loadExtras();
      settings.hidden = !config;
      thread.hidden = config;
      gear.hidden = page !== 'chat';
      back.hidden = page === 'chat';
      clear.hidden = page !== 'chat' || !messages.childElementCount;
      title.textContent = config ? '问答设置' : picking ? '问答范围' : '校园问答';
      if (!config) key.value = '';
      scope.setOpen(picking);
      thread.classList.toggle('helper-scoping', picking);
      if (focus) {
        const target =
          picking && matchMedia('(pointer:fine)').matches
            ? scope.search
            : page !== 'chat'
              ? back
              : wasPicking
                ? scope.trigger
                : gear;
        target.focus({ preventScroll: true });
      }
      resizeInput();
    }
    question.onfocus = () => {
      if (!scope.picker.hidden) showPage('chat', false);
    };
    function resizeInput() {
      if (thread.hidden || panel.hidden) return;
      question.style.height = 'auto';
      question.style.height = question.scrollHeight + 'px';
      composer.classList.toggle('has-text', !!question.value.trim());
    }
    question.oninput = resizeInput;
    function showThread(active) {
      thread.classList.toggle('in-chat', active);
      welcome.hidden = active;
      clear.hidden = !active || !settings.hidden || !scope.picker.hidden;
      messages.hidden = !active;
      if (!active) starters.scrollTop = 0;
    }
    panel.append(heading, settings, thread);
    root.append(bubble, panel);
    const creditDialog = el('dialog', {
      id: 'assistantCredit',
      role: 'alertdialog',
      'aria-labelledby': 'assistantCreditTitle',
      'aria-describedby': 'assistantCreditNote',
    });
    let planningCredit = false;
    function dismissCredit(settingsRequested) {
      creditDialog.close();
      if (settingsRequested) return openSettings();
      if (planningCredit) return;
      if (panel.hidden) toggle();
      showPage('chat', false);
      question.focus();
    }
    const resume = btn('继续本地问答', () => dismissCredit(false));
    const recharge = el('a', {
      className: 'desk-btn primary',
      href: 'https://platform.deepseek.com/top_up',
      target: '_blank',
      rel: 'noopener noreferrer',
      text: '前往充值',
    });
    const creditNote = el('p', { id: 'assistantCreditNote' });
    function showCredit(fromQuery, planning = false) {
      if (creditDialog.open || layout.private) return;
      planningCredit = planning;
      resume.textContent = planning ? '查看本地规划' : '继续本地问答';
      creditNote.textContent =
        (planning ? '本次已生成本地规划。' : fromQuery ? '当前余额不足以调用 API。' : '本次已使用本地问答。') +
        'DeepSeek 已暂停。充值后，请在设置中重新启用。';
      creditDialog.showModal();
      resume.focus();
    }
    creditDialog.append(
      box('helper-credit-icon', icon('card')),
      el('h2', { id: 'assistantCreditTitle', text: 'DeepSeek 余额不足' }),
      creditNote,
      flex(
        btn('打开设置', () => dismissCredit(true)),
        resume,
        recharge
      )
    );
    document.body.append(root, creditDialog);
    let remote = false,
      generation = 0,
      configSeq = 0,
      drag = null,
      moved = false;
    // Use the visible viewport so scrollbars, phone keyboards and zoom do not
    // move the close button or composer beyond the edge of the screen.
    function position(point) {
      const view = window.visualViewport;
      const width = Math.floor(view?.width || document.documentElement.clientWidth);
      const height = Math.floor(view?.height || innerHeight);
      const left = view?.offsetLeft || 0,
        top = view?.offsetTop || 0;
      const edge = width < 500 ? 8 : 20;
      const bottom = panel.hidden && innerWidth <= 860 ? 92 : edge;
      root.style.setProperty('--helper-width', Math.max(1, width - edge * 2) + 'px');
      root.style.setProperty('--helper-height', Math.max(1, height - edge * 2) + 'px');
      panel.classList.toggle('helper-short', height - 2 * edge < 605);
      panel.classList.toggle('helper-tiny', height - 2 * edge < 385);
      const clamp = (n, start, end) => Math.max(start, Math.min(end, n));
      if(!panel.hidden && root.dataset.display==='work')point={x:(width-root.offsetWidth)/2/innerWidth,y:0};
      else if(!panel.hidden && root.dataset.display==='side')point={x:1,y:0};
      const x = clamp((point?.x ?? 1) * innerWidth, left + edge, left + width - root.offsetWidth - edge);
      const y = clamp((point?.y ?? 1) * innerHeight, top + edge, top + height - root.offsetHeight - bottom);
      root.style.left = Math.round(x) + 'px';
      root.style.top = Math.round(y) + 'px';
      if (!point) store('campus-helper-pos', null);
    }
    function fit() {
      if (drag) return;
      position(read('campus-helper-pos', {}) || {});
      resizeInput();
    }
    new ResizeObserver(fit).observe(root);
    window.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('scroll', fit);
    for (const handle of [grip, bubble]) {
      handle.onpointerdown = (e) => {
        if(handle===grip && root.dataset.display!=='float')return;
        if (e.button !== 0 || drag) return;
        moved = false;
        drag = { x: e.clientX, y: e.clientY, left: root.offsetLeft, top: root.offsetTop, id: e.pointerId };
        handle.setPointerCapture(e.pointerId);
      };
      handle.onpointermove = (e) => {
        if (!drag || drag.id !== e.pointerId || !handle.hasPointerCapture(e.pointerId)) return;
        const dx = e.clientX - drag.x,
          dy = e.clientY - drag.y;
        if (!moved && Math.hypot(dx, dy) < 5) return;
        moved = true;
        root.classList.add('is-dragging');
        position({ x: (drag.left + dx) / innerWidth, y: (drag.top + dy) / innerHeight });
      };
      handle.onpointercancel = handle.onlostpointercapture = (e) => {
        if (drag?.id !== e.pointerId) return;
        drag = null;
        moved = false;
        root.classList.remove('is-dragging');
        fit();
      };
      handle.onpointerup = (e) => {
        if (drag?.id !== e.pointerId) return;
        if (moved)
          store('campus-helper-pos', { x: root.offsetLeft / innerWidth, y: root.offsetTop / innerHeight });
        drag = null;
        root.classList.remove('is-dragging');
      };
    }
    const remoteAllowed = () => !!owner && !state.mode && !layout.private;
    function display(d) {
      remote = !!d.enabled;
      use.checked = remote;
      analyze.checked = d.analyze !== false;
      model.value = d.model || 'deepseek-flash';
      key.placeholder = d.configured ? '已配置，留空则保留' : 'DeepSeek API 密钥';
      status.textContent = remote ? 'DeepSeek' : '本地问答';
      status.classList.toggle('is-cloud', remote);
    }
    function clearBalance() {
      balanceInfo.replaceChildren();
      checkBalance.textContent = '查询余额';
      checkBalance.disabled = false;
    }
    key.addEventListener('input', () => balanceInfo.replaceChildren());
    async function queryBalance() {
      if (checkBalance.disabled) return;
      if (!remoteAllowed()) {
        balanceInfo.textContent = '请在已登录的在线控制台查询。';
        return;
      }
      if (key.value.trim()) {
        balanceInfo.textContent = '请先保存新密钥，再查询该账号的余额。';
        return;
      }
      const seq = configSeq;
      checkBalance.disabled = true;
      checkBalance.textContent = '查询中…';
      balanceInfo.replaceChildren();
      try {
        const d = await apiPost('/api/assistant', { op: 'balance', owner });
        if (seq !== configSeq || !remoteAllowed() || panel.hidden) return;
        if (!d.enabled && remote) display(d);
        if (key.value.trim()) return;
        if (d.balances?.length) {
          for (const b of d.balances) {
            balanceInfo.append(
              box(
                'helper-currency',
                node('strong', '可用余额  ' + b.total + ' ' + b.currency),
                node('span', '充值余额 ' + b.paid + '  ·  赠金 ' + b.granted)
              )
            );
          }
        } else balanceInfo.textContent = d.reason || (d.insufficientBalance ? '余额不足' : '请重新查询余额');
        const warning=lowCredit(d);
        if(warning)balanceInfo.append(help(warning));
        if (d.insufficientBalance) showCredit(true);
      } catch {
        if (seq === configSeq) balanceInfo.textContent = '余额查询失败，请稍后重试。';
      } finally {
        if (seq === configSeq) {
          checkBalance.disabled = false;
          checkBalance.textContent = '查询余额';
        }
      }
    }
    async function sealCredential(value, account) {
      const data = new TextEncoder().encode(value);
      try {
        const { spki, label } = await apiPost('/api/assistant', { owner: account, op: 'prepare' });
        const publicKey = await crypto.subtle.importKey(
          'spki',
          Uint8Array.from(atob(spki), (c) => c.charCodeAt(0)),
          { name: 'RSA-OAEP', hash: 'SHA-256' },
          false,
          ['encrypt']
        );
        const ciphertext = await crypto.subtle.encrypt(
          { name: 'RSA-OAEP', label: new TextEncoder().encode(label) },
          publicKey,
          data
        );
        return btoa(String.fromCharCode(...new Uint8Array(ciphertext)));
      } catch {
        throw Error('无法加密提交密钥，请重新打开控制台后再试');
      } finally {
        data.fill(0);
      }
    }
    async function configure(op) {
      clearBalance();
      if(op!=='status'){balanceWindow=null;replyCache=null;}
      const account = owner,
        seq = ++configSeq;
      key.disabled = use.disabled = analyze.disabled = model.disabled = !remoteAllowed();
      if (!remoteAllowed()) {
        key.value = '';
        display({});
        note.textContent = '当前仅可使用本地问答。请在已登录的在线控制台退出隐私模式后配置。';
        return;
      }
      const body = { owner, op };
      const entered = op === 'set' ? key.value.trim() : '';
      key.value = '';
      try {
        if (op === 'set') {
          Object.assign(body, { enabled: use.checked, model: model.value, analyze: analyze.checked });
          if (entered) {
            if (!/^sk-[A-Za-z0-9_-]{12,240}$/.test(entered)) throw Error('请检查 DeepSeek API 密钥格式');
            note.textContent = '正在加密保存…';
            body.sealed = await sealCredential(entered, account);
            if (account !== owner || seq !== configSeq || !remoteAllowed()) return;
          }
        }
        const d = await apiPost('/api/assistant', body);
        if (account !== owner || seq !== configSeq) return;
        display(d);
        note.textContent =
          (op === 'forget' ? '已清除密钥。' : op === 'set' ? '设置已保存。' : '') +
          (d.encrypted
            ? d.configured
              ? '密钥已在本机加密保存。保存设置后，重启会恢复所选模型和开关。'
              : '密钥将加密保存在本机。'
            : '当前仅在会话内保留密钥，最长两小时。') +
          '仅查余额或云端提问时向 DeepSeek 鉴权，提问可能产生费用。';
      } catch (e) {
        if (seq !== configSeq) return;
        display({});
        note.textContent = e.message + '，暂用本地问答。';
      }
    }
    function toggle(ev) {
      if (ev?.detail && moved && ev.currentTarget === bubble) {
        moved = false;
        return;
      }
      panel.hidden = !panel.hidden;
      if(!panel.hidden){setDisplay(layout.chatDisplay||'float');loadExtras();}
      bubble.hidden = !panel.hidden;
      bubble.setAttribute('aria-expanded', String(!panel.hidden));
      key.value = '';
      fit();
      showPage('chat', false);
      if (!panel.hidden) {
        if (owner && !layout.private) scope.restore(prefs.assistantScope);
        if (matchMedia('(pointer:fine)').matches) question.focus({ preventScroll: true });
        else gear.focus({ preventScroll: true });
        configure('status');
      } else {
        clearBalance();
        bubble.focus();
      }
    }
    function say(who, text, sections = [], remember=true, contextAllowed=false) {
      showThread(true);
      const mine = who === '我';
      const pending = who === '校园助手';
      const body = node('div', text, 'helper-copy');
      if(remember&&!pending)archive(who,[text,...sections.map(p=>p.title+' '+p.text)].join('\n'),contextAllowed);
      if(!mine&&!pending&&/DeepSeek|Ollama/.test(who))richAnswer(body,text);
      for (const part of sections) body.append(node('strong', part.title, 'helper-fact'), part.text);
      const row = mine
        ? box('helper-me', body)
        : box('helper-answer', box('helper-attribution', mascot(), node('small', who)), body);
      row.classList.toggle('helper-pending', pending);
      messages.append(row);
      while (messages.children.length > 24) messages.firstElementChild.remove();
      // Let the start of a long answer stay readable.
      messages.scrollTop = messages.scrollHeight;
      if (row.offsetHeight > messages.clientHeight)
        messages.scrollTop += row.getBoundingClientRect().top - messages.getBoundingClientRect().top;
      return row;
    }
    function local(q) {
      const now = nowDay + nowTime;
      const format = (e) =>
        [e.date, (e.from || '') + (e.to ? '–' + e.to : ''), e.name, e.place].filter(Boolean).join(' ');
      const list = planningRows().filter((e) => !e.done && e.date + (e.to || e.from || '23:59') >= now);
      if (/复习|备考|学习计划/.test(q)) {
        const next = list.find((e) => e.kind === '考试');
        return (
          (next ? '最近一场是 ' + format(next) + '。' : '') +
          '打开课表与考试里的复习计划，先填掌握程度和可用时间，再预览智能排期。先做一套限时题，按错因补知识点，隔天复做错题。'
        );
      }
      if (/同步|登录|验证|202/.test(q))
        return '在首页点「同步教务」。可在「偏好」查看登录、课表、考表和下次检查时间。遇到学校验证请使用官方入口，原记录会保留。';
      if (/导出|备份|迁移/.test(q))
        return '课表页可导出 Excel、CSV 或日历。在偏好里的「加密备份与恢复」可迁移日程和学习规划，另一台设备需使用相同校园账号。';
      if (/规划|选课/.test(q))
        return '进入选课规划，选择学期，搜索课程、选择平台后加入草稿。核对周次和冲突，再保存方案。正式选课仍需到教务系统完成。';
      if (/成绩|绩点|学分/.test(q))
        return '打开成绩页，输入课程名或课号筛选。展开学业分析可对比学期、检查学分缺口和模拟目标绩点。';
      if (/自习|空教室/.test(q))
        return '在「自习室」选择日期、节次、校区和楼栋。请留意临时借用提示，到场后再核对。';
      if (/(DeepSeek|API).*余额/i.test(q)) return '请点「设置」里的「查询余额」，查看 DeepSeek 账户余额。';
      const courses = list.filter((e) => e.name && (q.includes(e.name) || e.name.includes(q)));
      if (courses.length) return courses.slice(0, 4).map(format).join('\n');
      const news = state.notices?.filter((n) => n.title?.includes(q)).slice(0, 3);
      if (news?.length) return '相关通知\n' + news.map((n) => n.title).join('\n');
      if (/问答|助手|deepseek|密钥/i.test(q))
        return '在窗口上方点「设置」，可以只配置密钥，也可以同时勾选启用 DeepSeek。关闭或额度不足会继续用本地问答。';
      return '可以在下方选择「成绩与绩点」「我的课表」等查询范围，或输入「明天有什么课」「上学期绩点是多少」。';
    }
    async function ask(forceLocal, shortcut, regenerate=false) {
      const q = shortcut || question.value.trim(),
        seq = generation,
        configAtSend = configSeq;
      if (!q || send.disabled || !state.brief) return;
      if (!scope.picker.hidden) showPage('chat', false);
      if (
        /(?:sk-[\w-]{6,}|(?:密码|口令|验证码|密钥|令牌|cookie|token|sessionid|castgc)\s*[是为：:=]|bearer\s+)/i.test(
          q
        )
      ) {
        question.value = '';
        resizeInput();
        return say('本地问答', '疑似包含口令或密钥，已清除。请在「设置」里单独配置 API 密钥。');
      }
      if (layout.private) return notifyUI('请先退出隐私模式再提问。');
      if(attach.disabled)return notifyUI('正在解析资料，请稍候。');
      if (!shortcut) question.value = '';
      if(!shortcut&&!files.length&&scope.value==='auto'&&prefs.chatSimple!==false&&
        /^(?:我的课表|我的成绩|下一节课|待办|一卡通余额|电量|下一场考试|班车|我的待办)[?？]?$/.test(q))forceLocal=true;
      resizeInput();
      say('我', q);
      send.disabled = send.hidden = true; stopAnswer.hidden=false;
      const pending = say('校园助手', '正在查询…');
      const inputScope=scope.value;
      const docs=shortcut?[]:files.slice();
      const retry=answer=>{
        if(shortcut)return;
        if(docs.length)renderSourceLinks(answer,parts,docs);
        const again=btn('重新生成',()=>{
          if(!active()||send.disabled)return;
          if(question.value.trim())return notifyUI('请先处理输入框里的草稿。');
          if(inputScope!==scope.value||docs.length!==files.length||docs.some((f,i)=>files[i]!==f))
            return notifyUI('问答范围或资料已变化，请重新输入问题。');
          question.value=q;ask(false,undefined,true);
        },'helper-retry');
        answer.append(again);
      };
      let parts=[];
      const controller = (reading = new AbortController());
      const account = owner;
      const active = () =>
        seq === generation && account === owner && !layout.private && !controller.signal.aborted;
      let reason = '',
        insufficientBalance = false;
      try {
        const useFiles=docs.length>0;
        const batch=!useFiles&&['auto','tasks'].includes(scope.value) && taskPlan(q);
        if(batch){
          if(batch.error)return say('本地问答',batch.error);
          const {share,expand}=planForModel(batch,q);
          let proposal;
          if(share && forceLocal!==true && remote && use.checked && analyze.checked && modelSpend().blocked)reason=costReason;
          if(!reason && share && forceLocal!==true && remote && use.checked && analyze.checked && remoteAllowed() && configAtSend===configSeq){
            pending.lastElementChild.textContent='DeepSeek 正在协调 '+batch.jobs.length+' 项安排…';
            try{
              if(!await warnBeforeCloud(active)||!active()||configAtSend!==configSeq)throw Error();
              const entry=audit('DeepSeek · 任务排期',share);
              const res=await askWithUpdates({op:'plan',owner,...share},controller.signal,()=>{});
              if(!active() || configAtSend!==configSeq)return;
              recordUsage(entry,res);display(res);
              insufficientBalance=res.insufficientBalance===true;
              const proposed=res.plan&&expand(res.plan);
              if(proposed && choosePlan(batch.jobs,proposed))proposal=proposed;
              else reason=res.reason || '云端方案未通过本机校验';
            }catch{reason='云端规划暂时不可用';}
          }
          if(!active() || configAtSend!==configSeq)return;
          pending.remove();
          const answer=say(proposal?'DeepSeek · 日程规划':'本机日程规划',
            (reason?reason+'，已使用本机排期。\n':'')+'请核对每项安排，确认后才会保存。');
          previewPlan(batch,answer,active,proposal);
          return;
        }
        parts = useFiles?evidence(q):await campusFacts(q, forceLocal === true ? 'auto' : inputScope, controller.signal);
        if (!active()) return;
        const sources = parts
          .filter((p) => p.share)
          .map((p) => p.title)
          .join('、');
        const followup=!useFiles&&!parts.length&&!shortcut&&inputScope==='auto'&&forceLocal!==true&&analyze.checked&&
          !/余额|邮箱|授权码|个人资料|登录|密码/.test(q)?assistantDigest(turns,prefs.chatRounds):'';
        const summary = assistantSummary(followup?[{title:'历史问答节选，仅供理解追问',text:followup,share:true}]:parts, q);
        const share = (parts.length||followup) && analyze.checked ? summary : null;
        const general = !useFiles&&!parts.length && summary.question && !/我的|我今天|我明天|余额|邮箱|授权码/.test(q);
        const localFirst=forceLocal!==true&&localSwitch.checked&&!localSwitch.disabled;
        const vendor=localFirst?'Ollama':'DeepSeek';
        const eligible=!!prefs.chatRounds&&!useFiles&&!parts.length&&!secretLine.test(q);
        const cacheable=general&&!share&&!shortcut&&forceLocal!==true&&!prefs.chatRounds&&inputScope==='auto'&&
          (localFirst||remote&&use.checked)&&!/(?:今天|明天|这周|现在|当前|最新|最近|实时|多少|日期|时间|安排|日程|考试|通知|课程|作业)/.test(q);
        const cacheKey=JSON.stringify([vendor,localFirst?prefs.localModel:model.value,q]);
        const modelReply=(name,text,hit=false)=>{
          const answer=say(name,text,[],true,eligible);
          if(eligible)saveTurn(q,text);
          if(cacheable&&!hit)replyCache={account,key:cacheKey,text,until:Date.now()+60000};
          if(share?.context)answer.append(el('details',{className:'helper-references'},[
            node('summary','查看本机依据'),node('p',share.context)]));
          if(!useFiles&&inputScope==='auto')suggestedActions(q,answer,active,()=>{if(!panel.hidden)toggle();});
          retry(answer);
          return answer;
        };
        if(!regenerate&&cacheable&&replyCache?.account===account&&replyCache?.key===cacheKey&&replyCache?.until>Date.now()){
          return modelReply(vendor+' · 本机缓存',replyCache.text,true);
        }
        if((useFiles||followup)&&share?.context&&(localFirst||(remote&&use.checked&&!modelSpend().blocked))&&
          !confirm('将以下'+(followup?'历史问答':'资料')+'节选交给'+(localFirst?'本机模型':'DeepSeek')+'。取消则仅在本机查看。\n\n'+share.context)){
          return retry(say('本机摘录','未发送给模型。',parts,false));
        }
        if(localFirst && (general||(share?.context&&share.question))) {
          const payload=share||{question:summary.question};
          pending.lastElementChild.textContent='正在询问本机 Ollama…';
          try{
            audit('Ollama',payload);
            const res=await apiPost('/api/ollama',{owner,model:prefs.localModel,...payload});
            if(!active()||configSeq!==configAtSend)return;
            if(res.answer){
              pending.remove();
              modelReply('Ollama',res.answer);
              return;
            }
            reason=res.reason;
          }catch{reason='本机模型暂不可用';}
          if(!active())return;
        }
        if(!localFirst && forceLocal!==true && remote && use.checked && (general||share?.context) && modelSpend().blocked)reason=costReason;
        if (
          !reason && !localFirst && forceLocal !== true &&
          remote &&
          use.checked &&
          remoteAllowed() &&
          configAtSend === configSeq &&
          (general || (share?.context && share.question))
        ) {
          try {
            pending.lastElementChild.textContent = share ? '正在分析 · ' + sources : '正在询问 DeepSeek…';
            if(!await warnBeforeCloud(active)||!active()||configAtSend!==configSeq)throw Error();
            const entry=audit('DeepSeek · 问答',share);
            const res = await askWithUpdates({
              op: 'ask',
              owner,
              ...(share || { question: summary.question }),
            },controller.signal,text=>{
              if (!active() || configAtSend!==configSeq) return;
              const follow = messages.scrollHeight-messages.clientHeight-messages.scrollTop<54;
              pending.lastElementChild.textContent=text;
              if(follow) messages.scrollTop=messages.scrollHeight;
            });
            if (seq !== generation) return;
            if (configAtSend === configSeq) {recordUsage(entry,res);display(res);}
            if (res.answer) {
              pending.remove();
              if (!active() || configAtSend !== configSeq) return;
              modelReply(sources ? 'DeepSeek · ' + sources : 'DeepSeek',res.answer);
              return;
            }
            reason = res.reason;
            insufficientBalance = res.insufficientBalance === true;
          } catch {
            reason = '服务暂时不可用';
          }
        }
        pending.remove();
        if (active()) {
          const answer=say(
            '本地问答',
            (reason ? reason + '，已切换到本地问答。\n' : '') + (parts.length ? '' : local(q)),
            parts, !useFiles
          );
          retry(answer);
          if (!useFiles&&(inputScope==='auto' || forceLocal===true)) suggestedActions(q,answer,active,()=>{if(!panel.hidden)toggle();});
        }
      } catch {
        if (active()) say('本地问答', '本次查询未完成，请检查登录状态或选择数据范围后重试。');
      } finally {
        if (seq === generation && insufficientBalance) {
          clearBalance();
          showCredit(false);
        }
        if (reading === controller) reading = null;
        pending.remove();
        if (seq === generation) {send.disabled=send.hidden=false;stopAnswer.hidden=true;}
      }
    }
    question.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        ask();
      }
    };
    panel.onkeydown = (e) => {
      if (e.key === 'Escape' && !e.isComposing) {
        e.stopPropagation();
        if (!settings.hidden || !scope.picker.hidden) showPage('chat');
        else toggle();
      }
    };
    function reset(close = true) {
      generation++;historyVersionForView++;
      threadKey='';resetTurns();balanceWindow=null;discardFiles();stopAnswer.hidden=true;send.hidden=false;
      if(!close&&prefs.chatRemember)void forgetHistory(owner);
      savedList.replaceChildren();auditList.replaceChildren();savedQuery.value=localModel.value='';
      noteList.replaceChildren();editList.replaceChildren();noteText.value=noteTopic.value='';
      notesPanel.open=editsPanel.open=archivePanel.open=auditPanel.open=policyBox.open=false;
      policyBox.replaceChildren();
      memoryState.textContent='';
      reading?.abort();reading=null;
      scope.restore('auto');
      if (!close && owner && !layout.private && prefs.assistantScope) {
        delete prefs.assistantScope;
        save();
      }
      if (creditDialog.open) creditDialog.close();
      messages.replaceChildren();
      question.value = key.value = '';
      send.disabled = false;
      if (close) {
        configSeq++;
        clearBalance();
        bubble.setAttribute('aria-expanded', 'false');
        panel.hidden = true;
        bubble.hidden = false;
        settings.hidden = true;
        display({});
      }
      showPage('chat', false);
      showThread(false);
      resizeInput();
    }
    function openSettings() {
      if (modal.open) modal.close();
      if (panel.hidden) toggle();
      showPage('settings', false);
      key.focus();
    }
    async function advise(parts, question, active, onSend) {
      const account = owner, seq = generation, config = configSeq;
      const allowed = () => active() && account === owner && seq === generation &&
        config === configSeq && remoteAllowed();
      const stopped = {reason: '本次未调用 DeepSeek'};
      if (!allowed()) return stopped;
      const settings = await apiPost('/api/assistant', {op: 'status', owner: account});
      if (!allowed()) return stopped;
      if (!settings.configured || !settings.enabled || !settings.analyze) {
        return {reason: !settings.configured ? '尚未配置 DeepSeek' :
          !settings.enabled ? '未启用 DeepSeek' : '未开启「发送相关校园摘要」'};
      }
      const safe = assistantSummary(parts, question);
      if (!safe.context || !safe.question) return {reason: '可分享的摘要不足'};
      if(modelSpend().blocked)return {reason:costReason};
      if(!await warnBeforeCloud(allowed)||!allowed())return {reason:'当前未调用 DeepSeek'};
      if(modelSpend().blocked)return {reason:costReason};
      onSend();
      const entry=audit('DeepSeek · 学习与规划',safe);
      const result = await apiPost('/api/assistant', {op: 'ask', owner: account, ...safe});
      if (!allowed()) return stopped;
      recordUsage(entry,result);
      if (result.insufficientBalance) {
        display(result);
        clearBalance();
        showCredit(false, true);
        return {reason: 'DeepSeek 余额不足'};
      }
      return result;
    }
    reset();
    return { reset, advise, openSettings,openWorkspace,forgetHistory };
  }
  const helper = campusAssistant();
`;
