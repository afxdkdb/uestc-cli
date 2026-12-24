import { icon } from './art.js';

const panels = [
  ['agenda', '我的日程', 'calendar'],
  ['mooc', '成电学堂', 'cap'],
  ['flows', '办事进度', 'layers'],
  ['official', '官方校历', 'university'],
] as const;

// Small offline illustrations for the three services. No images or fonts are fetched.
const pictures = {
  mooc: `<g transform="rotate(-5 130 74)">
    <rect x="48" y="21" width="150" height="99" rx="12" fill="#6157bd"/>
    <rect x="48" y="17" width="150" height="98" rx="12" fill="url(#planViolet)"/>
    <rect x="56" y="25" width="134" height="83" rx="7" fill="#f3f5ff"/>
    <rect x="65" y="34" width="116" height="54" rx="5" fill="url(#planSky)"/>
    <circle cx="123" cy="61" r="18" fill="#fff"/>
    <path d="m119 52 13 9-13 9Z" fill="#8269ed"/>
    <path d="M69 98h107" stroke="#dcdcf8" stroke-width="4" stroke-linecap="round"/>
    <path class="plan-play" d="M69 98h67" stroke="#927aff" stroke-width="4" stroke-linecap="round"/>
    <path d="M32 114h182q0 12-12 12H44q-12 0-12-12" fill="#7766db"/>
    <path d="M32 114h182m-112 0h41" stroke="#b8afff" stroke-width="6" stroke-linecap="round"/>
    <rect x="182" y="84" width="44" height="32" rx="7" fill="#ffbc54"/>
    <path d="M193 95h22m-22 10h13" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
    <path d="M27 55h39v27H47l-10 9v-9H27Z" fill="#50cbb1"/>
    <circle cx="40" cy="68" r="3" fill="#fff"/><circle cx="53" cy="68" r="3" fill="#fff"/>
  </g>`,
  flows: `<g transform="rotate(-7 125 80)">
    <path d="M51 125V44q0-9 9-9h39l12 12h72q10 0 10 10v68Z" fill="#c2843a"/>
    <path d="M50 125V40q0-9 9-9h39l12 12h72q10 0 10 10v72Z" fill="#ffbc51"/>
    <rect x="83" y="17" width="92" height="94" rx="8" fill="#fff"/>
    <path d="M98 34h52m-52 13h36" stroke="#adbbf7" stroke-width="6" stroke-linecap="round"/>
    <path d="M50 121 64 69q2-7 10-7h124q10 0 7 11l-14 49q-1 6-9 6H59q-9 0-9-7" fill="#ffda7d"/>
    <circle cx="184" cy="96" r="29" fill="#25ad9c"/>
    <circle cx="184" cy="92" r="29" fill="#58d2b1"/>
    <path d="m171 93 9 9 17-19" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`,
  official: `<g transform="rotate(6 120 75)">
    <rect x="63" y="24" width="132" height="107" rx="14" fill="#62a4ef"/>
    <rect x="59" y="20" width="132" height="105" rx="14" fill="#fff"/>
    <path d="M59 51V34q0-14 14-14h104q14 0 14 14v17Z" fill="url(#planSky)"/>
    <path d="M86 14v19m78-19v19" stroke="#6555bf" stroke-width="9" stroke-linecap="round"/>
    <path d="M81 70h85M81 89h85m-85 19h42" stroke="#c9d4ff" stroke-dasharray="7 17" stroke-width="9" stroke-linecap="round"/>
    <circle cx="132" cy="89" r="10" fill="#ffbc51"/>
    <path d="m168 83 6 14 15 2-11 11 3 15-13-7-14 7 3-15-11-11 16-2Z" fill="#54c9ae"/>
  </g>`,
};

function service(id: keyof typeof pictures, title: string, note: string, action: string) {
  return `<article class="card service-panel" id="plan-${id}" aria-labelledby="plan-${id}-title" hidden>
    <header class="service-cover">
      <div><h2 id="plan-${id}-title">${title}</h2><p>${note}</p>
        <button class="btn btn-primary" type="button" disabled>${icon('refresh')}${action}</button>
      </div>
      <svg class="service-art" viewBox="0 0 250 150" aria-hidden="true" fill="none">
        <ellipse cx="126" cy="135" rx="86" ry="8" fill="#6867b5" opacity=".15"/>
        <path d="M26 98Q-12 36 114 29T215 115" stroke="#978de6" stroke-dasharray="4 6" stroke-width="1.7"/>
        ${pictures[id]}
        <path fill="#a696ff" d="M27 26q1 12 12 13-11 1-12 12-2-11-13-12 11-1 13-13M224 61q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9"/>
        <path fill="#ffb541" d="M213 13q1 11 12 12-11 1-12 12-1-11-12-12 11-1 12-12"/>
      </svg>
    </header>
    <div class="service-status" role="status"></div>
    <div class="service-results"></div>
  </article>`;
}

export const planView = `<section class="view tool-page" id="view-plan">
  <svg width="0" height="0" class="service-paints" aria-hidden="true"><defs>
    <linearGradient id="planViolet" x2=".9" y2=".9"><stop stop-color="#b4aaff"/><stop offset="1" stop-color="#7b69ec"/></linearGradient>
    <linearGradient id="planSky" x2=".8" y2="1"><stop stop-color="#a3daff"/><stop offset="1" stop-color="#6e99f4"/></linearGradient>
  </defs></svg>
  <nav class="switch plan-nav" aria-label="日程分区">
    ${panels.map(([id, label, glyph]) => `<button type="button" aria-controls="plan-${id}" aria-pressed="${id === 'agenda'}">${icon(glyph)}${label}</button>`).join('')}
  </nav>
  <div id="plan-agenda" class="card"></div>
  ${service('mooc', '成电学堂', '同步 MOOC 课程和待办，查看作业截止时间。', '同步 MOOC')}
  ${service('flows', '办事进度', '查看你在办事大厅发起的申请和当前审批节点。', '查询流程')}
  ${service('official', '官方校历', '按月查看融合门户发布的教学安排和节假日标注。', '查询校历')}
</section>`;
