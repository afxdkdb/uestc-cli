// The learning area is shared by desktop, mobile and the live browser console.
export const learningStyle = String.raw`
#view-search {container:learn / inline-size}
#view-search .learn-nav {
  display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;padding:7px;
  background:var(--surface);border:1px solid var(--border);border-radius:20px;box-shadow:var(--shadow)
}
#view-search .learn-nav button {
  display:flex;justify-content:center;align-items:center;gap:10px;min-width:0;min-height:68px;padding:8px 3px;
  text-align:left;font-size:15px;font-weight:650;color:var(--text);border-radius:14px;
  background:none;box-shadow:none;line-height:1.45
}
.learn-nav small {display:block;color:var(--sub);font-weight:450;font-size:12px;margin-top:2px}
.learn-nav .ic {width:39px;height:39px;padding:9px;flex-shrink:0;border-radius:13px;color:var(--ink);background:var(--wash)}
#view-search .learn-nav button[aria-pressed=true] {color:var(--accent-text)}
#view-search .learn-nav .leaf-thumb,#view-search .learn-nav:not(.has-leaf) [aria-pressed=true] {
  background:var(--accent-soft);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 15%,transparent);border-radius:14px
}
#view-search .learn-nav button[aria-pressed=true] .ic {background:var(--action);color:white;box-shadow:0 4px 12px #6556d535}
:where(.learn-nav button,.learn-panel) {--wash:var(--accent-soft);--ink:var(--accent-text)}
[aria-controls=learn-faculty],#learn-faculty {--wash:var(--mint);--ink:var(--ok)}
[aria-controls=learn-classes],#learn-classes {--wash:var(--sky);--ink:var(--sky-ink)}
[aria-controls=learn-portal],#learn-portal {--wash:var(--sun);--ink:var(--warn)}
[aria-controls=learn-seats],#learn-seats {--wash:var(--cyan);--ink:var(--cyan-ink)}
[aria-controls=learn-software],#learn-software {--wash:var(--rose);--ink:var(--danger)}
#view-search > .learn-panel {
  --pad:clamp(17px,3.2cqi,36px);display:block;padding:0;margin-top:16px;scroll-margin-top:calc(var(--bar) + 16px)
}
.learn-head {
  position:relative;padding:var(--pad);border-radius:inherit;
  background:linear-gradient(112deg,var(--surface) 10%,color-mix(in srgb,var(--wash) 62%,var(--surface)))
}
#learn-catalog .learn-head {padding-right:32%;background:linear-gradient(116deg,var(--surface) 9%,var(--accent-soft) 77%,var(--sky))}
.shelf-art,.learn-head > .ic {position:absolute;right:3%;top:0;width:26%;height:100%;max-width:308px;pointer-events:none}
.learn-head > .ic {right:6%;width:14%;color:var(--ink);opacity:.2;transform:rotate(-12deg);stroke-width:1.25}
.learn-head h2 {font-size:clamp(21px,2.2cqi,26px);font-weight:700;line-height:1.4}
.learn-head .section-head {justify-content:flex-start;gap:13px;margin:0;min-height:0}
#libLoanBadge:not(:empty) {color:var(--accent-text);background:var(--accent-soft);font-weight:600;font-size:13px;padding:4px 10px;border-radius:20px}
.learn-head .search-bar {margin:0}
#learn-faculty .search-bar {max-width:74%}
.learn-head .search-bar label,.learn-head p {margin:6px 0 0;font-size:14px;color:var(--sub);line-height:1.6}
.learn-head .search-bar > div,.learn-search {margin-top:20px;display:flex;gap:10px;align-items:center}
.learn-field {display:flex;align-items:center;position:relative;min-width:0;flex:1}
.learn-field .ic {position:absolute;width:19px;height:19px;left:14px;color:var(--muted);pointer-events:none}
#view-search .learn-head input {
  color:var(--text);background:var(--surface);height:48px;min-width:0;width:100%;
  border:1px solid var(--border);border-radius:14px;padding:0 12px 0 42px;box-shadow:0 3px 10px #29285908
}
#view-search .learn-head input:focus {
  outline:none;border-color:var(--accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 13%,transparent)
}
#view-search .learn-head .btn {min-height:48px;border-radius:14px;padding:0 24px;flex-shrink:0;font-size:15px}
#view-search .learn-head .is-cancel {background:var(--danger-soft);color:var(--danger);box-shadow:none}
.learn-examples {display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-top:12px;color:var(--sub);font-size:13px}
.learn-examples button {
  background:var(--surface);border:1px solid var(--border);padding:6px 13px;border-radius:20px;color:var(--ink);font-weight:550
}
:is(#learn-seats,#learn-software) .learn-head {display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px}
.learn-panel :is(.desk-body,#libResults,#teacherResults):not(:empty),.topic-shelf {padding:24px var(--pad) var(--pad)}
#learn-catalog .drawer {margin:16px var(--pad) 0;scroll-margin-top:calc(var(--bar) + 14px)}
.learn-panel .row {gap:12px}
.learn-panel .row .btn {flex-shrink:0;color:var(--accent-text);background:var(--accent-soft)}
#view-search .learn-panel .row-title {overflow-wrap:anywhere;white-space:normal}
#teacherResults:not(:empty) {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));align-items:start;gap:12px}
#teacherResults .row {border:1px solid var(--border);border-radius:14px;padding:16px}
.learn-panel .desk-body {gap:14px}
.learn-panel :is(.desk-body,#libResults,#teacherResults):empty {display:none}
.topic-shelf h3 {font-size:16px;margin:0 0 15px}
.topic-shelf > div {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.topic-shelf button {
  display:flex;align-items:center;gap:14px;min-width:0;border-radius:16px;background:var(--soft);
  padding:18px 16px;color:var(--text);font-size:16px;font-weight:650
}
.topic-shelf i {
  position:relative;display:grid;place-items:center;flex:none;width:39px;height:48px;padding-left:4px;
  background:linear-gradient(140deg,color-mix(in srgb,var(--ink) 50%,white),var(--ink));color:white;
  box-shadow:inset 3px 0 0 #1413521a,0 5px 9px color-mix(in srgb,var(--ink) 19%,transparent);
  border-radius:5px 7px 7px 5px;transform:rotate(-9deg);font:bold 16px Georgia,serif
}
.topic-shelf i::after {content:'';position:absolute;inset:0 auto 0 6px;width:1px;background:#ffffff77}
.topic-shelf i::before {content:'';position:absolute;inset:auto 1px 2px 4px;height:3px;background:white;border-radius:4px 0 0 4px}
.topic-shelf .ic {margin-left:auto;width:18px;height:18px;color:var(--ink)}

/* Course cards keep rooms separate from time slots, including when expanded. */
.learn-course-list,.learn-panel .desk-list {
  display:grid;gap:14px;align-items:start;grid-template-columns:repeat(2,minmax(0,1fr))
}
.learn-course,.learn-panel .desk-item {
  background:var(--surface);border:1px solid var(--border);border-radius:16px;min-width:0;padding:18px
}
.learn-course-title,.learn-pages,.learn-fact {display:flex;align-items:center;gap:10px}
.learn-course-title {justify-content:space-between;align-items:flex-start}
.learn-course-title h3 {margin:0;font-size:17px;line-height:1.5}
.learn-course-title .desk-badge {background:var(--sky);color:var(--sky-ink);max-width:45%;flex-shrink:0}
.learn-byline {font-size:13px;color:var(--sub);padding:6px 0 12px;border-bottom:1px solid var(--border)}
.learn-fact {margin-top:10px;align-items:baseline;line-height:1.6;font-variant-numeric:tabular-nums}
.learn-fact b {
  color:var(--accent-text);background:var(--accent-soft);padding:2px 7px;font-weight:550;font-size:12px;
  border-radius:7px;flex:none
}
.learn-fact + .learn-fact b {color:var(--ok);background:var(--mint)}
.learn-course details {margin:6px 0 -6px 48px;color:var(--sub);line-height:1.9;overflow-wrap:anywhere}
.learn-course summary {width:fit-content;cursor:pointer;color:var(--accent-text);padding:5px 0;font-size:13px}
.learn-pages {flex-wrap:wrap;gap:8px;color:var(--sub);font-variant-numeric:tabular-nums}
.learn-pages strong {margin-right:auto;color:var(--text);font-size:16px}
.learn-pager {display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;color:var(--sub)}
#view-search .learn-pager .btn {width:auto;min-height:38px;padding:7px 12px;font-size:13px;flex:none}
#view-search .learn-pager .btn:enabled {background:var(--accent-soft);color:var(--accent-text)}
.learn-panel .desk-list {grid-template-columns:repeat(auto-fill,minmax(min(270px,100%),1fr));align-items:stretch}
.learn-panel .desk-item {
  position:relative;align-content:center;grid-template-columns:auto minmax(0,1fr);gap:8px 12px;min-height:80px
}
.learn-panel .desk-item > .ic {
  width:36px;height:36px;padding:8px;border-radius:12px;background:var(--accent-soft);color:var(--accent-text);align-self:center
}
.learn-panel .desk-item:nth-child(4n+2) > .ic {background:var(--sky);color:var(--sky-ink)}
.learn-panel .desk-item:nth-child(4n+3) > .ic {background:var(--mint);color:var(--ok)}
.learn-panel .desk-item:nth-child(4n) > .ic {background:var(--sun);color:var(--warn)}
.learn-panel .desk-item:not(.learn-linked) > .ic {background:var(--surface-alt);color:var(--sub)}
.learn-panel .desk-item > .muted {grid-column:1/-1}
.learn-panel .desk-item-top {min-width:0;align-content:center}
.learn-panel .desk-item-title {font-size:16px;color:var(--text)}
.learn-panel .muted {color:var(--sub);overflow-wrap:anywhere}
.learn-panel .desk-error {color:var(--danger)}
.learn-panel .desk-item a {text-decoration:none;word-break:normal;overflow-wrap:anywhere}
.learn-panel .desk-item a:first-child {color:var(--accent-text)}
.learn-linked .desk-item-top {padding-right:22px}
.learn-linked .desk-item-top::after {
  content:'↗';position:absolute;right:16px;top:14px;color:var(--accent-text);font-size:19px;pointer-events:none
}
.learn-linked a:first-child::before {content:'';position:absolute;inset:0;border-radius:16px}
.learn-panel .desk-item a:not(:first-child) {
  position:relative;color:var(--sky-ink);background:var(--sky);border-radius:9px;padding:5px 10px;font-size:13px
}
.learn-panel .learn-heat {flex-basis:100%;font-size:12px}
#learn-seats .desk-kpi-row {gap:12px;grid-template-columns:repeat(3,minmax(0,1fr))}
#learn-seats .desk-kpi {background:var(--mint);border-radius:15px;padding:16px;border:0;gap:6px}
#learn-seats .desk-kpi:nth-child(2) {background:var(--sky)}
#learn-seats .desk-kpi:nth-child(3) {background:var(--accent-soft)}
#learn-seats .desk-kpi-val {font-size:clamp(21px,2.5cqi,30px);font-variant-numeric:tabular-nums}
#learn-seats .desk-kpi-label {color:var(--sub)}
#learn-seats .desk-progress {width:100%;margin:0}
#learn-seats .desk-details {padding:0 15px;background:var(--surface)}
#learn-seats .desk-details summary {padding-block:14px}
#learn-seats .desk-sublist {padding:10px 0 14px;gap:8px}
#learn-seats .desk-sublist .desk-details {background:var(--surface-alt);border-color:transparent}
#learn-seats .desk-tag {color:var(--sky-ink);background:var(--sky);padding:6px 11px}
#learn-seats .desk-body > .desk-row {margin-top:6px;border:0;font-weight:650}
#learn-seats .desk-body > .desk-row .desk-key {font-size:16px;color:var(--text)}

@container learn (max-width:1050px) {
  #view-search .learn-nav button {gap:6px;min-height:54px;font-size:14px}
  .learn-nav .ic {width:32px;height:32px;padding:7px;border-radius:10px}
  .learn-nav small {display:none}
  .topic-shelf button {font-size:14px;gap:10px;padding:14px 12px}
  .topic-shelf i {width:32px;height:42px}
}
@container learn (max-width:780px) {
  #view-search .learn-nav {grid-template-columns:repeat(3,minmax(0,1fr));padding:5px;gap:3px}
  #view-search .learn-nav button {min-height:47px;padding:5px 1px}
  .topic-shelf > div {grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
  .learn-course-list {grid-template-columns:1fr}
  .learn-head .search-bar > div,.learn-search {margin-top:16px;gap:8px}
  #view-search .learn-head .btn {padding-inline:17px}
  #view-search .learn-panel {margin-top:12px}
  #learn-catalog .learn-head {padding-right:var(--pad)}
  #learn-catalog .search-bar label {max-width:70%}
  .shelf-art {height:85px;width:26%;right:3%;top:3px}
  #learn-faculty .search-bar {max-width:none}
  #learn-faculty .learn-head > .ic {display:none}
}
@container learn (max-width:550px) {
  #view-search .learn-nav button {flex-direction:column;gap:4px;font-size:13px;padding-block:8px}
  #view-search .learn-panel {--pad:16px}
  .learn-head .search-bar label,.learn-head p {font-size:13px;margin-top:7px}
  .learn-head .section-head {gap:7px}
  #libLoanBadge:not(:empty) {font-size:12px;padding:3px 7px}
  #learn-catalog .search-bar label {max-width:68%}
  .shelf-art {height:95px;width:30%;top:7px;right:2%}
  .learn-panel :is(.desk-body,#libResults,#teacherResults):not(:empty),.topic-shelf {padding:16px}
  .learn-search {flex-wrap:wrap}
  #learn-classes .learn-field {flex-basis:100%}
  #learn-classes .btn,:is(#learn-seats,#learn-software) .learn-head .btn {width:100%}
  .learn-examples {gap:6px}
  .learn-examples button {font-size:12px;padding:7px 10px}
  #view-search .learn-head input {height:44px;padding-left:35px}
  .learn-field .ic {left:10px}
  #view-search .learn-head .btn {min-height:44px;font-size:14px;padding-inline:15px}
  .learn-pages {gap:10px}
  .learn-pages strong {font-size:14px}
  .learn-pages .learn-pager {margin-inline:auto}
  .topic-shelf .ic {display:none}
  .topic-shelf button {padding:13px 9px;gap:9px;font-size:13px}
  .topic-shelf i {width:28px;height:36px;font-size:13px}
  .learn-course,.learn-panel .desk-item {padding:14px}
  #learn-seats .desk-kpi-row {gap:6px}
  #learn-seats .desk-kpi {padding:12px 4px;text-align:center}
  #learn-seats .desk-kpi-label {font-size:12px}
  #learn-seats .desk-details {padding-inline:10px}
  #learn-seats .desk-details summary {gap:5px;justify-content:space-between}
  #learn-seats .desk-summary-title {flex:1;min-width:68px}
  #learn-seats .desk-summary-meta {order:1;width:100%;margin-left:17px}
  #learn-seats .desk-body > .desk-row {flex-direction:row}
}
@container learn (max-width:340px) {
  #view-search .learn-panel {--pad:13px}
  #learn-catalog .search-bar label {max-width:none}
  .shelf-art {height:44px;width:70px;right:8px;top:3px}
  #view-search .learn-head .btn {padding-inline:11px}
  .learn-panel .row {align-items:flex-start;flex-direction:column}
  .topic-shelf button {padding-inline:5px;gap:6px}
  .learn-examples button {padding-inline:7px}
}
@media(prefers-reduced-motion:no-preference) {
  .learn-panel:not([hidden]) {animation:campus-enter .28s var(--ease-out) backwards}
  .learn-panel :is(.learn-course-list,.desk-list,.topic-shelf>div,#libResults,#teacherResults)>:nth-child(-n+4),
  .learn-panel details[open] > :not(summary) {animation:campus-enter .3s var(--ease-out) backwards}
  .learn-panel :is(.learn-course-list,.desk-list,.topic-shelf>div)>:nth-child(2) {animation-delay:40ms}
  .learn-panel :is(.learn-course-list,.desk-list,.topic-shelf>div)>:nth-child(3) {animation-delay:75ms}
  .learn-panel :is(.learn-course-list,.desk-list,.topic-shelf>div)>:nth-child(4) {animation-delay:110ms}
  .learn-nav .ic,.topic-shelf i,.topic-shelf .ic,.shelf-lens,.learn-linked,.learn-linked .desk-item-top::after {
    transition:transform .32s var(--ease-spring),background .22s,color .22s,border-color .22s,box-shadow .22s
  }
  .learn-head:focus-within .shelf-lens {transform:translate(-11px,-7px)}
  @media (hover:hover) {
    #view-search .learn-nav button:hover {color:var(--accent-text)}
    .learn-nav button:hover .ic {transform:translateY(-2px)}
    .topic-shelf button:hover i {transform:translateY(-3px) rotate(-2deg)}
    .topic-shelf button:hover .ic {transform:translateX(3px)}
    .learn-linked:hover {transform:translateY(-2px);box-shadow:var(--shadow);border-color:var(--accent)}
    .learn-linked:hover .desk-item-top::after {transform:translate(2px,-2px)}
  }
}
`;
