// The date input remains the source of truth for formatting, validity and form events.
// Use the top layer so a picker can also open inside the planner and export dialogs.
export const datePicker = String.raw`
  function openCalendar(field) {
    const today = bj().slice(0, 10);
    const min = field.min || '0001-01-01', max = field.max || '9999-12-31';
    const bound = day => day < min ? min : day > max ? max : day;
    let cursor = bound(field.value || today);
    let months = false;
    const popup = el('dialog', { className:'campus-cal', 'aria-label':'选择日期' });
    const make = (cls, label, content, onclick) =>
      el('button', { type:'button', className:cls, 'aria-label':label, onclick }, [content]);
    const title = make('cal-title', '选择月份', icon('chevron'), () => {
      months = !months;
      paint(0, true);
    });
    const caption = el('strong', { 'aria-live':'polite' });
    title.prepend(caption);
    const prev = make('cal-nav', '上个月', icon('left'), () => turn(-1));
    const next = make('cal-nav', '下个月', icon('right'), () => turn(1));
    const grid = el('div', { className:'cal-grid', role:'grid' });
    const clearDate = make('cal-clear', '清空日期', '清空', () => commit(''));
    clearDate.disabled = !field.value && !field.validity.badInput;
    const goToday = make('cal-today', '今天', '今天', () => commit(today));
    goToday.prepend(icon('calendar'));
    goToday.disabled = today !== bound(today);
    const flight = el('span',{className:'cal-flight','aria-hidden':'true'},[el('i')]);
    popup.append(box('cal-head', title, flight, prev, next), grid, box('cal-foot', clearDate, goToday));

    function close() {
      if (popup.open) popup.close();
      popup.remove();
      observer.disconnect();
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
      document.removeEventListener('selection-reset', close);
      field.setAttribute('aria-expanded','false');
    }
    function commit(value) {
      close();
      if (value === field.value && !field.validity.badInput) return;
      field.value = value;
      field.dispatchEvent(new Event('input', {bubbles:true}));
      field.dispatchEvent(new Event('change', {bubbles:true}));
    }
    function position() {
      const rect = field.getBoundingClientRect();
      const w = document.documentElement.clientWidth, h = window.innerHeight;
      if (!rect.width || rect.bottom < 0 || rect.top > h) return close();
      const height = popup.offsetHeight, width = popup.offsetWidth;
      const up = h - rect.bottom < height + 18 && rect.top > h - rect.bottom;
      const left = Math.max(10, Math.min(rect.left, w - width - 10));
      const top = up ? rect.top - height - 8 : rect.bottom + 8;
      popup.style.left = Math.round(w < 480 ? (w - width) / 2 : left) + 'px';
      popup.style.top = Math.round(Math.max(10, Math.min(top, h - height - 10))) + 'px';
      popup.classList.toggle('cal-above', up);
    }

    // Use UTC for civil dates, and clamp a month-end to the last real day of the target month.
    function moveMonth(n) {
      const d = new Date(cursor + 'T00:00:00Z');
      const day = d.getUTCDate();
      d.setUTCMonth(d.getUTCMonth() + n + 1, 0);
      if (d.getUTCFullYear() > 9999) return max;
      if (d.getUTCFullYear() < 1) return min;
      d.setUTCDate(Math.min(day, d.getUTCDate()));
      return bound(dayOf(d));
    }
    function turn(n) {
      cursor = moveMonth(months ? n * 12 : n);
      paint(n, false);
    }
    function paint(direction, focus) {
      const year = cursor.slice(0,4), month = cursor.slice(0,7);
      const first = month + '-01';
      const heading = year + ' 年' + (months ? '' : ' ' + Number(month.slice(5)) + ' 月');
      caption.textContent = heading;
      title.setAttribute('aria-label', heading + (months ? '，返回日期' : '，选择月份'));
      prev.setAttribute('aria-label', months ? '上一年' : '上个月');
      next.setAttribute('aria-label', months ? '下一年' : '下个月');
      const step = months ? 4 : 7, prefix = months ? year : month;
      prev.disabled = min.startsWith(prefix);
      next.disabled = max.startsWith(prefix);
      popup.classList.toggle('cal-months', months);
      grid.setAttribute('aria-label',heading);
      const days = '一二三四五六日';
      const rows = [];
      const row = () => {
        const r = el('div',{role:'row'});
        rows.push(r);
        return r;
      };
      if (!months) row().append(...[...days].map(day => el('span',{text:day,role:'columnheader'})));
      const offset = weekDay(first);
      let active;
      for (let i=0; i<(months ? 12 : 42); i++) {
        if (i % step === 0) row();
        const line = rows[rows.length - 1];
        const value = months ? year + '-' + two(i+1) : dayShift(first, i-offset);
        if (value.startsWith('0000') || value.startsWith('+')) {
          line.append(el('span'));
          continue;
        }
        const label = months ? (i+1)+' 月' : String(Number(value.slice(8)));
        const cell = make('cal-cell', months ? label : value + ' 星期' + days[i%7], label, () => {
          if (!months) return commit(value);
          cursor = moveMonth(i+1 - Number(month.slice(5)));
          months = false;
          paint(0, true);
        });
        cell.setAttribute('role','gridcell');
        cell.setAttribute('aria-selected', String(field.value.startsWith(value)));
        if (today.startsWith(value)) cell.setAttribute('aria-current', months ? 'true' : 'date');
        if (!months && !value.startsWith(month)) cell.classList.add('cal-adjacent');
        cell.disabled = value < min.slice(0,value.length) || value > max.slice(0,value.length);
        cell.dataset.date = value;
        cell.tabIndex = cursor.startsWith(value) ? 0 : -1;
        if (cell.tabIndex === 0) active = cell;
        line.append(cell);
      }
      grid.replaceChildren(...rows);
      if (focus) active.focus({preventScroll:true});
      if (popup.open && direction !== null && !reducedMotion()) {
        grid.animate?.([{opacity:.35,transform:'translateX(' + Math.sign(direction)*13 + 'px) scale(.985)'},
          {opacity:1,transform:'none'}],{duration:190,easing:'cubic-bezier(.22,1,.36,1)'});
      }
    }

    popup.onkeydown = e => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        return close();
      }
      if (!grid.contains(e.target)) return;
      const stride = months ? 4 : 7;
      const col = months ? (Number(cursor.slice(5,7))-1)%stride : weekDay(cursor);
      const delta = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-stride, ArrowDown:stride,
        Home:-col, End:stride-1-col, PageUp:-1, PageDown:1}[e.key];
      if (typeof delta !== 'number') return;
      e.preventDefault();
      const before = cursor.slice(0,months ? 4 : 7);
      if (e.key.startsWith('Page')) cursor = moveMonth(delta * (months || e.shiftKey ? 12 : 1));
      else if (months) cursor = moveMonth(delta);
      else {
        const target = dayShift(cursor,delta);
        cursor = target.startsWith('+') ? max : target.startsWith('-') ? min : bound(target);
      }
      paint(cursor.startsWith(before) ? null : delta, true);
    };
    popup.oncancel = e => { e.preventDefault(); close(); };
    popup.onclick = e => {
      if (e.target !== popup) return;
      const r = popup.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
    };
    const parent = field.closest('dialog');
    const observer = new MutationObserver(() => {
      // A fading parent dialog can still have a layout box after close().
      if ((parent && !parent.open) || !field.isConnected || !field.getClientRects().length || field.disabled) close();
    });
    paint(0, false);
    field.setAttribute('aria-haspopup','dialog');
    field.setAttribute('aria-expanded','true');
    field.focus({preventScroll:true});
    document.body.append(popup);
    popup.showModal();
    position();
    if (!popup.open) return;
    grid.querySelector('[tabindex="0"]').focus({preventScroll:true});
    observer.observe(document.body,{childList:true,subtree:true});
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    if (parent) observer.observe(parent,{attributes:true,attributeFilter:['open']});
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    document.addEventListener('selection-reset', close);
  }

  // Delegate to include dynamically created forms. Tab and normal typing still edit the native input.
  if (typeof el('dialog').showModal === 'function') {
    function pickDate(e) {
      const field = e.target;
      if (!field.matches?.('input[type="date"]') || field.disabled || field.readOnly || e.defaultPrevented || field.getAttribute('aria-expanded') === 'true') return;
      if (field.value.length > 10 || (field.min && field.max && field.min > field.max)) return;
      e.preventDefault();
      openCalendar(field);
    }
    document.documentElement.classList.add('campus-dates');
    document.addEventListener('click', pickDate, true);
    document.addEventListener('keydown', e => {
      if (e.key === 'F4' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown')) pickDate(e);
    },true);
  }
`;
