/**
 * dsh-team-console — collaborative team engine.
 *
 * Only Node built-ins are imported here. The plugin lives outside the DSH
 * installation and talks to the running harness exclusively through services
 * injected by Cordis.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const DEFAULT_MAX_SEATS = 8
export const DEFAULT_SEATS = 2
export const MIN_SEATS = 1
export const MATE_NAMES = ['Atlas', 'Nova', 'Orbit', 'Quill', 'Ember', 'Vega', 'Lyra', 'Sable', 'Kite', 'Juno', 'Onyx', 'Muse']
export const TOOL_NAMES = ['team_dispatch', 'team_wait']
export const HANDOFF_GOAL_LIMIT = 360
export const HANDOFF_INSTRUCTIONS_LIMIT = 900
export const HANDOFF_CONTEXT_LIMIT = 1200
export const RECEIPT_CARD_LIMIT = 1400
export const STATE_VERSION = 1

/** Durable team roster and coordination cards live in DSH's own storage root. */
export function defaultStateFile() {
  return join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'storages', 'dsh-team-console', 'state.json')
}

const TERMINAL = new Set(['completed', 'failed', 'cancelled'])

/** Extract human-readable text from a DSH content-block array. */
export function blocksToText(blocks) {
  if (!Array.isArray(blocks)) return ''
  return blocks
    .filter(block => block && block.type === 'text' && typeof block.text === 'string')
    .map(block => block.text.trim())
    .filter(Boolean)
    .join('\n\n')
}

/** Trim long UI strings without leaving an unterminated astral character. */
export function clip(text, max) {
  const value = String(text ?? '')
  if (value.length <= max) return value
  return value.slice(0, Math.max(0, max - 1)) + '…'
}

/** Keep both the conclusion and the tail of a long handoff within budget. */
function digest(text, max) {
  const value = String(text ?? '').trim()
  if (value.length <= max) return value
  const head = Math.floor(max * 0.68)
  const tail = Math.max(0, max - head - 12)
  return `${value.slice(0, head).trimEnd()}\n…（已精简）…\n${value.slice(-tail).trimStart()}`
}

export function lastAssistantFromSession(session) {
  let events = []
  try {
    events = session?.snapshotEvents?.() ?? []
  } catch {
    return { seq: -1, text: '' }
  }
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event?.type !== 'assistant/message') continue
    const message = event.data?.message
    if (!message || message.role === 'user') continue
    const text = blocksToText(message.content)
    if (text) return { seq: Number(event.seq ?? index), text }
  }
  return { seq: -1, text: '' }
}

function positiveInt(value, fallback) {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

function delay(ms) {
  return new Promise(resolve => {
    const timer = setTimeout(resolve, ms)
    timer.unref?.()
  })
}

export class TeamOrchestrator {
  constructor(ctx, options = {}) {
    this.ctx = ctx
    this.teams = new Map()
    this.memberIndex = new Map()
    this.maxSeats = Math.min(32, Math.max(2, positiveInt(options.maxSeats ?? process.env.DSH_TEAM_MAX_SEATS, DEFAULT_MAX_SEATS)))
    this.defaultSeats = Math.min(this.maxSeats, Math.max(1, positiveInt(options.defaultSeats ?? process.env.DSH_TEAM_DEFAULT_SEATS, DEFAULT_SEATS)))
    this.stateFile = typeof options.stateFile === 'string' && options.stateFile.trim()
      ? options.stateFile
      : options.persist === true ? defaultStateFile() : null
    this.persistEnabled = this.stateFile !== null && options.persist !== false
    this.lastPersisted = ''
    this.disposed = false
    this.abort = new AbortController()
    this.options = options
    this.restoreState()
  }

  hydrateMember(raw, team) {
    if (!raw || typeof raw.id !== 'string' || raw.id.length === 0) return null
    const member = {
      id: raw.id,
      tempId: raw.tempId ?? raw.id,
      name: typeof raw.name === 'string' ? raw.name : `tc-${String(raw.display ?? 'mate').toLowerCase()}`,
      display: typeof raw.display === 'string' ? raw.display : '队友',
      status: 'idle',
      currentJob: null,
      completedJobs: positiveInt(raw.completedJobs, 0),
      failedJobs: positiveInt(raw.failedJobs, 0),
      joinedAt: Number.isFinite(raw.joinedAt) ? raw.joinedAt : Date.now(),
      activation: null,
      removed: false,
      warmDone: Promise.resolve(),
      resolveWarm() {},
      rejectWarm() {},
      liveStatus: 'idle',
      reused: Boolean(raw.reused),
      rejoinedCount: positiveInt(raw.rejoinedCount, 0),
      parkedAt: positiveInt(raw.parkedAt, 0),
    }
    this.memberIndex.set(member.id, { team, member })
    return member
  }

  /** Restore durable long-term sessions after a reload without re-hiring them. */
  restoreState() {
    if (!this.persistEnabled || !existsSync(this.stateFile)) return
    try {
      const raw = JSON.parse(readFileSync(this.stateFile, 'utf8'))
      if (!raw || raw.version !== STATE_VERSION || !Array.isArray(raw.teams)) return
      this.lastPersisted = readFileSync(this.stateFile, 'utf8')
      for (const saved of raw.teams) {
        if (!saved || typeof saved.leadId !== 'string' || saved.leadId.length === 0) continue
        if (this.teams.has(saved.leadId)) continue
        const team = {
          leadId: saved.leadId,
          desiredSeats: Math.min(this.maxSeats, Math.max(MIN_SEATS, positiveInt(saved.desiredSeats, this.defaultSeats))),
          members: [],
          reserve: [],
          jobs: [],
          events: [],
          task: null,
          leadStatus: 'idle',
          rev: positiveInt(saved.rev, 1),
          createdAt: Number.isFinite(saved.createdAt) ? saved.createdAt : Date.now(),
          jobSeq: positiveInt(saved.jobSeq, 0),
          eventSeq: positiveInt(saved.eventSeq, 0),
          taskSeq: positiveInt(saved.taskSeq, 0),
          nameSeq: positiveInt(saved.nameSeq, 0),
          displayCursor: positiveInt(saved.displayCursor, 0),
          dispatchCursor: positiveInt(saved.dispatchCursor, 0),
          pendingHires: 0,
          ensuring: null,
          lastError: null,
          lastSpawnErrorAt: 0,
        }
        this.teams.set(team.leadId, team)
        team.members = (Array.isArray(saved.members) ? saved.members : []).map(item => this.hydrateMember(item, team)).filter(Boolean)
        team.reserve = (Array.isArray(saved.reserve) ? saved.reserve : []).map(item => this.hydrateMember(item, team)).filter(Boolean)
        // A persisted reserve member must never collide with an active seat.
        const activeIds = new Set(team.members.map(member => member.id))
        team.reserve = team.reserve.filter(member => !activeIds.has(member.id))
        for (const member of team.members) this.memberIndex.set(member.id, { team, member })
        for (const member of team.reserve) this.memberIndex.set(member.id, { team, member })
        const now = Date.now()
        team.jobs = (Array.isArray(saved.jobs) ? saved.jobs : []).filter(job => job && typeof job.id === 'string').map(job => {
          const restored = {
            ...job,
            status: job.status === 'running' ? 'cancelled' : job.status,
            stopReason: job.status === 'running' ? 'interrupted' : job.stopReason,
            result: job.status === 'running' ? '插件重载，本次委派未能继续；队友会话已保留，可重新分派。' : job.result,
            finishedAt: job.status === 'running' ? now : job.finishedAt,
            delivered: job.status === 'running' ? true : Boolean(job.delivered),
            baselineSeq: Number.isFinite(job.baselineSeq) ? job.baselineSeq : -1,
            done: Promise.resolve(),
          }
          restored.resolveJob = () => {}
          return restored
        })
        team.events = (Array.isArray(saved.events) ? saved.events : []).filter(event => event && typeof event === 'object').slice(-100)
        if (saved.task && typeof saved.task === 'object') {
          team.task = {
            ...saved.task,
            stopGuards: positiveInt(saved.task.stopGuards, 0),
            remindedRunning: new Set(),
            remindedDelivery: new Set(),
          }
        }
        // Ensure generated names/ids can never collide with persisted history.
        team.nameSeq = Math.max(team.nameSeq, team.members.length + team.reserve.length)
        team.jobSeq = Math.max(team.jobSeq, ...team.jobs.map(job => positiveInt(String(job.id).replace(/^J/, ''), 0)))
        team.eventSeq = Math.max(team.eventSeq, ...team.events.map(event => positiveInt(String(event.id).replace(/^E/, ''), 0)))
        team.taskSeq = Math.max(team.taskSeq, positiveInt(String(team.task?.id ?? '').replace(/^T/, ''), 0))
      }
    } catch (error) {
      this.lastPersisted = ''
      try { this.ctx.logger?.warn?.('dsh-team-console: ignoring unreadable state file', error) } catch { /* optional */ }
    }
  }

  durableMember(member) {
    return {
      id: member.id,
      tempId: member.tempId ?? member.id,
      name: member.name,
      display: member.display,
      status: 'idle',
      completedJobs: member.completedJobs ?? 0,
      failedJobs: member.failedJobs ?? 0,
      joinedAt: member.joinedAt,
      reused: Boolean(member.reused),
      rejoinedCount: member.rejoinedCount ?? 0,
      parkedAt: member.parkedAt ?? 0,
    }
  }

  durableJob(job) {
    return {
      id: job.id,
      taskId: job.taskId,
      title: job.title,
      assigneeDisplay: job.assigneeDisplay,
      assigneeName: job.assigneeName,
      assigneeId: job.assigneeId,
      status: job.status,
      startedAt: job.startedAt,
      finishedAt: job.finishedAt,
      result: job.result,
      stopReason: job.stopReason,
      delivered: job.delivered,
      baselineSeq: job.baselineSeq ?? -1,
      handoff: job.handoff ?? null,
      card: job.card ?? null,
    }
  }

  persistState() {
    if (!this.persistEnabled || this.disposed) return
    try {
      const teams = [...this.teams.values()].map(team => ({
        id: team.id,
        leadId: team.leadId,
        desiredSeats: team.desiredSeats,
        rev: team.rev,
        createdAt: team.createdAt,
        jobSeq: team.jobSeq,
        eventSeq: team.eventSeq,
        taskSeq: team.taskSeq,
        nameSeq: team.nameSeq,
        displayCursor: team.displayCursor,
        dispatchCursor: team.dispatchCursor ?? 0,
        members: team.members.filter(member => member.id).map(member => this.durableMember(member)),
        reserve: team.reserve.map(member => this.durableMember(member)),
        jobs: team.jobs.map(job => this.durableJob(job)),
        events: team.events.slice(-100),
        task: team.task ? {
          id: team.task.id,
          prompt: team.task.prompt,
          createdAt: team.task.createdAt,
          finishedAt: team.task.finishedAt,
          status: team.task.status,
          stopGuards: team.task.stopGuards,
        } : null,
      }))
      const text = `${JSON.stringify({ version: STATE_VERSION, updatedAt: Date.now(), teams }, null, 2)}\n`
      if (text === this.lastPersisted) return
      mkdirSync(dirname(this.stateFile), { recursive: true })
      const temporary = `${this.stateFile}.${process.pid}.${randomUUID()}.tmp`
      writeFileSync(temporary, text, 'utf8')
      renameSync(temporary, this.stateFile)
      this.lastPersisted = text
    } catch (error) {
      try { this.ctx.logger?.warn?.('dsh-team-console: unable to persist state', error) } catch { /* optional */ }
    }
  }

  /** Wire events, dynamic prompt policy, model tools, and the browser API. */
  install() {
    this.ctx.systemPrompt.context({
      name: 'team-console:policy',
      order: 230,
      required: true,
      interpolate: false,
      text: assemble => this.promptContext(assemble),
    })
    this.registerTools()
    this.ctx.on('agent/pre-step', (payload, next) => this.onPreStep(payload, next))
    this.ctx.on('agent/turn-stopping', payload => this.onTurnStopping(payload))
    this.ctx.on('agent/status', payload => this.onAgentStatus(payload))
    this.ctx.on('subagent/end', info => this.onSubagentEnd(info))
    this.ctx.inject(['connection'], child => {
      child.effect(() => child.connection.fetch.register({
        path: '/api/dsh-team-console/state',
        methods: ['GET', 'POST'],
        requestBody: 'buffered',
        fetch: request => this.routeState(request),
      }), 'dsh-team-console: state route')
      child.effect(() => child.connection.fetch.register({
        path: '/api/dsh-team-console/seats',
        methods: ['POST'],
        requestBody: 'buffered',
        fetch: request => this.routeSeats(request),
      }), 'dsh-team-console: seats route')
    })
    this.ctx.effect(() => () => {
      this.disposed = true
      this.abort.abort()
      for (const team of this.teams.values()) {
        for (const member of [...team.members, ...team.reserve]) {
          member.removed = true
          member.rejectWarm?.(new Error('团队控制台插件已卸载'))
          if (team.members.includes(member)) {
            try { member.activation?.dispose?.()?.catch?.(() => {}) } catch { /* already settled */ }
          }
        }
      }
      this.teams.clear()
      this.memberIndex.clear()
    }, 'dsh-team-console: lifecycle')
  }

  isRoot(agent) {
    if (!agent || typeof agent !== 'object') return false
    const header = agent.session?.header
    if (header && (header.origin === 'subagent' || header.parentSession)) return false
    return typeof agent.id === 'string' && agent.id.length > 0
  }

  getOrCreateTeam(leadId) {
    const existing = this.teams.get(leadId)
    if (existing) return existing
    const agent = this.ctx.agents.get(leadId)
    if (!this.isRoot(agent)) return null
    const team = {
      id: leadId,
      leadId,
      desiredSeats: this.defaultSeats,
      members: [],
      reserve: [],
      jobs: [],
      events: [],
      task: null,
      leadStatus: agent.status ?? 'idle',
      rev: 1,
      createdAt: Date.now(),
      jobSeq: 0,
      eventSeq: 0,
      taskSeq: 0,
      nameSeq: 0,
      displayCursor: 0,
      dispatchCursor: 0,
      pendingHires: 0,
      ensuring: null,
      lastError: null,
      lastSpawnErrorAt: 0,
    }
    this.teams.set(leadId, team)
    return team
  }

  liveTeam(agent) {
    if (!agent || typeof agent.id !== 'string') return null
    if (this.memberIndex.has(agent.id)) return null
    const team = this.teams.get(agent.id) ?? (this.isRoot(agent) ? this.getOrCreateTeam(agent.id) : null)
    if (!team || team.leadId !== agent.id) return null
    return team
  }

  addEvent(team, event) {
    const entry = {
      id: `E${++team.eventSeq}`,
      at: Date.now(),
      kind: 'notice',
      from: '控制台',
      to: '团队',
      title: '',
      text: '',
      ...event,
    }
    team.events.push(entry)
    if (team.events.length > 100) team.events.splice(0, team.events.length - 100)
    team.rev += 1
    this.persistState()
    return entry
  }

  setError(team, error, { spawn = false } = {}) {
    const message = error instanceof Error ? error.message : String(error)
    team.lastError = clip(message, 500) || '未知错误'
    if (spawn) team.lastSpawnErrorAt = Date.now()
    team.rev += 1
    this.persistState()
    return message
  }

  // ───────────────────────────── prompt policy ─────────────────────────────

  promptContext(assemble) {
    try {
      const session = assemble?.session
      const sessionId = session?.id ?? session?.header?.id
      if (typeof sessionId !== 'string' || sessionId.length === 0) return ''
      const ref = this.memberIndex.get(sessionId)
      if (ref && !ref.member.removed && ref.team.members.includes(ref.member)) return this.workerPolicy(ref.member, ref.team)
      const agent = this.ctx.agents.get(sessionId)
      let team = this.teams.get(sessionId)
      if (!team) {
        if (!this.isRoot(agent)) return ''
        team = this.getOrCreateTeam(sessionId)
      }
      if (!team) return ''
      if (team.desiredSeats > 1) this.kickEnsure(team)
      return this.leadPolicy(team)
    } catch (error) {
      // Prompt assembly must never break the user's conversation.
      try { this.ctx.logger?.warn?.('dsh-team-console prompt error:', error) } catch { /* logging is optional */ }
      return ''
    }
  }

  leadPolicy(team) {
    const mates = team.members
    const reserveCount = team.reserve?.length ?? 0
    const roster = mates.length === 0
      ? 'none hired yet'
      : mates.map(member => `${member.display} ${member.status}`).join(', ')
    const taskLine = team.task
      ? `\nCurrent task: ${JSON.stringify(clip(team.task.prompt, 220))} (${team.task.status}).`
      : ''
    const errorLine = team.lastError ? `\nLast team error: ${clip(team.lastError, 220)}` : ''
    if (team.desiredSeats <= 1) {
      return [
        '## DSH Team Console — 主代理工作模式',
        `启用中；目标总席位 = 1（仅主代理）。当前 roster: ${roster}.${taskLine}${errorLine}`,
        '现在是单代理模式：直接独立完成用户任务。不要调用 team_dispatch（它会被拒绝，因为无队友席位）。',
        '如果用户在任务中途把控制台席位增加到 2 或以上，后续步骤会收到按需协作协议；已有队友交付仍需整合，但席位增加不构成必须委派的理由。',
      ].join('\n')
    }
    if (team.task?.status === 'done') {
      return [
        '## DSH Team Console — 主代理收尾阶段',
        `目标总席位 = ${team.desiredSeats}；当前 roster: ${roster}.${taskLine}${errorLine}`,
        '当前任务已经结算。不要为已结算任务新增委派或继续调用 team_wait；请核对、整合已收取的交付并给出最终答复。',
        '用户发来下一条任务时，任务会重置为 active，并重新评估全局多 Agent 启用条件。',
      ].join('\n')
    }
    return [
      '## DSH Team Console — 主代理协作协议（按需启用）',
      `目标总席位 = ${team.desiredSeats}（1 个受保护的主代理 + ${team.desiredSeats - 1} 个队友上限）。当前队友 roster: ${roster}；正在入职: ${team.pendingHires}；长期待命池: ${reserveCount}。${taskLine}${errorLine}`,
      '你是唯一的主代理和最终负责人。队友席位是可用容量，不是必须委派的理由。遵守全局 AGENTS.md 的「多 Agent：默认单代理，按需启用」规则，并优先于任何鼓励并行或使用席位的说法：',
      '- 默认由你直接完成。只有用户在当前任务中明确要求启用多 Agent（包括“1+7”）时才可直接启用。',
      '- 未经用户明确要求，必须同时满足以下三项才能委派：',
      '  1. 至少有两个可以同时推进的独立工作流，而不是把同一份分析拆成多个角色。',
      '  2. 确有并行收益：需要修改至少 3 个生产文件、跨至少 2 个模块，并有独立验证面；或者你预计单代理会超过 30 次工具调用，且委派能显著缩短总耗时。',
      '  3. 节省的时间值得新增上下文、重复读取和协调成本；没有明确收益时保持单代理。',
      '- 以下情况一律不启用：问答和解释、读图或数据分析、方案设计、配置调整、单文件修改、小脚本、单模块修复，以及仅仅因为任务“重要”“复杂”或预计耗时较长。不得把“需要独立验收”本身当作启用理由。',
      '- 不满足条件时直接独立完成，不调用 team_dispatch，也不要为了占用空闲席位而制造委派；无需为说明单代理理由而额外调用工具。',
      '- 启用后的预算与分工：用户未明确指定人数时最多使用 2 个真实队友，即使更多席位待命；只有用户明确要求“1+7”等人数时才扩大。先做必要基线，再分配互不重叠的文件范围和单一交付物。每次委派只给最少必要输入、文件范围、验收点和输出上限；简单检索或整理优先轻量模型，确需推理时再考虑更强模型（当前委派接口不能指定模型时按宿主可用模型执行）。',
      '- 主代理亲自审查、整合并运行相关测试；只有高风险改动才增加一次独立验收，不重复测试或委派。',
      '协作规则：',
      '1. 只用 team_dispatch / team_wait 管理本团队的委派与交接；不要为本团队调用内置 subagent、subagent_fork 或 send_message 绕过控制台。',
      '2. 每次 team_dispatch 都写清 title、instructions 和 context。context 是给队友的自包含交接包：原始目标、范围/可写文件、约束、已确认事实、期望产出。传递结论与证据，不传递隐藏思维链。',
      '3. 团队共享同一工作区和文件系统。并行写任务必须拆成不重叠文件范围；不要同时改同一文件。',
      '4. 分派后先做不重叠的工作，或尽快调用 team_wait 等待并收取交付（可在等待期间让出执行）。队友完成后，其交付会显示在 team_wait 结果里。',
      '5. 收到交付后亲自核对关键事实和测试，整合结果；需要修改就用 team_dispatch 给空闲队友新一轮清晰指令。不要把队友的未经核验的声明当作已验证结论。',
      '6. 若 team_dispatch 提示队友正忙、尚无席位或入职中，按提示调用 team_wait 或先做自己的部分。席位随时可能被用户调整：变为 1 时立即停止新增委派；已开工的队友可能被移除，不要假设其仍在运行。',
    ].join('\n')
  }

  workerPolicy(member, team) {
    return [
      '## DSH Team Console — 队友协议',
      `你是队友“${member.display}”（@${member.name}）。主代理（会话 ${team.leadId}）是团队负责人。`,
      '只完成通过收件箱交给你的任务；不要创建或委派子代理，不要调用 team_dispatch 或 team_wait（仅主代理可用）。',
      '需要主代理知道的事项放在最终交付里。交付要自包含、简洁、可核验：完成情况、实际改动/文件、证据或检查结果、未解决问题、下一步所需上下文。不要输出隐藏思维链。',
    ].join('\n')
  }

  // ───────────────────────────── workforce ─────────────────────────────

  kickEnsure(team, force = false) {
    if (this.disposed || !team || this.teams.get(team.leadId) !== team) return
    this.ensureWorkforce(team, force).catch(error => this.setError(team, error, { spawn: true }))
  }

  ensureWorkforce(team, force = false) {
    if (this.disposed || !team || this.teams.get(team.leadId) !== team) return Promise.resolve()
    if (team.ensuring) return team.ensuring
    if (team.desiredSeats <= 1) return Promise.resolve()
    if (!force && team.lastSpawnErrorAt && Date.now() - team.lastSpawnErrorAt < 4000) return Promise.resolve()
    const target = team.desiredSeats - 1
    const run = (async () => {
      let failures = 0
      while (!this.disposed
        && this.teams.get(team.leadId) === team
        && team.members.length + team.pendingHires < target
        && failures < 1) {
        if (team.reserve.length > 0) {
          if (this.activateReserve(team)) continue
        }
        const started = await this.spawnMember(team)
        if (!started) failures += 1
      }
    })().catch(error => {
      this.setError(team, error, { spawn: true })
    }).finally(() => {
      if (team.ensuring === run) team.ensuring = null
    })
    team.ensuring = run
    return run
  }

  /** Bring a durable, previously parked teammate back into the active seats. */
  activateReserve(team) {
    const member = team.reserve.pop()
    if (!member) return false
    member.removed = false
    member.status = 'idle'
    member.liveStatus = 'idle'
    member.currentJob = null
    member.parkedAt = 0
    member.reused = true
    member.rejoinedCount = (member.rejoinedCount ?? 0) + 1
    team.members.push(member)
    this.memberIndex.set(member.id, { team, member })
    this.addEvent(team, {
      kind: 'seat',
      from: '控制台',
      to: member.display,
      title: `↻ ${member.display} 重新加入编队`,
      text: `复用原有长期会话，保留历史上下文与交付记录；固定成员无需重新入职。`,
    })
    this.persistState()
    return true
  }

  async spawnMember(team) {
    const lead = this.ctx.agents.get(team.leadId)
    if (!this.isRoot(lead)) {
      this.setError(team, '主代理已离线，无法创建队友。', { spawn: true })
      return false
    }
    const display = MATE_NAMES[team.displayCursor % MATE_NAMES.length]
    team.displayCursor += 1
    team.nameSeq += 1
    const suffix = Math.random().toString(36).slice(2, 5).padEnd(3, '0')
    const name = `tc-${display.toLowerCase()}-${team.nameSeq}${suffix}`
    const token = `pending-${team.nameSeq}-${suffix}`
    let resolveWarm
    let rejectWarm
    const warmDone = new Promise((resolve, reject) => {
      resolveWarm = () => resolve(member)
      rejectWarm = reject
    })
    warmDone.catch(() => {})
    const member = {
      id: null,
      tempId: token,
      name,
      display,
      status: 'warming',
      currentJob: null,
      completedJobs: 0,
      failedJobs: 0,
      joinedAt: Date.now(),
      activation: null,
      removed: false,
      warmDone,
      resolveWarm,
      rejectWarm,
      liveStatus: 'idle',
      reused: false,
      rejoinedCount: 0,
      parkedAt: 0,
    }
    team.members.push(member)
    team.pendingHires += 1
    team.rev += 1
    this.persistState()
    let activation
    try {
      activation = await this.ctx.subagents.startActivation({
        provider: 'spawn',
        label: `团队 · ${display}`,
        name,
        parent: lead,
        prompt: [{ type: 'text', text: `你是 DSH 团队新加入的队友“${display}”。这是入职握手：现在不要调用任何工具，也不要开始工作。只回复一句：${display} 已就位，等待主代理分派。` }],
        signal: this.abort.signal,
        delivery: 'caller',
      })
    } catch (error) {
      team.pendingHires = Math.max(0, team.pendingHires - 1)
      member.removed = true
      member.status = 'error'
      const index = team.members.indexOf(member)
      if (index >= 0) team.members.splice(index, 1)
      rejectWarm(error instanceof Error ? error : new Error(String(error)))
      this.setError(team, `无法为 ${display} 创建队友会话：${error instanceof Error ? error.message : String(error)}`, { spawn: true })
      return false
    }
    team.pendingHires = Math.max(0, team.pendingHires - 1)
    if (member.removed || this.disposed || this.teams.get(team.leadId) !== team) {
      try { await activation.dispose?.() } catch { /* already gone */ }
      return true
    }
    member.id = String(activation.childId)
    member.activation = activation
    this.memberIndex.set(member.id, { team, member })
    team.rev += 1
    this.persistState()
    Promise.resolve(activation.result).then(result => {
      if (member.activation === activation) member.activation = null
      if (member.removed || this.disposed) return
      if (member.status !== 'warming') return
      if (result?.stopReason === 'completed') {
        member.status = 'idle'
        member.resolveWarm()
        this.addEvent(team, {
          kind: 'notice',
          from: display,
          to: '主代理',
          title: `${display} 已就位`,
          text: `完成入职握手，等待主代理分派任务。`,
        })
      } else {
        member.status = 'error'
        member.failedJobs += 1
        const message = `队友 ${display} 入职失败：${result?.stopReason ?? 'unknown'}`
        this.setError(team, message)
        member.rejectWarm(new Error(message))
      }
    }).catch(error => {
      if (member.activation === activation) member.activation = null
      if (member.removed || this.disposed) return
      if (member.status === 'warming') {
        member.status = 'error'
        this.setError(team, `队友 ${display} 入职异常：${error instanceof Error ? error.message : String(error)}`)
        member.rejectWarm(error instanceof Error ? error : new Error(String(error)))
      }
    })
    return true
  }

  /** Remove surplus non-lead seats, preferring idle seats and then the newest. */
  rebalanceMembers(team) {
    const target = Math.max(0, team.desiredSeats - 1)
    while (team.members.length > target) {
      const candidates = team.members.filter(member => member.status !== 'working')
      const pool = candidates.length > 0 ? candidates : team.members
      const victim = pool[pool.length - 1]
      if (!victim.id) {
        // A warming placeholder has no durable session to keep yet.
        this.removeMember(team, victim, `席位缩减为 ${team.desiredSeats} 人`)
      } else {
        this.parkMember(team, victim, `席位缩减为 ${team.desiredSeats} 人`)
      }
    }
  }

  /** Keep a long-term teammate's session alive in the durable reserve pool. */
  parkMember(team, member, reason) {
    const index = team.members.indexOf(member)
    if (index < 0) return
    team.members.splice(index, 1)
    member.status = 'parked'
    member.parkedAt = Date.now()
    member.liveStatus = 'idle'
    if (!team.reserve.includes(member)) team.reserve.push(member)
    const job = member.currentJob
    let cancelled = ''
    if (job && job.status === 'running') {
      job.status = 'cancelled'
      job.stopReason = 'aborted'
      job.result = `本次委派已取消：${reason}。队友会话保留，可稍后重新分派。`
      job.finishedAt = Date.now()
      job.delivered = false
      member.currentJob = null
      cancelled = `；关联任务 ${job.id}「${job.title}」已取消。`
      job.resolveJob?.(job)
    }
    try {
      if (member.id) this.ctx.subagents.interrupt(member.id, { kind: 'user' })
    } catch (error) {
      this.setError(team, `暂停 ${member.display} 时出错：${error instanceof Error ? error.message : String(error)}`)
    }
    this.addEvent(team, {
      kind: 'seat',
      from: '控制台',
      to: member.display,
      title: `⏸ ${member.display} 转为长期待命`,
      text: `${reason}；保留原有子会话、上下文和交付累计，不销毁队友。需要时扩席会优先复用。${cancelled}`,
    })
    this.persistState()
  }

  removeMember(team, member, reason) {
    const index = team.members.indexOf(member)
    if (index < 0) return
    team.members.splice(index, 1)
    member.removed = true
    member.status = 'terminating'
    if (member.id) this.memberIndex.delete(member.id)
    const job = member.currentJob
    if (job && job.status === 'running') {
      job.status = 'cancelled'
      job.stopReason = 'aborted'
      job.result = `本次委派已取消：${reason}。`
      job.finishedAt = Date.now()
      job.delivered = false
      member.currentJob = null
      job.resolveJob?.(job)
    }
    member.rejectWarm?.(new Error(`队友已被移除：${reason}`))
    try {
      if (member.activation) {
        const activation = member.activation
        member.activation = null
        Promise.resolve(activation.dispose?.()).catch(() => {})
      } else if (member.id) {
        this.ctx.subagents.interrupt(member.id, { kind: 'user' })
      }
    } catch (error) {
      this.setError(team, `停止 ${member.display} 时出错：${error instanceof Error ? error.message : String(error)}`)
    }
    this.addEvent(team, {
      kind: 'seat',
      from: '控制台',
      to: member.display,
      title: `− ${member.display} 已移出编队`,
      text: reason + (job ? `；关联任务 ${job.id}「${job.title}」已取消。` : '。'),
    })
    this.persistState()
  }

  async setSeats(leadId, seats) {
    if (typeof leadId !== 'string' || leadId.length === 0) return { ok: false, error: '缺少会话标识。' }
    const agent = this.ctx.agents.get(leadId)
    if (!this.isRoot(agent)) return { ok: false, error: '当前会话的主代理不在线，无法调整编队。' }
    if (!Number.isInteger(seats) || seats < MIN_SEATS || seats > this.maxSeats) {
      return { ok: false, error: `席位数必须是 ${MIN_SEATS}–${this.maxSeats} 的整数。` }
    }
    const team = this.getOrCreateTeam(leadId)
    if (!team) return { ok: false, error: '当前会话不是主代理会话。' }
    const previous = team.desiredSeats
    team.desiredSeats = seats
    team.lastSpawnErrorAt = 0
    team.lastError = null
    team.rev += 1
    if (previous !== seats) {
      this.addEvent(team, {
        kind: 'seat',
        from: '控制台',
        to: '主代理',
        title: seats === 1 ? '切换为单代理模式' : previous === 1 ? `启用协作模式 · ${seats} 席` : `席位调整为 ${seats} 人`,
        text: seats === 1
          ? '保留主代理；其余长期队友转入待命池，会话和上下文保留，后续任务由主代理独立完成或按需分派。'
          : `主代理继续保留并负责协调，队友席位上限 ${seats - 1} 个；优先复用长期队员，调整即时生效。`,
      })
    }
    this.rebalanceMembers(team)
    this.persistState()
    if (seats > 1) await this.ensureWorkforce(team, true)
    return { ok: true, state: this.snapshot(leadId) }
  }

  // ───────────────────────────── lifecycle / task ─────────────────────────────

  async onPreStep(payload, next) {
    try {
      const agent = payload?.agent
      if (agent && !this.memberIndex.has(agent.id)) {
        const team = this.liveTeam(agent)
        if (team) {
          const human = (payload.messages ?? []).filter(message => message?.source?.kind === 'user')
          if (human.length > 0) {
            const prompt = human.map(message => blocksToText(message.content)).filter(Boolean).join('\n\n') || '（用户发送了非文本内容）'
            this.startTask(team, prompt)
            if (team.desiredSeats > 1) this.kickEnsure(team, true)
          }
        }
      }
    } catch (error) {
      try { this.ctx.logger?.warn?.('dsh-team-console pre-step error:', error) } catch { /* optional */ }
    }
    return next()
  }

  startTask(team, prompt) {
    team.task = {
      id: `T${++team.taskSeq}`,
      prompt: prompt.slice(0, 8000),
      createdAt: Date.now(),
      finishedAt: null,
      status: 'active',
      stopGuards: 0,
      remindedRunning: new Set(),
      remindedDelivery: new Set(),
    }
    team.rev += 1
    this.persistState()
  }

  onAgentStatus(payload) {
    try {
      const agent = payload?.agent
      const status = payload?.status
      if (!agent) return
      const team = this.teams.get(agent.id)
      if (team) {
        team.leadStatus = status
        if (status === 'running' && team.task?.status === 'done') {
          const waiting = team.jobs.some(job => job.taskId === team.task.id && (job.status === 'running' || !job.delivered))
          if (waiting) {
            team.task.status = 'active'
            team.task.finishedAt = null
          }
        }
        if (status === 'idle' && team.task?.status === 'active') {
          team.task.status = 'done'
          team.task.finishedAt = Date.now()
        }
        team.rev += 1
        this.persistState()
      }
      const ref = this.memberIndex.get(agent.id)
      if (ref) {
        ref.member.liveStatus = status
        ref.team.rev += 1
      }
    } catch { /* status observers must stay quiet */ }
  }

  onTurnStopping(payload) {
    try {
      const agent = payload?.agent
      if (!agent || this.memberIndex.has(agent.id)) return
      const team = this.teams.get(agent.id)
      const task = team?.task
      if (!team || !task || task.status !== 'active' || team.desiredSeats <= 1) return
      if (task.prompt.trim().length < 12) return
      const jobs = team.jobs.filter(job => job.taskId === task.id)
      const running = jobs.filter(job => job.status === 'running')
      // No delegation is a valid choice under the on-demand policy. Only
      // coordinate jobs the lead has actually started; never steer a solo run
      // merely because idle teammates are available.
      if (jobs.length === 0) return
      const freshRunning = running.filter(job => !task.remindedRunning.has(job.id))
      if (freshRunning.length > 0) {
        for (const job of running) task.remindedRunning.add(job.id)
        task.stopGuards += 1
        this.steer(agent, team, `【Team Console 协调守护】还有 ${running.length} 项队友任务正在执行（${running.map(job => `${job.id} ${job.title} → ${job.assigneeDisplay}`).join('；')}）。请调用 team_wait 等待并收取交付（你可以在等待期间让出执行），不要忽略队友的结果。`)
        return
      }
      // A timeout from team_wait is not a delivery. Keep the lead on the task
      // while teammates are still running, so a final answer cannot strand a
      // handoff that arrives a moment later.
      if (running.length > 0 && task.stopGuards < 12) {
        task.stopGuards += 1
        this.steer(agent, team, `【Team Console 协调守护】${running.map(job => `${job.id} ${job.title} → ${job.assigneeDisplay}`).join('；')} 仍在执行，尚未交付。请继续用 team_wait 等待，收到交付并核对后再向用户最终答复。`)
        return
      }
      const undelivered = jobs.filter(job => TERMINAL.has(job.status) && !job.delivered)
      const freshDelivery = undelivered.filter(job => !task.remindedDelivery.has(job.id))
      if (freshDelivery.length > 0 && task.stopGuards < 4) {
        for (const job of undelivered) task.remindedDelivery.add(job.id)
        task.stopGuards += 1
        this.steer(agent, team, `【Team Console 协调守护】已有 ${undelivered.length} 项交付尚未收取（${undelivered.map(job => `${job.id} ${job.title} ← ${job.assigneeDisplay}`).join('；')}）。请先调用 team_wait 读取交付内容，核对、整合后再给用户最终答复。`)
      }
    } catch (error) {
      try { this.ctx.logger?.warn?.('dsh-team-console guard error:', error) } catch { /* optional */ }
    }
  }

  steer(agent, team, text) {
    try {
      agent.steer({
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text }],
        source: { kind: 'team-console', form: 'notice' },
      })
      this.addEvent(team, { kind: 'notice', from: '协调守护', to: '主代理', title: '已提醒主代理推进协作', text: clip(text, 600) })
    } catch (error) {
      this.setError(team, `无法提醒主代理：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  // ───────────────────────────── tools ─────────────────────────────

  registerTools() {
    const render = (_args, value) => [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }]
    const output = { schema: { type: 'string' }, render }
    this.ctx.tools.register({
      name: 'team_dispatch',
      description: '主代理专用，按需使用。先按全局 AGENTS.md 判断：席位空闲或任务较长不代表应当并行；未获用户明确启用时，仅在同时具备两个以上可并行独立工作流、满足文件/模块/工具调用门槛且收益覆盖协调成本时，才把一项自包含子任务委派给空闲队友。调用即创建一次可追踪的委派并唤醒队友，不等待完成，随后用 team_wait 收取交付。必须写清 title、instructions 和自包含 context。单代理、无空闲队友或参数无效时会报错并说明原因。',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title: { type: 'string', description: '简短任务标题，例如「实现登录接口并补单元测试」。' },
          instructions: { type: 'string', description: '给队友的具体步骤、交付物和验收标准。' },
          context: { type: 'string', description: '上下文交接包：原始目标、已知事实/证据、相关文件、约束、已完成/未完成边界。不要粘贴隐藏思维链。' },
          assignee: { type: 'string', description: '可选。队友显示名、代理名或会话 id；省略时由控制台选择最合适的空闲队友。' },
          originalTask: { type: 'string', description: '可选。用户原始任务的浓缩版；省略时使用最近一条用户任务。' },
        },
        required: ['title', 'instructions', 'context'],
      },
      output,
      execute: async (args, exec) => this.toolDispatch(args, exec),
    })
    this.ctx.tools.register({
      name: 'team_wait',
      description: '主代理专用。查看并收取队友的交付结果。无 jobIds 时选择当前任务中仍在运行或已完成但尚未收取的委派；有运行中的委派时最多等待 timeoutMs 直到任一项结束。返回每项的状态和完整交付文本，并把已结束项标记为已收取。队友仍在执行时可先做自己的工作后再收取。',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          jobIds: { type: 'array', items: { type: 'string' }, description: '可选。要查看的委派编号列表，例如 ["J1","J2"]。' },
          timeoutMs: { type: 'integer', description: '可选。等待任一项交付的最长毫秒数，0–30000，默认 15000；0 表示只查看当前状态。' },
        },
        required: [],
      },
      output,
      execute: async (args, exec) => this.toolWait(args, exec),
    })
  }

  requireLead(exec) {
    const agent = exec?.agent
    if (!agent || typeof agent.id !== 'string') throw new Error('team_dispatch / team_wait 只能由当前主代理调用。')
    if (this.memberIndex.has(agent.id)) throw new Error('队友不能调用此工具；请在你的最终交付中把结果或阻塞交还主代理。')
    const team = this.liveTeam(agent)
    if (!team) throw new Error('当前调用者不是 Team Console 的主代理，无法操作编队。')
    return { agent, team }
  }

  async toolDispatch(args, exec) {
    const { agent, team } = this.requireLead(exec)
    if (!args || typeof args !== 'object') throw new Error('team_dispatch 参数无效。')
    const title = typeof args.title === 'string' ? args.title.trim() : ''
    const instructions = typeof args.instructions === 'string' ? args.instructions.trim() : ''
    const context = typeof args.context === 'string' ? args.context.trim() : ''
    if (!title || !instructions || !context) throw new Error('team_dispatch 需要非空的 title、instructions 和 context。')
    if (team.desiredSeats <= 1) throw new Error('当前是单代理模式（仅主代理）。请独立完成任务；只有用户在团队控制台增加席位后才能 team_dispatch。')
    await this.ensureWorkforce(team, true)
    const wanted = typeof args.assignee === 'string' && args.assignee.trim() && args.assignee.trim().toLowerCase() !== 'auto'
      ? args.assignee.trim().toLowerCase()
      : null
    let member
    if (wanted) {
      member = team.members.find(item => !item.removed && (
        item.id?.toLowerCase() === wanted
        || item.name.toLowerCase() === wanted
        || item.display.toLowerCase() === wanted
        || item.display.toLowerCase().replace(/^@/, '') === wanted.replace(/^@/, '')
      ))
      if (!member) {
        const available = team.members.filter(item => !item.removed).map(item => `${item.display}(${item.status})`).join('、') || '无'
        throw new Error(`找不到队友 ${JSON.stringify(args.assignee)}。当前成员：${available}。可省略 assignee 让控制台自动选择。`)
      }
    } else {
      // Prefer genuinely available long-term teammates in round-robin order.
      // Parked members never receive work until a seat is restored.
      const count = team.members.length
      for (let offset = 0; offset < count; offset += 1) {
        const cursor = ((team.dispatchCursor ?? 0) + offset) % count
        const candidate = team.members[cursor]
        if (!candidate.removed && candidate.status === 'idle') {
          member = candidate
          team.dispatchCursor = (cursor + 1) % Math.max(1, count)
          break
        }
      }
      member ??= team.members.find(item => !item.removed && item.status === 'warming')
    }
    if (!member) {
      const roster = team.members.filter(item => !item.removed).map(item => `${item.display}(${item.statusLabel ?? item.status})`).join('、') || '尚无可用队友'
      const hint = team.lastError ? `最近错误：${team.lastError}` : '所有队友可能都在执行任务。'
      throw new Error(`当前没有空闲队友可分派（${roster}）。${hint} 请先调用 team_wait 等待已有任务完成并释放队友，或自己处理更多工作。`)
    }
    if (member.status === 'error') throw new Error(`队友 ${member.display} 状态异常，无法接单。请等待控制台重新编队或自己处理。`)
    if (member.status === 'warming') {
      try {
        await this.awaitWithAbort(member.warmDone, exec.signal, 30000)
      } catch (error) {
        throw new Error(`等待 ${member.display} 入职失败：${error instanceof Error ? error.message : String(error)}。请稍后重试或自己处理。`)
      }
    }
    if (member.removed || !team.members.includes(member)) throw new Error(`队友 ${member.display} 已被移出编队（席位可能刚被缩减），本次未分派。请检查最新席位。`)
    if (member.currentJob && member.currentJob.status === 'running') {
      throw new Error(`队友 ${member.display} 正忙（${member.currentJob.id} ${member.currentJob.title}）。请先 team_wait，或分派给其他空闲队友。`)
    }
    if (member.status !== 'idle') throw new Error(`队友 ${member.display} 暂时不可接单（状态：${member.status}）。请稍后重试。`)
    const baseline = this.lastAssistantSeq(member.id)
    const startedAt = Date.now()
    const originalTask = typeof args.originalTask === 'string' && args.originalTask.trim()
      ? args.originalTask.trim()
      : team.task?.prompt ?? '（尚未记录到原始用户消息；请以交接包和 instructions 为准）'
    const job = {
      id: `J${++team.jobSeq}`,
      taskId: team.task?.id ?? null,
      title: clip(title, 160),
      assigneeDisplay: member.display,
      assigneeName: member.name,
      assigneeId: member.id,
      status: 'running',
      startedAt,
      finishedAt: null,
      result: null,
      stopReason: null,
      delivered: false,
      baselineSeq: baseline,
      handoff: {
        id: `HC-J${team.jobSeq}`,
        from: '主代理',
        to: member.display,
        title: clip(title, 160),
        goal: clip(originalTask, HANDOFF_GOAL_LIMIT),
        instructions: clip(instructions, HANDOFF_INSTRUCTIONS_LIMIT),
        context: clip(context, HANDOFF_CONTEXT_LIMIT),
        originalChars: { goal: originalTask.length, instructions: instructions.length, context: context.length },
        truncated: originalTask.length > HANDOFF_GOAL_LIMIT || instructions.length > HANDOFF_INSTRUCTIONS_LIMIT || context.length > HANDOFF_CONTEXT_LIMIT,
        createdAt: startedAt,
      },
      card: null,
    }
    job.done = new Promise(resolve => { job.resolveJob = resolve })
    team.jobs.push(job)
    if (team.jobs.length > 80) team.jobs.splice(0, team.jobs.length - 80)
    member.currentJob = job
    member.status = 'working'
    const prompt = this.buildWorkerPrompt(team, member, job)
    team.rev += 1
    this.persistState()
    try {
      await this.ctx.subagents.sendMessage(agent, member.id, [{ type: 'text', text: prompt }], { signal: exec.signal })
    } catch (error) {
      member.currentJob = null
      if (!member.removed) member.status = 'idle'
      job.status = 'failed'
      job.stopReason = 'error'
      job.result = `启动失败：${error instanceof Error ? error.message : String(error)}`
      job.finishedAt = Date.now()
      job.delivered = true
      job.card = this.makeReceiptCard(job, job.result)
      job.resolveJob(job)
      this.setError(team, `无法唤醒队友 ${member.display}：${error instanceof Error ? error.message : String(error)}`)
      this.persistState()
      throw new Error(`分派 ${job.id} 给 ${member.display} 失败：${error instanceof Error ? error.message : String(error)}。队友仍保留，可重试。`)
    }
    this.addEvent(team, {
      kind: 'delegate',
      from: '主代理',
      to: member.display,
      title: `${job.id} · ${job.title}`,
      text: `已生成 ${job.handoff.id} 精简交接卡（${job.handoff.truncated ? '长文已按预算精简' : '原始长度在预算内'}）。\n执行要求：${job.handoff.instructions}\n\n交接上下文：${job.handoff.context}`,
      handoffId: job.handoff.id,
    })
    this.watchJobFallback(team, member, job)
    this.setErrorSilently(team, null)
    return [
      `已分派 ${job.id} 给队友 ${member.display}（@${member.name}），状态 running。`,
      `标题：${job.title}`,
      `交接已记录。现在不要等待调用返回：先做你负责的或独立的部分，然后调用 team_wait 收取 ${job.id} 的交付。`,
    ].join('\n')
  }

  buildWorkerPrompt(team, member, job) {
    const card = job.handoff
    return [
      `你是队友“${member.display}”（@${member.name}），不是主代理。主代理已向你分派一次 Team Console 委派。`,
      `委派编号：${job.id}`,
      `任务标题：${job.title}`,
      '',
      `## ${card.id} · 精简交接卡`,
      '这是上一棒整理过的有界交接；只依赖本卡和工作区里可核验的证据，不要假设看过主代理的整段聊天。',
      '',
      '## 执行要求',
      card.instructions,
      '',
      '## 主代理的上下文交接包',
      card.context,
      '',
      '## 用户原始任务（用于校准目标）',
      card.goal,
      '',
      '## 交付要求',
      '1. 只处理这次委派；不要创建或委派子代理，不要调用 team_dispatch 或 team_wait。',
      '2. 团队共享工作区和文件系统。只修改属于你范围内的文件，不覆盖他人工作；需要跨范围改动先报告。',
      `3. 最终消息请写成不超过约 1200 字的结构化交付卡：结论、实际改动与文件路径、验证及结果、未解决问题、下一步所需上下文。完整记录留在共享工作区，不要把整份日志或摘要正文粘回主代理。`,
      '4. 结论必须可核验；不要只给计划，也不要粘贴隐藏思维链。',
    ].join('\n')
  }

  makeReceiptCard(job, output) {
    const text = String(output ?? '')
    const firstLine = text.split(/\r?\n/).map(line => line.trim()).find(Boolean) ?? '（无文本输出）'
    return {
      id: `RC-${job.id}`,
      headline: clip(firstLine.replace(/\s+/g, ' '), 160),
      summary: digest(text, RECEIPT_CARD_LIMIT),
      fullChars: text.length,
      truncated: text.length > RECEIPT_CARD_LIMIT,
      createdAt: job.finishedAt ?? Date.now(),
    }
  }

  async toolWait(args, exec) {
    const { team } = this.requireLead(exec)
    const input = args && typeof args === 'object' ? args : {}
    let chosen
    if (Array.isArray(input.jobIds) && input.jobIds.length > 0) {
      const ids = [...new Set(input.jobIds.map(String))]
      chosen = ids.map(id => {
        const job = team.jobs.find(item => item.id === id)
        if (!job) throw new Error(`找不到委派编号 ${id}。可用编号：${team.jobs.map(item => item.id).join(', ') || '无'}。`)
        return job
      })
    } else {
      const taskId = team.task?.id
      chosen = team.jobs.filter(job => job.taskId === taskId && (job.status === 'running' || !job.delivered))
      if (chosen.length === 0) {
        const runningOther = team.jobs.filter(job => job.status === 'running')
        if (runningOther.length > 0) chosen = runningOther
      }
    }
    if (chosen.length === 0) return '当前没有待收取的队友委派。若刚分派，请确认 team_dispatch 返回了成功；否则可直接继续自己的部分。'
    let timeout = 15000
    if (input.timeoutMs !== undefined) {
      const n = Number(input.timeoutMs)
      if (!Number.isFinite(n)) throw new Error('timeoutMs 必须是 0–30000 的整数。')
      timeout = Math.max(0, Math.min(30000, Math.trunc(n)))
    }
    const running = chosen.filter(job => job.status === 'running')
    if (running.length > 0 && timeout > 0) {
      await this.waitAny(running, timeout, exec.signal)
    }
    let collected = 0
    for (const job of chosen) {
      if (TERMINAL.has(job.status) && !job.delivered) {
        job.delivered = true
        collected += 1
      }
    }
    if (collected > 0) {
      this.addEvent(team, {
        kind: 'notice',
        from: '主代理',
        to: '团队',
        title: `收取 ${collected} 项交接结果`,
        text: `已读取：${chosen.filter(job => TERMINAL.has(job.status)).map(job => `${job.id} ${job.title}`).join('；')}。`,
      })
      team.rev += 1
    }
    return chosen.map(job => this.formatJobForLead(job)).join('\n\n────────\n\n')
  }

  formatJobForLead(job) {
    const elapsed = Math.max(0, (job.finishedAt ?? Date.now()) - job.startedAt)
    const header = `[${job.id} · ${job.status}] ${job.title} → 队友 ${job.assigneeDisplay}（${Math.round(elapsed / 100) / 10}s）`
    if (job.status === 'running') return `${header}\n仍在执行，尚无交付。可以继续做自己的部分，稍后再次调用 team_wait。`
    if (job.status === 'completed') {
      const card = job.card
      if (!card) return `${header}\n交付结果：\n${job.result ?? '（无文本输出）'}`
      return [
        header,
        `交付结果（${card.id} 精简回执卡${card.truncated ? `，原文 ${card.fullChars} 字符` : ''}）：`,
        card.summary,
        '',
        `对应交接：${job.handoff?.id ?? '无'}（精简交接卡）。`,
        `完整回执保留在任务记录 ${job.id}.result（${card.fullChars} 字符）；需要核对细节时按需读取。`,
      ].join('\n')
    }
    if (job.status === 'cancelled') return `${header}\n已取消：${job.result ?? 'aborted'}`
    return `${header}\n执行失败（${job.stopReason ?? 'error'}）：${job.card?.summary ?? job.result ?? '未知错误'}\n\n完整回执保留在任务记录 ${job.id}.result（${job.card?.fullChars ?? String(job.result ?? '').length} 字符）。`
  }

  async waitAny(jobs, timeoutMs, signal) {
    if (signal?.aborted) throw new Error('等待被取消。')
    let cleanup = () => {}
    const wait = new Promise(resolve => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        signal?.removeEventListener?.('abort', onAbort)
        resolve()
      }
      const timer = setTimeout(finish, timeoutMs)
      timer.unref?.()
      const onAbort = () => finish()
      signal?.addEventListener?.('abort', onAbort, { once: true })
      cleanup = finish
      for (const job of jobs) job.done.then(finish)
    })
    await wait
    cleanup()
    if (signal?.aborted) throw new Error('等待被取消。')
  }

  awaitWithAbort(promise, signal, timeoutMs) {
    if (signal?.aborted) return Promise.reject(new Error('已取消'))
    return new Promise((resolve, reject) => {
      let settled = false
      const finish = (fn, value) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        signal?.removeEventListener?.('abort', onAbort)
        fn(value)
      }
      const timer = setTimeout(() => finish(reject, new Error('队友入职超时，请稍后重试。')), timeoutMs)
      timer.unref?.()
      const onAbort = () => finish(reject, new Error('已取消'))
      signal?.addEventListener?.('abort', onAbort, { once: true })
      promise.then(value => finish(resolve, value), error => finish(reject, error))
    })
  }

  lastAssistantSeq(memberId) {
    try {
      const agent = this.ctx.agents.get(memberId)
      if (!agent?.session) return -1
      return lastAssistantFromSession(agent.session).seq
    } catch {
      return -1
    }
  }

  watchJobFallback(team, member, job) {
    // `subagent/end` is the primary completion channel. This observer keeps
    // watching the durable child Agent, including a cold resume that takes a
    // while to become running, and confirms that a new assistant message
    // actually appeared if that lifecycle event is not observed here.
    const watch = async () => {
      try {
        const deadline = Date.now() + 30 * 60 * 1000
        while (job.status === 'running' && member.currentJob === job && !member.removed && !this.disposed) {
          if (Date.now() >= deadline) {
            this.finishJob(team, member, job, { stopReason: 'error', lastAssistantMessage: [{ type: 'text', text: '队友执行超过 30 分钟仍未见交付，已标记为超时。请检查其会话或重新分派。' }] })
            return
          }
          const agent = this.ctx.agents.get(member.id)
          if (agent?.status === 'running') {
            await agent.whenIdle?.()
            if (job.status !== 'running' || member.currentJob !== job || member.removed) return
            const last = lastAssistantFromSession(agent.session)
            if (last.seq > job.baselineSeq && last.text) {
              this.finishJob(team, member, job, { stopReason: 'completed', lastAssistantMessage: [{ type: 'text', text: last.text }] })
            }
            return
          }
          await delay(180)
        }
      } catch { /* the primary event channel remains authoritative */ }
    }
    void watch()
  }

  onSubagentEnd(info) {
    try {
      const ref = this.memberIndex.get(String(info?.id ?? ''))
      if (!ref || ref.member.removed) return
      const { team, member } = ref
      const job = member.currentJob
      if (!job || job.status !== 'running') return
      this.finishJob(team, member, job, info)
    } catch (error) {
      try { this.ctx.logger?.warn?.('dsh-team-console result error:', error) } catch { /* optional */ }
    }
  }

  finishJob(team, member, job, info) {
    if (job.status !== 'running') return
    const stopReason = info?.stopReason ?? 'completed'
    const output = blocksToText(info?.lastAssistantMessage)
      || '（队友没有返回文本内容；可能仅调用了工具或输出为空。请结合工作区实际改动核验。）'
    job.stopReason = stopReason
    job.finishedAt = Date.now()
    job.status = stopReason === 'completed' ? 'completed' : stopReason === 'aborted' ? 'cancelled' : 'failed'
    job.result = clip(output, 16000)
    job.card = this.makeReceiptCard(job, job.result)
    job.delivered = false
    if (member.currentJob === job) member.currentJob = null
    if (!member.removed) member.status = 'idle'
    if (job.status === 'completed') member.completedJobs += 1
    else member.failedJobs += 1
    this.addEvent(team, {
      kind: 'result',
      from: member.display,
      to: '主代理',
      title: `${job.id} · ${job.status === 'completed' ? '交付' : job.status === 'cancelled' ? '已取消' : '失败'}：${job.title}`,
      text: clip(job.card.summary, 4500),
      jobId: job.id,
      cardId: job.card.id,
    })
    team.rev += 1
    job.resolveJob?.(job)
    this.persistState()
    // If the lead had already closed its turn (for example after a team_wait
    // timeout), wake it with an explicit delivery notice. This makes late
    // handoffs visible instead of silently completing in the background.
    try {
      const lead = this.ctx.agents.get(team.leadId)
      if (!job.delivered && lead?.status === 'idle' && !member.removed) {
        lead.followup({
          id: randomUUID(),
          role: 'user',
          content: [{ type: 'text', text: `【Team Console 交付到达】队友 ${member.display} 已完成 ${job.id}「${job.title}」，状态：${job.status}。请立即调用 team_wait，并传入 jobIds: [${JSON.stringify(job.id)}]，收取完整交付；核对并整合后再最终答复用户。` }],
          source: { kind: 'team-console', form: 'notice' },
        })
        this.addEvent(team, { kind: 'notice', from: '协调守护', to: '主代理', title: '已唤醒主代理收取交付', text: `${job.id}「${job.title}」由 ${member.display} 交付。` })
      }
    } catch (error) {
      this.setError(team, `交付已保存，但唤醒主代理失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  // ───────────────────────────── browser API ─────────────────────────────

  async readJson(request) {
    try {
      const body = await request.json()
      if (!body || typeof body !== 'object' || Array.isArray(body)) return null
      return body
    } catch {
      return null
    }
  }

  json(value, status = 200) {
    return Response.json(value, { status, headers: { 'cache-control': 'no-store' } })
  }

  async routeState(request) {
    try {
      let sessionId = ''
      if (request.method === 'GET') {
        sessionId = new URL(request.url).searchParams.get('sessionId') ?? ''
      } else {
        const body = await this.readJson(request)
        if (!body) return this.json({ ok: false, error: '请求体必须是 JSON 对象。' }, 400)
        sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
      }
      return this.json({ ok: true, state: this.snapshot(sessionId) })
    } catch (error) {
      return this.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, 500)
    }
  }

  async routeSeats(request) {
    try {
      const body = await this.readJson(request)
      if (!body) return this.json({ ok: false, error: '请求体必须是 JSON 对象。' }, 400)
      const seats = Number(body.seats)
      const result = await this.setSeats(body.sessionId, seats)
      return this.json(result, result.ok ? 200 : 400)
    } catch (error) {
      return this.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, 500)
    }
  }

  snapshot(sessionId) {
    let team = typeof sessionId === 'string' ? this.teams.get(sessionId) : null
    if (!team && typeof sessionId === 'string') {
      const agent = this.ctx.agents.get(sessionId)
      if (this.isRoot(agent)) {
        team = this.getOrCreateTeam(sessionId)
        if (team?.desiredSeats > 1) this.kickEnsure(team)
      }
    }
    if (!team) {
      return {
        available: false,
        sessionId: typeof sessionId === 'string' ? sessionId : '',
        reason: '当前会话没有在线的主代理，无法连接团队控制台。',
        maxSeats: this.maxSeats,
        minSeats: MIN_SEATS,
      }
    }
    const leadAgent = this.ctx.agents.get(team.leadId)
    const task = team.task
    const now = Date.now()
    const reserve = team.reserve ?? []
    // `members` contains handshake placeholders too. Count only teammates that
    // can actually take work as seated, and expose warming teammates once as
    // pending hires so the GUI neither reports them as ready nor duplicates
    // them as anonymous "new teammate" rows.
    const readyMembers = team.members.filter(member => member.status === 'idle' || member.status === 'working')
    const warmingMembers = team.members.filter(member => member.status === 'warming')
    const jobs = team.jobs.map(job => ({
      id: job.id,
      taskId: job.taskId,
      current: Boolean(task && job.taskId === task.id),
      title: job.title,
      assignee: job.assigneeDisplay,
      assigneeName: job.assigneeName,
      status: job.status,
      startedAt: job.startedAt,
      finishedAt: job.finishedAt,
      durationMs: Math.max(0, (job.finishedAt ?? now) - job.startedAt),
      result: job.result == null ? null : clip(job.result, 6000),
      stopReason: job.stopReason,
      delivered: job.delivered,
      handoff: job.handoff ?? null,
      card: job.card ?? null,
    }))
    return {
      available: true,
      revision: team.rev,
      serverNow: now,
      sessionId: team.leadId,
      minSeats: MIN_SEATS,
      maxSeats: this.maxSeats,
      desiredSeats: team.desiredSeats,
      actualSeats: 1 + readyMembers.length,
      pendingHires: warmingMembers.length,
      mode: team.desiredSeats > 1 ? 'team' : 'solo',
      lead: {
        id: team.leadId,
        display: '主代理',
        name: '主智能体',
        status: leadAgent?.status ?? team.leadStatus ?? 'idle',
        locked: true,
      },
      members: team.members.map(member => ({
        id: member.id ?? member.tempId,
        name: member.name,
        display: member.display,
        status: member.status,
        liveStatus: member.liveStatus,
        sessionShort: member.id ? String(member.id).slice(0, 8) : member.tempId ?? '',
        currentJobId: member.currentJob?.id ?? null,
        currentJobTitle: member.currentJob?.title ?? null,
        completedJobs: member.completedJobs,
        failedJobs: member.failedJobs,
        joinedAt: member.joinedAt,
        reused: Boolean(member.reused),
        rejoinedCount: member.rejoinedCount ?? 0,
      })),
      reserve: reserve.map(member => ({
        id: member.id,
        name: member.name,
        display: member.display,
        status: 'parked',
        sessionShort: String(member.id).slice(0, 8),
        completedJobs: member.completedJobs ?? 0,
        failedJobs: member.failedJobs ?? 0,
        joinedAt: member.joinedAt,
        reused: Boolean(member.reused),
        rejoinedCount: member.rejoinedCount ?? 0,
        parkedAt: member.parkedAt ?? 0,
      })),
      metrics: {
        reserveMembers: reserve.length,
        activeMembers: 1 + readyMembers.length,
        longTermMembers: team.members.filter(member => member.id).length + reserve.length,
        handoffs: team.jobs.filter(job => job.handoff).length,
        receiptCards: team.jobs.filter(job => job.card).length,
      },
      task: task ? {
        id: task.id,
        prompt: task.prompt,
        createdAt: task.createdAt,
        finishedAt: task.finishedAt,
        status: task.status,
        stopGuards: task.stopGuards,
      } : null,
      jobs: jobs.slice(-40).reverse(),
      // Older Team Console releases persisted native-compaction events; ignore
      // those on read now that compaction belongs to the user's other plugin.
      events: team.events.filter(event => event.kind !== 'compact').slice(-60).reverse().map(event => ({
        id: event.id,
        at: event.at,
        kind: event.kind,
        from: event.from,
        to: event.to,
        title: event.title,
        text: clip(event.text, 4500),
      })),
      lastError: team.lastError,
    }
  }

  setErrorSilently(team, error) {
    if (error === null) {
      if (team.lastError) {
        team.lastError = null
        team.rev += 1
      }
      return
    }
    this.setError(team, error)
  }
}
