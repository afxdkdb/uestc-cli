// Text layer first. Only explicitly supported JPEG scans are passed to the local
// recognizer. No links, scripts, attachments or remote resources are loaded.
const latin=(bytes:Uint8Array)=>{
  let result='';
  for(let i=0;i<bytes.length;i+=16384)result+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return result;
};
const hex=(s:string)=>parseInt(s,16);
const unicode=(value:string)=>value.match(/.{4}/g)?.map(x=>String.fromCharCode(hex(x))).join('')||'';
function cmap(text:string,budget:{left:number}){
  const map=new Map<string,string>();
  for(const block of text.matchAll(/beginbf(char|range)([\s\S]*?)endbf(?:char|range)/g)){
    const chunk=block[2]!;
    if(block[1]==='char'){
      for(const pair of chunk.matchAll(/<([\da-f]{2,8})>\s*<([\da-f]{4,32})>/gi)){
        if(--budget.left<0)throw Error('PDF 字符表过大。');
        map.set(pair[1]!.toUpperCase(),unicode(pair[2]!));
      }
    }else for(const range of chunk.matchAll(/<([\da-f]{2,8})>\s*<([\da-f]{2,8})>\s*(?:<([\da-f]{4})>|\[([^\]]*)\])/gi)){
      const a=hex(range[1]!),b=hex(range[2]!);
      const list=range[4]?.match(/[\da-f]{4,32}/gi);
      for(let i=a;i<=b;i++){
        if(--budget.left<0)throw Error('PDF 字符表过大。');
        const value=list?unicode(list[i-a]||''):String.fromCharCode(hex(range[3]!)+i-a);
        map.set(i.toString(16).toUpperCase().padStart(range[1]!.length,'0'),value);
      }
    }
  }
  return map;
}
function decodeLiteral(token:string,table?:Map<string,string>){
  const inner=token.slice(1,-1);
  const raw=token[0]==='<'?inner.replace(/\s/g,'').toUpperCase():
    Array.from(inner.replace(/\x5c([0-7]{1,3}|.)/g,(_,s:string)=>/^\d/.test(s)?String.fromCharCode(parseInt(s,8)):
      ({n:'\n',r:'\r',t:'\t'} as Record<string,string>)[s]||s),c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('').toUpperCase();
  if(raw.startsWith('FEFF'))return unicode(raw.slice(4));
  let out='';
  for(let i=0;i<raw.length;){
    const match=table?.get(raw.slice(i,i+4));
    if(match && i+4<=raw.length){out+=match;i+=4;continue;}
    const pair=raw.slice(i,i+2);
    const val=hex(pair);
    out+=table?.get(pair)??(val>=32&&val<127?String.fromCharCode(val):' ');
    i+=2;
  }
  return out;
}
function pageText(text:string,fonts:Map<string,Map<string,string>>){
  let table:Map<string,string>|undefined, out='';
  for(const block of text.matchAll(/\bBT\b([\s\S]*?)\bET\b/g)){
    for(const token of block[1]!.matchAll(/\/([\w+.-]+)\s+[\d.]+\s+Tf|<[\dA-Fa-f\s]+>|\((?:\x5c[\s\S]|[^()\x5c])*\)|\bT[dD]|\bT\*/g)){
      if(token[1])table=fonts.get(token[1]);
      else if(token[0][0]==='T')out+='\n';
      else out+=decodeLiteral(token[0],table);
      if(out.length>300000)throw Error('PDF 正文较长，请按章节导入。');
    }
    out+='\n';
  }
  return out.replace(/[ \t]+/g,' ').trim();
}

export async function pdfText(bytes:Uint8Array,expand:(data:Uint8Array,raw:boolean)=>Promise<Uint8Array>,recognize?:(data:ArrayBuffer)=>Promise<string>){
  const raw=latin(bytes);
  if(!raw.startsWith('%PDF-')||/\/Encrypt\b/.test(raw))throw Error('不支持加密或损坏的 PDF。');
  const objects=new Map<string,string>(),streams=new Map<string,string>();
  const scans=new Map<string,Uint8Array>();
  const maps=new Map<string,Map<string,string>>();
  const budget={left:100000};
  for(const obj of raw.matchAll(/\b(\d{1,10})\s+\d{1,6}\s+obj\b([\s\S]*?)\bendobj\b/g)){
    if(objects.size>12000)throw Error('PDF 结构较大，请分章节导入。');
    const [whole,id,body]=obj as unknown as [string,string,string];
    const start=/\bstream\r?\n/.exec(body);
    const meta=body.slice(0,start?.index);
    objects.set(id,meta);
    if(!start||/\/(?:FontFile\d?|Length1|Metadata|XRef)\b/.test(meta))continue;
    const left=obj.index!+whole.indexOf(body)+start.index+start[0].length;
    const end=body.lastIndexOf('endstream');
    if(end<=start.index)continue;
    const length=Number(meta.match(/\/Length\s+(\d+)\s*(?:\/|>>)/)?.[1]);
    const contentLength=end-start.index-start[0].length;
    const trim=body[end-1]==='\n'?(body[end-2]==='\r'?2:1):0;
    const buffer=bytes.subarray(left,left+(length>0 && length<=contentLength?length:contentLength-trim));
    if(/\/Subtype\s*\/Image\b/.test(meta)){
      const width=Number(/\/Width\s+(\d+)/.exec(meta)?.[1]),height=Number(/\/Height\s+(\d+)/.exec(meta)?.[1]);
      if(recognize&&/\/Filter\s*\/DCTDecode\b/.test(meta)&&width>=320&&height>=320&&width*height<=12000000
        &&buffer[0]===255&&buffer[1]===216)scans.set(id,buffer);
      continue;
    }
    let content:string;
    if(/\/FlateDecode\b/.test(meta)){
      try{content=latin(await expand(buffer,false));}
      catch{throw Error('PDF 压缩流不支持或过大，请改用文本导入。');}
    }else if(/\/Filter\b/.test(meta))continue;
    else content=latin(buffer);
    if(/\/Type\s*\/ObjStm\b/.test(meta)){
      // PDF 1.5+ may keep the page tree or font dictionaries in object streams.
      // Only decode the indexed object bodies. Never follow executable actions.
      const count=Number(meta.match(/\/N\s+(\d+)/)?.[1]);
      const offset=Number(meta.match(/\/First\s+(\d+)/)?.[1]);
      if(!Number.isSafeInteger(count)||count<1||count>12000-objects.size||
        !Number.isSafeInteger(offset)||offset<1||offset>Math.min(content.length,300000))
        throw Error('PDF 压缩对象目录不完整或过大。');
      const pairs=content.slice(0,offset).trim().split(/\s+/);
      if(pairs.length!==count*2||!pairs.every(v=>/^\d{1,10}$/.test(v)))
        throw Error('PDF 压缩对象索引无效。');
      for(let i=0;i<count;i++){
        const key=pairs[2*i]!,start=offset+Number(pairs[2*i+1]);
        const end=i+1<count?offset+Number(pairs[2*i+3]):content.length;
        if(end<start||end>content.length)throw Error('PDF 压缩对象偏移无效。');
        objects.set(key,content.slice(start,end));
      }
    }else if(content.includes('beginbf'))maps.set(id,cmap(content,budget));
    else if(/\bBT\b/.test(content))streams.set(id,content);
  }
  const refs=(text:string)=>Array.from(text.matchAll(/(\d+)\s+\d+\s+R/g),r=>r[1]!);
  const pages:string[]=[];
  const catalog=[...objects.values()].find(t=>/\/Type\s*\/Catalog\b/.test(t));
  const queue=[catalog?.match(/\/Pages\s+(\d+)/)?.[1]];
  const seen=new Set<string>();
  for(let i=0;i<queue.length;i++){
    const id=queue[i];
    if(!id||seen.has(id))continue;
    seen.add(id);
    const obj=objects.get(id)||'';
    if(/\/Type\s*\/Page\b/.test(obj))pages.push(id);
    else queue.splice(i+1,0,...refs(obj.match(/\/Kids\s*\[([^\]]*)\]/)?.[1]||'').slice(0,1000));
    if(queue.length>3000)throw Error('PDF 页数过多，请分章节导入。');
  }
  if(!pages.length)throw Error('无法确认 PDF 页面顺序，请另存为文本后导入。');
  const result=[];
  let remaining=16e6;
  let recognized=0;
  for(const [i,id] of pages.entries()){
    const page=objects.get(id)!;
    let source=page;
    for(let depth=0;depth<12&&!/\/Resources\b/.test(source);depth++){
      const parent=objects.get(source.match(/\/Parent\s+(\d+)/)?.[1]||'');
      if(!parent)break;
      source=parent;
      remaining-=source.length;
      if(remaining<0)throw Error('PDF 资源过多，请按章节导入。');
    }
    const resources=objects.get(source.match(/\/Resources\s+(\d+)/)?.[1]||'')||source;
    const fonts=objects.get(resources.match(/\/Font\s+(\d+)/)?.[1]||'')||resources;
    remaining-=fonts.length;
    if(remaining<0)throw Error('PDF 资源过多，请按章节导入。');
    const lookup=new Map<string,Map<string,string>>();
    for(const f of fonts.matchAll(/\/([\w+.-]+)\s+(\d+)\s+\d+\s+R/g)){
      const ref=objects.get(f[2]!)?.match(/\/ToUnicode\s+(\d+)/)?.[1];
      const table=ref&&maps.get(ref);
      if(table)lookup.set(f[1]!,table);
    }
    const content=refs(page.match(/\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R)/)?.[1]||'');
    let text='';
    for(const ref of content){
      const stream=streams.get(ref)||'';
      remaining-=stream.length;
      if(remaining<0)throw Error('PDF 正文过长，请按章节导入。');
      text+=pageText(stream,lookup)+'\n';
    }
    if(text.trim())result.push({ref:'第 '+(i+1)+' / '+pages.length+' 页',text});
    else if(recognize&&scans.size){
      const source=objects.get(resources.match(/\/XObject\s+(\d+)/)?.[1]||'')||resources;
      const images=refs(source).filter(key=>scans.has(key));
      if(images.length===1){
        if(++recognized>20)throw Error('扫描件一次最多识别 20 页，请先拆分。');
        const scan=await recognize(Uint8Array.from(scans.get(images[0]!)!).buffer);
        if(scan.trim())result.push({ref:'第 '+(i+1)+' / '+pages.length+' 页 · 识别',text:scan});
      }
    }
  }
  return result;
}
