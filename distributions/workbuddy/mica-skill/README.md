# 米卡公众号助手 · WorkBuddy 独立技能

正文、脚本、模板和版本号来自 [`skills/mica-gzh`](../../../skills/mica-gzh/)。WorkBuddy 独立技能使用 `mica-wechat-publisher`，与 SkillHub 的 `mica-gzh` 区分。市场文案见 [market.yml](market.yml)，连接器授权和手动接入说明见 [onboarding.md](onboarding.md)。

## 本地打包

在仓库根目录运行以下命令。需要 Git 和 uv，新增的技能资源需先用 `git add` 纳入版本管理。

```bash
uv run distributions/workbuddy/mica-skill/build.py
```

产物为 `dist/mica-wechat-publisher-workbuddy-skill-v<version>.zip`。脚本把 `assets/` 映射到 `templates/`，检查资源引用和包大小，并在解压后测试预检与上传脚本。校验通过后只清理旧版独立技能 ZIP。[连接器](../mica/) 单独打包。

## GitHub Actions

向 `main` 推送共享技能、本目录或对应工作流的变更时，[Build WorkBuddy Mica Skill](https://github.com/esyion/skills/actions/workflows/workbuddy-mica-skill.yml) 自动打包。也可点击 **Run workflow** 手动构建。下载 `mica-workbuddy-skill` 构建产物，解开外层归档后，内层 ZIP 可用于 WorkBuddy 提审。

需要发布 GitHub Release 时，先更新并提交 `skills/mica-gzh/SKILL.md` 的 `metadata.version`，再推送匹配的 `workbuddy-mica-skill-v<version>` 标签。标签与包版本不一致时会拒绝发布。

工作流仅负责 GitHub 构建和发版。更新 WorkBuddy 时，在[技能管理](https://open.workbuddy.cn/skill/all)选择已有的「米卡公众号助手」上传新版本。
