// Only use direct course groups. Parent headings may overlap, and the registrar
// can recognise a course differently from the simple forecast.
type Group={title:string;requiredCredits?:string;earnedCredits?:string;gapNote?:string};
type Course={code:string;name:string;group?:string};
const amount=(s?:string)=>s&&/^\d{1,4}(?:\.\d+)?$/.test(s.trim())?Number(s):undefined;
const count=(s?:string)=>s&&/^\d+$/.test(s)?Number(s):'零一二三四五六七八九十'.indexOf(s||'-');
const round=(n:number)=>Math.round(n*100)/100;

export function choiceRules(groups:Group[],courses:Course[],passed:(c:Course)=>boolean){
  const result=new Map<string,{title:string;count:number;credits:number;cap:number|null;initial:number;initialCredits:number}>();
  const review=new Set<string>();
  const key=(s:string)=>s.normalize('NFKC').replace(/\s/g,'').toUpperCase();
  const membership=new Map<string,Set<string>>();
  const members=new Map<string,Course[]>();
  for(const c of courses){
    if(!c.group)continue;
    const id=key(c.code||c.name);
    const set=membership.get(id)||new Set<string>();
    set.add(c.group);membership.set(id,set);
    const rows=members.get(c.group)||[];
    rows.push(c);members.set(c.group,rows);
  }
  const seen=new Set<string>();
  for(const group of groups){
    const {title}=group;
    const source=(title+' '+(group.gapNote||'')).normalize('NFKC').replace(/\s/g,'');
    if(!/任选|选修|至少选|选满|选读|[一二三四五六七八九十\d]选/.test(source))continue;
    const rows=members.get(title)||[];
    if(!rows.length||seen.has(title)||/或|子项|每类|分组|不低于.*(?:比例|%)|其中|任选其一/.test(source)||
      rows.some(c=>membership.get(key(c.code||c.name))!.size>1)){
      result.delete(title);review.add(title);continue;
    }
    seen.add(title);
    const required=count(source.match(/(?:任选|至少选修?|选满|选读|[一二三四五六七八九十\d]选)(\d{1,3}|[一二三四五六七八九十])(?:门|科|(?=[,。;)]|$))/)?.[1]);
    const credits=amount(source.match(/(?:至少(?:选修?|修满)?|选满|任选)(\d+(?:\.\d+)?)学分/)?.[1]);
    const cap=amount(source.match(/(?:最多(?:认定|计入|选修)?|上限(?:为)?|不超过)(\d+(?:\.\d+)?)学分/)?.[1])??null;
    const need=Math.max(credits??0,amount(group.requiredCredits)??0);
    const earned=amount(group.earnedCredits);
    if((!need && required<1 && cap===null) || (earned==null&&(need>0||cap!==null)) || (cap!==null && cap<need)){
      review.add(title);continue;
    }
    const initial=new Set(rows.filter(passed).map(c=>key(c.code||c.name))).size;
    result.set(title,{title,count:Math.max(0,required),credits:need,cap,initial,initialCredits:earned||0});
  }
  return {result,review:[...review]};
}

export function projectChoices(rules:ReturnType<typeof choiceRules>['result']){
  const groups=new Map([...rules].map(([name,r])=>[name,{...r,projected:r.initial,projectedCredits:r.initialCredits}]));
  const remaining=(name:string)=>{
    const r=groups.get(name);
    return !!r&&(r.projected<r.count||r.projectedCredits<r.credits);
  };
  function accept(name:string,amount:number){
    const group=groups.get(name);
    if(!group)return amount;
    const approved=group.cap===null ? amount : round(Math.max(0,Math.min(amount,group.cap-group.projectedCredits)));
    group.projected++;
    group.projectedCredits=round(group.projectedCredits+approved);
    return approved;
  }
  return {groups,remaining,accept};
}
