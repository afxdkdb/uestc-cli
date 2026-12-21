export const upgradesStyle = String.raw`
#examFocus:not([hidden]) {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: clamp(14px, 3vw, 44px);
  padding: 21px 26px;
  border: 1px solid color-mix(in srgb, var(--accent) 17%, var(--border));
  border-radius: 22px;
  background: linear-gradient(115deg, var(--accent-soft), var(--surface) 59%, var(--sky));
  margin: 0 0 18px;
  line-height: 1.55;
}
#examFocus div {
  min-width: 0;
  overflow-wrap: anywhere;
}
#examFocus strong,
#examFocus small {
  display: block;
}
#examFocus b,
#examFocus small {
  color: var(--sub);
  font-size: 13px;
}
#examFocus strong {
  font-size: clamp(17px, 1.4vw, 23px);
  letter-spacing: -0.02em;
}
#examFocus div:first-child strong {
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}
#examFocus button,
.plan-actions button {
  border-radius: 12px;
  padding: 9px 13px;
  color: var(--accent);
  background: var(--surface);
  border: 1px solid var(--border);
  font-weight: 600;
}
.plan-actions {
  margin: 0 0 12px;
}
.plan-actions button {
  font-size: 13px;
  padding: 6px 11px;
}
#lessonChanges {
  background: var(--sun);
  color: var(--text);
}
.tt-block.next-class {
  box-shadow: inset 0 0 0 2px var(--accent);
  outline: 1px dashed var(--accent);
  outline-offset: 2px;
}
.tt-table td.today-col {
  background: color-mix(in srgb, var(--accent-soft) 45%, transparent);
}
.tile.updating .kpi-val.small {
  background: var(--surface);
  color: transparent;
  width: 46%;
  border-radius: 8px;
  opacity: 0.65;
}
.tile.updating::after {
  content: '';
  position: absolute;
  left: 12%;
  right: 12%;
  height: 3px;
  bottom: 4px;
  border-radius: 10px;
  background: linear-gradient(90deg, transparent, var(--accent), transparent);
  background-size: 200% 100%;
}
.mini-trend {
  position: absolute;
  right: 8%;
  bottom: 11%;
  width: 19%;
  height: 17px;
  opacity: 0.7;
  pointer-events: none;
}
.tile:has(.mini-trend) .kpi-sub {
  max-width: 68%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
#campusDesk progress {
  max-width: 100%;
  height: 9px;
  accent-color: var(--accent);
}
#campusDesk .center summary {
  cursor: pointer;
  font-weight: 650;
  color: var(--accent);
  padding: 6px 0;
}
#campusDesk .center[open] summary {
  margin-bottom: 14px;
}
.distribution {
  display: flex;
  gap: 5px;
  height: 164px;
  align-items: end;
  justify-content: space-evenly;
  background: var(--surface-alt);
  border-radius: 16px;
  padding: 14px 8px;
  margin: 10px 0;
}
.distribution div {
  display: grid;
  gap: 6px;
  text-align: center;
  font-size: 13px;
  flex: 1;
  min-width: 0;
}
.distribution span {
  display: block;
  margin: auto;
  width: min(48px, 75%);
  border-radius: 6px 6px 2px 2px;
  background: var(--accent);
  opacity: 0.77;
}
.distribution div:nth-child(1) span {
  background: #e88c79;
}
.distribution div:nth-child(2) span {
  background: #edb352;
}
.distribution div:nth-child(3) span {
  background: #6ca7f2;
}
.distribution div:last-child span {
  background: #31b498;
}
.grade-table thead button {
  border: 0;
  background: transparent;
  font: inherit;
  color: inherit;
  font-weight: 650;
  padding: 5px 0;
  cursor: pointer;
  white-space: nowrap;
}
.grade-table thead button:hover,
.grade-table thead [aria-sort] button {
  color: var(--accent);
}
.grade-term .grade-table .grade-score {
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
.grade-table .grade-score.low {
  color: #c64542;
  background: color-mix(in srgb, #e66a6c 10%, transparent);
}
.grade-table .grade-score.high {
  color: #007e61;
  background: var(--mint);
}
.grade-table .grade-score.good {
  color: #235fac;
  background: var(--sky);
}
[data-theme='dark'] .grade-table .grade-score.low {
  color: #ff9894;
}
[data-theme='dark'] .grade-table .grade-score.good {
  color: #95c9ff;
}
[data-theme='dark'] .grade-table .grade-score.high {
  color: #6fdeb6;
}
.grade-table tr.fresh,
.grade-table tr.new-mark {
  background: var(--sun);
}
@media (min-width: 761px) {
  .grade-term {
    overflow: clip;
  }
  .grade-term .desk-scroll,
  .grade-term .grade-scroll {
    max-height: min(480px, 56vh);
    overflow: auto;
  }
  .grade-table thead th {
    position: sticky;
    top: 0;
    z-index: 2;
    box-shadow: 0 1px var(--border);
  }
}
.heat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(248px, 100%), 1fr));
  gap: 14px;
}
.heat-grid h4 {
  margin: 0 0 12px;
}
.heat {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
  text-align: center;
}
.heat button {
  min-height: 30px;
  border-radius: 7px;
  font: inherit;
  font-size: 12px;
  background: var(--surface);
  border: none;
  color: var(--sub);
  cursor: pointer;
}
.heat .heat-1 {
  background: var(--accent-soft);
}
.heat .heat-2 {
  background: #c9c3ff;
  color: #383368;
}
.heat .heat-3 {
  background: #978de4;
  color: #131038;
}
.heat .heat-4 {
  background: #6553c9;
  color: white;
}
#readerList {
  display: none;
}
@media (min-width: 940px) {
  #noticeDialog[open]:has(#readerList:not([hidden])) {
    display: grid;
    grid-template-columns: minmax(230px, 28%) 1fr;
    grid-template-rows: auto minmax(0, 1fr);
    width: min(1100px, 92vw);
    max-width: 92vw;
    height: min(780px, 83vh);
    max-height: 83vh;
    overflow: hidden;
  }
  #noticeDialog .notice-bar {
    grid-column: 1/-1;
  }
  #readerList:not([hidden]) {
    display: flex;
    flex-direction: column;
    overflow: auto;
    padding: 12px;
    gap: 5px;
    background: var(--surface-alt);
    border-right: 1px solid var(--border);
    min-height: 0;
  }
  #readerList button {
    flex-shrink: 0;
    padding: 13px 12px;
    background: none;
    border: 0;
    line-height: 1.55;
    font-size: 14px;
    text-align: left;
    white-space: normal;
    color: var(--sub);
    overflow-wrap: anywhere;
    border-radius: 12px;
    height: auto;
    justify-content: flex-start;
  }
  #readerList button:hover {
    background: var(--surface);
  }
  #readerList button[aria-current] {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 650;
    opacity: 1;
  }
  #noticeDialog:has(#readerList) #noticeArticle {
    min-width: 0;
    max-height: none;
    overflow: auto;
  }
}
#noticeActions button {
  max-width: 100%;
  white-space: normal;
  height: auto;
  min-height: 34px;
}
#campusDesk .desk-box label {
  max-width: 100%;
}
#campusDesk .desk-box input:not([type='checkbox']),
#campusDesk .desk-box select {
  max-width: 100%;
  min-width: 0;
}
.desk-bar button[hidden],
.plan-actions button[hidden] {
  display: none !important;
}
@media (max-width: 760px) {
  #examFocus:not([hidden]) {
    padding: 16px;
    gap: 10px;
    grid-template-columns: 1fr auto;
  }
  #examFocus div:nth-child(2) {
    grid-column: 1/-1;
    grid-row: 2;
  }
  #examFocus button {
    min-height: 42px;
  }
  #hdrMeta .context {
    display: none;
  }
  #mainNav {
    padding-bottom: env(safe-area-inset-bottom);
  }
  #mainNav button {
    min-height: 48px;
    touch-action: manipulation;
  }
  .plan-actions button,
  #campusDesk .desk-btn,
  #noticeActions button {
    min-height: 40px;
  }
  #deskContent .desk-box {
    overflow-wrap: anywhere;
  }
  #deskContent .desk-box label {
    flex-wrap: wrap;
  }
  #deskContent .center select {
    max-width: 100%;
  }
  .mini-trend {
    display: none;
  }
  .tile:has(.mini-trend) .kpi-sub {
    max-width: 100%;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .view.active {
    animation: campus-enter 0.22s ease-out;
  }
  .kpi-val.changed {
    animation: campus-enter 0.35s ease-out;
  }
  .tile.updating::after {
    animation: campus-load 1.2s linear infinite;
  }
  @keyframes campus-enter {
    from {
      opacity: 0.4;
      transform: translateY(5px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  @keyframes campus-load {
    to {
      background-position: -200% 0;
    }
  }
}
#nowStrip .todo-actions {
  display: flex;
  flex: 0 0 auto;
  gap: 8px;
  flex-wrap: wrap;
}
#nowStrip small {
  display: block;
  overflow-wrap: anywhere;
}
#examUpdate:not([hidden]),
#termUpdate:not([hidden]),
#focusControls {
  background: linear-gradient(110deg, var(--accent-soft), var(--sky));
  border-radius: 16px;
  padding: 12px 18px;
  margin: 12px 0;
  font-variant-numeric: tabular-nums;
}
#examUpdate .desk-flex,
#termUpdate .desk-flex {
  margin: 0;
  justify-content: space-between;
}
#focusClock {
  font-size: 18px;
  color: var(--accent-text);
}
#focusLog {
  flex: 1 1 auto;
  color: var(--sub);
}
.todo-filter {
  gap: 6px;
}
.todo-filter button {
  font-variant-numeric: tabular-nums;
}
@media (max-width: 960px) {
  #nowStrip .todo-actions {
    flex-direction: column;
  }
}
@media (max-width: 760px) {
  #nowStrip .todo-actions {
    flex-direction: row;
  }
  #focusControls small {
    flex-basis: 100%;
    order: 1;
  }
}
.study-day,
.study-day div {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.study-day {
  padding: 8px 0;
  border-bottom: 1px solid var(--border);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
.study-day b {
  min-width: 105px;
}
.study-day div {
  flex: 1 1 150px;
}
.study-day span {
  background: var(--sky);
  color: var(--text);
  border-radius: 9px;
  padding: 4px 10px;
}
.study-day span:nth-child(2n) {
  background: var(--mint);
}
.study-day span:nth-child(3n) {
  background: var(--accent-soft);
}
.study-day + button {
  margin-top: 12px;
}

@media (min-width: 861px) {
  .headbar {
    gap: 12px;
  }
  .headbar .brand,
  .headbar .tools {
    flex-shrink: 0;
  }
  .headbar .tools {
    gap: 4px;
  }
  .headbar .divide {
    margin: 0 6px;
  }
  #mainNav {
    gap: clamp(0px, 0.25vw, 4px);
    min-width: 0;
  }
  #mainNav button {
    font-size: 13.5px;
    padding: 0 clamp(4px, 0.45vw, 8px);
    gap: 4px;
  }
  #mainNav .ic {
    width: 17px;
    height: 17px;
  }
}
@media (min-width: 861px) and (max-width: 1420px) {
  #mainNav span {
    display: none;
  }
  #mainNav b {
    display: block !important;
    font-weight: inherit;
  }
}
@media (min-width: 861px) and (max-width: 1100px) {
  #mainNav .ic {
    display: none;
  }
}
@media (max-width: 860px) {
  #mainNav button {
    min-width: 0;
    font-size: 12px;
    gap: 6px;
  }
  #mainNav button:after {
    width: 86%;
  }
  #mainNav .ic {
    width: 19px;
    height: 19px;
  }
}
.tool-page #deskContent {
  padding: 0;
  overflow: visible;
  min-width: 0;
}
.tool-page #deskContent > h2:first-child {
  display: none;
}
.tool-page {
  min-width: 0;
}
#view-today .custom-deck {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.custom-deck > .stack {
  display: contents;
}
.custom-deck article {
  min-width: 0;
}
.custom-deck article.span-two {
  grid-column: 1/-1;
}
#view-today .grid-2 h2[draggable] {
  cursor: grab;
}
.custom-hero .campus {
  display: none;
}
.hero.custom-hero {
  background:
    linear-gradient(
      90deg,
      var(--accent-soft),
      color-mix(in srgb, var(--surface) 88%, transparent) 32%,
      transparent 90%
    ),
    var(--campus-art) center/cover;
}
.hero.custom-hero:before {
  display: none;
}
.score-radar {
  max-width: 100%;
  width: 420px;
  display: block;
  margin: auto;
}
.deep-grades select {
  max-width: 100%;
}
.room-track {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(124px, 1fr));
  gap: 6px;
  margin-block: 12px;
}
.room-slot {
  padding: 8px 4px;
  text-align: center;
  border-radius: 10px;
  background: var(--mint);
  color: var(--text);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.room-slot.occupied {
  background: var(--danger-soft);
  color: var(--danger);
}
.room-track .room-slot.selected {
  box-shadow: inset 0 0 0 2px var(--accent);
}
.room-track .available {
  background: var(--mint);
  color: var(--text);
}
.day-plan,
.compare-weeks {
  padding: 15px;
  display: grid;
  gap: 10px;
}
.compare-weeks {
  grid-template-columns: max-content repeat(2, minmax(0, 1fr));
  align-items: start;
}
.slot-day {
  display: grid;
  gap: 7px;
  min-width: 0;
}
.slot-day .desk-btn,
.month-task.desk-btn {
  background: var(--sky);
  color: var(--text);
  height: auto;
  white-space: normal;
  overflow-wrap: anywhere;
  justify-content: start;
  text-align: left;
}
.slot-day .desk-btn:nth-child(2n),
.month-task.desk-btn {
  background: var(--mint);
}
.month-task.desk-btn {
  display: block;
  width: 100%;
  font-size: 12px;
  padding: 5px;
  margin-top: 4px;
}
.plan-actions select {
  border: 1px solid var(--border);
  border-radius: 10px;
  color: var(--text);
  background: var(--surface);
  padding: 5px;
}
#allNotices > .section-head {
  flex-wrap: wrap;
  gap: 7px;
}
#deskContent details > summary {
  cursor: pointer;
}
#deskContent details[open] > :not(summary) {
  animation: rise 0.2s ease-out;
}
@media (prefers-reduced-motion: reduce) {
  #deskContent details[open] > :not(summary) {
    animation: none;
  }
}
@media (max-width: 860px) {
  #view-today .custom-deck {
    grid-template-columns: 100%;
  }
  .month-task.desk-btn {
    font-size: 10px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .compare-weeks {
    padding: 6px;
    gap: 5px;
    font-size: 12px;
  }
  .slot-day .desk-btn {
    font-size: 12px;
    padding: 6px;
  }
  .deep-grades label {
    max-width: 100%;
  }
}
.print-record {
  display: none;
}
@media print {
  .printing-scores > :not(.print-record) {
    display: none !important;
  }
  .printing-scores .print-record {
    display: block !important;
    color: #151d37;
    background: white;
    font: 12px sans-serif;
  }
  .print-record .desk-scroll {
    overflow: visible;
    max-height: none;
  }
  .print-record .desk-table {
    min-width: 0;
    width: 100%;
    font-size: 11px;
  }
  .print-record .desk-table tr {
    break-inside: avoid;
  }
  .print-record .desk-table :is(td, th) {
    color: #152648;
    white-space: normal;
    position: static;
    border-bottom: 1px solid #ccd1dd;
  }
  .print-record .desk-table th {
    background: #e7edff;
  }
}
`;
