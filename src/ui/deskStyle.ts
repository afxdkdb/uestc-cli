import { learningAdditionsStyle } from './learningAdditionsStyle.js';
import { settingsStyle } from './settingsStyle.js';
import { roomFinderStyle } from './roomFinderStyle.js';
import { searchStyle } from './searchStyle.js';
import { plannerStyle } from './plannerStyle.js';

import { plusStyle } from './plusStyle.js';

export const deskStyle = String.raw`
${plusStyle}
.mail-panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 12px 15px;
  margin: 15px 0 20px;
}
.mail-panel [hidden],
.campus-pager[hidden] {
  display: none !important;
}
.mail-panel h3,
.broadcast-head h3 {
  margin: 0;
  font-size: 16px;
}
.mail-panel .desk-flex > .tag {
  margin-right: auto;
}
.mail-panel .desk-help:empty {
  display: none;
}
.mail-panel .desk-help {
  margin: 6px 0 0;
}
.mail-connect {
  padding-top: 7px;
}
.mail-connect input {
  min-width: 0;
  width: min(100%, 190px);
}
.mail-connect label {
  min-width: 0;
  max-width: 100%;
}
.mail-connect .desk-flex {
  font-size: 13px;
  align-items: end;
}
.mail-connect .desk-flex span {
  color: var(--muted);
  align-self: center;
}
.campus-pager {
  display: flex;
  gap: 7px;
  align-items: center;
  flex-wrap: wrap;
  padding: 14px 0 2px;
  border-top: 1px solid var(--border);
  margin-top: 8px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.campus-pager .page-count {
  color: var(--muted);
  margin-right: auto;
}
.campus-pager select {
  padding: 7px 6px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 9px;
  color: inherit;
  font: inherit;
}
.campus-pager .desk-btn {
  padding: 6px 11px;
  font-size: 13px;
}
.campus-pager button:disabled {
  opacity: 0.45;
  cursor: default;
}
#view-inbox :is(article, #mailPanel, .broadcast-head, #portalTasks) {
  scroll-margin-top: 95px;
}
#mailPanel .mail-connect .desk-flex {
  gap: 8px;
}
#mailPanel .mail-connect label > .desk-flex {
  margin: 0;
}
#mailPanel input[type='text'] {
  width: 145px;
}
#mailPanel .mail-connect label {
  display: flex;
  gap: 6px;
}
#mailPanel .mail-connect .desk-btn.primary {
  margin-left: auto;
}
#noticeBody {
  overflow-wrap: anywhere;
}
#mailPanel .row {
  display: flex;
  gap: 10px;
}
#mailPanel .row-title:before {
  content: '';
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-right: 8px;
  background: var(--accent);
  border-radius: 50%;
}
#mailPanel .row-sub {
  margin-top: 4px;
}
#portalTasks h3 {
  font-size: 16px;
  margin: 20px 0 10px;
}
@media (max-width: 520px) {
  .campus-pager .page-count {
    order: -1;
    width: 100%;
  }
  .campus-pager select {
    margin-right: auto;
  }
  .campus-pager .desk-btn {
    padding: 6px 8px;
  }
  .mail-panel {
    padding: 10px;
  }
}
html.private .email-row .message-info,
html.private .mail-connect input[type='text'] {
  filter: blur(7px);
  user-select: none;
}

.desk-bar,
.desk-flex,
.desk-stats,
.desk-head,
.desk-updates {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.desk-bar {
  margin: 0 0 var(--gap);
  gap: 8px;
}
.desk-bar button,
.desk-head button,
.desk-btn,
.desk-line button {
  font: inherit;
  color: var(--sub);
  font-weight: 600;
  background: var(--surface-alt);
  padding: 8px 13px;
  min-height: 40px;
  border-radius: 12px;
  transition:
    transform 0.18s,
    background 0.18s;
}
.desk-bar button {
  background: var(--surface);
  border: 1px solid var(--border);
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 1;
  justify-content: center;
  white-space: nowrap;
}
.desk-bar .ic {
  color: var(--accent-text);
  width: 18px;
  height: 18px;
}
.desk-bar button:nth-child(2) .ic {
  color: var(--sky-ink);
}
.desk-bar button:nth-child(3) .ic {
  color: var(--ok);
}
.desk-bar button:nth-child(4) .ic {
  color: var(--warn);
}
#main:not([data-page='today']) #electResults { display:none; }
.election-area { display: grid; gap: 14px; min-width: 0; }
.election-area > .desk-help { margin: 0; }
.election-local { font-size:13px; color:var(--sub); }
.election-local summary { cursor:pointer; color:var(--accent-text); font-weight:600; }
.election-local[open] {padding:15px; background:var(--surface-alt);border-radius:14px}
.election-local summary + p {margin:10px 0 0}
.election-local .link {font-size:14px;display:inline-flex;align-items:center;margin-right:10px}
.election-local textarea {display:block; width:100%; resize:vertical; padding:10px; border:1px solid var(--border);
  background:var(--surface); color:var(--text); font:inherit; border-radius:10px; margin-top:8px;}
.election-local .desk-flex:last-child {margin-bottom:0}
.election-bar {
  display: grid;
  grid-template-columns: minmax(0,1fr) minmax(0,1.2fr) auto;
  align-items: center;
  gap: 10px;
}
#deskContent .election-bar :is(input,select) { width:100%; font-size:14px; }
.election-area .election-refresh:not([hidden]) {
  display:inline-flex; align-items:center; justify-content:center; gap:7px;
  background:var(--action); color:white; font-size:14px; min-height:40px; padding-inline:16px;
}
.election-refresh svg {width:17px;height:17px}
.election-coverage {
  padding:11px 15px; background:var(--surface-alt); border-radius:14px;
  font-size:13px; color:var(--sub);
}
.election-coverage summary {cursor:pointer;color:var(--accent-text);font-weight:650}
.election-terms {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,176px),1fr));gap:7px;margin-top:10px}
.election-terms > div {display:flex;align-items:center;justify-content:space-between;background:var(--surface);padding:8px;border-radius:9px}
.election-terms b {font-size:12px;color:var(--ink)}
.election-missing {--soft:var(--surface-alt); --ink:var(--sub)}
.election-groups:not([hidden]) {
  display:flex; width:fit-content; max-width:100%; padding:4px; background:var(--surface-alt); border-radius:14px;
}
.election-groups button {font-size:13px;padding:8px 14px;min-height:36px;line-height:1.5;background:none}
.election-groups button[aria-pressed=true] {
  color:var(--accent-text); background:var(--surface); box-shadow:0 2px 7px #34417514;
}
.election-elsewhere:not([hidden]) {display:grid;gap:7px;min-width:0}
.election-elsewhere button {
  display:flex;align-items:center;gap:9px;background:var(--accent-soft);color:var(--accent-text);text-align:left;
  overflow-wrap:anywhere;font-size:13px;padding:13px;min-width:0
}
.election-elsewhere .ic {flex:none;width:17px;height:17px}
.election-elsewhere .ic:last-child {margin-left:auto}
.election-filters:not([hidden]) { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:7px; }
.election-filters .election-filter {
  display:flex; align-items:center; justify-content:space-between; gap:6px; min-height:62px;
  padding:9px 8px; border-radius:14px; background:var(--soft); color:var(--ink);
  font-size:14px; font-weight:600; border:2px solid transparent; transition:transform .16s, border-color .16s;
}
.election-filter b {font-size:20px; font-variant-numeric:tabular-nums}
.election-filter[aria-pressed=true] {border-color:currentColor}
.election-list { min-width:0; }
.election-row {border-bottom:1px solid var(--border)}
.election-row summary {
  display:grid; grid-template-columns:minmax(0,1fr) auto 18px; align-items:center;
  list-style:none; padding:16px 10px; gap:18px; border-radius:12px; cursor:pointer;
}
.election-row summary::-webkit-details-marker {display:none}
.election-row summary:hover, .election-row[open] {background:var(--surface-alt)}
.election-row[open] {border-radius:14px}
.election-row summary svg {height:17px;width:17px;color:var(--sub);transition:transform .2s}
.election-row[open] summary svg {transform:rotate(180deg)}
.election-info {display:grid; gap:5px; overflow-wrap:anywhere}
.election-info small,.election-event {color:var(--sub);font-size:13px;line-height:1.6}
.election-status,.election-changed {
  border-radius:9px; font-size:13px; font-weight:600; background:var(--soft); color:var(--ink); padding:6px 11px;
}
.election-changed {margin-left:8px; font-size:11px; padding:3px 6px; background:var(--accent-soft); color:var(--accent-text)}
.election-history {padding:0 15px 14px; font-size:14px}
.election-history strong {display:block; margin-bottom:9px; color:var(--ink)}
.election-event {display:flex; gap:4px 16px; flex-wrap:wrap; padding:5px 0 5px 15px; align-items:center; position:relative}
.election-event::before {content:''; position:absolute; top:12px; left:0; width:6px; height:6px; border-radius:50%; background:var(--ink)}
.election-event time {font-variant-numeric:tabular-nums}
@media (prefers-reduced-motion:no-preference) {
  .election-filter:hover {transform:translateY(-2px)}
  .election-refresh[aria-busy=true] svg {animation:election-turn 1.2s linear infinite}
  .election-row[open] .election-history {animation:rise .2s ease-out}
}
@keyframes election-turn {to {transform:rotate(360deg)}}
@media(max-width:980px) {
  .election-filters:not([hidden]) {grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
  .election-filter[data-status=unavailable] {grid-column:span 2}
  .election-filters .election-filter {min-height:46px;padding:6px 10px;font-size:13px}
  .election-filter b {font-size:18px}
}
@media(max-width:610px) {
  #main[data-page=today] .actions:has(#electResults):has(#btnSync:not([hidden])) {display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
  #main[data-page=today] .actions:has(#electResults):has(#btnSync[hidden]) .btn {flex:1;padding-inline:5px}
  #main[data-page=today] .actions:has(#electResults) #status {grid-column:1/-1}
  .election-bar {grid-template-columns:minmax(0,1fr) auto;gap:7px}
  .election-bar > :is(.cselect,select) {grid-column:1/-1;grid-row:1;width:100%}
  .election-bar input {grid-column:1;grid-row:2}
  .election-bar .election-refresh {padding-inline:10px;font-size:13px}
  .election-groups button {padding:6px 9px;font-size:12px}
  .election-filters .election-filter {padding:5px 3px;gap:3px;justify-content:center;flex-wrap:wrap;font-size:12px}
  .election-filters .election-filter:not([data-status=unavailable]) {flex-direction:column;line-height:1.3}
  .election-row summary {padding:14px 4px;gap:7px}
  .election-status {font-size:12px; padding:5px 7px}
  .election-info {font-size:14px}
  .election-info small {font-size:12px}
}
#campusDesk {
  width: min(1040px, 95vw);
  max-width: 100%;
  height: min(815px, 92dvh);
  max-height: 95dvh;
  border: 1px solid var(--border);
  border-radius: 24px;
  background: var(--surface);
  color: var(--text);
  margin: auto;
  padding: 0;
  overflow: hidden;
  box-shadow: 0 24px 100px #10163633;
}
#campusDesk[open] {
  display: flex;
  flex-direction: column;
}
#campusDesk::backdrop {
  background: rgba(25, 33, 59, 0.34);
  backdrop-filter: blur(6px);
}
body:has(#campusDesk[open]) {
  overflow: hidden;
}
.desk-head {
  padding: 14px 22px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
  gap: 6px;
}
.desk-head button {
  background: transparent;
  font-size: 14px;
}
.desk-head .desk-selected,
.desk-btn.selected,
.desk-bar button:hover,
.desk-line button:hover {
  background: var(--accent-soft);
  color: var(--accent-text);
}
.desk-btn.primary {
  background: var(--action);
  color: white;
}
.desk-btn:hover,
.desk-bar button:hover,
.desk-head button:hover {
  transform: translateY(-2px);
  box-shadow: 0 3px 12px #20386312;
}
.desk-btn:active,
.desk-bar button:active {
  transform: translateY(1px);
}
.desk-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.desk-head #deskClose {
  margin-left: auto;
  background: var(--surface-alt);
}
#deskContent {
  padding: 22px 28px 32px;
  overflow: auto;
  overscroll-behavior: contain;
  min-height: 0;
}
#deskContent h2 {
  margin: 0 0 16px;
  font-size: 23px;
}
#deskContent h3 {
  font-size: 16px;
  margin: 19px 0 10px;
}
.desk-flex {
  margin: 10px 0;
}
.desk-flex label,
.desk-box label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  color: var(--sub);
  font-size: 14px;
}
.desk-flex input,
.desk-flex select,
#deskContent input,
#deskContent select {
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text);
  width: auto;
  min-width: 0;
  max-width: 100%;
  height: 40px;
  font: inherit;
  padding: 6px 10px;
  accent-color: var(--action);
}
#deskContent input[type='number'] {
  width: 98px;
}
#deskContent input[type='checkbox'],
.desk-flex input[type='checkbox'] {
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  width: 40px;
  height: 22px;
  border-radius: 999px;
  border: 0;
  padding: 2px;
  background: color-mix(in srgb, var(--aux) 55%, var(--border));
  cursor: pointer;
  flex: none;
  transition: background-color var(--t-switch) var(--ease-out);
}
#deskContent input[type='checkbox']::before,
.desk-flex input[type='checkbox']::before {
  content: '';
  display: block;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 4px rgba(25, 33, 59, 0.24);
  transition:
    transform var(--t-switch) var(--ease-spring),
    width var(--t-tap) var(--ease-out);
}
#deskContent input[type='checkbox']:checked,
.desk-flex input[type='checkbox']:checked {
  background: var(--action);
}
#deskContent input[type='checkbox']:active::before,
.desk-flex input[type='checkbox']:active::before {
  width: 22px;
}
#deskContent input[type='checkbox']:checked::before,
.desk-flex input[type='checkbox']:checked::before {
  transform: translateX(18px);
}
#deskContent input[type='checkbox']:checked:active::before,
.desk-flex input[type='checkbox']:checked:active::before {
  transform: translateX(14px);
}
#deskContent input[type='search'],
.desk-flex input[type='search'] {
  flex: 1;
  min-width: min(155px, 100%);
  max-width: 100%;
}
.desk-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(132px, 1fr));
  margin: 18px 0;
}
.desk-stats > div,
.desk-box,
#nowStrip {
  padding: 16px;
  border-radius: 16px;
  background: var(--accent-soft);
  min-width: 0;
  overflow-wrap: anywhere;
}
.desk-stats > div:nth-child(2) {
  background: var(--sky);
}
.desk-stats > div:nth-child(3) {
  background: var(--mint);
}
.desk-stats > div:nth-child(4) {
  background: var(--sun);
}
.desk-stats b {
  font-size: 23px;
  display: block;
}
.desk-box {
  background: var(--surface-alt);
  margin: 12px 0;
}
.desk-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.desk-pair > * {
  min-width: 0;
}
.desk-line {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 2px;
  border-bottom: 1px solid var(--border);
  overflow-wrap: anywhere;
  text-align: left;
  width: 100%;
  color: inherit;
  flex-wrap: wrap;
}
.desk-line > div:first-child {
  min-width: 100px;
  flex: 1;
}
.desk-line strong,
.desk-line small {
  display: block;
}
.desk-line small,
.desk-help {
  color: var(--muted);
  font-size: 13px;
}
.desk-help {
  margin: 8px 0;
}
.desk-warn {
  color: var(--warn);
  font-size: 14px;
}
.desk-error {
  color: var(--danger);
}
.grade-controls,
.grade-heading,
.grade-controls button,
.grade-heading button,
.grade-search {
  display: flex;
  align-items: center;
  gap: 8px;
}
.grade-controls {
  position: sticky;
  top: -22px;
  z-index: 1;
  padding: 10px 0;
  background: var(--surface);
  flex-wrap: wrap;
}
.grade-controls button,
.grade-heading button {
  justify-content: center;
  white-space: nowrap;
}
.grade-controls button .ic,
.grade-heading button .ic {
  width: 16px;
  height: 16px;
}
.grade-search {
  flex: 1 0 230px;
  position: relative;
}
.grade-search .ic {
  position: absolute;
  left: 12px;
  color: var(--muted);
  pointer-events: none;
}
#deskContent .grade-search input[type='search'] {
  padding-left: 38px;
  min-width: 0;
}
.grade-term {
  margin: 0 0 20px;
  border: 1px solid var(--border);
  border-radius: 16px;
  overflow: hidden;
}
.grade-heading {
  min-height: 56px;
  padding: 10px 16px;
  flex-wrap: wrap;
}
.grade-heading strong {
  font-size: 16px;
}
.grade-heading span {
  color: var(--muted);
  font-size: 13px;
}
.grade-heading button {
  margin-left: auto;
  min-height: 34px;
  padding: 6px 10px;
  font-size: 13px;
  gap: 3px;
}
.grade-table th,
.grade-table td {
  padding: 10px 12px;
  text-align: center;
  white-space: nowrap;
  color: var(--sub);
  border-top: 1px solid var(--border);
}
.grade-table thead th {
  background: var(--surface-alt);
  font-size: 13px;
  font-weight: 600;
}
.grade-table tr > :is(:first-child, :nth-child(2)) {
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
}
.grade-table tr > :first-child {
  width: 32%;
  padding-left: 16px;
}
.grade-table tr > :nth-child(2) {
  width: 24%;
  font-size: 13px;
}
.grade-table tbody th {
  color: var(--text);
  font-weight: 600;
}
.grade-table tbody tr:hover {
  background: var(--surface-alt);
}
.grade-table small {
  display: block;
  font-size: 12px;
  font-weight: 400;
  margin-top: 2px;
  color: var(--muted);
}
.grade-score {
  color: var(--accent-text);
  font-size: 16px;
  font-weight: 700;
}
.grade-analysis summary {
  color: var(--accent-text);
  font-weight: 600;
  cursor: pointer;
  padding: 10px 0;
}
.grade-empty {
  display: grid;
  justify-items: center;
  gap: 8px;
}
@media (max-width: 950px) {
  .grade-search {
    flex-basis: 100%;
  }
  .grade-controls select:first-of-type {
    flex: 1;
  }
  .grade-table th,
  .grade-table td {
    padding-inline: 7px;
  }
}
@media (max-width: 760px) {
  .grade-controls {
    top: -16px;
  }
  .grade-controls button {
    flex: 1;
  }
  .grade-controls select:first-of-type {
    flex-basis: 50%;
  }
  .grade-heading {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 2px;
    padding: 12px;
    background: var(--surface-alt);
  }
  .grade-heading strong {
    font-size: 14px;
  }
  .grade-heading span {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  .grade-heading button {
    grid-column: 2;
    grid-row: 1;
  }
  .grade-table thead {
    position: absolute;
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
  .grade-table,
  .grade-table tbody {
    display: block;
  }
  .grade-table tbody tr {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    border-top: 1px solid var(--border);
    gap: 9px;
    padding: 12px;
  }
  .grade-table tbody tr > :is(:first-child, :nth-child(2)) {
    width: 100%;
    grid-column: 1 / -1;
    padding: 0;
  }
  .grade-table tbody tr > :nth-child(2) {
    margin-top: -5px;
    color: var(--muted);
  }
  .grade-table tbody tr > * {
    border: none;
    padding: 0;
    text-align: left;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .grade-table td:not(:nth-child(2))::before {
    display: block;
    content: attr(data-label);
    font-size: 12px;
    color: var(--muted);
  }
}
@media (max-width: 354px) {
  .grade-heading button {
    padding: 5px 7px;
  }
  .grade-heading button .ic {
    display: none;
  }
}
.desk-scroll {
  overflow: auto;
  max-height: 430px;
}
.desk-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
  text-align: left;
}
.desk-table td,
.desk-table th {
  padding: 10px;
  border-bottom: 1px solid var(--border);
  white-space: nowrap;
}
.desk-table th {
  position: sticky;
  top: 0;
  background: var(--surface-alt);
  color: var(--sub);
}
.desk-plot {
  display: block;
  width: 100%;
  max-height: 200px;
}
#nowStrip {
  display: flex;
  align-items: center;
  gap: 15px;
  justify-content: space-between;
  background: linear-gradient(100deg, var(--sky), var(--mint));
  margin-bottom: var(--gap);
}
#nowStrip > div {
  flex: 1;
}
#nowStrip progress {
  max-width: 100%;
  width: 100%;
  height: 7px;
  accent-color: var(--ok);
}
#nowStrip b {
  display: block;
  font-size: 16px;
}
#nowStrip small {
  color: var(--sub);
}
#nowStrip .desk-btn {
  background: var(--surface);
}
#deskLive {
  color: var(--accent-text);
  font-size: 13px;
  padding: 0 20px;
}
#deskLive:not(:empty) {
  padding-block: 8px;
  background: var(--accent-soft);
}
#deskPrivate, .privacy-note, .privacy-dots {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
#deskPrivate svg, .privacy-note svg { width: 1.12em; height: 1.12em; }
#deskPrivate[aria-pressed='true'] {
  background: var(--accent-soft);
  color: var(--accent-text);
}
.privacy-dots {
  margin: 8px 0 9px;
  height: 1.2em;
  font-size: clamp(21px, 2.25vw, 35px);
  gap: .22em;
  color: var(--ink);
}
.privacy-dots i {
  width: .33em;
  height: .33em;
  background: currentColor;
  border-radius: 50%;
}
.privacy-note {
  color: var(--ink);
  font-size: clamp(11px, .92vw, 13px);
  font-weight: 550;
  margin-top: auto;
}
@media (prefers-reduced-motion: no-preference) {
  .tile:is(:hover, :focus-visible) .privacy-dots i { animation: privacy-wave .36s ease-in-out var(--wave-delay, 0ms); }
  .privacy-dots i:nth-child(2) { --wave-delay: 45ms; }
  .privacy-dots i:nth-child(3) { --wave-delay: 90ms; }
  .privacy-dots i:nth-child(4) { --wave-delay: 135ms; }
  .privacy-dots i:nth-child(5) { --wave-delay: 180ms; }
}
@keyframes privacy-wave { 50% { transform: translateY(-.15em); } }
#deskTools {
  margin: 8px 0 0;
}
#deskTools button {
  font-size: 13px;
  padding: 6px 8px;
  min-height: 34px;
}
.desk-room {
  border-radius: 12px;
  padding: 10px 14px;
  background: var(--mint);
  color: var(--ok);
  font-weight: 600;
}
.desk-room.unknown {
  background: var(--sun);
  color: var(--warn);
}
.desk-room.taken {
  background: var(--danger-soft);
  color: var(--danger);
}
.desk-updates {
  padding: 12px 0;
  color: var(--muted);
  font-size: 13px;
}
.desk-updates button {
  padding: 5px 9px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 9px;
  color: var(--sub);
  font-size: 12px;
}
.desk-updates button:hover {
  color: var(--accent-text);
  background: var(--accent-soft);
}
.desk-updates {
  margin: -8px 0 5px;
}
#nowStrip progress {
  border: 0;
  border-radius: 9px;
  overflow: hidden;
  background: var(--surface);
}
#nowStrip progress::-webkit-progress-bar {
  background: var(--surface);
}
#nowStrip progress::-webkit-progress-value {
  background: var(--ok);
  border-radius: 9px;
  transition: width var(--t-data) var(--ease-out);
}
#deskNoticeFilters input[type='date'] {
  max-width: 145px;
}
#loginBar[hidden],
#loginQr[hidden] {
  display: none;
}
#deskNoticeFilters {
  font-size: 13px;
  gap: 6px;
}
#deskNoticeFilters select,
#deskNoticeFilters input {
  max-width: 100%;
  padding: 5px 8px;
}
.desk-saved {
  color: var(--accent-text);
}
#kpiStrip.edit-layout {
  grid-auto-flow: row dense;
}
#kpiStrip .tile.wide {
  grid-column: span 2;
}
#kpiStrip .tile.compact {
  min-height: 92px;
  padding: 10px;
}
#kpiStrip .tile.compact .kpi-sub {
  display: none;
}
#kpiStrip .tile.compact .kpi-val {
  font-size: 21px;
}
#kpiStrip .tile[draggable='true'] {
  cursor: grab;
}
.tt-block.live-class {
  box-shadow: inset 0 0 0 2px var(--accent);
  position: relative;
}
.tt-block.live-class:after {
  content: '';
  position: absolute;
  top: var(--live-pos);
  left: 0;
  right: 0;
  height: 2px;
  background: var(--danger);
}
html[data-accent='blue'] {
  --accent: #3c84cb;
  --action: #256ab1;
  --accent-text: var(--sky-ink);
  --accent-soft: var(--sky);
}
html[data-accent='green'] {
  --accent: #229e82;
  --action: #117b64;
  --accent-text: var(--ok);
  --accent-soft: var(--mint);
}
html[data-accent='gold'] {
  --accent: #d3912e;
  --action: #97560f;
  --accent-text: var(--warn);
  --accent-soft: var(--sun);
}
html[data-paper='sky'] {
  --bg: var(--sky);
}
html[data-paper='mint'] {
  --bg: var(--mint);
}
html[data-paper='sun'] {
  --bg: var(--sun);
}
html[data-paper='purple'] {
  --bg: var(--accent-soft);
}
html[data-font='large'] body {
  zoom: 1.09;
}
html[data-font='small'] body {
  zoom: 0.94;
}
html.private
  :is(
    #profile,
    #wallet,
    #energyReadout,
    #powerChartBox,
    #powerTrendSummary,
    #powerHistoryTable,
    #view-power .row,
    #alertDot,
    #alertsBox,
    #hot,
    .desk-sensitive,
    #kpiStrip .tile:nth-child(-n + 2) .kpi-val,
    #kpiStrip .tile:nth-child(-n + 2) .kpi-sub
  ) {
  visibility: hidden;
}
html.private :is(#examFocus, #hot, #kpiStrip .tile:nth-child(-n + 2) .mini-trend) {
  display: none;
}
html.private :is(#wallet, #energyReadout, .desk-sensitive, #kpiStrip .tile:nth-child(-n + 2)) {
  user-select: none;
}
@media (max-width: 760px) {
  .desk-bar {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
  }
  .desk-bar button {
    padding: 6px 4px;
    font-size: 13px;
    gap: 4px;
    min-height: 44px;
  }
  .desk-head {
    padding: 9px;
    gap: 2px;
  }
  .desk-head button {
    font-size: 13px;
    padding: 6px 9px;
    min-height: 42px;
  }
  #campusDesk {
    width: 100%;
    max-height: 100dvh;
    height: 100dvh;
    border: 0;
    border-radius: 0;
  }
  #deskContent {
    padding: 16px;
  }
  .desk-pair {
    grid-template-columns: 1fr;
    gap: 0;
  }
  .desk-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .desk-box {
    padding: 12px;
  }
  #nowStrip {
    align-items: stretch;
    flex-direction: column;
    gap: 7px;
  }
  #kpiStrip .tile.wide {
    grid-column: span 2;
  }
}
@media (prefers-reduced-motion: reduce) {
  #campusDesk[open] {
    animation: none;
  }
  .desk-bar button,
  .desk-btn {
    transition: none;
  }
}
.desk-inline-form {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.desk-inline-form .input {
  flex: 1 1 180px;
  min-width: 0;
}
.desk-link-btn {
  background: none;
  border: 0;
  padding: 0;
  color: var(--accent);
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.desk-link-btn:hover {
  text-decoration: underline;
}
.desk-detail-box {
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 12px 14px;
  margin-bottom: 12px;
  background: var(--surface-2, var(--surface));
  display: grid;
  gap: 6px;
}
.desk-detail-p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
}
.desk-ext-link {
  color: var(--accent);
  font-size: 13px;
  text-decoration: underline;
  word-break: break-all;
}

/* 扩展面板卡片（campusExtensions） */
.desk-card {
  display: grid;
  gap: 12px;
}
.desk-card .card-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}
.desk-card .card-head > div {
  min-width: 0;
  flex: 1 1 200px;
}
.desk-card .card-title {
  margin: 0;
  font-size: 16px;
}
.desk-card .card-sub {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--muted);
}
.desk-card .btn-sm {
  padding: 0 12px;
  min-height: 34px;
  font-size: 13px;
}
.desk-card .btn-ghost:hover {
  background: var(--accent-soft);
  color: var(--accent-text);
}
.desk-card .btn-ghost.is-cancel {
  background: var(--danger-soft);
  color: var(--danger);
}
.desk-card .btn:disabled {
  opacity: 0.55;
  cursor: default;
}
.desk-card .input {
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  min-height: 38px;
  padding: 6px 10px;
  min-width: 0;
  max-width: 100%;
}
.desk-body {
  display: grid;
  gap: 8px;
  font-size: 14px;
  min-width: 0;
}
.muted {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}
.desk-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 0;
  border-bottom: 1px dashed var(--border);
}
.desk-row:last-child {
  border-bottom: 0;
}
.desk-key {
  flex: none;
  max-width: 55%;
  font-size: 13px;
  color: var(--muted);
  overflow-wrap: anywhere;
}
.desk-val {
  text-align: right;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.desk-list {
  display: grid;
  gap: 8px;
}
.desk-item {
  display: grid;
  gap: 4px;
  padding: 9px 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface-alt);
  min-width: 0;
}
.desk-item-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.desk-item-title {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.pill,
.desk-badge,
.desk-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}
.pill,
.desk-badge {
  background: var(--accent-soft);
  color: var(--accent-text);
}
.desk-badge-ok {
  background: var(--mint);
  color: var(--ok);
}
.desk-badge-warn {
  background: var(--sun);
  color: var(--warn);
}
.desk-tag {
  background: var(--sky);
  color: var(--sky-ink);
}
.desk-tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.desk-kpi-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(112px, 1fr));
  gap: 8px;
}
.desk-kpi {
  display: grid;
  gap: 3px;
  align-content: start;
  padding: 9px 11px;
  border-radius: 12px;
  background: var(--surface-alt);
  min-width: 0;
}
.desk-kpi-label {
  font-size: 12px;
  color: var(--muted);
}
.desk-kpi-val {
  font-size: 18px;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.desk-progress {
  width: 100%;
  height: 8px;
  border: 0;
  border-radius: 9px;
  overflow: hidden;
  background: var(--surface-alt);
  accent-color: var(--accent);
}
.desk-progress::-webkit-progress-bar {
  background: var(--surface-alt);
  border-radius: 9px;
}
.desk-progress::-webkit-progress-value {
  background: var(--accent);
  border-radius: 9px;
}
.desk-progress::-moz-progress-bar {
  background: var(--accent);
  border-radius: 9px;
}
.desk-tree {
  display: grid;
  gap: 8px;
}
.desk-details {
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface-alt);
  padding: 0 12px;
}
.desk-details > summary {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 9px 0;
  cursor: pointer;
  list-style: none;
}
.desk-details > summary::-webkit-details-marker {
  display: none;
}
.desk-details > summary::before {
  content: '▸';
  font-size: 12px;
  color: var(--muted);
}
.desk-details[open] > summary::before {
  content: '▾';
}
.desk-summary-title {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.desk-summary-meta {
  margin-left: auto;
  font-size: 13px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.desk-details > .desk-progress {
  margin: 0 0 8px;
}
.desk-sublist {
  display: grid;
  gap: 2px;
  padding-bottom: 8px;
}
@media (max-width: 560px) {
  .desk-card .card-head .btn {
    width: 100%;
  }
  .desk-kpi-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .desk-row {
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }
  .desk-key {
    max-width: 100%;
  }
  .desk-val {
    text-align: left;
  }
  .desk-summary-meta {
    margin-left: 0;
    width: 100%;
  }
}
${plannerStyle}
${learningAdditionsStyle}
${searchStyle}
${roomFinderStyle}
${settingsStyle}
/* The same surfaces, tints and type scale as the campus cards. */
#editHomeRegion:not([hidden]){border:1px solid var(--border);background:linear-gradient(118deg,var(--accent-soft),var(--surface) 72%);padding:clamp(12px,2vw,22px);border-radius:22px;margin-block:14px}
.workspace-title,.workspace-slot label,.workspace-slot .desk-flex{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.workspace-title>strong{font-size:18px}
.workspace-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:14px 0 9px}
.workspace-slot{background:var(--surface);min-width:0;border:1px solid var(--border);padding:14px;border-radius:16px;cursor:grab}
.workspace-slot label{font-weight:700;margin:0 0 10px}
.workspace-slot .desk-btn{padding:6px 9px;min-height:36px}
.workspace-slot .ic{width:16px;height:16px}
.workspace-slot:has(input:not(:checked)){opacity:.72;border-style:dashed}
.home-editing .tile{outline:2px dashed var(--accent);outline-offset:-3px;pointer-events:none}
#dayPreview .upcoming-track{display:grid;flex-basis:100%;grid-template-columns:repeat(auto-fit,minmax(min(100%,110px),1fr));gap:9px}
.upcoming-track .track-entry{--rail:var(--accent);position:relative;min-width:0;text-align:left;border-radius:13px;display:grid;justify-items:start;gap:3px;overflow:hidden;padding:10px 12px 11px 15px;background:var(--surface-alt);color:var(--text);white-space:normal}
.upcoming-track .track-entry:before{content:"";position:absolute;left:0;top:13px;bottom:13px;width:3px;border-radius:5px;background:var(--rail)}
.upcoming-track [data-type=exam]{--rail:#df8b17}
.upcoming-track [data-type=task]{--rail:#13a78a}
.track-entry time{font-size:13px;color:var(--accent-text);font-weight:750;font-variant-numeric:tabular-nums}
.track-entry strong,.track-entry small{max-width:100%;text-overflow:ellipsis;overflow:hidden;white-space:nowrap}
.track-entry strong{font-size:14px}
.service-progress,.service-track,.notice-digest{flex-basis:100%;background:var(--surface-alt);border-radius:15px;padding:14px 16px;line-height:1.65;overflow-wrap:anywhere;min-width:0}
.notice-digest p{white-space:pre-line;text-align:left}
.service-track label,.service-progress small{display:block;margin:9px 0}
.service-track textarea{width:100%;background:var(--surface);border-radius:12px;border:1px solid var(--border);padding:10px;color:var(--text)}
.service-track summary,.notice-digest summary{font-weight:650;color:var(--accent-text);cursor:pointer}
.sheet-pull{display:none}
@media (max-width:900px){.workspace-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:720px){
  #campusDesk .sheet-pull{display:grid;place-items:center;touch-action:none;flex:0 0 25px;width:94px;border:0;background:transparent;padding:0;align-self:center;cursor:grab}
  .sheet-pull:after{content:"";width:44px;height:5px;background:var(--border);border-radius:9px}
  .workspace-grid{gap:7px}.workspace-slot{padding:9px}
  .workspace-slot .desk-btn{padding:4px;min-width:28px;font-size:12px}
  .workspace-slot .desk-flex{gap:3px}
  .week-overview .section-head{flex-wrap:wrap;gap:6px}
}
@media (prefers-reduced-motion:no-preference){
  html:not([data-motion=off]) :is(.workspace-slot,.track-entry,.rf-longest){transition:transform .19s ease,border-color .19s ease,box-shadow .19s ease}
  html:not([data-motion=off]) :is(.workspace-slot,.track-entry):hover{transform:translateY(-2px);box-shadow:0 6px 16px #4d47ac14;border-color:var(--accent)}
  html:not([data-motion=off]) :is(.workspace-slot,.track-entry):active{transform:scale(.98)}
  html:not([data-motion=off]) :is(#editHomeRegion:not([hidden]),.rf-longest,.upcoming-track,.service-track[open],.notice-digest[open]){animation:campusReveal .26s cubic-bezier(.2,.8,.3,1)}
}
@keyframes campusReveal{from{opacity:.35;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}`;
