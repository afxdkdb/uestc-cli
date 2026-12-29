type Grade={credits:number;gpa:number};
type Rules={weights:number[];caps:number[];goal:number;rankLimit:number};
type Record={category:number;points:number};
type Rank={day:string;place:number;total:number};

const bounded=(n:number,max:number)=>Number.isFinite(n)&&n>=0&&n<=max;
export function meritForecast(base:Grade, additions:Grade[], evidence:Record[], ranks:Rank[], rules:Rules){
  if(rules.weights.length!==3||rules.caps.length!==3||rules.weights.some(n=>!bounded(n,100))||
    Math.abs(rules.weights.reduce((a,b)=>a+b,0)-100)>1e-8||
    rules.caps.some(n=>!bounded(n,10000)||!n)||rules.caps[0]!>10||
    !bounded(rules.goal,100)||!bounded(rules.rankLimit,100)||!rules.rankLimit)
    throw Error('三项权重相加须为 100%，请核对各项满分、排名目标和目标分。');
  const grades=[base,...additions];
  if(grades.some(g=>!bounded(g.credits,800)||!bounded(g.gpa,rules.caps[0]!))||
    additions.some(g=>!g.credits))throw Error('请按实际绩点上限填写绩点，预测课程学分需大于零。');
  const credits=grades.reduce((n,row)=>n+row.credits,0);
  if(!credits)throw Error('请填写实际计绩学分或添加预测课程。');
  const gpa=grades.reduce((n,row)=>n+row.credits*row.gpa,0)/credits;
  const parts=[gpa,0,0];
  for(const row of evidence){
    if(![1,2].includes(row.category)||!bounded(row.points,10000))throw Error('请核对成果类别和分值。');
    parts[row.category]=parts[row.category]!+row.points;
  }
  const values=parts.map((value,i)=>Math.min(1,value/rules.caps[i]!)*rules.weights[i]!);
  const total=values.reduce((a,b)=>a+b,0);
  const history=[...ranks].sort((a,b)=>a.day.localeCompare(b.day)).map(r=>{
    if(!Number.isInteger(r.place)||!Number.isInteger(r.total)||r.place<1||r.place>r.total||
      r.total>1000000||!/^\d{4}-\d{2}-\d{2}$/.test(r.day))throw Error('请输入有效的排名记录。');
    return {...r,percent:100*r.place/r.total};
  });
  const last=history.at(-1);
  return {credits,gpa,parts,values,total,short:Math.max(0,rules.goal-total),history,
    rankMet:last?last.percent<=rules.rankLimit:null};
}
