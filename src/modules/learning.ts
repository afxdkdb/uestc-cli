import { pdfText } from './learning-pdf.js';

export type Passage = { ref:string; text:string };
export type StudyMark = { due:string; streak:number; wrong:number; last:boolean; attempts:number };

function xmlText(raw:string){
  // Only collect text fragments. Never attach document markup, follow links, or run macros.
  return raw.replace(/<[^>]+>/g,'').replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_,entity:string)=>{
    if(entity.startsWith('#')){
      const n=entity.startsWith('#x')?parseInt(entity.slice(2),16):Number(entity.slice(1));
      return n>0 && n<=0x10ffff?String.fromCodePoint(n):'';
    }
    return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"} as Record<string,string>)[entity]||'';
  });
}
// Keep inline formulas legible as text. Do not evaluate fields, macros, linked files or expressions.
export function officeText(xml:string,slides:boolean){
  const prefix=slides?'a':'w';
  const end='</'+prefix+':p>';
  const row=/<(?:w|a):tr(?:\s[^>]*)?>([\s\S]*?)<\/(?:w|a):tr>/g;
  const cell=/<(?:w|a):tc(?:\s[^>]*)?>([\s\S]*?)<\/(?:w|a):tc>/g;
  const prepared=xml.replace(row,(_,body:string)=>{
    const cells=Array.from(body.matchAll(cell),m=>m[1]!.replaceAll(end,'<w:t> </w:t>').trim());
    return cells.length?cells.join('<w:t> | </w:t>')+end:body;
  }).replace(/<(?:w:tab|w:br|a:br)[^>]*\/>/g,'<w:t> </w:t>')
    .replace(/<m:rad(?:\s[^>]*)?>/g,'<m:t>√(</m:t>').replaceAll('</m:rad>','<m:t>)</m:t>')
    .replace(/<m:chr\s+[^>]*m:val="([∑∏∫±×÷≤≥≈])"[^>]*\/>/g,'<m:t>$1</m:t>')
    .replace(/<m:num(?:\s[^>]*)?>/g,'<m:t>(</m:t>').replaceAll('</m:num>','<m:t>)/</m:t>')
    .replace(/<m:den(?:\s[^>]*)?>/g,'<m:t>(</m:t>').replaceAll('</m:den>','<m:t>)</m:t>')
    .replace(/<m:sup(?:\s[^>]*)?>/g,'<m:t>^(</m:t>').replaceAll('</m:sup>','<m:t>)</m:t>')
    .replace(/<m:sub(?:\s[^>]*)?>/g,'<m:t>_(</m:t>').replaceAll('</m:sub>','<m:t>)</m:t>');
  return prepared.split(end).map(p=>Array.from(
    p.matchAll(/<(?:a|w|m):t(?:\s[^>]*)?>([\s\S]*?)<\/(?:a|w|m):t>/g),m=>xmlText(m[1]||'')).join('').trim());
}

async function detectText(buffer:ArrayBuffer):Promise<Passage[]>{
  type Picture={width:number;height:number;close():void};
  const host=globalThis as unknown as {
    TextDetector?:new()=>{detect(image:Picture):Promise<{rawValue:string}[]>};
    createImageBitmap?:(blob:Blob)=>Promise<Picture>;
  };
  if(!host.TextDetector || !host.createImageBitmap)throw Error('此设备不提供图片文字识别，请使用系统提取文字后粘贴。');
  const picture=await host.createImageBitmap(new Blob([buffer]));
  try{
    if(picture.width*picture.height>12000000)throw Error('图片过大，请分块导入。');
    const lines=await new host.TextDetector().detect(picture);
    return lines.map((row,i)=>({ref:'图片识别 '+(i+1),
      text:row.rawValue.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,s=>'^('+s.normalize('NFKC')+')')
        .replace(/[₀₁₂₃₄₅₆₇₈₉]+/g,s=>'_('+s.normalize('NFKC')+')')}));
  }finally{picture.close();}
}

type Expand = (bytes:Uint8Array,raw:boolean)=>Promise<Uint8Array>;
async function office(bytes:Uint8Array,slides:boolean,expand:Expand,missingSlides?:number[]){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const u16=(i:number)=>view.getUint16(i,true);
  const u32=(i:number)=>view.getUint32(i,true);
  let end=bytes.length-22;
  while(end>=0 && end>=bytes.length-65557 && u32(end)!==0x06054b50)end--;
  if(end<0 || u32(end)!==0x06054b50 || u16(end+10)>5000)throw Error('无法识别 Office 文档目录。');
  const pages:Passage[]=[];
  const decoder=new TextDecoder();
  let offset=u32(end+16), size=0;
  for(let n=0;n<u16(end+10);n++){
    if(u32(offset)!==0x02014b50)throw Error('文档目录不完整。');
    const path=decoder.decode(bytes.subarray(offset+46,offset+46+u16(offset+28)));
    const slide=path.match(/^ppt\/slides\/slide(\d+)\.xml$/);
    if(slides ? slide : path==='word/document.xml'){
      const pos=u32(offset+42), length=u32(offset+20), actual=u32(offset+24);
      const start=pos+30+u16(pos+26)+u16(pos+28);
      if(u16(offset+8)&1 || u32(pos)!==0x04034b50 || actual>8e6 || start+length>bytes.length)
        throw Error('无法读取受保护或过大的 Office 文件。');
      size+=actual;
      if(size>16e6)throw Error('解压后过大，请按章节导入。');
      const chunk=bytes.subarray(start,start+length);
      const xml=u16(offset+10)===0?chunk:u16(offset+10)===8?await expand(chunk,true):null;
      if(!xml || xml.length!==actual)throw Error('文档压缩格式暂不支持。');
      const lines=officeText(decoder.decode(xml),slides);
      if(slide){
        if(lines.some(Boolean))pages.push({ref:'幻灯片 '+slide[1],text:lines.filter(Boolean).join('\n')});
        else if(Number.isSafeInteger(Number(slide[1])))missingSlides?.push(Number(slide[1]));
      }else lines.forEach((text,i)=>{if(text)pages.push({ref:'段落 '+(i+1),text});});
    }
    offset+=46+u16(offset+28)+u16(offset+30)+u16(offset+32);
  }
  return slides?pages.sort((a,b)=>Number(a.ref.split(' ')[1])-Number(b.ref.split(' ')[1])):pages;
}

export async function readLearningFile(name:string,buffer:ArrayBuffer,missingSlides?:number[]) {
  const bytes=new Uint8Array(buffer);
  if(!bytes.length || bytes.length>12*1024*1024)throw Error('文件应在 12 MB 以内且不能为空。');
  const ext=name.toLowerCase().split('.').pop();
  let remaining=16e6;
  const expand:Expand=async (data,raw)=>{
    const stream=new Blob([data.slice().buffer]).stream().pipeThrough(new DecompressionStream(raw?'deflate-raw':'deflate'));
    const reader=stream.getReader();
    let size=0;
    const chunks:Uint8Array[]=[];
    try{
      while(true){
        const {value,done}=await reader.read();
        if(done)break;
        remaining-=value.length;
        if(remaining<0)throw Error('解压后过大，请按章节导入。');
        chunks.push(value);size+=value.length;
      }
    }finally{await reader.cancel().catch(()=>{});}
    const out=new Uint8Array(size);
    let pos=0;
    for(const chunk of chunks){out.set(chunk,pos);pos+=chunk.length;}
    return out;
  };
  let pages:Passage[];
  if(ext==='pdf')pages=await pdfText(bytes,expand,'TextDetector' in globalThis?
    async image=>(await detectText(image)).map(p=>p.text).join('\n'):undefined);
  else if(ext==='pptx'||ext==='docx')pages=await office(bytes,ext==='pptx',expand,missingSlides);
  else if(ext && ['png','jpeg','jpg','webp'].includes(ext))pages=await detectText(buffer);
  else if(ext==='txt'||ext==='md'){
    if(bytes.length>2e6)throw Error('纯文本较大，请分段导入。');
    pages=new TextDecoder('utf-8',{fatal:true}).decode(bytes).split(/\r?\n/).map((text,i)=>({text,ref:'行 '+(i+1)}));
  }else throw Error('请选择 PPTX、DOCX、文本型 PDF、UTF-8 TXT 或 Markdown。');
  const passages=pages.map(p=>({...p,text:p.text.replace(/[\u0000-\u0008\u000b-\u001f]/g,' ').trim()})).filter(p=>p.text);
  if(!passages.length)throw Error('未识别可用文字。扫描件或特殊编码请先转为纯文本。');
  if(passages.length>6000 || passages.reduce((s,p)=>s+p.text.length,0)>300000)
    throw Error('文字较多，请分章节导入，每份最多 30 万字、6000 段。');
  return passages;
}

export function studyCards(passages:Passage[]){
  const cards:{ref:string;source:string;answer:string;prompt:string}[]=[];
  const seen=new Set<string>();
  for(const p of passages){
    for(const line of p.text.split(/[\n。！？；]+/)){
      const text=line.replace(/^[#*\-\s\d.、]+/,'').replace(/\s+/g,' ').trim();
      if(text.length<7||text.length>280||seen.has(text))continue;
      const term=/^(.{2,22}?)(?:是指|指的是|指|是|称为|定义为|[:：])(.{4,})$/.exec(text);
      const word=term?.[1]||text.match(/[a-zA-Z][a-zA-Z0-9_+-]{2,25}|[\u4e00-\u9fff]{2,5}(?=[的与和能将可为对在由])/)?.[0]||
        text.match(/[\u4e00-\u9fff]{2,4}/)?.[0];
      if(!word||word.length>30||text.length-word.length<4)continue;
      seen.add(text);
      cards.push({ref:p.ref,source:text,answer:word.trim(),prompt:text.replaceAll(word,'______')});
      if(cards.length>=300)return cards;
    }
  }
  return cards;
}
export function markStudyCard(previous:StudyMark|undefined,answer:string,guess:string,today:string,reflection?:import('./learningPath.js').Reflection):StudyMark{
  const norm=(s:string)=>s.normalize('NFKC').trim().toLowerCase().replace(/\s/g,'');
  const last=!!norm(guess)&&norm(answer)===norm(guess);
  const streak=last?(previous?.streak||0)+1:0;
  const base=last?[1,3,7,14,30][Math.min(streak-1,4)]!:0;
  // Space reliably recalled concepts farther apart. Never delay the first correction.
  const errorRate=(previous?.wrong||0)/((previous?.attempts||0)+1);
  const factor=reflection?.flag==='question'?0.45:
    reflection?.reason&&streak<4?0.65:errorRate>=0.4?0.7:1;
  const days=last?Math.max(1,Math.round(base*factor)):0;
  const due=new Date(Date.parse(today+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
  return {due,streak,wrong:(previous?.wrong||0)+Number(!last),last,attempts:(previous?.attempts||0)+1};
}
