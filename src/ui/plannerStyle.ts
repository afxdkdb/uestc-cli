// Shared by the quick-tools dialog and the full schedule page.
export const plannerStyle = String.raw`
.lesson-ledger {
  padding:16px; margin:12px 0; border-radius:18px; border:1px solid var(--border);
  background:linear-gradient(120deg,color-mix(in srgb,var(--accent-soft) 54%,var(--surface)),var(--surface) 72%);
  overflow-wrap:anywhere; min-width:0;
}
.lesson-ledger summary {cursor:pointer;font-weight:700;color:var(--accent-text);line-height:1.5}
.lesson-ledger summary::marker {color:var(--accent)}
.lesson-ledger[open]>summary {padding-bottom:12px;border-bottom:1px solid var(--border)}
.lesson-ledger .desk-flex>* {max-width:100%;min-width:0}
.lesson-ledger .desk-flex[hidden] {display:none!important}
.lesson-ledger .desk-flex label {flex-wrap:wrap}
.lesson-ledger select,.lesson-ledger input {max-width:100%;min-width:0}
.lesson-ledger .lesson-ledger-list {max-height:16rem;overflow:auto}
.lesson-ledger .desk-stats>div {background:var(--surface)}
.lesson-ledger .desk-stats>div:nth-child(2) {background:var(--accent-soft)}
.lesson-ledger .desk-line small {white-space:normal}
@media (hover:hover) {
  .lesson-ledger:hover {border-color:var(--accent)}
}
@media (prefers-reduced-motion:no-preference) {
  html[data-motion=normal] .lesson-ledger {transition:border-color .2s}
  html[data-motion=normal] .lesson-ledger[open]>div {animation:lesson-reveal .24s ease-out}
  @keyframes lesson-reveal {from {opacity:0;transform:translateY(-4px)}}
}
#campusDesk .desk-head {
  gap: 5px;
  padding: 13px 22px;
  background: linear-gradient(105deg, color-mix(in srgb,var(--accent-soft) 54%,var(--surface)),var(--surface) 78%);
}
#campusDesk .desk-head button, .agenda-head .desk-btn, .agenda-todos, .agenda-jump, .agenda-group {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
#campusDesk .desk-head button {
  transition: color .2s, transform .2s var(--ease-spring);
  padding-inline: 15px;
}
#campusDesk .desk-head button:hover { box-shadow:none; color:var(--accent-text) }
#campusDesk .desk-head .ic, .agenda-head .ic, .agenda-body .ic { width:18px; height:18px; flex:none }
#campusDesk .desk-head .leaf-thumb { background: var(--surface); box-shadow:0 3px 12px #5f52be1a,0 0 0 1px var(--border) }
#campusDesk .desk-head #deskClose { padding:0; width:36px; min-height:36px; border-radius:50%; flex:none }
#campusDesk:has(.agenda-body) { height:fit-content; max-height:min(92dvh,860px) }
#deskContent:has(.agenda-body) { container: agenda / inline-size }
#campusDesk #deskContent:has(.agenda-body) { padding:22px 24px 18px }
.agenda-head, .agenda-cal-head, .agenda-tools, .agenda-nav, .agenda-todos, .agenda-meta, .agenda-actions,
.agenda-note, .agenda-key, .agenda-key > div, .agenda-place, .agenda-dots, .agenda-picker {
  display:flex;
  align-items:center;
  gap:8px;
}
.agenda-head { margin-bottom:20px }
#deskContent .agenda-head h2 { font-size:22px; margin:0 auto 0 0; letter-spacing:.02em }
.agenda-head .desk-btn { font-size:14px; padding:8px 15px }
.agenda-add { box-shadow:0 5px 14px color-mix(in srgb,var(--action) 20%,transparent) }
.agenda-body {
  display:grid;
  grid-template-columns:minmax(298px,32%) minmax(0,1fr);
  grid-template-areas:'side tools' 'side events';
  grid-template-rows:auto 1fr;
  align-items:start;
  gap:12px 24px;
  font-variant-numeric:tabular-nums;
}
.agenda-aside { grid-area:side; display:flex; flex-direction:column; gap:12px }
.agenda-calendar {
  grid-area:cal;
  padding:16px;
  border-radius:20px;
  background:linear-gradient(140deg,var(--accent-soft),color-mix(in srgb,var(--surface) 40%,var(--sky)));
}
.agenda-cal-head { gap:4px; margin:0 0 10px }
.agenda-picker { margin-right:auto; gap:4px; font-weight:700; position:relative; padding:4px }
.agenda-picker .ic { color:var(--muted); width:16px }
#deskContent .agenda-picker input { cursor:pointer; position:absolute; inset:0; width:100%; height:100%; opacity:0 }
.agenda-picker input::-webkit-calendar-picker-indicator { position:absolute; inset:0; width:100%; height:100%; cursor:pointer }
.agenda-picker:focus-within { outline:2px solid var(--accent); border-radius:8px }
.agenda-arrow, .agenda-today {
  padding:0;
  min-height:34px;
  min-width:34px;
  display:grid;
  place-items:center;
  background:color-mix(in srgb,var(--surface) 76%,transparent);
  border-radius:11px;
}
.agenda-dates, .agenda-week { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:4px 2px }
.agenda-dates small { text-align:center; color:var(--sub); font-size:12px; line-height:28px }
.agenda-day {
  position:relative;
  justify-self:center;
  width:100%;
  max-width:43px;
  min-height:36px;
  background:none;
  padding:0 0 3px;
  font:inherit;
  font-size:14px;
  font-weight:550;
  color:var(--text);
  border-radius:12px;
  transition: background .18s, transform .22s var(--ease-spring);
}
.agenda-day.in-week { background:var(--surface) }
.agenda-day[aria-current=date] { box-shadow:inset 0 0 0 1.5px var(--accent); color:var(--accent-text) }
.agenda-day[aria-pressed=true], .agenda-week [aria-current=date] {
  background:var(--action);
  color:white;
  box-shadow:0 4px 10px color-mix(in srgb,var(--action) 23%,transparent);
}
.agenda-dots { position:absolute; bottom:4px; inset-inline:0; gap:2px; justify-content:center }
.agenda-dots i, .agenda-key i { width:5px; height:5px; border-radius:50%; background:var(--accent) }
.agenda-dots .agenda-dot-exam, .agenda-key .agenda-dot-exam { background:#ee9e30 }
.agenda-dots .agenda-dot-task, .agenda-key .agenda-dot-task { background:#19ad8a }
.agenda-day.conflict::after {
  content:''; position:absolute; right:3px; top:3px; border-radius:50%;
  background:var(--danger); width:6px; height:6px; border:1px solid var(--surface)
}
.agenda-day[aria-pressed=true] i { background:white }
.agenda-key { margin:14px 4px 0; padding-top:12px; border-top:1px solid var(--border); justify-content:space-evenly; font-size:12px; color:var(--sub) }
.agenda-key i { width:7px; height:7px }
.agenda-todos { grid-area:todo; justify-content:flex-start; padding:16px; border-radius:16px; font-size:14px; color:var(--ok); background:var(--mint) }
.agenda-todos span { margin-left:auto; font-weight:500; font-size:12px }
.agenda-tools { grid-area:tools; padding:2px 0 14px; border-bottom:1px solid var(--border) }
.agenda-nav { gap:6px }
.agenda-nav .agenda-arrow, .agenda-today { background:var(--surface-alt) }
.agenda-range { text-align:center; padding:0 4px; font-size:16px; white-space:nowrap; color:var(--text) }
.agenda-today { padding:0 11px; color:var(--accent-text); font-size:13px; background:var(--accent-soft) }
.agenda-modes { position:relative; margin-left:auto; display:flex; background:var(--surface-alt); border-radius:13px; padding:4px }
.agenda-modes i { position:absolute; inset-block:4px; left:4px; width:calc((100% - 8px)/3); background:var(--surface); border-radius:10px; box-shadow:0 2px 7px #4548791c }
[data-period=week] .agenda-modes i { left:calc(4px + (100% - 8px)/3) }
[data-period=month] .agenda-modes i { left:calc(4px + 2*(100% - 8px)/3) }
.agenda-modes button { background:none; font-size:14px; min-height:32px; position:relative; padding:0; width:44px }
.agenda-modes button[aria-pressed=true] { color:var(--accent-text) }
.agenda-board { grid-area:events; min-width:0; display:flex; flex-direction:column; align-self:stretch }
.agenda-events { flex:1; display:flex; flex-direction:column; gap:10px }
.agenda-week { gap:5px; margin:2px 0 12px }
.agenda-week button { display:grid; place-items:center; gap:3px; font-size:12px; font-weight:500; padding:9px 0 }
.agenda-week b { font-size:18px }
.agenda-week small { font-size:11px; color:inherit }
.agenda-empty {
  flex:1;
  border-radius:18px;
  display:flex;
  flex-direction:column;
  gap:6px;
  justify-content:center;
  align-items:center;
  text-align:center;
  padding:20px 10px 28px;
  background:radial-gradient(ellipse at 50% 50%,color-mix(in srgb,var(--sky) 52%,transparent),transparent 70%);
}
.agenda-empty strong { font-size:17px }
.agenda-empty span { font-size:14px; color:var(--sub) }
.agenda-art { width:min(252px,75%); margin-bottom:6px }
.agenda-jump, .agenda-group { background:none; padding:4px 0; min-height:34px; font-size:13px; color:var(--accent-text) }
.agenda-jump { margin-top:6px; padding-inline:14px; background:var(--accent-soft) }
.agenda-group { align-self:flex-start; margin-bottom:-6px; color:var(--sub) }
.agenda-event {
  --ink:var(--accent-text);
  --tint:var(--accent-soft);
  display:grid;
  grid-template-columns:62px minmax(0,1fr);
  align-items:center;
  gap:8px 12px;
  background:linear-gradient(105deg,color-mix(in srgb,var(--tint) 58%,var(--surface)),var(--surface));
  padding:15px;
  border:1px solid color-mix(in srgb,var(--ink) 12%,var(--surface));
  border-radius:16px;
}
.agenda-event[data-type=exam] { --ink:var(--warn); --tint:var(--sun) }
.agenda-event[data-type=task] { --ink:var(--ok); --tint:var(--mint) }
.agenda-time { display:flex; flex-direction:column; justify-content:center; text-align:center; min-height:42px; border-inline-end:2px solid var(--ink); padding-right:11px; color:var(--ink) }
.agenda-time strong { font-size:16px }
.agenda-time small, .agenda-meta, .agenda-meta small { color:var(--sub); font-size:12px }
.agenda-copy { overflow-wrap:anywhere; min-width:0 }
.agenda-copy strong { font-size:15px }
.completed .agenda-copy strong { color:var(--muted); text-decoration:line-through }
.agenda-meta { flex-wrap:wrap; gap:5px 10px; margin-top:5px }
.agenda-type { color:var(--ink); background:var(--tint); border-radius:7px; padding:2px 7px; font-weight:650 }
.agenda-place { gap:3px }
.agenda-place .ic { width:14px; height:14px }
.agenda-done { color:var(--ok) }
.agenda-actions { grid-column:2; flex-wrap:wrap; gap:4px }
.agenda-actions .desk-btn { font-size:12px; min-height:32px; padding:5px 10px; border-radius:10px }
.agenda-actions button:first-child { color:var(--ok); background:var(--mint) }
.agenda-actions button:last-child:hover { color:var(--danger); background:var(--rose) }
.agenda-note.desk-help { color:var(--muted); font-size:12px; margin:18px 0 0; line-height:1.65 }
.agenda-note .ic { width:15px; height:15px; flex:none }
#taskForm { background:linear-gradient(120deg,var(--accent-soft),var(--sky)); padding:16px; border-radius:18px; margin:0 0 16px }
#taskForm label { display:grid; gap:4px; min-width:0; flex:1 1 135px; font-size:13px }
#deskContent #taskForm :is(input,select) { width:100%; font-size:14px }
#taskForm .desk-flex:last-child { margin:0 }
@media (prefers-reduced-motion:no-preference) {
  .agenda-board { animation:agenda-in .28s var(--ease-out) both }
  .agenda-plane { animation:agenda-flight 3.6s ease-in-out infinite }
  #taskForm { animation:agenda-in .25s var(--ease-out) both }
  .agenda-day:active { transform:scale(.94) }
  .agenda-jump .ic, .agenda-todos .i-right { transition:transform .28s var(--ease-spring) }
  .agenda-jump:hover .ic, .agenda-todos:hover .i-right { transform:translateX(3px) }
}
@keyframes agenda-in { from { opacity:0; transform:translateY(6px) } }
@keyframes agenda-flight { 50% { transform:translate(5px,-3px) } }
@media (hover:hover) {
  .agenda-day[aria-pressed=false]:hover, .agenda-week button:not([aria-current]):hover { background:var(--surface); box-shadow:0 3px 8px #42367416; color:var(--accent-text) }
  .agenda-arrow:hover { background:var(--accent-soft); color:var(--accent-text) }
}
.agenda-expand { display:none }
.agenda-next {
  display:flex; align-items:center; gap:8px; color:var(--sky-ink); background:var(--sky);
  font-size:13px; padding:13px 15px; border-radius:14px; white-space:nowrap; text-align:left
}
.agenda-next span { font-weight:450 }
.agenda-next strong { overflow:hidden; text-overflow:ellipsis; margin-left:4px; flex:1 }
#campusDesk .desk-head button:focus-visible { outline-width:2px; outline-offset:1px }
@container agenda (min-width:694px) {
  .agenda-board { max-height:clamp(380px,46dvh,540px); overflow:auto; scrollbar-width:thin; scrollbar-color:var(--border) transparent }
  .agenda-board .agenda-week { position:sticky; top:0; background:var(--surface); padding-bottom:5px; z-index:1 }
}
@container agenda (max-width:825px) {
  .agenda-body { grid-template-columns:268px minmax(0,1fr); gap:12px 16px }
  .agenda-calendar { padding:12px }
  .agenda-tools { flex-wrap:wrap }
  .agenda-nav { margin-right:auto }
  .agenda-modes button { width:38px }
}
@container agenda (max-width:693px) {
  .agenda-head { margin-bottom:14px; gap:6px }
  #deskContent .agenda-head h2 { font-size:19px }
  .agenda-head .desk-btn { font-size:13px; padding-inline:10px }
  .agenda-aside { display:contents }
  .agenda-body { grid-template-areas:'tools' 'cal' 'events' 'todo'; grid-template-columns:minmax(0,1fr); grid-template-rows:auto }
  .agenda-tools { padding:0; border:0; gap:6px }
  .agenda-nav { gap:3px }
  .agenda-range { font-size:14px; padding:0 2px }
  .agenda-calendar { padding:10px }
  .agenda-cal-head { margin-bottom:3px }
  .agenda-day { min-height:34px }
  .agenda-key { padding-top:8px; margin-top:9px }
  .agenda-empty { padding-block:14px }
  .agenda-body:not([data-period=month]) .agenda-expand {
    display:flex; padding:6px 9px; min-height:34px; align-items:center; gap:5px;
    background:var(--surface); color:var(--accent-text); font-size:12px
  }
  .agenda-body:not([data-period=month]) .agenda-calendar:not(.expanded) :is(.outside-week,.agenda-key),
  .agenda-body[data-period=week] .agenda-calendar:not(.expanded) .agenda-dates { display:none }
  .agenda-next { font-size:12px; gap:4px; padding:11px 8px }
  .agenda-art { width:160px; margin:0 }
  .agenda-note.desk-help { margin-top:12px; align-items:flex-start }
  .agenda-note .ic { margin-top:2px }
  .agenda-todos { padding:12px }
  .agenda-week { margin-bottom:6px }
  .agenda-event { padding:12px 10px; grid-template-columns:55px minmax(0,1fr); gap:8px 10px }
}
@container agenda (max-width:430px) {
  .agenda-head .agenda-export { font-size:0; gap:0; width:40px }
  .agenda-tools { display:grid; grid-template-columns:auto minmax(0,1fr) }
  .agenda-nav { grid-row:2; grid-column:1/-1; width:100%; justify-content:space-between; padding:4px; background:var(--surface-alt); border-radius:13px }
  .agenda-nav .agenda-arrow { background:var(--surface) }
  .agenda-today { min-height:38px }
  .agenda-modes button { width:48px }
  .agenda-head .desk-btn { flex:none }
  .agenda-expand .ic { display:none }
  .agenda-empty span { font-size:13px }
}
@media (max-width:780px) {
  #campusDesk .desk-head { padding:9px 10px; flex-wrap:nowrap; gap:2px }
  #campusDesk .desk-head button { padding:0; flex:1; min-width:0; font-size:12px; flex-direction:column; gap:4px; min-height:53px }
  #campusDesk .desk-head #deskClose { flex:none; width:30px; min-height:30px; margin-left:3px }
  #campusDesk #deskContent:has(.agenda-body) { padding:16px }
  #campusDesk:has(.agenda-body) { height:100dvh; max-height:100dvh; width:100%; border-radius:0 }
}
`;
