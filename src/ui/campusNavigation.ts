import { icon } from './art.js';

type Symbol = Parameters<typeof icon>[0];
type Destination = readonly [string, string, string, Symbol, string, string];
const pages: readonly Destination[] = [
  ['today', '今日总览', '总览', 'home', '日常', '今日课程、考试提醒与校园动态'],
  ['schedule', '课表与考试', '课表', 'calendar', '学习', '周课表、考表、选课与导出'],
  ['plan', '日程', '日程', 'tasks', '日常', '日历、待办与在线课程'],
  ['inbox', '消息中心', '消息', 'mail', '日常', '学生邮箱、群发消息与校园通知'],
  ['grade', '成绩', '成绩', 'exam', '学习', '成绩查询、学分与绩点分析'],
  ['search', '学习资源', '资源', 'book', '学习', '图书、教师、全校开课与服务检索'],
  ['power', '电费与一卡通', '生活', 'bolt', '校园生活', '宿舍电量与校园卡余额'],
  ['bill', '消费分析', '消费', 'card', '校园生活', '交易流水、分类与预算'],
  ['bus', '校际班车', '班车', 'bus', '出行', '校车时刻与跨校区出行'],
  ['charger', '充电桩查找', '充电桩', 'charger', '出行', '寻找校园充电站'],
];

const groups = ['日常', '学习', '校园生活', '出行'];
const tools: readonly Destination[] = [
  ['growth','成长中心','','cap','学业规划','科研、论文、模型训练、竞赛、保研、考研、就业与面试'],
  ['house','宿舍账本','','home','校园生活','成员分摊、结算和宿舍轮值'],
  ['atlas','校园地图与通勤','','bus','出行','常用地点、出发时间与路线'],
  ['services','校园生活服务','','home','校园生活','洗衣、食堂、场馆、快递、借阅、实习、竞赛和奖助'],
  ['pathway','毕业路径推演','','cap','学业规划','先修课与学期安排'],
  ['knowledge','课程知识库','','book','学业规划','资料、练习与复习'],
  ['assistant','校园问答','','search','智能助手','在工作区中提问'],
  ['devices','同步中心','','sliders','协作与设置','跨设备同步、冲突与备份'],
  ['availability','自习与宿舍','','tasks','协作与设置','共享任务与宿舍轮值'],
  ['todos', '待办中心', '', 'tasks', '常用工具', '任务与截止时间'],
  ['revision', '复习计划', '', 'exam', '常用工具', '考前复习与时间分配'],
  ['room', '查空教室', '', 'cap', '常用工具', '自习室与空闲时段'],
  ['find', '全局搜索', '', 'search', '常用工具', '搜索服务、课程与日程'],
  ['timeline', '变更时间线', '', 'history', '常用工具', '查看课程和考试变化'],
  ['settings', '偏好与提醒', '', 'sliders', '常用工具', '主题、布局、隐私与备份'],
];

export function campusNavigation(snapshot: boolean, charger: boolean) {
  const available = pages.filter(([key]) =>
    snapshot ? ['today', 'schedule', 'power', 'search', 'inbox'].includes(key) : charger || key !== 'charger');
  const entries = snapshot ? available : groups.flatMap(group => available.filter(p => p[4] === group));
  const tabs = entries.map(([key, label, short, symbol, group]) => {
    const title = snapshot && key === 'inbox' ? '消息与校车' : label;
    return '<button type="button" role="tab" data-view="' + key + '" data-group="' + group + '"' +
      (key === 'today' ? ' class="active" aria-selected="true"' : ' aria-selected="false"') + '>' +
      icon(symbol) + '<span>' + title + '</span><b>' + short + '</b></button>';
  }).join('');
  const directory = snapshot ? '' : '<dialog id="serviceDirectory" aria-labelledby="directoryTitle">' +
    '<div class="directory-head"><h2 id="directoryTitle">全部服务</h2>' +
    '<button type="button" class="icon-btn" id="directoryClose" aria-label="关闭全部服务">' + icon('close') +
    '</button></div><label class="directory-input">' + icon('search') +
    '<input type="search" id="directorySearch" placeholder="查找课表、校车、图书等" aria-label="搜索服务"></label>' +
    '<div class="directory-body">' +
    [...groups, '学业规划', '智能助手', '协作与设置', '常用工具'].map((group, i) =>
      '<section><h3>' + group + '</h3><div class="directory-grid">' +
      [...entries, ...tools].filter(p => p[4] === group).map(([key, label, , symbol, , hint]) =>
        '<button type="button" data-destination="' + key + '" data-kind="' + (tools.some(tool => tool[0] === key) ? 'tool' : 'page') +
        '"><i class="tint ' + ['purple', 'blue', 'green', 'yellow'][i % 4] + '">' + icon(symbol) +
        '</i><span><strong>' + label + '</strong><small>' + hint + '</small></span></button>'
      ).join('') + '</div></section>'
    ).join('') + '<p class="meta" role="status" hidden id="directoryEmpty">没有匹配的服务，试试其他关键词。</p></div></dialog>';
  return { tabs, directory };
}

export const navigationRuntime = String.raw`
  const directory = $('serviceDirectory');
  const serviceSearch = $('directorySearch');
  const serviceItems = [...directory.querySelectorAll('[data-destination]')];
  function filterServices() {
    const query = serviceSearch.value.normalize('NFKC').trim().toLowerCase();
    for (const item of serviceItems) item.hidden = !item.textContent.normalize('NFKC').toLowerCase().includes(query);
    for (const group of directory.querySelectorAll('section'))
      group.hidden = !group.querySelector('[data-destination]:not([hidden])');
    $('directoryEmpty').hidden = serviceItems.some(item => !item.hidden);
  }
  for (const button of document.querySelectorAll('[data-directory]')) {
    button.onclick = () => {
      closeMenus();
      serviceSearch.value = '';
      filterServices();
      directory.showModal();
      directory.querySelector('.directory-body').scrollTop = 0;
      if (matchMedia('(pointer:fine)').matches) serviceSearch.focus();
    };
  }
  $('directoryClose').onclick = () => directory.close();
  serviceSearch.oninput = filterServices;
  serviceSearch.onkeydown = e => {
    if (e.key === 'Enter' && !e.isComposing) serviceItems.find(item => !item.hidden)?.click();
  };
  directory.onclick = e => {
    const item = e.target.closest('[data-destination]');
    if (item) {
      const name = item.dataset.destination;
      directory.close();
      if (name==='assistant') helper.openWorkspace();
      else if (item.dataset.kind === 'tool') open(name);
      else {
        navigate(name);
        $('main').focus({ preventScroll:true });
      }
    } else if (e.target === directory) {
      const b = directory.getBoundingClientRect();
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) directory.close();
    }
  };
  function syncNavigation(page) {
    const tab = navButtons.find(b => b.dataset.view === page);
    if (!tab) return;
    const order = ['today', ...mobileSlots()];
    if (!order.includes(page)) order[3] = page;
    for (const b of navButtons) {
      const i = order.indexOf(b.dataset.view);
      b.toggleAttribute('data-primary', i !== -1);
      b.style.setProperty('--slot', String(i));
    }
    $('pageGroup').textContent = tab.dataset.group;
    $('pageName').textContent = tab.querySelector('span').textContent;
    for (const b of serviceItems)
      if (b.dataset.kind === 'page') b.setAttribute('aria-current', b.dataset.destination === page ? 'page' : 'false');
    const vertical = getComputedStyle($('mainNav')).flexDirection === 'column';
    $('mainNav').setAttribute('aria-orientation', vertical ? 'vertical' : 'horizontal');
    if (vertical) {
      const list = $('mainNav'), rect = tab.getBoundingClientRect();
      if (rect.bottom > list.getBoundingClientRect().bottom || rect.top < list.getBoundingClientRect().top)
        list.scrollTop = tab.offsetTop - (list.clientHeight - tab.offsetHeight) / 2;
    }
  }
  function groupNavigation(pinned) {
    const nav = $('mainNav');
    nav.querySelectorAll('.nav-section').forEach(label => label.remove());
    let previous = '';
    for (const tab of navButtons) {
      const favorite = pinned.includes(tab.dataset.view) || (pinned.length && tab.dataset.view === 'today');
      const group = favorite ? '常用' : tab.dataset.group;
      if (group !== previous) {
        const label = named('span', 'nav-section', group);
        label.setAttribute('aria-hidden', 'true');
        tab.before(label);
        previous = group;
      }
    }
    syncNavigation($('main').dataset.page);
  }
  window.addEventListener('resize', () => syncNavigation($('main').dataset.page));
`;
