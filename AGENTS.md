# Skill 分发规范

- 新增 Skill 时，沿用 `skills/<name>/` 目录结构，只放 `SKILL.md` 和使用该技能所需的文件，并同步更新 `.claude-plugin/marketplace.json`。
- 所有测试都在仓库外的独立临时目录中运行。将待测 Skill 复制到临时目录，在那里安装依赖并生成测试文件、构建产物和日志。无论成功、失败或中断，都要清理本次创建的临时目录。
- 禁止在本仓库中添加 `tests/`、`workflows/`、`.github/workflows/`、测试文件或 CI 配置。
- `README.md` 和 `README.zh-CN.md` 只同步必要条目，如技能列表、已有的安装命令列表和目录树。不要添加单个技能的使用教程、配置说明、测试步骤或发布记录。
