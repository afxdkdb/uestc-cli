import assert from 'node:assert/strict';
import { it } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { renderCalendarXlsx, renderGradesXlsx } from '../src/core/calendar-xlsx.js';

function worksheet(file: Buffer): string {
  let pos = 0;
  while (file.readUInt32LE(pos) === 0x04034b50) {
    const length = file.readUInt32LE(pos + 18);
    const nameEnd = pos + 30 + file.readUInt16LE(pos + 26);
    const start = nameEnd + file.readUInt16LE(pos + 28);
    if (file.toString('utf8', pos + 30, nameEnd) === 'xl/worksheets/sheet1.xml') {
      return inflateRawSync(file.subarray(start, start + length)).toString('utf8');
    }
    pos = start + length;
  }
  throw new Error('Missing worksheet');
}

it('uses literal spreadsheet text for grades', () => {
  const xml = worksheet(renderGradesXlsx([
    { courseName: '=1+2 & <test>', courseType: 'A', credit: '3', usualScore: '90' },
  ]));
  assert.ok(xml.includes('=1+2 &amp; &lt;test&gt;</t>'));
  assert.doesNotMatch(xml, /<f[ >]/);
});

it('Excel exports sort by local time and keep campus text separate from formulas', () => {
  const file = renderCalendarXlsx([
    { date: '20261216', summary: '全天活动', uidSeed: 'a' },
    { date: '20261215', summary: '=1+1<&>\u0000', uidSeed: 'b', startTime: '1200', endTime: '1300' },
    { date: '20261215', summary: '上午课程', uidSeed: 'c', startTime: '0830', endTime: '1005' },
  ]);
  const xml = worksheet(file);
  assert.ok(xml.indexOf('上午课程') < xml.indexOf('=1+1'));
  assert.ok(xml.indexOf('=1+1') < xml.indexOf('全天活动'));
  assert.ok(xml.includes('=1+1&lt;&amp;&gt;</t>'));
  assert.ok(xml.includes('<c r="C3" s="3"><v>0.5</v>'));
  assert.ok(xml.includes('<autoFilter ref="A1:G4"/>'));
  assert.doesNotMatch(xml, /<f[ >]/);
});
