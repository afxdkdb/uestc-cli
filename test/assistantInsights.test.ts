import assert from 'node:assert/strict';
import { it } from 'node:test';
import { runInNewContext } from 'node:vm';
import { assistantInsights } from '../src/ui/assistantInsights.js';

const tools=runInNewContext(assistantInsights+
  '\n({rankAssistantFiles,assistantDigest,assistantSpending,accountForAssistantRequest,assistantUsageReceipt})');

it('retrieves late matching passages and keeps uploaded filenames out of excerpts',()=>{
  const passages=Array.from({length:90},(_,i)=>({ref:'第 '+(i+1)+' 页',text:'课件'.repeat(500)+(i===65?'状态转移':'')}));
  const files=[{name:'仅在本机',passages}];
  const ranked=tools.rankAssistantFiles(files,'状态转移');
  assert.match(ranked[0].text,/第 66 页.*状态转移/);
  assert.doesNotMatch(ranked[0].text,/仅在本机/);
  assert.ok(ranked[0].text.length<=2680);
  const spread=tools.rankAssistantFiles(files,'总结全文');
  assert.equal(spread[0].matched,false);
  assert.ok(spread[0].snippets.length>3);
  assert.match(tools.rankAssistantFiles(files,'请解释第 89 页')[0].text,/第 89 页/);
});

it('retains only the chosen number of abbreviated turns and disables by default',()=>{
  const rows=[{q:'上一轮',a:'答案'},{q:'当前',a:'测试'.repeat(3000)}];
  assert.equal(tools.assistantDigest(rows,0),'');
  assert.doesNotMatch(tools.assistantDigest(rows,1),/上一轮/);
  assert.match(tools.assistantDigest(rows,2),/上一轮/);
  assert.ok(tools.assistantDigest(rows,2).length<1100);
});

it('meters daily and monthly allowances in Beijing time and never double-counts token receipts',()=>{
  const row={provider:'DeepSeek',when:Date.parse('2026-12-30T23:58:00+08:00')};
  const prefs={cloudRates:{limit:4,unit:2,daily:2},modelCalls:[row]};
  const charge=(date:string)=>tools.accountForAssistantRequest(prefs,date);
  assert.equal(charge('2026-12-30'),2);
  assert.equal(charge('2026-12-30'),null);
  assert.equal(charge('2026-12-31'),2);
  tools.assistantUsageReceipt(prefs,row,{input:3,output:2});
  tools.assistantUsageReceipt(prefs,row,{input:3,output:2});
  const meter=tools.assistantSpending(prefs,'2026-12-31');
  assert.equal(meter.used,4);
  assert.equal(meter.input,3);
  assert.equal(meter.today.input,0);
  assert.equal(charge('2027-01-01'),2);
  const first=tools.assistantSpending(prefs,'2027-01-01');
  assert.equal(first.input,0);
  assert.equal(first.used,2);
});
