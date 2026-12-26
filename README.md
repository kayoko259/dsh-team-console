# DSH Team Console · 多智能体可视化控制台

一个 DeepSeek Harness（DSH）GUI 插件：把多智能体编队放到会话顶部，用滑块和数字按钮**实时增删真实队友**，同时始终保留一个主智能体来拆解任务、分派工作、收取交付并完成验收。

[![DSH](https://img.shields.io/badge/DSH-0.3.0--rc.5-4f8cff)](#环境要求)
[![Node.js](https://img.shields.io/badge/Node.js-22%20%7C%2024-3c873a)](#开发与测试)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

![团队标签位于会话顶部，宽屏下为左右双栏](docs/console.webp)

> 已在 Windows 桌面版 DSH `0.3.0-rc.5` 中完成实机验证：顶部标签与「对话 / 轨迹 / 上下文 / 编队」同排显示，席位热调整、真实队友入职、任务委派、交付收取与上下文交接均可运行。不同 DSH 版本的内部扩展接口可能变化，请先阅读[已知边界](#已知边界)。

## 它解决什么问题

只在 DSH 里打开「多智能体」并不等于每个任务都会有人协作。Team Console 在宿主策略、真实子代理生命周期和 GUI 之间加了一层编排：

| 能力 | 行为 |
| --- | --- |
| 实时控制人数 | 顶部「团队」视图的 `−` / `+`、滑块或数字快捷格，总席位默认 `1–8`。总席位包含主智能体，所以 `3` 表示 1 位主代理 + 最多 2 位队友。 |
| 主智能体常驻 | 第 1 席永久属于主智能体；GUI、REST API 和编排器都不提供移除主智能体的入口。调到 1 席就是单代理模式。 |
| 真实队友 | 加席会创建真实的 DSH 子会话。界面展示「入职中 → 待命 / 工作中」、当前任务和交付数量，而不只是装饰性的头像。 |
| 实时缩编 | 优先移除空闲队友；如果没有空闲队友，会取消较新队友的在途任务。缩到 1 席会清空全部队友并切回独立工作模式。 |
| 自动引导委派 | 总席位大于 1 时，主代理在实质性任务中会收到协作协议；试图独自包揽或忽略已到达的交付时，协调守护会提醒它分派、等待和收取。 |
| 显式任务分派 | 主代理通过 `team_dispatch` 指派空闲队友。每个交接包必须包含 `title`、`instructions` 和 `context`。 |
| 上下文交接 | 队友获得原始目标、执行步骤、已知事实、文件范围、约束与验收标准；不需要、也不会自动继承整段主会话历史。 |
| 交付与验收 | 队友的最终消息进入收件箱；主代理用 `team_wait` 取回成功、失败或取消的结果，核验整合后再向用户答复。 |
| 实时可视化 | 展示主代理保护状态、参会席位、成员状态、当前任务以及「任务委派 / 上下文交接」时间线。 |
| 会话隔离 | 每个主会话有独立团队。切到其他顶部标签后轮询暂停，切回「团队」立即重新同步。 |

## 快速开始

### 环境要求

- DSH Desktop `0.3.0-rc.5`（已验证）；`package.json` 声明的最低版本为 `0.3.0-rc.2`
- 从源码安装或参与开发时需要 Node.js `^22.19.0 || >=24.0.0`
- 运行时**零第三方依赖**，浏览器端直接使用 DSH 注入的 React 与槽位，无需另起前端服务

### 从源码构建本地安装包

```bash
cd dsh-team-console
npm ci
npm run check
npm test
npm pack
```

在克隆或下载后的仓库目录执行以上命令。`npm pack` 会生成 `dsh-team-console-0.2.0.tgz`；如果维护者已在 GitHub Releases 发布对应版本，也可以直接下载该安装包。

### 安装到 DSH 桌面版配置

以下是本项目在 DSH Desktop `0.3.0-rc.5` 上验证过的手动安装方式。DSH 不同版本的插件管理界面可能不同，操作前请先备份 profile；若你的版本提供官方本地 bundle 安装入口，优先使用官方入口。

1. 将生成的 `.tgz` 放到一个**固定路径**，后续重新安装依赖时该文件必须仍然存在。
2. 打开 DSH 的桌面 profile 目录（Windows 默认为 `%USERPROFILE%\.dsh\profiles\desktop`），编辑其中的 `package.json`：
   - 在 `dependencies` 中添加 `"dsh-team-console": "file:/绝对路径/dsh-team-console-0.2.0.tgz"`；
   - 在 `dsh.profile.bundles` 数组中添加 `"dsh-team-console"`。
3. 在 profile 目录使用 pnpm 安装依赖，然后重载 DSH（或重启应用）：

   ```bash
   pnpm install --ignore-scripts
   ```

   DSH Desktop 自带可用的 pnpm；请使用与当前配置匹配的版本，不要在 profile 中删除其他插件依赖。

4. 重载完成后，打开任意会话（旧会话也可以），顶部标签栏会出现「**团队**」。窗口较窄或右侧栏展开时，它可能收进 `…` 更多菜单。

> 本地依赖使用绝对 `file:` 路径。移动或删除 `.tgz` 后，下次 `pnpm install` 将无法找到该包。修改源码目录也不会自动更新 profile 中已解包的副本，需要重新 `npm pack` 并重装。
>
> 卸载时，从 `dsh.profile.bundles` 和 `dependencies` 中移除 `dsh-team-console`，重新执行 `pnpm install --ignore-scripts` 并重载 DSH。

安装后，**不需要重启当前会话，也不需要重开旧对话**。每条主会话各自维护团队状态：新会话从 `DSH_TEAM_DEFAULT_SEATS` 指定的席位数开始（默认 2），旧会话在其下一条用户消息或打开「团队」时按需初始化。

## 使用方式

1. 在会话顶部点「**团队**」。顶部视图按会话记住上次选择；打开控制台不会强行把正在聊天的页面切走。
2. 默认是 **2 席**：1 位受保护的主智能体 + 1 位队友。点 `+` 或拖动滑块扩容，点 `−` 缩容，也可以直接点数字 `1–8`。
3. 在正常聊天输入框发送任务。席位大于 1 时，主代理会收到协作策略，按任务需要使用 `team_dispatch` 指派队友，并在队友执行期间继续推进不重叠的工作。
4. 在「任务委派 / 上下文交接」查看每一步的指派、成员、耗时、状态以及交付。也可以从 DSH 原生「任务管理」查看子会话树。
5. 想暂时单代理工作，把席位调到 **1**；之后再调高，控制台会自动招聘并接入新队友。

> 席位是**上限**而不是强制并行数。简单问答由主代理直接处理；实质性任务才应拆分给空闲队友。增加席位通常会带来更多模型调用和 token 消耗，请按任务需要设置。

## 工作流程

```text
用户发来任务
    │
    ▼
主智能体（固定第 1 席）── 更新动态政策、记录原始目标
    │  team_dispatch(title, instructions, context)
    ├──────────────► Atlas（独立 DSH 子会话）
    │                    │ 原始目标 + 范围/约束/验收的交接包
    │                    ▼
    │                执行 ──► 完成 / 失败（结果留在收件箱）
    │  team_wait()       │
    │◄───────────────────┘
    ▼
主代理核对、整合、继续分派或向用户最终答复
```

- **总席位包含主代理**：选 `4` 表示「1 位主代理 + 最多 3 位队友」。
- **委派是显式的**：主代理必须给每项任务写出标题、具体指令和自包含上下文；队友只处理这次委派，不再创建下一层队友。
- **不是自由群聊**：队友不互相广播，也不会把隐藏思维链写进交接。返回主代理的是最终交付，由主代理统一验收。
- **任务结算后进入收尾**：本轮交付被收取后，主代理不再被强制继续派单；用户发送下一条任务时重新进入协作阶段。
- **文件系统共享，上下文不共享**：编写代码的队友在同一工作区读写文件，因此主代理必须把并行写任务拆成互不重叠的文件范围。

## 配置

配置在插件加载时从环境变量读取；运行中的会话可通过 GUI 直接调整目标席位数。

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DSH_TEAM_DEFAULT_SEATS` | `2` | 新团队初始总席位，钳制到 `1..maxSeats`。设为 `1` 表示从单代理开始、按需加席。 |
| `DSH_TEAM_MAX_SEATS` | `8` | 可调总席位上限，钳制到 `2..32`；GUI 按实际最大值渲染数字格。 |

控制台状态是进程内的会话态，不写入持久数据库。重载插件、重启 DSH 或热更新后，团队名册和席位会按初始配置重建；需要跨重启保留的任务请依赖 DSH 自己的会话历史与工作区文件。

## 模型工具

以下工具仅由当前团队的主智能体获得；队友调用会被拒绝。它们由 `lib/orchestrator.js` 在运行时注册，是 DSH Agent Tools，不是需要用户手动执行的命令。

| 工具 | 参数 | 行为 |
| --- | --- | --- |
| `team_dispatch` | `title`、`instructions`、`context`（必填，均须非空）；`assignee`、`originalTask`（可选） | 创建一条可追踪的委派 `J#` 并唤醒指定或自动挑选的空闲队友，立即返回。单人模式、没有空闲队友或指派忙碌/不存在的成员会返回可操作的错误。 |
| `team_wait` | `jobIds?: string[]`、`timeoutMs?: 0..30000`（默认 `15000`） | 不传 `jobIds` 时选择当前任务中仍在运行或已完成但未收取的委派；有运行中任务时最多等 `timeoutMs` 直到任一项结束。返回状态与完整交付文本，并默认把已结束项标为已收取。`timeoutMs: 0` 可用于非阻塞查看。 |

## 架构与接口

```text
DSH Desktop
├─ Host / Cordis                         lib/index.js → lib/orchestrator.js
│  ├─ systemPrompt 动态协作策略
│  ├─ tools        team_dispatch / team_wait
│  ├─ hooks        agent/pre-step · agent/turn-stopping · agent/status · subagent/end
│  ├─ subagents    真实队友生命周期、消息投递、任务取消
│  └─ connection   /api/dsh-team-console/state · /api/dsh-team-console/seats
└─ Web GUI                              lib/client.js（原生注入，无独立构建）
   └─ conversation.view「团队」→ 席位控制 / 任务与交接时间线
```

- 插件入口不静态导入 DSH 内部包，只使用 Cordis 注入的 `systemPrompt`、`tools`、`agents`、`subagents` 与 `connection` 服务。
- 浏览器端注册在 `conversation.view` 顶部视图槽位，随会话切换挂载/卸载；宽屏使用容器查询自适应双栏，右侧栏展开或窗口变窄时回退单列并保持内部滚动可用。
- 同源 JSON 路由：
  - `GET /api/dsh-team-console/state?sessionId=<id>` 返回实时快照。
  - `POST /api/dsh-team-console/seats`，请求体 `{ "sessionId": "<id>", "seats": 3 }`，只接受在线主代理会话。
  - 路由只供 DSH 同源 GUI 调用，**没有为跨域或公网暴露设计独立鉴权**。
- 快照字段：`desiredSeats`、`actualSeats`（仅已就绪队友）、`pendingHires`（入职中人数）、`lead`、`members`、`task`、`jobs`、`events`、`lastError`。

更详细的设计取舍、状态机与扩展点见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 开发与测试

```bash
npm ci
npm run check
npm test
```

- `npm run check`：对三个入口/运行文件执行 `node --check`。
- `npm test`：12 项回归测试，使用 Node 内置 `node:test` 与 fake Cordis 服务驱动**真实导出的** `TeamOrchestrator`，覆盖默认单/多席、主代理保护、异步入职、并发加席不超配、缩编取消在途任务、委派参数校验、prompt 交接包、`subagent/end` 交付收取、任务政策生命周期，以及顶部视图契约、旧侧栏生命周期清理、响应式 CSS 和共享滚动区适配。测试不调用真实模型、不操作桌面。
- 本地实测环境：Windows 桌面版 DSH `0.3.0-rc.5`、Node.js `24.15.0`、pnpm `11.28.5`。实机走查覆盖宽/窄两套布局和 `1 → 2 → 3 → 2` 席位调整、真实子代理入职与交付。
- GitHub Actions 工作流 [.github/workflows/ci.yml](.github/workflows/ci.yml) 在 Node.js 22 与 24 上执行检查；首次推送到 GitHub 前工作流尚未在远端运行。

欢迎提交 issue 和 pull request，请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

## 已知边界

- **共享工作区，无内置合并与锁**：并行写任务必须拆成不重叠文件范围；插件不会替你解决 Git 冲突或隔离文件系统。
- **上下文窗口彼此独立**：队友得到的是交接包，而不是全部历史日志；这降低无关上下文，但不保证节省总 token，较大的交接包会增加消耗。
- **缩编可能中断工作**：减少席位时优先移除空闲队友；没有空闲队友时会取消较新队友的在途任务并把取消记入时间线。想保住正在执行的任务，请等交付或保持足够席位。
- **不替代模型做决策**：控制台强制提供协作策略、工具和协调守护，但拆解质量、委派内容与验收仍由主模型完成，不能保证每个任务都获得理想提速。
- **不是上下文压缩或记忆系统**：本项目聚焦团队编排与交接，不实现 `dsh-context` 类的上下文压缩、持久记忆或计费。
- **版本与平台边界**：当前只实测 Windows 桌面版 DSH `0.3.0-rc.5`，未完整验证其他系统、移动端小屏、多个并发主会话同时扩到高席位、以及未来 DSH 内部 API 变更。DSH 升级后如扩展接口变化，可能需要适配。
- **运行时状态不持久化**：重载插件或重启 DSH 会重建团队；不要把控制台当作任务数据库。

## 许可证

[MIT](LICENSE) © 2026 DSH Team Console contributors

DeepSeek Harness 是其各自权利人的项目；本仓库是独立社区插件，不隶属于 DeepSeek 官方。
