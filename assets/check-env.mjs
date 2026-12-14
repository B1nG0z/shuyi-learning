#!/usr/bin/env node
/*
 * 首跑环境自检脚本 · assets/check-env.mjs
 *
 * 用法：
 *   node assets/check-env.mjs [--force] [--cache <path>] [--mark-declined]
 *
 * 检测项：
 *   1. Node.js >= 18
 *   2. Python 3.x 可用性
 *   3. Python 包：sympy（符号验算门禁）、matplotlib（矢量 SVG 绘图）、pypdf / fitz（可选 PDF 解析）
 *
 * 结果缓存至工作区根目录（或 --cache 指定路径）的 .shuyi-env.json。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const force = args.includes('--force');
const markDeclined = args.includes('--mark-declined');
const cacheIdx = args.indexOf('--cache');
const cacheFile = path.resolve(cacheIdx >= 0 && args[cacheIdx + 1] ? args[cacheIdx + 1] : '.shuyi-env.json');

if (markDeclined) {
  let prev = {};
  if (fs.existsSync(cacheFile)) {
    try { prev = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch {}
  }
  prev.declined_install = true;
  prev.updated_at = new Date().toISOString();
  fs.writeFileSync(cacheFile, JSON.stringify(prev, null, 2), 'utf8');
  console.log(JSON.stringify(prev, null, 2));
  process.exit(0);
}

if (!force && fs.existsSync(cacheFile)) {
  try {
    const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    if (cached && cached.node_ok && cached.checked_at) {
      console.log(JSON.stringify({ ...cached, from_cache: true }, null, 2));
      process.exit(0);
    }
  } catch {}
}

function runPy(code) {
  for (const cmd of ['python', 'python3']) {
    try {
      const out = execFileSync(cmd, ['-c', code], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'] });
      return { ok: true, cmd, out: out.trim() };
    } catch {}
  }
  return { ok: false, cmd: null, out: '' };
}

const nodeMajor = parseInt(process.versions.node.split('.')[0], 10);
const nodeOk = nodeMajor >= 18;

const pyProbe = runPy(`
import sys, importlib.util
def ver(pkg):
    if importlib.util.find_spec(pkg) is None:
        return None
    try:
        m = __import__(pkg)
        return getattr(m, '__version__', 'installed')
    except Exception:
        return 'installed'
import json
print(json.dumps({
    'python': f'{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}',
    'sympy': ver('sympy'),
    'matplotlib': ver('matplotlib'),
    'pypdf': ver('pypdf') or ver('fitz')
}))
`);

let pyInfo = { python: null, sympy: null, matplotlib: null, pypdf: null };
if (pyProbe.ok) {
  try { pyInfo = JSON.parse(pyProbe.out); } catch {}
}

const missing = [];
if (!pyInfo.sympy) missing.push('sympy');
if (!pyInfo.matplotlib) missing.push('matplotlib');

const result = {
  checked_at: new Date().toISOString(),
  node_version: process.versions.node,
  node_ok: nodeOk,
  python_cmd: pyProbe.cmd,
  python_version: pyInfo.python,
  packages: {
    sympy: pyInfo.sympy,
    matplotlib: pyInfo.matplotlib,
    pdf_reader: pyInfo.pypdf
  },
  missing,
  install_cmd: missing.length && pyProbe.cmd ? `${pyProbe.cmd} -m pip install ${missing.join(' ')}` : null,
  ready: nodeOk && Boolean(pyProbe.cmd) && missing.length === 0,
  degraded_mode: !pyProbe.cmd || missing.length > 0
};

fs.writeFileSync(cacheFile, JSON.stringify(result, null, 2), 'utf8');
console.log(JSON.stringify(result, null, 2));
