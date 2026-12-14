#!/usr/bin/env node
/*
 * 复检卷生成器 · shuyi-learning / references/07-assessment.md
 *
 * 用法：
 *   node assets/gen-recheck.mjs dump  <chapter.json|错题本.html> [题号...]
 *   node assets/gen-recheck.mjs build <chapter.json|错题本.html>[,更多源...] <卷号N> <数据模块.mjs> [--quick] [--out <输出.html>]
 *
 * 特性：
 *   - 支持 chapter.json（推荐）与旧版错题本.html；
 *   - 支持逗号分隔多源跨章/跨科交错组卷；
 *   - 修复变式覆盖 Bug：数据项自带 stem 时优先保留（支持 SymPy 验算后的新同构变式）；
 *   - 支持 --quick「30 秒首步破题快检」模式。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function extractArray(s, key) {
  const at = s.indexOf('const ' + key);
  if (at < 0) throw new Error('未找到 const ' + key);
  const start = s.indexOf('[', at);
  let depth = 0, q = null, esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (esc) { esc = false; continue; }
      if (c === '\\') { esc = true; continue; }
      if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '[' || c === '{' || c === '(') { depth++; continue; }
    if (c === ']' || c === '}' || c === ')') {
      depth--;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  throw new Error('PROBLEMS 括号未配平');
}

export function loadProblems(file) {
  const raw = fs.readFileSync(file, 'utf8');
  if (file.endsWith('.json')) {
    const doc = JSON.parse(raw);
    return doc.problems || [];
  }
  return new Function('return ' + extractArray(raw, 'PROBLEMS'))();
}

function grabKatex(src) {
  const L = src.split(/\r?\n/);
  const cssIdx = L.findIndex(l => l.includes('id="katex-css"'));
  const css = cssIdx >= 0 ? L[cssIdx + 1] : null;
  const js = L.find(l => l.length > 100000 && l.includes('katex')
    && !l.includes('@font-face') && !l.includes('data:font'));
  const ar = L.find(l => l.includes('renderMathInElement') && l.length < 20000);
  if (!css || !css.includes('font-face')) throw new Error('katex CSS 定位失败');
  if (!js) throw new Error('katex 主库定位失败');
  if (!ar) throw new Error('auto-render 定位失败');
  return { css, js, ar };
}

const strip = h => String(h)
  .replace(/<br\s*\/?>/g, ' ')
  .replace(/<\/(p|li|div|h[1-6])>/g, ' ')
  .replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();

function dump(filesArg, only) {
  const files = filesArg.split(',').map(s => s.trim()).filter(Boolean);
  for (const file of files) {
    const P = loadProblems(file);
    const pick = only.length ? P.filter(p => only.includes(p.no)) : P;
    console.log(`=== ${file} (总 ${P.length} 题，选中 ${pick.length}) ===`);
    for (const p of pick) {
      console.log('\n##### ' + p.no + ' | ' + (p.tag5 || '×') + ' | ' + (p.level || '-') + ' | ' + (p.mode || '-') + ' #####');
      console.log('TITLE ' + p.title);
      console.log('SRC   ' + p.source);
      console.log('ERR   ' + p.err);
      console.log('STEM  ' + p.stem);
      console.log('STEPS ' + (p.steps || []).map((s, i) => (i + 1) + '.' + s.name).join(' '));
      console.log('SOL   ' + strip(p.solution || '').slice(0, 300));
      if (p.practice && p.practice.q) {
        console.log('PRA_Q ' + p.practice.q);
        console.log('PRA_A ' + strip(p.practice.a || '').slice(0, 260));
      }
    }
  }
}

async function build(srcArg, round, dataFile, extraArgs) {
  const quick = extraArgs.includes('--quick');
  const outIdx = extraArgs.indexOf('--out');
  const explicitOut = outIdx >= 0 && extraArgs[outIdx + 1] ? path.resolve(extraArgs[outIdx + 1]) : null;

  const srcFiles = srcArg.split(',').map(s => path.resolve(s.trim())).filter(Boolean);
  const items = (await import(pathToFileURL(path.resolve(dataFile)).href)).default;

  // KaTeX 优先从 HTML 源抽取，若全为 json 则从模板抽取
  const htmlSrcFile = srcFiles.find(f => f.endsWith('.html')) || path.join(__dirname, 'explain-template.html');
  const { css: katexCss, js: katexJs, ar: autoRender } = grabKatex(fs.readFileSync(htmlSrcFile, 'utf8'));

  const chDir = path.dirname(srcFiles[0]);
  const isCross = srcFiles.length > 1;
  const book = isCross ? '跨章交错综合复检' : bookName(chDir);
  const outDir = isCross ? path.join(path.dirname(chDir), '复检') : path.join(chDir, '复检');
  const out = explicitOut || path.join(outDir, `第${round}次复检${quick ? '_首步快检' : ''}.html`);
  if (fs.existsSync(out)) throw new Error('已存在 ' + out + '，复检卷不复用旧文件名，请核对卷号');

  const allProblems = srcFiles.flatMap(f => loadProblems(f).map(p => ({ ...p, _ch: path.basename(path.dirname(f)) })));
  for (const it of items) {
    const p = allProblems.find(x => x.no === it.key && (!it.ch || x._ch === it.ch));
    if (!p && !it.stem) throw new Error('源题库中找不到 ' + it.key + '，且未提供自定义 stem');
    if (it.kind === '变式') {
      if (!it.stem) {
        if (!p?.practice?.q) throw new Error(it.key + ' 没有预设 practice 变式，请在数据模块提供 stem');
        it.stem = p.practice.q;
      }
      it.src = it.src || ('错题本 ' + it.key + ' 同型变式');
    } else {
      it.stem = it.stem || p.stem;
      it.src = it.src || p.source;
    }
  }

  const titles = [...new Set(items.map(i => i.g))];
  const groups = titles.map(t => ({ name: t, items: items.filter(i => i.g === t) }));
  const esc = s => String(s).replace(/&(?![a-z#]+;)/g, '&amp;');
  const tagOf = it => it.kind === '变式'
    ? '<span class="tag var">变式</span>'
    : (it.xn === '空' ? '<span class="tag blank">空题</span>' : '');

  const body = groups.map(g => `
<section class="grp">
  <h2>${esc(g.name)} <em>${g.items.length} 题</em></h2>
${g.items.map(it => `
  <article class="q" id="q${it.no}">
    <div class="qh">
      <b>${it.no}</b>
      <span class="no">${it.key}</span>
      <span class="tag lv">${it.lv}</span>
      ${tagOf(it)}
      <span class="xn">${it.xn === '空' ? '未作答' : it.xn}</span>
    </div>
    <div class="stem">${esc(it.stem)}</div>
    <div class="src">${esc(it.src)}</div>
    <button class="reveal" data-q="${it.no}">${quick ? '30 秒想好第一步，点此核对' : '写完，对答案'}</button>
    <div class="ans" id="a${it.no}" hidden>
      ${it.first_step ? `<div class="row"><span class="k">首步</span><div class="v">${it.first_step}</div></div>` : ''}
      <div class="row"><span class="k">三步</span><div class="v">${it.steps}</div></div>
      ${quick ? '' : `<div class="row"><span class="k">答案</span><div class="v">${it.answer}</div></div>`}
      <div class="row warn"><span class="k">上次错在</span><div class="v">${it.err}</div></div>
      <div class="judge" data-q="${it.no}">
        <button data-j="pass">独立过</button>
        <button data-j="hint">提示过</button>
        <button data-j="fail">未过</button>
      </div>
    </div>
  </article>`).join('')}
</section>`).join('');

  const head = titles.map(t => t + ' ' + items.filter(i => i.g === t).length + ' 题').join(' · ');
  const backHref = isCross ? '../' : `../${bookNameRaw(chDir)}_错题本.html`;
  const roundId = `${book}_${round}_${quick ? 'q' : 'f'}`;
  const modeNote = quick ? '30 秒首步快检 · 仅写第一式与边界条件' : `闭卷 · 约 ${Math.max(10, items.length * 4)} 分钟`;

  const page = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>第 ${round} 次复检${quick ? '（首步快检）' : ''}</title>
<style>${CSS}</style>
<style id="katex-css">${katexCss}</style>
</head>
<body>
<header class="hd">
  <div class="hdw">
    <a class="back" href="${backHref}">返回</a>
    <div class="tt"><h1>第 ${round} 次复检${quick ? ' · 30s 首步快检' : ''}</h1><p>${esc(book)} · ${items.length} 题 · ${modeNote}</p></div>
    <div class="dots" id="dots"></div>
  </div>
</header>
<main>
  <div class="lead"><b>本次主查</b>　${esc(head)}<span class="rule">${quick ? '每题限时 30 秒：口述或写出「题型识别 + 破题第一式 + 边界条件」，不展开硬算。' : '选择、填空、单步计算须独立过；解答与证明题独立过，或能说清第一步与所用方法。'}</span></div>
${body}
</main>
<footer class="ft"><div class="ftw"><span id="stat">已评 0 / ${items.length}</span><button id="copy">复制回填</button></div></footer>
<script>${katexJs}</script>
<script>${autoRender}</script>
<script>${SCRIPT.replace('__ROUND__', round).replace('__ROUND_ID__', roundId).replace('__ITEMS__', JSON.stringify(items.map(i => ({ no: i.no, key: i.key, root: i.g, kind: i.kind }))))}</script>
</body>
</html>`;

  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, page, 'utf8');
  console.log('已生成 ' + out + '（' + (fs.statSync(out).size / 1024).toFixed(0) + ' KB，' + items.length + ' 题 / ' + groups.length + ' 组）');
}

const CSS = fs.readFileSync(new URL('./recheck.css', import.meta.url), 'utf8');
const SCRIPT = fs.readFileSync(new URL('./recheck.client.js', import.meta.url), 'utf8');

function bookNameRaw(chDir) {
  const base = path.basename(chDir);
  const m = base.match(/^\d+_(.+)$/);
  return m ? m[1] : base;
}

function bookName(chDir) {
  const base = path.basename(chDir);
  const m = base.match(/^(\d+)_(.+)$/);
  if (!m) return base;
  const cn = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const n = parseInt(m[1], 10);
  const num = n < 10 ? cn[n] : (n === 10 ? '十' : (n < 20 ? '十' + cn[n % 10] : '二十'));
  return '第' + num + '章 · ' + m[2];
}

const [mode, a1, a2, a3, ...rest] = process.argv.slice(2);
if (mode === 'dump' && a1) dump(a1, [a2, a3, ...rest].filter(Boolean));
else if (mode === 'build' && a1 && a2 && a3) await build(a1, a2, a3, rest);
else {
  console.log('用法：\n  node gen-recheck.mjs dump  <chapter.json|错题本.html>[,更多...] [题号...]\n  node gen-recheck.mjs build <chapter.json|错题本.html>[,更多...] <卷号N> <数据模块.mjs> [--quick] [--out <输出.html>]');
  process.exit(1);
}
