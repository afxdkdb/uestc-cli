export const gradeDeepStyle = String.raw`
.grade-deep {
  container:grade-deep / inline-size;
  font-variant-numeric:tabular-nums;
}
.gd-grid, .gd-form, .gd-choices, .gd-credits {
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  gap:14px;
}
.gd-grid { margin-top:14px; align-items:start }
@container grade-deep (min-width:711px) {
  .deep-grades .gd-grid { grid-template-areas:"radar terms" "radar impact" "goals impact" }
  .deep-grades .gd-section:first-child { grid-area:radar }
  .deep-grades .gd-section:nth-child(2) { grid-area:terms }
  .deep-grades .gd-section:nth-child(3) { grid-area:impact }
  .deep-grades .gd-section:nth-child(4) { grid-area:goals }
}
.gd-section,.gd-credit {
  display:grid;
  gap:12px;
  min-width:0;
  grid-template-columns:minmax(0,1fr);
  border:1px solid var(--border);
  padding:16px;
  border-radius:17px;
  background:var(--surface);
  font-size:14px;
  line-height:1.5;
  --gd-bg:var(--accent-soft);
  --gd-ink:var(--accent-text);
}
.gd-section:nth-child(2) { --gd-bg:var(--sky); --gd-ink:var(--sky-ink) }
.gd-section:nth-child(3) { --gd-bg:var(--mint); --gd-ink:var(--ok) }
.gd-section:nth-child(4) { --gd-bg:var(--sun); --gd-ink:var(--warn) }
#deskContent .grade-deep .gd-title, .gd-goals > summary {
  display:flex; align-items:center; gap:9px;
  margin:0; font-size:15px; font-weight:680;
}
.gd-title .ic,.gd-checked .ic,.gd-goals > summary .ic { flex:none; width:18px; height:18px }
.gd-title .ic {
  color:var(--gd-ink); background:var(--gd-bg);
  width:31px; height:31px; padding:6px; border-radius:10px;
}
.gd-grid .desk-help,.gd-goals .desk-help { margin:0; font-size:12px; color:var(--sub); line-height:1.58 }
.gd-section .desk-table { font-size:13px }
.gd-section .desk-table :is(th,td) { padding:8px 7px; text-align:right }
.gd-section .desk-table :is(th,td):first-child {
  text-align:left;
  white-space:normal;
  min-width:6em;
  overflow-wrap:anywhere;
}
.gd-section .desk-table th { font-weight:550; z-index:1; border:none; font-size:12px }
.gd-section .desk-table th:first-child { border-radius:10px 0 0 10px }
.gd-section .desk-table th:last-child { border-radius:0 10px 10px 0 }
.gd-section .desk-table tbody tr:last-child td { border-bottom:0 }
.gd-section .desk-table td:last-child { color:var(--gd-ink); font-weight:650; white-space:normal; min-width:4em }
.gd-section .desk-table tbody tr:hover { background:var(--surface-alt) }
.gd-section .desk-scroll { scrollbar-width:thin; scrollbar-color:var(--border) transparent }
.gd-checked,.gd-readout {
  display:flex; align-items:center; gap:7px;
  padding:12px 14px; border-radius:12px;
  color:var(--gd-ink); background:var(--gd-bg); font-size:13px; font-weight:560;
}
.gd-checked { color:var(--ok); background:var(--mint) }
.gd-bar { display:block; height:5px; border-radius:5px; margin-top:5px; background:var(--accent) }
.gd-comparison tr:nth-child(2) .gd-bar { background:var(--ok) }
.gd-section .score-radar { width:min(335px,100%); height:auto; font-size:14px; text-anchor:middle; fill:var(--sub) }
.score-radar .gd-ring,.gd-section .score-radar line { stroke:var(--border); fill:none }
.score-radar .gd-ring:first-child { fill:var(--surface-alt) }
.score-radar .gd-value { fill:var(--accent-text); font-weight:690 }
.score-radar .gd-trace {
  fill:var(--accent); fill-opacity:.16; stroke:var(--accent); stroke-width:2.5; stroke-linejoin:round;
}
.gd-section .score-radar circle { fill:var(--accent); stroke:var(--surface); stroke-width:2 }
.gd-form,.gd-credits { grid-template-columns:repeat(3,minmax(0,1fr)) }
.gd-choices,.gd-form { gap:10px; align-items:end }
.gd-subject { grid-template-columns:minmax(0,1fr) 92px auto }
.gd-subject .desk-btn,.grade-deep .gd-print {
  min-height:38px; font-size:13px; color:var(--accent-text); background:var(--accent-soft);
}
.grade-deep .gd-print { display:flex; margin:12px 0 0 auto }
.grade-deep .gd-choices .cselect-trigger { font-size:13px }
#deskContent .grade-deep :is(.gd-grid,.gd-credit) label {
  display:grid; min-width:0; gap:5px; font-size:12px; grid-template-columns:minmax(0,1fr);
}
#deskContent .grade-deep :is(.gd-grid,.gd-credit) input[type=number] {
  width:100%; height:38px; background:var(--surface-alt); border-color:transparent;
  font-size:14px; font-weight:550; appearance:textfield;
}
#deskContent .grade-deep :is(.gd-grid,.gd-credit) input::placeholder { font-size:13px; font-weight:400 }
#deskContent .grade-deep input[type=number]::-webkit-inner-spin-button { appearance:none }
#deskContent .grade-deep :is(.gd-grid,.gd-credit) input:focus {
  background:var(--surface); border-color:var(--accent); box-shadow:0 0 0 3px var(--accent-soft); outline:0;
}
#deskContent .grade-deep :is(.gd-grid,.gd-credit) input:invalid { border-color:var(--danger) }
.gd-goals {
  margin-top:14px;
  padding:13px 16px;
  background:var(--surface);
  border:1px solid var(--border);
  border-radius:16px;
}
.gd-goals > summary { list-style:none; cursor:pointer }
.gd-goals > summary::-webkit-details-marker { display:none }
.gd-goals > summary .ic { color:var(--accent-text) }
.gd-goals > summary .ic:last-child { margin-left:auto }
.gd-goals[open] > summary .ic:last-child { transform:rotate(180deg) }
.gd-goals .desk-help { margin-top:10px }
.gd-credits { margin-block:12px; gap:10px }
.gd-credit { padding:13px; gap:9px; border-radius:14px }
.gd-credit-head { display:flex; align-items:center; justify-content:space-between; gap:4px; flex-wrap:wrap }
.gd-credit-head span,.gd-credit .gd-remaining { font-size:12px; color:var(--sub) }
.gd-credit .gd-remaining { color:var(--accent-text) }
@container grade-deep (max-width:840px) {
  .gd-subject { grid-template-columns:minmax(0,1fr) auto }
  .gd-subject > :first-child { grid-column:1/-1 }
  .gd-credits { grid-template-columns:repeat(2,minmax(0,1fr)) }
}
@container grade-deep (max-width:710px) {
  .gd-grid { grid-template-columns:minmax(0,1fr) }
  .gd-section,.gd-goals { padding:12px }
}
@container grade-deep (max-width:490px) {
  .gd-credits { grid-template-columns:minmax(0,1fr) }
  .gd-section .desk-table :is(th,td) { padding:8px 4px; font-size:12px }
  .gd-section .desk-table th:last-child { white-space:normal }
}
@container grade-deep (max-width:360px) {
  .gd-form { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .gd-section:has(.gd-comparison) .gd-choices { grid-template-columns:minmax(0,1fr) }
  .gd-section .score-radar { font-size:16px }
}
@media (prefers-reduced-motion:no-preference) {
  .gd-goals > summary .ic:last-child { transition:transform .24s var(--ease-out) }
  .gd-section .gd-bar { transform-origin:left; animation:gd-fill .45s var(--ease-out) }
  .gd-section .gd-trace { animation:gd-radar .5s var(--ease-out); transform-origin:center }
  @keyframes gd-radar { from { opacity:0; transform:scale(.76) } }
  @keyframes gd-fill { from { opacity:.1; transform:scaleX(.15) } }
}
`;
