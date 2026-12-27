# WorkBuddy Connector 分发包（米卡 / Mica）

本目录只存放 WorkBuddy Connector 专属的外壳文件；Skill 正文统一在仓库的 [`skills/mica-gzh`](../../../skills/mica-gzh/) 维护（唯一真源）。

## 文件说明

- `connector-meta.json`：市场元信息（`auth_mode: "token"`，`minWorkbuddyVersion: "4.24.0"`）
- `mcp.json`：连接 `https://mica-api.krmeow.com/mcp`（Streamable HTTP + `Bearer ${MICA_API_KEY}`）
- `token-schema.json`：用户自填 API Key 表单定义
- `icon.svg`：米卡产品图标（取自 Mica 仓库 `web/src/app/icon.svg`）
- `build.sh`：一键合并 `skills/mica-gzh` 并打成可提交审核的 zip 包

## 打包命令

```bash
./distributions/workbuddy/mica/build.sh
```

产物输出至 `dist/mica-workbuddy-connector-v<version>.zip`（`dist/` 已加入 `.gitignore`）。

## 提交前自查

1. 修改内容后递增 `connector-meta.json` 与 `skills/mica-gzh/SKILL.md` 的 `version`。
2. 在 WorkBuddy 客户端里实测一次完整链路：填入 API Key 连接成功 → `create_image_upload` 直传图片（确认终端可 `curl` 访问预签名地址）→ `add_draft`。
3. 确认没有任何真实 API Key 或 Token 写进包内文件。
