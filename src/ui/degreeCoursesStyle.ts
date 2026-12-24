export const degreeCoursesStyle = String.raw`
.degree-courses { min-width:0; font-size:14px; line-height:1.55 }
.degree-courses :is(.degree-course-head, .degree-course-pages, .degree-draft, .degree-reason, summary) {
  display:flex;
  align-items:center;
  gap:7px;
}
.degree-courses .degree-course-head { justify-content:space-between; flex-wrap:wrap; margin-bottom:12px }
.degree-courses .degree-course-head span, .degree-courses > p,
.degree-courses .degree-course-copy small, .degree-courses .degree-rule small {
  color:var(--sub); font-size:12px; overflow-wrap:anywhere
}
.degree-courses .degree-receipt:not(:empty) { display:block; margin-top:8px; font-size:13px; color:var(--ok) }
.degree-courses > p { margin:10px 0 14px }
.degree-courses .ic { width:16px; height:16px; flex:none }
.degree-courses .degree-course-tools {
  display:grid;
  align-items:center;
  grid-template-columns:minmax(330px, 1.25fr) minmax(0, 1fr);
  gap:12px;
}
.degree-courses .degree-filter {
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  isolation:isolate;
  position:relative;
  padding:4px;
  border-radius:14px;
  background:var(--surface-alt);
}
.degree-courses .degree-filter::before {
  content:'';
  position:absolute;
  inset:4px auto 4px 4px;
  z-index:-1;
  width:calc((100% - 8px) / 3);
  border-radius:10px;
  background:var(--surface);
  box-shadow:0 2px 8px #2e2c6914;
}
.degree-courses .degree-filter:has([data-filter=ready][aria-pressed=true])::before { transform:translateX(100%) }
.degree-courses .degree-filter:has([data-filter=unknown][aria-pressed=true])::before { transform:translateX(200%) }
.degree-courses .degree-filter button {
  background:none;
  font-size:13px;
  padding:3px 1px;
  min-height:34px;
  box-shadow:none;
  font-weight:550;
  font-variant-numeric:tabular-nums;
}
.degree-courses .degree-filter button[aria-pressed=true] { color:var(--accent-text); font-weight:700 }
.degree-courses .degree-filter small { margin-left:5px; font-size:12px; font-weight:650 }
.degree-courses .degree-course-search { position:relative; display:flex; align-items:center; color:var(--muted) }
.degree-courses .degree-course-search .ic { position:absolute; left:12px; pointer-events:none }
#deskContent .degree-courses .degree-course-search input {
  min-width:0; width:100%; padding-left:36px; font-size:14px; border-radius:13px; height:42px
}
.degree-courses .degree-course-search:focus-within .ic { color:var(--accent-text) }
.degree-courses .degree-list { display:grid; grid-template-columns:minmax(0,1fr); gap:10px }
.degree-courses .degree-row {
  background:var(--surface);
  border:1px solid var(--border);
  border-radius:16px;
  display:grid;
  grid-template-columns:minmax(0,1fr) fit-content(32%) auto;
  grid-template-areas:'copy reason action' 'rule rule rule';
  align-items:center;
  gap:4px 16px;
  margin:0;
  padding:14px 16px 8px;
  overflow-wrap:anywhere;
}
.degree-courses .degree-course-copy { grid-area:copy; display:grid; gap:3px; min-width:0 }
.degree-courses .degree-course-copy strong { color:var(--text); font-size:15px }
.degree-courses .degree-reason {
  grid-area:reason; justify-self:start; font-size:12px; font-weight:600;
  padding:5px 9px; border-radius:10px; color:var(--warn); background:var(--sun)
}
.degree-courses .degree-reason.ready { background:var(--mint); color:var(--ok) }
.degree-courses .degree-draft {
  grid-area:action; justify-self:end; white-space:nowrap;
  background:var(--accent-soft); color:var(--accent-text);
  padding:7px 13px; min-height:37px; font-size:13px;
}
.degree-courses .degree-row details { grid-area:rule; min-width:0 }
.degree-courses .degree-row summary {
  cursor:pointer; width:fit-content; color:var(--accent-text);
  padding:6px 0; min-height:32px; font-weight:550; font-size:13px; list-style:none
}
.degree-courses .degree-row summary::-webkit-details-marker { display:none }
.degree-courses details[open] summary .ic { transform:rotate(180deg) }
.degree-courses .degree-rule {
  display:grid; align-items:center; gap:7px 10px;
  grid-template-columns:minmax(0,1fr) auto;
  background:var(--surface-alt); padding:12px; border-radius:12px; margin:4px 0 6px
}
#deskContent .degree-courses .degree-rule input { width:100%; font-size:14px }
.degree-courses .degree-rule small { grid-column:1 / -1 }
.degree-courses .degree-rule button, .degree-courses .degree-course-pages button { font-size:13px }
.degree-courses .degree-course-pages { justify-content:center; gap:16px; font-size:13px; color:var(--sub); margin-top:6px }
.degree-courses .degree-course-empty {
  display:flex; flex-direction:column; gap:12px; align-items:center; justify-content:center;
  background:linear-gradient(125deg,var(--surface-alt),var(--sky));
  text-align:center; padding:28px 16px; border-radius:16px; color:var(--sub)
}
.degree-courses .degree-course-empty .ic { width:28px; height:28px; color:var(--sky-ink) }
.degree-courses .degree-course-empty button { background:var(--surface); color:var(--accent-text) }
@container degree (max-width:630px) {
  .degree-courses .degree-course-tools { grid-template-columns:minmax(0,1fr); gap:8px }
  .degree-courses .degree-row {
    grid-template-columns:minmax(0,1fr) auto;
    grid-template-areas:'copy copy' 'reason action' 'rule rule';
    gap:7px 9px; padding:12px 12px 6px
  }
  .degree-courses .degree-draft { padding:7px 9px; gap:4px }
  .degree-courses .degree-filter button { min-height:36px; font-size:12px }
  .degree-courses .degree-filter small { margin-left:3px; font-size:11px }
  #deskContent .degree-courses :is(.degree-course-search,.degree-rule) input { font-size:16px }
}
@container degree (max-width:345px) {
  .degree-courses .degree-filter small { display:block; margin-left:0 }
  .degree-courses .degree-rule { grid-template-columns:minmax(0,1fr) }
}
@media (prefers-reduced-motion:no-preference) {
  .degree-courses .degree-filter::before, .degree-courses summary .ic, .degree-courses .degree-draft .ic {
    transition:transform var(--t-switch) var(--ease-spring)
  }
  .degree-courses details[open] .degree-rule { animation:degree-rule-in .2s var(--ease-out) both }
  .degree-courses .degree-row { transition:border-color .2s, box-shadow .2s }
  .degree-courses .degree-draft:is(:hover,:focus-visible) .ic { transform:translateX(3px) }
}
@media (hover:hover) {
  .degree-courses .degree-row:is(:hover,:focus-within) { border-color:color-mix(in srgb,var(--accent) 30%,var(--border)); box-shadow:0 4px 18px #4838a00c }
}
@keyframes degree-rule-in { from { opacity:0; transform:translateY(-4px) } }
`;
