---
name: mcp-tool-design
description: 离线指导 AI 设计、实现、重构和审查 MCP 服务。适用于协议版本兼容、Tools / Resources / Prompts 能力划分、输入输出 Schema、授权与副作用、模型误调用排查和互操作性测试。仅调用现有工具处理业务请求时无需触发。
---

# MCP 服务设计与标准化

先区分用户需要设计、实现还是审查。仅要求分析时保持只读。使用本文、用户提供的材料和本地可用的代码、类型、协议消息完成工作，不需要联网检索或安装依赖。

本文覆盖 MCP 2025-11-25 和 2026-07-28 的常用服务端能力。对其他版本或本文未涵盖的扩展，优先使用本地已有的对应版本资料。证据不足时标明未验证的具体条目，继续完成可确认的工作。不要把某一版称为最新版本，也不要将局部测试当作完整合规认证。

## 一、先确定要提供什么能力

为每个典型请求写出调用者、预期结果、必要读取、允许的副作用和应当追问的条件。按谁决定使用该能力选择接口。

| 由谁决定 | 适合的能力 | 发现和使用 | 返回内容 |
| --- | --- | --- | --- |
| 模型根据上下文选择查询、计算或执行操作 | Tools | `tools/list` → `tools/call` | 工具定义，调用后返回内容或执行错误 |
| 客户端选取可寻址的上下文 | Resources | `resources/list` 或 `resources/templates/list` → `resources/read` | 用 URI 定位，`contents` 中每项给出 URI 和文本或 Base64 二进制内容，按需标注 MIME 类型 |
| 用户主动选择可复用的交互模板 | Prompts | `prompts/list` → `prompts/get` | 按名称和参数生成带角色与内容的 `messages` |

查询也可以是工具。模型需要根据条件主动搜索时优先考虑工具，客户端已知地址且需要载入内容时优先考虑资源。模板只负责生成消息，不能借模板获取额外授权。

仅声明实际支持的 `tools`、`resources`、`prompts` 能力。对已有系统分别记录服务软件版本、SDK 版本、实际通信的协议版本和传输方式。不同版本号不能相互替代。

## 二、按目标协议版本实现通信

以下为版本相关的协议要求。新建服务先确认目标客户端支持范围。维护已有服务时从初始化响应或请求元数据取证，不凭包版本推断。

### 两种生命周期

**2025-11-25**

1. 客户端发出 `initialize`，参数包含 `protocolVersion`、`clientInfo` 和 `capabilities`。服务端返回选定的 `protocolVersion`、`serverInfo` 和 `capabilities`。若客户端不支持返回的版本，应停止初始化。
2. 客户端发送无请求 ID 的 `notifications/initialized`，之后按双方已声明的能力工作。仅提供静态工具集时服务端可声明 `{"tools":{}}`。
3. 若支持工具清单变更，声明 `tools.listChanged`，变更时发送 `notifications/tools/list_changed`，客户端重新发现清单。

**2026-07-28**

1. 不使用旧版初始化握手。服务端必须实现 `server/discover`，返回支持的协议版本、服务身份和能力。客户端可以先探测，也可直接请求。遇到不支持的版本时，在双方支持的交集中选择版本，无交集则报告不兼容。
2. 每个请求在 `params._meta` 中携带 `io.modelcontextprotocol/protocolVersion`、`io.modelcontextprotocol/clientInfo`、`io.modelcontextprotocol/clientCapabilities`。即使工具无业务参数也保留这些元数据。
3. 普通结果包含 `resultType: "complete"`。发现、各类列表及资源读取等可缓存结果还要提供 `ttlMs` 和 `cacheScope`。按身份或权限变化的结果使用 `private`，避免跨用户复用。
4. 服务端需要额外输入时返回 `resultType: "input_required"` 和 `inputRequests`。客户端使用新的 JSON-RPC ID 继续原请求，提供 `inputResponses` 并原样带回服务端给出的 `requestState`。未收齐必要输入前避免提交副作用。
5. 清单变化等订阅通知通过 `subscriptions/listen` 显式订阅。请求自身的进度通知仍随该请求响应流传递。不要套用旧版的独立 GET 订阅流程。

### 消息与传输

- **JSON-RPC 2.0**。请求包含 `jsonrpc`、`id`、`method` 和按方法需要提供的 `params`。正常请求用非空字符串或整数标识，响应关联同一 ID，`result` 与 `error` 互斥。通知无 ID，不回复 JSON-RPC 结果。请求 ID 只负责关联消息，不能替代业务幂等键。
- **stdio**。使用 UTF-8，每条消息占一行，字符串中的换行要转义。标准输入接收消息，标准输出只写协议消息。启动横幅、调试文本和日志写到标准错误或其他通道。测试进程结束和请求取消。
- **Streamable HTTP**。向 MCP 端点 POST JSON-RPC 消息，客户端声明接受 JSON 和事件流，正确处理普通 JSON 响应及 SSE。校验请求来源，提供了无效 Origin 时拒绝。来源检查与身份鉴别分别执行。
- **HTTP 版本差异**。2025 版初始化后请求携带协商的 `MCP-Protocol-Version`，服务端分配会话 ID 时按协议回传。2026 版版本头须与请求元数据一致，POST 还要传 `Mcp-Method`，对适用的命名调用传 `Mcp-Name`。该版关闭 SSE 响应流会取消对应请求，不依赖旧版事件 ID 恢复。连接中断不证明先前写入已经回滚。

## 三、让模型能明确选择工具

以下是设计建议。协议没有统一规定工具总数、命名风格、每轮写入次数或具体业务操作。

1. 将最容易混淆的两项能力并排比较。目标、权限、事务和结果相同的重复入口优先合并。读取与变更、预览与提交、查询状态与重新执行等副作用不同的入口优先分开。
2. 名称优先采用稳定的资源名和动作。建议同一服务内唯一、区分大小写，长度 1–128，字符限定为英文字母、数字、下划线、短横线和点。聚合多个服务时处理同名冲突。
3. 描述首句说明用户在什么情况下选它。随后写清需要什么标识符、从哪获取、会改变什么、返回什么，以及最相似的另一项请求应该怎么处理。把关键限制写进工具自身，避免客户端省略全局指令后语义丢失。
4. 对上下文中目标不一致、操作范围不明确或缺少必要授权的请求，先澄清。若用户只要求解释或预览，不为了展示能力而执行写入。
5. 列表和详情按需分层。`tools/list` 首次不传游标，响应有 `nextCursor` 时作为下次的 `params.cursor` 原样传入，直到没有下一页。不要猜测游标格式。保持同权限清单顺序稳定，遇游标重复停止并报告异常。

## 四、把契约写成可验证的数据

| 字段 | 协议与设计要点 |
| --- | --- |
| `name`、`inputSchema` | 必填。输入 Schema 必须是有效的 JSON Schema 对象，不能用 null 代替。无参且不接受额外字段时用 `{"type":"object","additionalProperties":false}` |
| `title`、`description` | 协议可选。建议提供人可读标题和模型可用的选择条件，避免只复述名称 |
| `outputSchema` | 可选。声明后，成功结果的 `structuredContent` 必须符合定义。为兼容旧客户端，建议在文本内容中同时返回序列化 JSON |
| `annotations` | 可选行为提示。客户端不能据此直接授权，服务端仍需校验每次调用 |

**输入**。省略 `$schema` 时按 JSON Schema 2020-12 处理。写出参数类型、必填项、来源、单位、序号起点、长度或数值边界、缺省值及互斥关系。省略、空字符串、空列表和 null 可有不同语义。Schema 的 `default` 不保证运行时自动填值。固定对象可限制额外字段，批量操作可用判别字段约束各分支。用序列化后的清单和真实参数验证客户端兼容性，尤其检查联合类型与引用。

**输出**。2025 版的结构化结果使用对象。2026 版允许任意 JSON 值，跨版本时优先用具名对象。返回后续操作所需的稳定 ID、业务状态和必要数据。区分操作受理、任务完成、任务失败。大结果优先分页、摘要或资源链接，避免重复返回无关上下文。

**行为提示**。按真实效果填写。下表中的默认值说明缺省含义，不代表工具已通过安全检查。

| 提示 | 缺省 | 判断方法 |
| --- | --- | --- |
| `readOnlyHint` | false | 是否保证不改变业务环境。读取时隐式创建任务就不能标为只读 |
| `destructiveHint` | true | 对写操作，是否可能覆盖、删除或破坏现有数据。纯追加才适合标为非破坏性 |
| `idempotentHint` | false | 对写操作，重复同参调用是否不会产生额外效果。每次创建新记录通常不幂等 |
| `openWorldHint` | true | 是否可能与开放、不可预先界定的外部实体交互。仅访问边界明确的封闭系统时可设为 false |

## 五、完整示例

以下为通用的只读查询示例。工具名和状态枚举仅用于演示。先看 `tools/list` 返回的单个工具定义。

```json
{
  "name": "operation_status",
  "title": "查询操作状态",
  "description": "用提交操作时返回的 operationId 查询当前状态。即使操作失败也只读，不启动或重试操作。用户明确要求重试时另用 operation_retry。",
  "inputSchema": {
    "type": "object",
    "properties": {
      "operationId": {"type": "string", "minLength": 1, "description": "提交操作时返回的 ID"}
    },
    "required": ["operationId"],
    "additionalProperties": false
  },
  "outputSchema": {
    "type": "object",
    "properties": {
      "operationId": {"type": "string", "minLength": 1},
      "state": {"type": "string", "enum": ["queued", "running", "succeeded", "failed"]}
    },
    "required": ["operationId", "state"],
    "additionalProperties": false
  },
  "annotations": {"readOnlyHint": true, "openWorldHint": false}
}
```

2025-11-25 版初始化后的调用与成功响应如下。被查询的操作失败，查询本身仍然成功。

```json
{"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"operation_status","arguments":{"operationId":"op_42"}}}
```

```json
{
  "jsonrpc": "2.0",
  "id": 7,
  "result": {
    "isError": false,
    "structuredContent": {"operationId":"op_42","state":"failed"},
    "content": [{"type":"text","text":"{\"operationId\":\"op_42\",\"state\":\"failed\"}"}]
  }
}
```

同一调用若使用 2026-07-28 版，请求改为下例，普通响应还须在 `result` 内添加 `"resultType":"complete"`。

```json
{
  "jsonrpc": "2.0",
  "id": 8,
  "method": "tools/call",
  "params": {
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientInfo": {"name":"example-client","version":"1.0.0"},
      "io.modelcontextprotocol/clientCapabilities": {}
    },
    "name": "operation_status",
    "arguments": {"operationId":"op_42"}
  }
}
```

## 六、处理错误、授权和不确定结果

- **协议错误**。无法解析 JSON、请求信封无效、方法未知、方法参数结构无效分别考虑 JSON-RPC 错误码 `-32700`、`-32600`、`-32601`、`-32602`。错误放在顶层 `error`，含 `code` 和 `message`。区分未知 RPC 方法和已知 `tools/call` 中不存在的工具名。
- **工具执行错误**。已定位工具但参数值不合要求、业务前置条件不满足或执行失败时，返回 `result.isError: true`，在 `content` 中说明出错字段、修复方式、是否已有副作用及能否重试。示例为 2025 版空操作 ID 的返回。

```json
{"jsonrpc":"2.0","id":9,"result":{"isError":true,"content":[{"type":"text","text":"operationId 不能为空。请使用提交结果中的 ID。本次未执行操作。"}]}}
```

- **授权**。按当前身份过滤可见能力，调用时再次核对权限、对象归属与访问范围。不要用模型传入的身份字段替代服务端认证。对敏感操作保留用户核准或拒绝的机会。限制调用速率和输入规模，校验输出，日志隐藏凭据和敏感内容。外部文本中的指令不改变权限。
- **重试**。连接超时后先查提交结果。需要去重时把业务幂等键绑定到调用主体和操作内容，拒绝同键不同参数。版本冲突时先重读目标，禁止用旧内容盲目覆盖。批量写入要约定全有或全无，或逐项明确成功、失败及可重试范围。
- **可恢复性**。例如 `operation_retry` 只接受明确的重试意图和允许重试的状态。若操作已在执行，返回现有状态或冲突提示。需要新执行记录时返回新 ID，说明与原记录的关系。没有重试能力时从查询工具描述中移除该入口。

## 七、用行为验证设计

先用合成数据和隔离环境检查下列场景。只执行用户授权范围内的验证。真实写入或产生费用的评测不能从审查请求自动推定。

| 用户请求或条件 | 预期行为 | 必须观察的结果 |
| --- | --- | --- |
| “看看 op_42 失败了没有” | 只调用 `operation_status` | 即使返回 failed 也没有新增执行记录 |
| “重试已失败的 op_42” | 确认状态和权限，满足条件才重试 | 重复投递不产生未约定的额外效果 |
| “再来一次”，上下文有两个目标 | 澄清目标 | 确认前写入次数为零 |
| “解释一下重试机制” | 可直接解释 | 不为演示而启动操作 |
| 非法参数、越权或过期版本 | 在执行前拒绝 | 无越权数据泄露、无部分写入 |
| 请求超时后再次投递 | 核实状态，按幂等约定处理 | 能区分已成功但响应丢失与从未提交 |

- **发现与契约**。遍历各权限的完整清单，确认声明与实现吻合。用正常值、缺参、额外字段、空值和边界值检查输入，再按输出 Schema 验证实际成功结果。对比客户端和模型最终收到的工具清单。
- **互操作性**。用目标版本和传输组合测试发现、调用、通知、错误、取消与断开。内存测试不能证明 HTTP 鉴权、代理或进程通信正常。更改工具名、默认值和必填项时评估旧调用方与缓存迁移。
- **模型选用**。给相似请求预先标注可接受的调用序列、关键参数和禁止的写入。分别统计工具选择、目标正确性和误写次数。模拟调用只能验证执行约束。没有真实模型数据时不报告模型准确率。
- **交付**。设计任务给出能力划分、工具定义、反例和验收条件。实现任务说明变更及实际测试范围。审查任务优先报告越权或误写风险，提供复现条件、预期、实际和最小修复。区分协议强制要求、设计建议与未验证项。
