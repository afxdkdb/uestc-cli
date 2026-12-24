// Mounted inside renderPowerView so the live console and offline export share one chart.
export const powerPlot = String.raw`
    const plot = $('powerChartBox');
    const detail = $('powerPoint');
    const summary = $('powerTrendSummary');
    const svgEl = (tag,attrs) => {
      const n = document.createElementNS('http://www.w3.org/2000/svg',tag);
      for (const [k,v] of Object.entries(attrs)) n.setAttribute(k,String(v));
      return n;
    };
    let plotWidth = 0;
    function drawChart() {
      plotWidth = plot.clientWidth;
      const today = state.brief?.beijingDate || new Date(Date.now()+28800000).toISOString().slice(0,10);
      const end = Date.parse(today);
      const data = points.filter(p=>{
        const age = (end-Date.parse(p.date))/86400000;
        return age>=0 && age<period;
      });
      const avg = currentTrend()?.avgDailyEnergyKwh;
      summary.replaceChildren();
      if (!data.length) {
        detail.replaceChildren();
        empty(plot,'history','近 '+period+' 天暂无电量记录',state.isStatic ? '' : '查询电费后可查看剩余电量。','green');
        return;
      }
      const width = plotWidth || 480;
      const height = width<420 ? 190 : 232;
      const values = data.map(p=>p.remainingEnergyKwh);
      const low = Math.min(...values), high = Math.max(...values);
      const pad = Math.max((high-low)*.1,1);
      const lo = low>=0 ? Math.max(0,Math.floor(low-pad)) : Math.floor(low-pad);
      const hi = Math.ceil(high+pad);
      const x0 = Math.max(34,String(lo).length*7+9,String(hi).length*7+9);
      const x1 = width-21, bottom = height-28;
      const start = Date.parse(data[0].date);
      const span = Date.parse(data.at(-1).date)-start;
      const coords = data.map(p=>({
        x:span ? x0+(x1-x0)*(Date.parse(p.date)-start)/span : (x0+x1)/2,
        y:bottom-(p.remainingEnergyKwh-lo)/(hi-lo)*(bottom-15)
      }));
      const svg = svgEl('svg',{viewBox:'0 0 '+width+' '+height,'aria-hidden':true});
      const fill = svgEl('linearGradient',{id:'electricFill',x2:0,y2:1});
      for (const [offset,alpha] of [[0,.23],[1,.015]]) {
        fill.append(svgEl('stop',{offset,'stop-color':'var(--accent)','stop-opacity':alpha}));
      }
      svg.append(fill);
      const label = (value,x,y,anchor)=>{
        const item = svgEl('text',{x,y,'text-anchor':anchor});
        item.textContent = value;
        svg.append(item);
      };
      const ticks = Math.min(4,hi-lo);
      for (let i=0;i<=ticks;i++) {
        const y = 15+(bottom-15)*i/ticks;
        svg.append(svgEl('line',{x1:x0,x2:x1,y1:y,y2:y,stroke:'var(--border)'}));
        label(Math.round(hi-(hi-lo)*i/ticks),x0-9,y+4,'end');
      }
      const labels = [0];
      let hasGap = false;
      let first = 0;
      // Do not fill or draw a continuous curve across dates with no readings.
      for (let i=1;i<=coords.length;i++) {
        if (i<coords.length) {
          if (coords[i].x-coords[labels.at(-1)].x>=54 && x1-coords[i].x>=54) labels.push(i);
          if (Date.parse(data[i].date)-Date.parse(data[i-1].date)===86400000) continue;
          hasGap = true;
          const a = coords[i-1], b = coords[i];
          svg.append(svgEl('line',{class:'utility-gap',x1:a.x,x2:b.x,y1:a.y,y2:b.y}));
        }
        if (i-first>1) {
          const group = coords.slice(first,i);
          const line = group.map(({x,y})=>x+','+y).join(' ');
          svg.append(svgEl('polygon',{points:group[0].x+','+bottom+' '+line+' '+group.at(-1).x+','+bottom,
            fill:'url(#electricFill)'}));
          svg.append(svgEl('polyline',{class:'power-curve',points:line,fill:'none',stroke:'var(--accent)',
            'stroke-width':2.5,'stroke-linejoin':'round','stroke-linecap':'round'}));
        }
        first = i;
      }
      if (coords.length>1) labels.push(coords.length-1);
      for (const i of labels) label(data[i].date.slice(5),coords[i].x,height-5,'middle');
      const guide = svgEl('line',{class:'utility-rule',y2:bottom});
      svg.append(guide);
      coords.forEach(({x,y},i)=>{
        svg.append(svgEl('circle',{cx:x,cy:y,r:data.length>14 ? 2.6 : 4,
          fill:data[i].recharged?'var(--ok)':'var(--accent)',stroke:'var(--surface)','stroke-width':1.3}));
      });
      const cursor = svgEl('circle',{r:6,stroke:'var(--surface)','stroke-width':2.5});
      svg.append(cursor);
      const control = el('div',{className:'utility-plot',tabIndex:0,role:'slider',
        'aria-valuemin':1,'aria-valuemax':data.length,'aria-label':'每日末次电量和余额，用左右方向键查看'},[svg]);
      let active;
      const pick = i=>{
        if (active===i) return;
        active = i;
        const p = data[i], {x,y} = coords[i];
        cursor.setAttribute('cx',x);
        cursor.setAttribute('cy',y);
        cursor.setAttribute('fill',p.recharged?'var(--ok)':'var(--accent)');
        guide.setAttribute('x1',x);
        guide.setAttribute('x2',x);
        guide.setAttribute('y1',y);
        detail.replaceChildren(text('',p.date),named('strong','',p.remainingEnergyKwh.toFixed(2)+' 度'),
          text('',money(p.remainingMoneyCny)));
        if (p.recharged) detail.append(text('utility-state good','疑似充值'));
        control.setAttribute('aria-valuenow',i+1);
        control.setAttribute('aria-valuetext',Array.from(detail.children,c=>c.textContent).join('，'));
      };
      control.onpointerdown = control.onpointermove = event=>{
        const rect = svg.getBoundingClientRect();
        const x = (event.clientX-rect.left)*width/rect.width;
        let closest = 0;
        for (let i=1;i<coords.length;i++) {
          if (Math.abs(coords[i].x-x)<Math.abs(coords[closest].x-x)) closest=i;
        }
        pick(closest);
      };
      control.onkeydown = event=>{
        const targets = {ArrowLeft:active-1,ArrowRight:active+1,ArrowDown:active-1,
          ArrowUp:active+1,Home:0,End:data.length-1};
        if (Object.hasOwn(targets,event.key)) {
          event.preventDefault();
          pick(Math.max(0,Math.min(data.length-1,targets[event.key])));
        }
      };
      pick(data.length-1);
      plot.replaceChildren(control);
      if (room) summary.append(text('',/宿舍/.test(room) ? room : '宿舍 '+room));
      summary.append(text('','每日末次读数'));
      if (hasGap) summary.append(text('utility-gap-note','虚线为缺测时段'));
      if (Number.isFinite(avg)) summary.append(text('','历史日均 '+avg+' 度'));
    }
    if (typeof ResizeObserver!=='undefined') {
      new ResizeObserver(()=>{
        if (plot.clientWidth && plot.clientWidth!==plotWidth && points.length) drawChart();
      }).observe(plot);
    }
`;
