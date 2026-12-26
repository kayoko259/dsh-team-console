/**
 * dsh-team-console host entry.
 *
 * The browser half registers a top-level conversation view. This half owns the
 * dynamic team policy, delegation tools, subagent lifecycle, and its two
 * same-origin JSON endpoints.
 */
import { TeamOrchestrator, defaultStateFile } from './orchestrator.js'

export const name = 'dsh-team-console'
export const inject = ['systemPrompt', 'tools', 'agents', 'subagents']

export function apply(ctx, config = {}) {
  const input = config ?? {}
  const persist = input.persist !== false
  const stateFile = persist ? input.stateFile || defaultStateFile() : false
  const orchestrator = new TeamOrchestrator(ctx, { ...input, persist, stateFile })
  orchestrator.install()
  return orchestrator
}
