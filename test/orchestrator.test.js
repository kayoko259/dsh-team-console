import test from 'node:test'
import assert from 'node:assert/strict'
import { TeamOrchestrator as TeamConsole } from '../lib/orchestrator.js'

const ROOT_ID = 'lead-session'
const TASK_TEXT = '请完成一项需要核验的实质性工作，并交付可复现的证据。'

const nextTurn = () => new Promise(resolve => setImmediate(resolve))

function messageText(blocks) {
  if (!Array.isArray(blocks)) return ''
  return blocks
    .filter(block => block?.type === 'text' && typeof block.text === 'string')
    .map(block => block.text)
    .join('\n')
}

/**
 * Install the real orchestrator against the smallest set of Cordis-shaped
 * services it uses. Agent activation results stay pending until the test
 * explicitly settles them, so warming and working states are deterministic.
 */
function createHarness(t) {
  const tools = new Map()
  const hooks = new Map()
  const prompts = new Map()
  const activations = []
  const messages = []
  const interrupts = []
  const warnings = []
  const cleanups = []
  let mateSeq = 0

  const lead = {
    id: ROOT_ID,
    status: 'running',
    session: { header: { id: ROOT_ID } },
    steered: [],
    followedUp: [],
    steer(message) { this.steered.push(message) },
    followup(message) { this.followedUp.push(message) },
  }
  const agents = new Map([[lead.id, lead]])

  const subagents = {
    async startActivation(request) {
      const id = `mate-${++mateSeq}`
      let resolveResult
      let rejectResult
      const result = new Promise((resolve, reject) => {
        resolveResult = resolve
        rejectResult = reject
      })
      // A later test may never wait on the activation; it must not become an
      // unhandled rejection while the orchestrator's observers are running.
      result.catch(() => {})
      const activation = {
        childId: id,
        result,
        request,
        settled: false,
        disposed: false,
        async dispose() { activation.disposed = true },
        settle(value) {
          if (activation.settled) return
          activation.settled = true
          resolveResult(value)
        },
        reject(error) {
          if (activation.settled) return
          activation.settled = true
          rejectResult(error)
        },
      }
      agents.set(id, {
        id,
        status: 'idle',
        session: {
          header: { id, origin: 'subagent', parentSession: ROOT_ID },
          snapshotEvents: () => [],
        },
      })
      activations.push(activation)
      return activation
    },
    async sendMessage(agent, memberId, blocks) {
      messages.push({ agent, memberId, blocks, text: messageText(blocks) })
      return { ok: true }
    },
    interrupt(id, options) {
      interrupts.push({ id, options })
    },
  }

  const ctx = {
    systemPrompt: {
      context(definition) { prompts.set(definition.name, definition) },
    },
    tools: {
      register(definition) { tools.set(definition.name, definition) },
    },
    agents,
    subagents,
    logger: {
      warn(...args) { warnings.push(args) },
    },
    on(event, listener) {
      hooks.set(event, listener)
      return () => hooks.delete(event)
    },
    effect(setup) {
      const cleanup = setup()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
    },
    // Connection routes are not exercised by these unit tests.
    inject() {},
  }

  const orchestrator = new TeamConsole(ctx)
  orchestrator.install()

  function exec(agent = lead) {
    return { agent, signal: new AbortController().signal }
  }

  const harness = {
    ctx,
    orchestrator,
    lead,
    agents,
    tools,
    hooks,
    prompts,
    activations,
    messages,
    interrupts,
    warnings,
    snapshot() { return orchestrator.snapshot(ROOT_ID) },
    policy() {
      return prompts.get('team-console:policy').text({
        session: { id: ROOT_ID, header: { id: ROOT_ID } },
      })
    },
    setSeats(seats) { return orchestrator.setSeats(ROOT_ID, seats) },
    async setSeatsOk(seats) {
      const result = await orchestrator.setSeats(ROOT_ID, seats)
      assert.equal(result.ok, true, result.error ?? 'setSeats 应成功')
      return result.state
    },
    dispatch(args, agent = lead) {
      return tools.get('team_dispatch').execute(args, exec(agent))
    },
    wait(args = {}, agent = lead) {
      return tools.get('team_wait').execute(args, exec(agent))
    },
    async startTask(text = TASK_TEXT) {
      const next = async () => undefined
      await hooks.get('agent/pre-step')({
        agent: lead,
        messages: [{ source: { kind: 'user' }, content: [{ type: 'text', text }] }],
      }, next)
    },
    settleActivation(activation, value = { stopReason: 'completed' }) {
      activation.settle(value)
      return nextTurn()
    },
    async settleAllActivations() {
      for (const activation of activations) activation.settle({ stopReason: 'completed' })
      await nextTurn()
    },
    endSubagent(id, info) {
      hooks.get('subagent/end')({ id, ...info })
    },
  }

  t.after(async () => {
    for (const cleanup of cleanups.reverse()) {
      try { cleanup() } catch { /* cleanup must not hide the test result */ }
    }
    await nextTurn()
  })
  return harness
}

function assertSeatAccounting(state, label = '') {
  const prefix = label ? `${label}：` : ''
  const ready = state.members.filter(member => member.status === 'idle' || member.status === 'working')
  const warming = state.members.filter(member => member.status === 'warming')
  assert.equal(state.lead.id, ROOT_ID, prefix + 'lead 必须保留')
  assert.equal(state.lead.locked, true, prefix + 'lead 必须受保护')
  assert.equal(state.members.some(member => member.id === ROOT_ID), false, prefix + '主代理不能计入队友 members')
  assert.equal(state.actualSeats, 1 + ready.length, prefix + 'actualSeats 只能是 lead + 已就绪队友')
  assert.equal(state.pendingHires, warming.length, prefix + 'pendingHires 只能反映 warming 占位')
  assert.equal(state.pendingHires, state.members.filter(member => member.status === 'warming').length)
  assert.ok(state.pendingHires <= state.members.length, prefix + 'warming 占位只能计数一次')
  assert.ok(state.actualSeats <= state.desiredSeats, prefix + '已就绪席位不得超过目标')
  assert.ok(state.actualSeats + state.pendingHires <= state.desiredSeats, prefix + '已就绪 + 待入职不得超过目标')
  // lead + 每个已就绪或 warming 的队友各占一席；pendingHires 是 warming 子集，
  // 不是 members 之外的另一批人，不能再叠加一次。
  assert.equal(state.actualSeats + state.pendingHires, 1 + ready.length + warming.length, prefix + '席位核算不得重复计数')
}

test('默认至少保留 1 席，lead 始终受保护', async t => {
  const h = createHarness(t)

  let state = h.snapshot()
  assert.equal(state.available, true)
  assert.ok(state.desiredSeats >= 1, '默认目标席位不得低于 1')
  assert.equal(state.desiredSeats, 2)
  assert.equal(state.members.length, 1)
  assert.equal(state.members[0].status, 'warming')
  assert.equal(state.actualSeats, 1, '唯一默认队友仍在握手，尚未就绪')
  assert.equal(state.pendingHires, 1)
  assertSeatAccounting(state, '默认加席握手')
  assert.equal(state.actualSeats + state.pendingHires, state.desiredSeats)
  assert.equal(state.lead.id, ROOT_ID)
  assert.equal(state.lead.locked, true)

  await h.settleAllActivations()
  state = h.snapshot()
  assert.equal(state.members[0].status, 'idle')
  assert.equal(state.actualSeats, 2, '握手完成后 1 个 lead + 1 个队友全部就绪')
  assert.equal(state.pendingHires, 0)
  assert.equal(state.actualSeats, state.desiredSeats)
  assertSeatAccounting(state, '默认队友就绪')

  state = await h.setSeatsOk(1)
  assert.equal(state.desiredSeats, 1)
  assert.equal(state.actualSeats, 1)
  assert.equal(state.members.length, 0)
  assert.equal(state.pendingHires, 0)
  assert.equal(state.lead.id, ROOT_ID)
  assert.equal(state.lead.locked, true)
  assertSeatAccounting(state, '缩至单席')

  const rejected = await h.setSeats(0)
  assert.equal(rejected.ok, false)
  state = h.snapshot()
  assert.equal(state.desiredSeats, 1)
  assert.equal(state.lead.id, ROOT_ID)
  assert.equal(state.lead.locked, true)
  assert.equal(state.actualSeats, 1)
})

test('加席异步入职 warming→idle，席位数不超配且不把 warming 双重计数', async t => {
  const h = createHarness(t)

  // 三个并发请求必须共享同一次 ensure 过程，只创建两个队友。
  const concurrent = await Promise.all([
    h.setSeats(3),
    h.setSeats(3),
    h.setSeats(3),
  ])
  assert.ok(concurrent.every(result => result.ok))
  assert.equal(h.activations.length, 2, '并发加席只能启动两个队友')
  for (const result of concurrent) {
    const state = result.state
    assert.equal(state.desiredSeats, 3)
    assert.equal(state.members.length, 2)
    assert.deepEqual(state.members.map(member => member.status), ['warming', 'warming'])
    assert.equal(state.actualSeats, 1, '两个占位都在握手：只计入已就绪的 lead')
    assert.equal(state.pendingHires, 2, '两个 warming 占位都计入 pendingHires')
    assertSeatAccounting(state, '全员握手')
    assert.equal(state.actualSeats + state.pendingHires, state.desiredSeats, '握手期间占用总和应等于目标席位')
    assert.equal(state.actualSeats + state.pendingHires, 1 + state.members.length, 'warming 只在 members 中展示一次，不得再次叠加')
    assert.equal(state.members.some(member => member.id === ROOT_ID), false)
    assert.equal(state.actualSeats - 1, 0, 'lead 不计入队友，也不把 warming 算成 ready')
  }

  // 入职结果未返回时重复设置同一席位，不应叠加创建。
  let state = await h.setSeatsOk(3)
  assert.equal(h.activations.length, 2)
  assert.deepEqual(state.members.map(member => member.status), ['warming', 'warming'])
  assert.equal(state.actualSeats, 1)
  assert.equal(state.pendingHires, 2)
  assertSeatAccounting(state, '重复 setSeats 的握手期')

  // 逐个完成握手，观察每个成员的 warming → idle 转换。
  await h.settleActivation(h.activations[0])
  state = h.snapshot()
  assert.deepEqual(state.members.map(member => member.status), ['idle', 'warming'])
  assert.equal(state.actualSeats, 2, '仅 1 个已完成握手的队友计入已就绪席位')
  assert.equal(state.pendingHires, 1, '只剩 1 个 warming 占位')
  assertSeatAccounting(state, '一个就绪一个握手')
  assert.equal(state.actualSeats + state.pendingHires, state.desiredSeats)
  await h.settleActivation(h.activations[1])
  state = h.snapshot()
  assert.deepEqual(state.members.map(member => member.status), ['idle', 'idle'])
  assert.equal(state.actualSeats, state.desiredSeats, '全员就绪后 actualSeats 应等于 desiredSeats')
  assert.equal(state.pendingHires, 0)
  assertSeatAccounting(state, '全员就绪')

  // 全员就绪后再次重复设置，仍保持恰好 desiredSeats - 1 个队友。
  const repeated = await Promise.all([h.setSeatsOk(3), h.setSeatsOk(3)])
  for (const settledState of repeated) {
    assert.equal(settledState.desiredSeats, 3)
    assert.equal(settledState.actualSeats, 3)
    assert.equal(settledState.members.length, 2)
    assert.equal(settledState.pendingHires, 0)
    assert.deepEqual(settledState.members.map(member => member.status), ['idle', 'idle'])
    assertSeatAccounting(settledState, '重复 setSeats 的就绪期')
  }
  assert.equal(h.activations.length, 2)
})

test('缩席保留 lead，并优先移除空闲队友而非较新的忙碌队友', async t => {
  const h = createHarness(t)
  await h.setSeatsOk(3)
  await h.settleAllActivations()
  await h.startTask('请由两位队友并行处理两项独立工作，并给出证据。')
  const initial = h.snapshot()
  assert.equal(initial.members.length, 2)
  const [idleCandidate, busyCandidate] = initial.members

  await h.dispatch({
    title: '先完成任务的一号队友',
    instructions: '完成第一项工作并交付结果。',
    context: '只处理第一项工作的交接上下文。',
    assignee: idleCandidate.id,
  })
  await h.dispatch({
    title: '仍有任务的二号队友',
    instructions: '完成第二项工作并交付结果。',
    context: '只处理第二项工作的交接上下文。',
    assignee: busyCandidate.id,
  })

  // 一号队友先交付，因此 idle；二号队友更新且仍在 working。
  h.endSubagent(idleCandidate.id, {
    stopReason: 'completed',
    lastAssistantMessage: [{ type: 'text', text: '第一项工作已完成。' }],
  })
  let state = h.snapshot()
  assert.equal(state.members.find(member => member.id === idleCandidate.id).status, 'idle')
  assert.equal(state.members.find(member => member.id === busyCandidate.id).status, 'working')

  state = await h.setSeatsOk(2)
  assert.equal(state.desiredSeats, 2)
  assert.equal(state.actualSeats, 2, '缩至 2 席应为 1 个受保护的 lead + 1 个队友')
  assert.equal(state.lead.id, ROOT_ID)
  assert.equal(state.lead.locked, true)
  assert.deepEqual(state.members.map(member => member.id), [busyCandidate.id])
  assert.equal(state.members[0].status, 'working')
  assert.ok(h.interrupts.some(call => call.id === idleCandidate.id), '被移除的是空闲队友')
  assert.equal(h.interrupts.some(call => call.id === busyCandidate.id), false, '忙碌队友不应被优先清理')

  // 让剩余任务结算，避免遗留后台观察者。
  h.endSubagent(busyCandidate.id, {
    stopReason: 'completed',
    lastAssistantMessage: [{ type: 'text', text: '第二项工作已完成。' }],
  })
  state = h.snapshot()
  assert.equal(state.members[0].status, 'idle')
  assert.equal(state.lead.locked, true)
})

test('缩席取消忙碌队友的 running job，保留 lead 与其他在岗队友', async t => {
  const h = createHarness(t)
  await h.setSeatsOk(3)
  await h.settleAllActivations()
  await h.startTask('请两位队友各自执行一项工作，其中一项会因缩席被取消。')
  const [kept, removed] = h.snapshot().members

  await h.dispatch({
    title: '保留队友的工作',
    instructions: '继续执行并交付。',
    context: '保留队友的独立上下文。',
    assignee: kept.id,
  })
  await h.dispatch({
    title: '将被取消的工作',
    instructions: '执行一项后续会被缩席取消的工作。',
    context: '被移除队友的独立上下文。',
    assignee: removed.id,
  })
  let state = h.snapshot()
  assert.equal(state.members.length, 2)
  assert.deepEqual(state.members.map(member => member.status), ['working', 'working'])
  assert.deepEqual(state.jobs.map(job => job.status), ['running', 'running'])
  assertSeatAccounting(state, '全员忙碌')
  assert.equal(state.actualSeats, 3)
  assert.equal(state.pendingHires, 0)

  // 两位都在 working：优先清理非 working 的候选人为空，只能取消较新的忙碌队友。
  state = await h.setSeatsOk(2)
  assert.equal(state.desiredSeats, 2)
  assert.equal(state.actualSeats, 2)
  assert.equal(state.pendingHires, 0)
  assertSeatAccounting(state, '忙碌缩席后')
  assert.equal(state.lead.id, ROOT_ID)
  assert.equal(state.lead.locked, true)
  assert.deepEqual(state.members.map(member => member.id), [kept.id])
  assert.equal(state.members[0].status, 'working')

  const keptJob = state.jobs.find(job => job.id === 'J1')
  const cancelledJob = state.jobs.find(job => job.id === 'J2')
  assert.equal(keptJob.status, 'running', '未被移除的队友任务应继续运行')
  assert.equal(keptJob.delivered, false)
  assert.equal(cancelledJob.status, 'cancelled')
  assert.equal(cancelledJob.stopReason, 'aborted')
  assert.match(cancelledJob.result, /本次委派已取消：席位缩减为 2 人/)
  assert.equal(cancelledJob.delivered, false)
  assert.ok(Number.isFinite(cancelledJob.finishedAt))
  assert.ok(cancelledJob.finishedAt >= cancelledJob.startedAt)
  assert.ok(h.interrupts.some(call => call.id === removed.id), '被缩席移除的忙碌队友应收到中断')
  assert.equal(h.interrupts.some(call => call.id === kept.id), false, '保留队友不得被中断')

  // 让保留队友的任务完成，避免遗留运行的 job 与观察者。
  h.endSubagent(kept.id, {
    stopReason: 'completed',
    lastAssistantMessage: [{ type: 'text', text: '保留队友已完成工作。' }],
  })
  state = h.snapshot()
  assert.equal(state.jobs.find(job => job.id === 'J1').status, 'completed')
  assert.equal(state.jobs.find(job => job.id === 'J2').status, 'cancelled')
  assert.equal(state.members[0].status, 'idle')
  assert.equal(state.lead.id, ROOT_ID)
  assert.equal(state.lead.locked, true)
})

test('team_dispatch 拒绝非主代理与单代理模式', async t => {
  const h = createHarness(t)
  await h.setSeatsOk(2)
  await h.settleAllActivations()
  const state = h.snapshot()
  const mate = state.members[0]
  const args = {
    title: '不得由队友发起',
    instructions: '尝试绕过主代理发起委派。',
    context: '这是一份应当被拒绝的交接上下文。',
  }

  await assert.rejects(
    () => h.dispatch(args, h.agents.get(mate.id)),
    /队友不能调用此工具/,
    '队友调用 team_dispatch 必须被拒绝',
  )

  const strangerId = 'subagent-not-in-roster'
  const stranger = {
    id: strangerId,
    status: 'running',
    session: { header: { id: strangerId, origin: 'subagent', parentSession: ROOT_ID } },
  }
  h.agents.set(strangerId, stranger)
  await assert.rejects(
    () => h.dispatch(args, stranger),
    /当前调用者不是 Team Console 的主代理/,
    '非主代理会话调用 team_dispatch 必须被拒绝',
  )

  const solo = await h.setSeatsOk(1)
  assert.equal(solo.lead.id, ROOT_ID)
  await assert.rejects(
    () => h.dispatch(args),
    /当前是单代理模式（仅主代理）/,
    'desiredSeats=1 时必须拒绝委派',
  )
  assert.equal(h.messages.length, 0, '被拒绝的委派不能唤醒任何队友')
  assert.equal(h.snapshot().jobs.length, 0, '被拒绝的委派不能产生 job')
})

test('team_dispatch 自动选空闲队友，prompt 包含原始目标、指令与交接上下文', async t => {
  const h = createHarness(t)
  await h.setSeatsOk(3)
  await h.settleAllActivations()

  const originalGoal = '原始目标（唯一标记 ORIGINAL-GOAL-7319）：交付附有测试证据的控制台。'
  await h.startTask(originalGoal)
  assert.equal(h.snapshot().task.prompt, originalGoal)
  const state = h.snapshot()
  const [first, second] = state.members

  // 显式占满第一位队友，使自动选择必须跳过忙碌者。
  await h.dispatch({
    title: '占用第一位队友',
    instructions: '先执行这一项独立工作。',
    context: '第一位队友的独立交接上下文。',
    assignee: first.id,
  })

  const instructions = '唯一指令标记 INSTRUCTIONS-8426：实现功能并运行回归验证。'
  const context = '唯一上下文标记 CONTEXT-9537：相关文件范围、约束、已知事实与交付格式。'
  const receipt = await h.dispatch({
    title: '自动选择空闲队友',
    instructions,
    context,
  })
  assert.equal(typeof receipt, 'string')
  assert.ok(receipt.includes(`J2 给队友 ${second.display}`), `委派回执应指向空闲队友 ${second.display}：${receipt}`)
  assert.equal(h.messages.length, 2)
  const call = h.messages[1]
  assert.equal(call.memberId, second.id, '自动选择应落到唯一的空闲队友')
  assert.equal(call.agent.id, ROOT_ID)
  assert.equal(call.blocks.length, 1)
  assert.equal(call.blocks[0].type, 'text')
  const prompt = call.text
  assert.ok(prompt.includes(originalGoal), 'prompt 必须带上最近一次用户原始目标')
  assert.ok(prompt.includes(instructions), 'prompt 必须带上 instructions 原文')
  assert.ok(prompt.includes(context), 'prompt 必须带上 context 交接包原文')
  assert.match(prompt, /## 执行要求/)
  assert.match(prompt, /## 主代理的上下文交接包/)
  assert.match(prompt, /## 用户原始任务（用于校准目标）/)
  assert.match(prompt, /委派编号：J2/)

  const jobs = h.snapshot().jobs
  assert.equal(jobs.find(job => job.id === 'J1').assignee, first.display)
  assert.equal(jobs.find(job => job.id === 'J2').assignee, second.display)
  assert.equal(jobs.find(job => job.id === 'J2').status, 'running')
})

test('finishJob 记录交付与失败，team_wait 取回结果且只交付一次', async t => {
  const h = createHarness(t)
  await h.setSeatsOk(3)
  await h.settleAllActivations()
  await h.startTask('请完成两项独立验证，一项成功，一项暴露失败。')
  const [first, second] = h.snapshot().members

  await h.dispatch({
    title: '成功交付的委派',
    instructions: '返回成功标记与证据。',
    context: '成功路径交接上下文。',
    assignee: first.id,
  })
  await h.dispatch({
    title: '失败返回的委派',
    instructions: '返回失败原因。',
    context: '失败路径交接上下文。',
    assignee: second.id,
  })
  let state = h.snapshot()
  assert.equal(state.jobs.find(job => job.id === 'J1').status, 'running')
  assert.equal(state.jobs.find(job => job.id === 'J2').status, 'running')
  assert.equal(state.members.find(member => member.id === first.id).status, 'working')
  assert.equal(state.members.find(member => member.id === second.id).status, 'working')

  const deliveredText = '唯一成功交付标记 DELIVERABLE-4172：功能完成，测试通过。'
  h.endSubagent(first.id, {
    stopReason: 'completed',
    lastAssistantMessage: [{ type: 'text', text: deliveredText }],
  })
  state = h.snapshot()
  const completedJob = state.jobs.find(job => job.id === 'J1')
  assert.equal(completedJob.status, 'completed')
  assert.equal(completedJob.stopReason, 'completed')
  assert.equal(completedJob.result, deliveredText)
  assert.equal(completedJob.delivered, false, '结果在 team_wait 前只是待收取')
  assert.ok(completedJob.finishedAt >= completedJob.startedAt)
  let firstMember = state.members.find(member => member.id === first.id)
  assert.equal(firstMember.status, 'idle', '交付后队友应释放为空闲')
  assert.equal(firstMember.completedJobs, 1)
  assert.equal(firstMember.failedJobs, 0)
  assert.equal(firstMember.currentJobId, null)

  const failureText = '唯一失败标记 FAILURE-5638：验收命令返回非零。'
  h.endSubagent(second.id, {
    stopReason: 'error',
    lastAssistantMessage: [{ type: 'text', text: failureText }],
  })
  state = h.snapshot()
  const failedJob = state.jobs.find(job => job.id === 'J2')
  assert.equal(failedJob.status, 'failed')
  assert.equal(failedJob.stopReason, 'error')
  assert.equal(failedJob.result, failureText)
  assert.equal(failedJob.delivered, false)
  assert.ok(failedJob.finishedAt >= failedJob.startedAt)
  const secondMember = state.members.find(member => member.id === second.id)
  assert.equal(secondMember.status, 'idle', '失败返回后队友同样应释放为空闲')
  assert.equal(secondMember.completedJobs, 0)
  assert.equal(secondMember.failedJobs, 1)
  assert.equal(secondMember.currentJobId, null)

  const firstWait = await h.wait({ timeoutMs: 0 })
  assert.match(firstWait, /\[J1 · completed\] 成功交付的委派/)
  assert.ok(firstWait.includes(deliveredText), 'team_wait 应取回完整交付文本')
  assert.match(firstWait, /\[J2 · failed\] 失败返回的委派/)
  assert.ok(firstWait.includes(failureText), 'team_wait 应取回失败结果文本')
  assert.match(firstWait, /执行失败（error）/)
  state = h.snapshot()
  assert.equal(state.jobs.find(job => job.id === 'J1').delivered, true)
  assert.equal(state.jobs.find(job => job.id === 'J2').delivered, true)

  const secondWait = await h.wait({ timeoutMs: 0 })
  assert.equal(
    secondWait,
    '当前没有待收取的队友委派。若刚分派，请确认 team_dispatch 返回了成功；否则可直接继续自己的部分。',
  )
  assert.equal(secondWait.includes(deliveredText), false, '已收取的交付不得重复返回')
  assert.equal(secondWait.includes(failureText), false, '已收取的失败结果不得重复返回')
  assert.equal(h.snapshot().jobs.every(job => job.delivered), true)
})

test('多席协作政策包含全局 AGENTS.md 的按需启用条件与预算', async t => {
  const h = createHarness(t)
  await h.setSeatsOk(4)
  await h.settleAllActivations()
  await h.startTask('请在不指定队友人数的情况下交付一份有实质内容、可核验结论的报告。')

  const policy = h.policy()
  assert.match(policy, /主代理协作协议（按需启用）/)
  assert.match(policy, /队友席位是可用容量，不是必须委派的理由/)
  assert.match(policy, /默认由你直接完成/)
  assert.match(policy, /只有用户在当前任务中明确要求启用多 Agent（包括“1\+7”）时才可直接启用/)
  assert.match(policy, /至少有两个可以同时推进的独立工作流，而不是把同一份分析拆成多个角色/)
  assert.match(policy, /至少 3 个生产文件、跨至少 2 个模块，并有独立验证面/)
  assert.match(policy, /超过 30 次工具调用，且委派能显著缩短总耗时/)
  assert.match(policy, /节省的时间值得新增上下文、重复读取和协调成本；没有明确收益时保持单代理/)
  assert.match(policy, /问答和解释、读图或数据分析、方案设计、配置调整、单文件修改、小脚本、单模块修复/)
  assert.match(policy, /不得把“需要独立验收”本身当作启用理由/)
  assert.match(policy, /不满足条件时直接独立完成，不调用 team_dispatch/)
  assert.match(policy, /不要为了占用空闲席位而制造委派/)
  assert.match(policy, /用户未明确指定人数时最多使用 2 个真实队友，即使更多席位待命/)
  assert.match(policy, /只有用户明确要求“1\+7”等人数时才扩大/)
  assert.match(policy, /先做必要基线，再分配互不重叠的文件范围和单一交付物/)
  assert.match(policy, /亲自审查、整合并运行相关测试/)
  assert.doesNotMatch(policy, /你必须先拆解，并用 team_dispatch/)
  assert.doesNotMatch(policy, /只要目标席位大于 1 且当前任务是实质性工作，你必须/)
  assert.match(policy, /team_dispatch \/ team_wait/)
  assert.match(policy, /title、instructions 和 context/)

  const dispatchTool = h.tools.get('team_dispatch')
  assert.match(dispatchTool.description, /按需使用/)
  assert.match(dispatchTool.description, /先按全局 AGENTS\.md 判断/)
  assert.doesNotMatch(dispatchTool.description, /每次.*必须委派/)
})

test('协调守护不催无委派的任务，只跟进主代理已发起的队友委派', async t => {
  const h = createHarness(t)
  await h.setSeatsOk(3)
  await h.settleAllActivations()
  await h.startTask('请直接解释一个不需要并行的小问题。')
  const turnStopping = h.hooks.get('agent/turn-stopping')

  for (let index = 0; index < 4; index += 1) turnStopping({ agent: h.lead })
  assert.equal(h.lead.steered.length, 0, '没有实际委派时不得 steer 或催促使用队友')
  assert.equal(h.snapshot().jobs.length, 0)
  assert.equal(h.snapshot().task.stopGuards, 0)
  assert.equal(h.snapshot().events.some(event => event.from === '协调守护'), false, '无委派时不应写入催促事件')

  const [first] = h.snapshot().members
  await h.dispatch({
    title: '独立验证一个模块',
    instructions: '检查该模块并返回证据。',
    context: '原始目标、文件范围和验收标准。',
    assignee: first.id,
  })
  turnStopping({ agent: h.lead })
  assert.equal(h.lead.steered.length, 1, '已有 running 委派时仍须提醒主代理等待收取')
  const notice = messageText(h.lead.steered[0].content)
  assert.match(notice, /还有 1 项队友任务正在执行/)
  assert.match(notice, /J1 独立验证一个模块 → Atlas/)
  assert.match(notice, /请调用 team_wait 等待并收取交付/)
  assert.equal(h.snapshot().task.stopGuards, 1)
})

test('任务结算后进入收尾，新任务恢复按全局条件评估的协作政策', async t => {
  const h = createHarness(t)
  await h.setSeatsOk(3)
  await h.settleAllActivations()
  await h.startTask('请调研并交付一份有实质内容、可核验结论的报告。')
  const [first] = h.snapshot().members

  let state = h.snapshot()
  assert.equal(state.task.status, 'active')
  const activePolicy = h.policy()
  assert.match(activePolicy, /主代理协作协议（按需启用）/)
  assert.match(activePolicy, /默认由你直接完成/)
  assert.match(activePolicy, /不满足条件时直接独立完成，不调用 team_dispatch/)
  assert.doesNotMatch(activePolicy, /你必须先拆解，并用 team_dispatch/)

  // 模型按条件选择启用后，走完一次真实委派：分派 → 交付 → 收取，随后 lead 回到 idle 结算任务。
  await h.dispatch({
    title: '调研并汇总证据',
    instructions: '完成调研并返回可核验的结论。',
    context: '原始目标、范围、约束与交付格式。',
    assignee: first.id,
  })
  h.endSubagent(first.id, {
    stopReason: 'completed',
    lastAssistantMessage: [{ type: 'text', text: '调研已完成，证据与结论见交付说明。' }],
  })
  const handedOff = await h.wait({ timeoutMs: 0 })
  assert.ok(handedOff.includes('调研已完成'), '前置条件：交付已由 team_wait 收取')

  // DSH 在 lead 回到 idle 时结算当前任务。
  h.hooks.get('agent/status')({ agent: h.lead, status: 'idle' })
  state = h.snapshot()
  assert.equal(state.task.status, 'done', '前置条件：任务已结算')
  assert.ok(state.task.finishedAt > 0)
  assert.ok(state.desiredSeats > 1, '仍是多席配置，排除单代理模式的原因')

  const settledPolicy = h.policy()
  assert.match(settledPolicy, /DSH Team Console — 主代理收尾阶段/)
  assert.match(settledPolicy, /当前任务已经结算/)
  assert.match(settledPolicy, /不要为已结算任务新增委派或继续调用 team_wait/)
  assert.match(settledPolicy, /重新评估全局多 Agent 启用条件/)
  assert.doesNotMatch(
    settledPolicy,
    /你必须先拆解，并用 team_dispatch/,
    `任务已结算，主代理政策仍强制委派：\n${settledPolicy}`,
  )
  assert.doesNotMatch(settledPolicy, /你必须[^。\n]*team_dispatch/, '收尾阶段不得保留强制委派句式')

  // 新任务重新变为 active 后，协作要求应恢复，收尾分支不能永久生效。
  await h.startTask('下一项需要协作的新任务。')
  state = h.snapshot()
  assert.equal(state.task.status, 'active')
  const resumedPolicy = h.policy()
  assert.match(resumedPolicy, /主代理协作协议（按需启用）/)
  assert.match(resumedPolicy, /默认由你直接完成/)
  assert.match(resumedPolicy, /用户未明确指定人数时最多使用 2 个真实队友/)
  assert.doesNotMatch(resumedPolicy, /你必须先拆解，并用 team_dispatch/)
  assert.doesNotMatch(resumedPolicy, /主代理收尾阶段/)
})
