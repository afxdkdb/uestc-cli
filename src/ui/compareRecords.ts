export const compareRecords = String.raw`
  const archiveLabels={
    myPlaces:'地点路线',lifeLog:'生活记录',merit:'评奖方案',growth:'成长中心',house:'宿舍账本',pocket:'补记支出',spendTarget:'储蓄目标',roomNotes:'教室体验',
    tasks:'日程',courseNotes:'课程笔记',studyWindows:'自习时段',studyConfig:'复习设置',focusLog:'专注记录',
    subjects:'学科',creditPlan:'学分规划',kinds:'分类',merchantRules:'商户规则',payments:'缴费记录',rooms:'自习室',
    destinations:'目的地',tags:'标签',requiredCredits:'要求学分',earnedCredits:'已获学分',budget:'预算',travel:'通勤时间',
    awayFrom:'离校日期',awayTo:'返校日期',awayLimit:'假期阈值',fromCampus:'出发校区',holiday:'假日',transit:'路程',
    powerDays:'用电天数',feedStars:'消息星标',feedArchived:'归档标记',words:'订阅词',appearance:'外观',draft:'选课草稿',goals:'成绩目标与学业自查'
  };
  function archiveValue(key,value) {
    if(key!=='tasks' || !Array.isArray(value))return value;
    // Time conflicts are derived from each device's local timetable.
    return value.map(({conflict,...task})=>task);
  }
  function portableParts(key,value) {
    if(['tasks','payments','rooms','feedStars','feedArchived'].includes(key)){
      const counts=new Map();
      return new Map((value||[]).map(item=>{
        const id=typeof item==='string'?item:item.id||JSON.stringify([item.date,item.cents,item.who,item.note,item.room]);
        const index=counts.get(id)||0;
        counts.set(id,index+1);
        return [JSON.stringify([id,index]),item];
      }));
    }
    if(['courseNotes','studyConfig','focusLog','subjects','creditPlan','kinds','merchantRules','destinations','tags'].includes(key))
      return new Map(Object.entries(value||{}));
    return new Map(value===undefined?[]:[['',value]]);
  }
  function portableDiff(local,file,extra) {
    const rows=[];
    const keys=[...backupKeys,...Object.keys(extra||{})];
    for(const key of keys) {
      const [a,b]=extra?.[key]||[archiveValue(key,local[key]),archiveValue(key,file[key])];
      const left=portableParts(key,a),right=portableParts(key,b);
      for(const id of new Set([...left.keys(),...right.keys()])){
        const current=left.get(id),remote=right.get(id);
        if(JSON.stringify(current)===JSON.stringify(remote))continue;
        rows.push({key,id,current,remote,side:current===undefined?'remote':'local'});
      }
    }
    return rows;
  }
  function pickedRecords(local,choices){
    const result={...local};
    for(const key of backupKeys){
      const edits=choices.filter(row=>row.key===key && row.side==='remote');
      if(!edits.length)continue;
      const items=portableParts(key,local[key]);
      for(const row of edits) {
        if(row.remote===undefined)items.delete(row.id);
        else items.set(row.id,row.remote);
      }
      if(['tasks','payments','rooms','feedStars','feedArchived'].includes(key)){
        if(['feedStars','feedArchived'].includes(key) && items.size>500)throw Error('filters');
        result[key]=[...items.values()];
      }else if(['courseNotes','studyConfig','focusLog','subjects','creditPlan','kinds','merchantRules','destinations','tags'].includes(key))
        result[key]=Object.fromEntries(items);
      else if(items.has(''))result[key]=items.get('');
      else delete result[key];
    }
    if(result.tasks && taskGraphError(result.tasks))throw Error('dependencies');
    return result;
  }
  function choiceList(rows,update) {
    const group=box('plus-results');
    const filters=select([['all','全部差异'],['both','双方都有'],['local','仅本机有'],['remote','仅备份有']],'all','差异范围');
    const list=box('plus-results'),pagination=flex();
    const names={id:'编号',name:'名称',date:'日期',from:'开始',to:'结束',place:'地点',kind:'类型',done:'完成',
      priority:'优先级',urgency:'紧急程度',subtasks:'子任务',dependsOn:'前置任务',notes:'笔记',links:'链接',
      cents:'金额（分）',who:'成员',sourceTitle:'通知',sourceWhen:'原截止时间'};
    function detail(value){
      if(value===undefined)return '无记录';
      if(!value || typeof value!=='object')return String(value);
      return Object.entries(value).map(([key,v])=>(Object.hasOwn(names,key)?names[key]:key)+' · '+
        (typeof v==='object'?JSON.stringify(v):typeof v==='boolean'?v?'是':'否':v)).join('\n');
    }
    let page=0;
    function draw(){
      list.replaceChildren();pagination.replaceChildren();
      const matching=rows.filter(row=>filters.value==='all'||filters.value===(row.current===undefined?'remote':row.remote===undefined?'local':'both'));
      if(!matching.length)list.append(help('此范围没有差异。'));
      const end=Math.max(1,Math.ceil(matching.length/12));
      for(const row of matching.slice(page*12,page*12+12)){
        const value=row.remote??row.current;
        const name=value?.name||value?.who||(!row.id.startsWith('[')?row.id:'');
        const title=archiveLabels[row.key]+(name?' · '+name:'');
        const which=select([['local',row.current===undefined?'不导入':'保留本机'],['remote',row.remote===undefined?'删除此项':'采用备份']],row.side,title+'的处理方式');
        which.onchange=()=>{row.side=which.value;update();};
        const body=box('record-values');
        for(const [title,data] of [['本机',row.current],['备份',row.remote]])
          body.append(box('',node('strong',title),node('pre',detail(data))));
        list.append(box('record-diff',box('plus-top',node('strong',title),which),body));
      }
      if(page>0)pagination.append(btn('前一页',()=>{page--;draw();}));
      pagination.append(node('span',(page+1)+' / '+end+' · '+matching.length+' 项'));
      if(page+1<end)pagination.append(btn('后一页',()=>{page++;draw();}));
    }
    filters.onchange=()=>{page=0;draw();};
    group.append(filters,list,pagination);
    draw();return group;
  }
`;
