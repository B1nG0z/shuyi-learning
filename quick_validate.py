#!/usr/bin/env python3
"""Validate the published shuyi-learning skill structure, DAG, and cleanliness."""

from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent
REQUIRED_HEADER = ("> **接口**", "> **依赖**", "> **不负责**", "> **触发**")
DEPRECATED_TERMS = (
    "笔记折页.pdf",
    "错题折页.pdf",
    "packet_root",
    "掌握画像.md",
    "08-layout.md",
    "11-recheck.md",
)


def fail(message: str) -> None:
    print(f"FAIL: {message}")
    raise SystemExit(1)


def count_hanzi(text: str) -> int:
    return sum("\u4e00" <= char <= "\u9fff" for char in text)


def check_dag(mod_deps: dict[str, list[str]]) -> None:
    state: dict[str, int] = {}  # 0=unvisited, 1=visiting, 2=done

    def dfs(node: str, path: list[str]) -> None:
        state[node] = 1
        for nxt in mod_deps.get(node, []):
            if nxt not in mod_deps:
                fail(f"模块 {node} 依赖了不存在的模块 {nxt}")
            if state.get(nxt, 0) == 1:
                fail(f"检测到模块循环依赖: {' -> '.join(path + [nxt])}")
            if state.get(nxt, 0) == 0:
                dfs(nxt, path + [nxt])
        state[node] = 2

    for mod in sorted(mod_deps):
        if state.get(mod, 0) == 0:
            dfs(mod, [mod])


def main() -> None:
    skill = ROOT / "SKILL.md"
    if not skill.exists():
        fail("SKILL.md 不存在")

    skill_text = skill.read_text(encoding="utf-8")
    routes = re.findall(r"`(references/[^`]+\.md)`", skill_text)
    if not routes:
        fail("SKILL.md 未找到 references 路由")

    hanzi = count_hanzi(skill_text)
    if hanzi > 1000:
        fail(f"SKILL.md 超过 1000 汉字: {hanzi}")

    ref_files = sorted((ROOT / "references").glob("*.md"))
    routed_set = {Path(r).name for r in routes}
    actual_set = {p.name for p in ref_files}

    orphans = actual_set - routed_set
    if orphans:
        fail(f"存在未路由的孤立模块: {', '.join(sorted(orphans))}")

    nums = []
    mod_deps: dict[str, list[str]] = {}
    for p in ref_files:
        m = re.match(r"^(\d{2})-", p.name)
        if not m:
            fail(f"模块命名不符合 NN-*.md 规范: {p.name}")
        num = m.group(1)
        nums.append(int(num))
        text = p.read_text(encoding="utf-8")
        missing = [item for item in REQUIRED_HEADER if item not in text[:600]]
        if missing:
            fail(f"接口头不完整: {p.name}（缺少 {'、'.join(missing)}）")
        length = count_hanzi(text)
        if length > 3000:
            fail(f"模块超过 3000 汉字: {p.relative_to(ROOT)}（{length}）")

        dep_line = next((line for line in text.splitlines()[:10] if line.startswith("> **依赖**")), "")
        deps = re.findall(r"\b(0[1-9]|[1-9]\d)\b", dep_line)
        mod_deps[num] = [d for d in deps if d != num]

    expected_nums = list(range(1, len(ref_files) + 1))
    if nums != expected_nums:
        fail(f"模块编号不连续: 实际 {nums}，期望 {expected_nums}")

    check_dag(mod_deps)

    for check_path in [skill, ROOT / "config.md", *ref_files]:
        if check_path.exists():
            content = check_path.read_text(encoding="utf-8")
            for term in DEPRECATED_TERMS:
                if term in content:
                    fail(f"{check_path.relative_to(ROOT)} 残留已废弃词: {term}")

    for bad_glob in ("*.bak", "_backup*", "副本"):
        hits = list(ROOT.glob(bad_glob))
        if hits:
            fail(f"技能目录存在禁止留存文件/目录: {hits[0].name}")

    if not (ROOT / "LICENSE").exists():
        fail("LICENSE 不存在")

    print(f"OK: {len(routes)} 个连续无环模块（{hanzi} 汉字）、接口头、字数预算、洁净度与 LICENSE 均通过")


if __name__ == "__main__":
    main()
