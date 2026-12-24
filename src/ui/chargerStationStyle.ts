// Shared station, outlet and live monitoring surfaces.
export const chargerStationStyle = `
.chg-side-panel {
  height: var(--chg-map-height);
  min-width: 0;
  margin: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--chg-border);
  border-radius: var(--chg-radius);
  background: var(--chg-shell-bg);
}
.chg-side-head, .chg-card-top, .chg-card-foot, .chg-detail-head,
.chg-outlet-summary, .chg-tracker-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.chg-side-head {
  padding: 13px 15px;
  background: linear-gradient(115deg, var(--chg-blue-soft), var(--chg-card) 80%);
  border-bottom: 1px solid var(--chg-sep);
  flex: none;
  flex-wrap: wrap;
  row-gap: 4px;
}
.chg-side-title-col { min-width: 0; flex: auto; }
.chg-side-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  margin: 0;
}
.chg-side-count {
  font-size: 12px;
  border-radius: 12px;
  padding: 2px 8px;
  background: var(--chg-shell-bg);
  color: var(--chg-blue);
}
.chg-side-sub, .chg-card-addr, .chg-station-distance, .chg-detail-title p {
  color: var(--chg-sub);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.chg-side-title-col .chg-side-sub { margin-top: 3px; }
.chg-side-list {
  flex: 1;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--chg-border-hi) transparent;
  scroll-padding: 6px;
}
.chg-side-list::-webkit-scrollbar { width: 5px; }
.chg-side-list::-webkit-scrollbar-thumb { background: var(--chg-border-hi); border-radius: 6px; }
.chg-side-item, .chg-card {
  min-width: 0;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 7px;
  transition: background .2s, box-shadow .2s, transform .2s, border-color .2s;
}
.chg-side-item { padding: 13px 14px 9px; }
.chg-side-item + .chg-side-item { border-top: 1px solid var(--chg-sep); }
.chg-side-item:focus-within, .chg-side-item:hover { background: var(--chg-card); }

.chg-station-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr));
}
.chg-station-grid .chg-empty, .chg-outlet-list .chg-empty { grid-column: 1 / -1; }
.chg-card {
  background: var(--chg-card);
  border: 1px solid var(--chg-border);
  border-radius: var(--chg-radius);
  padding: 16px;
}
.chg-card:focus-within, .chg-card:hover {
  background: var(--chg-card-hi);
  border-color: var(--chg-blue-border);
  box-shadow: 0 6px 18px rgba(57, 51, 123, .08);
}
.chg-card-top { align-items: flex-start; }
.chg-card-name {
  color: var(--chg-text);
  overflow-wrap: anywhere;
  font-size: 14px;
  font-weight: 650;
  line-height: 1.45;
  margin: 0;
}
.chg-capacity {
  color: var(--chg-sub);
  font-size: 12px;
  font-weight: 500;
  flex: none;
  min-width: 68px;
  text-align: right;
  line-height: 20px;
  white-space: nowrap;
}
.chg-capacity.free { color: var(--chg-green); }
.chg-capacity strong { font-size: 16px; font-weight: 750; }
.chg-meter {
  background: var(--chg-meter-bg);
  height: 5px;
  border-radius: 4px;
  margin-top: 4px;
  overflow: hidden;
  -webkit-mask: linear-gradient(to right, black calc(100% - 2px), transparent 0) 0 / calc(100% / var(--slots, 1)) 100%;
  mask: linear-gradient(to right, black calc(100% - 2px), transparent 0) 0 / calc(100% / var(--slots, 1)) 100%;
}
.chg-meter-fill { height: 100%; background: var(--chg-green-solid); }
.chg-card-foot {
  margin-top: auto;
  gap: 5px;
  flex-wrap: wrap;
}
.chg-card .chg-card-foot {
  padding-top: 7px;
  border-top: 1px solid var(--chg-sep);
}
.chg-mini-btn, .chg-my-btn, .chg-sort-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  white-space: nowrap;
  min-height: 32px;
  color: var(--chg-sub);
  border: 0;
  border-radius: 9px;
  background: transparent;
  padding: 5px 8px;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background .16s, color .16s, transform .16s;
}
.chg-mini-btn svg, .chg-outlet-serial svg, .chg-my-btn svg { width: 16px; height: 16px; }
.chg-locate { margin-left: -6px; font-weight: 500; position: relative; z-index: 1; }
.chg-locate span { font-weight: 600; color: var(--chg-blue); }
.chg-mini-btn.accent { color: var(--chg-blue); padding-inline-end: 3px; }
/* Keep the full-card hit area stable during the global button press animation. */
button.chg-mini-btn.accent:active:not(:disabled) { transform: none; }
.chg-mini-btn.accent::after { content: ''; position: absolute; inset: 0; }
.chg-mini-btn:hover, .chg-mini-btn:focus-visible {
  color: var(--chg-blue);
  background: var(--chg-blue-soft);
}
.chg-card .accent, .chg-side-head .chg-mini-btn { background: var(--chg-shell-bg); }
.chg-side-head .chg-mini-btn { color: var(--chg-blue); }

.chg-detail-head, .chg-outlet-summary, .chg-tracker-head {
  flex-wrap: wrap;
  margin-bottom: 13px;
}
.chg-detail-head {
  padding-block: 6px 16px;
  border-bottom: 1px solid var(--chg-sep);
}
.chg-detail-title {
  flex: 1 1 210px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.chg-detail-title h3 { margin: 0; font-size: 17px; }
.chg-detail-title p { margin: 4px 0 0; }

.chg-sort-bar, .chg-chips, .chg-badge, .chg-tracker-title, .chg-outlet-serial {
  display: flex;
  align-items: center;
  gap: 6px;
}
.chg-chips { flex-wrap: wrap; }
.chg-sort-bar {
  background: var(--chg-panel);
  gap: 3px;
  border-radius: 12px;
  padding: 3px;
}
.chg-sort-btn { flex: 1; padding-inline: clamp(5px, 1.1vw, 14px); }
.chg-sort-btn:hover { color: var(--chg-blue); }
.chg-sort-btn.on {
  background: var(--chg-card-hi);
  color: var(--chg-blue);
  box-shadow: 0 2px 6px rgba(48, 47, 105, .08);
}
.chg-outlet-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(385px, 100%), 1fr));
  gap: 10px;
}
.chg-outlet-row {
  min-width: 0;
  background: var(--chg-card);
  border: 1px solid var(--chg-border);
  border-radius: 14px;
  padding: 13px 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.chg-outlet-row.free {
  background: linear-gradient(105deg, var(--chg-green-soft), var(--chg-card-hi));
  border-color: var(--chg-green-border);
}
.chg-outlet-row .chg-chips:not(:empty) {
  flex-basis: 100%;
  order: 1;
}
.chg-outlet-serial {
  color: var(--chg-text);
  font-size: 14px;
  font-weight: 650;
}
.chg-outlet-status {
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.chg-outlet-status::before {
  content: '';
  border-radius: 50%;
  background: currentColor;
  width: 6px;
  height: 6px;
}
.chg-outlet-row.free :is(.chg-outlet-status, svg) { color: var(--chg-green); }
.chg-outlet-row.busy :is(.chg-outlet-status, svg) { color: var(--chg-blue); }
.chg-outlet-row.broken :is(.chg-outlet-status, svg) { color: var(--chg-red); }
.chg-badge, .chg-pill, .chg-chip {
  font-size: 12px;
  color: var(--chg-sub);
  white-space: nowrap;
  border-radius: 9px;
  padding: 5px 8px;
  font-weight: 600;
}
.chg-badge strong { font-size: 14px; }
.chg-badge.free { color: var(--chg-green); background: var(--chg-green-soft); }
.chg-badge.full { color: var(--chg-red); background: var(--chg-red-soft); }
.chg-badge.busy, .chg-chip.dur { color: var(--chg-blue); background: var(--chg-blue-soft); }
.chg-chip.fee { color: var(--chg-yellow); background: var(--chg-yellow-soft); }
.chg-chip.power { color: var(--chg-sky-ink); background: var(--chg-sky-soft); }
.chg-my-btn {
  margin-inline-start: auto;
  border: 1px solid var(--chg-blue-border);
  color: var(--chg-blue);
  background: var(--chg-card-hi);
}
.chg-my-btn:hover, .chg-my-btn.active { background: var(--chg-blue-soft); }
.chg-my-btn:disabled { cursor: default; }

.chg-tracker {
  border-radius: var(--chg-radius);
  margin-bottom: 15px;
  border: 1px solid var(--chg-blue-border);
  background: linear-gradient(115deg, var(--chg-blue-soft), var(--chg-card-hi));
  padding: 16px;
}
.chg-tracker.abnormal {
  background: linear-gradient(115deg, var(--chg-red-soft), var(--chg-card-hi));
  border-color: var(--chg-red-border);
}
.chg-tracker-title {
  flex: 1 1 210px;
  overflow-wrap: anywhere;
  font-size: 14px;
  font-weight: 700;
}
.chg-tracker-title svg { flex-shrink: 0; color: var(--chg-blue); }
.chg-tracker .chg-mini-btn { background: var(--chg-card-hi); }
.chg-tracker-chart { margin-top: 10px; }
.chg-tracker-chart svg { display: block; width: 100%; height: 116px; margin-top: 5px; }

@media (max-width: 960px) {
  .chg-side-panel { height: auto; max-height: 390px; }
  .chg-side-list { flex: auto; }
}
@media (max-width: 660px) {
  .chg-detail-title { flex-basis: 100%; order: -1; }
  .chg-detail-head, .chg-outlet-summary, .chg-outlet-row { gap: 6px; }
  .chg-detail-head .chg-btn { font-size: 12px; padding-inline: 7px; }
  .chg-sort-bar { width: 100%; }
  .chg-side-item, .chg-card, .chg-outlet-row, .chg-side-head { padding: 12px 10px; }
  .chg-side-item { padding-bottom: 7px; }
}
@media (pointer: coarse) {
  .chg-mini-btn, .chg-my-btn, .chg-sort-btn { min-height: 38px; }
}
@media (prefers-reduced-motion: no-preference) {
  .chg-meter-fill {
    animation: chg-meter-rise .38s cubic-bezier(.22,1,.36,1) both;
    transform-origin: left;
  }
  .chg-mini-btn.accent svg { transition: transform .18s; }
  .chg-card:hover .accent svg, .chg-side-item:hover .accent svg { transform: translateX(2px); }
  .chg-card:hover { transform: translateY(-2px); }
  .chg-my-btn:active, .chg-sort-btn:active { transform: scale(.96); }
}
@keyframes chg-meter-rise { from { transform: scaleX(0); } }
`;
