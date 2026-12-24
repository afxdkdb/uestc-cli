import { icon } from './art.js';

// Local artwork, independent of the library service. The lens floats on focus.
const libraryArt = `<svg class="shelf-art" viewBox="0 0 310 192" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id="shelfViolet" x2=".8" y2="1"><stop stop-color="#bfb3ff"/><stop offset="1" stop-color="#7964ec"/></linearGradient>
    <linearGradient id="shelfTeal" x2="1" y2=".8"><stop stop-color="#8fe7d2"/><stop offset="1" stop-color="#31aa9b"/></linearGradient>
    <linearGradient id="shelfPage" x2=".1" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#dcdfff"/></linearGradient>
    <linearGradient id="shelfLens" x2=".6" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#b5e8ff" stop-opacity=".78"/></linearGradient>
  </defs>
  <ellipse cx="156" cy="168" rx="121" ry="11" fill="#7666cf" opacity=".13"/>
  <path d="M33 140C-7 60 116 30 186 57s103 58 69 86" stroke="#9489eb" stroke-width="1.8" stroke-dasharray="4 6" stroke-linecap="round"/>
  <g transform="rotate(-7 138 137)">
    <rect x="54" y="120" width="166" height="41" rx="11" fill="#248e90"/>
    <path d="M89 126h130q-6 14 0 29H89Z" fill="url(#shelfPage)"/>
    <path d="M102 136h100m-100 7h85" stroke="#ced6f2" stroke-width="2"/>
    <path d="M94 120v41H65q-12 0-12-12v-17q0-12 12-12Z" fill="url(#shelfTeal)"/>
    <path d="M69 126v29m7-29v29" stroke="white" stroke-width="3" opacity=".7"/>
  </g>
  <g transform="rotate(3 143 100)">
    <rect x="41" y="85" width="168" height="43" rx="11" fill="#5742c9"/>
    <path d="M82 91h126q-7 15 0 31H82Z" fill="url(#shelfPage)"/>
    <path d="M94 100h94m-94 8h64" stroke="#d8dcf7" stroke-width="2"/>
    <path d="M83 85v43H54q-13 0-13-13V98q0-13 13-13Z" fill="url(#shelfViolet)"/>
    <path d="M55 91v31m8-31v31" stroke="#d7cfff" stroke-width="3"/>
    <path d="M110 101h18v36l-9-7-9 7Z" fill="#ff9e69"/>
  </g>
  <g transform="rotate(-7 120 70)">
    <rect x="70" y="48" width="139" height="35" rx="9" fill="#f7a949"/>
    <path d="M71 53h97v25H71q6-13 0-25Z" fill="#fff9e9"/>
    <path d="M85 62h72m-61 7h61" stroke="#ffe1ae" stroke-width="2"/>
    <rect x="163" y="48" width="46" height="35" rx="8" fill="#ffd46d"/>
  </g>
  <g class="shelf-lens">
    <path d="m219 102 43 43" stroke="#6060bc" stroke-width="13" stroke-linecap="round"/>
    <path d="m237 120 28 28" stroke="#8676e6" stroke-width="21" stroke-linecap="round"/>
    <path d="m239 116 28 28" stroke="#c7bcff" stroke-width="5" stroke-linecap="round"/>
    <circle cx="191" cy="74" r="47" fill="#6570c9"/>
    <circle cx="193" cy="71" r="46" fill="url(#shelfViolet)"/>
    <circle cx="193" cy="71" r="36" fill="url(#shelfLens)" stroke="white" stroke-width="3"/>
    <path d="M169 68q3-16 20-20" stroke="white" stroke-width="6" stroke-linecap="round"/>
  </g>
  <path fill="#a395fb" d="M55 16q1 14 14 15-13 2-14 15-2-13-15-15 13-1 15-15M272 55q2 10 11 11-9 2-11 11-1-9-11-11 10-1 11-11"/>
  <path fill="#ffbd52" d="M252 16q1 12 13 13-12 1-13 13-1-12-13-13 12-1 13-13"/>
  <circle cx="131" cy="23" r="4" fill="#68d5b7"/><circle cx="24" cy="107" r="4" fill="#ffc457"/>
</svg>`;

const sections = [
  ['catalog', '图书馆藏', 'book', '图书与架位'],
  ['faculty', '教师主页', 'cap', '按姓名查找'],
  ['classes', '全校开课', 'calendar', '课程与蹭课'],
  ['portal', '门户应用', 'services', '校内办事'],
  ['seats', '图书馆座位', 'university', '余座与研修室'],
  ['software', '学习资源', 'software', '软件与数据库'],
] as const;

function searchField(id: string, label: string, placeholder: string) {
  return `<label class="learn-field" for="${id}">${icon('search')}
    <input type="search" id="${id}" aria-label="${label}" placeholder="${placeholder}" />
  </label>`;
}

function topicShelf() {
  return `<div class="topic-shelf"><h3>按主题找书</h3>
    <div>${['数据结构', '信号与系统', '高等数学', '大学英语'].map((title, i) =>
      `<button type="button" data-book-topic="${title}" class="c${i+1}">
        <i aria-hidden="true">${['{ }','∿','π','Aa'][i]}</i>${title}${icon('arrow')}</button>`).join('')}
    </div></div>`;
}

function searchPanel(id: string, title: string, sub: string, action: string, fields = '', examples: string[] = []) {
  return `<section id="learn-${id}" class="card desk-card learn-panel" aria-labelledby="learn-title-${id}" hidden>
    <div class="learn-head">
      <div><h2 id="learn-title-${id}">${title}</h2><p>${sub}</p></div>
      ${fields ? '<form class="learn-search">' + fields : ''}
      <button class="btn btn-primary" type="${fields ? 'submit' : 'button'}">${action}</button>
      ${fields ? '</form>' : ''}
      ${examples.length ? '<div class="learn-examples">试试' + examples.map(t =>
        `<button type="button" data-example="${t}">${t}</button>`).join('') + '</div>' : ''}
    </div>
    <div class="desk-body" aria-live="polite"></div>
  </section>`;
}

export function learningView(offline: boolean): string {
  const finders = `<article class="card finder learn-panel" id="learn-catalog" aria-labelledby="libraryTitle">
    <div class="learn-head">
      <div class="section-head">
        <h2 id="libraryTitle">图书馆藏</h2>
        <span class="meta" id="libLoanBadge"></span>
      </div>
      <form class="search-bar" id="libSearchForm">
        <label for="libQuery">按书名、作者或关键词查找图书，查看架位与在架状态</label>
        <div>${icon('search')}
          <input type="search" id="libQuery" placeholder="例如，信号与系统" required />
          <button class="btn btn-primary" type="submit">检索</button>
        </div>
      </form>
      ${offline ? '' : libraryArt}
    </div>
    <div class="drawer" id="libDetailDrawer"></div>
    <div id="libResults" aria-live="polite"></div>
    ${offline ? '' : topicShelf()}
  </article>
  <article class="card finder learn-panel" id="learn-faculty" aria-labelledby="facultyTitle"${offline ? '' : ' hidden'}>
    <div class="learn-head">
      <h2 id="facultyTitle">教师主页</h2>
      <form class="search-bar" id="teacherSearchForm">
        <label for="teacherQuery">按姓名或姓氏查找教师，在新标签页访问个人主页</label>
        <div>${icon('search')}
          <input type="search" id="teacherQuery" placeholder="请输入姓名或姓氏" required />
          <button class="btn btn-primary" type="submit">查找</button>
        </div>
      </form>
      ${offline ? '' : icon('cap')}
    </div>
    <div id="teacherResults" aria-live="polite"></div>
  </article>`;
  if (offline) return `<div class="grid-2 equal">${finders}</div>`;
  return `<nav class="learn-nav switch" aria-label="学习资源分区">
    ${sections.map(([id, name, glyph, hint]) => `<button type="button" aria-pressed="${id === 'catalog'}"
      aria-controls="learn-${id}" aria-label="${name}">${icon(glyph)}<span>${name}<small>${hint}</small></span></button>`).join('')}
    </nav>
    ${finders}
    ${searchPanel('classes', '全校开课与蹭课检索', '查找本学期的课程、授课教师与上课地点', '搜索课程',
      searchField('learnKeyword', '课程关键词', '课程关键词') + searchField('learnTeacher', '授课教师姓名', '教师姓名（可选）'),
      ['人工智能', '线性代数', 'Python'])}
    ${searchPanel('portal', '融合门户应用', '按服务名称查找校内办事入口', '检索应用',
      searchField('learnApp', '服务名称', '输入服务名称'), ['成绩单', '体育', '报修'])}
    ${searchPanel('seats', '图书馆座位与研修室', '查询各校区的空余座位，展开校区查看楼层分布', '查询余量')}
    ${searchPanel('software', '正版软件与学习资源', '从融合门户获取软件、数据库和教学资源入口', '加载资源')}`;
}
