# 米卡 Mica · Codex 插件

一个插件同时提供 [米卡公众号 Skill](../../../skills/mica-gzh/) 和远程 MCP 服务。写作和本地检查可直接使用。上传素材、管理草稿或发布前，请在[米卡](https://mica.krmeow.com)绑定公众号并完成 OAuth 授权。无需把任何密钥写入插件。

## 安装

从 [GitHub Actions](https://github.com/esyion/skills/actions/workflows/codex-mica.yml) 下载 `mica-codex-plugin` 构建产物，解开外层归档。若客户端提供「上传插件压缩包」，选择内层 `mica-codex-plugin-v<version>.zip`。从 GitHub Release 下载时直接使用插件 ZIP。

也可以从源码安装。在仓库根目录运行以下命令，需要 Git、uv 和支持插件的 Codex CLI。

```bash
uv run distributions/codex/mica/build.py
codex plugin marketplace add "$PWD/dist/codex"
codex plugin add mica@esyion-skills
codex mcp login mica --scopes mcp
```

本地市场引用 `dist/codex`，使用期间请保留该目录。插件已声明服务器 `mica`，无需额外运行 `codex mcp add`。如果之前配置过同名服务，请先确认实际生效的配置。浏览器登录授权只需在自己的设备上完成。

## 验证连接

运行 `codex mcp list` 确认米卡已启用，再新开一个 Codex 会话发送以下消息。

> 调用米卡的 list_themes，列出排版主题和预览链接。只读取，不创建草稿或生成图片。

正常情况下会看到简约、深蓝、暖橙、墨绿和黑白等主题。若出现未授权提示，请检查登录状态。远程插件和本地 CLI 可能使用不同的 OAuth 回调，远程注册失败时请在米卡管理端核对实际回调域名。测试结束后可用 `codex mcp logout mica` 移除本机登录凭据。

## 构建与发版

- `plugin.json` 定义独立的插件版本，`mcp.json` 声明米卡的 HTTPS 服务、OAuth 动态注册和 `mcp` 权限。
- `build.py` 从共享 Skill 读取 Git 已跟踪的资源，只为打包副本替换接入和授权排查说明。打包后从 ZIP 解压出本地市场中的插件。
- 相关 PR、合入 `main` 和手动运行会构建 ZIP，在隔离的 Codex 配置下验证安装、MCP 地址和预检脚本。CI 不使用米卡账号。真实授权和只读调用按上文单独验证。
- 更新插件版本并推送匹配的 `codex-mica-v<version>` 标签后，工作流创建附带 ZIP 的 GitHub Release。公开上架 OpenAI 插件目录需要[另行提交审核](https://developers.openai.com/plugins/deploy/submission)。
