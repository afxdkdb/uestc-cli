import { deflateRawSync } from 'node:zlib';
import { calendarHeaders, calendarRows } from './calendar-table.js';
import type { IcsEvent } from './ics.js';
import { AppError } from './errors.js';

// ZIP32 for a fixed set of OOXML parts. Node 20 does not expose zlib.crc32.
function zip(parts: Record<string, string>): Buffer {
  const files: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, xml] of Object.entries(parts)) {
    const raw = Buffer.from(xml);
    const compressed = deflateRawSync(raw);
    let crc = 0xffffffff;
    for (const byte of raw) {
      crc ^= byte;
      for (let n = 0; n < 8; n++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(8, 8); // deflate
    header.writeUInt16LE(33, 12); // 1980-01-01
    header.writeUInt32LE(~crc >>> 0, 14);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(raw.length, 22);
    header.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20, 4);
    header.copy(central, 6, 4, 30);
    central.writeUInt32LE(offset, 42);
    files.push(header, Buffer.from(name), compressed);
    directory.push(central, Buffer.from(name));
    offset += header.length + name.length + compressed.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(directory.length / 2, 8);
  end.writeUInt16LE(directory.length / 2, 10);
  end.writeUInt32LE(Buffer.concat(directory).length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, ...directory, end]);
}

const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const types = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const styles = `<styleSheet xmlns="${ns}">
  <numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="hh:mm"/></numFmts>
  <fonts count="2"><font><sz val="11"/><name val="Microsoft YaHei"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font></fonts>
  <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF544494"/><bgColor indexed="64"/></patternFill></fill></fills>
  <borders count="1"><border/></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf xfId="0" numFmtId="164" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf xfId="0" numFmtId="165" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function relationships(entries: Record<string, string>): string {
  return `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${Object.entries(entries)
    .map(([type, target]) => `<Relationship Id="${type}" Type="${rel}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
}

// Campus text must stay literal, even if it begins with '=' or resembles an XML escape.
function textCell(ref: string, value = '', style = 0): string {
  if (value.length > 32767) throw new AppError('input', '单元格内容超过 Excel 的 32767 字符上限');
  const text = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/_x[0-9a-f]{4}_/gi, match => '_x005F_' + match.slice(1))
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
}

function timeCell(ref: string, hhmm?: string): string {
  if (!hhmm) return textCell(ref, '全天');
  const minutes = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2));
  return `<c r="${ref}" s="3"><v>${minutes / 1440}</v></c>`;
}

export function renderCalendarXlsx(events: readonly IcsEvent[]): Buffer {
  const heading = calendarHeaders.map((title, i) => textCell('ABCDEFG'[i] + '1', title, 1)).join('');
  const rows = calendarRows(events).map(({ event, date, weekday }, index) => {
    const r = index + 2;
    const serial = date.getTime() / 86400000 + 25569;
    return `<row r="${r}" ht="42" customHeight="1"><c r="A${r}" s="2"><v>${serial}</v></c>` +
      textCell('B' + r, weekday) +
      timeCell('C' + r, event.startTime) + timeCell('D' + r, event.endTime) +
      textCell('E' + r, event.summary) + textCell('F' + r, event.location) +
      textCell('G' + r, event.description) + '</row>';
  });
  return workbook('校园日程', heading, rows, [16, 10, 15, 15, 42, 30, 60]);
}

export function renderBillsXlsx(items: readonly Record<string, string>[], recentOnly = false) {
  const keys = [...new Set(items.flatMap(item=>Object.keys(item)))];
  if (keys.length > 26) throw new Error('流水列数过多');
  const cells = (values: string[], row: number) =>
    values.map((value,i)=>textCell(String.fromCharCode(65+i)+row,value,row===1?1:0)).join('');
  const rows = items.map((item,i)=>'<row r="'+(i+2)+'">'+cells(keys.map(key=>item[key]??''),i+2)+'</row>');
  return workbook(recentOnly?'仅近期流水':'校园卡流水', cells(keys.length?keys:['未返回记录'],1), rows, keys.length?keys.map(()=>24):[24]);
}

export function renderGradesXlsx(items: readonly (import('../modules/eams.js').GradeItem | import('../modules/eams.js').UsualGradeItem)[]) {
  const cells = (values: (string | undefined)[], row: number) =>
    values.map((v, i) => textCell(String.fromCharCode(65+i) + row, v, row === 1 ? 1 : 0)).join('');
  const heading = cells([
    '学期', '课程代码', '课程序号', '课程名称', '课程类别', '学分',
    '平时成绩', '期末成绩', '总评', '补考', '最终成绩', '绩点',
  ], 1);
  const rows = items.map((r, i) => {
    const values = [r.semester, r.courseCode, r.courseSerial, r.courseName, r.courseType, r.credit];
    if ('usualScore' in r) values.push(r.usualScore);
    else values.push('', r.examScore, r.overall, r.resit, r.finalScore, r.gpa);
    return '<row r="' + (i + 2) + '">' + cells(values, i + 2) + '</row>';
  });
  return workbook('成绩单', heading, rows, [20, 16, 18, 42, 22, 10, 14, 14, 10, 12, 14, 10]);
}

function workbook(name: string, heading: string, rows: string[], widths: number[]) {
  const columns = widths.map((w, i) =>
    `<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('');
  return zip({
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="${types}.sheet.main+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${types}.worksheet+xml"/>
      <Override PartName="/xl/styles.xml" ContentType="${types}.styles+xml"/></Types>`,
    '_rels/.rels': relationships({ officeDocument: 'xl/workbook.xml' }),
    'xl/workbook.xml': `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="${name}" sheetId="1" r:id="worksheet"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': relationships({ worksheet: 'worksheets/sheet1.xml', styles: 'styles.xml' }),
    'xl/styles.xml': styles,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${ns}">
      <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
      <cols>${columns}</cols><sheetData><row r="1" ht="25" customHeight="1">${heading}</row>${rows.join('')}</sheetData>
      <autoFilter ref="A1:${String.fromCharCode(64 + widths.length)}${rows.length + 1}"/></worksheet>`,
  });
}
