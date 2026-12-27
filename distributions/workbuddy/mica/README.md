# WorkBuddy Connector 分发包（米卡 / Mica）

本目录只存放 WorkBuddy Connector 专属的外壳文件；Skill 正文统一在仓库的 [`skills/mica-gzh`](../../../skills/mica-gzh/) 维护（唯一真源）。

## 文件说明

- `connector-meta.json`：市场元信息（`auth_mode: "server-side"`，`server_auth.auth_type: "mcp_oauth"`，`minWorkbuddyVersion: "4.24.0"`）
- `mcp.json`：连接 `https://mica-api.krmeow.com/mcp`（Streamable HTTP，云端 OAuth 自动注入 Token）
- `icon.svg`：米卡产品图标
- `build.sh`：一键合并 `skills/mica-gzh` 并打成可提交审核的 zip 包

## 打包命令

```bash
./distributions/workbuddy/mica/build.sh
```

产物输出至 `dist/mica-workbuddy-connector-v<version>.zip`（`dist/` 已加入 `.gitignore`）。

## 提交前自查

1. 确认米卡服务端 OAuth 2.1 发现与授权端点已公网可达（`/.well-known/oauth-*` 与 `/oauth/*`）。
2. 在 WorkBuddy 客户端里实测一次完整链路：浏览器登录授权 → `create_image_upload` 直传图片 → `add_draft`。
3. 确认没有任何真实 API Key 或 Token 写进包内文件。
