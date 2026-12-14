#!/usr/bin/env node
/*
 * FSRS + FIRe + 计算热身调度器 · assets/schedule-fsrs.mjs
 *
 * 用法：
 *   node assets/schedule-fsrs.mjs review <chapter.json> <problemId> <grade: pass|hint|fail|calc> [--date YYYY-MM-DD] [--root <mathRoot>]
 *   node assets/schedule-fsrs.mjs due <rootDir> [--date YYYY-MM-DD] [--limit 10]
 *
 * 幂律遗忘曲线：R(t, S) = (1 + t / (9 * S))^(-1)
 * 连续 3 次 pass（streak >= 3）自动归档为「已归档」。
 * FIRe 隐式消卡：pass 时若题带 prereq_tags，同根目录下匹配该 tags 的未归档基础卡自动顺延到期日。
 */
import fs from 'node:fs';
import path from 'node:path';

function todayStr() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + Math.round(days));
  return d.toISOString().slice(0, 10);
}

function diffDays(fromStr, toStr) {
  const a = new Date(fromStr + 'T00:00:00Z').getTime();
  const b = new Date(toStr + 'T00:00:00Z').getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}

function retrievability(t, S) {
  if (!S || S <= 0) return 0;
  return 1 / (1 + t / (9 * S));
}

function walkChapters(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.') || ent.name === 'node_modules') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkChapters(full, acc);
    else if (ent.isFile() && ent.name === 'chapter.json') acc.push(full);
  }
  return acc;
}

function getArg(args, flag, fallback = null) {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
}

function cmdReview(args) {
  const [chFile, pid, grade] = args;
  if (!chFile || !pid || !grade) {
    console.error('用法: node schedule-fsrs.mjs review <chapter.json> <id> <pass|hint|fail|calc> [--date YYYY-MM-DD] [--root <dir>]');
    process.exit(1);
  }
  const date = getArg(args, '--date', todayStr());
  const rootDir = getArg(args, '--root', path.dirname(path.dirname(path.resolve(chFile))));
  const data = JSON.parse(fs.readFileSync(chFile, 'utf8'));
  const p = (data.problems || []).find(x => x.id === pid || x.no === pid);
  if (!p) {
    console.error(`未找到题目: ${pid}`);
    process.exit(1);
  }

  if (grade === 'calc') {
    p.tag5 = '计';
    p.status = '计算热身';
    p.fsrs = { ...(p.fsrs || {}), last: date, due: addDays(date, 2) };
    fs.writeFileSync(chFile, JSON.stringify(data, null, 2), 'utf8');
    console.log(JSON.stringify({ id: p.id, no: p.no, grade, status: p.status, due: p.fsrs.due }, null, 2));
    return;
  }

  const prev = p.fsrs || { S: 0, D: 5.0, streak: 0, last: p.date || date, due: date };
  let S = prev.S || 0;
  let D = prev.D || 5.0;
  let streak = prev.streak || 0;

  if (grade === 'pass') {
    streak += 1;
    S = S <= 0 ? 6 : Number((S * (1 + 0.85 * (11 - D) / 10)).toFixed(2));
    D = Math.max(1.0, Number((D - 0.3).toFixed(2)));
    p.status = streak >= 3 ? '已归档' : '进行中';
  } else if (grade === 'hint') {
    streak = 0;
    S = S <= 0 ? 3 : Math.max(1, Number((S * 0.6).toFixed(2)));
    D = Math.min(10.0, Number((D + 0.5).toFixed(2)));
    p.status = '待复测';
  } else if (grade === 'fail') {
    streak = 0;
    S = 1;
    D = Math.min(10.0, Number((D + 1.2).toFixed(2)));
    p.status = '未掌握';
  } else {
    console.error(`未知评分: ${grade}，仅支持 pass|hint|fail|calc`);
    process.exit(1);
  }

  const due = p.status === '已归档' ? null : addDays(date, Math.max(1, Math.round(S)));
  p.fsrs = { S, D, streak, last: date, due };
  fs.writeFileSync(chFile, JSON.stringify(data, null, 2), 'utf8');

  // FIRe 隐式消卡：高阶综合题 pass 后，顺延底层 prereq_tags 基础卡
  const fireImpacted = [];
  if (grade === 'pass' && Array.isArray(p.prereq_tags) && p.prereq_tags.length > 0) {
    const bonusDays = Math.max(1, Math.round(S * 0.35));
    const files = walkChapters(rootDir);
    if (!files.includes(path.resolve(chFile))) files.push(path.resolve(chFile));
    for (const f of files) {
      let changed = false;
      const doc = f === path.resolve(chFile) ? data : JSON.parse(fs.readFileSync(f, 'utf8'));
      for (const item of doc.problems || []) {
        if (item.id === p.id && f === path.resolve(chFile)) continue;
        if (item.status === '已归档' || item.tag5 === '计') continue;
        const tags = item.tags || [];
        if (p.prereq_tags.some(t => tags.includes(t))) {
          const curDue = item.fsrs?.due || date;
          const base = curDue > date ? curDue : date;
          item.fsrs = {
            ...(item.fsrs || { S: 3, D: 5, streak: 0, last: date }),
            due: addDays(base, bonusDays),
            implicit_credit: date
          };
          changed = true;
          fireImpacted.push({ file: f, id: item.id, no: item.no, new_due: item.fsrs.due });
        }
      }
      if (changed) fs.writeFileSync(f, JSON.stringify(doc, null, 2), 'utf8');
    }
  }

  console.log(JSON.stringify({ id: p.id, no: p.no, grade, status: p.status, fsrs: p.fsrs, fire_impacted: fireImpacted }, null, 2));
}

function cmdDue(args) {
  const [rootDir] = args;
  if (!rootDir) {
    console.error('用法: node schedule-fsrs.mjs due <rootDir> [--date YYYY-MM-DD] [--limit 10]');
    process.exit(1);
  }
  const date = getArg(args, '--date', todayStr());
  const limit = parseInt(getArg(args, '--limit', '10'), 10);
  const files = walkChapters(path.resolve(rootDir));

  const dueQueue = [];
  const calcPool = [];

  for (const f of files) {
    const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
    const chTitle = doc.set?.title || path.basename(path.dirname(f));
    for (const p of doc.problems || []) {
      if (p.status === '已归档') continue;
      if (p.tag5 === '计') {
        calcPool.push({
          chapter: chTitle,
          file: f,
          id: p.id,
          no: p.no,
          title: p.title,
          err: p.err || '',
          due: p.fsrs?.due || date
        });
        continue;
      }
      const fsrs = p.fsrs || { S: 1, D: 5, streak: 0, last: p.date || date, due: p.date || date };
      const t = diffDays(fsrs.last || p.date || date, date);
      const R = Number(retrievability(t, fsrs.S || 1).toFixed(3));
      const isDue = !fsrs.due || fsrs.due <= date || R <= 0.9;
      if (isDue) {
        dueQueue.push({
          chapter: chTitle,
          file: f,
          id: p.id,
          no: p.no,
          title: p.title,
          tag5: p.tag5 || '×',
          tags: p.tags || [],
          R,
          due: fsrs.due || date,
          streak: fsrs.streak || 0
        });
      }
    }
  }

  dueQueue.sort((a, b) => a.R - b.R || a.due.localeCompare(b.due));
  calcPool.sort((a, b) => a.due.localeCompare(b.due));

  console.log(JSON.stringify({
    date,
    chapters_scanned: files.length,
    due_count: dueQueue.length,
    due_items: dueQueue.slice(0, limit),
    calc_warmup_count: calcPool.length,
    calc_warmup: calcPool.slice(0, 3)
  }, null, 2));
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'review') cmdReview(rest);
else if (cmd === 'due') cmdDue(rest);
else {
  console.error('用法:\n  node schedule-fsrs.mjs review <chapter.json> <id> <pass|hint|fail|calc> [--date YYYY-MM-DD] [--root <dir>]\n  node schedule-fsrs.mjs due <rootDir> [--date YYYY-MM-DD] [--limit 10]');
  process.exit(1);
}
