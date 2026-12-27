// UI Moments-inspired micro-interactions: Leaf Tabs, Download Ring, Pull to Refresh,
// Elastic Custom Dropdowns, Numeric Roll-up, and Styled Confirmation Dialog.
// Strict CSP-safe DOM APIs only (no innerHTML, no inline style attributes in HTML).
export const motionRuntime = String.raw`
  const reducedMotion = () => document.documentElement.dataset.motion === 'off' || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  // --- 1. Leaf Tabs sliding thumb for segmented switches (.switch) & desk modal tabs (.desk-head) ---
  function syncLeafGroup(group, activeSelector) {
    if (!group || group.classList.contains('exam-filter')) return;
    let thumb = group.querySelector(':scope > .leaf-thumb');
    if (!thumb) {
      thumb = el('i', { className: 'leaf-thumb', 'aria-hidden': 'true' });
      group.prepend(thumb);
      group.classList.add('has-leaf');
    }
    const active = group.querySelector(activeSelector);
    if (!active || active.hidden || !active.offsetWidth) {
      thumb.style.opacity = '0';
      return;
    }
    const x = active.offsetLeft;
    const y = active.offsetTop;
    const w = active.offsetWidth;
    const h = active.offsetHeight;
    const first = !thumb.dataset.placed;
    thumb.dataset.placed = '1';
    if (first || reducedMotion()) {
      thumb.style.transition = 'none';
      thumb.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      thumb.style.width = w + 'px';
      thumb.style.height = h + 'px';
      thumb.style.opacity = '1';
      void thumb.offsetWidth;
      thumb.style.transition = '';
    } else {
      thumb.style.opacity = '1';
      thumb.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      thumb.style.width = w + 'px';
      thumb.style.height = h + 'px';
    }
  }

  function syncAllLeafGroups() {
    document.querySelectorAll('.switch:not(.exam-filter)').forEach((g) => {
      syncLeafGroup(g, ':scope > button[aria-pressed="true"]');
    });
    document.querySelectorAll('.desk-head').forEach((g) => {
      syncLeafGroup(g, ':scope > button.desk-selected');
    });
  }

  const leafObserver = new MutationObserver((records) => {
    for (const r of records) {
      const target = r.target;
      if (!(target instanceof Element)) continue;
      const group = target.closest('.switch:not(.exam-filter), .desk-head');
      if (group) {
        const sel = group.classList.contains('desk-head')
          ? ':scope > button.desk-selected'
          : ':scope > button[aria-pressed="true"]';
        requestAnimationFrame(() => syncLeafGroup(group, sel));
      }
    }
  });
  leafObserver.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ['aria-pressed', 'class', 'hidden'],
  });
  window.addEventListener('resize', () => requestAnimationFrame(syncAllLeafGroups));

  // --- 2. Download Ring / Progress Ring feedback on busy & completion states ---
  const RING_NS = 'http://www.w3.org/2000/svg';
  function ensureActionRing(button) {
    if (!button) return null;
    let badge = button.querySelector(':scope > .ring-cue');
    if (!badge) {
      const svg = document.createElementNS(RING_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 22 22');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('class', 'ring-cue');
      const track = document.createElementNS(RING_NS, 'circle');
      track.setAttribute('cx', '11');
      track.setAttribute('cy', '11');
      track.setAttribute('r', '8.5');
      track.setAttribute('class', 'ring-track');
      const arc = document.createElementNS(RING_NS, 'circle');
      arc.setAttribute('cx', '11');
      arc.setAttribute('cy', '11');
      arc.setAttribute('r', '8.5');
      arc.setAttribute('class', 'ring-arc');
      const tick = document.createElementNS(RING_NS, 'path');
      tick.setAttribute('d', 'M7.2 11.4l2.5 2.5 5.1-5.4');
      tick.setAttribute('class', 'ring-tick');
      svg.append(track, arc, tick);
      button.append(svg);
      badge = svg;
    }
    return badge;
  }

  function setActionProgress(button, ratio) {
    if (!button) return;
    const svg = ensureActionRing(button);
    const arc = svg?.querySelector('.ring-arc');
    if (!arc) return;
    const c = 53.4;
    if (ratio == null || !Number.isFinite(ratio)) {
      button.classList.remove('has-progress');
      arc.style.strokeDashoffset = '';
    } else {
      const clamped = Math.max(0.08, Math.min(1, ratio));
      button.classList.add('has-progress');
      arc.style.strokeDashoffset = String((c * (1 - clamped)).toFixed(2));
    }
  }

  function triggerErrorShake(target) {
    if (!target || reducedMotion()) return;
    target.classList.remove('ui-shake');
    void target.offsetWidth;
    target.classList.add('ui-shake');
    setTimeout(() => target.classList.remove('ui-shake'), 340);
  }

  // --- 3. Number Roll-up animation for changed KPI / metric figures ---
  const prevNumeric = new Map();
  let lastMetricOwner = null;
  function animateFigure(node, key, rawValue, unit) {
    if (!node) return;
    const ownerId = state.brief?.principal ?? null;
    if (ownerId !== lastMetricOwner) {
      prevNumeric.clear();
      lastMetricOwner = ownerId;
    }
    const str = String(rawValue ?? '');
    const m = /^([¥￥]?\s*)?(-?\d+(?:\.\d+)?)(.*)$/.exec(str.trim());
    if (!m) {
      prevNumeric.delete(key);
      return;
    }
    const prefix = m[1] || '';
    const target = Number(m[2]);
    const suffix = m[3] || '';
    const decimals = m[2].includes('.') ? m[2].split('.')[1].length : 0;
    const prev = prevNumeric.get(key);
    prevNumeric.set(key, target);
    if (prev === undefined || prev === target || reducedMotion() || !Number.isFinite(target)) return;
    const start = performance.now();
    const duration = 500;
    const unitNode = unit ? named('small', '', unit) : null;
    function step(now) {
      if (!node.isConnected) return;
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = prev + (target - prev) * eased;
      const formatted = prefix + val.toFixed(decimals) + suffix;
      node.replaceChildren(document.createTextNode(formatted), ...(unitNode ? [unitNode] : []));
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  // --- 4. Pull-to-Refresh gesture (UI Moments Pull to Refresh) ---
  const refreshLabels = {
    updated: '校园数据已更新',
    partial: '部分数据未更新，请查看提示',
    offline: '已读取本机缓存',
    unavailable: '当前登录不可用，请查看提示',
    skipped: '请等待当前操作完成',
    failed: '更新未完成，仍显示上次数据。',
  };
  function initPullToRefresh() {
    if (state.isStatic) return;
    const ptr = $('pullRefresh');
    const mainEl = $('main');
    if (!ptr || !mainEl) return;
    const ring = ptr.querySelector('.ptr-arc');
    const label = ptr.querySelector('.ptr-text');
    const C = 50.27;
    const THRESHOLD = 62;
    let startY = 0;
    let startX = 0;
    let pulling = false;
    let armed = false;
    let refreshing = false;

    function resetPtr(delay = 0) {
      setTimeout(() => {
        ptr.classList.remove('active', 'ready', 'spinning', 'done', 'incomplete');
        ptr.style.height = '0px';
        ptr.style.opacity = '0';
        if (ring) ring.style.strokeDashoffset = String(C);
        refreshing = false;
      }, delay);
    }

    function canStart(target) {
      if (refreshing || busy || pendingMessageReads.size || state.isStatic) return false;
      if (window.scrollY > 2) return false;
      if (document.querySelector('dialog[open]')) return false;
      if (target instanceof Element && target.closest('.tt-wrap, .desk-scroll, .helper-body, .popover, .cselect-menu, .chg-map-wrap, input, textarea, select')) {
        return false;
      }
      return true;
    }

    document.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1 || !canStart(e.target)) return;
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      pulling = true;
      armed = false;
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
      if (!pulling || refreshing || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - startY;
      const dx = Math.abs(e.touches[0].clientX - startX);
      if (dy <= 4 || dx > dy * 1.15 || window.scrollY > 2) {
        if (dy <= 0) {
          pulling = false;
          resetPtr(0);
        }
        return;
      }
      const dist = Math.min(86, (dy * 0.48) / (1 + dy / 340));
      const ratio = Math.min(1, dist / THRESHOLD);
      ptr.classList.add('active');
      ptr.style.height = dist.toFixed(1) + 'px';
      ptr.style.opacity = String(Math.min(1, ratio * 1.3).toFixed(2));
      if (ring) ring.style.strokeDashoffset = String((C * (1 - ratio)).toFixed(2));
      armed = dist >= THRESHOLD;
      ptr.classList.toggle('ready', armed);
      if (label) label.textContent = armed ? '松开立即刷新' : '下拉刷新校园数据';
    }, { passive: true });

    document.addEventListener('touchend', async () => {
      if (!pulling) return;
      pulling = false;
      if (!armed) {
        resetPtr(0);
        return;
      }
      armed = false;
      refreshing = true;
      ptr.classList.remove('ready');
      ptr.classList.add('spinning');
      ptr.style.height = '52px';
      ptr.style.opacity = '1';
      if (label) label.textContent = '正在刷新…';
      const result = await refresh('refresh').catch(() => 'failed');
      ptr.classList.remove('spinning');
      ptr.classList.add(result === 'updated' ? 'done' : 'incomplete');
      if (label) label.textContent = refreshLabels[result];
      resetPtr(result === 'updated' ? 680 : 1300);
    }, { passive: true });

    document.addEventListener('touchcancel', () => {
      if (pulling && !refreshing) {
        pulling = false;
        armed = false;
        resetPtr(0);
      }
    }, { passive: true });
  }

  // --- 5. Custom Animated Dropdown Enhancement for native <select> ---
  let openMenu = null;
  let selectCount = 0;
  function closeOpenSelect(restoreFocus = false) {
    if (!openMenu) return;
    const { wrap, trigger, menu } = openMenu;
    openMenu = null;
    wrap.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.removeAttribute('aria-activedescendant');
    menu.classList.remove('show');
    if (menu.hidePopover && menu.matches(':popover-open')) menu.hidePopover();
    if (restoreFocus && trigger.isConnected) trigger.focus({ preventScroll: true });
  }

  function enhanceSelect(native) {
    if (!(native instanceof HTMLSelectElement) || !native.isConnected) return;
    if (native.dataset.cselect === '1' || native.multiple || native.size > 1) return;
    if (native.closest('#loginChallenge')) return;
    native.dataset.cselect = '1';

    const wrap = el('span', { className: 'cselect' });
    const menuId = 'cselect-list-' + ++selectCount;
    const trigger = el('span', {
      role: 'combobox',
      tabindex: '0',
      className: 'cselect-trigger',
      'aria-haspopup': 'listbox',
      'aria-controls': menuId,
      'aria-expanded': 'false',
    });
    const textSpan = el('span', { className: 'cselect-label' });
    const chev = icon('chevron');
    trigger.append(textSpan, chev);

    const menu = el('div', { id: menuId, className: 'cselect-menu', role: 'listbox' });
    // The top layer avoids clipping in scrolling cards and transformed dialogs.
    if (menu.showPopover) menu.setAttribute('popover', 'manual');

    function syncVisual() {
      const selected = native.options[native.selectedIndex];
      textSpan.textContent = selected ? selected.textContent : '';
      trigger.setAttribute('aria-disabled', String(native.disabled));
      trigger.tabIndex = native.disabled ? -1 : 0;
      trigger.classList.toggle('is-disabled', native.disabled);
      wrap.hidden = native.hidden;
      const ariaLabel = native.getAttribute('aria-label');
      if (ariaLabel) trigger.setAttribute('aria-label', ariaLabel + '：' + textSpan.textContent);
      menu.querySelectorAll('.cselect-opt').forEach((optEl) => {
        const isSel = Number(optEl.dataset.idx) === native.selectedIndex;
        optEl.setAttribute('aria-selected', String(isSel));
        optEl.classList.toggle('selected', isSel);
      });
    }

    function rebuildOptions() {
      clear(menu);
      Array.from(native.options).forEach((opt, idx) => {
        const item = el('div', {
          role: 'option',
          id: menuId + '-' + idx,
          className: 'cselect-opt' + (opt.selected ? ' selected' : '') + (opt.disabled ? ' is-disabled' : ''),
          'aria-selected': String(opt.selected),
          'aria-disabled': String(opt.disabled),
          'data-value': opt.value,
          'data-idx': String(idx),
        }, [
          el('span', { className: 'cselect-opt-text', text: opt.textContent || '' }),
          icon('check'),
        ]);
        const choose = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (opt.disabled || native.disabled || openMenu?.native !== native) return;
          closeOpenSelect(true);
          if (native.selectedIndex !== idx) {
            native.selectedIndex = idx;
            // Match the native event order for filters, planners and forms.
            native.dispatchEvent(new Event('input', { bubbles: true }));
            native.dispatchEvent(new Event('change', { bubbles: true }));
          }
          syncVisual();
        };
        item.addEventListener('click', choose);
        menu.append(item);
      });
      syncVisual();
    }

    function positionMenu() {
      const rect = trigger.getBoundingClientRect();
      const viewport = document.documentElement.clientWidth;
      const menuW = Math.min(Math.max(rect.width, 168), 320, viewport - 20);
      menu.style.minWidth = Math.round(menuW) + 'px';
      const left = Math.max(10, Math.min(rect.left, viewport - menu.offsetWidth - 10));
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
      const maxH = Math.max(44, Math.min(260, openUp ? spaceAbove - 6 : spaceBelow - 6));
      wrap.classList.toggle('drop-up', openUp);
      menu.style.maxHeight = Math.round(maxH) + 'px';
      menu.style.left = Math.round(left) + 'px';
      if (openUp) {
        menu.style.top = 'auto';
        menu.style.bottom = Math.round(window.innerHeight - rect.top + 6) + 'px';
      } else {
        menu.style.bottom = 'auto';
        menu.style.top = Math.round(rect.bottom + 6) + 'px';
      }
    }

    // Keep DOM focus on the combobox even while the list is fading in.
    function highlightOption(option) {
      if (!option) return;
      menu.querySelector('.highlighted')?.classList.remove('highlighted');
      option.classList.add('highlighted');
      trigger.setAttribute('aria-activedescendant', option.id);
      const top = option.offsetTop;
      const bottom = top + option.offsetHeight;
      if (top < menu.scrollTop) menu.scrollTop = top;
      else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight;
    }

    function openSelectMenu() {
      if (native.disabled || !native.options.length) return;
      closeOpenSelect(false);
      rebuildOptions();
      trigger.focus({ preventScroll: true });
      menu.showPopover?.();
      positionMenu();
      wrap.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      menu.classList.add('show');
      openMenu = { wrap, trigger, menu, native, positionMenu };
      highlightOption(menu.querySelector('.selected:not(.is-disabled)') || menu.querySelector('.cselect-opt:not(.is-disabled)'));
    }

    trigger.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (openMenu?.wrap === wrap) closeOpenSelect(true);
      else openSelectMenu();
    });

    trigger.addEventListener('keydown', (ev) => {
      if (ev.key === 'Tab') return closeOpenSelect(false);
      if (!['ArrowDown', 'ArrowUp', 'Enter', ' ', 'Home', 'End'].includes(ev.key)) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (openMenu?.wrap !== wrap) return openSelectMenu();
      const current = menu.querySelector('.highlighted');
      if (ev.key === 'Enter' || ev.key === ' ') return current?.click();
      const opts = Array.from(menu.querySelectorAll('.cselect-opt:not(.is-disabled)'));
      if (!opts.length) return;
      const next = opts.indexOf(current) + (ev.key === 'ArrowDown' ? 1 : -1);
      highlightOption(opts[ev.key === 'Home' ? 0 : ev.key === 'End' ? opts.length - 1 : (next + opts.length) % opts.length]);
    });

    native.parentNode.insertBefore(wrap, native);
    native.classList.add('cselect-native');
    native.tabIndex = -1;
    wrap.append(native, trigger, menu);
    rebuildOptions();

    native.addEventListener('change', syncVisual);
    const valDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (valDesc && valDesc.get && valDesc.set) {
      Object.defineProperty(native, 'value', {
        configurable: true,
        get() {
          return valDesc.get.call(this);
        },
        set(next) {
          valDesc.set.call(this, next);
          syncVisual();
        },
      });
    }
    const mo = new MutationObserver(() => {
      if (openMenu?.native === native) closeOpenSelect(false);
      rebuildOptions();
    });
    mo.observe(native, { childList: true, attributes: true, attributeFilter: ['disabled', 'hidden'] });
  }

  function scanCustomSelects(root = document.body) {
    if (!root || !(root instanceof Element)) return;
    if (root.tagName === 'SELECT') enhanceSelect(root);
    root.querySelectorAll('select:not([data-cselect="1"])').forEach(enhanceSelect);
  }

  document.addEventListener('click', (ev) => {
    if (openMenu && !openMenu.wrap.contains(ev.target)) closeOpenSelect(false);
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && openMenu) {
      ev.preventDefault();
      ev.stopPropagation();
      closeOpenSelect(true);
    }
  }, true);
  document.addEventListener('close', (ev) => {
    if (openMenu && ev.target.contains(openMenu.wrap)) closeOpenSelect(false);
  }, true);
  for (const event of ['transitionend', 'animationend']) {
    document.addEventListener(event, (ev) => {
      if (openMenu && ev.target.contains(openMenu.wrap)) openMenu.positionMenu();
    });
  }
  window.addEventListener('resize', () => closeOpenSelect(false));
  window.addEventListener('scroll', (ev) => {
    if (openMenu && !(ev.target instanceof Element && openMenu.menu.contains(ev.target))) {
      closeOpenSelect(false);
    }
  }, true);

  const selectObserver = new MutationObserver((records) => {
    if (openMenu && !openMenu.wrap.isConnected) closeOpenSelect(false);
    for (const r of records) {
      for (const added of r.addedNodes) {
        if (added instanceof Element) scanCustomSelects(added);
      }
    }
  });
  selectObserver.observe(document.body, { childList: true, subtree: true });

  // --- 6. Styled CVPR Secondary Confirmation Dialog for destructive actions ---
  let confirmResolver = null;
  function askConfirm(title, detail, confirmText = '确认操作', danger = true) {
    if (typeof window.confirm === 'function' && !String(window.confirm).includes('[native code]')) {
      return Promise.resolve(window.confirm(detail || title));
    }
    const dlg = $('confirmDialog');
    if (!dlg) return Promise.resolve(window.confirm(detail || title));
    if (confirmResolver) {
      confirmResolver(false);
      confirmResolver = null;
    }
    $('confirmTitle').textContent = title;
    $('confirmDetail').textContent = detail;
    const okBtn = $('confirmOk');
    okBtn.textContent = confirmText;
    okBtn.classList.toggle('btn-danger', danger);
    okBtn.classList.toggle('btn-primary', !danger);
    dlg.classList.toggle('is-danger', danger);
    return new Promise((resolve) => {
      confirmResolver = resolve;
      dlg.showModal();
      $('confirmCancel').focus({ preventScroll: true });
    });
  }
  const confirmDlg = $('confirmDialog');
  if (confirmDlg) {
    const finishConfirm = (val) => {
      const done = confirmResolver;
      confirmResolver = null;
      if (confirmDlg.open) confirmDlg.close();
      done?.(val);
    };
    $('confirmCancel').addEventListener('click', () => finishConfirm(false));
    $('confirmOk').addEventListener('click', () => finishConfirm(true));
    confirmDlg.addEventListener('cancel', (ev) => {
      ev.preventDefault();
      finishConfirm(false);
    });
  }

  // Initialize enhancements on startup
  requestAnimationFrame(() => {
    syncAllLeafGroups();
    scanCustomSelects(document.body);
    initPullToRefresh();
  });
`;
