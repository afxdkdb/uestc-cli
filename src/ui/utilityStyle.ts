export const utilityStyle = String.raw`
#view-power { container: utilities / inline-size; }
.utility-grid {
  display: grid;
  grid-template-columns: minmax(0,1.14fr) minmax(0,1fr);
  gap: var(--gap);
  font-variant-numeric: tabular-nums;
}
.utility-private {
  display: flex; align-items: center; justify-content: center; gap: 12px;
  padding: 42px 24px; color: var(--sub); background: var(--surface); border-radius: var(--round);
}
html.private #view-power .utility-grid, html:not(.private) .utility-private { display: none; }
.utility-grid > article { padding: clamp(16px,2.1cqi,26px); min-width: 0; }
.utility-grid header, .utility-grid h2, .utility-action, .utility-pages, #powerPoint {
  display: flex; align-items: center; gap: 9px;
}
.utility-grid header { flex-wrap: wrap; justify-content: space-between; }
.utility-grid h2 { margin: 0; color: var(--text); font-size: 18px; line-height: 1.45; letter-spacing: -.02em; }
.utility-grid .ic { width: 18px; height: 18px; flex-shrink: 0; }
.utility-grid h2 .ic { color: var(--accent-text); }
.utility-face {
  --ink: var(--ok);
  --wash: var(--mint);
  --end: var(--sky);
  --glass: color-mix(in srgb, var(--surface) 65%, transparent);
  position: relative; isolation: isolate; overflow: hidden;
  border: 1px solid color-mix(in srgb,var(--ink) 16%,var(--surface));
  background: radial-gradient(ellipse at 78% 37%,var(--glass),transparent 50%),
    linear-gradient(115deg,var(--wash),var(--end));
  border-radius: var(--round);
  box-shadow: var(--shadow);
}
.utility-pass { --ink: var(--sky-ink); --wash: var(--sky); --end: var(--accent-soft); }
.utility-face h2 .ic { color: var(--ink); width: 21px; height: 21px; }
.utility-action, .utility-pages button {
  padding: 8px 12px; border-radius: 12px; color: var(--accent-text);
  background: var(--glass); font-size: 13px; font-weight: 650;
  transition: background var(--t-hover), box-shadow var(--t-hover), transform var(--t-hover);
}
.utility-action { color: var(--ink); gap: 5px; }
.utility-action .ic { width: 16px; height: 16px; }
.utility-art {
  width: min(36%,170px); position: absolute; right: 5%; top: 46%;
  transform: translateY(-50%); z-index: -1; pointer-events: none;
  filter: drop-shadow(0 10px 9px color-mix(in srgb,var(--ink) 14%,transparent));
}
.utility-grid :is(#energyReadout,#ecardDetailList) {
  display: flex; flex-direction: column; justify-content: center; min-height: 160px;
  margin-top: 16px; gap: 3px;
}
.utility-key, #powerCount, #powerTrendSummary, .utility-pages {
  font-size: 13px; color: var(--sub); line-height: 1.5;
}
.utility-key { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
.utility-state {
  display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px;
  font-size: 12px; font-weight: 600; color: var(--sub); border-radius: 10px; background: var(--surface);
}
.utility-state.good { color: var(--ok); }
.utility-state.good::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.utility-state.warn { color: var(--warn); background: var(--sun); }
.utility-grid .large-num {
  margin: 0; font-size: clamp(32px,3.6cqi,48px); font-weight: 760; line-height: 1.22;
  max-width: 64%; overflow-wrap: anywhere;
}
.utility-grid .large-num small { font-size: 16px; }
.utility-facts {
  display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); margin-top: 15px;
  padding: 12px 0; border-radius: 15px; background: var(--glass);
}
.utility-facts > div {
  display: flex; align-items: baseline; flex-wrap: wrap; padding: 0 17px; gap: 2px 10px;
  overflow-wrap: anywhere;
}
.utility-facts > div + div { border-left: 1px solid color-mix(in srgb,var(--ink) 18%,transparent); }
.utility-facts strong { font-size: 16px; }
.utility-missing { font-size: 18px; max-width: 65%; }
.utility-missing + .utility-key { max-width: 62%; }
.utility-history, .utility-trend { display: flex; flex-direction: column; }
.utility-period {
  display: grid; grid-template-columns: 1fr 1fr; background: var(--surface-alt);
  border-radius: 13px; position: relative; padding: 4px;
}
.utility-period .leaf-thumb { inset: 4px auto 4px 4px; width: calc(50% - 4px); transform: translateX(100%); }
.utility-period.short .leaf-thumb { transform: translateX(0); }
.utility-period button {
  color: var(--sub); font-weight: 600; padding: 5px 9px;
  background: transparent; font-size: 13px; position: relative; border-radius: 9px;
}
.utility-period button[aria-pressed=true] { color: var(--accent-text); }
#powerPoint {
  flex-wrap: wrap; font-size: 13px; gap: 4px 14px; color: var(--sub);
  min-height: 32px; margin: 18px 0 8px;
}
#powerPoint:empty { display: none; }
#powerPoint strong { color: var(--accent-text); font-size: 18px; }
#powerChartBox { margin-block: auto; }
.utility-plot { cursor: crosshair; touch-action: pan-y; border-radius: 12px; }
.utility-plot svg { display: block; width: 100%; }
.utility-plot svg text { fill: var(--muted); font-family: inherit; font-size: 11px; }
.utility-gap { stroke: var(--accent); stroke-width: 2; stroke-dasharray: 5 6; opacity: .58; }
.utility-rule { stroke: var(--muted); stroke-dasharray: 3 4; }
#powerTrendSummary:not(:empty) {
  display: flex; flex-wrap: wrap; align-items: center; gap: 5px 16px; font-size: 12px;
  padding-top: 14px; border-top: 1px solid var(--border); margin-top: 18px;
}
.utility-gap-note::before {
  content: ''; display: inline-block; width: 18px; margin-right: 5px;
  border-top: 2px dashed var(--accent); vertical-align: middle;
}
#powerHistoryTable { margin-block: 18px; }
#powerHistoryTable table { width: 100%; border-spacing: 0; border-collapse: separate; font-size: 14px; }
#powerHistoryTable :is(th,td) { padding: 10px; text-align: right; }
#powerHistoryTable th { color: var(--sub); background: var(--surface-alt); font-size: 13px; font-weight: 600; }
#powerHistoryTable :is(th,td):first-child { text-align: left; }
#powerHistoryTable th:first-child { border-radius: 10px 0 0 10px; }
#powerHistoryTable th:last-child { border-radius: 0 10px 10px 0; }
#powerHistoryTable tbody tr + tr td { border-top: 1px solid var(--border); }
#powerHistoryTable td:nth-child(2) { font-weight: 650; }
#powerHistoryTable time { display: flex; flex-wrap: wrap; gap: 0 7px; align-items: baseline; }
#powerHistoryTable td:nth-child(2) span, .utility-hour { font-size: 12px; color: var(--sub); font-weight: 450; }
.utility-pages:not([hidden]) { margin-top: auto; justify-content: center; gap: 10px; }
.utility-pages[hidden] { display: none; }
.utility-pages button { display: grid; place-items: center; padding: 8px; background: var(--surface-alt); }
#powerPage { text-align: center; min-width: 56px; }
@container utilities (max-width: 860px) {
  .utility-grid { grid-template-columns: minmax(0,1fr); }
  .utility-grid .large-num { font-size: clamp(30px,7.7cqi,40px); }
  .utility-art { width: min(33%,160px); }
}
@container utilities (max-width: 510px) {
  .utility-grid h2 { font-size: 16px; gap: 5px; }
  .utility-grid :is(#energyReadout,#ecardDetailList) { min-height: 124px; margin-top: 10px; }
  .utility-art { width: min(32%,129px); top: 43%; right: 3%; }
  .utility-action { padding: 8px; font-size: 12px; }
  .utility-facts { margin-top: 9px; padding: 9px 0; }
  .utility-facts > div { flex-direction: column; padding: 0 12px; }
  .utility-facts strong { font-size: 14px; }
  #powerHistoryTable :is(th,td) { padding: 8px 5px; font-size: 13px; }
  #powerHistoryTable time { flex-direction: column; }
  #powerPoint { gap: 5px 9px; font-size: 12px; }
  #powerPoint strong { font-size: 16px; }
  .utility-period button { padding: 6px; font-size: 12px; }
}
@container utilities (max-width: 350px) {
  .utility-grid > article { padding: 14px 12px; }
  .utility-grid h2 { font-size: 15px; }
  .utility-key, #powerHistoryTable :is(th,td) { font-size: 12px; }
  .utility-trend header .ic { display: none; }
  .utility-period button { padding: 6px 4px; }
  .utility-art { width: 29%; }
}
@media (hover: hover) {
  .utility-action:hover:not(:disabled), .utility-pages button:hover:not(:disabled) {
    background: var(--surface); box-shadow: var(--shadow);
  }
  #powerHistoryTable tbody tr:hover { background: var(--surface-alt); }
}
@media (prefers-reduced-motion: no-preference) {
  .utility-art { transition: transform 440ms var(--ease-spring); }
  .utility-face:is(:hover,:focus-within) .utility-art { transform: translateY(-54%) rotate(-4deg) scale(1.035); }
  .utility-plot circle:last-child { transition: cx 115ms var(--ease-out), cy 115ms var(--ease-out); }
  #powerHistoryTable tbody { animation: utilityAppear 220ms var(--ease-out) both; }
}
@keyframes utilityAppear {
  from { opacity: .25; transform: translateY(4px); }
  to { opacity: 1; transform: none; }
}
`;
