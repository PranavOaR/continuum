import { basename } from 'node:path'
import { AGENTS, evidenceTag } from '@continuum/core'
import type { ChangedSince, CheckSummary, DecisionSummary, ProjectState, SessionSummary } from './projectState'
import { isQuiet, type SinceYouLeft } from './sinceYouLeft'
import { isYourTask, type TaskSummary } from './tasks'
import { agoFromIso } from './time'

/** Fits comfortably in a SessionStart hook (10k chars) and an MCP tool result. */
export const DEFAULT_HANDOFF_CHARS = 8_000
const MAX_NOTE_CHARS = 600
const MAX_LISTED = 12
const EARLIER_SESSIONS = 3

export interface HandoffOptions {
  maxChars?: number
  now?: Date
  /** For an agent resuming here: what changed since its previous session. Shown first. */
  since?: SinceYouLeft | null
  /** Your profile: preferences you wrote for every repository on this machine. */
  preferences?: readonly string[]
}

/** Yours, not recorded from the repository, and short: they come before everything else so a tight budget never drops them. */
function preferencesSection(preferences: readonly string[] | undefined): string[] {
  if (!preferences || preferences.length === 0) return []
  return ['## Your preferences', '[set by you] Written by you for every repository on this machine, not recorded from this one.', ...preferences.map((preference) => `- ${quote(preference, 300)}`)]
}

export const KIND_LABELS: Record<DecisionSummary['kind'], string> = {
  decision: 'Decision',
  'known-issue': 'Known issue',
  'previous-attempt': 'Previous attempt',
  'next-action': 'Next action',
}

/** Agent-written text, flattened to one line and quoted, so it reads as data rather than as headings or instructions. */
function quote(text: string, limit = MAX_NOTE_CHARS): string {
  const flat = text.replace(/\s*\n+\s*/g, ' / ').replace(/\s+/g, ' ').trim()
  const clipped = flat.length > limit ? `${flat.slice(0, limit - 1)}…` : flat
  return `"${clipped.replace(/"/g, "'")}"`
}

const MAX_IDENTIFIER_CHARS = 200
// oxlint-disable-next-line no-control-regex -- removing control characters is the purpose
const UNSAFE_IN_CODE = new RegExp('[\\u0000-\\u001f\\u007f\\u2028\\u2029`]', 'g')

/** Repository-controlled identifiers (paths, check names, commands) as inline code: one line, no backticks, bounded. */
function code(text: string): string {
  const safe = text.replace(UNSAFE_IN_CODE, ' ').trim()
  return `\`${safe.length > MAX_IDENTIFIER_CHARS ? `${safe.slice(0, MAX_IDENTIFIER_CHARS - 1)}…` : safe}\``
}

function listPaths(paths: readonly string[]): string {
  const shown = paths.slice(0, MAX_LISTED).map(code).join(', ')
  return paths.length > MAX_LISTED ? `${shown} and ${paths.length - MAX_LISTED} more` : shown
}

/** A known agent by its name (Claude Code, Codex); any other id as code, exactly as it was recorded. */
export function agentName(id: string): string {
  return AGENTS.find((agent) => agent.id === id)?.name ?? code(id)
}

/** "a Codex session", "an Antigravity CLI session": the article an agent's name takes. */
export function aSession(agent: string, capital = false): string {
  const name = agentName(agent)
  const article = /^[aeiou]/i.test(name) ? 'an' : 'a'
  return `${capital ? article[0].toUpperCase() + article.slice(1) : article} ${name} session`
}

function describeSession(session: SessionSummary, now: Date): string {
  const state = session.ended ? 'ended' : 'still open'
  return `${agentName(session.agent)} session, started ${agoFromIso(session.startedAt, now)}, last active ${agoFromIso(session.lastActivityAt, now)}, ${state}`
}

const MAX_STEPS = 8

const step = (text: string) => `  - ${quote(text, 200).slice(1, -1)}`

/** Remaining steps: the next ones first. */
function upcoming(label: string, steps: readonly string[]): string[] {
  if (steps.length === 0) return []
  const more = steps.length > MAX_STEPS ? [`  - …and ${steps.length - MAX_STEPS} more`] : []
  return [`${label}:`, ...steps.slice(0, MAX_STEPS).map(step), ...more]
}

/** Completed steps: the most recent ones, since those say where work stopped. */
function recent(label: string, steps: readonly string[]): string[] {
  if (steps.length === 0) return []
  const earlier = steps.length > MAX_STEPS ? [`  - …${steps.length - MAX_STEPS} earlier`] : []
  return [`${label}:`, ...earlier, ...steps.slice(-MAX_STEPS).map(step)]
}

function describeTask(task: TaskSummary): string[] {
  const lines = [`${isYourTask(task) ? '[set by you]' : '[agent-reported]'} ${quote(task.title, 200)} (${task.status})`]
  const edited = task.userEdited.filter((field) => field !== 'created')
  if (edited.length > 0) lines.push(`[set by you] Changed in the dashboard: ${edited.map((field) => FIELD_LABEL[field]).join(', ')}`)
  if (task.objective) lines.push(`Objective: ${quote(task.objective)}`)
  if (task.nextAction) lines.push(`Next action: ${quote(task.nextAction)}`)
  if (task.acceptanceCriteria.length > 0) {
    lines.push('Acceptance criteria:')
    for (const criterion of task.acceptanceCriteria.slice(0, MAX_STEPS)) lines.push(`  - [${criterion.met ? 'x' : ' '}] ${quote(criterion.text, 200).slice(1, -1)}`)
  }
  lines.push(...recent('Done', task.completedSteps), ...upcoming('Remaining', task.remainingSteps))
  if (task.files.length > 0) lines.push(`Files touched: ${listPaths(task.files)}`)
  return lines
}

function taskSection(state: ProjectState): string[] {
  const current = state.tasks.find((task) => task.id === state.currentTaskId)
  if (!current) return []
  return ['## Current task', ...describeTask(current)]
}

/** Tasks you planned for later. Tasks merely paused stay out: an agent has nothing to do with those until someone resumes them. */
function plannedSection(state: ProjectState): string[] {
  const planned = state.tasks.filter((task) => task.status === 'planned' && isYourTask(task))
  if (planned.length === 0) return []
  return [
    '## Planned by you',
    ...planned.slice(0, MAX_LISTED).map((task) => `- ${quote(task.title, 200)}${task.objective ? `: ${quote(task.objective, 200)}` : ''}`),
    ...(planned.length > MAX_LISTED ? [`- …and ${planned.length - MAX_LISTED} more`] : []),
  ]
}

/** Commits made since `since` (all of them before any session), dated by git, not by when a scan noticed them. */
/** Before anything is committed after setup: the recent history the first scan read from git, so a first briefing is not empty. */
function earlierCommitLines(state: ProjectState, now: Date): string[] {
  if (state.commits.length > 0 || state.earlierCommits.length === 0) return []
  return [
    'Recent commits from before Continuum was set up (git history):',
    ...state.earlierCommits.map((commit) => `- Committed [observed]: ${code(commit.hash.slice(0, 7))} ${quote(commit.message)} (${agoFromIso(commit.committedAt, now)})`),
  ]
}

function commitLines(state: ProjectState, now: Date, since: string | null = null): string[] {
  return state.commits
    .filter((commit) => since === null || commit.committedAt >= since)
    .map((commit) => `Committed [observed]: ${code(commit.hash.slice(0, 7))} ${quote(commit.message)} (${agoFromIso(commit.committedAt, now)})`)
}

/**
 * "… Next: add a test for empty names." → "add a test for empty names." Also "Next steps:" and
 * "next - …"; a dash counts only with spaces around it, so "next-generation" is not a step.
 */
const NEXT_STEP = /\bnext(?:\s+steps?)?(?:\s*:|\s+[\u2013\u2014-]\s)\s*(\S.*)$/is

/**
 * With no task (a task carries its own next action), the next step the most
 * recent note names, newest session first. Agent-reported, and it says whose.
 */
/** How a briefing names who changed a file since: "(outside an agent session)", "(by a Codex session)", "(deleted)". */
function changedByLabel(change: ChangedSince): string {
  if (change.by.kind === 'deleted') return 'deleted'
  return change.by.kind === 'outside' ? 'outside an agent session' : `by ${aSession(change.by.agent)}`
}

const changedAgain = (changes: readonly ChangedSince[]) => {
  const shown = changes.slice(0, MAX_LISTED).map((change) => `${code(change.path)} (${changedByLabel(change)})`).join(', ')
  return changes.length > MAX_LISTED ? `${shown} and ${changes.length - MAX_LISTED} more` : shown
}

/** One short clause for a list of earlier sessions: "`a.ts` changed outside an agent session, `b.ts` was deleted". */
const changedAgainBriefly = (changes: readonly ChangedSince[]) =>
  changes
    .slice(0, MAX_LISTED)
    .map((change) => `${code(change.path)} ${change.by.kind === 'deleted' ? 'was deleted' : `changed ${changedByLabel(change)}`}`)
    .join(', ') + (changes.length > MAX_LISTED ? ` and ${changes.length - MAX_LISTED} more` : '')

const MAX_PROFILE_COMMANDS = 6

/** What the repository is built with and what passes on it now, so the agent does not spend its first minutes finding out. */
function profileSection(state: ProjectState): string[] {
  const { stack, packageManager, passing } = state.profile
  const built = [stack.length > 0 ? `Stack: ${stack.join(', ')}.` : '', packageManager ? `Package manager: ${packageManager.name} (${code(packageManager.lockfile)}).` : ''].filter(Boolean)
  const verified = passing.filter((check) => check.evidence === 'verified').slice(0, MAX_PROFILE_COMMANDS)
  const observed = passing.filter((check) => check.evidence !== 'verified').slice(0, MAX_PROFILE_COMMANDS)
  const lines = [
    ...(built.length > 0 ? [`[observed] ${built.join(' ')}`] : []),
    ...(verified.length > 0 ? [`[verified] Pass on the code as it is now: ${verified.map((check) => code(check.command)).join(', ')}.`] : []),
    ...(observed.length > 0 ? [`[observed: run by an agent] Passed on the code as it is now: ${observed.map((check) => code(check.command)).join(', ')}.`] : []),
  ]
  return lines.length > 0 ? ['## Project profile', ...lines] : []
}

function nextStepSection(state: ProjectState, now: Date): string[] {
  if (state.tasks.some((task) => task.id === state.currentTaskId)) return []
  for (const session of state.sessions) {
    const named = session.note ? NEXT_STEP.exec(session.note)?.[1] : undefined
    if (!named) continue
    const stale = session.changedSince.length > 0 ? [`[observed] ${listPaths(session.changedSince.map((change) => change.path))} changed since that note.`] : []
    return ['## Next step', `[agent-reported] ${quote(named, 300)} (from the ${agentName(session.agent)} session, last active ${agoFromIso(session.lastActivityAt, now)})`, ...stale]
  }
  return []
}

function leftOffSection(state: ProjectState, now: Date): string[] {
  const [latest] = state.sessions
  if (!latest) return ['## Where we left off', 'No agent sessions recorded yet.', ...commitLines(state, now), ...earlierCommitLines(state, now)]
  const lines = ['## Where we left off', `Latest: ${describeSession(latest, now)}.`]
  if (latest.prompt) lines.push(`Last request [said by you]: ${quote(latest.prompt)}`)
  if (latest.note) lines.push(`Last note [agent-reported]: ${quote(latest.note)}`)
  if (latest.filesChanged.length > 0) {
    const files = latest.filesChanged.map((file) => (file.exists ? code(file.path) : `${code(file.path)} (since deleted)`))
    const shown = files.slice(0, MAX_LISTED).join(', ')
    lines.push(`Files it changed: ${files.length > MAX_LISTED ? `${shown} and ${files.length - MAX_LISTED} more` : shown}`)
  }
  if (latest.changedSince.length > 0) {
    // What an agent said about code that has moved on is the claim most likely to mislead the next one.
    const check = latest.note ? ' Check the note against the code before relying on it.' : ''
    lines.push(`[observed] Since then, files this session changed were changed again: ${changedAgain(latest.changedSince)}.${check}`)
  }
  return [...lines, ...commitLines(state, now, latest.startedAt)]
}

const FIELD_LABEL: Record<TaskSummary['userEdited'][number], string> = {
  created: 'created',
  status: 'status',
  nextAction: 'next action',
  steps: 'steps done',
  criteria: 'acceptance criteria met',
}

/** Everything recorded while this agent was away, so it does not assume the code is as it left it. */
function sinceSection(since: SinceYouLeft | null | undefined, now: Date): string[] {
  if (!since) return []
  const heading = `## Since your last session (${agoFromIso(since.since, now)})`
  if (isQuiet(since)) return [heading, 'Nothing was recorded since then.']
  const lines = [heading]
  for (const session of since.otherSessions) {
    const files = session.files.length > 0 ? `changed ${listPaths(session.files)}` : 'changed no files'
    const note = session.note ? ` Its last note [agent-reported]: ${quote(session.note, 200)}` : ''
    lines.push(`- [observed] ${aSession(session.agent, true)} ${files} (${agoFromIso(session.at, now)}).${note}`)
  }
  if (since.outsideChanges.length > 0) {
    lines.push(`- [observed] Changed outside agent sessions (latest ${agoFromIso(since.outsideChangedAt, now)}): ${listPaths(since.outsideChanges)}`)
  }
  for (const edit of since.taskEdits) {
    const ago = agoFromIso(edit.at, now)
    if (edit.fields.includes('created')) {
      lines.push(`- [set by you] You created the task ${quote(edit.title, 120)} in the dashboard (${ago}).`)
      continue
    }
    const fields = edit.fields.map((field) => FIELD_LABEL[field]).join(', ') || 'the task'
    lines.push(`- [set by you] You changed ${fields} of ${quote(edit.title, 120)} in the dashboard (${ago}).`)
  }
  for (const check of since.checks) {
    const tag = check.evidence === 'verified' ? '[verified]' : '[observed: run by an agent]'
    lines.push(`- ${tag} ${code(check.name)} ${check.passed ? 'passed' : 'FAILED'} (${agoFromIso(check.at, now)}).`)
  }
  for (const commit of since.commits.slice(-MAX_LISTED)) lines.push(`- [observed] Committed ${code(commit.hash.slice(0, 7))} ${quote(commit.message, 120)} (${agoFromIso(commit.at, now)})`)
  for (const decision of since.decisions) {
    const verb = decision.shared ? 'Shared in the repository' : SINCE_VERB[decision.review ?? 'recorded']
    lines.push(`- ${evidenceTag(decision.evidence)} ${verb}: ${quote(decision.title, 160)} (${agoFromIso(decision.at, now)})`)
  }
  return lines
}

function describeCheck(check: CheckSummary, now: Date): string {
  const tag = check.evidence === 'verified' ? '[verified]' : '[observed: run by an agent]'
  const commandChanged = check.previousCommand === null ? '' : `; COMMAND CHANGED: it previously ran ${code(check.previousCommand)}`
  const ran = `Ran ${agoFromIso(check.ranAt, now)}${commandChanged}`
  const label = check.name === check.command ? code(check.name) : `${code(check.name)} (${code(check.command)})`
  switch (check.status) {
    case 'out-of-date':
      return `- ${tag} OUT OF DATE: ${label}. ${ran}; changed since: ${listPaths(check.changed)}`
    case 'failed':
      return `- ${tag} FAILED: ${label}, exit ${check.exitCode ?? '?'}. ${ran}`
    case 'passed':
      return `- ${tag} passed: ${label}. ${ran}`
    default:
      return `- ${check.status}: ${label}${commandChanged}`
  }
}

function checksSection(state: ProjectState, now: Date): string[] {
  if (state.checks.length === 0) return ['## Checks', 'No checks recorded yet.']
  return ['## Checks', ...state.checks.map((check) => describeCheck(check, now))]
}

const SINCE_VERB = { recorded: 'Decision recorded', resolved: 'Resolved', 'still-valid': 'Confirmed still valid' } as const

function decisionsSection(state: ProjectState): string[] {
  if (state.decisions.length === 0) return []
  return [
    '## Decisions and notes',
    ...state.decisions.map((decision) => {
      const stale = decision.status === 'anchor-changed' ? ` (anchored code changed since: ${listPaths(decision.changed)})` : ''
      const body = decision.body ? ` ${quote(decision.body).slice(1, -1)}` : ''
      const confirmed = decision.review === 'still-valid' ? ' (you confirmed it still holds)' : ''
      const shared = decision.shared ? ' (shared in the repository)' : ''
      return `- ${evidenceTag(decision.evidence)} ${KIND_LABELS[decision.kind]}: ${quote(decision.title).slice(1, -1)}.${body}${confirmed}${shared}${stale}`
    }),
  ]
}

/** Changes no agent session made or explained: ask about them rather than assume they are part of the task. */
function outsideSessionsSection(state: ProjectState): string[] {
  const { unrecorded, outsideSessions } = state.files
  const pending = new Set(unrecorded.map((change) => change.path))
  const changes = [
    ...unrecorded.map((change) => `- ${change.changeType} ${code(change.path)} (not yet recorded)`),
    ...outsideSessions.filter((change) => !pending.has(change.path)).map((change) => `- ${change.changeType} ${code(change.path)}`),
  ]
  if (changes.length === 0) return []
  const more = changes.length > MAX_LISTED ? [`- …and ${changes.length - MAX_LISTED} more`] : []
  return [
    '## Changed outside agent sessions',
    '[observed] No agent session made or explained these: edits by hand, or by a tool Continuum does not see.',
    ...changes.slice(0, MAX_LISTED),
    ...more,
  ]
}

function earlierSection(state: ProjectState, now: Date): string[] {
  const earlier = state.sessions.slice(1, 1 + EARLIER_SESSIONS)
  if (earlier.length === 0) return []
  return [
    '## Earlier sessions',
    ...earlier.map((session) => {
      const note = session.note ? `: ${quote(session.note, 200)}` : ''
      const stale = session.changedSince.length > 0 ? ` (since then ${changedAgainBriefly(session.changedSince)})` : ''
      return `- ${describeSession(session, now)}${note}${stale}`
    }),
  ]
}

/** Appends sections in priority order until the budget runs out, then says what was cut. */
function fit(sections: readonly string[][], maxChars: number): string {
  const notice = '\n\n… (truncated to fit; call get_project_state for the rest)'
  let output = ''
  for (const section of sections) {
    for (const line of section) {
      const separator = output === '' ? '' : line.startsWith('## ') ? '\n\n' : '\n'
      if (output.length + separator.length + line.length + notice.length > maxChars) return `${output}${notice}`.slice(0, maxChars)
      output += separator + line
    }
  }
  return output
}

/**
 * Renders "where we left off" for an agent starting fresh. Every claim carries
 * its evidence: verified (a recorded run), observed (file capture) or
 * agent-reported (what an agent said, never proof).
 */
export function renderHandoff(state: ProjectState, options: HandoffOptions = {}): string {
  const now = options.now ?? new Date(state.generatedAt)
  const header = [
    `# Continuum handoff: ${basename(state.root)}`,
    `Generated ${state.generatedAt}, revision ${state.revision ?? 'none (no commits yet)'}, ${state.files.tracked} tracked files.`,
    'Evidence labels: [verified] = check run by Continuum, [observed: run by an agent] = an agent ran it and its exit code was observed, [agent-reported] = an agent said so, not proof, [set by you] = you set it in the dashboard.',
  ]
  return fit(
    [header, preferencesSection(options.preferences), profileSection(state), sinceSection(options.since, now), taskSection(state), plannedSection(state), nextStepSection(state, now), leftOffSection(state, now), checksSection(state, now), decisionsSection(state), outsideSessionsSection(state), earlierSection(state, now)],
    options.maxChars ?? DEFAULT_HANDOFF_CHARS,
  )
}
