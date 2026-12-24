export const searchStyle = String.raw`
.finder {
  container:finder / inline-size;
  --find-edge:1px solid var(--border);
  color:var(--text); min-width:0;
}
.finder [hidden] { display:none!important }
.finder-heading, .finder-input, .finder-keys, .finder-choices button, .finder-filters button,
.finder .finder-item, .finder-clear, .finder-input .primary {
  display:flex; align-items:center; gap:8px; min-width:0;
}
.finder-heading { justify-content:space-between; flex-wrap:wrap; gap:12px }
.finder-head {
  border:var(--find-edge); border-radius:21px; padding:18px clamp(16px,2.3cqi,24px) 21px;
  background:radial-gradient(ellipse at 52% 108%,var(--surface),transparent 70%),
    linear-gradient(115deg,var(--accent-soft),var(--sky) 70%,var(--mint));
}
#deskContent .finder h2 { margin:0; color:var(--text); font-weight:740; font-size:22px }
.finder-keys { color:var(--sub); font-size:12px; gap:6px }
.finder-keys kbd {
  background:color-mix(in srgb,var(--surface) 83%,transparent); font-size:12px; font-weight:600;
  font-family:inherit; line-height:22px; border-radius:6px; min-width:22px;
  box-shadow:0 2px 0 color-mix(in srgb,var(--sub) 15%,transparent); padding:0 5px; text-align:center
}
.finder-keys kbd:last-child { margin-left:7px }
.finder-input {
  margin-top:13px; padding:6px 6px 6px 16px; border:var(--find-edge); border-radius:16px;
  color:var(--accent-text); background:var(--surface); box-shadow:0 5px 14px #38429609
}
.finder-input:focus-within {
  border-color:color-mix(in srgb,var(--accent) 53%,transparent);
  box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 9%,transparent),0 6px 14px #473b920a
}
.finder-input .ic { flex:none; width:21px; height:21px }
#deskContent .finder-input input[type=search] {
  flex:1 1 0; min-width:0; max-width:none; border:0; background:none; outline:0;
  padding:0 4px; height:38px; font-size:16px; box-shadow:none; appearance:none
}
.finder-input input::-webkit-search-cancel-button { display:none }
.finder-input .primary {
  flex:none; min-height:40px; padding:7px 18px; font-size:14px; border-radius:12px;
  box-shadow:0 4px 10px color-mix(in srgb,var(--action) 20%,transparent)
}
.finder-input .primary .ic { width:18px; height:18px }
.finder-clear {
  flex:none; justify-content:center; width:30px; height:30px;
  background:var(--surface-alt); color:var(--sub); border-radius:50%
}
.finder-clear .ic { width:16px; height:16px }
#deskContent .finder h3 { font-size:16px; margin:0; font-weight:700; line-height:1.45 }
#deskContent .finder-home > h3 { margin:20px 0 12px }
.finder-quick { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px }
.finder-item[data-tone=purple] { --wash:var(--accent-soft); --ink:var(--accent-text) }
.finder-item[data-tone=blue] { --wash:var(--sky); --ink:var(--sky-ink) }
.finder-item[data-tone=green] { --wash:var(--mint); --ink:var(--ok) }
.finder-item[data-tone=gold] { --wash:var(--sun); --ink:var(--warn) }
.finder .finder-item {
  flex-wrap:nowrap; gap:12px; border:0; text-align:left; color:var(--text); width:100%; text-decoration:none;
  font-size:14px; font-weight:650; border-radius:14px; padding:11px;
  overflow-wrap:anywhere; scroll-margin-block:12px;
}
.finder .finder-feature {
  border:1px solid color-mix(in srgb,var(--ink) 9%,transparent);
  padding:18px 7px 18px 16px; border-radius:17px; min-height:98px; gap:1px;
  background:linear-gradient(118deg,var(--wash) 25%,color-mix(in srgb,var(--wash) 62%,var(--surface)));
}
.finder-copy { min-width:0; flex:1; line-height:1.45 }
.finder-copy strong, .finder-copy small { display:block }
.finder-copy strong { font-weight:660 }
.finder .finder-copy small { font-size:12px; color:var(--sub); font-weight:450; margin-top:3px }
.finder-copy mark { color:var(--accent-text); background:var(--accent-soft); border-radius:4px }
.finder-feature strong { font-size:16px; font-weight:720 }
.finder-feature .tile-art { position:static; z-index:auto; width:33%; max-width:76px; flex:none }
.finder-glyph {
  display:grid; place-items:center; width:36px; height:36px; flex:none;
  border-radius:12px; background:var(--wash); color:var(--ink)
}
.finder-glyph .ic { width:19px; height:19px; margin:0; transform:none }
.finder-item > .ic { width:16px; height:16px; color:var(--muted); flex:none }
.finder-item.site-result .finder-glyph .ic { margin:0; transform:none }
.finder-home > .finder-heading { margin:23px 0 12px }
.finder-choices {
  position:relative; display:grid; grid-template-columns:repeat(3,1fr);
  padding:4px; background:var(--surface-alt); border-radius:14px
}
.finder-choices .leaf-thumb { inset:4px auto 4px 4px; width:calc((100% - 8px) / 3) }
.finder-choices button,.finder-filters button {
  position:relative; color:var(--sub); justify-content:center; padding:7px 14px; gap:6px;
  font-size:13px; font-weight:620; border-radius:10px; min-height:33px
}
.finder-choices small,.finder-filters small { font-size:12px; font-weight:500; font-variant-numeric:tabular-nums }
.finder-choices button[aria-pressed=true] { color:var(--accent-text) }
.finder-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:5px 12px }
.finder-grid .finder-item { padding:11px 12px 11px 8px }
.finder-results > .finder-heading { margin:20px 0 12px }
.finder-count { color:var(--sub); font-size:12px; white-space:nowrap }
.finder-filters { display:flex; flex-wrap:wrap; gap:6px }
.finder-filters button { background:var(--surface-alt); padding-inline:12px }
.finder-filters button[aria-pressed=true] { color:white; background:var(--action) }
.finder-groups section { margin-top:18px }
.finder-list { margin-top:8px; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px }
.finder-list .finder-item { border:var(--find-edge); padding:13px; background:var(--surface) }
html.private .finder-groups [data-scope="成绩"] .finder-copy small { display:none }
html.private .finder-groups [data-scope="成绩"] .finder-copy::after {
  content:'成绩已隐藏'; font-size:12px; color:var(--sub); font-weight:450
}
.finder-list .finder-item:only-child { grid-column:1 / -1 }
.finder-more { color:var(--accent-text); font-size:13px; display:block; margin:9px auto }
.finder-empty {
  display:flex; flex-direction:column; align-items:center; gap:10px; text-align:center;
  margin:clamp(30px,8cqi,88px) auto; color:var(--sub); font-size:14px; line-height:1.65
}
.finder-empty strong { font-size:18px; color:var(--text) }
.finder-empty > .ic {
  color:var(--accent-text); background:var(--accent-soft); width:60px; height:60px; padding:15px; border-radius:20px
}
.finder-empty .desk-btn { margin-top:7px; color:var(--accent-text) }
@media (hover:hover) {
  .finder .desk-line:hover,.finder .finder-clear:hover,.finder .finder-filters button:not([aria-pressed=true]):hover {
    background:color-mix(in srgb,var(--wash,var(--accent-soft)) 50%,var(--surface))
  }
  .finder-item:hover strong,.finder-item:hover > .ic { color:var(--ink) }
  .finder-feature:hover { box-shadow:0 7px 18px color-mix(in srgb,var(--ink) 12%,transparent) }
}
.finder .finder-item:focus-visible { outline:2px solid var(--accent); outline-offset:1px; background-color:var(--accent-soft) }
@container finder (max-width:860px) {
  .finder-quick { grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px }
  .finder .finder-feature { padding-block:11px; min-height:76px }
  .finder-feature .tile-art { width:56px }
  .finder-grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:5px 10px }
}
@container finder (max-width:600px) {
  .finder-list { grid-template-columns:minmax(0,1fr) }
  .finder-keys,.finder-input .primary .ic { display:none }
  .finder-head { padding:14px 12px; border-radius:17px }
  #deskContent .finder h2 { font-size:19px }
  .finder-input { margin-top:10px; padding:5px 5px 5px 10px; gap:4px }
  .finder-input > .ic { width:17px; height:17px }
  .finder-input .primary { font-size:13px; padding:6px 11px; min-height:38px }
  .finder .finder-feature { padding:12px 6px 12px 12px }
  .finder-feature .tile-art { width:31%; max-width:53px }
  .finder-feature strong { font-size:14px }
  .finder .finder-feature small { font-size:11px }
  .finder-home > .finder-heading { margin-top:18px; margin-bottom:10px }
  .finder-choices { width:100% }
  .finder-choices button { padding:6px 2px; font-size:13px; gap:4px }
  .finder-grid { gap:8px }
  .finder-grid .finder-item { padding:12px 7px; gap:7px; border:var(--find-edge); font-size:13px }
  .finder-grid .finder-glyph { width:29px; height:29px; border-radius:9px }
  .finder-grid .finder-glyph .ic { width:16px; height:16px }
  .finder-grid .finder-item:not(.site-result) > .ic,.finder-grid .finder-item:not(.site-result) small { display:none }
  .finder-grid .finder-item:nth-child(odd):last-child { grid-column:1/-1 }
  .finder-grid .site-result { grid-column:1/-1; padding-inline:10px }
  .finder-filters button { padding-inline:9px }
}
@container finder (max-width:345px) {
  .finder .finder-feature { padding:10px; min-height:62px }
  .finder .finder-feature small,.finder-input > .ic,.finder-choices small { display:none }
  .finder-grid .finder-item { gap:5px; font-size:12px; padding:10px 5px }
  .finder-grid .finder-glyph { width:26px; height:26px }
  .finder-input .primary { padding:6px 8px }
  .finder .finder-feature strong { font-size:13px }
}
@media (prefers-reduced-motion:no-preference) {
  .finder-input { transition:box-shadow .2s,border-color .2s }
  .finder-item,.finder-item > .ic,.finder-input > .ic,.finder-glyph {
    transition:transform .31s var(--ease-spring),box-shadow .2s,background .2s
  }
  .finder-input:focus-within > .ic { transform:rotate(-8deg) scale(1.07) }
  .finder-quick .finder-item { animation:campus-enter .31s var(--ease-out) backwards }
  .finder-quick .finder-item:nth-child(2) { animation-delay:35ms }
  .finder-quick .finder-item:nth-child(3) { animation-delay:70ms }
  .finder-quick .finder-item:nth-child(4) { animation-delay:105ms }
  .finder-feature:is(:hover,:focus-visible) .tile-art { transform:translateY(-3px) rotate(6deg) scale(1.06) }
  .finder-item:is(:hover,:focus-visible) .finder-glyph { transform:rotate(-5deg) scale(1.06) }
  .finder-item:hover > .i-right { transform:translateX(3px) }
  .finder-item:active { transform:scale(.978) }
  .finder-empty > .ic { animation:campus-enter .32s var(--ease-out) backwards }
}
`;
