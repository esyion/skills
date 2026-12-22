# 常见问题排查

报错是中文提示、不带错误码。先按文案对号入座，报告时附 `request_id`（如果有）。

## 接入阶段

- **看不到工具**：MCP 没配好。核对地址 `https://mica-api.krmeow.com/mcp`、传输方式 Streamable HTTP、请求头 `Authorization: Bearer <API key>`；改完重启客户端。
- **401 / 未授权类提示**：API key 不对或已被吊销。去米卡控制台「API Key 管理」确认，必要时新建一把并更新客户端配置。不要让用户把 key 发到对话里核对。
- **还没有可用的默认公众号**：控制台里没登记公众号，或登记了但没设默认。去「公众号管理」登记并设默认，或在工具 `account` 参数里写公众号名称。

## 登记公众号

- **凭证校验失败**：AppID/AppSecret 填错，或米卡服务器 IP 没进公众号后台的 API IP 白名单。按控制台提示把 IP 加进白名单再试；AppSecret 在公众号后台重置后，控制台里也要同步更新。
- **公众号名称对不上**：`account` 参数填的是控制台登记时起的名字，不是公众号的微信名称。拿不准就留空用默认，或问用户登记名。

## 传图

- **直传地址过期/已使用**：upload_url 10 分钟有效、只能用一次。重新调用 create_image_upload 申请新地址，不要重试旧地址。
- **正文图片发出去不见了**：正文里混了外链图片，微信会过滤。所有图片先 create_image_upload(purpose=article_image) 直传，换成 mmbiz URL 再组装正文。
- **封面不显示/被裁**：封面用横版图，走 purpose=cover；不要拿正文图凑 thumb_media_id。

## 建草稿

- **标题/摘要/作者超长**：标题 ≤ 32 字、摘要 ≤ 120 字、作者 ≤ 16 字。先跑 `scripts/check_draft.py` 预检再调 add_draft。
- **正文超限**：< 2 万字符且 < 1MB。超长拆系列，不要硬塞；HTML 模式先跑 `scripts/check_html.py`。
- **建了两篇一样的草稿**：没带 idempotency_key 且两次内容有细微差别，去重没命中。以后固定带幂等键（如 slug 加日期）；多余的那篇用 list_drafts 核对 media_id 后 delete_draft 删掉（先和用户确认）。改稿一律 update_draft 原地覆盖，不要新建。
- **连接断开不知道建没建**：带同一个 idempotency_key 重试，10 分钟内只建一篇。

## 发布

- **提交发布被拒绝（权限类）**：个人/未认证号不能用接口发布，只能停在草稿、后台手动群发。不要重试。
- **状态一直处理中**：发布是异步的，隔一会儿用 get_publish_status 再查，不要重复 submit_publish。
- **发布了但想改**：已发布文章改不了正文。只能删掉重发或发更正，动手前先跟用户确认。
