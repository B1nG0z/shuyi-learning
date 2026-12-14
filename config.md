# 课程配置

改这里就能换三科教师、教材、备考阶段或输出目录，不需要动 `SKILL.md`。下面每一项都是**示例值**，换成你自己的即可。

> **个人配置建议写进 `config.local.md`**（已加入 `.gitignore`，不会上传 GitHub；存在时优先覆盖本文件）。换新电脑首次启动若无 `config.local.md`，AI 会主动向你询问资料路径、老师、教材与阶段并自动生成。

```yaml
# —— 当前备考阶段 ——
stage: 基础   # 可选：基础 | 强化 | 冲刺
target: 考研数学一

# —— 三科课程与教材（按实际跟课填写，不用的科目可留空）——
subjects:
  gaoshu:
    name: 高等数学
    teacher: 陈汉（考研数学陈汉老师）
    platform: B站
    main_course: 27考研数学｜讲透武忠祥《高等数学基础篇》
    main_url: https://www.bilibili.com/video/BV1n1SCBLE3a/
    textbook: 武忠祥《高等数学基础篇》
    exercise:
      - 武忠祥《严选题》基础篇
      - 《真题真刷·基础篇》
      - 《660题》
  xiandai:
    name: 线性代数
    teacher: ""
    textbook: ""
    exercise: []
  gailv:
    name: 概率论与数理统计
    teacher: ""
    textbook: ""
    exercise: []

# —— 产物单根路径（相对工作区解析，也可写绝对路径）——
paths:
  site_root: "站点"         # 站点根
  math_root: "站点/数一"    # 章节上级：<math_root>/<学科_篇>/<NN>_<章名>
  url_base: ""             # 可选，本地静态服务器地址；留空则交付本地绝对路径

# —— 首跑环境自检策略 ——
env:
  check_on_first_run: true
  ask_before_install: true
```

## 产物清单（单根四件）

所有产物统一落在 `<math_root>/<学科_篇>/<NN>_<章名>/` 下，不再分设打印目录：

| 项 | 位置 | 说明 |
|---|---|---|
| 结构化数据源 | `<章目录>/chapter.json` | 题目、钥匙卡、反例设坑、问答记录与 FSRS 状态唯一事实源 |
| 错题本（双视图） | `<章目录>/<章名>_错题本.html` | 由 `node assets/build-chapter.mjs` 编译生成，含错题与钥匙/反例两页 |
| 进度与画像 | `<章目录>/进度.md` | 脚本自动刷新账面表，AI 维护定性病根聚类与一句话交接 |
| 复检卷 | `<章目录>/复检/第N次复检.html` | 跨章综合复检卷落 `<math_root>/复检/第N次复检.html` |

## 章目录与交接规则

- `<学科_篇>` 用学科与分册名（如 `高数基础`、`线代强化`、`概率基础`），`<NN>` 为两位序号，`<章名>` 以教材目录为准；章目录已存在则直接复用，学哪章建哪章。
- `chapter.json` 与 `进度.md` 为永久增量数据源，任何情况下不删不覆盖历史条目；复检卷按卷号递增保留证据链。
- 收到学生发来的讲义或做题 PDF 时，先直接读取页码/图像并核对模糊符号；换新电脑首次触发时先跑 `node assets/check-env.mjs` 探测 Python `sympy` 与 `matplotlib`。
