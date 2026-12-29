import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const resolveAsset = createRequire(import.meta.url).resolve;
const emblems: Partial<Record<'light' | 'dark', string>> = {};

// Keep the CLI lazy and embed each PNG once so saved dashboards also work offline.
export function campusEmblem(theme: 'light' | 'dark'): string {
  return emblems[theme] ??= 'data:image/png;base64,' +
    readFileSync(resolveAsset('#campus-assets/uestc-' + theme + '.png'), 'base64');
}

// Only compile-time artwork enters HTML. Runtime campus data uses textContent.
const strokes = {
  home: 'M3 4h7v7H3z M14 4h7v4h-7z M3 15h7v5H3z M14 12h7v8h-7z',
  list: 'M4 6h.1M4 12h.1M4 18h.1M9 6h11M9 12h11M9 18h11',
  calendar:
    'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2z M7.5 3v4m9-4v4M3 10h18M7.5 14h.1m4.4 0h.1m4.4 0h.1m-9.1 3.5h.1m4.4 0h.1',
  bolt: 'M14 2 4 14h7l-1 8 10-13h-7z',
  privacy: 'M7 10V7a5 5 0 0 1 10 0v3M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM12 14v3',
  plus: 'M12 5v14M5 12h14',
  book: 'M12 6Q8 3 2 4.5V19Q8 17.5 12 21Q16 17.5 22 19V4.5Q16 3 12 6zM12 6v15',
  mail: 'M5 5h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V8q0-3 3-3zM3 7l8 6q1 1 2 0l8-6',
  moon: 'M20.8 14.5A9.5 9.5 0 0 1 9.5 3.2a9.3 9.3 0 1 0 11.3 11.3Z',
  sun: 'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  bell: 'M18.5 10c0-9-13-9-13 0 0 4.5-2.5 5.2-2.5 7q0 1 1 1h16q1 0 1-1c0-1.8-2.5-2.5-2.5-7M10 21q2 1.6 4 0M12 3V2',
  cap: 'M1.5 9 12 4l10.5 5L12 14zM5 11v5q7 6 14 0v-5m3-2v6',
  refresh: 'M20 11a8 8 0 0 0-14-4L4 9m0-5v5h5m-5 4a8 8 0 0 0 14 4l2-2m0 5v-5h-5',
  cloud: 'M6 18a5 5 0 0 1-.8-9.9A7 7 0 0 1 19 9.5a4.5 4.5 0 0 1-1 8.6M12 21V11m-4 4 4-4 4 4',
  exam: 'M6 3h8l5 5v11q0 2-2 2H6q-2 0-2-2V5q0-2 2-2zM14 3v6h5M8 12h5m-5 4h3',
  sheet: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2zM3 9h18M3 15h18M10 9v12',
  csv: 'M5 3h10l5 5v11q0 2-2 2H6q-2 0-2-2V5q0-2 1-2zM14 3v6h6M8 12h8M8 16h4m3 0v1l-1 1',
  readAll: 'M2 12l5 5L17 7M12 15l2 2 8-9',
  close: 'M6 6l12 12M18 6L6 18',
  sliders: 'M3 7h4m5 0h9M3 17h9m5 0h4M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M17 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  minimize: 'M4 12h16',
  sendUp: 'M12 20V4m-7 7 7-7 7 7',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  tasks: 'M9 5H6q-2 0-2 2v12q0 2 2 2h12q2 0 2-2V7q0-2-2-2h-3M9 3h6v4H9zM8.5 14l2.5 2.5 5-5',
  shield: 'M12 2l8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5zM8.5 12l2.5 2.5 4.5-5',
  bin: 'M3 6h18M9 6V3h6v3M5 6l1 13q.1 2 2 2h8q1.9 0 2-2l1-13M10 10v7m4-7v7',
  chevron: 'm6 9 6 6 6-6',
  external: 'M9 5H5q-2 0-2 2v12q0 2 2 2h12q2 0 2-2v-4M14 3h7v7M21 3 11 13',
  download: 'M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  arrow: 'M3 12h17m-6-6 6 6-6 6',
  university: 'M2 9l10-6 10 6H2zm3 3v6m4.7-6v6m4.6-6v6m4.7-6v6M2 21h20',
  services: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM17.5 14v7M14 17.5h7',
  software: 'M5 3h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 8h18M8 14l2.5 2.5L16 11',
  bulb: 'M9 17v-1.5C9 13 5.5 12 5.5 8.5a6.5 6.5 0 1 1 13 0C18.5 12 15 13 15 15.5V17H9Zm3 0v-6m-2-2 2 2 2-2M9.5 20h5M11 22h2',
  chain: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  people: 'M13 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M2.5 20a7 6 0 0 1 14 0M16 5a3.5 3.5 0 0 1 0 6.5M18 15q3.5 1 3.5 5',
  bus: 'M5 19V6q0-3 7-3t7 3v13ZM5 7h14M5 14h14M8 16.5h.3m7.4 0h.3M7 19v2m10-2v2M2 9v3m20-3v3',
  speaker: 'm3 10 6-1 11-5v16L9 15l-6-1zM9 9v6M5 15l2 6h3l-1-6',
  card: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2zM2 10h20M6 15h3',
  star: 'M12 2.8l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.6l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9Z',
  archive: 'M3 4h18v4H3zM5 8v11q0 1 1 1h12q1 0 1-1V8M10 12h4',
  history: 'M4 11a8.5 8.5 0 1 1 2 7M3 5v6h5m4-4v5l3 2',
  search: 'M17 10.5a6.8 6.8 0 1 1-13.6 0 6.8 6.8 0 0 1 13.6 0M16 16l5 5',
  pin: 'M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 0 1 14 0M14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  charger: 'M5 20V5q0-2 2-2h7q2 0 2 2v15M3 20h15M16 8h2q2 0 2 2v5a1.5 1.5 0 0 0 3 0v-4l-1.5-2M11 7 8.5 11.5H11L9.5 16l3.5-5h-2.5Z',

  person: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  alert: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v6m0 3.5v.1',
  check: 'M5 13l4 4L19 7',
  sparkle: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z',
  warning: 'M12 9v4m0 4h.01M10.3 4.3 2.7 17.5a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z',
  info: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18ZM12 16v-4m0-4h.01',
};
export function icon(key: keyof typeof strokes): string {
  return (
    '<svg aria-hidden="true" class="ic i-' +
    key +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="' +
    strokes[key] +
    '"/></svg>'
  );
}

// A small campus landscape, assembled once from local SVG shapes. No external images or fonts.
const series = (n: number, fn: (index: number) => string) =>
  Array.from({ length: n }, (_, i) => fn(i)).join('');
const use = (id: string, x: number, y: number, s: number | string = 1) =>
  '<use href="#' + id + '" transform="translate(' + x + ' ' + y + ') scale(' + s + ')"/>';
function tree(id: string, hi: string, mid: string, lo: string) {
  return `<g id="${id}">
 <path fill="${mid}" d="M-5 -71Q5 -80 12 -62Q17 -61 16 -54Q23 -51 21 -44Q29 -30 15 -25Q9 -17 -4 -21Q-22 -19 -21 -32Q-27 -37 -20 -46Q-21 -59 -13 -60Q-13 -69 -5 -71"/>
 <path fill="${hi}" d="M-5 -71Q4 -79 11 -64L2 -62L6 -60L-1 -53L-6 -52L-4 -48L-12 -46L-12 -40L-21 -33Q-26 -39 -20 -46Q-21 -59 -13 -60Q-13 -69 -5 -71"/>
 <path fill="${lo}" d="M18 -52Q22 -51 21 -44Q29 -30 15 -25Q9 -17 -4 -21Q-17 -20 -20 -29Q-12 -25 -10 -30Q-1 -27 3 -36Q12 -34 12 -43Z"/>
 <path fill="none" stroke="#52558f" opacity=".76" stroke-width="1.6" stroke-linecap="round" d="M0 0Q2 -28 -2 -52 M0 -23L-12 -36M0 -30L12 -44M-1 -41L-8 -49"/>
 <path d="M-3 0L0 -24L3 0" fill="#69658c"/></g>`;
}
const grove = (start: number, span: number, n: number, min: number, max: number) =>
  series(n, (i) =>
    use(
      ['lime', 'mint', 'gold', 'mint', 'spruce', 'lime', 'gold'][i % 7]!,
      Math.round(start + (span * i) / (n - 1)),
      184 + ((i * 5) % 7),
      (min + ((max - min) * ((i * 47 + 23) % 83)) / 83).toFixed(2)
    )
  );
const wing = `<g id="wing">
 <path d="M0 87L143 105V177H0" fill="#889ad9"/>
 <path d="M0 81L156 102V110L0 97Z" fill="#f7f3e7"/>
 <path d="M0 83L155 104V106L0 86" fill="#bbc5ee"/>
 ${series(5, (i) => '<path fill="#dbdff8" d="M0 ' + (100 + 14 * i) + 'L147 ' + (113 + 11 * i) + 'v4L0 ' + (105 + 14 * i) + 'Z"/>')}
 ${series(12, (i) => '<path fill="#eef0ff" d="M' + (i * 12 + 3) + ' ' + (93 + i * 1.3) + 'v' + (82 - i * 1.3) + 'h4V' + (93 + i * 1.3) + 'Z"/>')}
 <path d="M6 93L27 99V174H6" fill="#959ed1" opacity=".7"/>
 <path d="M74 102L92 104V175H74" fill="#fff0d1"/><path d="M74 102L80 103V175H74" fill="#b6aad3"/>
 </g>`;
export const campus = `<svg aria-hidden="true" class="campus" viewBox="0 0 850 240" preserveAspectRatio="xMaxYMax meet" xmlns="http://www.w3.org/2000/svg">
 <defs>
 <linearGradient id="glass" x2=".3" y2="1"><stop stop-color="#697dcc"/><stop offset=".55" stop-color="#9eb8ec"/><stop offset="1" stop-color="#6b7fc4"/></linearGradient>
 <linearGradient id="water" x2="0" y2="1"><stop stop-color="#bbdfed"/><stop offset="1" stop-color="#8ccbf0"/></linearGradient>
 <linearGradient id="soft"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".35" stop-color="white"/></linearGradient>
 <mask id="fade"><rect width="850" height="240" fill="url(#soft)"/></mask>
 <g id="cloud" fill="#fff" opacity=".77"><path d="M0 25Q3 16 20 17Q35 -13 60 7Q77 0 82 17Q96 13 106 25Z"/><rect x="72" y="30" width="56" height="3" rx="1.5"/></g>
 <g id="bird"><path d="M0 0Q6 -3 11 3Q14 -4 23 -5Q16 -1 12 6Z" fill="#6c7fbe"/></g>
 ${tree('mint', '#b1ecdc', '#73ceb9', '#52aca4')}${tree('spruce', '#a2dac6', '#60b5ae', '#458e9e')}
 ${tree('gold', '#fff1a0', '#ffda6f', '#edab54')}${tree('lime', '#e6f29d', '#acd993', '#7bb99e')}
 ${wing}
 <g id="hall">
  <use href="#wing" transform="translate(-94 0) scale(-1 1)"/><use href="#wing" x="94"/>
  <path fill="#7d88ca" d="M-116 62H116V178H-116Z"/>
  <path fill="url(#glass)" d="M-99 66H99V175H-99Z"/>
  ${series(6, (i) => '<path d="M-104 ' + (75 + i * 15) + 'h208" stroke="#b9d0f2" stroke-width="2.2"/>')}
  ${series(19, (i) => '<path d="M' + (i * 10 - 90) + ' 64v110" stroke="#d5e1fe" stroke-width="1.6"/>')}
  <path fill="#fff" opacity=".20" d="M-81 70h48l-64 85v-63ZM-20 70h17l-78 104h-17ZM49 70h42L14 174h-44Z"/>
  <path fill="#616eae" opacity=".8" d="M-128 62H126L109 78H-108Z"/>
  ${series(2, (i) => '<g transform="scale(' + (i ? 1 : -1) + ' 1)"><path d="M55 71H119V176H55Z" fill="#fdf8ed"/><path d="M119 71L132 82V174H119Z" fill="#b0aedb"/><path d="M65 82H111V172H65Z" fill="#798ac5"/>' + series(5, (j) => '<rect x="61" y="' + (94 + j * 16) + '" width="54" height="6" fill="#e7e3ed"/>') + series(4, (j) => '<rect x="' + (65 + j * 13) + '" y="81" width="5" height="94" fill="#fff8e9"/>') + '<path fill="#bebedc" d="M55 76H62V171H55Z"/><path fill="#fff0ce" d="M47 68H55V175H47Z"/></g>')}
  <path d="M-147 57H147L125 73H-125Z" fill="#9c9cc8"/><path d="M-147 53H147V60H-147Z" fill="#fffdf8"/>
  <path d="M-116 49H116V53H-116Z" fill="#e5def2"/>
  <path d="M-67 44H67V69H-67Z" fill="#fff9ef"/><path d="M-75 43H75V47H-75Z" fill="#fff"/>
  <path d="M0 43V14" stroke="#8598c0" stroke-width="1.8"/><path d="M1 15q8-3 14 0t12 0v13q-6 3-12 0T1 28Z" fill="#f57872"/>
  <text text-anchor="middle" x="2" y="62" fill="#616497" font-size="12" font-family="KaiTi,serif" font-weight="bold" letter-spacing="4">电子科技大学</text>
  <path fill="#6578b6" d="M-53 133H53V177H-53Z"/>
  <path d="M-64 126H64L54 143H-54Z" fill="#585e9e"/><rect x="-64" y="126" width="128" height="8" fill="#fff4d9"/>
  ${series(6, (i) => '<rect x="' + (i * 19 - 51) + '" y="135" width="7" height="40" fill="#fff9ee"/>')}
  <path d="M-63 171H63L95 190H-95Z" fill="#f9eee2"/>
  ${series(5, (i) => '<path d="M-' + (63 + i * 6) + ' ' + (174 + i * 3.5) + 'h' + (126 + i * 12) + '" stroke="#c0bcda" stroke-width="1.4"/>')}
 </g></defs>
 <g mask="url(#fade)">
  <circle cx="719" cy="66" r="50" fill="#fff9d6" opacity=".6"/><circle cx="719" cy="66" r="40" fill="#ffdf83"/>
  <g class="clouds">${use('cloud', 273, 37, 0.69)}${use('cloud', 692, 51, 1)}${use('cloud', 429, 12, 0.51)}${use('cloud', 128, 95, 0.46)}</g>
  <path d="M0 176Q105 155 160 123T278 110T397 116T527 110L724 100Q821 62 850 82V198H0" fill="#c9d9fa"/>
  <path d="M0 143Q68 101 155 134T284 145Q338 112 380 130T559 134Q705 93 734 108T850 90V196H0" fill="#b6d4ee"/>
  ${series(32, (i) => '<rect x="' + (i * 24 + 92) + '" y="' + (120 + Math.round(14 * Math.cos(i * 4))) + '" width="' + (14 + ((i * 37) % 27)) + '" height="70" fill="#a1c2e4" opacity=".6"/>')}
  ${grove(60, 800, 39, 0.38, 0.8)}
  <path d="M40 176H850V211H40Z" fill="#83c9c4"/>
  <use href="#hall" x="550"/>
  <path fill="url(#water)" d="M0 195L328 182H850V240H0Z"/>
  <use href="#hall" transform="translate(550 259) scale(1 -.39)" opacity=".29"/>
  <path d="M70 196L281 177H458L506 191H302Z" fill="#a0d6a9"/><path d="M587 191L633 178H850V198Z" fill="#86cda9"/>
  ${grove(145, 209, 13, 0.48, 1.1)}${grove(358, 89, 7, 0.46, 0.77)}${grove(653, 128, 9, 0.47, 0.85)}
  <path d="M170 191L497 188M628 188L850 193" stroke="#fff9df" stroke-width="4"/>
  ${series(32, (i) => '<rect x="' + (230 + ((i * 139) % 600)) + '" y="' + (193 + ((i * 17) % 44)) + '" width="' + (12 + ((i * 67) % 65)) + '" height="' + (1 + (i % 2)) + '" rx="1" fill="#fff" opacity="' + (0.34 + (i % 4) * 0.13) + '"/>')}
  <path d="M0 217Q174 185 295 201T413 231L449 240H0" fill="#93d2bc"/>
  <path d="M0 216Q226 233 287 221T402 240H0" fill="#6dbaba"/>
  ${use('gold', 264, 214, 1.23)}${use('mint', 220, 221, 1.04)}${use('spruce', 309, 221, 0.78)}
  <path d="M850 188Q757 195 692 225L664 240H850" fill="#8bcdaf"/>
  ${use('gold', 764, 209, 1.41)}${use('spruce', 830, 207, 1.76)}${use('lime', 809, 218, 1.04)}${use('mint', 724, 224, 0.8)}
  <path d="M688 240Q711 218 749 220Q776 188 799 210Q817 177 850 198V240" fill="#5eaeb3"/>
  <path d="M786 240Q788 224 809 226Q822 193 850 209V240" fill="#548eac"/>
  ${use('bird', 363, 39, 0.75)}${use('bird', 390, 52, 0.54)}${use('bird', 643, 32, 0.66)}
 </g>
 <path d="M8 125C44 104 93 153 143 116C201 76 142 60 143 97S233 103 261 72" fill="none" stroke="#8b8ae1" stroke-width="1.8" stroke-dasharray="5 6" stroke-linecap="round"/>
 <g class="plane"><path d="M242 52L313 31L276 85L270 65Z" fill="#fff"/><path d="M270 65L313 31L262 61L259 78Z" fill="#9599e9"/><path d="M259 78L270 65L273 72Z" fill="#777fcf"/></g>
</svg>`;

const art = {
  receipt: [
    '#b9afff', '#7867e6', '#5244b8', `
    <g transform="rotate(-12 52 52)">
      <path d="M28 21h54v61l-9-5-9 5-9-5-9 5-9-5-9 5z" fill="#6c55d3"/>
      <path d="M24 17h54v61l-9-5-9 5-9-5-9 5-9-5-9 5z" fill="url(#freceipt)"/>
      <path d="M35 34h30m-30 10h19M35 59h13m9 0h8" stroke="white" stroke-linecap="round" stroke-width="4"/>
    </g>
    <circle cx="74" cy="67" r="14" fill="#ffc363" stroke="#fff2bf" stroke-width="3"/>
    <path d="m69 61 5 6 5-6m-5 6v7m-5-6h10m-10 3h10" stroke="#fff" fill="none" stroke-linecap="round" stroke-width="2.2"/>`,
  ],
  purse: [
    '#8ee8cf', '#2bb298', '#167d73', `
    <g transform="rotate(10 52 52)">
      <rect x="16" y="32" width="70" height="47" rx="9" fill="#249884"/>
      <rect x="19" y="29" width="58" height="35" rx="5" fill="#47bba3" transform="rotate(-15 19 29)"/>
      <rect x="23" y="33" width="58" height="25" rx="5" fill="#ffdc82" transform="rotate(-14 23 33)"/>
      <rect x="14" y="34" width="71" height="42" rx="9" fill="url(#fpurse)"/>
      <path d="M14 60q26-24 71-21v25q0 12-10 12H24q-10 0-10-10z" fill="#fff" opacity=".14"/>
      <rect x="62" y="47" width="28" height="18" rx="7" fill="#e9fff9"/>
      <circle cx="71" cy="56" r="3.5" fill="#4fc5b4"/>
    </g>`,
  ],
  savings: [
    '#ffe598', '#f5ac3f', '#b97715', `
    <g fill="#ed9936" stroke="#ffd573" stroke-width="2">
      <path d="M12 44h45v26c0 14-45 14-45 0z"/>
      <path d="M12 61c0 14 45 14 45 0M12 52c0 14 45 14 45 0" fill="none"/>
      <ellipse cx="34.5" cy="43" rx="22.5" ry="10" fill="#ffecab"/>
    </g>
    <circle cx="65" cy="52" r="26" fill="#df8b29"/>
    <circle cx="62" cy="49" r="25" fill="url(#fsavings)" stroke="#fff2bc" stroke-width="4"/>
    <path d="m52 39 10 12 10-12M62 51v12m-8-12h16m-16 6h16" stroke="white" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  ],
  honors: [
    '#baafff', '#8070ec', '#4839a7', `
    <g transform="rotate(-9 52 51)">
      <path d="M24 40h56v26q-28 24-56 0z" fill="#6551ca"/>
      <path d="M26 43h49v21Q52 80 26 65z" fill="url(#fhonors)"/>
      <path d="M9 42v-5l43-16 43 16v5L52 61Z" fill="#6852c8"/>
      <path d="M9 37 52 16l43 21-43 19Z" fill="url(#fhonors)"/>
      <path d="m52 37 31 13v15" stroke="#ffe49a" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="52" cy="37" r="4" fill="white"/>
      <path d="m83 61-5 14q5 4 10 0z" fill="#ffb441"/><circle cx="83" cy="62" r="3.5" fill="#ffda78"/>
    </g>`,
  ],
  credits: [
    '#96d6ff','#5c95f6','#3262aa',`
    <g transform="rotate(-8 52 51)">
      <rect x="23" y="17" width="58" height="67" rx="9" fill="#5286de"/>
      <rect x="23" y="13" width="55" height="67" rx="9" fill="white"/>
      <rect x="21" y="11" width="55" height="66" rx="9" fill="url(#fcredits)"/>
      <path d="M32 12v64" stroke="#e6f7ff" opacity=".58" stroke-width="3"/>
      <path d="M57 11v21l6-5 6 5V11" fill="#ffdf85"/>
      <path d="M41 42h25M41 51h16" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
    </g>`,
  ],
  courses: [
    '#8fe9d1','#2cb89b','#137d69',`
    <g transform="rotate(9 52 51)">
      <rect x="23" y="16" width="60" height="66" rx="10" fill="#1e9f86"/>
      <rect x="20" y="13" width="60" height="66" rx="10" fill="url(#fcourses)"/>
      <rect x="26" y="19" width="48" height="53" rx="6" fill="white"/>
      <rect x="38" y="9" width="24" height="15" rx="5" fill="#249e87"/>
      <path d="M35 35h29M35 44h15" stroke="#93d8c9" stroke-width="4" stroke-linecap="round"/>
      <circle cx="66" cy="63" r="18" fill="url(#fcourses)"/>
      <path d="m57 63 6 6 11-13" stroke="white" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="none"/>
    </g>`,
  ],
  power: [
    '#d0c7ff',
    '#7b68ee',
    '#5042c3',
    `
  <g transform="rotate(8 54 50)" stroke-linejoin="round">
  <path d="M53 16L23 57L26 62H47L39 88L45 92L83 45L78 39H59L73 12L68 8Z" fill="#6755df" stroke="#6755df" stroke-width="4"/>
  <path d="M45 10L23 57H48L39 87L78 40H55L68 8Z" fill="url(#fpower)" stroke="url(#fpower)" stroke-width="4"/>
  <path d="M25 54L46 12L65 10M57 41L76 41" stroke="white" stroke-opacity=".75" stroke-width="2.3" fill="none"/>
  </g>`,
  ],
  card: [
    '#b5e3ff',
    '#5696ee',
    '#2966ba',
    `
  <g transform="rotate(-15 55 52) skewX(-2)">
  <rect x="16" y="28" height="52" width="78" rx="10" fill="#4479cc"/>
  <rect x="14" y="24" height="52" width="78" rx="10" fill="url(#fcard)" stroke="#e6f3ff" stroke-width="1.5"/>
  <path d="M25 76Q74 27 91 44V65Q91 76 81 76Z" fill="white" opacity=".2"/>
  <rect x="24" y="36" width="15" height="12" rx="3" fill="#fff4d6"/>
  <path d="M26 62h19m5 0h6" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
  <path d="M71 37q4 4 0 8M75 34q7 7 0 14M79 32q9 9 0 18" stroke="#fff" fill="none" stroke-width="2.3" stroke-linecap="round"/>
  </g>`,
  ],
  exam: [
    '#ffe08e',
    '#f6ab42',
    '#ad6800',
    `
  <g transform="rotate(11 52 50)">
  <rect x="21" y="24" width="66" height="61" rx="12" fill="#e69738"/>
  <rect x="17" y="19" width="66" height="62" rx="11" fill="url(#fexam)"/>
  <path d="M17 40H83V70Q83 81 72 81H28Q17 81 17 70Z" fill="#fffefa"/>
  <path d="M33 15v11M67 15v11" stroke="#b67222" stroke-width="7" stroke-linecap="round"/>
  <path d="M33 14v10M67 14v10" stroke="#fff4d6" stroke-width="6" stroke-linecap="round"/>
  <path d="M36 59L46 68L64 51" stroke="#f3a634" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`,
  ],
  mail: [
    '#8fead0',
    '#34b798',
    '#137d69',
    `
  <g transform="rotate(-10 52 50)">
  <path d="M15 40L44 16Q53 10 62 16L91 40V72Q91 82 80 82H25Q15 82 15 72Z" fill="#239e85"/>
  <rect x="24" y="21" width="56" height="51" rx="6" fill="#fff"/>
  <path d="M34 32h34M34 42h19" stroke="#ace4da" stroke-width="4" stroke-linecap="round"/>
  <path d="M12 37L52 60L88 37V70Q88 79 79 79H21Q12 79 12 70Z" fill="url(#fmail)"/>
  <path d="M15 76L46 55Q50 52 55 55L85 76Q84 79 78 79H23Q18 79 15 76" fill="#9eead0" opacity=".88"/>
  </g>`,
  ],
};
const tiles = Object.fromEntries(
  Object.entries(art).map(([key, [a, b, c, p]]) => [
    key,
    `
 <svg viewBox="0 0 104 104" class="tile-art" aria-hidden="true">
  <defs><linearGradient id="f${key}" x1=".1" y1=".05" x2=".7" y2=".9"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
  <ellipse cx="53" cy="91" rx="31" ry="4" fill="${c}" opacity=".12"/>
  <path d="M12 19l2 6 6 2-6 2-2 6-2-6-6-2 6-2ZM88 9l1.5 4.5L94 15l-4.5 1.5L88 21l-1.5-4.5L82 15l4.5-1.5Z" fill="${b}" opacity=".8"/>
  <circle cx="94" cy="73" r="3" fill="${a}"/>${p}</svg>`,
  ])
);

// Keep templates local to the document so the exported page works without a server.
export const dashboardTemplates = [
  `<template id="agendaArt">
    <svg viewBox="0 0 300 158" aria-hidden="true" class="agenda-art">
      <defs>
        <linearGradient id="agendaCover" x1="0" x2=".85" y1="0" y2="1">
          <stop stop-color="#a69aff"/><stop offset="1" stop-color="#6455db"/>
        </linearGradient>
        <linearGradient id="agendaPaper" x1="0" x2=".2" y1="0" y2="1">
          <stop stop-color="#fff"/><stop offset="1" stop-color="#e6eaff"/>
        </linearGradient>
      </defs>
      <circle cx="192" cy="65" r="40" fill="#ffe398" opacity=".92"/>
      <path d="M35 116C55 38 99 32 152 62S238 72 264 116Z" fill="#a1d6fa" opacity=".35"/>
      <path d="M19 87q2-7 10-7q3-16 21-9q12-2 15 10q12-1 14 6zm171-36q3-9 15-7q9-18 25-3q10-3 16 10z" fill="var(--surface)" opacity=".95"/>
      <ellipse cx="150" cy="137" rx="90" ry="6" fill="#9689ee" opacity=".2"/>
      <path d="M207 123q17-56 38-42t-38 42M210 128q46-30 48-10t-48 10" fill="#89dcc1"/>
      <path d="M99 127Q71 73 60 94t39 33" fill="#76cbbd"/>
      <g transform="rotate(-7 147 88)">
        <rect x="98" y="49" width="106" height="86" rx="15" fill="#877bdd"/>
        <rect x="93" y="44" width="106" height="86" rx="14" fill="url(#agendaPaper)"/>
        <path d="M93 71V58q0-14 14-14h78q14 0 14 14v13Z" fill="url(#agendaCover)"/>
        <path d="M116 39v15m59-15v15" stroke="#675dbb" stroke-width="10" stroke-linecap="round"/>
        <path d="M115 37v14m59-14v14" stroke="#dedcff" stroke-width="7" stroke-linecap="round"/>
        <path d="M116 89h.1m19 0h.1m19 0h.1m19 0h.1M116 108h.1m19 0h.1m19 0h.1" stroke="#c2baf8" stroke-width="10" stroke-linecap="round"/>
      </g>
      <circle cx="196" cy="115" r="24" fill="#39bea0" stroke="var(--surface)" stroke-width="4"/>
      <path d="m186 115 7 7 13-15" stroke="#fff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="none"/>
      <path d="M20 47Q50 60 66 38Q77 19 60 21T76 35L100 21" fill="none" stroke="#9e92f8" stroke-dasharray="3 5" stroke-linecap="round" stroke-width="2"/>
      <g class="agenda-plane"><path d="M89 17 132 6 104 34l-1-11z" fill="#a79ff8"/><path d="M103 23 132 6l-20 17-8 11z" fill="#6252cf"/><path d="m109 24 23-18-10 25z" fill="#8476eb"/></g>
      <path d="m244 59 3 8 8 3-8 3-3 8-3-8-8-3 8-3ZM42 100l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#f7bb5f"/>
    </svg>
  </template>`,
  `<template id="degreeArt">
    <svg viewBox="0 0 270 144" aria-hidden="true" class="degree-art">
      <defs>
        <linearGradient id="degCover" x2=".9" y2=".4">
          <stop stop-color="#aa9bfd"/><stop offset="1" stop-color="#6653d6"/>
        </linearGradient>
        <linearGradient id="degCoverEdge" x2="1" y2=".2">
          <stop stop-color="#5947be"/><stop offset="1" stop-color="#8875ee"/>
        </linearGradient>
        <linearGradient id="degSea" x2=".2" y2="1">
          <stop stop-color="#7cdcc3"/><stop offset="1" stop-color="#1ca889"/>
        </linearGradient>
        <linearGradient id="degSky" x2=".3" y2="1">
          <stop stop-color="#99d6ff"/><stop offset="1" stop-color="#5590e6"/>
        </linearGradient>
        <linearGradient id="degSheet" x2=".1" y2="1">
          <stop stop-color="#d2dbf8"/><stop offset=".6" stop-color="white"/><stop offset="1" stop-color="#edf3ff"/>
        </linearGradient>
      </defs>
      <ellipse cx="145" cy="128" rx="91" ry="9" fill="#446abf" opacity=".11"/>
      <path d="M37 104q-29-18-9-38t57-6q67 36 123-8q28-21 44-3t-4 28" fill="none" stroke="#7998e6" stroke-width="1.5" stroke-dasharray="4 6" opacity=".65"/>
      <g fill="url(#degSea)">
        <path d="M82 122Q32 92 43 83Q59 71 82 122M68 121Q24 92 23 109T68 121"/>
        <path d="M195 121Q202 68 223 65T195 121M206 119Q241 72 249 91T206 119"/>
      </g>
      <path d="M188 44q12-18 35-19m-6 80 19-10m-28 5 10-19M70 113 52 93" fill="none" stroke="#fff" opacity=".65" stroke-width="2"/>
      <g transform="rotate(-3 137 96)">
        <rect x="73" y="100" width="136" height="27" rx="9" fill="url(#degSky)"/>
        <path d="M204 105H103a8 8 0 0 0 0 17h101q-6-7 0-17" fill="url(#degSheet)"/>
        <path d="M171 112h13v21l-7-5-6 5z" fill="#ffb545"/>
        <rect x="86" y="80" width="113" height="22" rx="7" fill="url(#degSea)"/>
        <path d="M91 84h72a7 7 0 0 1 0 14H91q5-6 0-14" fill="url(#degSheet)"/>
        <path d="M178 86v10m6-10v10" stroke="#a7fae0" stroke-width="2.5"/>
      </g>
      <g class="degree-cap">
        <path d="M94 38v27q44 27 91-1V38" fill="url(#degCoverEdge)"/>
        <path d="m61 37 76-25 82 18v6l-77 30-81-23Z" fill="#5345b9"/>
        <path d="m61 37 76-29 82 22-77 29Z" fill="url(#degCover)"/>
        <path d="m69 35 68-25 75 20" fill="none" stroke="#c0bafa" stroke-width="2"/>
        <path d="m139 32 52 9 1 27" fill="none" stroke="#ffce5b" stroke-width="3" stroke-linecap="round"/>
        <ellipse cx="139" cy="32" rx="7" ry="4" fill="#ffe28b"/>
        <circle cx="192" cy="63" r="4" fill="#f09c38"/>
        <path d="M192 65q-6 3-5 18l11-1q-1-13-6-17" fill="#ffbd45"/>
      </g>
      <path d="m53 34 3 8 8 3-8 3-3 8-3-8-8-3 8-3Zm174 5 4 10 9 3-9 4-4 9-3-9-10-4 10-3Z" fill="#ffbe47"/>
      <path d="m79 9 2 6 6 2-6 2-2 6-2-6-6-2 6-2Zm151 104 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#9184ef"/>
    </svg>
  </template>`,
  ...Object.entries(tiles).map(([key, svg]) => '<template id="art-' + key + '">' + svg + '</template>'),
  ...(Object.keys(strokes) as Array<keyof typeof strokes>).map(
    (key) => '<template id="icon-' + key + '">' + icon(key) + '</template>'
  ),
].join('\n');
