# 03 错题本与数据契约

> **接口**　输入：02 已判定的 `×/△/★` 题目、钥匙卡、反例设坑、页内问答　输出：`chapter.json`、编译后的 `<章名>_错题本.html`
> **依赖**　04（同步统计）、06（SVG 落盘配图）、config.md
> **不负责**　错型与五维判定（02）、FSRS 算法调度（04）
> **触发**　错题/母题入册、编译错题本、钥匙与反例视图、页内提问、回答写回

## 单一数据源：`chapter.json`

严禁 AI 直接手改 700+ KB 的 HTML 文件。所有章内记录统一维护在 `<章目录>/chapter.json`，再运行编译脚本：

```bash
node assets/build-chapter.mjs <章目录>/chapter.json
```

脚本自动完成：① 保护数学定界符内 `< / >` 不被 HTML 吞噬；② 过滤 `计` 类题，只将 `× / △ / ★` 编译进 HTML；③ 同步刷新同目录 `进度.md` 的统计与错题索引表。

## `chapter.json` 四大顶层字段

```json
{
  "set": { "key": "gaoshu_01", "title": "第01章 · 函数与极限", "sub": "...", "board_href": "../../00_数学看板.html" },
  "problems": [ ... ],
  "key_cards": [ { "title": "题型名", "key": "识别特征", "steps": "①②③三步", "pit": "常见坑" } ],
  "traps": [ { "point": "设坑点", "case": "典型反例/陷阱", "check": "核查动作" } ],
  "qa_log": [ { "pid": "p1", "loc": "第二步", "d": "2026-12-14", "q": "学生原话", "a": "<p>HTML回答</p>" } ]
}
```

### `problems[]` 题目字段与 `mode` 裁剪

必含字段：`id`（不重复）、`no`（`T01` 递增）、`date`（`YYYY-MM-DD`）、`mode`（`fix|method|full`）、`tag5`（`×|△|★`）、`title`、`source`、`err`、`tags`（数组）、`level`、`stem`、`solution`、`status`、`fsrs`（`{S, D, streak, last, due}`）。

选填/增强字段：
- `fast_tip`：**选填题必写**，给出 `≤3 分钟考场快解`（特值/二阶阵/反例/对称性）；
- `trigger`（题干触发词）、`flaw_intuition`（当时错误直觉，按 02 优先采纳学生自述精炼）、`prereq_tags`（供 04 FIRe 顺延的前置知识点标签）；
- `svg`（按 06 生成的紧凑内联 `<svg>...</svg>` 字符串）；
- `chips`、`steps`（`[{name, ask, body}]`）、`hints`、`review`（`{rows, take}`）、`practice`（`{q, a}`）。

`mode` 裁剪规则：`fix` 只保留 `stem`、`solution` 与一句 `err`；`method` 补全 `steps`、`review`、`fast_tip`；`full` 完整展开 `chips`、`steps`、`hints`、`solution`、`review`、`practice`。

## 双视图离线页面与页内问答

- 编译生成的 HTML 首页含**「错题与母题」**与**「钥匙与反例速查」**两个标签页，平板/电脑离线点开即看，支持浏览器 `Ctrl+P` 直接打印。
- 学生复制页内提问发回对话后，AI 逐条回答并**原样照抄 `q`、用简洁 HTML 写 `a`** 追加至 `chapter.json` 的 `qa_log`，再重跑 `build-chapter.mjs` 编译交付。
- 公式交付前确认无裸露源码、无未闭合 `$`；含自编题或数值终值时须先通过 `sympy` 验算。
