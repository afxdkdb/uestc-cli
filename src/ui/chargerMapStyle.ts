// Map-specific styles, shared by the desktop split view and mobile stack.
export const chargerMapStyle = `
.chg-map-layout {
  --chg-map-height: clamp(430px, 57vh, 592px);
  display: grid;
  grid-template-columns: minmax(0, 1.65fr) minmax(306px, 1fr);
  gap: 14px;
  align-items: start;
}
.chg-map-stage {
  position: relative;
  isolation: isolate;
  height: var(--chg-map-height);
  border: 1px solid var(--chg-border);
  border-radius: 20px;
  overflow: hidden;
  background: var(--chg-card);
  touch-action: none;
  user-select: none;
  cursor: grab;
}
.chg-map-stage.dragging { cursor: grabbing }
.chg-map-tiles, .chg-map-markers { position: absolute; inset: 0; overflow: hidden }
.chg-map-tiles {
  background-color: #eff4fc;
  background-image: radial-gradient(#bdcde1 1px, transparent 1px),
    radial-gradient(ellipse at 11% 3%, #d6f4e9, transparent 53%),
    radial-gradient(ellipse at 96% 86%, #e3deff, transparent 54%);
  background-size: 18px 18px, cover, cover;
  filter: saturate(.78);
}
.chg-map-stage.dark-tiles .chg-map-tiles {
  filter: invert(91%) hue-rotate(180deg) brightness(94%) contrast(92%) saturate(78%);
}
.chg-map-tile {
  position: absolute;
  width: 256px;
  height: 256px;
  max-width: none;
  pointer-events: none;
}
.chg-pin-line {
  position: absolute;
  height: 2px;
  background: #6653d2aa;
  transform-origin: left center;
  pointer-events: none;
}
.chg-marker {
  position: absolute;
  transform: translate(-50%, -50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 0 7px 0 5px;
  height: 30px;
  border-radius: 18px;
  font-size: 13px;
  font-weight: 750;
  line-height: 1;
  cursor: pointer;
  border: 2px solid #fff;
  box-shadow: 0 3px 9px #18355d33, 0 1px 2px #203d5526;
}
.chg-marker::before {
  content: attr(data-hint);
  position: absolute;
  pointer-events: none;
  bottom: calc(100% + 7px);
  left: calc(50% + var(--pin-shift));
  transform: translateX(-50%);
  max-width: 160px;
  padding: 7px 9px;
  border-radius: 9px;
  background: #20243df2;
  color: white;
  box-shadow: 0 3px 9px #20243d22;
  font-size: 11px;
  font-weight: 550;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
  opacity: 0;
}
.chg-marker.hint-below::before { bottom: auto; top: calc(100% + 7px) }
.chg-marker:is(.selected, :focus-visible, :hover)::before { opacity: 1 }
.chg-marker.free {
  z-index: 2;
  background: linear-gradient(135deg, #0b937b, #086c5d);
  color: white;
}
.chg-marker.free svg { fill: #bcffdc; stroke: #bcffdc }
.chg-marker.full {
  color: #505978;
  background: #f2f4fa;
  height: 24px;
  min-width: 24px;
  font-size: 11px;
  padding: 0 5px;
  z-index: 1;
}
.chg-marker.cluster::after {
  content: '';
  position: absolute;
  inset: -5px;
  border-radius: inherit;
  box-shadow: 0 0 0 2px #effffbdd;
  background: transparent;
  border: 3px solid #0f896b66;
  pointer-events: none;
}
.chg-marker.full.cluster::after { border-color: #616c8866 }
.chg-marker.selected, .chg-marker:focus-visible, .chg-marker:hover {
  z-index: 5;
  transform: translate(-50%, -50%) scale(1.12);
  box-shadow: 0 0 0 4px #7461f15c, 0 5px 12px #21295d42;
}
.chg-marker.selected { background: #6350db; color: #fff }
.chg-marker.selected svg { fill: #fff; stroke: #fff }
.chg-map-ctrls, .chg-map-legend, .chg-map-count, .chg-map-warning, .chg-map-attr, .chg-map-note {
  position: absolute;
  z-index: 6;
  padding: 5px 10px;
  border-radius: 11px;
  border: 1px solid var(--chg-ctrl-border);
  background: var(--chg-ctrl-bg);
  color: var(--chg-ctrl-text);
  font-size: 12px;
  line-height: 1.4;
  box-shadow: 0 3px 15px #2026530e;
  backdrop-filter: blur(12px);
  pointer-events: none;
  white-space: nowrap;
}
.chg-map-ctrls {
  top: 14px;
  right: 14px;
  display: grid;
  padding: 3px;
  gap: 1px;
  border-radius: 15px;
  pointer-events: auto;
}
.chg-map-ctrl {
  display: grid;
  place-items: center;
  padding: 0;
  width: 35px;
  height: 35px;
  background: transparent;
  border-radius: 11px;
  border: none;
  cursor: pointer;
  color: var(--chg-ctrl-text);
}
.chg-map-ctrl:disabled { opacity: .4; cursor: default }
.chg-map-ctrl:is(.on, :hover:not(:disabled)) { background: var(--chg-blue-soft); color: var(--chg-blue) }
.chg-map-legend {
  display: flex;
  align-items: center;
  gap: 5px;
  top: 14px;
  left: 14px;
  font-weight: 600;
  padding: 8px 12px;
  border-radius: 13px;
}
.chg-map-symbol {
  display: grid;
  place-items: center;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  background: #0d836e;
  color: white;
}
.chg-map-symbol.full { background: #e7eaf4; color: #505978; margin-left: 6px; font-size: 11px; font-weight: 750 }
.chg-map-attr, .chg-map-count, .chg-map-warning {
  bottom: 10px;
  padding: 3px 8px;
  color: var(--chg-sub);
  font-size: 11px;
  border-radius: 8px;
}
.chg-map-count, .chg-map-warning { left: 10px }
.chg-map-attr { right: 10px }
.chg-map-warning, .chg-map-tiles:has(img[hidden]) ~ .chg-map-count { display: none }
.chg-map-tiles:has(img[hidden]) ~ .chg-map-warning { display: block; color: var(--chg-yellow) }
.chg-map-note { left: 50%; top: 58%; transform: translate(-50%, -50%); padding: 10px 14px }
@media (max-width: 960px) {
  .chg-map-layout { grid-template-columns: minmax(0, 1fr); gap: 12px }
  .chg-map-stage { height: clamp(304px, 46vh, 398px); border-radius: 16px }
  .chg-map-ctrl { width: 38px; height: 38px }
  .chg-map-legend { left: 9px; top: 9px; padding: 7px 9px; font-size: 11px }
  .chg-map-ctrls { right: 9px; top: 9px }
  .chg-map-attr, .chg-map-count, .chg-map-warning { font-size: 10px }
}
@media (prefers-reduced-motion: no-preference) {
  .chg-marker::before { transition: opacity .16s ease }
  .chg-map-tiles { transition: filter .3s ease }
  .chg-marker, .chg-map-ctrl {
    transition: transform .24s cubic-bezier(.2, 1.7, .35, 1), box-shadow .2s ease,
      background-color .2s, color .2s;
  }
  .chg-map-ctrl:active:not(:disabled) { transform: scale(.91) }
  .chg-marker.selected { animation: chg-map-focus .44s cubic-bezier(.2, .8, .25, 1) }
  .chg-map-stage.dragging .chg-marker { animation: none }
}
@keyframes chg-map-focus {
  from { box-shadow: 0 0 0 15px #7461f100 }
  55% { box-shadow: 0 0 0 8px #7461f151 }
}
`;
