import { diffSnapshots, recordedFiles, SCAN_SOURCE, type FileChange, type WorkingTree } from '@continuum/capture'
import {
  anchorStatus,
  checkStatus,
  type AnchorStatus,
  type CheckStatus,
  type ContentHash,
  type CurrentHashes,
  type EvidenceType,
  type IdentityKey,
  type MemoryKind,
  type MemoryReview,
} from '@continuum/core'
import { keys, type ContextStore, type GraphNode } from '@continuum/store'
import { profileOf, type ProjectProfile } from './profile'
import { currentTaskId, taskSummaries, type TaskSummary } from './tasks'

const FILE_PREFIX = 'file:'
const SYMBOL_PREFIX = 'symbol:'

export interface SessionSummary {
  id: string
  agent: string
  startedAt: string | null
  lastActivityAt: string | null
  ended: boolean
  /** The end-of-session summary, else the latest progress note. Agent-reported. */
  note: string | null
  /** The person's last prompt in this session, when prompt capture is on. */
  prompt: string | null
  filesChanged: { path: string; exists: boolean }[]
  /**
   * Files this session changed that are no longer as it left them: changed by
   * hand or by another session, or deleted. Its note may describe code that
   * has moved on, so a briefing says so beside it.
   */
  changedSince: ChangedSince[]
}

/** Who changed a file after the session that changed it before. */
export type ChangedBy = { kind: 'outside' } | { kind: 'deleted' } | { kind: 'session'; agent: string }

export interface ChangedSince {
  path: string
  by: ChangedBy
}

export interface CheckSummary {
  name: string
  command: string
  /** The command the run before this one used, when it was different; null when unchanged. */
  previousCommand: string | null
  status: CheckStatus
  exitCode: number | null
  ranAt: string | null
  /** Paths whose content changed since the check ran. */
  changed: string[]
  /** verified: run by `continuum run`; observed: an agent ran it and Claude Code reported the exit code. */
  evidence: EvidenceType
}

export interface DecisionSummary {
  id: string
  kind: MemoryKind
  title: string
  body: string
  evidence: EvidenceType
  recordedAt: string
  status: AnchorStatus
  changed: string[]
  review: MemoryReview | null
  /** In the repository's shared decisions file (.continuum-decisions.json): shared from here, or imported from it. */
  shared: boolean
}

export interface ProjectState {
  root: string
  revision: string | null
  generatedAt: string
  files: {
    tracked: number
    unrecorded: FileChange[]
    /** Recorded changes no agent session made, since the latest session began: by hand, or a tool Continuum does not see. */
    outsideSessions: { path: string; changeType: string; at: string }[]
  }
  /** Most recently active first. */
  sessions: SessionSummary[]
  checks: CheckSummary[]
  /** What still applies. Everything agents read comes from here. */
  decisions: DecisionSummary[]
  /** Records you marked resolved: kept for the dashboard, out of what agents are told. */
  resolvedDecisions: DecisionSummary[]
  /** Most recently updated first. */
  tasks: TaskSummary[]
  /** The in-progress or blocked task most recently updated, if any. */
  currentTaskId: string | null
  /** Commits recorded since Continuum started watching, newest first. */
  commits: CommitSummary[]
  /** Recent commits from before Continuum was set up, read from git history on the first scan, newest first. */
  earlierCommits: CommitSummary[]
  /** What the repository is built with and the commands that pass on it now. */
  profile: ProjectProfile
}

export interface CommitSummary {
  hash: string
  message: string
  files: number
  recordedAt: string
  /** When it was committed; recordedAt for commits recorded before this was kept. */
  committedAt: string
}

/** Recent events searched for commits; older ones are in git history. */
const COMMIT_LOOKBACK_EVENTS = 500
const MAX_COMMITS = 5

/** Recent commits, newest first: those made since Continuum started, or (with `history`) those read from git history before it. */
function recentCommits(store: ContextStore, history = false): CommitSummary[] {
  return store
    .recentEvents(COMMIT_LOOKBACK_EVENTS)
    .flatMap(({ event }) =>
      event.type === 'commit.recorded' && (history ? event.payload.history === true : !event.payload.baseline)
        ? [{ hash: event.payload.hash, message: event.payload.message, files: event.payload.files.length, recordedAt: event.occurredAt, committedAt: event.payload.committedAt ?? event.occurredAt }]
        : [],
    )
    .slice(0, MAX_COMMITS)
}

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null)
/** `file:src/a.ts` → `src/a.ts`; `symbol:src/a.ts#login` → `src/a.ts#login`. */
const pathOf = (key: IdentityKey) =>
  key.startsWith(FILE_PREFIX) ? key.slice(FILE_PREFIX.length) : key.startsWith(SYMBOL_PREFIX) ? key.slice(SYMBOL_PREFIX.length) : key

/** Graph hashes with file hashes replaced by the live working tree, so evidence is judged against what is on disk now. */
/**
 * Hashes as they are now: files from the working tree, anchored symbols from
 * their current source (missing means changed), everything else as recorded.
 */
export function liveHashes(store: ContextStore, tree: WorkingTree): CurrentHashes {
  const recorded = [...store.graph.currentHashes()].filter(([key]) => !key.startsWith(FILE_PREFIX) && !key.startsWith(SYMBOL_PREFIX))
  const files = [...tree.files].map(([path, hash]) => [keys.file(path), hash] as const)
  return new Map([...recorded, ...files, ...(tree.symbols ?? [])])
}

function nodesOfKind(store: ContextStore, kind: 'session' | 'check' | 'memory'): GraphNode[] {
  return store.graph
    .keysOfKind(kind)
    .map((key) => store.graph.get(key))
    .filter((node): node is GraphNode => node !== undefined)
}

/**
 * Files whose latest recorded change came from no agent session, made after
 * the latest session started (or after the first scan when there is none).
 * The first scan's import of existing files is never "outside" work.
 */
function outsideSessions(store: ContextStore, sessions: readonly GraphNode[]): ProjectState['files']['outsideSessions'] {
  const baseline = store.firstEvent({ source: SCAN_SOURCE, type: 'file.changed' })?.occurredAt ?? ''
  const latestStart = sessions
    .map((node) => text(node.props.startedAt) ?? '')
    .reduce((latest, startedAt) => (startedAt > latest ? startedAt : latest), '')
  const since = latestStart > baseline ? latestStart : baseline
  return store.graph
    .keysOfKind('file')
    .map((key) => store.graph.get(key) as GraphNode)
    .filter((node) => node.props.changedBy === null && node.updatedAt > since)
    .sort((a, b) => newestFirst(a.updatedAt, b.updatedAt))
    .map((node) => ({ path: pathOf(node.key), changeType: text(node.props.changeType) ?? 'modified', at: node.updatedAt }))
}

/**
 * Whether a file this session changed is still as it left it. The file's node
 * holds its latest recorded hash and the session that recorded it, and the
 * working tree holds what is on disk now, recorded or not; nothing else is read.
 */
function changedAfter(store: ContextStore, sessionId: string, path: string, tree: WorkingTree): ChangedBy | null {
  const file = store.graph.get(keys.file(path))
  const onDisk = tree.files.get(path) ?? null
  const changedBy = text(file?.props.changedBy)
  if (changedBy === sessionId && (file?.hash ?? null) === onDisk) return null
  if (onDisk === null) return { kind: 'deleted' }
  if (changedBy !== null && changedBy !== sessionId) return { kind: 'session', agent: text(store.graph.get(keys.session(changedBy))?.props.agent) ?? 'unknown' }
  return { kind: 'outside' }
}

function summarizeSession(store: ContextStore, node: GraphNode, tree: WorkingTree): SessionSummary {
  const filesChanged = store.graph
    .neighbors(node.key, { direction: 'out', types: ['modified'] })
    .map(pathOf)
    .sort()
    .map((path) => ({ path, exists: tree.files.has(path) }))
  const startedAt = text(node.props.startedAt)
  return {
    id: node.key.slice('session:'.length),
    agent: text(node.props.agent) ?? 'unknown',
    startedAt,
    lastActivityAt: text(node.props.lastActivityAt) ?? text(node.props.endedAt) ?? startedAt ?? node.updatedAt,
    ended: text(node.props.endedAt) !== null,
    // A closing summary is written after the last progress note, so it is the latest account.
    note: text(node.props.summary) ?? text(node.props.lastNote),
    prompt: text(node.props.lastPrompt),
    filesChanged,
    changedSince: filesChanged.flatMap(({ path }) => {
      const by = changedAfter(store, node.key.slice('session:'.length), path, tree)
      return by ? [{ path, by }] : []
    }),
  }
}

function summarizeCheck(store: ContextStore, node: GraphNode, current: CurrentHashes): CheckSummary {
  const name = text(node.props.name) ?? node.key.slice('check:'.length)
  const { status, changed } = checkStatus(store.checkRun(name), current)
  return {
    name,
    command: text(node.props.command) ?? name,
    previousCommand: text(node.props.previousCommand),
    status,
    exitCode: typeof node.props.exitCode === 'number' ? node.props.exitCode : null,
    ranAt: text(node.props.ranAt),
    changed: changed.map(pathOf),
    // Runs recorded before evidence was stored on the node all came from `continuum run`.
    evidence: (text(node.props.evidence) ?? 'verified') as EvidenceType,
  }
}

function summarizeDecision(node: GraphNode, current: CurrentHashes): DecisionSummary {
  const anchors = (node.props.anchors ?? {}) as Record<IdentityKey, ContentHash>
  const { status, changed } = anchorStatus(anchors, current)
  return {
    id: node.key.slice('memory:'.length),
    kind: (text(node.props.kind) ?? 'decision') as MemoryKind,
    title: text(node.props.title) ?? '(untitled)',
    body: text(node.props.body) ?? '',
    evidence: (text(node.props.evidence) ?? 'agent-reported') as EvidenceType,
    recordedAt: text(node.props.recordedAt) ?? node.updatedAt,
    status,
    changed: changed.map(pathOf),
    review: node.props.review === 'resolved' || node.props.review === 'still-valid' ? node.props.review : null,
    shared: typeof node.props.sharedHash === 'string',
  }
}

const newestFirst = (a: string | null, b: string | null) => (b ?? '').localeCompare(a ?? '')

/** A read-only snapshot of where the project stands, judged against the live working tree. */
export interface ProjectStateOptions {
  /** Leave this session out, e.g. the one being briefed at its start: the state is "what came before it". */
  excludeSessionId?: string
}

export function projectState(store: ContextStore, tree: WorkingTree, now: Date, options: ProjectStateOptions = {}): ProjectState {
  const current = liveHashes(store, tree)
  const sessions = nodesOfKind(store, 'session').filter((node) => node.key !== `session:${options.excludeSessionId}`)
  const checks = nodesOfKind(store, 'check')
    .map((node) => summarizeCheck(store, node, current))
    .sort((a, b) => a.name.localeCompare(b.name))
  const decisions = nodesOfKind(store, 'memory')
    .map((node) => summarizeDecision(node, current))
    .sort((a, b) => newestFirst(a.recordedAt, b.recordedAt))
  return {
    root: tree.root,
    revision: tree.revision,
    generatedAt: now.toISOString(),
    files: { tracked: tree.files.size, unrecorded: diffSnapshots(recordedFiles(store), tree.files), outsideSessions: outsideSessions(store, sessions) },
    sessions: sessions
      .map((node) => summarizeSession(store, node, tree))
      .sort((a, b) => newestFirst(a.lastActivityAt, b.lastActivityAt)),
    checks,
    decisions: decisions.filter((decision) => decision.review !== 'resolved'),
    resolvedDecisions: decisions.filter((decision) => decision.review === 'resolved'),
    tasks: taskSummaries(store),
    currentTaskId: currentTaskId(store, now) ?? null,
    commits: recentCommits(store),
    earlierCommits: recentCommits(store, true),
    profile: profileOf(tree.files.keys(), checks),
  }
}
