import { icon } from './art.js';

// Original, offline SVG artwork. The data stays in selectable text outside the illustrations.
const battery = `<svg class="utility-art" viewBox="0 0 220 150" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id="cellCap" x2=".85" y2="1"><stop stop-color="#b8f7e8"/><stop offset="1" stop-color="#6bdbc7"/></linearGradient>
    <linearGradient id="cellBody" x2=".7" y2="1"><stop stop-color="#5de1c4"/><stop offset="1" stop-color="#12af96"/></linearGradient>
    <linearGradient id="cellSpark" x2=".7" y2="1"><stop stop-color="#fffab9"/><stop offset="1" stop-color="#ffcc59"/></linearGradient>
  </defs>
  <ellipse cx="116" cy="134" rx="66" ry="7" fill="#339f94" opacity=".14"/>
  <path d="M24 91C-11 69 79 31 154 42S220 104 167 114" stroke="#49bdad" stroke-dasharray="4 6" stroke-linecap="round" stroke-width="1.6"/>
  <g transform="rotate(-12 112 80)">
    <rect x="159" y="65" width="31" height="36" rx="9" fill="#299d93"/>
    <rect x="158" y="60" width="31" height="34" rx="9" fill="url(#cellCap)"/>
    <rect x="39" y="42" width="137" height="85" rx="20" fill="#219487"/>
    <rect x="38" y="35" width="137" height="84" rx="19" fill="url(#cellBody)"/>
    <rect x="41" y="37" width="131" height="78" rx="17" stroke="#97f4dd" stroke-width="2.5"/>
    <path d="M55 47h51m-54 6h15" stroke="#b3ffe8" stroke-width="4" stroke-linecap="round"/>
    <path d="M118 16 78 79h28l-9 53 44-67h-31l18-49Z" fill="#188a80" opacity=".43" transform="translate(1 6)"/>
    <path d="M115 16 76 76h28l-10 52 44-66h-31l18-46Z" fill="#e69735" stroke="#e69735" stroke-width="5" stroke-linejoin="round"/>
    <path d="M111 11 75 70h28l-10 51 43-65h-30l17-45Z" fill="url(#cellSpark)" stroke="#fff1a3" stroke-width="4" stroke-linejoin="round"/>
  </g>
  <path d="M30 21q1 12 13 13-12 1-13 13-1-12-13-13 12-1 13-13M190 14q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9" fill="#41c6ad"/>
  <circle cx="186" cy="115" r="5" fill="#ffca62"/>
</svg>`;

const pass = `<svg class="utility-art" viewBox="0 0 220 150" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id="passBlue" x1=".1" y1=".08" x2=".95" y2="1"><stop stop-color="#8bd5ff"/><stop offset="1" stop-color="#7463e3"/></linearGradient>
  </defs>
  <ellipse cx="114" cy="135" rx="64" ry="6" fill="#544ac0" opacity=".14"/>
  <g transform="rotate(9 106 80)">
    <rect x="45" y="29" width="143" height="88" rx="15" fill="#9886f4"/>
    <rect x="45" y="24" width="143" height="88" rx="15" fill="#c1b5ff"/>
  </g>
  <g transform="rotate(-12 107 77)">
    <rect x="29" y="32" width="147" height="92" rx="16" fill="#5d62ce"/>
    <rect x="28" y="26" width="147" height="92" rx="16" fill="url(#passBlue)" stroke="#b8d8ff" stroke-width="2"/>
    <path d="M29 94q43-32 86-14t60-8v27q0 18-16 18H46q-17 0-17-17Z" fill="#ebffff" opacity=".17"/>
    <rect x="45" y="44" width="29" height="21" rx="5" fill="#ffe7a1"/>
    <path d="M55 45v19m9-19v19m-18-10h8m11 0h9" stroke="#f4bf67" stroke-width="1.6"/>
    <path d="M146 45q10 9 0 18m-6-13q5 4 0 9m12-19q15 13 0 28M45 92h42m9 0h13" stroke="white" stroke-linecap="round" stroke-width="4"/>
    <path d="M45 103h28" stroke="#d7ecff" stroke-width="3" stroke-linecap="round"/>
    <circle cx="140" cy="95" r="9" fill="#f9fbff" opacity=".85"/><circle cx="151" cy="95" r="9" fill="#75f1d0" opacity=".85"/>
  </g>
  <path d="M36 13q1 11 12 12-11 1-12 12-1-11-12-12 11-1 12-12M193 90q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9" fill="#9387fb"/>
  <circle cx="182" cy="19" r="5" fill="#6dd3f9"/>
</svg>`;

export function powerView(isStatic: boolean) {
  return `<section class="view" id="view-power">
    <div class="utility-private">${icon('privacy')}隐私模式已隐藏宿舍电量、采样记录和一卡通信息</div>
    <div class="utility-grid">
      <article class="utility-face utility-energy">
        <header>
          <h2>${icon('bolt')}宿舍电量</h2>
          <button id="btnQueryPower" class="utility-action">${icon('refresh')}查询电费</button>
        </header>
        ${battery}
        <div id="energyReadout"></div>
      </article>
      <article class="utility-face utility-pass" id="wallet">
        <header>
          <h2>${icon('card')}校园一卡通</h2>
          ${isStatic ? '' : '<button class="utility-action" data-desk="bill">查看消费分析' + icon('right') + '</button>'}
        </header>
        ${pass}
        <div id="ecardDetailList"></div>
      </article>
      <article class="card utility-trend">
        <header>
          <h2>${icon('bolt')}剩余电量趋势</h2>
          <div class="utility-period" role="group" aria-label="趋势时间范围">
            <i class="leaf-thumb" aria-hidden="true"></i>
            <button type="button" aria-pressed="false" data-window-days="7">近 7 天</button>
            <button type="button" aria-pressed="true" data-window-days="30">近 30 天</button>
          </div>
        </header>
        <div id="powerPoint"></div>
        <div id="powerChartBox"></div>
        <div id="powerTrendSummary"></div>
      </article>
      <article class="card utility-history">
        <header>
          <h2>${icon('history')}电量记录</h2>
          <span id="powerCount"></span>
        </header>
        <div id="powerHistoryTable"></div>
        <div class="utility-pages" hidden>
          <button type="button" id="powerPrev" aria-label="上一页电量记录">${icon('left')}</button>
          <span role="status" id="powerPage"></span>
          <button type="button" id="powerNext" aria-label="下一页电量记录">${icon('right')}</button>
        </div>
      </article>
    </div>
  </section>`;
}
