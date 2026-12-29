// Shared by the floating and docked assistants. Pure helpers never initiate a request.
export const assistantInsights = String.raw`
  function rankAssistantFiles(files,q){
    const chunks=q.toLowerCase().match(/[a-z0-9]{2,}|[\u4e00-\u9fff]+/g)||[];
    const terms=new Map();
    for(const word of chunks){
      if(word.length<=32)terms.set(word,Math.min(10,word.length*2));
      if(word.length<3||word.charCodeAt(0)<256)continue;
      for(let size=4;size>=2;size--)for(let i=0;i+size<=word.length;i++){
        if(terms.size>=48)break;
        terms.set(word.slice(i,i+size),size);
      }
    }
    const tokens=Array.from(terms).sort((a,b)=>b[1]-a[1]).slice(0,48);
    const page=/第\s*(\d+)\s*页/.exec(q)?.[1];
    const budget=Math.floor(2680/Math.max(files.length,1));
    return files.map((file,i)=>{
      const ranked=file.passages.map((p,n)=>{
        const text=p.text.toLowerCase();
        let score=0,focus=0;
        if(page&&String(p.ref).match(/\d+/g)?.includes(page))score+=1000;
        for(const [token,weight] of tokens){
          const pos=text.indexOf(token);
          if(pos===-1)continue;
          if(!score)focus=pos;
          score+=weight;
        }
        return {p,n,score,focus};
      }).sort((a,b)=>b.score-a.score||a.n-b.n);
      const limit=Math.max(4,Math.floor(budget/210));
      const selected=ranked.filter(row=>row.score>0).slice(0,limit);
      // With no term matches, spread samples across the document instead of only showing its start.
      if(!selected.length)for(let n=0;n<Math.min(limit,ranked.length);n++)
        selected.push(ranked[Math.floor(n*ranked.length/Math.min(limit,ranked.length))]);
      const share=selected.length>0;
      const snippets=selected.sort((a,b)=>a.n-b.n).map(({p,n,focus})=>{
        const ref=String(p.ref||'第 '+(n+1)+' 段').slice(0,44).replace(/\s+/g,' ');
        const width=Math.max(60,Math.floor(budget/selected.length)-ref.length-7);
        const start=Math.max(0,Math.min(focus-Math.floor(width/3),p.text.length-width));
        const quote=(start?'…':'')+p.text.slice(start,start+width)+(p.text.length>start+width?'…':'');
        return {ref,quote,index:n};
      });
      return {title:'资料 '+(i+1),text:snippets.map(s=>'['+s.ref+'] '+s.quote).join('\n'),
        share,snippets,matched:!!ranked[0]?.score,total:ranked.length};
    });
  }
  function assistantDigest(rows,rounds){
    if(![1,2,4].includes(rounds))return '';
    const picks=rows.slice(-rounds);
    const budget=Math.floor(1000/Math.max(1,picks.length));
    const condense=(s,n)=>{
      const t=s.replace(/\s+/g,' ').trim();
      return t.length<=n?t:t.slice(0,Math.floor(n*.6))+'…'+t.slice(-Math.floor(n*.4));
    };
    return picks.map(r=>'问 '+condense(r.q,Math.floor(budget*.35))+'\n答 '+condense(r.a,Math.floor(budget*.65))).join('\n');
  }
  function assistantSpending(prefs,date){
    const month=date.slice(0,7);
    const valid=n=>Number.isSafeInteger(n)&&n>=0?n:0;
    const read=(row,key)=>row?.[key]===date.slice(0,key==='month'?7:10)?
      {count:valid(row.count),used:valid(row.used),input:valid(row.input),output:valid(row.output)}:
      {count:0,used:0,input:0,output:0};
    const monthTotal=read(prefs.cloudSpend,'month');
    const today=read(prefs.cloudDaily,'day');
    const unit=valid(prefs.cloudRates?.unit),limit=valid(prefs.cloudRates?.limit),daily=valid(prefs.cloudRates?.daily);
    const blocked=!!(daily&&(!unit||today.used+unit>daily)||limit&&(!unit||monthTotal.used+unit>limit));
    return {...monthTotal,month,today,day:date.slice(0,10),unit,limit,daily,blocked};
  }
  function accountForAssistantRequest(prefs,when){
    const {month,count,used,input,output,unit,day,today,blocked}=assistantSpending(prefs,when);
    if(blocked)return null;
    prefs.cloudSpend={month,count:count+1,used:used+unit,input,output};
    prefs.cloudDaily={day,count:today.count+1,used:today.used+unit,input:today.input,output:today.output};
    return unit;
  }
  function assistantUsageReceipt(prefs,row,usage){
    if(!usage||!row||row.input!==undefined||!prefs.modelCalls?.includes(row)||
       ![usage.input,usage.output].every(n=>Number.isSafeInteger(n)&&n>=0&&n<100000000))return;
    row.input=usage.input;row.output=usage.output;
    if(row.provider.startsWith('DeepSeek')){
      const date=new Date(row.when+28800000).toISOString();
      for(const [entry,key,length] of [[prefs.cloudSpend,'month',7],[prefs.cloudDaily,'day',10]]){
        if(entry?.[key]===date.slice(0,length)){entry.input+=row.input;entry.output+=row.output;}
      }
    }
    return true;
  }
`;
