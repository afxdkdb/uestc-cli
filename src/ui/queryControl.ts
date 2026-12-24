export const queryControl = String.raw`
  // Only idempotent lookups are cancellable here. Login, sync, imports and read receipts have their own semantics.
  const queries = new Set();
  const queryTypes = {
    'lib/search':'图书检索','lib/detail':'馆藏查询','teacher/search':'教师检索',
    'rooms':'空教室查询','grades':'成绩查询','plan':'培养方案','graduate':'研究生教务','bills':'流水查询',
    'grad-notices':'研究生公告','lectures':'讲座','mooc-courses':'课程','mooc-todos':'课程待办','mooc-course':'课程详情',
    'flows':'办事服务','lib-seats':'图书馆座位','lib-rooms':'研讨间','resources':'资源','eval':'评教',
    'textbooks':'教材','apps':'校园应用','hot':'热门服务','calendar-holidays':'校历','elect-log':'选课记录',
    'elect-results':'选课结果查询','restudy':'重修','payment':'缴费','courses':'开课检索','grades.xlsx':'成绩导出','bills.xlsx':'流水导出'
  };
  function stopQueries(parent) {
    for (const item of queries) if (!parent || item.parent === parent) item.controller.abort();
  }
  async function controlledRead(label, task) {
    const controller = new AbortController();
    const {signal} = controller;
    const parent = $('campusDesk')?.open ? $('campusDesk') : document.body;
    let tray = parent.querySelector(':scope > .query-tray');
    if (!tray) {
      tray = el('div',{className:'query-tray',role:'status'});
      parent.append(tray);
    }
    const cancel = el('button',{type:'button',className:'desk-btn',text:'取消' + label,
      onclick:()=>controller.abort()});
    const item = {parent, controller};
    queries.add(item);
    const timer = setTimeout(()=>tray.append(cancel), 450);
    const stopped = new Promise((_,reject)=>signal.addEventListener('abort',()=>{
      reject(new DOMException('已取消' + label,'AbortError'));
    },{once:true}));
    try {
      return await Promise.race([task(signal),stopped]);
    } catch(error) {
      if (signal.aborted) throw new DOMException('已取消' + label,'AbortError');
      throw error;
    } finally {
      clearTimeout(timer);
      cancel.remove();
      queries.delete(item);
      if (![...queries].some(q=>q.parent===parent)) tray.remove();
    }
  }
  window.addEventListener('pagehide', () => stopQueries());
  document.addEventListener('selection-reset', () => stopQueries());
  $('campusDesk')?.addEventListener('close', () => { if (!$('campusDesk').open) stopQueries($('campusDesk')); });
  function queryName(path) {
    if (typeof path !== 'string') return '';
    return queryTypes[path.split('?')[0].replace(/^\/api\/(campus\/)?/,'')];
  }
`;
