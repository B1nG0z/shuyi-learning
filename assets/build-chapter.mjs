#!/usr/bin/env node
/*
 * 章级错题本编译器 · assets/build-chapter.mjs
 *
 * 用法：
 *   node assets/build-chapter.mjs <chapter.json> [--out <错题本.html>] [--progress <进度.md>] [--no-board]
 *
 * 功能：
 *   1. 从 chapter.json 编译生成单文件离线 <章名>_错题本.html（含错题与母题 + 钥匙与反例速查双视图）；
 *   2. 自动保护数学定界符（$...$ / $$...$$ / \(...\) / \[...\]）内的 < 和 >，防止被浏览器 HTML 解析器吞噬；
 *   3. 注入 clean QA_LOG、KEY_CARDS、TRAPS，并按需开关顶栏看板返回链接；
 *   4. 若同目录存在进度.md（或显式指定 --progress），自动刷新其中的 <!-- AUTO:STATS --> 与 <!-- AUTO:INDEX --> 区块。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_PATH = path.join(__dirname, 'explain-template.html');

function protectMathAngles(str) {
  if (typeof str !== 'string') return str;
  const regex = /(\$\$[\s\S]*?\$\$|\$[^$\n]+?\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\))/g;
  return str.replace(regex, m => m.replace(/</g, '&lt;').replace(/>/g, '&gt;'));
}

function sanitizeValue(val) {
  if (typeof val === 'string') return protectMathAngles(val);
  if (Array.isArray(val)) return val.map(sanitizeValue);
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = sanitizeValue(v);
    return out;
  }
  return val;
}

function safeJson(obj) {
  return JSON.stringify(obj, null, 2).replace(/<\/script>/gi, '<\\/script>');
}

function defaultHtmlPath(chJsonPath) {
  const dir = path.dirname(path.resolve(chJsonPath));
  const rawBase = path.basename(dir);
  const base = rawBase === '伴学' ? path.basename(path.dirname(dir)) : rawBase;
  const m = base.match(/^\d+_(.+)$/);
  const name = m ? m[1] : base;
  return path.join(dir, `${name}_错题本.html`);
}

function updateProgressMd(mdPath, data) {
  if (!fs.existsSync(mdPath)) return false;
  let md = fs.readFileSync(mdPath, 'utf8');
  const probs = data.problems || [];
  const active = probs.filter(p => p.tag5 !== '计');
  const counts = {
    total: active.length,
    done: active.filter(p => p.status === '已掌握' || p.status === '已归档').length,
    redo: active.filter(p => p.status === '待复测' || p.status === '未掌握').length,
    calc: probs.filter(p => p.tag5 === '计').length
  };
  const statsBlock = `<!-- AUTO:STATS -->\n- **入册总数**：${counts.total} 题（已掌握/归档 ${counts.done} · 待复测/未掌握 ${counts.redo}）｜**计算热身池**：${counts.calc} 题｜**钥匙卡**：${(data.key_cards || []).length} 张｜**设坑微表**：${(data.traps || []).length} 条\n<!-- /AUTO:STATS -->`;

  const rows = probs.map(p => {
    const due = p.fsrs?.due || '—';
    const streak = p.fsrs?.streak ?? 0;
    return `| ${p.no} | ${p.tag5 || '×'} | ${p.title} | ${p.err || '—'} | ${p.status || '未掌握'} | ${streak}/3 | ${due} |`;
  });
  const indexBlock = `<!-- AUTO:INDEX -->\n| 编号 | 标签 | 题型 | 一句错因 | 状态 | 连过 | 下次到期 |\n|---|---|---|---|---|---|---|\n${rows.join('\n') || '| — | — | 暂无入册题目 | — | — | — | — |'}\n<!-- /AUTO:INDEX -->`;

  let updated = false;
  if (/<!-- AUTO:STATS -->[\s\S]*?<!-- \/AUTO:STATS -->/.test(md)) {
    md = md.replace(/<!-- AUTO:STATS -->[\s\S]*?<!-- \/AUTO:STATS -->/, statsBlock);
    updated = true;
  }
  if (/<!-- AUTO:INDEX -->[\s\S]*?<!-- \/AUTO:INDEX -->/.test(md)) {
    md = md.replace(/<!-- AUTO:INDEX -->[\s\S]*?<!-- \/AUTO:INDEX -->/, indexBlock);
    updated = true;
  }
  if (updated) fs.writeFileSync(mdPath, md, 'utf8');
  return updated;
}

function injectDataBlock(html, setVal, probsVal, keysVal, trapsVal, qaVal) {
  const start = html.indexOf('/* __DATA_START__ */');
  const end = html.indexOf('/* __DATA_END__ */');
  if (start >= 0 && end > start) {
    const payload = `/* __DATA_START__ */
const SET = ${safeJson(setVal)};
const PROBLEMS = ${safeJson(probsVal)};
const KEY_CARDS = ${safeJson(keysVal)};
const TRAPS = ${safeJson(trapsVal)};
const QA_LOG = ${safeJson(qaVal)};
`;
    return html.slice(0, start) + payload + html.slice(end);
  }
  throw new Error('explain-template.html 缺少 /* __DATA_START__ */ 或 /* __DATA_END__ */ 标记');
}

const args = process.argv.slice(2);
const chFile = args[0];
if (!chFile) {
  console.error('用法: node assets/build-chapter.mjs <chapter.json> [--out <htmlPath>] [--progress <进度.md>] [--no-board]');
  process.exit(1);
}

const outIdx = args.indexOf('--out');
const outPath = path.resolve(outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : defaultHtmlPath(chFile));
const progIdx = args.indexOf('--progress');
const progPath = path.resolve(progIdx >= 0 && args[progIdx + 1] ? args[progIdx + 1] : path.join(path.dirname(path.resolve(chFile)), '进度.md'));
const noBoard = args.includes('--no-board');

const raw = JSON.parse(fs.readFileSync(chFile, 'utf8'));
const setObj = sanitizeValue(raw.set || { key: path.basename(path.dirname(path.resolve(chFile))), title: '本章错题本', sub: '' });
const problems = sanitizeValue((raw.problems || []).filter(p => p.tag5 !== '计'));
const keyCards = sanitizeValue(raw.key_cards || []);
const traps = sanitizeValue(raw.traps || []);
const qaLog = sanitizeValue(raw.qa_log || []);

let finalHtml = fs.readFileSync(TEMPLATE_PATH, 'utf8');
if (noBoard || setObj.board_href === null) {
  finalHtml = finalHtml.replace(/<a class="brand"[\s\S]*?<\/a>/, '<span class="brand"><span class="bk">数</span><span class="bt"><b>数一 · 错题本</b><span>离线单页</span></span></span>');
} else if (setObj.board_href) {
  finalHtml = finalHtml.replace('href="../../00_数学看板.html"', `href="${setObj.board_href}"`);
}
finalHtml = injectDataBlock(finalHtml, setObj, problems, keyCards, traps, qaLog);

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, finalHtml, 'utf8');
const mdUpdated = updateProgressMd(progPath, raw);

console.log(JSON.stringify({
  html: outPath,
  size_kb: Math.round(fs.statSync(outPath).size / 1024),
  problems: problems.length,
  key_cards: keyCards.length,
  traps: traps.length,
  qa_log: qaLog.length,
  progress_updated: mdUpdated
}, null, 2));
