export const degreeAdvisorStyle = String.raw`
.degree-advisor {
  min-width:0; padding:16px 20px; border:1px solid var(--border); border-radius:18px;
  background:linear-gradient(112deg,color-mix(in srgb,var(--accent-soft) 69%,var(--surface)),
    var(--surface) 70%,color-mix(in srgb,var(--mint) 40%,var(--surface)));
  overflow-wrap:anywhere
}
.advisor-head, .advisor-head h3, .advisor-go, .advisor-counts, .advisor-status:not(:empty) {
  display:flex; align-items:center; gap:8px
}
.advisor-head { justify-content:space-between }
#deskContent .advisor-settings {
  color:var(--accent-text); background:transparent; padding:4px 6px; min-height:30px; font-size:13px
}
#deskContent .advisor-settings:hover { background:var(--accent-soft) }
#deskContent .degree-advisor p { margin:2px 0 13px; color:var(--sub); font-size:13px }
.degree-advisor small { display:block; margin-top:10px; font-size:12px; color:var(--sub) }
.advisor-controls { display:grid; grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) auto; gap:10px }
.advisor-controls > *, .advisor-controls .cselect-trigger { min-width:0; width:100% }
#deskContent .advisor-go { justify-content:center; min-height:40px; padding:6px 19px; font-size:14px }
.advisor-status:not(:empty) { margin-top:16px; color:var(--accent-text); font-weight:650; font-size:13px }
.advisor-status:not(:empty)::before { content:''; flex:none; width:7px; height:7px; border-radius:50%; background:currentColor }
.advisor-output:not(:empty) { margin-top:10px; padding:16px; background:var(--surface); border:1px solid var(--border); border-radius:14px }
.advisor-counts { margin:10px 0 14px; flex-wrap:wrap; font-size:12px; font-weight:600; gap:6px }
.advisor-counts span { padding:4px 9px; border-radius:8px; color:var(--accent-text); background:var(--accent-soft) }
.advisor-counts span:first-child { color:var(--ok); background:var(--mint) }
.advisor-counts span:nth-child(2) { color:var(--warn); background:var(--sun) }
.advisor-answer:not(:empty) {
  background:color-mix(in srgb,var(--accent-soft) 48%,var(--surface)); border-radius:12px;
  padding:13px 16px; margin:0 0 14px; white-space:pre-wrap; line-height:1.8
}
.advisor-steps { display:grid; gap:10px }
.advisor-step { display:grid; grid-template-columns:5em minmax(0,1fr); font-size:13px; line-height:1.7 }
.advisor-step span { white-space:pre-line; color:var(--sub) }
@media (prefers-reduced-motion:no-preference) {
  .advisor-output:not(:empty), .advisor-answer:not(:empty) { animation:degree-rise .24s var(--ease-out) both }
  .degree-advisor[aria-busy] .advisor-go .ic { animation:advisor-pulse 1s ease-in-out infinite alternate }
}
@keyframes advisor-pulse { to { opacity:.55; transform:rotate(36deg) scale(.8) } }
@container degree (max-width:600px) {
  .degree-advisor { padding:12px; border-radius:15px }
  .advisor-controls { grid-template-columns:minmax(0,1fr) auto; gap:8px }
  .advisor-controls > :first-child { grid-column:1/-1 }
  #deskContent .advisor-go { padding-inline:12px }
  .advisor-output:not(:empty) { padding:12px }
  .advisor-step { grid-template-columns:minmax(0,1fr); gap:2px }
}
@container degree (max-width:320px) {
  .advisor-controls { grid-template-columns:minmax(0,1fr) }
  .advisor-head { flex-wrap:wrap; gap:0 }
}
`;
