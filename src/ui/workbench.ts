export const workbench = String.raw`
  const pageTools = ['plan', 'grade', 'bill'];
  let activeTool = '';
  const planTabs = $('view-plan').querySelectorAll('.plan-nav button');
  function selectPlanPart(id) {
    for (const tab of planTabs) {
      const target = tab.getAttribute('aria-controls');
      $(target).hidden = target !== id;
      tab.setAttribute('aria-pressed', String(target === id));
    }
  }
  for (const tab of planTabs) tab.onclick = () => selectPlanPart(tab.getAttribute('aria-controls'));

  function toolPage(key) {
    if (modal.open || !state.brief) return;
    if (!pageTools.includes(key)) {
      if (activeTool) {
        fetchId++;
        modal.append(main);
        main.replaceChildren();
        activeTool = view = '';
      }
      return;
    }
    activeTool = view = key;
    fetchId++;
    const target = key === 'plan' ? $('plan-agenda') : $('view-' + key);
    target.prepend(main);
    main.replaceChildren(node('h2', titles[key]));
    panels[key]();
  }
  const deck = $('view-today').querySelector('.grid-2');
  const sections = [...deck.querySelectorAll(':scope > .stack > article')];
  const sectionName = ['课程安排', '近期考试', '下一班校车', '校园通知'];
  const sectionOrder = () => layout.sections || [0, 1, 2, 3];
  function drawDeck() {
    deck.classList.toggle('custom-deck', !!(layout.sections || layout.fold?.length || layout.full?.length));
    sections.forEach((card, i) => {
      card.style.order = String(sectionOrder().indexOf(i));
      card.hidden = !!layout.fold?.includes(i);
      card.classList.toggle('span-two', !!layout.full?.includes(i));
      const handle = card.querySelector('h2');
      handle.draggable = true;
      handle.title = '拖动标题可调整板块位置';
      handle.ondragstart = (e) => e.dataTransfer.setData('application/x-campus-section', String(i));
      card.ondragover = (e) => {
        if (e.dataTransfer.types.includes('application/x-campus-section')) e.preventDefault();
      };
      card.ondrop = (e) => {
        const id = e.dataTransfer.getData('application/x-campus-section');
        if (!/^[0-3]$/.test(id)) return;
        e.preventDefault();
        moveSection(+id, sectionOrder().indexOf(i));
      };
    });
    const header = document.querySelector('.hero');
    const data = layout.banner;
    const custom =
      !layout.private &&
      typeof data === 'string' &&
      /^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(data);
    header.classList.toggle('custom-hero', !!custom);
    header.style.setProperty('--campus-art', custom ? 'url("' + data + '")' : 'none');
  }
  function moveSection(i, pos) {
    const next = sectionOrder().filter((x) => x !== i);
    next.splice(pos, 0, i);
    layout.sections = next;
    saveAppearance();
  }
  function deckEditor() {
    const area = box('desk-box');
    const update = () => {
      area.replaceChildren(node('strong', '首页板块'), help('拖动首页板块标题排序，也可在这里调整显示和宽度。'));
      sectionOrder().forEach((i, pos) => {
        const toggle = (k) => {
          const arr = new Set(layout[k] || []);
          if (arr.has(i)) arr.delete(i);
          else arr.add(i);
          layout[k] = [...arr];
          saveAppearance();
          update();
        };
        const up = btn('上移', () => {
          moveSection(i, pos - 1);
          update();
        });
        up.disabled = pos === 0;
        const down = btn('下移', () => {
          moveSection(i, pos + 1);
          update();
        });
        down.disabled = pos === sections.length - 1;
        area.append(
          line(
            sectionName[i],
            layout.fold?.includes(i) ? '已隐藏' : layout.full?.includes(i) ? '整行' : '半宽',
            up,
            down,
            btn(layout.full?.includes(i) ? '半宽' : '整行', () => toggle('full')),
            btn(layout.fold?.includes(i) ? '显示' : '隐藏', () => toggle('fold'))
          )
        );
      });
      area.append(
        btn('恢复板块布局', () => {
          delete layout.sections;
          delete layout.fold;
          delete layout.full;
          saveAppearance();
          update();
        })
      );
    };
    update();
    const file = inp('file', '', { accept: 'image/png,image/jpeg,image/webp' });
    file.onchange = async () => {
      const photo = file.files[0];
      if (!photo) return;
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(photo.type) || photo.size > 5 * 1024 * 1024)
        return notifyUI('请选择不超过 5 MB 的 PNG、JPEG 或 WebP 图片');
      try {
        const image = await createImageBitmap(photo);
        const canvas = el('canvas', { width: 1280, height: 360 });
        const ratio = Math.max(1280 / image.width, 360 / image.height);
        canvas
          .getContext('2d')
          .drawImage(
            image,
            (1280 - image.width * ratio) / 2,
            (360 - image.height * ratio) / 2,
            image.width * ratio,
            image.height * ratio
          );
        image.close();
        layout.banner = canvas.toDataURL('image/jpeg', 0.84);
        saveAppearance();
      } catch {
        notifyUI('图片无法加载');
      }
    };
    return box(
      '',
      area,
      flex(
        label('本地首页横幅', file),
        btn('恢复校园插画', () => {
          delete layout.banner;
          saveAppearance();
        })
      )
    );
  }
  let tableMode = 'week';
  function alternateTable(courses, week) {
    const out = $('ttContainer'),
      day = $('singleDay');
    $('timetableHeading').textContent = tableMode === 'day' ? '日课表' : tableMode === 'pair' ? '单双周对比' : '周课表';
    day.hidden = tableMode !== 'day';
    if (tableMode === 'week') return false;
    const getRows = (n, d) =>
      courses
        .flatMap((c) =>
          c.weeks?.includes(n)
            ? (c.slots || []).filter((s) => Number(s.dayOfWeek) === d).map((s) => ({ c, s }))
            : []
        )
        .sort((a, b) => a.s.startSection - b.s.startSection);
    const part = (w, d) => {
      const entries = getRows(w, d);
      const block = box('slot-day');
      if (!entries.length) block.append(help('无课程'));
      for (const { c, s } of entries) {
        const lesson = btn('', () => showCourseDetail(c, d, s.startSection, s.endSection));
        const sections = '第 ' + s.startSection + (s.startSection === s.endSection ? '' : '–' + s.endSection) + ' 节';
        const from = periodStart(s.startSection), end = periodStart(s.endSection);
        const time = from && end ? from + '–' + clock(minute(end) + 45) : '';
        lesson.append(node('small',[time,sections].filter(Boolean).join(' · ')),node('strong',c.courseName),
          node('span',[c.room || '教室待定', c.teacher].filter(Boolean).join(' · ')));
        Object.assign(lesson, {lesson: c, slotDay: s.dayOfWeek, slotStart: s.startSection});
        block.append(lesson);
      }
      return block;
    };
    if (tableMode === 'day') {
      out.append(
        box('day-plan', node('strong', DAYS[+day.value - 1] + ' · 第 ' + week + ' 周'), part(week, +day.value))
      );
    } else {
      const odd = week % 2 ? week : week - 1;
      const grid = box(
        'compare-weeks',
        node('b', '星期'),
        node('b', '单周 · 第 ' + odd + ' 周'),
        node('b', '双周 · 第 ' + (odd + 1) + ' 周')
      );
      DAYS.forEach((d, i) =>
        grid.append(
          node('b', d),
          part(odd, i + 1),
          odd + 1 <= weekLimit() ? part(odd + 1, i + 1) : help('学期已结束')
        )
      );
      out.append(grid);
    }
    return true;
  }
  const tableChoice = select(
    [
      ['week', '周课表'],
      ['day', '日课表'],
      ['pair', '单双周对比'],
    ],
    'week',
    '课表视图'
  );
  const singleDay = select(
    DAYS.map((d, i) => [i + 1, d]),
    weekDay(bj().slice(0, 10)) + 1,
    '选择星期'
  );
  singleDay.id = 'singleDay';
  singleDay.hidden = true;
  singleDay.onchange = () => renderTimetable();
  tableChoice.onchange = () => {
    tableMode = tableChoice.value;
    renderTimetable();
    centerToday();
  };
  const freeTime=btn('高亮空档',()=>{
    const on=$('ttContainer').classList.toggle('free-time');
    freeTime.setAttribute('aria-pressed',String(on));
    freeTime.textContent=on?'取消高亮':'高亮空档';
    if(on&&tableMode!=='week'){tableChoice.value='week';tableChoice.onchange();}
  });
  document.querySelector('.plan-actions').prepend(tableChoice,singleDay,freeTime);
  const contextMenu=box('campus-menu');
  $('ttContainer').addEventListener('contextmenu',e=>{
    const block=e.target.closest('button');
    if(!block?.lesson || layout.private)return;
    e.preventDefault();
    const c=block.lesson;
    contextMenu.replaceChildren(btn('课程详情',()=>block.click()),
      btn('查看本课成绩',()=>open('grade',c.courseName)),btn('管理调课',()=>open('lessons')),
      btn('复制课程信息',async()=>{
        try {await navigator.clipboard.writeText([c.courseName,c.teacher,c.room].filter(Boolean).join(' · '));notifyUI('已复制');}
        catch {notifyUI('请允许剪贴板访问');}
      }));
    document.body.append(contextMenu);
    contextMenu.style.left=Math.max(4,Math.min(innerWidth-195,e.clientX))+'px';
    contextMenu.style.top=Math.max(4,Math.min(innerHeight-contextMenu.offsetHeight-5,e.clientY))+'px';
    contextMenu.querySelector('button').focus();
  });
  document.addEventListener('click',()=>contextMenu.remove());
  document.addEventListener('keydown',e=>{if(e.key==='Escape')contextMenu.remove();});
  window.addEventListener('resize',()=>contextMenu.remove());
  const examHistory=el('details',{className:'desk-box desk-sensitive'},[node('summary','学期考试时间轴与复习进度')]);
  const track=box('exam-track');
  examHistory.append(track);
  $('allExamsList').before(examHistory);
  function renderExamTrack(){
    if(!examHistory.open)return;
    track.replaceChildren();
    for(const ex of [...termRows].sort((a,b)=>(a.day+a.start).localeCompare(b.day+b.start))){
      const tasks=(prefs.tasks||[]).filter(t=>t.exam===examKey(ex));
      const percent=tasks.length?Math.round(tasks.filter(t=>t.done).length*100/tasks.length):0;
      const ring=node('span',tasks.length?percent+'%':'待排','review-ring');
      ring.style.setProperty('--done',percent+'%');
      track.append(line(ex.courseName,[ex.day,ex.timeRange,ex.address,examTag(ex)].filter(Boolean).join(' · '),ring,
        btn('复习计划',()=>open('revision',examKey(ex)))));
    }
    if(!track.childElementCount)track.append(help('当前没有考试记录。'));
  }
  examHistory.ontoggle=renderExamTrack;
  function calendarTasks(date, cell) {
    reviewCount(date, cell);
    for (const task of (prefs.tasks || []).filter((t) => t.date === date && !t.done)) {
      const b = btn(task.from + ' ' + task.name, () => open('reviewTask', task), 'month-task');
      b.title = task.kind + ' · ' + task.name;
      cell.append(b);
    }
  }
  function extraMonths(months) {
    for (const t of prefs.tasks || [])
      if (!t.done && !months.has(t.date.slice(0, 7))) months.set(t.date.slice(0, 7), []);
  }
  panels.collections = () => {
    const rows = [...new Map([...(prefs.saved || []), ...state.notices].map((n) => [n.key, n])).values()];
    const picked = new Set();
    const filter = inp('search', '', { placeholder: '标题或标签' }),
      tag = inp('text', '', { placeholder: '例如 奖学金', maxlength: 20 });
    const only = inp('checkbox', '');
    only.checked = true;
    const results = box('');
    const paint = () => {
      picked.clear();
      results.replaceChildren();
      for (const n of rows) {
        const tags = prefs.tags?.[n.key] || '';
        if ((only.checked && !flagged(n, 'saved')) || !match(n.title + ' ' + tags, filter.value)) continue;
        const tick = inp('checkbox', '', { 'aria-label': '选择 ' + n.title });
        tick.onchange = () => (tick.checked ? picked.add(n.key) : picked.delete(n.key));
        results.append(
          line(
            n.title,
            [tags, sourceOf(n), n.publishTime].filter(Boolean).join(' · '),
            tick,
            btn('查看', () => {
              modal.close();
              openNotice(n);
            })
          )
        );
      }
      if (!results.childElementCount)
        results.append(help('没有匹配的收藏。取消「仅收藏」即可从已加载的通知中批量添加。'));
    };
    function change(action) {
      if (!picked.size) return notifyUI('请先勾选通知');
      const selected = rows.filter((n) => picked.has(n.key)),
        rest = (prefs.saved || []).filter((n) => !picked.has(n.key));
      if (action !== 'remove' && selected.length + rest.length > 256)
        return notifyUI('最多收藏 256 条，请先整理已有收藏');
      if (action === 'tag' && !tag.value.trim()) return notifyUI('请填写标签');
      prefs.saved = action === 'remove' ? rest : [...selected, ...rest];
      prefs.tags ??= {};
      for (const n of selected) {
        if (action === 'tag') prefs.tags[n.key] = tag.value.trim();
        if (action === 'remove') delete prefs.tags[n.key];
      }
      save();
      paint();
      renderNoticePanels();
    }
    only.onchange = filter.oninput = paint;
    main.append(
      flex(
        filter,
        label('仅收藏', only),
        tag,
        btn('收藏并设置标签', () => change('tag')),
        btn('批量收藏', () => change('add')),
        btn('移出收藏', () => change('remove'))
      ),
      results
    );
    paint();
  };
  $('allNotices')
    .querySelector('h2')
    ?.after(btn('收藏与标签', () => open('collections')));
`;
