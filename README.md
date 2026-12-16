# 数一笔记（shuyi-learning v2）

面向中国大陆考研数学一（高等数学 + 线性代数 + 概率论与数理统计）的 AI 伴学技能，覆盖**基础 + 强化 + 冲刺**三阶段。以 `config.md` 指定的教师课程与教材为主线，提供对话优先伴学、五维错题分流、SymPy 静默验算、FSRS/FIRe 抗遗忘调度、离线双视图错题本与跨章交错复检。

## 核心特性

- **对话优先 + 闭卷复盘 + `chapter.json` 单一数据源**：日常跟课与全对题（`√`）在对话完成不落文件；听课后先过「3 分钟闭卷复盘」再刷题；仅 `×` / `△` / `★` 由学生先一句自述、AI 精炼后入册 `chapter.json`，由 `node assets/build-chapter.mjs` 编译为离线单文件 HTML（含「错题与母题」+「钥匙与反例速查」双视图）。
- **五维分流与 2 轮提示熔断**：支持单题与批量 PDF 10 秒快筛（`√ / △ / × / 计 / ★`），`计` 类纯计算失误剥离进每日 15 分钟计算热身池；思路卡壳最多 `L1 题眼 → L2 搭桥` 两轮提示即熔断直给。
- **选填快解双轨 + 设坑核查**：80 分选填题同时给「≤3 分钟考场快解」与「严谨推导」；解答题保持纯净考场高分答卷文风，内置数一高频边界设坑核查。
- **SymPy 静默验算 + Python SVG 绘图**：本地 Python `sympy` 对 AI 自编变式题与终值做后台静默验算；`matplotlib` 生成紧凑矢量 SVG 区域配图（无库时自动优雅降级）。
- **FSRS + FIRe 抗遗忘引擎**：`node assets/schedule-fsrs.mjs` 计算幂律遗忘曲线、高阶题隐式顺延底层基础卡、连续 3 次秒过自动归档，并支持跨章交错复检与 30 秒首步快检。

## 目录结构

```text
shuyi-learning/
├── SKILL.md                  # 主流程、01–07 路由表、双轨文风与全局不变量
├── config.md                 # 三科课程/教材、备考阶段、单根路径与环境自检配置
├── SPEC.md                   # 模块化维护规范与变更记录
├── quick_validate.py         # 路由、字数、DAG 无环、废弃词与洁净度校验
├── references/
│   ├── 01-teaching.md        # 对话优先教学、渐隐样例带做、课后闭卷复盘、5 分钟反例快答
│   ├── 02-grading.md         # 批量快筛、五维分流、2 轮提示熔断、复盘语言化、设坑核查
│   ├── 03-problem-book.md    # chapter.json 契约、HTML 编译、钥匙反例视图与 QA
│   ├── 04-progress.md        # 合一版 进度.md、FSRS/FIRe 调度、计算热身池
│   ├── 05-planning.md        # 三阶段排期、三刷收敛、每日跨章到期热身、章末/周末复盘
│   ├── 06-plotting.md        # GeoGebra 命令与 Python matplotlib 矢量 SVG
│   └── 07-assessment.md      # 摸底、单章/跨章复检、30s 首步快检、180m 模考归因
└── assets/
    ├── check-env.mjs         # 首跑 1 秒环境探测与安装建议（缓存 .shuyi-env.json）
    ├── build-chapter.mjs     # chapter.json → 双视图错题本 HTML & 进度.md 同步
    ├── schedule-fsrs.mjs     # FSRS + FIRe 遗忘调度与每日到期队列扫描
    ├── gen-recheck.mjs       # 单章/跨章交错复检与 30s 首步快检生成器
    ├── explain-template.html # 离线双视图错题本模板（内置 KaTeX）
    ├── recheck.css           # 复检卷样式
    └── recheck.client.js     # 复检卷交互脚本
```

## 快速开始

1. 首次触发技能时，若本地尚无 `config.local.md`（已加入 `.gitignore`，优先覆盖 `config.md`），AI 会主动询问你的本地资料/PDF 路径、三科教师与教材、当前备考阶段并自动生成 `config.local.md`（也可手动复制 `config.md` 改名为 `config.local.md`）。
2. 环境自检（首次触发时会自动运行）：
   ```bash
   node assets/check-env.mjs
   ```
   若缺少 `sympy` 或 `matplotlib`，按提示执行 `python -m pip install sympy matplotlib` 即可。
3. 运行结构校验确认技能健康：
   ```bash
   python quick_validate.py
   ```
