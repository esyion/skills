# 米卡 MCP 工具参考

端点 `https://mica-api.krmeow.com/mcp`，Streamable HTTP，请求头 `Authorization: Bearer <API key>`。所有工具的 `account` 参数都是公众号名称（米卡控制台登记时起的名字），留空用默认公众号；只能操作自己名下的公众号。

## create_image_upload

签发一次性图片直传地址。图片字节走 HTTP 直传，不进工具参数。

| 参数 | 必填 | 说明 |
|---|---|---|
| `purpose` | 是 | `cover` 封面（直传后返回 `media_id`，给 add_draft 的 `thumb_media_id`）；`article_image` 正文图（返回 mmbiz URL，写回正文） |
| `account` | 否 | 公众号名称，留空默认 |

返回 `upload_url`：10 分钟有效、只能用一次。用 `scripts/upload_image.py <upload_url> <文件>` 或 `curl -F media=@文件 <upload_url>` 直传，响应 JSON 即结果。过期或已用过就重新申请，不要原样重试旧地址。

## add_draft

建单篇图文草稿，进草稿箱，不等于发布。

| 参数 | 必填 | 说明 |
|---|---|---|
| `title` | 是 | ≤ 32 字 |
| `thumb_media_id` | 是 | 封面 media_id，来自 create_image_upload(purpose=cover) 直传结果 |
| `content_markdown` | 二选一 | Markdown 正文，米卡侧转行内样式 HTML |
| `content_html` | 二选一 | 微信兼容 HTML（全内联 style），排版段产物 |
| `author` | 否 | ≤ 16 字 |
| `digest` | 否 | 摘要 ≤ 120 字，不填微信截正文前 54 字 |
| `content_source_url` | 否 | 「阅读原文」链接 ≤ 1KB |
| `need_open_comment` | 否 | 是否打开留言 |
| `only_fans_can_comment` | 否 | 仅粉丝可留言（需同时打开留言） |
| `idempotency_key` | 否 | 幂等键：同公众号 10 分钟内同键只建一篇、返回同一篇；不传按标题正文自动去重 |
| `account` | 否 | 公众号名称，留空默认 |

正文 < 2 万字符且 < 1MB。正文图片必须是 mmbiz URL，外链图片会被微信过滤。返回草稿 `media_id`，记下来给用户确认和后续发布用。

## update_draft

原地覆盖修改一篇已有草稿，改稿用这个，不要新建。参数同 add_draft 外加 `media_id`（必填）和 `index`（多图文第几篇，第一篇 0，单篇不传）。全量覆盖：没传的可选字段会被清空，最终版要完整重发。

## delete_draft

删除一篇草稿，参数 `media_id`。不可撤销，调用前和用户确认删的是哪一篇；拿不准先 list_drafts 核对。

## list_drafts

列草稿箱：`offset`（默认 0）、`count`（默认 20，最多 20）、`include_content`（默认不返回正文）。返回 `total_count` 与 `item` 数组（media_id、标题、更新时间等）。

## get_draft

按 `media_id` 取草稿完整内容（news_item 数组）。改稿前回查、建完自校验用这个。

## list_themes

列出 Markdown 排版主题（id、名称、适合调性、预览链接 https://mica.krmeow.com/themes ）。add_draft/update_draft 传 `theme` 选用：default 简约（默认）、ocean 深蓝（科技/产品）、warm 暖橙（生活/故事）、forest 墨绿（人文/长文）、mono 黑白（观点/极简）。只对 content_markdown 生效；也可写在 Markdown 头部 frontmatter 的 theme 字段里。

## submit_publish

把草稿提交发布。参数：`media_id`（草稿）、`account`（可选）。

仅企业主体认证号可用；个人/未认证号会被微信拒绝，只能停在草稿、去后台手动群发。调用前必须有用户对定稿的明确确认。返回发布任务标识，用 get_publish_status 回查。

## get_publish_status

查发布状态。参数：发布任务标识（submit_publish 返回）、`account`（可选）。发布是异步的，状态可能先是处理中；隔一会儿再查，拿到文章链接报告给用户。不要因为处理中就重复 submit_publish。

## generate_image / get_image_generation

AI 生成配图并自动上传到公众号，异步两步：`generate_image` 提交后立即返回 `generation_id`（生成在后台跑几十秒，不会同步等），再用 `get_image_generation` 传 `generation_id` 约每 10 秒轮询；`status=generating` 继续等，`status=succeeded` 拿结果（正文配图 `url`、封面 `media_id`），`status=failed` 不扣张数、可改提示词或稍后重试。等太久或调用超时先查 `get_image_generation`，不要重复提交同一张图。配图优先级：用户自己的图片第一，用户本地生图工具生成的图第二（都走 `create_image_upload` 直传），都没有时才用本工具生成。

参数：`prompt`（必填，写清主体、场景、风格、色调；不要要求图里出现大段文字）、`purpose`（`article_image` 正文配图，返回 mmbiz URL 写进正文；`cover` 封面图，返回 media_id 做 `thumb_media_id`；留空按正文配图）、`size`（`landscape` 横图 / `square` 方图 / `portrait` 竖图；留空封面横图、正文方图）、`reference_media_id`（可选参考图的永久素材 media_id，先用 `create_image_upload` purpose=cover 直传获得）、`account`（可选）。

每生成一张消耗 1 张 AI 配图：订阅每月送的额度先用，用完扣购买的生图包；生成失败不扣。结果不满意要重生时先改提示词，不要原样重试浪费张数。提交和轮询返回里都带剩余额度，告诉用户还剩几张。额度用完会友好报错，引导用户去控制台买生图包或升级订阅。

## upload_material / get_material

语音（`voice`，≤ 2MB，`mp3/wma/wav/amr`）、视频（`video`，≤ 10MB，`mp4`）等永久素材的上传与查询，图文发布流程一般用不到。图片不要走这里，走 `create_image_upload` 直传。

- `upload_material`：**已改为一次性预签名直传（不再接受 base64）**。参数：`type`（`voice` / `video`）、`account`（可选）、`title` 和 `introduction`（`video` 必填）。返回 `upload_url`（10 分钟有效、只能用一次），再用 `curl -s -X POST <upload_url> -F media=@<本地文件路径>` 直传，响应 JSON 里含 `media_id`。
- `get_material`：按永久素材 `media_id` 读取素材信息或内容。

## 报错长什么样

报错是给人看的中文提示，不带错误码，可能带 `request_id`。按提示文案判断类别（校验/权限/网络），处理方式见 SKILL.md 失败分类表。常见文案与排查见 [troubleshooting.md](troubleshooting.md)。
