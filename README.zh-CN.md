# esyion skills

[Claude Code](https://code.claude.com) skill 的 market 仓库——一个仓库装多个 skill，可按插件单独安装，也可用 [skills CLI](https://github.com/vercel-labs/skills) 一键挑选安装。

English: [README.md](README.md).

| Skill | 功能 | 独立仓库 |
|---|---|---|
| [precision-search](skills/precision-search/) | 语法锚点精确搜索：用结构锚点（`fn\(`、`"key":`、`<Comp`、`^ERROR`）替代裸词 grep，一次命中——代码、文档、日志、配置通用 | [esyion/precision-search](https://github.com/esyion/precision-search) |
| [china-color-palette](skills/china-color-palette/) | 中国传统色彩配色专家：526 色真实色库驱动的配色方案（HEX/RGB/CMYK/五行/对比度），可生成 CSS/Tailwind/SVG 色卡 | [esyion/china-color-palette](https://github.com/esyion/china-color-palette) |
| [webmaster-indexnow](skills/webmaster-indexnow/) | Next.js 15.1+ App Router 主域名统一、Google / Bing / Yandex 站长验证与 IndexNow 变更通知 | — |

> 说明：`mica-gzh`（米卡微信公众号助手）已迁移至公司官方开源仓库：**[krmeow/mica](https://github.com/krmeow/mica)**。

有独立仓库的技能可前往对应仓库查看补充文档与示例。

[IndexNow 使用指南](skills/webmaster-indexnow/SKILL.md) 包含生产配置和提交步骤。脚本默认只预演，用 `--url` 指定变更页面。仅在全站内容发生变更时使用 `--full-site`，该模式需要先在技能的 `scripts/` 目录执行 `npm ci --ignore-scripts`。正式提交需要显式指定 `--submit`，并配置与目标站点一致的 `INDEXNOW_PRODUCTION_ORIGIN`。

## 安装

### Claude Code plugin marketplace

```bash
/plugin marketplace add esyion/skills
```

然后单独安装：

```bash
/plugin install precision-search@esyion-skills
/plugin install china-color-palette@esyion-skills
/plugin install webmaster-indexnow@esyion-skills
```

也可以交互式浏览：`/plugin` → `Browse and install plugins` → `esyion-skills`。

### skills CLI（任何 agent）

```bash
npx skills add esyion/skills
```

自动检测你装过的 agent（Claude Code、Codex、Cursor、OpenCode 等 75+），挑选 skill 装到对应目录。加 `-g` 全局安装。

### 手动

[`skills/`](skills/) 下每个目录自包含——拷任意一个到你所用 agent 的 skills 目录即可：Claude Code 是 `~/.claude/skills/<name>/SKILL.md`，Codex CLI 是 `~/.codex/skills/<name>/SKILL.md`。

## 目录结构

```
esyion/
├── .claude-plugin/
│   └── marketplace.json    # 插件定义（每个 skill 一个）
└── skills/
    ├── precision-search/
    ├── china-color-palette/
    └── webmaster-indexnow/
```

遵循 [anthropics/skills](https://github.com/anthropics/skills) 同款的 [Agent Skills](https://agentskills.io) 规范：每个 skill 是自包含目录（`SKILL.md` + 可选 `references/`、`scripts/`、`examples/`）。

## 测试 webmaster-indexnow

使用 Node.js 22.15+ 或 24、npm 和 uv。测试会模拟 IndexNow 请求，构建检查会在临时目录中安装依赖。

```bash
uvx --from skills-ref==0.1.1 agentskills validate skills/webmaster-indexnow
npm ci --ignore-scripts --prefix skills/webmaster-indexnow/scripts
node --test tests/webmaster-indexnow/*.test.mjs
bash tests/webmaster-indexnow/build-next.sh 15.5.31
bash tests/webmaster-indexnow/build-next.sh 16.5.3
```

## 许可

[MIT](LICENSE) © 2026 esyion。各 skill 沿用其独立仓库的许可（均为 MIT）。
