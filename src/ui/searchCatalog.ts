// Reuse existing service destinations, descriptions and safe external anchors.
export const searchCatalog = String.raw`
  function searchCatalog() {
    const features = {
      growth:['cap','blue','科研、竞赛、升学、就业与申请材料'],
      house:['home','green','宿舍公共开支与结算'],
      atlas:['bus','blue','地图、出发时间和路线'],
      services:['home','green','校园生活、寄取件和借阅'],
      knowledge:['book','purple','课程资料和错题复习'],
      pathway:['cap','gold','多学期推演和先修检查'],
      devices:['sliders','blue','同步中心与恢复'],
      availability:['tasks','green','实时协作与宿舍清单'],
      grade: ['cap','purple','绩点与各学期成绩','honors'],
      room: ['book','blue','寻找空闲教室','credits'],
      plan: ['calendar','gold','课程、考试与待办','exam'],
      bill: ['card','green','消费流水与预算','purse'],
      lessons: ['calendar','purple','调整课程与上课时间'],
      elections: ['readAll','blue','查看选课记录'],
      degree: ['layers','green','培养方案与学分进度'],
      grad: ['university','blue','研究生教学服务'],
      revision: ['exam','gold','考试倒计时与备考'],
      studyPlan: ['sparkle','purple','选择考试安排复习'],
      todos: ['tasks','green','跟进任务与截止时间'],
      reviewTask: ['calendar','purple','新建或编辑日程'],
      timeline: ['history','blue','课表和考表变更'],
      collections: ['star','gold','查找收藏的通知'],
      attachments: ['download','blue','查看通知附件'],
      diagnostics: ['shield','green','查询服务连接状态'],
      settings: ['sliders','purple','主题、隐私与备份'],
    };
    const tools = [];
    for (const [key,[glyph,tone,note,art]] of Object.entries(features)) {
      const title = key==='reviewTask'?'添加日程':titles[key];
      const go = ()=>{
        if (key==='reviewTask') open(key,{date:nowDay});
        else if (key==='studyPlan') open('revision');
        else open(key);
      };
      tools.push({title,note,glyph,tone,go,art});
    }
    const pages = navButtons.map(button=>{
      const key = button.dataset.view;
      const source = document.querySelector('#serviceDirectory [data-kind=page][data-destination="'+key+'"]');
      return {
        title:button.querySelector('span').textContent,
        note:source?.querySelector('small')?.textContent || button.dataset.group,
        picture:button.querySelector('svg'),
        tone:({日常:'purple',学习:'blue',校园生活:'green'})[button.dataset.group],
        go:()=>{modal.close();navigate(key);}
      };
    });
    const sites = [...document.querySelectorAll('.campus-sites a')].map(link=>({
      title:link.querySelector('strong').textContent,
      note:link.querySelector('small').textContent,link,glyph:'external',tone:'blue'
    }));
    return {tools,pages,sites};
  }

  function searchArt(key) {
    const art = $('art-'+key).content.firstElementChild.cloneNode(true);
    // The dashboard underneath this dialog can contain the same illustration.
    for (const gradient of art.querySelectorAll('linearGradient')) {
      const ref = 'url(#'+gradient.id+')';
      gradient.id = 'finder-'+gradient.id;
      for (const part of art.querySelectorAll('[fill]')) {
        if (part.getAttribute('fill')===ref) part.setAttribute('fill','url(#'+gradient.id+')');
      }
    }
    return art;
  }

  function searchItem(item,query='',featured=false) {
    const {note,link,tone,art,picture,glyph,go} = item;
    const title = String(item.title || '未命名');
    const row = link ? link.cloneNode(false) : el('button',{type:'button',onclick:go});
    row.className = 'finder-item '+(featured?'finder-feature':'desk-line')+(link?' site-result':'');
    row.dataset.tone = tone || 'purple';
    const name = node('strong',title);
    const pos = query ? title.toLowerCase().indexOf(query.toLowerCase()) : -1;
    if (pos>=0) name.replaceChildren(title.slice(0,pos),node('mark',title.slice(pos,pos+query.length)),title.slice(pos+query.length));
    const copy = el('span',{className:'finder-copy'},[name,node('small',note)]);
    if (featured) row.append(copy,searchArt(art));
    else {
      const symbol = picture ? picture.cloneNode(true) : icon(glyph);
      row.append(el('span',{className:'finder-glyph'},[symbol]),copy,icon(link?'arrow':'right'));
    }
    if (link) row.title = title+' · 在新标签页打开';
    return row;
  }

  function searchHome({tools,pages,sites}) {
    const quick = box('finder-quick',...tools.filter(t=>t.art).map(t=>searchItem(t,'',true)));
    const groups = [['工具箱',tools.filter(t=>!t.art)],['校园页面',pages],['友情链接',sites]];
    const choices = el('div',{className:'finder-choices',role:'group','aria-label':'服务类别'});
    const thumb = el('i',{className:'leaf-thumb','aria-hidden':'true'});
    const grid = box('finder-grid');
    const choose = i=>{
      for (const [j,b] of buttons.entries()) b.setAttribute('aria-pressed',String(i===j));
      thumb.style.transform = 'translateX('+(100*i)+'%)';
      grid.replaceChildren(...groups[i][1].map(t=>searchItem(t)));
      if (!reducedMotion()) grid.animate?.([{opacity:.35,transform:'translateY(5px)'},{opacity:1,transform:'none'}],
        {duration:220,easing:'ease-out'});
    };
    const buttons = groups.map(([label,items],i)=>{
      const button = el('button',{type:'button',onclick:()=>choose(i)},[label,node('small',items.length)]);
      button.onkeydown = event=>{
        if (!['ArrowRight','ArrowLeft'].includes(event.key)) return;
        event.preventDefault();
        const next = (i+(event.key==='ArrowRight'?1:-1)+groups.length)%groups.length;
        buttons[next].focus();
        choose(next);
      };
      return button;
    });
    choices.append(thumb,...buttons);
    choose(0);
    return box('finder-home',node('h3','快捷入口'),quick,
      box('finder-heading',node('h3','服务导航'),choices),grid);
  }
`;
