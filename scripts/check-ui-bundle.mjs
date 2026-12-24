#!/usr/bin/env node
/**
 * 构建期前端脚本静态校验门禁：
 * 对 renderDashboardHtml 生成的完整在线版与静态快照版执行：
 *   1. 全页非 script/style 区域的 HTML 标签行内 style 属性检查（大小写不敏感）
 *   2. 全部 <script> 块的 V8 语法解析校验（new vm.Script）
 *   3. 全部 <script> 块的 TypeScript AST 安全红线检查（零 innerHTML/outerHTML/insertAdjacentHTML/document.write/eval/new Function）
 *   4. 全部 <script> 块的 TypeScript 浏览器域作用域检查（types: [] 隔离 Node 全局，拦截 TS2304/TS2393/TS2451/TS2552/TS2588 及解析错误）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

const FATAL_TS_CODES = new Set([
  2304, // Cannot find name
  2393, // Duplicate function implementation
  2451, // Cannot redeclare block-scoped variable
  2552, // Cannot find name (did you mean ...)
  2580, // Cannot find name 'process' / Node global
  2588, // Cannot assign to const
  2591, // Cannot find name (Node global suggestion)
]);

const FORBIDDEN_PROPS = new Set(['innerHTML', 'outerHTML', 'insertAdjacentHTML']);

const CLIENT_AMBIENT_DTS = `
declare global {
  interface Window {
    __UESTC_STATIC__?: any;
  }
}
export {};
`;

const staticFixture = {
  mode: 'static',
  brief: {
    generatedAt: 0,
    beijingDate: '2026-09-07',
    beijingTime: '08:00',
    dayOfWeek: 1,
    weekdayLabel: '星期一',
    principal: null,
    term: null,
    todayClasses: [],
    tomorrowClasses: [],
    upcomingExams: [],
    cacheStatus: { hasSchedule: false, scheduleCourseCount: 0, hasExams: false, examsCount: 0 },
    nextBus: { nowBeijing: '08:00', dayType: 'weekday', departures: [] },
    notices: [],
    alerts: [],
    degraded: [],
  },
  cache: { v: 1 },
  powerTrend: null,
  powerHistory: [],
};

function findForbiddenAstSinks(sourceFile) {
  const hits = [];
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node)) {
      const prop = node.name.text;
      if (FORBIDDEN_PROPS.has(prop)) {
        hits.push({ node, reason: `禁止访问危险 DOM 属性 .${prop}` });
      }
      if (prop === 'write' && ts.isIdentifier(node.expression) && node.expression.text === 'document') {
        hits.push({ node, reason: '禁止调用 document.write' });
      }
    } else if (ts.isElementAccessExpression(node) && node.argumentExpression && ts.isStringLiteral(node.argumentExpression)) {
      const key = node.argumentExpression.text;
      if (FORBIDDEN_PROPS.has(key)) {
        hits.push({ node, reason: `禁止通过下标访问危险 DOM 属性 ["${key}"]` });
      }
    } else if (ts.isCallExpression(node)) {
      if (ts.isIdentifier(node.expression) && node.expression.text === 'eval') {
        hits.push({ node, reason: '禁止调用 eval()' });
      }
    } else if (ts.isNewExpression(node)) {
      if (ts.isIdentifier(node.expression) && node.expression.text === 'Function') {
        hits.push({ node, reason: '禁止使用 new Function()' });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return hits;
}

function assertNoInlineStyleAttrs(label, html) {
  // 剥离 <script> 与 <style> 内容后，逐标签检查是否存在大小写任意的 style=... 属性
  const stripped = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  const tagRe = /<[a-zA-Z][^>]*>/g;
  for (const match of stripped.matchAll(tagRe)) {
    const tag = match[0];
    if (/(?:^|[\s/"'])style\s*=/i.test(tag)) {
      throw new Error(`[check-ui-bundle] ${label}: 检测到被严格 CSP 禁止的行内 style 属性：${tag.slice(0, 80)}`);
    }
  }
}

export function verifyDashboardHtml(label, html) {
  assertNoInlineStyleAttrs(label, html);

  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1] ?? '');
  if (scripts.length === 0) {
    throw new Error(`[check-ui-bundle] ${label}: 未找到任何 <script> 块`);
  }

  const virtualSources = new Map();
  virtualSources.set('__ambient__.d.ts', CLIENT_AMBIENT_DTS);
  const rootFiles = ['__ambient__.d.ts'];

  for (let i = 0; i < scripts.length; i++) {
    const code = scripts[i];
    const virtualName = `${label}-script-${i}.js`;
    new vm.Script(code, { filename: virtualName });
    virtualSources.set(virtualName, code);
    rootFiles.push(virtualName);
  }

  const compilerOptions = {
    allowJs: true,
    checkJs: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2022,
    lib: ['lib.es2023.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    types: [],
    typeRoots: [],
  };
  const host = ts.createCompilerHost(compilerOptions);
  const origGetSourceFile = host.getSourceFile.bind(host);
  const origFileExists = host.fileExists.bind(host);
  const origReadFile = host.readFile.bind(host);
  host.getSourceFile = (fileName, lang) => {
    const src = virtualSources.get(fileName);
    return src !== undefined ? ts.createSourceFile(fileName, src, lang, true) : origGetSourceFile(fileName, lang);
  };
  host.fileExists = (fileName) => virtualSources.has(fileName) || origFileExists(fileName);
  host.readFile = (fileName) => virtualSources.get(fileName) ?? origReadFile(fileName);

  const program = ts.createProgram(rootFiles, compilerOptions, host);

  for (const fileName of rootFiles) {
    if (!fileName.endsWith('.js')) continue;
    const sf = program.getSourceFile(fileName);
    if (!sf) continue;
    const sinks = findForbiddenAstSinks(sf);
    if (sinks.length > 0) {
      const first = sinks[0];
      const pos = sf.getLineAndCharacterOfPosition(first.node.getStart(sf));
      throw new Error(`[check-ui-bundle] ${label} (${fileName} L${pos.line + 1}): ${first.reason}`);
    }
  }

  const diags = ts
    .getPreEmitDiagnostics(program)
    .filter(
      (d) =>
        d.file &&
        virtualSources.has(d.file.fileName) &&
        d.file.fileName.endsWith('.js') &&
        d.category === ts.DiagnosticCategory.Error &&
        (d.code < 2000 || FATAL_TS_CODES.has(d.code))
    );

  if (diags.length > 0) {
    const summary = diags
      .slice(0, 10)
      .map((d) => {
        const pos = d.file.getLineAndCharacterOfPosition(d.start ?? 0);
        return `  ${d.file.fileName} TS${d.code} L${pos.line + 1}:${pos.character + 1} ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`;
      })
      .join('\n');
    throw new Error(`[check-ui-bundle] ${label} 前端静态校验未通过：\n${summary}`);
  }
}

async function runCliCheck() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const distDashboard = path.join(root, 'dist', 'ui', 'dashboard.js');
  if (!fs.existsSync(distDashboard)) {
    throw new Error('[check-ui-bundle] 缺少 dist/ui/dashboard.js，请先运行 npm run build');
  }
  const { renderDashboardHtml } = await import(pathToFileURL(distDashboard).href);
  verifyDashboardHtml('live', renderDashboardHtml({ nonce: 'verifyNonceLive123', progressive: true }));
  // Match the options passed by startUiServer. Mobile embeds the same controls
  // and can add native-only ones (for instance the on-device sign-in form).
  const options = { nonce: 'verifyNonceDesktop123', progressive: true, splitAssets: true };
  const desktop = renderDashboardHtml(options);
  const mobile = renderDashboardHtml({ ...options, mobile: true });
  verifyDashboardHtml('desktop', desktop);
  verifyDashboardHtml('mobile', mobile);
  const controls = html => new Set(Array.from(
    html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').matchAll(/\sid="([^"]+)"/g), match => match[1]
  ));
  const desktopIds = controls(desktop);
  const mobileIds = controls(mobile);
  const missing = [...desktopIds].filter(id => !mobileIds.has(id));
  if (!desktopIds.size || missing.length || !mobileIds.has('phoneLogin')) {
    throw new Error(`[check-ui-bundle] Mobile sign-in or desktop controls missing: ${missing.join(', ')}`);
  }
  verifyDashboardHtml('static', renderDashboardHtml({ nonce: 'verifyNonceStatic123', staticSnapshot: staticFixture }));
  console.log('[check-ui-bundle] live, desktop, mobile & static dashboard bundles verified (all scripts, AST sinks, browser-only TS scope)');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runCliCheck();
}
