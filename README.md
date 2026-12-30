# esyion skills

A marketplace repository of [Claude Code](https://code.claude.com) skills — one repo, many skills, installable individually as plugins or via the [skills CLI](https://github.com/vercel-labs/skills).

| Skill | What it does | Standalone repo |
|---|---|---|
| [precision-search](skills/precision-search/) | Syntax-anchored search: replace bare-word grep with structural anchors (`fn\(`, `"key":`, `<Comp`, `^ERROR`) for one-hit, low-noise results — code, docs, logs, config | [esyion/precision-search](https://github.com/esyion/precision-search) |
| [china-color-palette](skills/china-color-palette/) | 中国传统色彩配色专家：526 色真实色库驱动的配色方案（HEX/RGB/CMYK/五行/对比度），可生成 CSS/Tailwind/SVG 色卡 | [esyion/china-color-palette](https://github.com/esyion/china-color-palette) |
| [webmaster-indexnow](skills/webmaster-indexnow/) | Canonical hosts, Google/Bing/Yandex verification and IndexNow change notifications for Next.js 15.1+ App Router | — |

> Note: `mica-gzh` (米卡微信公众号助手) has been moved to its official organization repository: **[krmeow/mica](https://github.com/krmeow/mica)**.

Skills with a standalone repository have additional documentation and examples there.

The [IndexNow guide](skills/webmaster-indexnow/SKILL.md) covers production configuration and submission. The CLI previews by default. Use `--url` for changed URLs. Only use `--full-site` after a site-wide change. This mode requires `npm ci --ignore-scripts` in the skill's `scripts/` directory. Live submission requires `--submit` and a matching `INDEXNOW_PRODUCTION_ORIGIN`.

**简体中文** 说明见 [README.zh-CN.md](README.zh-CN.md)。

## Install

### Claude Code plugin marketplace

```bash
/plugin marketplace add esyion/skills
```

Then install individually:

```bash
/plugin install precision-search@esyion-skills
/plugin install china-color-palette@esyion-skills
/plugin install webmaster-indexnow@esyion-skills
```

Or browse interactively with `/plugin` → `Browse and install plugins` → `esyion-skills`.

### skills CLI (any agent)

```bash
npx skills add esyion/skills
```

Detects your installed agents (Claude Code, Codex, Cursor, OpenCode, 75+ more) and lets you pick which skill goes where. Add `-g` to install globally.

### Manual

Each directory under [`skills/`](skills/) is self-contained — copy any of them into your agent's skills directory, e.g. `~/.claude/skills/<name>/SKILL.md` for Claude Code or `~/.codex/skills/<name>/SKILL.md` for Codex CLI.

## Layout

```
esyion/
├── .claude-plugin/
│   └── marketplace.json    # plugin definitions (one per skill)
└── skills/
    ├── precision-search/
    ├── china-color-palette/
    └── webmaster-indexnow/
```

Following the [Agent Skills](https://agentskills.io) convention also used by [anthropics/skills](https://github.com/anthropics/skills): each skill is a self-contained folder with a `SKILL.md` plus optional `references/`, `scripts/`, and `examples/`.

## Test webmaster-indexnow

Use Node.js 22.15+ or 24, npm and uv. The tests simulate IndexNow. The build checks install dependencies in temporary directories.

```bash
uvx --from skills-ref==0.1.1 agentskills validate skills/webmaster-indexnow
npm ci --ignore-scripts --prefix skills/webmaster-indexnow/scripts
node --test tests/webmaster-indexnow/*.test.mjs
bash tests/webmaster-indexnow/build-next.sh 15.5.31
bash tests/webmaster-indexnow/build-next.sh 16.5.3
```

## License

[MIT](LICENSE) © 2026 esyion. Each skill retains the license of its standalone repository (also MIT).
