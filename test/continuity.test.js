import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  TeamOrchestrator as TeamConsole,
  HANDOFF_CONTEXT_LIMIT,
  HANDOFF_GOAL_LIMIT,
  HANDOFF_INSTRUCTIONS_LIMIT,
  RECEIPT_CARD_LIMIT,
} from '../lib/orchestrator.js'

const ROOT_ID = 'root-continuity'
const nextTurn = () => new Promise(resolve => setImmediate(resolve))

function textOf(blocks) {
  return (blocks ?? []).filter(block => block?.type === 'text').map(block => block.text).join('\n')
}

function createHarness(options = {}) {
  const tools = new Map()
  const hooks = new Map()
  const prompts = new Map()
  const cleanups = []
  const agents = new Map()
  const activations = []
  const messages = []
  const interrupts = []
  let mateSeq = 0
  const lead = {
    id: ROOT_ID,
    status: 'running',
    session: { header: { id: ROOT_ID }, snapshotEvents: () => [] },
    steer() {},
    followup() {},
  }
  agents.set(ROOT_ID, lead)

  const coldAgent = (id) => ({
    id,
    status: 'idle',
    session: {
      header: { id, origin: 'subagent', parentSession: ROOT_ID },
      snapshotEvents: () => [],
    },
  })
  const manager = {
    async restoreTarget(root, childId, signal) {
      assert.equal(root, lead)
      assert.equal(signal instanceof AbortSignal, true)
      const agent = coldAgent(childId)
      agents.set(childId, agent)
      const activation = {
        childId,
        handle: { agent },
        disposed: false,
        async dispose() {
          activation.disposed = true
          if (agents.get(childId) === agent) agents.delete(childId)
        },
      }
      return activation
    },
    async dispose(activation) {
      await activation.dispose()
    },
  }

  const subagents = {
    manager,
    async startActivation(request) {
      const id = `mate-${++mateSeq}`
      let settle
      const result = new Promise(resolve => { settle = resolve })
      const activation = {
        childId: id,
        request,
        result,
        disposed: false,
        async dispose() { activation.disposed = true },
        settle(value = { stopReason: 'completed' }) { settle(value) },
      }
      agents.set(id, coldAgent(id))
      activations.push(activation)
      return activation
    },
    async sendMessage(agent, memberId, blocks, sendOptions) {
      messages.push({ agent, memberId, blocks, text: textOf(blocks), sendOptions })
      let target = agents.get(memberId)
      if (!target) {
        // DSH's sendMessage restores an absent durable child on demand. The
        // fake models that restart boundary without issuing a new activation.
        target = coldAgent(memberId)
        agents.set(memberId, target)
      }
      target.status = 'running'
      return { accepted: true }
    },
    interrupt(id, interruptOptions) {
      interrupts.push({ id, options: interruptOptions })
    },
  }

  const ctx = {
    systemPrompt: { context(definition) { prompts.set(definition.name, definition) } },
    tools: { register(definition) { tools.set(definition.name, definition) } },
    agents,
    subagents,
    on(event, listener) {
      hooks.set(event, listener)
      return () => hooks.delete(event)
    },
    effect(setup) {
      const cleanup = setup()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
    },
    inject() {},
  }
  if (options.stateFile) ctx.stateFile = options.stateFile

  const orchestrator = new TeamConsole(ctx, options.stateFile ? { stateFile: options.stateFile } : {})
  orchestrator.install()

  function destroy() {
    for (const cleanup of cleanups.reverse()) cleanup()
  }

  return {
    ctx,
    orchestrator,
    agents,
    lead,
    tools,
    hooks,
    prompts,
    activations,
    messages,
    interrupts,
    destroy,
    snapshot() { return orchestrator.snapshot(ROOT_ID) },
    async setSeats(seats) {
      const result = await orchestrator.setSeats(ROOT_ID, seats)
      assert.equal(result.ok, true, result.error ?? 'setSeats should succeed')
      return result.state
    },
    async settleAll() {
      for (const activation of activations) activation.settle()
      await nextTurn()
      await nextTurn()
    },
    startTask(text) {
      return hooks.get('agent/pre-step')({
        agent: lead,
        messages: [{ source: { kind: 'user' }, content: [{ type: 'text', text }] }],
      }, async () => undefined)
    },
    dispatch(args) {
      return tools.get('team_dispatch').execute(args, { agent: lead, signal: new AbortController().signal })
    },
    wait(args = {}) {
      return tools.get('team_wait').execute(args, { agent: lead, signal: new AbortController().signal })
    },
    endSubagent(id, text = '已完成。', stopReason = 'completed') {
      // The real subagent manager disposes its activation before emitting
      // subagent/end. A continuable teammate is durable but cold at that point.
      agents.delete(id)
      hooks.get('subagent/end')({
        id,
        stopReason,
        lastAssistantMessage: [{ type: 'text', text }],
      })
    },
  }
}

function tempState(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-team-continuity-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return join(dir, 'state.json')
}

test('持久名册在插件重载后恢复原成员会话，加席不会另建新队友', async t => {
  const stateFile = tempState(t)
  const first = createHarness({ stateFile })
  let state = await first.setSeats(2)
  await first.settleAll()
  state = first.snapshot()
  assert.equal(state.members.length, 1)
  const original = state.members[0]
  const file = JSON.parse(readFileSync(stateFile, 'utf8'))
  assert.equal(file.version, 1)
  assert.equal(file.teams[0].members[0].id, original.id)
  first.destroy()

  const second = createHarness({ stateFile })
  t.after(() => second.destroy())
  state = second.snapshot()
  assert.equal(state.desiredSeats, 2)
  assert.equal(state.actualSeats, 2)
  assert.equal(state.members.length, 1)
  assert.equal(state.members[0].id, original.id, '必须恢复持久化的真实子会话 id')
  assert.equal(state.members[0].display, original.display)
  assert.equal(state.members[0].status, 'idle')
  assert.equal(state.members[0].sessionShort, original.id.slice(0, 8))
  assert.equal(second.activations.length, 0, '重载后不能为已存在成员重新办理入职')

  const seatAgain = await second.setSeats(2)
  assert.equal(seatAgain.members[0].id, original.id)
  assert.equal(second.activations.length, 0)

  await second.startTask('请复用现有长期队友验证恢复后的会话。')
  await second.dispatch({
    title: '恢复后继续执行',
    instructions: '在原会话里确认上下文并给出简短结论。',
    context: '沿用原成员的持久会话和文件系统上下文。',
    assignee: original.id,
  })
  assert.equal(second.activations.length, 0)
  assert.equal(second.messages.length, 1)
  assert.equal(second.messages[0].memberId, original.id, 'sendMessage 必须投递到恢复的旧会话 id')
  const job = second.snapshot().jobs[0]
  assert.equal(job.status, 'running')
  second.endSubagent(original.id, '已在原会话完成恢复验证。')
  const receipt = await second.wait({ timeoutMs: 0 })
  assert.match(receipt, /已在原会话完成恢复验证/)
  assert.equal(second.snapshot().members[0].completedJobs, 1, '成员计数也应跨重载累计')
})

test('缩席将会话保留为长期待命成员，扩席优先回归而不新建或销毁', async t => {
  const h = createHarness()
  t.after(() => h.destroy())
  await h.setSeats(8)
  await h.settleAll()
  const originalIds = h.snapshot().members.map(member => member.id)
  assert.equal(originalIds.length, 7)

  let state = await h.setSeats(1)
  assert.equal(state.desiredSeats, 1)
  assert.equal(state.members.length, 0)
  assert.equal(state.actualSeats, 1, 'main agent remains')
  assert.equal(state.metrics.reserveMembers, 7)
  assert.equal(state.metrics.longTermMembers, 7)
  assert.deepEqual(state.reserve.map(member => member.id).sort(), [...originalIds].sort(), '待命池快照应保留每名成员的真实会话标识')
  assert.equal(state.reserve.every(member => member.status === 'parked'), true)
  assert.equal(state.reserve.every(member => typeof member.display === 'string' && member.display.length > 0), true)
  assert.equal(state.reserve.every(member => member.sessionShort === member.id.slice(0, 8)), true)
  assert.equal(state.reserve.every(member => member.completedJobs === 0), true)
  assert.equal(h.activations.some(activation => activation.disposed), false, '缩席不得销毁可续接的长期会话')

  state = await h.setSeats(8)
  assert.equal(h.activations.length, 7, '扩容只能复用原七个会话，不能新建')
  assert.deepEqual(state.members.map(member => member.id), originalIds)
  assert.equal(state.metrics.reserveMembers, 0)
  assert.deepEqual(state.reserve, [], '成员回到席位后不应继续出现在待命池')
  assert.equal(state.actualSeats, 8)
  assert.equal(state.members.every(member => member.status === 'idle' && member.reused), true)

  // 缩到 2 席后只留第一位，再回到 4 席应仍先取原班人马。
  await h.setSeats(2)
  const afterPark = await h.setSeats(4)
  assert.deepEqual(afterPark.members.map(member => member.id), originalIds.slice(0, 3))
  assert.equal(h.activations.length, 7)

  // 重启后，待命池也必须随名册恢复。
  const stateFile = tempState(t)
  const a = createHarness({ stateFile })
  await a.setSeats(4)
  await a.settleAll()
  const savedIds = a.snapshot().members.map(member => member.id)
  await a.setSeats(2)
  assert.equal(a.snapshot().metrics.reserveMembers, 2)
  a.destroy()
  const b = createHarness({ stateFile })
  t.after(() => b.destroy())
  assert.equal(b.snapshot().members.length, 1)
  assert.equal(b.snapshot().metrics.reserveMembers, 2)
  assert.equal(b.snapshot().reserve.length, 2)
  assert.deepEqual(b.snapshot().reserve.map(member => member.id).sort(), savedIds.slice(1).sort())
  assert.equal(b.snapshot().reserve.every(member => member.status === 'parked' && member.name.startsWith('tc-')), true)
  const restored = await b.setSeats(4)
  assert.deepEqual(restored.members.map(member => member.id), savedIds)
  assert.equal(b.activations.length, 0)
})

test('派单与回执使用有界精简交接卡，完整回执仍保留在任务记录', async t => {
  const h = createHarness()
  t.after(() => h.destroy())
  await h.setSeats(2)
  await h.settleAll()
  const member = h.snapshot().members[0]
  const original = '原始任务开头-' + '目标背景'.repeat(300) + '-原始任务结尾'
  const instructions = '执行要求开头-' + '详细步骤'.repeat(500) + '-执行要求结尾'
  const context = '交接背景开头-' + '历史上下文'.repeat(500) + '-交接背景结尾'
  await h.startTask(original)
  await h.dispatch({ title: '精简卡片验证', instructions, context, assignee: member.id })

  const outbound = h.messages[0].text
  const job = h.snapshot().jobs[0]
  assert.equal(job.handoff.id, 'HC-J1')
  assert.equal(job.handoff.from, '主代理')
  assert.equal(job.handoff.to, member.display)
  assert.ok(job.handoff.goal.length <= HANDOFF_GOAL_LIMIT)
  assert.ok(job.handoff.instructions.length <= HANDOFF_INSTRUCTIONS_LIMIT)
  assert.ok(job.handoff.context.length <= HANDOFF_CONTEXT_LIMIT)
  assert.equal(job.handoff.truncated, true)
  assert.ok(job.handoff.originalChars.context > job.handoff.context.length)
  assert.ok(outbound.length < original.length + instructions.length + context.length)
  assert.ok(outbound.includes('精简交接卡'))
  assert.ok(outbound.includes('执行要求开头-'), '保留开头目标，截断冗余尾部')
  assert.equal(outbound.includes('执行要求结尾'), false)

  const full = '交付结论开头：原生摘要已生成。\n' + '证据与实现细节。'.repeat(500) + '\n验收：全部通过。'
  h.endSubagent(member.id, full)
  const done = h.snapshot().jobs[0]
  assert.equal(done.result, full, '任务完整回执仍保留在记录中')
  assert.equal(done.card.id, 'RC-J1')
  assert.equal(done.card.fullChars, full.length)
  assert.equal(done.card.truncated, true)
  assert.ok(done.card.summary.length <= RECEIPT_CARD_LIMIT, '返回主代理的卡片必须有界')
  assert.match(done.card.headline, /交付结论开头/)
  const recall = await h.wait({ timeoutMs: 0 })
  assert.match(recall, /精简交接卡/)
  assert.ok(recall.includes('交付结论开头'))
  assert.ok(recall.includes('验收：全部通过'))
  assert.ok(recall.length < full.length, 'team_wait 不应把整份长文再次灌回主代理上下文')
  assert.match(recall, /完整回执/, '告知完整回执保留位置')
})
