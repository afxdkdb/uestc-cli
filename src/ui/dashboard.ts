import type { AcademicCacheStore, PowerSnapshot } from '../core/config.js';
import type { PowerTrendReport } from '../modules/power.js';
import { SHUTTLE_DEPARTURES } from '../modules/life.js';
import type { TodayBriefReport } from '../modules/today.js';
import { campus, campusEmblem, dashboardTemplates, icon } from './art.js';
import { deskCore } from './deskCore.js';
import { planner } from './planner.js';
import { study } from './study.js';
import { spending } from './spending.js';
import { preferences } from './preferences.js';
import { mailPanel } from './mailPanel.js';
import { inboxTools } from './inboxTools.js';
import { syncTools } from './syncTools.js';
import { deskStyle } from './deskStyle.js';
import { dashboardStyles } from './dashboard-styles.js';

export interface StaticDashboardSnapshot {
  mode: 'static';
  brief: TodayBriefReport;
  cache: AcademicCacheStore;
  powerTrend: PowerTrendReport | null;
  powerHistory: PowerSnapshot[];
}

const deskTabs = [
  ['plan', '日程', 'calendar'], ['grade', '成绩', 'exam'], ['room', '自习室', 'cap'],
  ['bill', '消费', 'card'], ['find', '搜索', 'book'], ['settings', '偏好', 'bell'],
] as const;
const deskLinks = deskTabs.map(([id,label,symbol]) =>
  '<button type="button" data-desk="' + id + '">' + icon(symbol) + label + '</button>').join('');
const deskModal = `<dialog id="campusDesk" aria-label="校园工具">
  <div class="desk-head">${deskTabs.map(([id,label]) => '<button type="button" data-desk="' + id + '">' + label + '</button>').join('')}
    <button type="button" id="deskClose" aria-label="关闭校园工具">关闭</button></div>
  <div id="deskLive" role="status"></div><div id="deskContent"></div></dialog>`;

const campusSites = [
  { title: '学校官网', detail: '学校概况 · 校园新闻', href: 'https://www.uestc.edu.cn/', tone: 'purple', symbol: 'university' },
  { title: '教务处', detail: '教学管理 · 办事指南', href: 'https://www.jwc.uestc.edu.cn/', tone: 'blue', symbol: 'cap' },
  { title: '学工部', detail: '学生资助 · 就业指导', href: 'https://xgb.uestc.edu.cn/', tone: 'green', symbol: 'people' },
  { title: '云中成电', detail: '在线办事 · 服务查询', href: 'https://eportal.uestc.edu.cn/new/index.html?browser=no', tone: 'yellow', symbol: 'services' },
  { title: '正版软件', detail: '软件下载 · 激活指南', href: 'https://ms.uestc.edu.cn/', tone: 'c5', symbol: 'software' },
  { title: '大创', detail: '创新创业 · 训练计划', href: 'https://cxxl.uestc.edu.cn/System/Home/Default', tone: 'purple', symbol: 'bulb' },
] as const;

const campusLinks = campusSites.map(({ title, detail, href, tone, symbol }) => `
        <a class="${tone}" href="${href}" target="_blank" rel="noopener noreferrer"
           aria-label="${title}（在新标签页打开）">
          <i class="tint">${icon(symbol)}</i>
          <span><strong class="row-title">${title}</strong><small>${detail}</small></span>
          ${icon('arrow')}
        </a>`).join('');

function safeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const readNoticesButton = `<button type="button" class="link read-all" data-read-notices disabled>
  ${icon('readAll')}全部已读
</button>`;

const noticeFilters = `<div class="switch notice-filters" role="group" aria-label="按通知来源筛选" hidden>
  <button type="button" data-notice-source="" aria-pressed="true">全部</button>
  <button type="button" data-notice-source="校内通知" aria-pressed="false">校内<span>通知</span></button>
  <button type="button" data-notice-source="学生事务公告" aria-pressed="false" title="教务处 · 学生事务公告">学生事务<span>公告</span></button>
  <button type="button" data-notice-source="教师事务公告" aria-pressed="false" title="教务处 · 教师事务公告">教师事务<span>公告</span></button>
</div>
<div class="meta notice-warning" role="status" hidden></div>`;

const SAFE_NONCE_RE = /^[A-Za-z0-9+/=_-]{8,128}$/;

export function renderDashboardHtml(options: {
  nonce: string;
  staticSnapshot?: StaticDashboardSnapshot;
}): string {
  const { nonce, staticSnapshot } = options;
  if (!SAFE_NONCE_RE.test(nonce)) {
    throw new Error('Invalid CSP nonce format');
  }
  const bootstrapCode = staticSnapshot
    ? `window.__UESTC_STATIC__ = ${safeJsonForScript(staticSnapshot)};`
    : 'window.__UESTC_STATIC__ = null;';
  const staticCspMeta = staticSnapshot
    ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src 'self' data:; base-uri 'none'; form-action 'none';">`
    : '';

  return `<!doctype html>
<html lang="zh-CN" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${staticCspMeta}
<meta name="description" content="电子科技大学校园控制台，查看课表、考试、电费、一卡通、校车和消息。">
<meta name="theme-color" content="#f6f7fc">
<link id="campusIcon" rel="icon" type="image/png">
<script nonce="${nonce}">
  try {
    if (localStorage.getItem('uestc-ui-theme') === 'dark') document.documentElement.dataset.theme = 'dark';
  } catch {
    // Storage can be disabled on file: URLs.
  }
</script>
<title>成电校园 · UESTC Campus</title>
<style nonce="${nonce}">${dashboardStyles}${staticSnapshot ? '' : deskStyle}</style>
</head>
<body>
<a class="skip" href="#main">跳至主要内容</a>
<header class="topbar">
  <div class="wrap headbar">
    <button type="button" class="brand" data-go="today" aria-label="成电校园，返回今日总览">
      <img id="emblem-light" width="44" height="44" alt="" src="${campusEmblem('light')}">
      <img id="emblem-dark" width="44" height="44" alt="" src="${campusEmblem('dark')}">
      <span>
        成电校园
        <small>UESTC CAMPUS</small>
      </span>
    </button>
    <nav id="mainNav" class="nav" role="tablist" aria-label="校园服务">
      <button role="tab" aria-selected="true" class="active" data-view="today">
        ${icon('home')}
        <span>今日总览</span>
        <b>总览</b>
      </button>
      <button role="tab" data-view="schedule">
        ${icon('calendar')}
        <span>课表与考试</span>
        <b>课表</b>
      </button>
      <button role="tab" data-view="power">
        ${icon('bolt')}
        <span>电费与一卡通</span>
        <b>生活</b>
      </button>
      <button role="tab" data-view="search">
        ${icon('book')}
        <span>图书与教师</span>
        <b>检索</b>
      </button>
      <button role="tab" data-view="inbox">
        ${icon('mail')}
        <span>消息与校车</span>
        <b>消息</b>
      </button>
    </nav>
    <div class="tools">
      <button class="icon-btn" id="btnTheme" aria-label="切换深色模式" title="切换深色模式">${icon('moon')}</button>
      <button
        class="icon-btn"
        id="btnAlerts"
        aria-label="校园提醒"
        title="校园提醒"
        aria-expanded="false"
        aria-controls="alertsPanel"
      >
        ${icon('bell')}
        <span id="alertDot" hidden></span>
      </button>
      <div class="divide"></div>
      <button
        id="userBtn"
        class="avatar"
        title="查看账号与数据状态"
        aria-label="账号与数据状态"
        aria-expanded="false"
        aria-controls="userPanel"
      >
        ${icon('cap')}
      </button>
      <div hidden id="alertsPanel" class="popover">
        <strong>校园提醒</strong>
        <div id="alertsBox"></div>
      </div>
      <div hidden id="userPanel" class="popover">
        <strong>账号与数据</strong>
        <div id="profile"></div>
        ${staticSnapshot ? '' : '<div class="desk-flex" id="deskTools"><button type="button" data-desk="settings" class="desk-btn">偏好与提醒</button><button class="desk-btn" id="deskPrivate">隐私模式</button></div>'}
        ${staticSnapshot ? '' : '<button class="link" id="profileLogin">微信重新登录</button>'}
      </div>
    </div>
  </div>
</header>
<main id="main" tabindex="-1" class="wrap" data-page="today">
  <div class="hero">
    ${campus}
    <div class="hero-copy">
      <h1 id="heroTitle">成电校园</h1>
      <div id="hdrMeta" class="meta">${icon('calendar')}正在读取校园数据…</div>
      <div class="actions">
        <button class="btn btn-primary" id="btnSync" title="通过 WebVPN 同步本学期课表与考表">${icon('cloud')}同步课表</button>
        <button class="btn glass" id="btnRefresh">${icon('refresh')}刷新数据</button>
        <span id="status" role="status"></span>
      </div>
    </div>
  </div>
  ${staticSnapshot ? '' : `<div id="loginBar" role="status" hidden><span id="loginText"></span>
    <button type="button" id="loginButton" class="btn btn-primary">重新登录</button>
  </div>`}
  <div id="problem" role="alert" hidden></div>
  <div id="dayChanged" role="status" hidden>北京时间已跨日，课程和考试将自动更新。若未能更新，请点「刷新数据」。</div>
  <div id="hot"></div>
  <div id="loading" role="status">
    <div class="loader"></div>
    正在读取校园数据…
  </div>
  <section class="view active" id="view-today">
    ${staticSnapshot ? '' : '<div class="desk-bar">' + deskLinks + '</div><div id="nowStrip"></div>'}
    <div class="kpis" id="kpiStrip"></div>
    ${staticSnapshot ? '' : '<div class="desk-updates" id="deskUpdates" aria-label="点击单独刷新"></div>'}
    <div class="grid-2">
      <div class="stack">
        <article class="card">
          <div class="section-head">
            <h2>
              <i class="tint purple">${icon('calendar')}</i>
              课程安排
            </h2>
            <div class="switch" id="dayChoice">
              <button aria-pressed="true" data-day="today">今天</button>
              <button aria-pressed="false" data-day="tomorrow">明天</button>
            </div>
          </div>
          <div id="todayClassesList"></div>
          <div id="tomorrowClassesList" hidden></div>
          <div class="footline">
            <span class="meta" id="classMeta"></span>
            <button class="link" data-go="schedule">查看周课表 ${icon('right')}</button>
          </div>
        </article>
        <article class="card" id="examCard">
          <div class="section-head">
            <h2>
              <i class="tint yellow">${icon('exam')}</i>
              近期考试
            </h2>
            <button class="link" data-export="exams">${icon('download')}导出考表</button>
          </div>
          <div id="todayExamsList"></div>
        </article>
      </div>
      <div class="stack">
        <article class="card">
          <div class="section-head">
            <h2>
              <i class="tint blue">${icon('bus')}</i>
              下一班校车
            </h2>
            <span class="meta" id="busNowMeta"></span>
          </div>
          <div id="todayBusList"></div>
          <div class="footline">
            <span class="meta" id="busDay"></span>
            <button class="link" data-go="inbox" data-target="routes">查看班次 ${icon('right')}</button>
          </div>
        </article>
        <article class="card">
          <div class="section-head notice-head">
            <h2>
              <i class="tint green">${icon('speaker')}</i>
              校园通知
            </h2>
            <div class="notice-actions">
              ${readNoticesButton}
              <button class="link" data-go="inbox" data-target="allNotices">查看全部 ${icon('right')}</button>
            </div>
          </div>
          ${noticeFilters}
          <div id="todayNoticesList"></div>
        </article>
      </div>
    </div>
    <nav class="card campus-links" aria-labelledby="campusLinksTitle">
      <h2 id="campusLinksTitle"><i class="tint purple">${icon('chain')}</i>友情链接</h2>
      <div class="campus-sites">${campusLinks}</div>
    </nav>
  </section>
  <section class="view" id="view-schedule">
    <article class="card week-card">
      <div class="section-head weekbar">
        <h2>
          <i class="tint purple">${icon('calendar')}</i>
          周课表
        </h2>
        <div class="weeks">
          <button id="btnPrevWeek" aria-label="上一周">${icon('left')}</button>
          <span id="weekIndicator" aria-live="polite"></span>
          <button id="btnNextWeek" aria-label="下一周">${icon('right')}</button>
          <button id="btnThisWeek">本周</button>
        </div>
        <button class="link" data-export="schedule">${icon('download')}导出课表</button>
      </div>
      <div class="drawer" id="courseDrawer"></div>
      <div class="tt-wrap" id="ttContainer" role="region" aria-label="每周课程，左右滚动查看各天" tabindex="0"></div>
    </article>
    <article class="card" id="termExams">
      <div class="section-head">
        <div class="exam-heading">
          <h2>
            <i class="tint yellow">${icon('exam')}</i>
            本学期考试
          </h2>
          <button type="button" class="btn" id="btnExamView" aria-controls="allExamsList">
            ${icon('calendar')}切换为日历显示
          </button>
        </div>
        <div class="switch exam-filter" id="examFilter" role="radiogroup" aria-label="按考试进度筛选" aria-controls="allExamsList">
          <label><input type="radio" name="examFilter" value="all" checked>全部 <span id="examTotal">0</span></label>
          <label><input type="radio" name="examFilter" value="finished">已考完 <span id="examFinished">0</span></label>
          <label><input type="radio" name="examFilter" value="pending">未考完 <span id="examPending">0</span></label>
        </div>
        <button class="link" data-export="exams">${icon('download')}导出考表</button>
      </div>
      <div id="examMonthNav" class="weeks exam-month-nav" hidden>
        <button type="button" id="btnPrevExamMonth" aria-label="上个月" aria-controls="allExamsList">${icon('left')}</button>
        <div aria-live="polite" aria-atomic="true">
          <h3 id="examMonthLabel"></h3>
          <div id="examMonthCount" class="meta"></div>
        </div>
        <button type="button" id="btnNextExamMonth" aria-label="下个月" aria-controls="allExamsList">${icon('right')}</button>
        <button type="button" id="btnThisExamMonth" value="current" aria-controls="allExamsList">本月</button>
      </div>
      ${staticSnapshot ? '' : `<div class="desk-flex">
        <label>同步考试类型<select id="deskExamType">
        <option value="all">全部考试</option><option value="1">期末</option><option value="2">期中</option>
        <option value="3">补考</option><option value="4">缓考</option></select></label>
        <button class="desk-btn" id="syncExamsOnly">更新考表</button>
        <button class="desk-btn" data-desk="grade">成绩与绩点</button>
        <button class="desk-btn" data-desk="room">查空教室</button></div>`}
      <div id="allExamsList"></div>
    </article>
  </section>
  <section class="view" id="view-power">
    <div class="grid-2">
      <div class="stack">
        <article class="card">
          <div class="section-head">
            <h2>
              <i class="tint green">${icon('bolt')}</i>
              宿舍电量
            </h2>
            <button class="link" id="btnQueryPower">${icon('refresh')}查询电费</button>
          </div>
          <div id="energyReadout"></div>
          <div class="chart-label">
            <strong>近 30 天剩余电量</strong>
            <span class="meta">单位 · 度</span>
          </div>
          <div class="svg-wrap" id="powerChartBox"></div>
          <div class="meta" id="powerTrendSummary"></div>
        </article>
      </div>
      <div class="stack">
        <article class="card" id="wallet">
          <div class="section-head">
            <h2>
              <i class="tint blue">${icon('card')}</i>
              校园一卡通
            </h2>
          </div>
          <div id="ecardDetailList"></div>
          ${staticSnapshot ? '' : '<button class="desk-btn" data-desk="bill">查看消费分析</button>'}
        </article>
        <article class="card">
          <div class="section-head">
            <h2>
              <i class="tint purple">${icon('history')}</i>
              电量记录
            </h2>
          </div>
          <div id="powerHistoryTable"></div>
        </article>
      </div>
    </div>
  </section>
  <section class="view" id="view-search">
    <div class="grid-2 equal">
      <article class="card finder">
        <div class="section-head">
          <h2>
            <i class="tint purple">${icon('book')}</i>
            图书馆藏
          </h2>
          <span class="meta" id="libLoanBadge"></span>
        </div>
        <form class="search-bar" id="libSearchForm">
          <label for="libQuery">书名、作者或关键词</label>
          <div>
            ${icon('search')}
            <input type="search" id="libQuery" placeholder="例如，信号与系统" required />
            <button class="btn btn-primary" type="submit">检索</button>
          </div>
        </form>
        <div class="drawer" id="libDetailDrawer"></div>
        <div id="libResults" aria-live="polite"></div>
      </article>
      <article class="card finder">
        <div class="section-head">
          <h2>
            <i class="tint green">${icon('cap')}</i>
            教师主页
          </h2>
        </div>
        <form class="search-bar" id="teacherSearchForm">
          <label for="teacherQuery">教师姓名</label>
          <div>
            ${icon('search')}
            <input type="search" id="teacherQuery" placeholder="请输入姓名或姓氏" required />
            <button class="btn btn-primary" type="submit">查找</button>
          </div>
        </form>
        <div id="teacherResults" aria-live="polite"></div>
      </article>
    </div>
  </section>
  <section class="view" id="view-inbox">
    <div class="grid-2">
      <div class="stack">
        <article class="card">
          <div class="section-head inbox-head">
            <h2>
              <i class="tint purple">${icon('mail')}</i>
              校园收件箱
            </h2>
          </div>
          <div class="meta" id="inboxSummaryMeta"></div>
          ${staticSnapshot ? '' : '<section id="mailPanel" class="mail-panel" aria-label="学生邮箱未读邮件"></section>'}
          <div class="section-head inbox-head broadcast-head">
            <h3>群发消息</h3>
            <button type="button" id="btnReadInbox" aria-describedby="inboxScope" class="link read-all" aria-label="群发消息全部已读" disabled>
              ${icon('readAll')}<span>全部已读</span>
            </button>
            <div class="switch" id="msgFilter">
              <button aria-pressed="true" data-filter="all">全部</button>
              <button aria-pressed="false" data-filter="unread">未读</button>
            </div>
          </div>
          <div class="meta" id="inboxScope" hidden>打开群发消息会同步已读。「全部已读」仅作用于所有分页的群发消息。</div>
          <div id="inboxMessagesList"></div>
          ${staticSnapshot ? '' : '<div id="messagePager"></div><div id="portalTasks"></div><div id="taskPager"></div>'}
        </article>
        <article class="card" id="allNotices">
          <div class="section-head">
            <h2>
              <i class="tint green">${icon('speaker')}</i>
              校内通知
            </h2>
            ${readNoticesButton}
          </div>
          ${noticeFilters}
          ${staticSnapshot ? '' : '<div class="desk-flex" id="deskNoticeFilters"></div><div id="newsError" class="meta"></div>'}
          <div id="inboxNoticesList"></div>
          ${staticSnapshot ? '' : '<div id="newsPager"></div>'}
        </article>
      </div>
      <article class="card" id="routes">
        <div class="section-head">
          <h2>
            <i class="tint blue">${icon('bus')}</i>
            校际班车
          </h2>
          <span id="routeClock" class="meta"></span>
        </div>
        <div id="fullBusList"></div>
      </article>
    </div>
  </section>
</main>
${staticSnapshot ? '' : `<dialog id="loginDialog" aria-labelledby="loginHeading">
  <div class="section-head"><h2 id="loginHeading">微信登录</h2>
    <button class="icon-btn" id="cancelLogin" aria-label="关闭微信登录">${icon('close')}</button></div>
  <canvas id="loginQr" hidden aria-label="微信扫码登录二维码"></canvas>
  <p id="loginStatus" role="status"></p>
  <button id="retryLogin" class="btn btn-primary" hidden>重新获取二维码</button>
  <p class="meta">二维码仅供本人使用，登录后自动刷新。切换账号会清除旧账号的教务缓存和电费历史。</p>
</dialog>`}
${staticSnapshot ? '' : deskModal}
<dialog id="noticeDialog" aria-labelledby="noticeTitle">
  <div class="notice-bar">
    <span id="readerLabel">${icon('speaker')}校园通知</span>
    <button type="button" class="icon-btn" id="closeNotice" aria-label="关闭通知详情">${icon('close')}</button>
  </div>
  <article id="noticeArticle" tabindex="0">
    <h2 id="noticeTitle"></h2>
    <p class="meta" id="noticeDate"></p>${staticSnapshot ? '' : '<div class="desk-flex" id="noticeActions"></div>'}
    <div id="noticeBody" role="status"></div>
    <a class="btn" id="messageOriginal" target="_blank" rel="noopener noreferrer" hidden>查看原文 ${icon('arrow')}</a>
    <p class="meta" id="messageStatus" role="status"></p>
    <button class="btn" type="button" id="retryNotice" hidden>${icon('refresh')}重新加载</button>
  </article>
</dialog>
<dialog id="exportDialog" aria-labelledby="exportTitle" aria-describedby="exportScope">
  <form id="exportForm">
    <div class="export-head">
      <div>
        <h2 id="exportTitle">导出课表</h2>
        <p id="exportScope" class="meta"></p>
      </div>
      <button type="button" class="icon-btn" id="closeExport" aria-label="关闭导出窗口">${icon('close')}</button>
    </div>
    <fieldset id="exportChoices">
      <legend>文件格式</legend>
      <label class="export-option">
        <span class="tint green">${icon('sheet')}</span>
        <span>Excel 工作簿 <small>.xlsx</small><span class="meta">可编辑，支持按日期和地点筛选</span></span>
        <input type="radio" name="format" value="xlsx" checked>
      </label>
      <label class="export-option">
        <span class="tint blue">${icon('csv')}</span>
        <span>CSV 表格 <small>.csv</small><span class="meta">UTF-8 编码，适合导入其他应用</span></span>
        <input type="radio" name="format" value="csv">
      </label>
      <label class="export-option">
        <span class="tint yellow">${icon('calendar')}</span>
        <span>日历文件 <small>.ics</small><span class="meta">导入系统日历或 Outlook</span></span>
        <input type="radio" name="format" value="ics">
      </label>
      <label id="exportDate" hidden>第 1 周周一<input type="date" id="firstMonday"></label>
    </fieldset>
    <p id="exportStatus" role="status"></p>
    <div class="export-actions">
      <button class="btn" type="button" id="cancelExport">取消</button>
      <button class="btn btn-primary" type="submit" id="downloadExport">${icon('download')}<span>下载 Excel</span></button>
    </div>
  </form>
</dialog>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
${dashboardTemplates}
<script nonce="${nonce}">
${bootstrapCode}
(function() {
  'use strict';

  const PERIODS = [
    ['1', '08:30'], ['2', '09:20'], ['3', '10:20'], ['4', '11:10'],
    ['5', '14:30'], ['6', '15:20'], ['7', '16:20'], ['8', '17:10'],
    ['9', '19:30'], ['10', '20:20'], ['11', '21:10'], ['12', '22:00'],
  ];
  const DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const state = {
    brief: null,
    notices: [],
    courses: [],
    exams: [],
    powerTrend: null,
    powerHistory: [],
    selectedWeek: 1,
    currentWeek: null,
    maxWeek: 20,
    classDay: 'today',
    filter: 'all',
    isStatic: Boolean(window.__UESTC_STATIC__),
  };

  function el(tag, props, children) {
    const node = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (k === 'className') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'onclick') node.addEventListener('click', v);
        else if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
    }
    if (children) {
      for (const ch of children) {
        if (typeof ch === 'string') node.appendChild(document.createTextNode(ch));
        else if (ch) node.appendChild(ch);
      }
    }
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  let toastTimer = null;
  function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
  }

  async function apiGet(path, signal) {
    const resp = await fetch(path, { credentials: 'same-origin', signal });
    const j = await resp.json();
    if (!resp.ok || !j.ok) {
      throw new Error((j.error && j.error.message) || ('HTTP ' + resp.status));
    }
    return j.data;
  }

  async function apiPost(path, body, attempt) {
    const resp = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Uestc-Ui': '1', ...(attempt ? { 'X-Uestc-Attempt': attempt } : {}) },
      body: JSON.stringify(body || {}),
    });
    const j = await resp.json();
    if (!resp.ok || !j.ok) {
      throw new Error((j.error && j.error.message) || ('HTTP ' + resp.status));
    }
    return j.data;
  }

  function isSafeCampusUrl(raw) {
    if (typeof raw !== 'string' || !raw) return false;
    try {
      const u = new URL(raw);
      if (u.protocol !== 'https:' || u.username || u.password) return false;
      const host = u.hostname.toLowerCase();
      if (!host || host.includes('..') || host.startsWith('.') || host.endsWith('.')) return false;
      return host === 'uestc.edu.cn' || host.endsWith('.uestc.edu.cn');
    } catch {
      return false;
    }
  }

  function hashColorClass(name) {
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
    return 'c' + ((Math.abs(h) % 6) + 1);
  }


  const $ = (id) => document.getElementById(id);
  const named = (tag, cls, value) => el(tag, { className: cls, text: value });
  const text = (cls, value) => named('span', cls, value);
  const icon = (key) => $('icon-' + key).content.firstElementChild.cloneNode(true);
  const chip = (value, tone = '') => text('tag ' + (tone ? 'tag-' + tone : ''), value);
  const money = (x) => (Number.isFinite(x) ? '¥ ' + x.toFixed(2) : '暂未获取');
  const figures = (value, unit = '') =>
    el('div', { className: 'large-num' }, [String(value), unit ? named('small', '', unit) : null]);
  const hasSched = () => Boolean(state.brief?.cacheStatus?.hasSchedule || state.courses.length);
  const hasExams = () =>
    Boolean(state.brief?.cacheStatus?.hasExams || state.exams.length || state.brief?.upcomingExams?.length);
  const alertColor = (a) => (['danger', 'warn'].includes(a.level) ? a.level : 'info');

  function empty(box, key, title, description = '', tone = 'purple') {
    box.replaceChildren(
      el('div', { className: 'empty' }, [
        el('span', { className: 'empty-icon ' + tone }, [icon(key)]),
        named('strong', '', title),
        description ? text('meta', description) : null,
      ])
    );
  }

  function infoRow(label, value) {
    return el('div', { className: 'row' }, [text('meta', label), text('', value)]);
  }

  function updateHero() {
    const b = state.brief || {};
    const page = $('main').dataset.page;
    const hour = Number((state.clock || b.beijingTime || '12').slice(0, 2));
    const greeting =
      hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
    const current = document.querySelector('[data-view="' + page + '"] span').textContent;
    const welcome = state.isStatic ? '校园日程快照' : greeting + '，' + (document.documentElement.classList.contains('private') ? '成电人' : b.displayName || '成电人');
    $('heroTitle').textContent = page === 'today' ? welcome : current;
    document.title = current + ' · 成电校园 | UESTC Campus Console';
    if (!b.beijingDate) return;
    const [year, month, day] = b.beijingDate.split('-').map(Number);
    $('hdrMeta').replaceChildren(
      icon('calendar'),
      text('', year + '年' + month + '月' + day + '日'),
      text('', b.weekdayLabel || '')
    );
    if (state.currentWeek) $('hdrMeta').append(text('week current-week', '第 ' + state.currentWeek + ' 周'));
    if (state.isStatic) $('hdrMeta').append(text('week', '离线'));
  }

  function renderHeaderAndAlerts() {
    const b = state.brief;
    updateHero();
    const p = $('profile');
    p.replaceChildren(infoRow('校园账号', b.principal || '未获取账号'), infoRow('数据时间', b.beijingTime || '—'));
    if (b.term) p.append(infoRow('当前学期', [b.term.academicYear, b.term.semester].filter(Boolean).join(' ')));
    p.append(
      infoRow('教务课表', hasSched() ? '已读取' : '未加载'),
      infoRow('考试安排', hasExams() ? '已读取' : '未加载')
    );
    if (b.loans) p.append(infoRow('在借图书', b.loans.currentLoanCount + ' 册'));
    const box = $('alertsBox'),
      hot = $('hot');
    clear(box);
    clear(hot);
    const items = b.alerts || [];
    $('alertDot').hidden = !items.length;
    $('btnAlerts').setAttribute('aria-label', '校园提醒，' + items.length + ' 条');
    for (const a of items) {
      const isCache = a.category === 'cache' && a.level === 'info';
      const alert = el('div', { className: 'alert alert-' + alertColor(a) }, [
        icon('alert'),
        el('div', {}, [
          named('strong', '', isCache ? '课表未加载' : a.title),
          text('', isCache ? (state.isStatic ? '快照中没有课表。' : '点击「同步课表」获取课程和考试安排。') : a.detail),
        ]),
      ]);
      box.append(alert);
      if (a.level === 'danger' || a.level === 'warn') hot.append(alert.cloneNode(true));
    }
    if (!items.length) box.append(named('p', 'meta', '目前没有新提醒。'));
    $('libLoanBadge').textContent = b.loans ? '在借 ' + b.loans.currentLoanCount + ' 册' : '';
  }

  function renderKpis() {
    const b = state.brief,
      p = b.power,
      c = b.ecard,
      x = (b.upcomingExams || [])[0],
      i = b.inbox;
    const missing = state.health === 'expired' ? '登录已过期' : state.health === 'signed-out' ? '请先登录'
      : state.health === 'unknown' ? '连接待确认' : state.health === 'active' ? '未能获取' : '暂无数据';
    const target = $('kpiStrip');
    clear(target);
    function add(art, tone, label, value, unit, sub, page, anchor) {
      const small = typeof value === 'string' && /[^0-9.]/.test(value);
      const tile = el(
        'button',
        { className: 'tile ' + tone, 'data-go': page, 'data-target': anchor, title: label + ' · ' + sub },
        [
          text('kpi-label', label),
          el('span', { className: 'kpi-val' + (small ? ' small' : '') }, [
            String(value),
            unit ? named('small', '', unit) : null,
          ]),
          text('kpi-sub', sub),
          $('art-' + art).content.firstElementChild.cloneNode(true),
        ]
      );
      tile.dataset.originalTitle = tile.title;
      target.append(tile);
    }
    const powerNote = p
      ? [
          p.live === false ? '上次记录' : '',
          money(p.remainingMoneyCny),
          p.estimatedDaysRemaining != null ? '约可用 ' + p.estimatedDaysRemaining + ' 天' : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : '查看电量记录';
    add(
      'power',
      'purple',
      '宿舍剩余电量',
      p?.remainingEnergyKwh?.toFixed(1) ?? '暂无数据',
      p ? '度' : '',
      powerNote,
      'power'
    );
    add(
      'card',
      'blue',
      '一卡通余额',
      c?.balanceCny?.toFixed(2) ?? missing,
      c?.balanceCny != null ? '元' : '',
      c ? '卡状态 · ' + (c.statusText || '未获取') : '查看卡片详情',
      'power',
      'wallet'
    );
    const day = x?.daysLeft;
    add(
      'exam',
      'yellow',
      '最近考试',
      day === 0 ? '今天' : (day ?? (x ? '待定' : hasExams() ? '暂无考试' : '未加载')),
      day > 0 ? '天后' : '',
      x ? [x.courseName, x.date].filter(Boolean).join(' · ') : hasExams() ? '没有待考科目' : '查看课表与考试',
      'schedule',
      'termExams'
    );
    add(
      'mail',
      'green',
      '未读消息',
      i?.unreadMessages ?? missing,
      i ? '条' : '',
      i ? '邮件 ' + i.unreadEmails + ' 封 · 待办 ' + i.todoCount + ' 项' : '查看校园收件箱',
      'inbox'
    );
    desk?.tiles();
  }

  function renderClassList(box, items, day) {
    clear(box);
    if (!items?.length) {
      if (!hasSched())
        empty(
          box,
          'calendar',
          '课表尚未加载',
          state.isStatic ? '快照中没有课程记录。' : '点击「同步课表」获取本学期课程和考试安排。'
        );
      else if (!(day === '今天' ? state.currentWeek : state.brief.tomorrowWeek))
        empty(box, 'calendar', '暂无教学周信息', '可切换到周课表查看课程。');
      else empty(box, 'calendar', day + '没有排课', '', 'green');
      return;
    }
    for (const c of items) {
      const badge =
        c.status === 'ongoing'
          ? chip('上课中', 'ok')
          : c.status === 'finished'
            ? chip('已结束')
            : chip('第 ' + c.startSection + '–' + c.endSection + ' 节', 'accent');
      const meta = el('div', { className: 'meta-line' }, [
        icon('pin'),
        text('', c.room || '待定'),
        c.teacher ? icon('person') : null,
        c.teacher ? text('', c.teacher) : null,
      ]);
      if (['ongoing', 'finished'].includes(c.status))
        meta.append(text('', '第 ' + c.startSection + '–' + c.endSection + ' 节'));
      box.append(
        el('div', { className: 'klass' }, [
          el('div', { className: 'time-block' }, [text('', c.startTime), named('small', '', c.endTime)]),
          el('div', { className: 'course-info' }, [named('div', 'course-name', c.courseName), meta]),
          badge,
        ])
      );
    }
  }

  function updateClassDay() {
    const next = state.classDay === 'tomorrow';
    $('todayClassesList').hidden = next;
    $('tomorrowClassesList').hidden = !next;
    const list = state.brief?.[next ? 'tomorrowClasses' : 'todayClasses'] || [];
    $('classMeta').textContent =
      hasSched() && ((next ? state.brief?.tomorrowWeek : state.currentWeek) || list.length)
        ? (next ? '明天' : '今天') + ' · ' + list.length + ' 次课'
        : '本学期课程';
  }

  function examDate(raw) {
    const date = /^(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})(?!\\d)/.exec(String(raw).trim());
    if (!date) return '';
    const day = date[1] + '-' + date[2].padStart(2, '0') + '-' + date[3].padStart(2, '0');
    const stamp = Date.parse(day + 'T00:00:00Z');
    return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === day ? day : '';
  }

  function termExam(ex, today, time) {
    const day = examDate(ex.date);
    const raw = String(ex.timeRange || '').replace(/：/g, ':');
    const range = /(\\d{1,2}:[0-5]\\d)\\s*[-~至–—～]\\s*(\\d{1,2}:[0-5]\\d)/.exec(raw);
    const start = range ? range[1].padStart(5, '0') : '';
    const end = range ? range[2].padStart(5, '0') : '';
    // Without a known end time, keep the exam pending through the exam day.
    const finished = Boolean(day && (day < today || (day === today && end && time >= end)));
    return { ...ex, day, start, end, finished };
  }

  const examFilter = $('examFilter');
  const examView = $('btnExamView');
  const monthNav = $('examMonthNav');
  const prevMonth = $('btnPrevExamMonth');
  const nextMonth = $('btnNextExamMonth');
  const thisMonth = $('btnThisExamMonth');
  let termSource, termRows = [], termToday, calendarView = false, selectedExamMonth;
  function updateTermExams(today, time) {
    const exams = state.exams.length ? state.exams : state.brief.upcomingExams || [];
    const rows = exams.map(ex => termExam(ex, today, time));
    if (exams === termSource && today === termToday && rows.every((ex, i) => ex.finished === termRows[i].finished)) return;
    termToday = today;
    termSource = exams;
    termRows = rows;
    const done = termRows.filter(ex => ex.finished).length;
    $('examTotal').textContent = termRows.length;
    $('examFinished').textContent = done;
    $('examPending').textContent = termRows.length - done;
    renderTermExams();
  }

  function renderTermExams() {
    const mode = examFilter.querySelector(':checked').value;
    const visible = termRows.filter(ex => mode === 'all' || ex.finished === (mode === 'finished'));
    const box = $('allExamsList');
    if (!calendarView || !visible.length) monthNav.hidden = true;
    if (termRows.length && !visible.length) {
      clear(box);
      return empty(box, 'exam', mode === 'finished' ? '暂无已考完的考试' : '本学期考试已全部结束', '', 'yellow');
    }
    if (calendarView && visible.length) return renderExamCalendar(box, visible);
    renderExamsList(box, visible);
  }

  examView.addEventListener('click', () => {
    calendarView = !calendarView;
    examView.replaceChildren(
      icon(calendarView ? 'list' : 'calendar'),
      calendarView ? '切换为列表显示' : '切换为日历显示'
    );
    renderTermExams();
  });

  for (const button of [prevMonth, nextMonth, thisMonth]) {
    button.addEventListener('click', () => {
      selectedExamMonth = button.value;
      renderTermExams();
      if (button.disabled) (prevMonth.disabled ? nextMonth : prevMonth).focus({ preventScroll: true });
    });
  }

  function examEvent(ex) {
    const when = ex.start ? ex.start + '–' + ex.end : ex.timeRange || '时间待定';
    const location = [ex.address, ex.seat ? '座位 ' + ex.seat : '', ex.status !== '正常' && ex.status].filter(Boolean);
    return el('div', { className: 'exam-event ' + (ex.finished ? 'green' : 'yellow') }, [
      named('div', 'exam-event-time', when),
      named('strong', '', ex.courseName),
      location.length ? named('div', '', location.join(' · ')) : null,
      ex.finished ? named('div', 'exam-done', '已考完') : null,
    ]);
  }

  function renderExamCalendar(box, visible) {
    clear(box);
    const months = new Map();
    const undated = [];
    for (const ex of visible) {
      if (!ex.day) {
        undated.push(ex);
        continue;
      }
      const month = ex.day.slice(0, 7);
      if (!months.has(month)) months.set(month, []);
      months.get(month).push(ex);
    }
    const current = termToday.slice(0, 7);
    const followCurrent = selectedExamMonth === 'current';
    // Only an explicit jump to this month can show a month without matching exams.
    if (followCurrent && months.size && !months.has(current)) months.set(current, []);
    const keys = [...months.keys()].sort();
    monthNav.hidden = !keys.length;
    if (keys.length) {
      if (!followCurrent && !months.has(selectedExamMonth)) selectedExamMonth = undefined;
      const month = followCurrent ? current : selectedExamMonth || keys.find(key => key >= current) || keys.at(-1);
      thisMonth.disabled = month === current;
      const index = keys.indexOf(month);
      prevMonth.value = keys[index - 1] || '';
      nextMonth.value = keys[index + 1] || '';
      prevMonth.disabled = !prevMonth.value;
      nextMonth.disabled = !nextMonth.value;
      const exams = months.get(month);
      exams.sort((a, b) => a.day.localeCompare(b.day) || (a.start || '24:00').localeCompare(b.start || '24:00'));
      box.append(examMonth(month, exams));
    }
    if (undated.length) {
      const list = el('div');
      renderExamsList(list, undated);
      box.append(el('section', { className: 'exam-undated' }, [
        named('h3', '', '日期待定'), list,
      ]));
    }
  }

  function examMonth(month, exams) {
    // Calendar dates are Beijing civil dates. UTC arithmetic keeps them independent of the browser timezone.
    const cursor = new Date(month + '-01T00:00:00Z');
    const label = cursor.getUTCFullYear() + ' 年 ' + (cursor.getUTCMonth() + 1) + ' 月';
    const offset = (cursor.getUTCDay() + 6) % 7;
    cursor.setUTCMonth(cursor.getUTCMonth() + 1, 0);
    const days = cursor.getUTCDate();
    const body = el('tbody');
    const agenda = el('div', { className: 'exam-agenda' });
    const table = el('table', { className: 'exam-calendar', 'aria-label': label + '考试日历' }, [
      el('thead', {}, [el('tr', {}, DAYS.map(day => el('th', { scope: 'col', text: day })))]),
      body,
    ]);
    for (let week = 1 - offset; week <= days; week += 7) {
      const row = el('tr');
      for (let day = week; day < week + 7; day++) {
        if (day < 1 || day > days) {
          row.append(el('td', { className: 'outside' }));
          continue;
        }
        const date = month + '-' + String(day).padStart(2, '0');
        const entries = exams.filter(ex => ex.day === date);
        const cell = el('td', { 'data-date': date, 'aria-current': date === termToday ? 'date' : null });
        const number = el('time', { datetime: date, text: day });
        cell.append(number);
        if (entries.length) {
          // Small screens keep the seven-day grid and move the full details directly below it.
          const details = el('div', { id: 'exams-' + date, tabindex: -1 });
          renderExamsList(details, entries);
          agenda.append(details);
          const jump = el('button', {
            type: 'button',
            className: 'exam-jump ' + (entries.every(ex => ex.finished) ? 'green' : 'yellow'),
            'aria-label': label + day + ' 日，查看 ' + entries.length + ' 场考试',
            'aria-controls': details.id,
            onclick: () => {
              details.focus({ preventScroll: true });
              details.scrollIntoView({ block: 'nearest' });
            },
          }, [String(day), named('small', '', entries.length + ' 场')]);
          cell.append(jump, ...entries.map(examEvent));
        }
        row.append(cell);
      }
      body.append(row);
    }
    $('examMonthLabel').textContent = label;
    $('examMonthCount').textContent = exams.length + ' 场考试';
    return el('section', { className: 'exam-month' }, [table, agenda]);
  }

  examFilter.addEventListener('change', renderTermExams);
  // Capture a horizontal drag so the radio at release wins, even on touch screens.
  let examStartX = null;
  examFilter.addEventListener('pointerdown', e => {
    if (e.isPrimary && e.button === 0) examStartX = e.clientX;
  });
  examFilter.addEventListener('pointermove', e => {
    if (e.isPrimary && e.buttons === 1 && examStartX !== null && Math.abs(e.clientX - examStartX) > 10)
      examFilter.setPointerCapture(e.pointerId);
  });
  examFilter.addEventListener('pointercancel', () => { examStartX = null; });
  examFilter.addEventListener('pointerup', e => {
    if (!e.isPrimary) return;
    examStartX = null;
    if (!examFilter.hasPointerCapture(e.pointerId)) return;
    const label = document.elementFromPoint(e.clientX, e.clientY)?.closest('#examFilter label');
    if (label) label.click();
  });

  function renderExamsList(box, exams) {
    clear(box);
    if (!exams?.length) {
      empty(
        box,
        'exam',
        hasExams() ? '暂无考试安排' : '考表尚未加载',
        hasExams() || state.isStatic ? '' : '同步课表后可查看考试时间和地点。',
        'yellow'
      );
      return;
    }
    for (const ex of exams) {
      const d = ex.daysLeft,
        dt = String(ex.day ?? ex.date ?? '').match(/^(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})/);
      const flag = d == null ? ex.status || '' : d === 0 ? '今天' : d > 0 ? d + ' 天后' : '已结束';
      const term = ex.finished != null;
      const extra = [
        dt ? null : ex.date, ex.timeRange, ex.address, ex.seat ? '座位 ' + ex.seat : '',
        term && ex.status !== '正常' ? ex.status : '',
      ].filter(Boolean);
      box.append(
        el('div', { className: ex.finished ? 'exam finished' : 'exam' }, [
          dt
            ? el('div', { className: 'time-block', title: ex.date }, [
                named('small', '', dt[1]),
                text('', Number(dt[2]) + '/' + Number(dt[3])),
              ])
            : null,
          el('div', {}, [named('div', 'row-title', ex.courseName), named('div', 'row-sub', extra.join(' · '))]),
          term
            ? chip(ex.finished ? '已考完' : '未考完', ex.finished ? 'ok' : '')
            : flag ? chip(flag, d != null && d <= 7 && d >= 0 ? 'warn' : '') : null,
        ])
      );
    }
  }

  function renderBusList(box, departures, full = false) {
    clear(box);
    if (!departures?.length) return empty(box, 'bus', '暂无班车时刻', '', 'blue');
    for (const d of departures) {
      const ends = { 'qsh-sh': ['清水河', '沙河'], 'sh-qsh': ['沙河', '清水河'] }[d.direction];
      const route = el(
        'span',
        { className: 'route-name', title: d.routeName },
        ends ? [ends[0], icon('arrow'), ends[1]] : [String(d.routeName || '校车')]
      );
      const time = d.nextTime
        ? el('span', { className: 'route-time' }, [
            String(d.nextTime),
            Number.isFinite(d.minutesUntil)
              ? chip(d.minutesUntil > 0 ? d.minutesUntil + ' 分钟后' : '即将发车', 'ok')
              : null,
          ])
        : chip('今日已停发');
      const entry = el('div', { className: 'route' }, [
        el('div', { className: 'route-line' }, [route, time]),
        el('div', { className: 'meta-line' }, [icon('pin'), String(d.boardingPoint || '站点待定')]),
      ]);
      if (full && d.upcoming?.length)
        entry.append(
          el(
            'div',
            { className: 'later' },
            d.upcoming.map((t) => text('', t))
          )
        );
      if (!d.nextTime)
        entry.append(
          named(
            'div',
            'row-sub',
            d.nextDayFirst
              ? '明日首班 ' + d.nextDayFirst + ' · ' + (d.nextDayType === 'weekday' ? '工作日' : '周末')
              : '明日班次请查看企业微信校车预约'
          )
        );
      box.append(entry);
    }
  }

  const shuttleTimes = ${staticSnapshot ? 'null' : safeJsonForScript(SHUTTLE_DEPARTURES)};
  // Recompute from the clock so a sleeping tab never has to replay missed ticks.
  const busDayType = (day) => day % 7 === 0 || day % 7 === 6 ? 'weekend' : 'weekday';
  let busTimer;
  function updateBusPanel() {
    clearTimeout(busTimer);
    if (!state.brief) return;
    const bus = state.brief.nextBus || {};
    let { nowBeijing = state.brief.beijingTime, dayType, departures = [] } = bus;
    // Reuse the Beijing minute tick for semester exams, including tab resume.
    if (state.isStatic) {
      updateTermExams(state.brief.beijingDate, state.brief.beijingTime);
    } else {
      const now = Date.now();
      const bj = new Date(now + 8 * 3600000);
      const today = bj.toISOString().slice(0, 10);
      $('dayChanged').hidden = today === state.brief.beijingDate;
      const minute = bj.getUTCHours() * 60 + bj.getUTCMinutes();
      nowBeijing = bj.toISOString().slice(11, 16);
      updateTermExams(today, nowBeijing);
      dayType = busDayType(bj.getUTCDay());
      const nextDayType = busDayType(bj.getUTCDay() + 1);
      departures = departures.map((route) => {
        const times = shuttleTimes[route.direction];
        if (!Array.isArray(times?.[dayType])) return route;
        const upcoming = times[dayType].filter((time) => time > nowBeijing).slice(0, 3);
        const nextTime = upcoming[0] || null;
        const [hour, min] = nextTime ? nextTime.split(':').map(Number) : [];
        return {
          ...route,
          upcoming,
          nextTime,
          minutesUntil: nextTime ? hour * 60 + min - minute : null,
          nextDayFirst: times[nextDayType][0],
          nextDayType,
        };
      });
      if (!document.hidden) busTimer = setTimeout(updateBusPanel, 60000 - now % 60000);
    }
    for (const clock of [$('busNowMeta'), $('routeClock')]) {
      clock.textContent = nowBeijing ? (state.isStatic ? '截至 ' : '北京时间 ') + nowBeijing : '';
      clock.title = state.isStatic ? '离线快照' : '按内置时刻表每分钟更新，实际班次以校车预约为准';
    }
    $('busDay').textContent = dayType === 'weekday' ? '工作日班次' : dayType ? '周末班次' : '';
    desk?.tick(new Date(Date.now() + 28800000).toISOString().slice(0,10), nowBeijing, departures);
    renderBusList($('todayBusList'), departures);
    renderBusList($('fullBusList'), departures, true);
  }
  if (!state.isStatic) {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearTimeout(busTimer);
      else updateBusPanel();
    });
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) updateBusPanel();
    });
  }

  // The portal supplies no read flag for notices. Persist only account-scoped digests.
  const noticeStorage = 'uestc-ui-read-notices-v1';
  const noticeLimit = 256;
  let canSaveNotices = Boolean(window.crypto?.subtle);

  function savedNoticeKeys() {
    try {
      const keys = JSON.parse(localStorage.getItem(noticeStorage));
      if (Array.isArray(keys)) return keys.filter(k => typeof k === 'string').slice(-noticeLimit);
    } catch {
      // Storage can be disabled, especially on file: URLs.
    }
    return [];
  }
  let readNotices = new Set(savedNoticeKeys());

  async function noticeKey(notice, principal) {
    const identity = JSON.stringify([principal, notice.id || [notice.publishTime, notice.title]]);
    if (!principal || state.isStatic) return 'session:' + identity;
    if (!canSaveNotices) return identity;
    try {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity));
      return btoa(String.fromCharCode(...new Uint8Array(hash)));
    } catch {
      canSaveNotices = false;
      return identity;
    }
  }

  let noticeSource = '';
  function currentNotices() {
    const list = noticeSource ? state.notices.filter(n => (n.source || '校内通知') === noticeSource) : state.notices;
    return desk ? desk.filterNews(list) : list;
  }

  const noticeRows = new WeakMap();
  function updateNoticeStatus() {
    const notices = currentNotices();
    const hasUnread = notices.some(n => !readNotices.has(n.key));
    for (const button of document.querySelectorAll('[data-read-notices]')) {
      button.disabled = !hasUnread;
      button.title = hasUnread ? '将当前校园通知全部标为已读，不会修改融合门户'
        : notices.length ? '校园通知已全部读完' : '暂无校园通知';
    }
    // Keep the original button in the DOM so closing the dialog restores keyboard focus.
    for (const box of [$('todayNoticesList'), $('inboxNoticesList')]) {
      box.querySelectorAll('.notice .row-title').forEach((title) => {
        const read = readNotices.has(noticeRows.get(title));
        title.classList.toggle('notice-read', read);
        const dot = title.querySelector('.notice-dot');
        if (read) dot?.remove();
        else if (!dot) title.prepend(el('span', { className: 'notice-dot', role: 'img', 'aria-label': '未读' }));
      });
    }
  }

  function markNoticesRead(notices, announce) {
    const unread = notices.filter(n => !readNotices.has(n.key));
    if (!unread.length) return;
    for (const n of unread) readNotices.add(n.key);
    readNotices = new Set([...readNotices].slice(-noticeLimit));
    let saved = false;
    if (canSaveNotices && !state.isStatic && state.brief?.principal) {
      try {
        const digests = [...readNotices].filter(key => !key.startsWith('session:'));
        localStorage.setItem(noticeStorage, JSON.stringify(digests));
        saved = true;
      } catch {
        // The current page still remembers the action.
      }
    }
    updateNoticeStatus();
    if (announce) showToast('已将 ' + unread.length + ' 条校园通知标为已读' + (saved ? '' : '，仅本页有效'));
  }

  for (const button of document.querySelectorAll('[data-read-notices]'))
    button.addEventListener('click', () => markNoticesRead(currentNotices(), true));
  window.addEventListener('storage', event => {
    if (event.key !== noticeStorage && event.key !== null) return;
    const pageOnly = [...readNotices].filter(key => key.startsWith('session:'));
    readNotices = new Set([...savedNoticeKeys(), ...pageOnly].slice(-noticeLimit));
    updateNoticeStatus();
  });

  const noticeDialog = $('noticeDialog');
  let pendingNotice = null;

  let activeMessage = null;
  const pendingMessageReads = new Set();

  function focusMessage(index) {
    const rows = $('inboxMessagesList').querySelectorAll('button');
    const target = rows[Math.min(index, rows.length - 1)] || $('msgFilter').querySelector('[aria-pressed=true]');
    target?.focus({ preventScroll: true });
  }

  function closeNotice() {
    pendingNotice?.abort();
    pendingNotice = null;
    noticeDialog.close();
    if (activeMessage) focusMessage(activeMessage.index);
    activeMessage = null;
    desk?.closeMailReader();
    clear($('noticeBody'));
    $('messageOriginal').removeAttribute('href');
  }
  $('closeNotice').addEventListener('click', closeNotice);
  noticeDialog.addEventListener('cancel', closeNotice);

  function showReader(title, meta, inbox) {
    pendingNotice?.abort();
    noticeDialog.classList.toggle('message-reader', inbox);
    if (desk) $('noticeActions').replaceChildren();
    $('readerLabel').replaceChildren(icon(inbox ? 'mail' : 'speaker'), inbox ? '校园收件箱' : '校园通知');
    $('noticeTitle').textContent = title;
    $('noticeDate').textContent = meta;
    $('noticeBody').removeAttribute('aria-busy');
    $('messageOriginal').hidden = true;
    $('messageStatus').textContent = '';
    $('retryNotice').hidden = true;
    if (!noticeDialog.open) noticeDialog.showModal();
    $('closeNotice').focus({ preventScroll: true });
    $('noticeArticle').scrollTop = 0;
  }

  function renderReaderBody(parts) {
    const content = document.createDocumentFragment();
    for (const part of parts) {
      content.append(isSafeCampusUrl(part.href)
        ? el('a', { href: part.href, target: '_blank', rel: 'noopener noreferrer', text: part.text })
        : document.createTextNode(part.text));
    }
    $('noticeBody').replaceChildren(content);
  }

  function noticeMeta(n, date = n.publishTime) {
    return [n.department || (n.source === '学工部' ? n.source : n.source && '教务处 · ' + n.source), date].filter(Boolean).join(' · ');
  }

  async function openNotice(n) {
    const body = $('noticeBody'), retry = $('retryNotice');
    body.textContent = '正在读取通知…';
    showReader(n.title, noticeMeta(n), false);
    desk?.noticeActions(n);
    if (isSafeCampusUrl(n.originalUrl)) {
      $('messageOriginal').href = n.originalUrl;
      $('messageOriginal').hidden = false;
    }
    body.setAttribute('aria-busy', 'true');
    const request = new AbortController();
    pendingNotice = request;
    try {
      const detail = await apiGet('/api/notice/detail?id=' + encodeURIComponent(n.id), request.signal);
      if (request.signal.aborted || !noticeDialog.open) return;
      if (detail?.id !== n.id || !detail.parts?.length) throw Error('未能读取对应的通知正文');
      $('noticeTitle').textContent = detail.title || n.title;
      $('noticeDate').textContent = noticeMeta(n, detail.publishTime || n.publishTime);
      renderReaderBody(detail.parts);
      desk?.bodies.set(n.key, detail.parts.map(p => p.text).join(' '));
      markNoticesRead([n], false);
    } catch (error) {
      if (request.signal.aborted || !noticeDialog.open) return;
      body.textContent = error instanceof TypeError ? '无法连接控制台，请检查本机服务后重试。' : '读取失败。' + error.message;
      retry.onclick = () => openNotice(n);
      retry.hidden = false;
    } finally {
      if (pendingNotice === request) {
        pendingNotice = null;
        body.removeAttribute('aria-busy');
      }
    }
  }

  function renderNotices(box, notices, brief) {
    clear(box);
    if (!notices.length) {
      const missing = state.brief.jwcUnavailable?.includes(noticeSource);
      return empty(box, 'speaker', missing ? '请稍后刷新数据重试' : '暂无' + (noticeSource || '校园通知'), '', 'green');
    }
    for (const n of notices) {
      const title = named('span', 'row-title', n.title);
      noticeRows.set(title, n.key);
      if (desk?.flagged(n, 'saved')) title.prepend(chip('收藏', 'ok'));
      if (n.isTop || desk?.flagged(n, 'pinned')) title.prepend(chip('置顶', 'accent'));
      if (n.source && !noticeSource) title.prepend(chip(n.source.replace(/公告$/, ''), n.source === '学生事务公告' ? 'ok' : 'accent'));
      const canOpen = !state.isStatic && /^(?:[1-9][0-9]{0,19}|xgb:[0-9a-f]{32}|jwc:[1-9][0-9]{3}:[1-9][0-9]{0,11})$/.test(n.id);
      const date = String(n.publishTime || '');
      const dt = brief ? date.match(/^\\d{4}[-/.](\\d{1,2}[-/.]\\d{1,2})/)?.[1] : null;
      box.append(
        el(canOpen ? 'button' : 'div', {
          className: 'row notice',
          ...(canOpen ? { type: 'button', 'aria-haspopup': 'dialog', 'aria-controls': 'noticeDialog', onclick: () => openNotice(n) }
            : { title: state.isStatic ? '请在在线控制台查看正文' : '缺少有效的通知编号' }),
        }, [
          title,
          el('span', { className: 'meta', title: date }, [dt || date, canOpen ? icon('right') : null]),
        ])
      );
    }
  }

  function renderTodayView() {
    const b = state.brief;
    renderClassList($('todayClassesList'), b.todayClasses, '今天');
    renderClassList($('tomorrowClassesList'), b.tomorrowClasses, '明天');
    updateClassDay();
    renderExamsList($('todayExamsList'), b.upcomingExams);
    updateBusPanel();
    renderNoticePanels();
  }

  function renderNoticePanels() {
    const hasJwc = state.notices.some(n => n.source);
    const unavailable = state.brief.jwcUnavailable || [];
    if (!hasJwc) noticeSource = '';
    for (const bar of document.querySelectorAll('.notice-filters')) {
      bar.hidden = !hasJwc;
      for (const button of bar.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button.dataset.noticeSource === noticeSource));
      }
    }
    for (const warning of document.querySelectorAll('.notice-warning')) {
      warning.hidden = !unavailable.length;
      warning.textContent = unavailable.length ? '教务处' + unavailable.join('、') + '暂时无法加载' : '';
    }
    const notices = currentNotices();
    renderNotices($('todayNoticesList'), notices.slice(0, 5), true);
    renderNotices($('inboxNoticesList'), desk ? desk.newsPage(notices) : notices, false);
    updateNoticeStatus();
  }

  for (const button of document.querySelectorAll('[data-notice-source]')) {
    button.addEventListener('click', () => {
      desk?.clearSource();
      noticeSource = button.dataset.noticeSource;
      renderNoticePanels();
    });
  }

  async function openInboxMessage(message, index) {
    const { id, detail } = message;
    const inbox = state.brief.inbox;
    if (state.isStatic || !detail) return;
    activeMessage = { id, index };
    const hasOriginal = isSafeCampusUrl(detail.originalUrl);
    const hasBody = detail.parts.length > 0;
    showReader(detail.title || message.title, [message.sourceName, message.time].filter(Boolean).join(' · '), true);
    if (hasBody) renderReaderBody(detail.parts);
    else $('noticeBody').textContent = hasOriginal ? '请打开原文查看详情。' : '这条消息未附带正文。';
    if (hasOriginal) {
      const link = $('messageOriginal');
      link.href = detail.originalUrl;
      link.hidden = false;
    }
    if (message.hasRead || (!hasBody && !hasOriginal) || !/^[1-9][0-9]{0,19}$/.test(id)) return;
    const status = $('messageStatus');
    if (busy) {
      status.textContent = '数据更新中，已读状态未同步，请稍后重新打开。';
      return;
    }
    status.textContent = '正在同步已读状态…';
    if (pendingMessageReads.has(id)) return;
    pendingMessageReads.add(id);
    let confirmed = false;
    updateControls();
    try {
      const result = await apiPost('/api/inbox/read?id=' + encodeURIComponent(id));
      if (result?.marked !== true) throw Error('未确认已读状态');
      if (inbox !== state.brief.inbox) return;
      for (const item of inbox.messages) {
        if (item.id === id) item.hasRead = true;
      }
      if (inbox.unreadPreview) inbox.unreadPreview = inbox.unreadPreview.filter(m => m.id !== id);
      confirmed = true;
      inbox.unreadMessages = Math.max(0, inbox.unreadMessages - 1);
      if (activeMessage?.id === id) status.textContent = '';
      renderInboxView();
      renderKpis();
    } catch {
      const warning = '已读状态未确认，请刷新后核对。';
      if (activeMessage?.id === id) status.textContent = warning;
      else if (!noticeDialog.open) showToast(warning);
    } finally {
      pendingMessageReads.delete(id);
      updateControls();
      if (confirmed && !pendingMessageReads.size) desk?.refillUnread();
    }
  }

  function renderInboxView() {
    const inbox = state.brief?.inbox,
      box = $('inboxMessagesList');
    const unread = state.filter === 'unread';
    const all = inbox?.messages || [];
    const rows = unread ? (inbox?.unreadPreview ?? all.filter(m => !m.hasRead)) : all;
    const messages = desk ? desk.messagePage(rows, unread) : rows;
    $('inboxScope').hidden = state.isStatic || !inbox?.unreadMessages;
    readInbox.title = state.isStatic ? '离线快照无法修改群发消息'
      : !inbox ? '暂未获取校园消息'
      : inbox.unreadMessages ? '在融合门户将全部群发消息标为已读，不影响邮件和待办' : '没有未读群发消息';
    $('inboxSummaryMeta').textContent = inbox
      ? '未读邮件 ' + inbox.unreadEmails + ' · 待办 ' + inbox.todoCount + ' · 群发 ' + inbox.messageTotal +
        '（未读 ' + inbox.unreadMessages + '）'
      : '';
    const focused = Array.from(box.querySelectorAll('button')).indexOf(document.activeElement);
    clear(box);
    if (!messages.length) {
      const older = unread && inbox?.unreadMessages > 0;
      const label = !inbox ? '暂未获取校园消息' : !unread ? '暂无群发消息'
        : older ? '还有 ' + inbox.unreadMessages + ' 条未读群发消息' : '没有未读群发消息';
      empty(box, 'mail', label, '', 'green');
      if (older && !state.isStatic) {
        box.append(el('button', { className: 'link', type: 'button', text: '刷新未读列表', onclick: () => refresh('refresh') }));
      }
    }
    messages.forEach((m, index) => {
      const canOpen = !state.isStatic && !!m.detail;
      box.append(
        el(canOpen ? 'button' : 'div', {
          className: 'row inbox-message',
          ...(canOpen ? { type: 'button', 'aria-haspopup': 'dialog', 'aria-controls': 'noticeDialog',
            onclick: () => openInboxMessage(m, index) } : {}),
        }, [
          el('span', { className: 'message-info' }, [
            named('span', 'row-title', m.title),
            named('span', 'row-sub', [m.sourceName || '校园通知', m.time].filter(Boolean).join(' · ')),
          ]),
          chip(m.hasRead ? '已读' : '未读', m.hasRead ? '' : 'accent'),
          canOpen ? icon('right') : null,
        ])
      );
    });
    if (focused !== -1) focusMessage(focused);
  }

  // Measure the controls above the table in page coordinates, independent of scroll and animations.
  function fitTimetable() {
    const wrap = $('ttContainer');
    if (!wrap.offsetWidth) return;
    let top = 0;
    for (let node = wrap; node; node = node.offsetParent) top += node.offsetTop;
    wrap.style.setProperty('--tt-top', top + 'px');
  }
  const timetableObserver = new ResizeObserver(fitTimetable);
  for (const node of document.querySelectorAll('.topbar, .hero, #loginBar, #problem, #dayChanged, .weekbar, #courseDrawer')) {
    timetableObserver.observe(node);
  }
  window.addEventListener('resize', fitTimetable);

  function renderTimetable() {
    const week = state.selectedWeek;
    $('btnPrevWeek').disabled = week <= 1;
    $('btnNextWeek').disabled = week >= state.maxWeek;
    $('btnThisWeek').disabled = !state.currentWeek || week === state.currentWeek;
    const isCurWeek = state.currentWeek !== null && week === state.currentWeek;
    document.getElementById('weekIndicator').textContent = '第 ' + week + ' 周' + (isCurWeek ? '（本周）' : '');
    const wrap = document.getElementById('ttContainer');
    clear(wrap);
    if (!state.courses || state.courses.length === 0) {
      const loaded = hasSched();
      empty(wrap, 'calendar', loaded ? '本学期暂无课程' : '课表尚未加载',
        state.isStatic || loaded ? '' : '点击「同步课表」获取课程和考试安排。');
      return;
    }

    // 按天收集本周课程并合并重叠区间，杜绝同节冲突丢课或 rowspan 错列
    const dayRaw = Array.from({ length: 8 }, () => []);
    for (const c of state.courses) {
      if (!Array.isArray(c?.weeks) || !c.weeks.includes(week) || !Array.isArray(c.slots)) continue;
      for (const slot of c.slots) {
        if (!slot || ![slot.dayOfWeek, slot.startSection, slot.endSection].every(Number.isInteger)) continue;
        const d = slot.dayOfWeek;
        const s = slot.startSection;
        const e = Math.min(12, Math.max(s, slot.endSection));
        if (d < 1 || d > 7 || s < 1 || s > 12) continue;
        dayRaw[d].push({ course: c, start: s, end: e });
      }
    }

    const grid = Array.from({ length: 8 }, () => Array(13).fill(null));
    const covered = Array.from({ length: 8 }, () => Array(13).fill(false));
    for (let d = 1; d <= 7; d++) {
      const list = dayRaw[d];
      list.sort((a, b) => a.start - b.start || b.end - a.end);
      const groups = [];
      for (const item of list) {
        const prev = groups.length > 0 ? groups[groups.length - 1] : null;
        if (prev && item.start <= prev.end) {
          prev.end = Math.max(prev.end, item.end);
          prev.items.push(item);
        } else {
          groups.push({ start: item.start, end: item.end, items: [item] });
        }
      }
      for (const g of groups) {
        grid[d][g.start] = { span: g.end - g.start + 1, items: g.items };
        for (let k = g.start; k <= g.end; k++) covered[d][k] = true;
      }
    }

    const todayDow = state.brief ? state.brief.dayOfWeek : -1;
    const table = el('table', { className: 'tt-table', 'aria-label': '第 ' + week + ' 周课表' });
    const thead = el('thead');
    const htr = el('tr');
    htr.appendChild(el('th', { className: 'tt-period', text: '节次' }));
    for (let d = 1; d <= 7; d++) {
      const isTodayCol = isCurWeek && d === todayDow;
      htr.appendChild(el('th', { className: isTodayCol ? 'today-col' : '', text: DAYS[d - 1] + (isTodayCol ? ' · 今天' : '') }));
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = el('tbody');
    for (let sec = 1; sec <= 12; sec++) {
      const tr = el('tr');
      const p = PERIODS[sec - 1];
      tr.appendChild(el('td', { className: 'tt-period num' }, [
        el('div', { text: '第' + p[0] + '节' }),
        el('div', { className: 'meta', text: p[1] }),
      ]));
      for (let d = 1; d <= 7; d++) {
        const entry = grid[d][sec];
        if (entry) {
          const td = el('td', { className: 'tt-cell', rowspan: entry.span });
          td.style.gridRow = 'span ' + entry.span;
          const stack = el('div', { className: 'tt-stack' });
          const hasConflict = entry.items.length > 1;
          for (const item of entry.items) {
            const c = item.course;
            const fullTip = c.courseName + ' · 第' + item.start + '-' + item.end + '节 · ' + (c.room || '待定') + (c.teacher ? (' · ' + c.teacher) : '');
            const block = el('button', {
              type: 'button',
              title: fullTip,
              'aria-label': (hasConflict ? '课程冲突 · ' : '') + DAYS[d - 1] + ' · ' + fullTip,
              'data-day': d, 'data-start': PERIODS[item.start-1][1].split(':').reduce((a,v)=>a*60+Number(v),0),
              'data-end': PERIODS[item.end-1][1].split(':').reduce((a,v)=>a*60+Number(v),0)+45,
              className: 'tt-block ' + hashColorClass(c.courseName),
              onclick: () => showCourseDetail(c, d, item.start, item.end),
            }, [
              hasConflict ? el('span', { className: 'tt-conflict-badge', text: '冲突 · 第' + item.start + '-' + item.end + '节' }) : null,
              el('div', { className: 'tt-name', text: c.courseName }),
              el('div', { className: 'tt-meta', text: c.room || '教室待定' }),
              el('div', { className: 'tt-meta', text: c.teacher || '' }),
            ]);
            // Grid lines in the merged cell are relative to its first period.
            block.style.gridRow = (item.start - sec + 1) + ' / span ' + (item.end - item.start + 1);
            stack.appendChild(block);
          }
          td.appendChild(stack);
          tr.appendChild(td);
        } else if (!covered[d][sec]) {
          tr.appendChild(el('td', { className: 'tt-cell' }));
        }
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    desk?.liveTable();
    fitTimetable();
  }

  function showCourseDetail(c, day, s, e) {
    const drawer = document.getElementById('courseDrawer');
    clear(drawer);
    drawer.classList.add('show');
    drawer.appendChild(el('div', { className: 'section-head' }, [
      el('strong', { text: c.courseName + (c.courseId ? ('（' + c.courseId + '）') : '') }),
      el('button', { className: 'btn', text: '关闭', onclick: () => drawer.classList.remove('show') }),
    ]));
    drawer.appendChild(el('div', { className: 'meta num', text: '时间：' + DAYS[day - 1] + ' 第' + s + '-' + e + '节 · 教室：' + (c.room || '待定') + ' · 教师：' + (c.teacher || '未知') + ' · 周次：' + (c.weeksText || c.weeks.join(',')) }));
    drawer.scrollIntoView({ behavior: 'auto', block: 'nearest' });
  }

  function renderPowerView() {
    const power = state.brief?.power;
    const bar = $('energyReadout');
    clear(bar);
    if (power) {
      const metric = (k, v, u) => el('div', {}, [text('meta', k), figures(v, u)]);
      bar.append(
        metric(
          power.live === false ? '剩余电量 · 上次记录' : '剩余电量',
          power.remainingEnergyKwh?.toFixed(1) ?? '—',
          '度'
        ),
        metric('电费余额', money(power.remainingMoneyCny))
      );
      if (power.estimatedDaysRemaining != null) bar.append(metric('预计可用', power.estimatedDaysRemaining, '天'));
    }

    const chartBox = document.getElementById('powerChartBox');
    const summaryEl = document.getElementById('powerTrendSummary');
    clear(chartBox);

    const trend = state.powerTrend;
    const pts = trend && trend.dailyPoints ? trend.dailyPoints : [];
    if (pts.length === 0) {
      empty(chartBox, 'history', '暂无历史记录', state.isStatic ? '' : '查询电费后可在这里查看剩余电量。', 'green');
      summaryEl.textContent = '';
    } else {
      const W = Math.min(640, Math.max(300, window.innerWidth - 64)), H = 240, padL = 56, padR = 28, padT = 22, padB = 34;
      const vals = pts.map((p) => p.remainingEnergyKwh);
      const rawMin = Math.min(...vals);
      const rawMax = Math.max(...vals);
      const minV = rawMin >= 0 ? Math.max(0, Math.floor(rawMin * 0.9)) : Math.floor(rawMin * 1.1 - 2);
      const maxV = Math.ceil(Math.max(rawMax, minV + 10) * 1.05);
      const spanV = Math.max(1, maxV - minV);
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', '近 30 天剩余电量，最高 ' + rawMax + ' 度，最低 ' + rawMin + ' 度');
      // Horizontal grid lines (3 ticks)
      for (let i = 0; i <= 2; i++) {
        const y = padT + (plotH * i) / 2;
        const val = maxV - (spanV * i) / 2;
        const line = document.createElementNS(svgNS, 'line');
        line.setAttribute('x1', String(padL));
        line.setAttribute('x2', String(W - padR));
        line.setAttribute('y1', String(y));
        line.setAttribute('y2', String(y));
        line.setAttribute('stroke', 'var(--border)');
        line.setAttribute('stroke-width', '1');
        svg.appendChild(line);

        const txt = document.createElementNS(svgNS, 'text');
        txt.setAttribute('x', String(padL - 8));
        txt.setAttribute('y', String(y + 4));
        txt.setAttribute('text-anchor', 'end');
        txt.setAttribute('fill', 'var(--muted)');
        txt.setAttribute('font-size', '12');
        txt.textContent = val.toFixed(0);
        svg.appendChild(txt);
      }

      const coords = pts.map((p, idx) => {
        const x = pts.length === 1 ? padL + plotW / 2 : padL + (plotW * idx) / (pts.length - 1);
        const y = padT + plotH - ((p.remainingEnergyKwh - minV) / spanV) * plotH;
        return { x, y, p };
      });

      if (coords.length > 1) {
        const area = document.createElementNS(svgNS, 'polygon');
        area.setAttribute('fill', 'var(--accent-soft)');
        area.setAttribute(
          'points',
          padL + ',' + (H - padB) + ' ' + coords.map((c) => c.x + ',' + c.y).join(' ') + ' ' + (W - padR) + ',' + (H - padB)
        );
        area.setAttribute('opacity', '.62');
        svg.appendChild(area);

        const poly = document.createElementNS(svgNS, 'polyline');
        poly.setAttribute('fill', 'none');
        poly.setAttribute('stroke', 'var(--accent)');
        poly.setAttribute('stroke-width', '2');
        poly.setAttribute('points', coords.map((c) => c.x.toFixed(1) + ',' + c.y.toFixed(1)).join(' '));
        svg.appendChild(poly);
      }

      // 挑选 X 轴日期标签索引，确保相邻标签中心间距 >= 54px，杜绝尾部碰撞
      const minLabelGap = 62;
      const pickedIdx = [];
      for (let idx = 0; idx < coords.length; idx++) {
        if (pickedIdx.length === 0) {
          pickedIdx.push(idx);
          continue;
        }
        const prevIdx = pickedIdx[pickedIdx.length - 1];
        if (idx === coords.length - 1) {
          if (coords[idx].x - coords[prevIdx].x < minLabelGap && pickedIdx.length > 1) {
            pickedIdx.pop();
          }
          if (coords[idx].x - coords[pickedIdx[pickedIdx.length - 1]].x >= 38) {
            pickedIdx.push(idx);
          }
        } else if (coords[idx].x - coords[prevIdx].x >= minLabelGap) {
          pickedIdx.push(idx);
        }
      }
      const pickedSet = new Set(pickedIdx);

      coords.forEach((c, idx) => {
        const dot = document.createElementNS(svgNS, 'circle');
        dot.setAttribute('cx', c.x.toFixed(1));
        dot.setAttribute('cy', c.y.toFixed(1));
        dot.setAttribute('r', coords.length > 12 ? '3' : '4');
        dot.setAttribute('fill', c.p.recharged ? 'var(--ok)' : 'var(--accent)');
        const title = document.createElementNS(svgNS, 'title');
        title.textContent = c.p.date + '：' + c.p.remainingEnergyKwh + ' 度 / ¥' + c.p.remainingMoneyCny + (c.p.recharged ? '（充值）' : '');
        dot.appendChild(title);
        svg.appendChild(dot);

        if (pickedSet.has(idx)) {
          const xlbl = document.createElementNS(svgNS, 'text');
          xlbl.setAttribute('x', c.x.toFixed(1));
          xlbl.setAttribute('y', String(H - 10));
          xlbl.setAttribute('text-anchor', 'middle');
          xlbl.setAttribute('fill', 'var(--muted)');
          xlbl.setAttribute('font-size', '12');
          xlbl.textContent = c.p.date.slice(5);
          svg.appendChild(xlbl);
        }
      });

      chartBox.appendChild(svg);
      summaryEl.textContent =
        '宿舍 ' + trend.roomName +
        ' · 采集 ' + trend.sampleCount + ' 次' +
        ' · 日均消耗 ' + (trend.avgDailyEnergyKwh != null ? (trend.avgDailyEnergyKwh + ' 度') : '待多日数据') +
        ' · 预计可用 ' + (trend.estimatedDaysRemaining != null ? (trend.estimatedDaysRemaining + ' 天') : '待估算');
    }

    // Ecard detail
    const ecBox = document.getElementById('ecardDetailList');
    clear(ecBox);
    const ec = state.brief && state.brief.ecard;
    if (!ec) {
      ecBox.appendChild(el('div', { className: 'empty', text: '暂未获取到一卡通信息。' }));
    } else {
      const pairs = [
        ['当前余额', ec.balanceCny !== undefined ? ('¥ ' + ec.balanceCny.toFixed(2)) : '-'],
        ['卡状态', ec.statusText || '-'],
        ['卡号', ec.cardNo || '—'],
        ['有效期', ec.validUntil || '-'],
      ];
      for (const [k, v] of pairs) {
        ecBox.appendChild(el('div', { className: 'row' }, [
          el('span', { className: 'meta', text: k }),
          el('span', { className: 'row-title num', text: v }),
        ]));
      }
    }

    // Power history table
    const histBox = document.getElementById('powerHistoryTable');
    clear(histBox);
    const snaps = (state.powerHistory || []).slice(-8).reverse();
    if (snaps.length === 0) {
      histBox.appendChild(el('div', { className: 'empty', text: '暂无历史记录。' }));
    } else {
      const tbl = el('table', { className: 'data-table num' });
      tbl.appendChild(el('thead', null, [
        el('tr', null, [el('th', { text: '日期' }), el('th', { text: '剩余电量' }), el('th', { text: '余额' })]),
      ]));
      const tb = el('tbody');
      for (const s of snaps) {
        tb.appendChild(el('tr', null, [
          el('td', { text: s.date }),
          el('td', { text: s.remainingEnergy.toFixed(2) + ' 度' }),
          el('td', { text: '¥ ' + s.remainingMoney.toFixed(2) }),
        ]));
      }
      tbl.appendChild(tb);
      histBox.appendChild(tbl);
    }
  }


  function computeMaxWeek() {
    let m = 20;
    if (typeof state.currentWeek === 'number' && state.currentWeek > m) m = state.currentWeek;
    for (const c of (state.courses || [])) {
      if (!Array.isArray(c?.weeks)) continue;
      for (const w of c.weeks) {
        if (typeof w === 'number' && w > m) m = w;
      }
    }
    return m;
  }

  function applyStaticModeLocks() {
    const tip = '离线静态快照不支持实时网络操作，请启动本地控制台 uestc ui 使用';
    for (const id of ['btnRefresh', 'btnSync', 'btnQueryPower']) {
      const b = document.getElementById(id);
      if (b) { b.disabled = true; b.title = tip; }
    }
    for (const id of ['libQuery', 'teacherQuery']) {
      const inp = document.getElementById(id);
      if (inp) { inp.disabled = true; inp.placeholder = '离线快照不支持实时检索'; }
    }
    document.querySelectorAll('#libSearchForm button, #teacherSearchForm button').forEach((btn) => {
      btn.disabled = true;
      btn.title = tip;
    });
    document.querySelectorAll('[data-export]').forEach((button) => {
      button.disabled = true;
      button.title = tip;
    });
  }

  const dialog = $('exportDialog');
  const exportForm = $('exportForm');
  const download = $('downloadExport');
  const exportStatus = $('exportStatus');
  const formats = {
    xlsx: { label: 'Excel', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    csv: { label: 'CSV', mime: 'text/csv' },
    ics: { label: '日历', mime: 'text/calendar' },
  };
  let pendingDownload = null;

  function updateExportButton() {
    const format = exportForm.elements.format.value;
    $('exportChoices').disabled = download.disabled = Boolean(pendingDownload);
    download.setAttribute('aria-busy', String(Boolean(pendingDownload)));
    download.querySelector('span').textContent = pendingDownload ? '正在生成…' : '下载 ' + formats[format].label;
  }

  document.querySelectorAll('[data-export]').forEach((button) => {
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', 'exportDialog');
    button.addEventListener('click', () => {
      if (state.isStatic || dialog.open) return;
      const schedule = button.dataset.export === 'schedule';
      dialog.dataset.kind = button.dataset.export;
      $('exportTitle').textContent = schedule ? '导出课表' : '导出考表';
      $('exportScope').textContent = (schedule
        ? '全部周次 · ' + state.courses.length + ' 门课程'
        : '全部考试 · ' + state.exams.length + ' 场') + ' · 北京时间';
      exportForm.reset();
      $('exportDate').hidden = true;
      exportStatus.textContent = '';
      updateExportButton();
      dialog.showModal();
      exportForm.querySelector('input:checked').focus({ preventScroll: true });
    });
  });
  exportForm.addEventListener('change', () => {
    exportStatus.textContent = '';
    updateExportButton();
  });

  function closeExport() {
    pendingDownload?.abort();
    pendingDownload = null;
    dialog.close();
  }
  $('closeExport').addEventListener('click', closeExport);
  $('cancelExport').addEventListener('click', closeExport);
  dialog.addEventListener('cancel', closeExport);
  exportForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!dialog.open || state.isStatic || pendingDownload) return;
    const kind = dialog.dataset.kind;
    const format = exportForm.elements.format.value;
    let url = '/api/' + format + '/' + kind;
    if (kind === 'schedule' && !$('exportDate').hidden) {
      const date = $('firstMonday').value;
      if (!date || new Date(date + 'T00:00:00Z').getUTCDay() !== 1) {
        exportStatus.textContent = '请选择第 1 周的周一。';
        $('firstMonday').focus();
        return;
      }
      url += '?startDate=' + encodeURIComponent(date);
    }
    const request = new AbortController();
    pendingDownload = request;
    updateExportButton();
    exportStatus.textContent = '';
    try {
      const response = await fetch(url, { signal: request.signal });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        if (request.signal.aborted) return;
        if (kind === 'schedule' && error?.error?.message?.includes('第 1 周')) {
          $('exportDate').hidden = false;
          throw new Error('未能匹配校历，请选择本学期第 1 周的周一。');
        }
        throw new Error(error?.error?.message || 'HTTP ' + response.status);
      }
      if (response.headers.get('content-type')?.split(';')[0] !== formats[format].mime)
        throw new Error('文件格式异常，请重新打开控制台');
      const blob = await response.blob();
      if (request.signal.aborted || !dialog.open) return;
      if (!blob.size) throw new Error('没有可下载的内容');
      const link = el('a', { href: URL.createObjectURL(blob), download: 'uestc-' + kind + '.' + format });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      dialog.close();
      const skipped = Number(response.headers.get('X-Skipped-Events'));
      showToast(skipped ? '已跳过 ' + skipped + ' 条日期或时间不明的考试' : '已开始下载 ' + link.download);
    } catch (err) {
      if (!request.signal.aborted) exportStatus.textContent = err.message;
    } finally {
      if (pendingDownload === request) {
        pendingDownload = null;
        updateExportButton();
      }
    }
  });

  // Week switcher
  function switchWeek(nextWeek) {
    state.selectedWeek = nextWeek;
    document.getElementById('courseDrawer').classList.remove('show');
    renderTimetable();
  }
  document.getElementById('btnPrevWeek').addEventListener('click', () => {
    switchWeek(Math.max(1, state.selectedWeek - 1));
  });
  document.getElementById('btnNextWeek').addEventListener('click', () => {
    switchWeek(Math.min(state.maxWeek, state.selectedWeek + 1));
  });
  document.getElementById('btnThisWeek').addEventListener('click', () => {
    if (state.currentWeek !== null) switchWeek(state.currentWeek);
  });

  // Escape closes open drawers
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      document.getElementById('courseDrawer').classList.remove('show');
      document.getElementById('libDetailDrawer').classList.remove('show');
    }
  });


  let detailId=0;
  // Library OPAC search
  document.getElementById('libSearchForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (state.isStatic) return showToast('离线快照不支持实时检索');
    const q = document.getElementById('libQuery').value.trim();
    if (!q) {
      showToast('请输入检索内容');
      return;
    }
    const submit = ev.currentTarget.querySelector('button');
    if (submit.disabled) return;
    submit.disabled = true;
    detailId++;
    $('libDetailDrawer').classList.remove('show');
    const box = document.getElementById('libResults');
    clear(box);
    box.appendChild(el('div', { className: 'empty', text: '正在检索成电图书馆 OPAC...' }));
    try {
      const res = await apiGet('/api/lib/search?q=' + encodeURIComponent(q) + '&limit=10');
      clear(box);
      if (!res.results || res.results.length === 0) {
        box.appendChild(el('div', { className: 'empty', text: '未找到相关馆藏书目。' }));
        return;
      }
      for (const book of res.results) {
        box.appendChild(
          el('div', { className: 'row' }, [
            el('div', null, [
              el('div', { className: 'row-title', text: book.title }),
              el('div', {
                className: 'row-sub num',
                text: [book.author, book.publisher, book.publishYear, book.callClassNo].filter(Boolean).join(' · '),
              }),
            ]),
            el('button', {
              className: 'btn',
              text: '馆藏(' + book.physicalCount + ')',
              onclick: () => loadBookDetail(book.recordId),
            }),
          ])
        );
      }
    } catch (err) {
      clear(box);
      box.appendChild(el('div', { className: 'empty', text: '检索失败：' + err.message }));
    } finally {
      submit.disabled = false;
    }
  });

  async function loadBookDetail(recordId) {
    const id = ++detailId;
    const drawer = document.getElementById('libDetailDrawer');
    clear(drawer);
    drawer.classList.add('show');
    drawer.appendChild(el('div', { className: 'meta', text: '正在查询清水河/沙河馆藏架位与在架状态...' }));
    drawer.scrollIntoView({ behavior: 'auto', block: 'nearest' });
    try {
      const d = await apiGet('/api/lib/detail?id=' + encodeURIComponent(recordId));
      if (id !== detailId) return;
      clear(drawer);
      drawer.appendChild(
        el('div', { className: 'section-head' }, [
          el('strong', { text: d.title }),
          el('button', { className: 'btn', text: '关闭', onclick: () => drawer.classList.remove('show') }),
        ])
      );
      drawer.appendChild(
        el('div', {
          className: 'meta num',
          text: '总馆藏 ' + d.totalHoldings + ' 册 · 当前在架 ' + d.availableHoldings + ' 册',
        })
      );
      const list = el('div', { className: 'list mt-8' });
      for (const h of d.holdings) {
        list.appendChild(
          el('div', { className: 'row' }, [
            el('div', null, [
              el('div', { className: 'row-title num', text: h.callNo + ' · ' + h.location }),
              el('div', { className: 'row-sub num', text: h.campus + ' · 条码 ' + h.barcode }),
            ]),
            el('span', { className: h.available ? 'tag tag-ok' : 'tag', text: h.status }),
          ])
        );
      }
      if (d.holdings.length === 0) {
        list.appendChild(el('div', { className: 'empty', text: '暂无纸本单册记录。' }));
      }
      drawer.appendChild(list);
    } catch (err) {
      if (id !== detailId) return;
      clear(drawer);
      drawer.append(el('button', { className: 'btn', text: '关闭', onclick: () => drawer.classList.remove('show') }));
      drawer.appendChild(el('div', { className: 'empty', text: '获取详情失败：' + err.message }));
    }
  }

  // Teacher search
  document.getElementById('teacherSearchForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (state.isStatic) return showToast('离线快照不支持实时检索');
    const q = document.getElementById('teacherQuery').value.trim();
    if (!q) {
      showToast('请输入检索内容');
      return;
    }
    const submit = ev.currentTarget.querySelector('button');
    if (submit.disabled) return;
    submit.disabled = true;
    const box = document.getElementById('teacherResults');
    clear(box);
    box.appendChild(el('div', { className: 'empty', text: '正在检索成电教师主页...' }));
    try {
      const res = await apiGet('/api/teacher/search?q=' + encodeURIComponent(q) + '&limit=15');
      clear(box);
      if (!res.teachers || res.teachers.length === 0) {
        box.appendChild(el('div', { className: 'empty', text: '未找到已开通教师主页的匹配结果。' }));
        return;
      }
      for (const t of res.teachers) {
        const right = isSafeCampusUrl(t.homepageUrl)
          ? el('a', {
              className: 'btn',
              href: t.homepageUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
              text: '访问主页',
            })
          : el('span', { className: 'meta', text: '无链接' });
        box.appendChild(
          el('div', { className: 'row' }, [
            el('div', null, [
              el('div', { className: 'row-title', text: t.name }),
              el('div', { className: 'row-sub num', text: '工号 ' + t.account }),
            ]),
            right,
          ])
        );
      }
    } catch (err) {
      clear(box);
      box.appendChild(el('div', { className: 'empty', text: '检索失败：' + err.message }));
    } finally {
      submit.disabled = false;
    }
  });

  const navButtons = Array.from($('mainNav').querySelectorAll('button'));

  function navigate(key, anchor, scroll = true) {
    const tab = navButtons.find((b) => b.dataset.view === key);
    if (!tab) return;
    $('main').dataset.page = key;
    // Keep long campus alerts available below the week, without displacing the last periods.
    (key === 'schedule' ? $('termExams') : $('loading')).before($('hot'));
    navButtons.forEach((btn) => {
      btn.classList.toggle('active', btn === tab);
      btn.tabIndex = btn === tab ? 0 : -1;
      btn.setAttribute('aria-selected', btn === tab ? 'true' : 'false');
    });
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + key));
    updateHero();
    if (key === 'schedule') fitTimetable();
    if (scroll) {
      if (anchor && $(anchor)) {
        const dest = $(anchor);
        dest.tabIndex = -1;
        dest.focus({ preventScroll: true });
        dest.scrollIntoView({ block: 'nearest' });
      } else window.scrollTo(0, 0);
    }
  }
  navButtons.forEach((btn) => {
    btn.id = 'nav-' + btn.dataset.view;
    const panel = $('view-' + btn.dataset.view);
    btn.setAttribute('aria-controls', panel.id);
    panel.setAttribute('aria-labelledby', btn.id);
    panel.setAttribute('role', 'tabpanel');
  });
  $('mainNav').addEventListener('keydown', (e) => {
    const i = navButtons.indexOf(e.target),
      n = navButtons.length;
    const idx = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (idx == null) return;
    e.preventDefault();
    const tab = navButtons[idx];
    navigate(tab.dataset.view);
    tab.focus({ preventScroll: true });
  });
  const menus = [
    ['btnAlerts', 'alertsPanel'],
    ['userBtn', 'userPanel'],
  ];

  function closeMenus(focus = false) {
    for (const [btn, panel] of menus) {
      if (focus && !$(panel).hidden) $(btn).focus();
      $(panel).hidden = true;
      $(btn).setAttribute('aria-expanded', 'false');
    }
  }
  document.addEventListener('click', (e) => {
    const chosen = e.target.closest('[data-go],[data-view]');
    if (chosen) {
      const k = chosen.dataset.go || chosen.dataset.view;
      navigate(k, chosen.dataset.target);
      if (chosen.dataset.go && !chosen.dataset.target) $('main').focus({ preventScroll: true });
    }
    if (e.target.closest('.popover')) return;
    const pair = menus.find(([btn]) => $(btn).contains(e.target));
    const opening = pair && $(pair[1]).hidden;
    closeMenus();
    if (opening) {
      $(pair[1]).hidden = false;
      $(pair[0]).setAttribute('aria-expanded', 'true');
    }
  });
  document.addEventListener('focusin', (e) => {
    if (!e.target.closest('.tools')) closeMenus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenus(true);
  });

  function bindSwitch(id, handler) {
    $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      for (const button of $(id).querySelectorAll('button')) button.setAttribute('aria-pressed', String(b === button));
      handler(b.dataset);
    });
  }
  bindSwitch('dayChoice', ({ day }) => {
    state.classDay = day;
    updateClassDay();
  });
  bindSwitch('msgFilter', ({ filter }) => {
    state.filter = filter;
    if (desk) desk.resetInbox();
    renderInboxView();
  });

  function setTheme(next) {
    const dark = next === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('campusIcon').href = $('emblem-' + document.documentElement.dataset.theme).src;
    $('btnTheme').replaceChildren(icon(dark ? 'sun' : 'moon'));
    $('btnTheme').title = dark ? '切换浅色模式' : '切换深色模式';
    $('btnTheme').setAttribute('aria-label', $('btnTheme').title);
  }
  setTheme(document.documentElement.dataset.theme);
  $('btnTheme').addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    setTheme(theme);
    try {
      localStorage.setItem('uestc-ui-theme', theme);
    } catch {
      // Browsers may restrict storage on offline snapshots.
    }
  });

  function renderAll() {
    renderHeaderAndAlerts();
    renderKpis();
    renderTodayView();
    renderTimetable();
    renderPowerView();
    renderInboxView();
    if (!state.isStatic) {
      for (const button of document.querySelectorAll('[data-export]')) {
        const schedule = button.dataset.export === 'schedule';
        const ready = (schedule ? state.courses : state.exams).length > 0;
        const loaded = schedule ? hasSched() : hasExams();
        button.disabled = !ready;
        button.title = ready ? '选择 Excel、CSV 或日历格式' : loaded ? '暂无可导出的日程' : '请先同步课表与考表';
      }
    }
  }

  async function loadDashboard() {
    const data = window.__UESTC_STATIC__ || (await apiGet('/api/dashboard'));
    if (!data?.brief) throw Error('未获取到校园数据');
    const initial = !state.brief,
      follow = state.selectedWeek === state.currentWeek;
    const notices = data.brief.notices || [];
    state.notices = notices.length
      ? await Promise.all(notices.map(async n => ({ ...n, key: await noticeKey(n, data.brief.principal) })))
      : [];
    if (noticeDialog.open) closeNotice();
    state.brief = data.brief;
    state.health = data.health;
    sessionBanner(data.health);
    state.courses = data.courses || data.cache?.schedule?.courses || [];
    state.exams = data.exams || data.cache?.exams?.exams || [];
    state.powerTrend = data.powerTrend;
    state.powerHistory = data.powerHistory || [];
    state.currentWeek = data.brief.term?.currentWeek || null;
    state.maxWeek = computeMaxWeek();
    state.selectedWeek = initial || follow ? state.currentWeek || 1 : Math.min(state.maxWeek, state.selectedWeek);
    $('courseDrawer').classList.remove('show');
    if (desk) await desk.loaded(data);
    renderAll();
    $('main').classList.remove('loading', 'failed');
    $('problem').hidden = true;
  }
  let busy = false;
  const readInbox = $('btnReadInbox');
  function updateControls() {
    const locked = busy || state.isStatic || pendingMessageReads.size > 0;
    for (const id of ['btnRefresh', 'btnSync', 'btnQueryPower']) $(id).disabled = locked;
    readInbox.disabled = locked || !state.brief?.inbox?.unreadMessages;
  }

  function setBusy(value) {
    busy = value;
    updateControls();
  }

  readInbox.addEventListener('click', async () => {
    const inbox = state.brief?.inbox;
    if (busy || pendingMessageReads.size || state.isStatic || !inbox?.unreadMessages) return;
    setBusy(true);
    readInbox.setAttribute('aria-busy', 'true');
    readInbox.querySelector('span').textContent = '正在标记…';
    try {
      const result = await apiPost('/api/inbox/read-all');
      if (!result?.marked) throw Error('请刷新后核对群发消息已读状态');
      inbox.messages.forEach(m => { m.hasRead = true; });
      inbox.unreadMessages = 0;
      inbox.unreadPreview = [];
      if (state.filter === 'unread') desk?.resetInbox();
      renderInboxView();
      renderKpis();
      showToast('融合门户群发消息已全部标为已读');
    } catch (error) {
      showToast(error instanceof TypeError ? '连接中断，请刷新后核对已读状态' : error.message);
    } finally {
      readInbox.removeAttribute('aria-busy');
      readInbox.querySelector('span').textContent = '全部已读';
      setBusy(false);
    }
  });

  async function refresh(type) {
    if (busy || pendingMessageReads.size || (state.isStatic && type !== 'init')) return;
    setBusy(true);
    const key = { sync: 'btnSync', power: 'btnQueryPower', refresh: 'btnRefresh', init: 'btnRefresh' }[type];
    $(key).setAttribute('aria-busy', 'true');
    $('problem').hidden = true;
    const status = { sync: '正在同步教务数据…', power: '正在查询电量…', refresh: '正在更新…' };
    $('status').textContent = status[type] || '';
    if (!state.brief) {
      $('main').classList.add('loading');
      $('loading').hidden = false;
    }
    let note = '';
    try {
      if (type === 'sync') {
        const r = await apiPost('/api/eams/sync?type=' + $('deskExamType').value, {});
        note =
          '课程 ' +
          r.coursesSynced +
          ' 条，考试 ' +
          r.examsSynced +
          ' 场' +
          (r.warnings?.length ? '。' + r.warnings[0] : '');
      }
      if (type === 'power') {
        const p = await apiPost('/api/power/query', {});
        note = document.documentElement.classList.contains('private') ? '电量已更新' : '剩余 ' + p.remainingEnergyKwh + ' 度，余额 ' + p.remainingMoneyCny + ' 元';
      }
      await loadDashboard();
      if (type === 'refresh') await desk?.refreshMailbox();
      if (type !== 'init') showToast(note || '校园数据已更新');
    } catch (e) {
      if (!state.brief) {
        $('main').classList.add('failed');
        $('hdrMeta').textContent = '数据暂时不可用';
      }
      $('problem').hidden = false;
      $('problem').textContent =
        (note
          ? note + '。更新页面失败'
          : type === 'sync'
            ? '教务同步失败'
            : type === 'power'
              ? '电量查询失败'
              : '读取失败') +
        '。' +
        e.message;
      if (state.brief) showToast('更新未完成，仍显示上次数据。');
    } finally {
      setBusy(false);
      $('loading').hidden = true;
      $('main').classList.remove('loading');
      $(key).removeAttribute('aria-busy');
      $('status').textContent = '';
    }
  }
  function sessionBanner(health) {
    if (state.isStatic || !health) return;
    $('loginBar').hidden = health === 'active';
    $('loginText').textContent = health === 'expired'
      ? '校园登录已过期，余额和消息暂时无法更新。'
      : health === 'signed-out' ? '登录校园账号，查看余额、课表和消息。'
      : '暂时无法核验登录状态，请检查网络后刷新。';
    $('loginButton').textContent = health === 'expired' ? '重新登录' : '微信登录';
  }

  if (!state.isStatic) {
    const dialog = $('loginDialog'), canvas = $('loginQr'), status = $('loginStatus');
    let generation = 0, lastCheck = 0;
    const check = async () => {
      if (!state.health || busy || dialog.open || document.hidden || Date.now() - lastCheck < 300000) return;
      lastCheck = Date.now();
      const result = await apiGet('/api/session').catch(() => ({ health: 'unknown' }));
      if (!dialog.open && !busy) {
        state.health = result.health;
        if (['expired', 'signed-out'].includes(result.health)) desk?.expireMailbox();
        sessionBanner(result.health);
        if (state.brief) renderKpis();
      }
    };
    setInterval(check, 300000);
    document.addEventListener('visibilitychange', check);
    async function begin() {
      if (busy || pendingMessageReads.size) return showToast('请等待当前操作完成');
      const run = ++generation;
      closeMenus();
      if (!dialog.open) dialog.showModal();
      canvas.hidden = true;
      $('retryLogin').hidden = true;
      status.textContent = '正在获取学校登录二维码…';
      try {
        const { id, modules } = await apiPost('/api/login/start');
        if (generation !== run) return;
        const size = modules.length, ctx = canvas.getContext('2d');
        canvas.width = canvas.height = (size + 8) * 6;
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'black';
        modules.forEach((row, y) => row.forEach((dark, x) => {
          if (dark) ctx.fillRect(24 + x * 6, 24 + y * 6, 6, 6);
        }));
        canvas.hidden = false;
        status.textContent = '请使用微信扫一扫，在手机上确认登录';
        while (generation === run) {
          await new Promise(resolve => setTimeout(resolve, 1200));
          if (generation !== run) return;
          const r = await apiPost('/api/login/poll', {}, id);
          if (r.status === 'authenticated') {
            canvas.hidden = true;
            status.textContent = '已登录，正在更新校园数据…';
            try { sessionStorage.setItem('campus-resync', '1'); } catch {}
            location.reload();
            return;
          }
          if (generation !== run) return;
          if (r.status === 'scanned') status.textContent = '已扫码，请在微信中确认';
        }
      } catch (error) {
        if (generation !== run) return;
        canvas.hidden = true;
        status.textContent = error.message || '登录未完成，请重试';
        $('retryLogin').hidden = false;
      }
    }
    for (const id of ['loginButton', 'retryLogin', 'profileLogin']) $(id).onclick = begin;
    $('cancelLogin').onclick = () => { clearLogin(); dialog.close(); };
    dialog.oncancel = clearLogin;
    function clearLogin() {
      generation++;
      canvas.width = 0;
      canvas.hidden = true;
    };
  }

  $('btnRefresh').addEventListener('click', () => refresh('refresh'));
  $('btnSync').addEventListener('click', () => refresh('sync'));
  $('btnQueryPower').addEventListener('click', () => refresh('power'));
  empty(
    $('libResults'),
    'book',
    state.isStatic ? '离线快照无法检索' : '查找图书与馆藏位置',
    state.isStatic ? '' : '可查看索书号、架位与在架状态。',
    'purple'
  );
  empty(
    $('teacherResults'),
    'cap',
    state.isStatic ? '离线快照无法检索' : '查找成电教师',
    state.isStatic ? '' : '在新标签页中访问教师主页。',
    'green'
  );
  ${staticSnapshot ? 'const desk = null;' : [deskCore, planner, study, spending, preferences, inboxTools, mailPanel, syncTools].join('\n')}
  if (state.isStatic) applyStaticModeLocks();
  navigate('today', null, false);
  let afterLogin = false;
  if (!state.isStatic) {
    try {
      afterLogin = sessionStorage.getItem('campus-resync') === '1';
      sessionStorage.removeItem('campus-resync');
    } catch {}
  }
  refresh('init').then(async () => {
    if (afterLogin && state.brief) await refresh('sync');
    desk?.watchGrades();
  });

})();
</script>
</body>
</html>
`;
}
