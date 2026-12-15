// Only compile-time artwork enters HTML. Runtime campus data uses textContent.
const paths = {
  today: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  schedule: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M8 14h2m4 0h2M8 17h2',
  power: 'M14 2 4 14h7l-1 8 10-13h-7z',
  search: 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
  inbox: 'M2 5h20v14H2zM2 6l10 8L22 6',
  bus: 'M5 19V6q0-3 7-3t7 3v13zM5 12h14M8 16h1m6 0h1M7 19v2m10-2v2M3 8v3m18-3v3',
  notice: 'M3 9v6h5l12 5V4L8 9zM8 9v6l2 6H7l-2-6',
  exam: 'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h4',
  moon: 'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z',
  bell: 'M4 17q2-2 2-8a6 6 0 0 1 12 0q0 6 2 8zM10 20q2 2 4 0',
  cap: 'M2 9l10-5 10 5-10 5zM6 12v5q6 4 12 0v-5M22 9v7',
  sync: 'M6 17a5 5 0 0 1 0-10 7 7 0 0 1 13 3 4 4 0 0 1-1 7M12 21V11m-4 4 4-4 4 4',
  refresh: 'M20 10a8 8 0 1 0-1 7M20 4v6h-6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
};

export function icon(name: keyof typeof paths) {
  return `<svg aria-hidden="true" class="icon ${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}

export const campus = `<svg class="campus" aria-hidden="true" viewBox="0 0 720 200" preserveAspectRatio="xMaxYMax slice">
<defs>
  <linearGradient id="lake" x2="0" y2="1"><stop stop-color="#89c8df"/><stop offset="1" stop-color="#ceecfa"/></linearGradient>
  <pattern id="windows" width="14" height="15" patternUnits="userSpaceOnUse"><rect width="9" height="11" fill="#899cc6"/><path d="M0 1h9" stroke="#697ead"/></pattern>
  <g id="tree"><path fill="currentColor" d="M0 0C-35 0-13-57 0-59S34 0 0 0"/><path d="M0 9v-46m0 19-9-10M0-11l10-11" stroke="#436886" fill="none" stroke-width="2"/></g>
  <g id="wing"><path d="M0 0h155v80H0z" fill="#fff4df"/><path d="M5 6h148v66H5z" fill="url(#windows)"/><path d="M0 0h155" stroke="white" stroke-width="7"/></g>
  <g id="hall">
    <use href="#wing" transform="translate(260 87) skewY(-8)"/>
    <use href="#wing" transform="translate(698 87) scale(-1 1) skewY(-8)"/>
    <path fill="#fffaec" d="M370 48h220v107H370z"/>
    <path fill="url(#windows)" d="M380 60h200v88H380z"/>
    <path d="M358 45h244l-14 10H372z" fill="#9698c1"/>
    <path d="M352 44h256" stroke="#fff" stroke-width="5"/>
    <path fill="#fffaf1" d="M421 36h118v119H421z"/>
    <text x="480" y="49" font-size="10" font-weight="bold" text-anchor="middle" letter-spacing="3" fill="#53648a">电子科技大学</text>
    <path fill="#8199cf" d="M429 56h102v45H429z"/>
    <path fill="#455986" d="M424 111h112v36H424z"/>
    ${Array.from({length: 8}, (_,i) => `<path d="M${431+i*14} 56v45" stroke="#c4ddff"/><path d="M${431+i*14} 111v36" stroke="#fff6e9" stroke-width="6"/>`).join('')}
    <path d="M414 105h132l-9 7H422zM416 147h128l8 8H408z" fill="#a4abc9"/>
  </g>
</defs>
<circle cx="621" cy="53" r="36" fill="#fff3be"/><circle cx="621" cy="53" r="30" fill="#ffda78"/>
<path fill="#fff" opacity=".8" d="M590 64q8-10 19-8 13-25 33-6 20-2 23 14zM238 42q12-13 26-8 14-24 34-3 19-3 27 11zM398 21q19-17 35-4l16 4z"/>
<path d="M40 157Q173 69 250 97T470 118L720 58V180H40" fill="#b3dcdc"/>
<path d="M480 36V10" stroke="#7384ac" stroke-width="2"/><path d="M481 10q12-4 22 2v11q-10-6-22-2" fill="#f47972"/>
<use href="#hall"/>
<path fill="url(#lake)" d="M0 155h720v45H0z"/>
<use href="#hall" transform="translate(0 235) scale(1 -.51)" opacity=".28"/>
<path d="M0 156h720M277 171h107m39 10h83m-205 8h104m115-24h80" stroke="#fff" stroke-width="2" opacity=".7"/>
<path d="M0 151Q224 132 397 155L0 200M720 142l-153 14 153 43" fill="#80c9ab"/>
${[94,137,171,199,223,249,278,317,347,369,392,570,595,619,648,680,717].map((x,i) =>
  `<use href="#tree" color="${['#71b8a4','#a0d8a5','#ffdc83','#65b4b6'][i%4]}" transform="translate(${x} ${148+i%3*4}) scale(${.42+(i*7%5)*.105+(x>640?.55:0)})"/>`).join('')}
<path d="M0 175q140-35 282 25H0M580 200q80-40 140-36v36" fill="#629fb0"/>
<path d="M80 111c35-31 115 30 132-27 10-41-59 31 17 6q35-9 64-36" fill="none" stroke="#8487bb" stroke-width="1.6" stroke-dasharray="5 5"/>
<path fill="white" d="M265 44l54-18-36 37 1-14z"/><path fill="#858bd2" d="M284 49l35-23-29 26-7 11z"/>
<path d="M354 30q5 0 7 5 2-5 7-6m-3 14 5 3 5-4m201-16 5 3 6-5" fill="none" stroke="#7586ac" stroke-width="2"/>
</svg>`;

export const badges = [
  '<path d="M38 6h23L43 32h22L24 75l10-32H14z"/>',
  '<rect x="10" y="19" width="60" height="43" rx="8"/><path d="M18 43h12v-9H18z" fill="#ffe899"/><path d="M19 54h22m9-24q6 6 0 12m5-16q10 10 0 20" fill="none" stroke="white" stroke-width="3"/>',
  '<rect x="13" y="16" width="54" height="50" rx="8"/><path fill="#fffdf3" d="M15 33h50v26q0 5-6 5H21q-6 0-6-5z"/><path d="M30 47l7 6 13-12M26 11v11m28-11v11" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
  '<path d="M9 32 40 8l31 24v33H9z"/><rect x="17" y="21" width="46" height="35" fill="white" rx="4"/><path d="M25 30h30m-30 7h19" stroke="#a8dfcd" stroke-width="3"/><path d="M9 32l31 19 31-19v33H9z"/><path d="M9 65l31-20 31 20" fill="#fff" opacity=".28"/>',
].map((shape,i) => `<svg aria-hidden="true" viewBox="0 0 80 80">
  <linearGradient id="badge${i}" x2=".4" y2="1"><stop stop-color="white" stop-opacity=".55"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
  <path fill="currentColor" d="M7 9l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM69 5l2 4 4 2-4 2-2 4-2-4-4-2 4-2z"/>
  <g transform="rotate(${[9,-16,12,-12][i]} 40 40)"><g fill="currentColor">${shape}</g><g fill="url(#badge${i})">${shape}</g></g>
</svg>`);
