# 06 数形结合与矢量绘图

> **接口**　输入：函数、积分区域、二维分布支撑域或几何直观需求　输出：GeoGebra 命令或内联矢量 SVG
> **依赖**　无（独立工具模块）
> **不负责**　讲题与错型判定（01/02）、HTML 编译（03）
> **触发**　数形结合、画图、函数图像、积分域、画区域

## 工具双轨选型

1. **屏幕交互观察（默认）**：输出 **≤ 6 行** 可直接粘贴进 GeoGebra Calculator Suite 的标准命令（如 `f(x) = ...`、`IntegralBetween(...)`、`Surface(...)`），不写冗长说明。
2. **落盘嵌入错题本 / 对话直接看图**：使用本机 `Python matplotlib` 生成紧凑矢量 **SVG**（已由 `assets/check-env.mjs` 探测）。若本机无 `matplotlib`，自动优雅降级为 GeoGebra 命令 + ASCII 简图。

## Python matplotlib SVG 落盘规范

适用于数一高频几何场景：**二重积分交换积分次序区域**、**曲面积分奇点挖洞示意**、**二维随机变量卷积积分分段支撑域**。

执行要点：
- 画布紧凑（如 `figsize=(3.8, 3.0)`），去多余边框（`ax.spines['top'/'right'].set_visible(False)`），坐标轴过原点或清晰标注交点坐标；
- 阴影填充积分域（`fill_between` / `Polygon` 浅蓝半透明 `#0969da` `alpha=0.18`），边界虚实线区分开闭/挖洞奇点用空心圆点标出；
- 通过 `fig.savefig(..., format='svg', bbox_inches='tight')` 输出纯净 `<svg>...</svg>`，直接写入 `chapter.json` 对应题目的 `svg` 字段，由 03 编译进离线错题本（不额外留散落 PNG 文件）。
