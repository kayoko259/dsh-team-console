/**
 * dsh-team-console host entry.
 *
 * The browser half registers a top-level conversation view. This half owns the
 * dynamic team policy, delegation tools, subagent lifecycle, and its two
 * same-origin JSON endpoints.
 */
import { TeamOrchestrator } from './orchestrator.js'

export const name = 'dsh-team-console'
export const inject = ['systemPrompt', 'tools', 'agents', 'subagents']

export function apply(ctx, config = {}) {
  const orchestrator = new TeamOrchestrator(ctx, config ?? {})
  orchestrator.install()
  return orchestrator
}
