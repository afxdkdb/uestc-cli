// The section switch uses the same motion controller as the message and learning pages.
export const planStyle = String.raw`
#view-plan {container:planning / inline-size}
.service-paints {position:absolute;pointer-events:none}
#view-plan .plan-nav {
  display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin:0;padding:6px;
  background:var(--surface);border-radius:18px;box-shadow:var(--shadow);border:1px solid var(--border)
}
#view-plan .plan-nav button {
  display:flex;align-items:center;justify-content:center;min-height:50px;gap:10px;padding:7px 4px;
  font-size:16px;font-weight:650;background:none;box-shadow:none;color:var(--sub);border-radius:13px
}
.plan-nav .ic {width:21px;height:21px}
#view-plan .plan-nav [aria-pressed=true] {color:var(--accent-text)}
#view-plan .plan-nav .leaf-thumb,#view-plan .plan-nav:not(.has-leaf) button[aria-pressed=true] {
  background:var(--accent-soft);border-radius:13px;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 16%,transparent)
}
#view-plan > .card {margin-top:16px}
#view-plan .service-panel {
  --pad:clamp(16px,3cqi,34px);--wash:var(--accent-soft);--fade:var(--sky);padding:0;overflow-wrap:anywhere
}
#view-plan #plan-flows {--wash:var(--sun);--fade:var(--mint)}
#view-plan #plan-official {--wash:var(--sky);--fade:var(--mint)}
.service-cover {
  position:relative;padding:24px var(--pad);border-radius:inherit;
  background:linear-gradient(110deg,var(--surface),var(--wash) 67%,var(--fade));isolation:isolate
}
.service-cover > div {max-width:69%}
.service-cover h2 {font-size:clamp(21px,2.2cqi,26px);font-weight:700}
.service-cover p {font-size:14px;line-height:1.65;color:var(--sub);margin:5px 0 17px}
.service-cover .btn {min-height:42px;gap:8px;padding-inline:18px;font-size:14px}
.service-art {position:absolute;right:5%;top:2%;height:96%;width:26%;max-width:275px;pointer-events:none;z-index:-1}
.service-status:not(:empty),.mooc-warning:not(:empty) {
  font-size:14px;border-radius:12px;padding:13px 16px;color:var(--accent-text);background:var(--accent-soft);
  margin:16px var(--pad)
}
.service-status.has-error,.mooc-warning:not(:empty) {background:var(--sun);color:var(--warn)}
.mooc-warning:not(:empty) {margin:10px 0}
.service-results:not(:empty) {padding:22px var(--pad) var(--pad)}
.service-empty {display:flex;align-items:center;justify-content:center;gap:9px;min-height:88px;
  padding:16px;background:var(--surface-alt);border-radius:15px;color:var(--sub);font-size:14px}
.service-empty .ic {width:19px;height:19px;flex:none;color:var(--accent-text)}
.service-results h3 {margin:0;line-height:1.55;font-size:16px;color:var(--text)}
.service-results .btn {min-height:38px;font-size:14px;padding:8px 14px}
.mooc-toolbar,.flow-bar,.official-nav,.official-notes h3 {
  display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:0 0 18px
}
.mooc-toolbar {justify-content:space-between;scroll-margin-top:calc(var(--bar) + 16px)}
#plan-mooc .mooc-tabs {border-radius:14px;gap:4px}
#plan-mooc .mooc-tabs button {display:flex;align-items:center;justify-content:center;gap:8px;min-height:38px;font-size:14px;font-weight:600}
.mooc-tabs button span {padding:2px 7px;border-radius:8px;font-size:12px;font-variant-numeric:tabular-nums;background:var(--accent-soft);color:var(--accent-text)}
.mooc-tabs button:last-child span {background:var(--sun);color:var(--warn)}
.mooc-query {
  display:flex;align-items:center;gap:9px;min-height:44px;width:clamp(260px,32cqi,390px);max-width:100%;
  padding:0 14px;border:1px solid var(--border);border-radius:13px;color:var(--sub);background:var(--surface-alt)
}
.mooc-query .ic,.mooc-info .ic {width:18px;height:18px;flex:none}
#plan-mooc input {font-size:16px;flex:1;width:100%;min-width:0;outline:none;background:transparent;border:0;box-shadow:none;padding:0}
.mooc-query:focus-within {color:var(--accent-text);background:var(--surface);border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}
.mooc-results {text-align:center}
.mooc-results > button {margin:16px 4px 0;color:var(--accent-text);background:var(--accent-soft)}
.mooc-grid {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;text-align:left}
.mooc-course {
  display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-rows:1fr auto;gap:14px 12px;min-width:0;
  padding:17px;border-radius:17px;border:1px solid color-mix(in srgb,var(--ink) 16%,var(--surface));
  background:linear-gradient(118deg,color-mix(in srgb,var(--soft) 67%,var(--surface)),var(--surface) 88%)
}
.mooc-course i,.service-row i {width:42px;height:42px;display:grid;place-items:center;color:var(--ink);
  background:var(--soft);border-radius:14px;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 9%,transparent)}
.mooc-course i .ic,.service-row i .ic {width:23px;height:23px}
.mooc-info p,.service-row p,.official-entry p {display:flex;align-items:baseline;gap:4px;color:var(--sub);font-size:13px;line-height:1.55;margin-top:5px}
.mooc-info .ic {width:14px;height:14px;align-self:center}
.mooc-foot {grid-column:1/-1;display:flex;align-items:center;gap:10px;justify-content:space-between;
  padding-top:10px;border-top:1px solid color-mix(in srgb,var(--ink) 14%,transparent);font-size:13px;color:var(--sub)}
.mooc-foot b {flex:none;color:var(--ink);font-weight:600}
.flow-bar strong,.official-nav strong {margin-right:auto}
.flow-bar,.official-nav {font-variant-numeric:tabular-nums}
.flow-bar strong,.official-nav strong {font-size:17px}
.service-row {display:flex;align-items:center;gap:14px;padding:18px 0;border-top:1px solid var(--border);
  --soft:var(--sky);--ink:var(--sky-ink)}
.service-row:first-child {border:0;padding-top:0}
.service-row:last-child {padding-bottom:0}
.service-row i {flex:none}
.service-row > div {flex:1;min-width:0}
.service-row.is-done {--ink:var(--ok);--soft:var(--mint)}
.service-chip {display:inline-flex;font-size:13px;border-radius:10px;font-weight:600;
  background:var(--soft);color:var(--ink);padding:6px 10px;max-width:100%;font-variant-numeric:tabular-nums}
.service-row div .service-chip {font-size:12px;margin-top:5px}
.service-chip.deadline {background:var(--sun);color:var(--warn)}
.official-month {display:grid;grid-template-columns:minmax(0,1.22fr) minmax(0,1fr);gap:clamp(18px,3cqi,40px)}
.official-nav .btn {min-height:36px;padding:6px 12px;font-size:13px}
.official-nav button:last-child {color:var(--accent-text);background:var(--accent-soft)}
.official-grid {display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;font-variant-numeric:tabular-nums}
.official-grid > * {display:grid;place-items:center;min-height:clamp(40px,4.5cqi,52px);color:var(--sub);border-radius:13px}
.official-grid > b {min-height:30px;font-size:13px}
.official-grid > span:not(:empty) {background:var(--surface-alt)}
.official-grid [aria-current=date] {box-shadow:inset 0 0 0 2px var(--accent);font-weight:700}
.official-month .plain {--soft:var(--sun);--ink:var(--warn)}
.official-month .rest {--soft:var(--mint);--ink:var(--ok)}
.official-month .named {--soft:var(--sky);--ink:var(--sky-ink)}
#plan-official .marked {color:var(--ink);background:var(--soft);font-weight:650;position:relative}
.marked::after {content:'';position:absolute;bottom:10%;width:4px;height:4px;border-radius:50%;background:currentColor}
#plan-official .marked[aria-pressed=true] {background:var(--action);color:white}
.official-notes {padding:16px 18px;border-radius:17px;background:var(--surface-alt);align-self:start}
.official-notes h3 {min-height:36px;justify-content:space-between;margin-bottom:10px}
.official-notes h3 .link {font-size:13px}
.official-list {display:grid;gap:8px}
.official-entry {display:flex;gap:12px;align-items:baseline;background:var(--surface);padding:12px;border-radius:12px;font-size:14px}
.official-entry b {font-size:13px;padding:5px 8px;background:var(--soft);color:var(--ink);border-radius:9px;flex:none}
.official-entry strong {font-weight:600}
@container planning (max-width:900px) {
  .mooc-grid {grid-template-columns:repeat(2,minmax(0,1fr))}
}
@container planning (max-width:710px) {
  .official-month {grid-template-columns:1fr}
  #view-plan .plan-nav button {font-size:14px;gap:6px}
  .mooc-query {width:100%}
  .mooc-course {padding:14px;gap:10px}
  .mooc-course i,.service-row i {width:36px;height:36px;border-radius:11px}
  .service-art {width:30%;right:2%}
  #view-plan > .card {margin-top:12px}
  .service-cover,.service-results:not(:empty) {padding-block:18px}
}
@container planning (max-width:550px) {
  #view-plan .plan-nav {padding:4px;gap:3px}
  #view-plan .plan-nav button {flex-direction:column;font-size:13px;padding:9px 2px;gap:5px}
  .plan-nav .ic {width:19px;height:19px}
  .service-cover p {font-size:13px;margin-bottom:12px}
  .service-art {width:34%;right:1%}
  .service-cover > div {max-width:65%}
  .service-cover .btn {padding-inline:13px}
  .mooc-toolbar {margin-bottom:14px}
  .mooc-tabs {display:grid;grid-template-columns:1fr 1fr;width:100%}
  #plan-mooc .mooc-tabs button {font-size:13px;padding-inline:4px}
  .mooc-grid {grid-template-columns:1fr;gap:10px}
  .mooc-info p,.mooc-foot {font-size:12px}
  .service-row {display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px 11px;align-items:start}
  .service-row > .service-chip {grid-column:2;justify-self:start;font-size:12px}
  .official-nav,.flow-bar {gap:6px;margin-bottom:12px}
  #plan-official .official-nav button,.flow-bar .btn {width:auto;min-height:38px;padding:7px 10px;font-size:13px}
  .flow-bar strong,.official-nav strong {font-size:15px}
  .official-grid {gap:4px;font-size:14px}
  .official-grid > * {border-radius:10px}
  .official-notes {padding:12px}
}
@container planning (max-width:340px) {
  #view-plan .plan-nav button {font-size:12px}
  .official-nav strong,.flow-bar strong {width:100%;margin-bottom:4px}
  .service-cover > div {max-width:70%}
  .service-art {width:29%}
}
@media(prefers-reduced-motion:no-preference) {
  .service-panel:not([hidden]),.official-entry,.service-row,.mooc-course {animation:campus-enter .28s var(--ease-out) backwards}
  :is(.mooc-grid,.official-list,.mooc-tasks,.flow-list)>:nth-child(2) {animation-delay:40ms}
  :is(.mooc-grid,.official-list,.mooc-tasks,.flow-list)>:nth-child(3) {animation-delay:75ms}
  .service-art,.plan-nav .ic,.mooc-course i,.marked {transition:transform .28s var(--ease-spring)}
  .plan-play {transform-box:fill-box;transform-origin:left;animation:plan-play .9s var(--ease-out)}
  @keyframes plan-play {from {transform:scaleX(.12)}}
  @media(hover:hover) {
    .plan-nav button:hover .ic,.marked:hover {transform:translateY(-2px)}
    .mooc-course:hover i {transform:rotate(-6deg) scale(1.05)}
    .service-cover:hover .service-art {transform:translateY(-3px)}
  }
}
`;
