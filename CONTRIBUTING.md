# 参与贡献

感谢你改进 DSH Team Console。提交前请先确认改动范围小、可以验证，并且不涉及密钥或本机私有信息。

## 开发环境

- 需要可加载本地插件的 DSH 桌面版，以及 Node.js `^22.19.0` 或 `>=24.0.0`。
- 项目是纯 ESM，运行时零第三方 npm 依赖；开发和测试**不需要**执行 `npm install`。
- 测试与语法检查只使用 Node 内置能力：

```bash
npm test
npm run check
```

`npm test` 运行编排回归和界面契约测试；`npm run check` 对宿主入口、编排核心和浏览器脚本做语法检查。提交 PR 前两者都应通过。

## 代码地图

| 路径 | 职责 |
| --- | --- |
| [`lib/index.js`](lib/index.js) | 宿主插件入口：声明插件名与注入服务，创建并安装 `TeamOrchestrator`。 |
| [`lib/orchestrator.js`](lib/orchestrator.js) | 编排核心：队伍与席位状态、动态提示策略、`team_dispatch` / `team_wait`、队友生命周期和宿主路由。 |
| [`lib/client.js`](lib/client.js) | 浏览器 UI：注册顶部「团队」视图，轮询状态、调整席位并渲染响应式面板。 |
| [`test/orchestrator.test.js`](test/orchestrator.test.js) | 编排行为回归，使用最小化的 Cordis 形状测试替身驱动真实编排器。 |
| [`test/ui-contract.test.js`](test/ui-contract.test.js) | 清单、顶部视图注册与清理、布局约束的源码契约检查。 |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | 宿主服务、状态机、交接生命周期和浏览器端架构说明。 |

修改跨端行为时，请同时核对宿主端字段与浏览器端消费方式；不要只改一侧。

## 新增测试

- 行为回归优先放进 [`test/orchestrator.test.js`](test/orchestrator.test.js)，沿用现有的 `node:test`、`node:assert/strict` 和测试装置，让异步激活与任务结算保持可控、可重复。
- 清单、注册范围、清理或布局约束放进 [`test/ui-contract.test.js`](test/ui-contract.test.js)。
- 如果新建测试文件，请同步更新 [`package.json`](package.json) 的 `scripts.test`，确保 `npm test` 会执行它。
- 回归应覆盖可观察行为或协议字段，避免依赖真实网络、真实桌面窗口或固定的执行时长。

## Pull Request 要求

- 一个 PR 聚焦一个小改动；不要夹带无关重排、批量格式化或顺手重构。
- 在说明中写清问题、方案和设计取舍，尤其是对席位、委派、等待、交付或 UI 契约的影响。
- 新增或改变公开行为时补充相应测试；必要时同步更新架构文档或变更记录。
- 不要提交密钥、令牌、个人绝对路径、会话日志、真实团队交接内容或临时打包生成的 tarball。
- 讨论和评审时保持尊重、就事论事，并提供具体、可执行的反馈。
