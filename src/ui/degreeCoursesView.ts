// Runs in the same desk closure as the degree overview and the account's grade records.
export const degreeCoursesView = String.raw`
  function degreeProof() {
    return gradeStatus.filter(r => {
      const score = r.finalScore || r.overall;
      return /^(通过|合格|及格|优秀|良好|中等|免修)$/.test(score) || numeric(score) >= 60;
    }).flatMap(r => [r.courseCode, r.courseName]).filter(Boolean);
  }

  function degreeCourses(module, courses) {
    const root = box('degree-courses');
    const query = inp('search', '', { 'aria-label': '检索未完成课程', placeholder: '搜索课程、代码或模块' });
    const search = box('degree-course-search', icon('search'), query);
    const list = box('degree-list');
    const total = el('span', { role: 'status', tabIndex: -1 });
    const filters = box('degree-filter');
    const receipt = node('span', '', 'degree-receipt');
    receipt.setAttribute('role', 'status');
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', '修读筛选');
    const proof = degreeProof();
    let remaining = module.remainingPlan(courses, prefs.prereqs, proof);
    let page = 1;
    let filter = 'all';
    const size = 8;
    const options = [
      ['all', '全部', '未完成与待核对', () => true],
      ['ready', '优先核对', '下学期优先核对', r => r.ready],
      ['unknown', '状态待核对', '修读状态待核对', r => r.status === 'unknown'],
    ].map(([key, name, title, accepts]) => {
      const b = btn(name, () => {
        filter = key;
        page = 1;
        paint();
      });
      const count = node('small');
      b.dataset.filter = key;
      b.title = title;
      b.append(count);
      filters.append(b);
      return { key, b, title, accepts, count };
    });
    function courseRow(row, restore) {
      const c = row.course;
      const openDraft = btn('去选课规划', () => {
        modal.close();
        const open = $('openSelection');
        open.dataset.course = c.name;
        open.click();
      }, 'degree-draft');
      openDraft.append(icon('arrow'));
      const title = node('strong', c.name);
      const meta = node('small', [c.code, c.group, c.credits ? c.credits + ' 学分' : ''].filter(Boolean).join(' · '));
      const status = box('degree-reason', icon(row.ready ? 'check' : 'info'), row.reason);
      if (row.ready) status.classList.add('ready');
      const intro = box('degree-course-copy', title, meta);
      if (c.note) intro.append(node('small', c.note));
      const rule = inp('text', row.rule, {
        maxlength: 240, 'aria-label': c.name + ' 的先修课程', placeholder: '课程名或课号，以顿号分隔',
      });
      const summary = node('summary', '核对先修要求');
      summary.append(icon('chevron'));
      const apply = btn('保存规则', () => {
        prefs.prereqs ??= {};
        const value = rule.value.trim();
        if (value) prefs.prereqs[row.key] = value;
        else delete prefs.prereqs[row.key];
        const saved = save();
        remaining = module.remainingPlan(courses, prefs.prereqs, proof);
        root.dispatchEvent(new Event('prerequisite-change',{bubbles:true}));
        paint(row.key);
        if (saved) receipt.textContent = value ? '先修规则已保存在本机' : '已恢复学校记录';
      }, 'primary');
      const editor = el('details', {}, [summary,
        box('degree-rule', rule, apply,
          node('small', '确认无先修要求可填“无”。规则仅保存在本机，清空后保存可恢复学校记录。'))]);
      rule.onkeydown = e => {
        if (e.isComposing) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          apply.click();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          editor.open = false;
          summary.focus();
        }
      };
      list.append(box('degree-row', intro, status, openDraft, editor));
      if (restore) summary.focus();
    }
    function paint(savedKey) {
      receipt.textContent = '';
      const found = remaining.filter(r => match([r.course.name, r.course.code, r.course.group].join(' '), query.value));
      let rows = [];
      for (const option of options) {
        const hits = found.filter(option.accepts);
        option.count.textContent = hits.length;
        option.b.setAttribute('aria-label', option.title + '，' + hits.length + ' 门');
        option.b.setAttribute('aria-pressed', String(filter === option.key));
        if (filter === option.key) rows = hits;
      }
      const pages = Math.max(1, Math.ceil(rows.length / size));
      const savedIndex = savedKey ? rows.findIndex(r => r.key === savedKey) : -1;
      page = savedIndex < 0 ? Math.min(page, pages) : 1 + Math.floor(savedIndex / size);
      total.textContent = '匹配 ' + rows.length + ' 门' + (pages > 1 ? ' · 第 ' + page + ' 页' : '');
      list.replaceChildren();
      const start = (page - 1) * size;
      rows.slice(start, start + size).forEach((row, i) => courseRow(row, i + start === savedIndex));
      if (!rows.length) {
        const caption = !courses.length ? '学校未返回逐门明细，暂不能生成未修清单。'
          : !remaining.length ? '已读取的课程中没有未修或待核对的记录。' : '当前范围没有匹配的课程。';
        const empty = box('degree-course-empty', icon(remaining.length ? 'search' : 'book'), caption);
        if (remaining.length) empty.append(btn('重置筛选', () => {
          query.value = '';
          filter = 'all';
          paint();
          query.focus();
        }));
        list.append(empty);
      }
      if (pages > 1) {
        const move = delta => {
          page += delta;
          paint();
          total.focus();
        };
        const prev = btn('上一页', () => move(-1)), next = btn('下一页', () => move(1));
        prev.disabled = page === 1;
        next.disabled = page === pages;
        list.append(box('degree-course-pages', prev, node('span', page + ' / ' + pages), next));
      }
      if (savedKey && savedIndex < 0) total.focus();
    }
    query.oninput = () => { page = 1; paint(); };
    root.append(box('degree-course-head', node('h3', '未修清单与下学期建议', 'degree-headline'), total),
      box('degree-course-tools', filters, search),receipt,
      node('p', '结合培养方案和已查询成绩，优先列出满足先修的必修课。选修模块无需全部修完，开课与资格以教务系统为准。'),
      list);
    paint();
    return root;
  }
`;
