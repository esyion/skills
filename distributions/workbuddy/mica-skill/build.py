# /// script
# requires-python = ">=3.10"
# dependencies = ["pyyaml==6.0.5"]
# ///
"""Build the standalone WorkBuddy skill from the shared Mica skill."""

import re
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

import yaml

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
SOURCE = ROOT / "skills/mica-gzh"
DIST = ROOT / "dist"


def adapt(files):
    _, header, body = files["SKILL.md"].split("---\n", 2)
    source = yaml.safe_load(header)
    market = yaml.safe_load((HERE / "market.yml").read_text(encoding="utf-8"))
    version = source["metadata"]["version"]
    name = market["name"]
    if source["name"] != SOURCE.name or not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", name):
        raise ValueError("Invalid source or WorkBuddy skill name")
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError(f"Invalid skill version: {version}")

    meta = {
        "name": name,
        "display_name": market["display_name"],
        "display_name_en": market["display_name_en"],
        "description": source["description"],
        "description_zh": market["description_zh"],
        "description_en": market["description_en"],
        "examples_zh": market["examples_zh"],
        "examples_en": market["examples_en"],
        "version": version,
        "author": market["author"],
    }
    for key, value in meta.items():
        values = value if key.startswith("examples_") else [value]
        if (
            not isinstance(values, list)
            or not values
            or not all(isinstance(s, str) and s.strip() for s in values)
        ):
            raise ValueError(f"Invalid field: {key}")

    # Fail on upstream changes instead of silently dropping WorkBuddy-specific guidance.
    start = body.index("\n## 0.")
    end = body.index("\n## 偏好配置", start)
    intro = (HERE / "onboarding.md").read_text(encoding="utf-8")
    body = body[:start] + "\n" + intro + body[end:]
    header = yaml.safe_dump(meta, allow_unicode=True, sort_keys=False, width=500)
    files["SKILL.md"] = f"---\n{header}---\n{body.replace('assets/', 'templates/')}"

    replacements = [
        ("SKILL.md", "没有封面先生成或向用户要", "没有封面先向用户要图，或征得同意后生成"),
        ("SKILL.md", "没图时用米卡生图", "没图时经用户同意再用米卡生图"),
        (
            "references/tools.md",
            "端点 `https",
            "优先使用已授权的米卡连接器。仅手动配置时使用端点 `https",
        ),
        (
            "references/troubleshooting.md",
            "MCP 没配好。核对地址",
            "先检查米卡连接器是否已启用并授权。手动配置 MCP 时核对地址",
        ),
        (
            "references/troubleshooting.md",
            "API key 不对或已被吊销。",
            "使用连接器时请重新授权。仅在手动配置时检查 API key。",
        ),
    ]
    for path, old, new in replacements:
        if files[path].count(old) != 1:
            raise ValueError(f"Review WorkBuddy adaptation in {path}: {old}")
        files[path] = files[path].replace(old, new)
    return name, version


def check_package(archive, name):
    if archive.stat().st_size >= 3_000_000:
        raise ValueError("Package exceeds WorkBuddy's 3 MB limit")
    with TemporaryDirectory() as tmp, ZipFile(archive) as package:
        package.extractall(tmp)
        skill = Path(tmp) / name
        for script in (skill / "scripts").glob("*.py"):
            compile(script.read_bytes(), str(script), "exec")
        cases = [
            ("check_draft", "---\ntitle: 测试稿\ndigest: 测试摘要\ncover: 封面\n---\n正文", 0),
            ("check_html", '<p style="color:#121212">正文</p>', 0),
            ("check_draft", "---\ntitle: " + "长" * 33 + "\n---\n正文", 1),
            ("upload_image", "", 2),
        ]
        sample = Path(tmp) / "sample"
        for script, content, expected in cases:
            sample.write_text(content, encoding="utf-8")
            args = ["http://invalid.example", sample] if script == "upload_image" else [sample]
            result = subprocess.run(
                [sys.executable, skill / "scripts" / f"{script}.py", *args],
                check=False,
                capture_output=True,
                text=True,
                timeout=10,
            )
            if result.returncode != expected or result.stderr:
                raise RuntimeError(f"{script} failed: {result.stdout}{result.stderr}")


def main():
    paths = subprocess.check_output(["git", "ls-files", "-z"], cwd=SOURCE).decode().split("\0")
    files = {}
    for path in filter(None, paths):
        src = SOURCE / path
        if src.is_symlink():
            raise ValueError(f"Unexpected symlink: {path}")
        dest = "templates/" + path[len("assets/") :] if path.startswith("assets/") else path
        if dest in files:
            raise ValueError(f"Duplicate package entry: {dest}")
        files[dest] = src.read_text(encoding="utf-8")

    name, version = adapt(files)
    for path in re.findall(
        r"(?:references|scripts|templates)/[\w./-]+\.(?:md|py)", files["SKILL.md"]
    ):
        if path not in files:
            raise ValueError(f"Missing skill resource: {path}")
    for path, content in files.items():
        if re.search(
            r"Bearer [\w.-]{12,}|-----BEGIN .*PRIVATE KEY|gh[pous]_[a-zA-Z0-9]{16,}", content
        ):
            raise ValueError(f"Possible credential in {path}")

    DIST.mkdir(exist_ok=True)
    prefix = f"{name}-workbuddy-skill-v"
    output = DIST / f"{prefix}{version}.zip"
    with TemporaryDirectory(dir=DIST) as tmp:
        archive = Path(tmp) / output.name
        with ZipFile(archive, "w", ZIP_DEFLATED) as package:
            for path, content in files.items():
                package.writestr(f"{name}/{path}", content)
        check_package(archive, name)
        archive.replace(output)
    for stale in DIST.glob(f"{prefix}*.zip"):
        if stale != output:
            stale.unlink()
    print(f"Built and checked {output}")


if __name__ == "__main__":
    main()
