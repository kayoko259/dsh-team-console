# 架构说明

本文描述 0.5.0 的实际实现，早期版本的演进见第 9 节。项目是纯 ESM、零运行时第三方依赖的 DSH 插件，分为宿主端编排器和浏览器端视图；仓库内的 [`package.json`](../package.json) 是清单事实来源，[`lib/orchestrator.js`](../lib/orchestrator.js) 是编排行为的事实来源。

## 1. 入口与组成

| 部分 | 位置 | 说明 |
| --- | --- | --- |
| 宿主入口 | [`lib/index.js`](../lib/index.js) | 导出 `name = 'dsh-team-console'`、`inject = ['systemPrompt', 'tools', 'agents', 'subagents']`。`apply(ctx, config)` 创建 `TeamOrchestrator`，调用 `install()` 并返回该实例。 |
| 编排核心 | [`lib/orchestrator.js`](../lib/orchestrator.js) | 维护队伍、动态提示策略、模型工具、子代理生命周期和同源 JSON 路由。 |
| 浏览器入口 | [`lib/client.js`](../lib/client.js) | 通过 `window.__ModuleLoader__.load` 注册模块，返回带 `inject: ['slots']` 的客户端插件，提供顶部「团队」视图。 |
| 安装清单 | [`package.json`](../package.json)、[`cordis.patch.yml`](../cordis.patch.yml) | `exports["."]` 指向宿主入口，`exports["./client"]` 指向浏览器入口；`dsh.bundle.patch` 引入 Cordis 插入补丁；`dsh.client` 声明 Web 平台和需要注入的客户端模块。 |
| 回归 | [`test/orchestrator.test.js`](../test/orchestrator.test.js)、[`test/continuity.test.js`](../test/continuity.test.js)、[`test/ui-contract.test.js`](../test/ui-contract.test.js)、[`test/client-request.test.js`](../test/client-request.test.js) | 覆盖编排行为、长期连续性、清单/UI 契约和客户端请求。 |

`dsh.client.inject` 声明的是浏览器模块依赖：`@deepseek-ai/dsh-api-remotes`、`@deepseek-ai/dsh-client-connection`、`@deepseek-ai/dsh-client-ui-conversation`。客户端只注册 `conversation.view`，不注册右侧栏。

## 2. 宿主端服务与配置

`apply(ctx, config)` 的 `config` 可传 `defaultSeats` 与 `maxSeats`。构造器按以下顺序读取：`options` 字段、环境变量 `DSH_TEAM_DEFAULT_SEATS` / `DSH_TEAM_MAX_SEATS`、默认值。

- 默认总席位 `DEFAULT_SEATS = 2`，默认最大席位 `DEFAULT_MAX_SEATS = 8`，最少 `MIN_SEATS = 1`。
- `maxSeats` 最终限制在 `2..32`；`defaultSeats` 最终限制在 `1..maxSeats`。非法或非正整数回退到默认值。
- 席位是**总席位**，包含固定的主智能体；因此 1 席是单代理模式，`N` 席最多有 `N - 1` 个队友。

`install()` 通过 Cordis 注入的宿主服务接线：

| 服务/事件 | 注册内容 | 作用 |
| --- | --- | --- |
| `ctx.systemPrompt.context(...)` | `name: 'team-console:policy'`、`order: 230`、`required: true`、`interpolate: false`，动态 `text: assemble => promptContext(assemble)` | 按当前会话注入主代理或队友协议；提示文本动态反映模式、席位、任务和错误。 |
| `ctx.tools.register(...)` | `team_dispatch`、`team_wait` | 注册主代理的委派与收取工具及 JSON 参数结构。 |
| `ctx.on(...)` | `agent/pre-step`、`agent/turn-stopping`、`agent/status`、`subagent/end` | 记录任务、协调守护、跟踪主代理/队友状态和接收队友结束事件。 |
| `ctx.inject(['connection'], child => ...)` | 在子上下文中调用 `child.connection.fetch.register(...)` | 注册两个同源路由，并用 `child.effect(...)` 绑定释放。 |
| `ctx.effect(...)` | 安装清理函数 | 标记 `disposed`、中止内部 `AbortController`、拒绝等待中的入职、释放队友 activation、清空队伍索引。 |

编排器通过注入对象读取或操作真实宿主能力，包括 `ctx.agents.get(id)`、`ctx.subagents.startActivation(...)` / `sendMessage(...)` / `interrupt(...)`，以及主代理的 `steer(...)`、`followup(...)` 和队友的 `whenIdle()` / `session.snapshotEvents()`。除这些服务外，核心只使用 Node 内置模块。

### 动态提示策略

- 会话是已登记队友时返回队友协议：只完成收件箱中的本次委派，不再创建或委派队友，不调用团队工具，最终消息就是自包含、可核验的交接包。
- 根会话是主代理时返回主代理策略：1 席为单代理模式；多席且任务已结算为收尾阶段；其余为「按需启用」的协作协议。`leadPolicy` 会把全局 `AGENTS.md` 的规则写入动态提示：默认由主代理直接完成，只有用户明确要求启用多 Agent，或同时满足独立工作流、并行收益门槛（至少 3 个生产文件、跨至少 2 个模块且有独立验证面，或预计单代理超过 30 次调用且委派显著提速）与成本收益判断时才可委派；问答、解释、看图/数据分析、方案设计、配置调整、单文件修改、小脚本、单模块修复及仅因任务重要/复杂/耗时长都不启用，“需要独立验收”本身也不是理由。未明确人数时最多使用 2 个真实队友，只有明确要求“1+7”等更高人数时才扩大；主代理先做必要基线，再分配互不重叠的文件范围，并亲自核验、整合和测试。
- `team_dispatch` 的工具说明同样强调“先按全局规则判断、按需使用”，UI 的欢迎语、主代理说明和空闲队友文案也表达“默认独立完成、符合条件才拆分”，避免控制台容量暗示每次都要委派。
- 提示策略用于引导模型协作，不是强制沙箱；真正的工具权限检查在 `team_dispatch` / `team_wait` 的 `requireLead()` 中。

## 3. 主代理、队友与席位状态

队伍按主代理会话 id 存放在 `teams` 与 `memberIndex` 中。`isRoot(agent)` 拒绝 `session.header.origin === 'subagent'` 或存在 `parentSession` 的代理；只有根智能体会成为 lead。主代理 id 永远不进入 `memberIndex`，因此同一会话的提示和工具身份不会误落到队友路径。

每个队伍记录目标席位数 `desiredSeats`、队友列表 `members`、委派列表 `jobs`、事件 `events`、当前任务 `task`、主代理状态和递增的 `rev`。对外状态中的 `revision` 来自 `rev`。

| 对象/状态 | 含义 |
| --- | --- |
| `lead` | 主智能体，状态取 `ctx.agents.get(leadId)?.status`，回退到缓存的 `leadStatus` / `idle`；快照固定 `locked: true`。它不计入 `members`，也不会被缩编移除。 |
| `warming` | 已占位、正在完成入职握手的队友，拥有临时 id；不能接单，但计入 `pendingHires`。 |
| `idle` | 已就位、可接单的队友；一个队友同一时间最多有一个 `currentJob`。 |
| `working` | 正在执行一个委派；仍计入在岗席位。 |
| `error` | 入职或运行异常后留在列表中的异常状态，不参与自动选人。 |
| `terminating` / removed | 已从成员列表移除并释放，只用于收尾清理。 |

快照计算 `actualSeats = 1 + status 为 idle/working 的队友数`，`pendingHires` 为 `warming` 数，`mode` 为 `desiredSeats > 1 ? 'team' : 'solo'`。队友 `liveStatus` 来自宿主 `agent/status` 事件，与编排状态 `status` 分开暴露。

### 席位调整规则

- `setSeats(leadId, seats)` 要求 lead 是在线根代理，`seats` 是 `1..maxSeats` 的整数；否则返回 `{ ok: false, error }`。
- 扩容时先更新 `desiredSeats`，再 `ensureWorkforce(team, true)` 补足 `desiredSeats - 1` 个队友。`ensureWorkforce` 同一时刻只运行一个补员循环，并用 `pendingHires` 防止重复超配；失败后有 4 秒节流，强制调用可绕过。
- 缩编时调用 `rebalanceMembers`：只要队友数超过目标就移除成员。候选优先是当前不在 `working` 的队友；若都在忙，则从全体队友中选。每次从候选池末尾移除，因此通常先移除较新的队友，尽量保留在主智能体之外继续工作的队友。
- 缩编不会移除主智能体。被移除的忙碌队友，其 `running` 委派转为 `cancelled`、记录取消原因并标记尚未收取；入职等待会被拒绝，activation 被释放，或对既有子会话调用 `interrupt`。

### 入职与补员

`spawnMember(team)` 选择下一个显示名（`MATE_NAMES`）、生成 `tc-...` 代理名和 `pending-...` 临时 id，先放入 `warming` 占位，再调用：

```js
ctx.subagents.startActivation({
  provider: 'spawn',
  label: `团队 · ${display}`,
  name,
  parent: lead,
  prompt: [{ type: 'text', text: '...入职握手...' }],
  signal: this.abort.signal,
  delivery: 'caller',
})
```

握手只要求新队友回复一句“已就位，等待主代理分派”，不立即执行任务。拿到 `activation.childId` 后写入 `member.id` 和 `memberIndex`。`activation.result` 以 `stopReason === 'completed'` 结束时，`warming` 转为 `idle` 并解除等待、记录“已就位”事件；其他结果或异常转为 `error` 并写入 `lastError`。席位缩减或插件卸载会释放已不属于队伍的 activation。

## 4. 同源路由与状态快照

路由只在宿主提供 `connection` 服务时注册，全部经同源 `connection.fetch.register` 暴露，请求体按 `buffered` 读取，响应使用 JSON 且带 `cache-control: no-store`。插件不另行实现鉴权，信任边界见 [`SECURITY.md`](../SECURITY.md)。

| 路由 | 方法与输入 | 成功响应 |
| --- | --- | --- |
| `/api/dsh-team-console/state` | `GET`，查询参数 `sessionId` | `{ ok: true, state }` |
| `/api/dsh-team-console/state` | `POST`，JSON `{ sessionId }` | `{ ok: true, state }` |
| `/api/dsh-team-console/seats` | `POST`，JSON `{ sessionId, seats }` | `{ ok: true, state }`；由 `setSeats` 返回 |

错误统一为 `{ ok: false, error }`：JSON 请求体不是对象时为 400；`setSeats` 业务拒绝为 400；未处理异常为 500。`state` 路由对给定 `sessionId` 读取已有队伍；若对应的是根代理则按需创建队伍并在目标席位数大于 1 时触发补员。

`snapshot(sessionId)` 在无法连接时返回 `{ available: false, sessionId, reason, minSeats, maxSeats }`；可用时返回：

- 元信息：`available: true`、`revision`、`serverNow`、`sessionId`、`minSeats`、`maxSeats`、`desiredSeats`、`actualSeats`、`pendingHires`、`mode`、`lastError`。
- `lead`：`id`、`display`、`name`、`status`、`locked`。
- `members[]`：`id`（未见 childId 时是临时 id）、`name`、`display`、`status`、`liveStatus`、`currentJobId`、`currentJobTitle`、`completedJobs`、`failedJobs`、`joinedAt`。其中包含入职占位，调用方需区分 `warming` 与可工作席位。
- `task`：`id`、`prompt`、`createdAt`、`finishedAt`、`status`、`stopGuards`，未记录过任务时为 `null`。
- `jobs[]`：最近 40 项、新的在前；字段为 `id`、`taskId`、`current`、`title`、`assignee`、`assigneeName`、`status`、`startedAt`、`finishedAt`、`durationMs`、`result`、`stopReason`、`delivered`。快照中 `result` 截到 6000 字符。
- `events[]`：最近 60 项、新的在前；字段为 `id`、`at`、`kind`、`from`、`to`、`title`、`text`，`text` 截到 4500 字符。事件种类包括 `notice`、`seat`、`delegate`、`result`。

编排器内部保留最近 100 条事件和 80 项委派；快照为读取方缩减窗口和文本长度。`lastError` 也截到 500 字符。

## 5. 任务、委派与交付生命周期

### 任务记录与协调守护

`agent/pre-step` 上，主代理收到 `source.kind === 'user'` 的消息时，`onPreStep` 合并这些消息的文本块并调用 `startTask`：生成 `T<n>`、保存最长 8000 字符的提示、重置为 `active`。`agent/status` 中主代理转 `idle` 时任务标为 `done`；若随后主代理进入 `running` 时当前任务仍有 running 或未收取的委派，任务重新打开。

`agent/turn-stopping` 上的协调守护只作用于多席、`active` 且任务提示长度至少 12、**且本任务已经实际发起过队友委派**的主代理。若 `jobs.length === 0` 直接返回：没有委派是「默认单代理，按需启用」下的合法选择，守护不会 `steer`、不会要求解释为何不用队友，也不增加 `stopGuards`。已有委派时它通过 `agent.steer(...)` 注入来源为 `team-console` 的提醒，并按 `stopGuards` 限次：有新的运行中委派时提醒 `team_wait`；超时后仍有运行中委派则继续提醒等待（至多到守护计数 12）；有尚未收取的终态交付时提醒先收取（至多到 4）。这是对已开工交接的尽力而为纠偏，不冒充硬性阻断。

### `team_dispatch`

工具参数为必填非空字符串 `title`、`instructions`、`context`，可选 `assignee`、`originalTask`。流程：

1. `requireLead(exec)` 拒绝队友和不是在线根主代理的调用者。再检查目标席位大于 1；单代理模式直接报错。
2. 调用 `ensureWorkforce(team, true)` 补齐人数。`assignee` 非空且不是 `auto` 时，按会话 id、代理名或显示名（忽略大小写及显示名开头的 `@`）匹配；省略时优先选 `idle`，否则选 `warming`。找不到、无空闲或状态异常都抛出带当前成员列表的错误。
3. 指定到 `warming` 成员时，等待其握手完成，最长 30 秒，并响应 `exec.signal`。随后再次检查成员仍在队中、没有运行中的 `currentJob`、状态仍为 `idle`。
4. 记录当前最后一条主代理可见的助手消息序号为 `baselineSeq`，创建 `J<n>`：记录所属 `taskId`、截到 160 字符的标题、指派的显示名/代理名/会话 id、`running` 状态、起止时间、`result: null`、`delivered: false`。把该成员设为 `working`，并绑定为 `currentJob`。一个队友同时只接收一个委派，因此并行度受可用队友数限制。
5. 组装发给队友的文本：固定的身份与交付要求、`instructions`、`context`、原始任务。原始任务优先取 `originalTask`，否则取当前 `team.task.prompt`，没有任务记录时给出来源说明。然后调用 `ctx.subagents.sendMessage(agent, member.id, [{ type: 'text', text: prompt }], { signal: exec.signal })`。
6. 发送成功后立即返回“已分派、状态 running”，并写入 `delegate` 事件；**不等待队友完成**。发送失败则把委派标为 `failed`、`delivered: true`、恢复队友为 `idle`、记录错误并抛错。成功分派后启动兜底观察器。

工具说明和提示协议要求主代理在分派后先做自己负责或独立的部分，再调用 `team_wait`，而不是等待 `team_dispatch` 同步返回结果。

### 队友执行与完成

队友由 DSH 的真实子代理会话承载。每次委派是一条独立消息，队友的系统提示来自 `workerPolicy`，其中要求不得再委派、只处理本次范围、需要跨范围时先报告。同一队友的多个委派按先后串行，不并发。

完成的主要通道是宿主 `subagent/end` 事件：`onSubagentEnd` 用 `info.id` 找到队友；若其有 `running` 的 `currentJob`，调用 `finishJob(team, member, job, info)`。兜底观察器 `watchJobFallback` 负责在主要事件未到达时继续观察持久化子代理：它轮询等待其变为 `running`，再调用 `whenIdle()` 并检查会话中是否出现了序号大于 `baselineSeq` 的新助手文本，只有这样才能按完成结算；观察循环达到 30 分钟上限时会生成超时失败结果。两条路径都以 `job.status === 'running'` 防止重复结算。

`finishJob` 的结算规则：

- `stopReason === 'completed'` → `completed`；`aborted` → `cancelled`；其余 → `failed`。
- 结果取 `lastAssistantMessage` 中的文本块；没有文本时写入明确的空交付提示。`result` 最长 16000 字符，`finishedAt` 为当前时间，`delivered` 重置为 `false`。
- 清空队友 `currentJob` 并恢复 `idle`；成功增加 `completedJobs`，其余增加 `failedJobs`；写入 `result` 事件并递增 `rev`，然后 resolve 该委派的 `done` Promise。
- 若主代理当前为 `idle` 且该委派尚未收取，调用 `lead.followup(...)` 注入一条交付到达通知，要求主代理用 `team_wait` 和显式 `jobIds` 收取。这样等待超时后主代理已收尾时，迟到的交付仍可被看见；唤醒失败记入 `lastError`。

### `team_wait`

参数为可选 `jobIds: string[]` 与 `timeoutMs`（0–30000，默认 15000）。处理规则：

- 仅 `requireLead` 校验调用者是主代理；没有待收取项时返回提示文本。
- 显式 `jobIds` 去重后按编号查找，未知编号报错。未提供时选择当前任务的 `running` 或未收取终态委派；若没有，则回退到任意任务中仍在运行的委派。
- `timeoutMs` 省略时取 15000；传入数值会截断并夹到 0–30000，非有限数报错。只要选中的委派中有运行项且超时大于 0，就等待任一完成或计时结束；`exec.signal` 中止会抛出“等待被取消。”。
- 等待结束后，选中的已结束且 `delivered === false` 的委派被标记为已收取并计数一次。返回的文本包含每个选中项的状态、标题、指派人、耗时和结果：运行项说明仍无交付；完成项给出结果；取消或失败项给出原因。默认查询不会再次选出已收取项；显式重传编号可重新查看已结算记录。

## 6. 共享工作区与上下文边界

团队共享宿主提供的工作区与文件系统，但不自动共享主代理的完整对话。队友收到的是 `instructions`、`context`、`originalTask` 与固定交付要求组成的委派提示；`context` 完全由主代理显式填写，`originalTask` 可由主代理传入浓缩版原始目标，未传入时使用当前任务记录的提示（最长 8000 字符）。编排器不转录会话历史，也不保存或合并文件差异。

因此，并行委派必须由主代理拆成不重叠的文件范围；插件没有文件锁、自动合并或回滚。队友交付是用于主代理核验的材料，主代理应检查实际改动并亲自运行相关测试。DSH 的工具和权限策略决定每个子代理实际能做什么，插件不提供额外的沙箱隔离。

## 7. 浏览器端：顶部视图、轮询与卸载

客户端 bundle 加载后返回 `{ name: 'dsh-team-console', inject: ['slots'], apply }`。`apply(ctx)` 创建带固定 id 的样式节点，并在 `ctx.effect(...)` 内调用：

```js
ctx.slots.inject('conversation.view', () => ctx.slots.register({
  name: 'conversation.view',
  id: 'dsh-team-console.team',
  order: 40,
  label: () => '团队',
}, TeamConsole))
```

`ctx.slots.inject` 返回的停止函数存入 `stopSlot`。effect 清理调用 `removeSlot()` 停止槽位注入；模块 `dispose` 事件触发的 `disposeAll()`（也是 `apply` 的返回值）先移除槽位，再移除样式节点。这样客户端热重载或卸载时不会留下顶部入口、轮询和样式。

### 状态获取与座位提交

`useTeamState(sessionId)` 负责读取状态：

- 在挂载、`sessionId` 变化或手动刷新时立即 `GET api/dsh-team-console/state?sessionId=...`；请求带 `cache: 'no-store'`、`credentials: 'same-origin'`。
- 每次请求有 9 秒超时；新请求会中止上一条未完成请求，并通过请求序号丢弃过期响应。成功后排列下一次请求：正常每 900 毫秒轮询一次；失败按 `min(5000, 900 * 2^failures)` 退避。隐藏标签页只保留 1500 毫秒的调度检查而不发请求；`visibilitychange` 恢复可见或窗口 `focus` 时立即拉取。
- `sessionId` 为空时清空数据并停止。清理函数设置 `active = false`、清除定时器、中止在途请求并移除 `visibilitychange` / `focus` 监听，避免视图卸载后继续轮询。请求失败保留上一份数据并显示重连提示。
- 席位编辑通过 `POST api/dsh-team-console/seats` 提交 `{ seats, sessionId }`，请求超时 45 秒（为多席同时入职留足握手时间）；同一时刻只允许一个保存操作。成功后用返回的 `state` 更新界面，失败展示错误并可重试；会话切换或卸载会中止保存并忽略过期结果。

### 布局与卸载行为

根节点带空的 `data-conversation-composer-overlay` 属性，适配会话视图共享滚动区和悬浮输入框；滚动区底部留白使用 `--dsh-composer-height`，回退值 `152px`。`.dtc-root` 声明 `container-type: inline-size` 与 `container-name: dtc`。0.5.0 的团队页是单列流：`.dtc-seat-primary` 置顶，只承载原 Team Console 的实时席位控件；其下 `.dtc-fleet-host` 挂载 Fleet 时间线、Token 用量、Agent 网络与跨 Agent 协作。旧版 `.dtc-dashboard` 等样式和组件仍留在 bundle 中以兼容历史结构，但 `TeamConsole` 不再渲染它们。嵌入的 Fleet 不再自带外层高度或第二滚动条，页面跟随共享滚动区并为 composer 留白。

## 8. 验证面

`npm test` 使用 Node 内置测试运行器，无需安装依赖：

- [`test/orchestrator.test.js`](../test/orchestrator.test.js) 的 10 项测试覆盖：默认至少 1 席且 lead 受保护；`warming → idle` 异步入职与席位不超配；缩席优先移除空闲队友；缩席取消忙碌队友的运行中委派；非主代理和单代理模式拒绝 `team_dispatch`；自动选空闲队友且委派提示包含原始目标、指令和交接上下文；完成/失败结算及 `team_wait` 只交付一次；多席政策包含全局按需启用条件、人数预算和工具说明；无委派时守护不催促而已有委派时继续提醒等待；任务结算后的收尾分支与新任务重新评估。
- [`test/continuity.test.js`](../test/continuity.test.js) 的 3 项测试覆盖持久名册重载、长期待命池复用，以及有界交接卡与回执卡。
- [`test/ui-contract.test.js`](../test/ui-contract.test.js) 的 9 项测试检查：清单声明 conversation UI 客户端且不再依赖右侧栏；只注册顶部 `conversation.view` 并把清理交还 effect；滚动/输入框留白与响应式布局契约；旧团队模块不再渲染而只保留实时席位控件；唯一宿主桥接及其清理；Fleet 事件检查/文件活动隐藏规则；主代理王冠在席位控件、Fleet 头像、当前徽标与用量账本的一致性；宿主补丁注释同步；界面文案体现默认单代理、按条件分派，且不提供压缩入口或触发逻辑。
- [`test/client-request.test.js`](../test/client-request.test.js) 的 4 项测试通过 `node:vm` 与轻量 React 桩运行真实客户端请求函数，覆盖席位 POST JSON、状态 GET 编码、服务端错误详情与 45 秒超时提示，不调用真实模型或网络。

`npm run check` 对 [`lib/index.js`](../lib/index.js)、[`lib/orchestrator.js`](../lib/orchestrator.js)、[`lib/client.js`](../lib/client.js) 执行 `node --check`。这些检查不启动真实 DSH 桌面实例，浏览器端契约通过源码匹配验证。

## 9. v0.4.4：长期团队、交接卡与独立的压缩边界

本节记录当前实现；上文 0.3 生命周期中「移除队友」「返回完整交付文本」「进程内状态」等描述已由本节覆盖。

### 持久名册与长期待命池

- `TeamOrchestrator` 默认开启持久化，状态文件是 `%USERPROFILE%\\.dsh\\storages\\dsh-team-console\\state.json`（`DSH_HOME` 可覆盖根目录）。保存使用临时文件加原子重命名，内容按主会话隔离，包含 `desiredSeats`、在岗 `members`、长期 `reserve`、`jobs`、有界 `events`、当前 `task` 及累计计数，格式带 `version`。
- `hydrateMember` 恢复真实子会话 `id`、显示名、交付计数、复用次数等编排元数据。不会重新招聘；已有的在岗成员继续占据席位，`reserve` 成员留在待命池。恢复时若旧任务是 `running`，标为 `cancelled/interrupted` 并说明可重新分派；失联成员的实际状态以 DSH 原生子会话恢复结果为准。旧版本遗留的压缩字段不再纳入新状态。
- 缩小席位调用 `parkMember`，不从 DSH 删除长期成员：停止其当前工作、保留 `id` 和交付指标、把对象从 `members` 移到 `reserve`，并记录 `parkedAt` 与时间线事件。仅有尚未拿到真实子会话 ID 的入职占位成员才会被丢弃。
- 扩大席位时 `ensureWorkforce` 先调用 `activateReserve`：从待命池取出成员，设 `reused=true`、递增 `rejoinedCount`、清除 `parkedAt` 并放回 `members`，不创建新会话。池耗尽才调用 `spawnMember` 招聘新人。政策摘要会显示长期待命池人数。
- 主代理仍由宿主根会话的 `lead.locked=true` 保护。缩到 1 席只留下主代理，其余真实成员均可从待命池复用。

### 有界交接卡与回执卡

- `team_dispatch` 把用户目标、执行指令、自包含上下文分别裁剪到 `HANDOFF_GOAL_LIMIT=360`、`HANDOFF_INSTRUCTIONS_LIMIT=900`、`HANDOFF_CONTEXT_LIMIT=1200` 字符；长文本保留头尾，并在任务记录的 `handoff` 中保存精简内容与原始长度。完整原始提示仍留在 DSH 原生会话，不以全量复制的方式喂给队友。
- 委派提示只携带当前队友需要的目标、范围、约束、验收点与交付格式，不转录主会话历史。上下文窗口继续由 DSH 实际模型决定；这里是输入有界化，不宣称节省固定 token 比例。
- 任务完成时由交付文本生成有界 `card`（受 `RECEIPT_CARD_LIMIT=1400` 约束，包含结论、摘要、状态与截断信息），同时保留最多 16000 字符的 `job.result` 供按需查看。`team_wait` 默认返回精简回执卡并注明可查见的完整记录，减少主代理每轮重复吞入长篇交付；运行中/取消等异常仍明确说明原因。
- 快照同时提供 `job.handoff`、`job.card`、`metrics.handoffs`、`metrics.receiptCards`、`metrics.reserveMembers`、`metrics.longTermMembers`，以及逐成员的 `reused`、`sessionShort`、`reusedCount`、`rejoinedCount` 等长期复用信息。旧任务没有卡时客户端回退到截断预览与完整原文。

### 与上下文压缩插件解耦

- 从 `0.4.4` 起，Team Console **不内置上下文压缩**：不声明或读取 `compaction`、`tokenMeter`、`agentPresets`、`commands` 服务，不调用压缩后端或 `/compact`，不暴露压缩控制路由，不写入压缩状态或事件。用户的自动压缩插件独立运行，不与其竞争触发。
- 同理，`contextTokens`、`compacting`、`nativeCompactions`、`lastCompactionTokens` 等旧字段不再进入新快照；旧状态文件的反序列化会忽略它们。若旧事件流中留有 `kind === 'compact'`，快照投影会过滤该遗留记录以保持迁移后的时间线干净。
- 本插件仅保留与长期团队连续性有关的编排信息：成员身份、复用、最近交接、在途任务、有界交接卡与回执卡。上下文窗口管理、摘要的生成与保存均不属于本插件职责。

### 长期团队工作台

- `lib/client.js` 仍仅注册顶部 `conversation.view`（id `dsh-team-console.team`，order 40），不复用旧右侧栏。轮询、45 秒席位提交超时、重试、会话隔离与卸载清理保持；对 `reserve`、`metrics`、`card`、`reused` 等字段做容错归一化。
- 宽布局约 `>=800px`：左侧为受保护主代理、席位滑杆/数字、在岗成员与长期待命池，右侧为当前任务、分组委派/回执与上下文交接时间线；窄布局任务优先并保留 composer 安全留白。标题下的 eyebrow 为「理解需求 · 按需分派 · 汇总验收」。
- 队友交付卡优先显示精简摘要，原文在折叠区内可展开；历史默认收起，点击「查看完整回执」才显示完整内容。待命池成员显示为「长期复用／待命」，不会因为没有在岗席位而从界面消失。
- 成员卡只展示身份、状态、最近交接、会话短 ID、交付计数；没有任何压缩按钮、压缩进度、压缩计数或压缩错误提示。未引入第三方运行时依赖。

### v0.4.5：恢复客户端请求的完整状态

- `0.4.4` 的解耦清理误删了 `request()` 中的客户端状态。修复后显式由 `action === 'seats'` 得出请求方法：只有调席走同源 `POST` 并发送 `{ seats, sessionId }`，状态查询走 `GET .../state?sessionId=<编码值>`。
- 恢复 `timeoutMessage`、响应体 `detail` 与非 2xx 结构化失败信息；45 秒超时、网络断开、服务端拒绝原因都作为可读错误返回给界面，不再泄露 `ReferenceError`。
- `test/client-request.test.js` 通过 `node:vm` 和轻量 React 桩运行真实浏览器 bundle 工厂导出的内部请求函数。测试只注入 fetch/计时器并断言方法、URL、请求头、请求体、错误状态与超时文案；它不修改生产导出，也不依赖真实浏览器、模型或网络。

### v0.5.0：统一团队视图、Fleet 桥接与主代理王冠

- **唯一入口：** Team Console 仍只注册一个 `conversation.view`（label「团队」）。`TeamConsole` 只渲染置顶的 `SeatEditor`（实时席位）和紧随其后的 Fleet 宿主；旧成员名册、主代理卡、任务/交接页签、事件检查与文件活动的 Team Console 组件不再挂载。轮询、45 秒席位提交、错误重试、会话隔离与卸载清理保持不变。
- **宿主桥接：** `dsh-context@0.99.1` 原本在 effect 中注册第二份顶部标签。`scripts/apply-fleet-bridge.py` 显式、幂等地把该注册替换为只读共享 `window.__DSH_FLEET_BRIDGE__ = { Component }` 并派发 `dsh-fleet-bridge-change`；卸载时只清理自己的引用。Team Console 监听该事件并挂载组件，`dsh-context` 的上下文/压缩账本逻辑不变。更新或重装 `dsh-context` 会覆盖补丁，需重新运行脚本；源码指纹不匹配时脚本拒绝修改并退出非零。
- **嵌入适配：** `.dtc-fleet-host` 取消 Fleet 原外层固定高度、背景与独立滚动，沿用 Team Console 的单列流式布局和共享 composer 留白。仅隐藏 `.lc-pulse-events`、`.lc-pulse-events-skel`、`.lc-pulse-files-slot`、`.lc-pulse-files-skel` 四类节点（含 `!important`），其余 Fleet 布局与功能保留。
- **王冠标识：** 实时席位第 1 席使用金色王冠 SVG，当前为第 1 席时使用金色渐变；`.lc-comms-avatar-self` 以伪元素呈现王冠并解除头像裁切，`.lc-agent-self-badge` 在「当前」前加王冠，`.lc-inc-ledger > .lc-inc-row:first-child .lc-inc-row-name` 在 Token 用量首行加王冠。这些 DOM 钩子来自 Fleet 现有渲染，不需要再改 `dsh-context`。
- **验证：** 新增的界面契约测试与既有回归共 26 项，`npm test`、`npm run check`、`git diff --check` 通过；在实际 DSH 0.3.0-rc.5 中重载并检查了唯一「团队」标签、席位置顶、Fleet 嵌入、隐藏板块和王冠可见性。

### 验证与已知限制

- 当前共 26 项回归测试：`test/orchestrator.test.js` 的 10 项覆盖席位保护与伸缩、按需启用政策、委派、回执卡交付与收尾；`test/continuity.test.js` 的 3 项覆盖持久名册重载、长期待命池复用、有界交接卡与回执卡；`test/ui-contract.test.js` 的 9 项覆盖顶部视图、自适应布局、政策文案、统一团队页与桥接、王冠标识，以及“不提供压缩入口或触发逻辑”的解耦契约；`test/client-request.test.js` 的 4 项覆盖真实请求函数的调席 POST、状态 GET、HTTP 错误详情与超时。
- 守卫测试同时扫描服务端与客户端：不得残留压缩路由、压缩服务访问、压缩工具函数、压缩按钮/样式或压缩状态字段；避免后续维护意外重新耦合。
- 持久化只覆盖 Team Console 的编排元数据。原生子会话被删除、损坏或宿主版本变更导致无法冷恢复时，名册仍保留但该成员不能执行，需要用户移除后重建。升级后首次运行的团队可持续恢复；旧版插件仅存于内存的临时成员需一次性种子导入。
