import type { Passage, StudyMark } from './learning.js';

type Source = { id:string; name:string; passages:Passage[] };
export function reviewChapters(files:Source[]){
  const chapters=new Map<string,string>();
  const sections=new Map<string,string>();
  const refKey=(id:string,ref:string)=>JSON.stringify([id,ref]);
  for(const file of files){
    let section='',title=file.name;
    for(const p of file.passages){
      const first=p.text.split('\n',1)[0]!.trim();
      const headingSlide=/^幻灯片 \d+$/.test(p.ref)&&first.length>=2&&first.length<=28&&
        p.text.includes('\n')&&!/[。！？；：、，=]|^(?:目录|例题|小结|练习|习题)$/.test(first)&&
        !title.endsWith(' · '+first);
      if(headingSlide || first.length<=80 && /^(?:#{1,6}\s+\S|第[0-9零一二三四五六七八九十百]+(?:[章讲节篇]|单元)|(?:chapter|unit|lesson)\s+\d+|\d+(?:\.\d+)+\s+\S)/i.test(first)){
        section=p.ref;
        title=file.name+' · '+first.replace(/^#+\s+/,'');
      }
      const id=refKey(file.id,section);
      chapters.set(id,title);
      sections.set(refKey(file.id,p.ref),id);
    }
  }
  return {chapters,locate:(file:string,ref:string)=>sections.get(refKey(file,ref))};
}

export function studySummary(cards:{id:string}[],marks:Record<string,StudyMark>,today:string){
  let stable=0,newCards=0,again=0,attempts=0,wrong=0,due=0;
  for(const c of cards){
    const mark=marks[c.id];
    if(!mark){newCards++;continue;}
    if(mark.streak>=2)stable++;
    if(!mark.last)again++;
    if(mark.due<=today)due++;
    attempts+=mark.attempts;
    wrong+=mark.wrong;
  }
  return {stable,newCards,again,due,attempts,wrong,accuracy:attempts?Math.round((1-wrong/attempts)*100):null};
}

/** Plain lexical feedback for free-form answers. It intentionally never awards a score. */
export function answerEvidence(source:string,guess:string){
  const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  const answer=normalize(guess);
  const phrases=[...new Set(source.split(/[，。；：、！？，,;?!\n]|是指|定义为|指的是|是|称为/)
    .map(p=>p.trim()).filter(p=>normalize(p).length>=2))].slice(0,12);
  const present=phrases.filter(p=>answer.includes(normalize(p)));
  return {present,missing:phrases.filter(p=>!present.includes(p))};
}

type Question = {name:string;ref:string;prompt:string;answer:string;source:string};
export function reviewLines(course:string,questions:Question[],mode:'paper'|'key'|'both'){
  if(!questions.length || questions.length>300)throw Error('请选取 1 至 300 道题，可按章节缩小范围。');
  const lines=[course+' · '+questions.length+' 题'];
  if(mode!=='key'){
    lines.push('一、按原文填空');
    questions.forEach((q,i)=>lines.push((i+1)+'. '+q.prompt,''));
  }
  if(mode!=='paper'){
    lines.push(mode==='key'?'复习提纲与出处':'二、答案与出处');
    questions.forEach((q,i)=>lines.push((i+1)+'. '+q.answer,q.source,'出处 · '+q.name+' · '+q.ref,''));
  }
  return lines.map(s=>s.replace(/[\u0000-\u001f\ufffe\uffff\u2028\u2029]/g,' '));
}

export function reviewMarkdown(lines:string[]){
  // Material stays in literal code blocks, including links, images and HTML from uploaded files.
  return '# 成电校园 · 学习资料\n\n'+lines.map(line=>line?'    '+line:'').join('\n')+'\n';
}

/** Write a small, fixed set of OOXML parts without a Node dependency or remote conversion service. */
export function reviewWord(lines:string[]){
  const esc=(s:string)=>s.replace(/[\u0000-\u001f\ufffe\uffff]/g,' ').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const parts={
    '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml':'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+
      lines.map((s,i)=>'<w:p><w:r><w:rPr><w:sz w:val="'+(i===0?32:24)+'"/></w:rPr><w:t xml:space="preserve">'+esc(s)+'</w:t></w:r></w:p>').join('')+
      '</w:body></w:document>',
  };
  const encoder=new TextEncoder();
  const local:Uint8Array<ArrayBuffer>[]=[],dir:Uint8Array<ArrayBuffer>[]=[];
  let offset=0,length=0;
  for(const [name,xml] of Object.entries(parts)){
    const key=encoder.encode(name),body=encoder.encode(xml);
    let crc=0xffffffff;
    for(const byte of body){
      crc^=byte;
      for(let n=0;n<8;n++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    const header=new Uint8Array(30),view=new DataView(header.buffer);
    view.setUint32(0,0x04034b50,true);view.setUint16(4,20,true);
    view.setUint16(12,33,true);view.setUint32(14,~crc>>>0,true);
    view.setUint32(18,body.length,true);view.setUint32(22,body.length,true);
    view.setUint16(26,key.length,true);
    const central=new Uint8Array(46),record=new DataView(central.buffer);
    record.setUint32(0,0x02014b50,true);record.setUint16(4,20,true);
    central.set(header.subarray(4),6);
    record.setUint32(42,offset,true);
    local.push(header,key,body);dir.push(central,key);
    offset+=header.length+key.length+body.length;
    length+=central.length+key.length;
  }
  const end=new Uint8Array(22),tail=new DataView(end.buffer);
  tail.setUint32(0,0x06054b50,true);tail.setUint16(8,dir.length/2,true);tail.setUint16(10,dir.length/2,true);
  tail.setUint32(12,length,true);tail.setUint32(16,offset,true);
  return new Blob([...local,...dir,end],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
