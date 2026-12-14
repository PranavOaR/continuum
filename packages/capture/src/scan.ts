import type { ChangeType, ContentHash, ContinuumEvent, FileChangedEvent } from '@continuum/core'
import type { ContextStore } from '@continuum/store'
import { readActiveSession, type ActiveSession } from './activeSession'
import { commitsSince, recentHistory, recordedHead, type CommitInfo } from './commits'
import { readWorkingTree, type WorkingTree } from './git'
import { repositoryRedactor } from './config'
import type { Redactor } from './redact'
import { importSharedEvents, readSharedRecords, type SharedRecord } from './shared'

export const SCAN_SOURCE = 'watcher:git'

const FILE_KEY_PREFIX = 'file:'

export interface FileChange {
  path: string
  changeType: ChangeType
  contentHash: ContentHash | null
}

/** What the scan took from the repository's shared decisions file (.continuum-decisions.json). */
export interface SharedImport {
  /** Records new to this clone, or newer versions of ones it imported. */
  imported: number
  /** Records in the file that failed validation. */
  skipped: number
  /** Why the file could not be read at all; the rest of the scan still ran. */
  error: string | null
}

export interface ScanResult {
  changes: FileChange[]
  tree: WorkingTree
  shared: SharedImport
}

/** The shared file's records; a file that cannot be read is reported, never allowed to stop a scan (hooks run it). */
async function readShared(root: string): Promise<{ records: SharedRecord[]; skipped: number; error: string | null }> {
  try {
    return { ...(await readSharedRecords(root)), error: null }
  } catch (error) {
    return { records: [], skipped: 0, error: error instanceof Error ? error.message : String(error) }
  }
}

export interface ScanOptions {
  now?: () => Date
  /**
   * Attribute changes to the session opened with `continuum session start`, if any.
   * Off unless asked for: only commands a person runs alongside that agent (the
   * watcher, scan, run, session end) opt in, never another agent's hooks.
   */
  attributeToActiveSession?: boolean
}

/** Pure diff of two path → hash snapshots, sorted by path. */
export function diffSnapshots(previous: ReadonlyMap<string, ContentHash>, next: ReadonlyMap<string, ContentHash>): FileChange[] {
  const paths = [...new Set([...previous.keys(), ...next.keys()])].sort()
  return paths.flatMap((path): FileChange[] => {
    const before = previous.get(path)
    const after = next.get(path)
    if (before === after) return []
    if (after === undefined) return [{ path, changeType: 'deleted', contentHash: null }]
    return [{ path, changeType: before === undefined ? 'added' : 'modified', contentHash: after }]
  })
}

/** Files the store currently believes exist, with their last recorded hash. */
export function recordedFiles(store: ContextStore): Map<string, ContentHash> {
  const files = new Map<string, ContentHash>()
  for (const key of store.graph.keysOfKind('file')) {
    const hash = store.graph.get(key)?.hash
    if (hash) files.set(key.slice(FILE_KEY_PREFIX.length), hash)
  }
  return files
}

function toEvent(change: FileChange, occurredAt: string, revision: string | null, session: ActiveSession | null): FileChangedEvent {
  return {
    type: 'file.changed',
    payload: { ...change, ...(session ? { sessionId: session.sessionId, ...(session.taskId ? { taskId: session.taskId } : {}) } : {}) },
    evidence: 'observed',
    source: SCAN_SOURCE,
    occurredAt,
    ...(revision ? { revision } : {}),
  }
}

function commitEvent(commit: CommitInfo, occurredAt: string, isBaseline: boolean, redactor: Redactor, isHistory = false): ContinuumEvent {
  return {
    type: 'commit.recorded',
    payload: { hash: commit.hash, message: redactor.redact(commit.message), files: commit.files, committedAt: commit.committedAt, ...(isBaseline ? { baseline: true } : {}), ...(isHistory ? { history: true } : {}) },
    evidence: 'observed',
    source: SCAN_SOURCE,
    occurredAt,
    revision: commit.hash,
  }
}

/**
 * Compares the working tree with what the store last recorded and appends one
 * `file.changed` event per difference. Running it twice in a row records nothing new.
 */
export async function scanRepository(store: ContextStore, root: string, options: ScanOptions = {}): Promise<ScanResult> {
  // First: a config that cannot be read stops the scan before anything is recorded.
  const redactor = await repositoryRedactor(root)
  const tree = await readWorkingTree(root)
  const open = options.attributeToActiveSession ? await readActiveSession(root) : null
  // A session file left behind by a crash after the session ended credits nothing.
  const session = open && !store.graph.get(`session:${open.sessionId}`)?.props.endedAt ? open : null
  const occurredAt = (options.now ?? (() => new Date()))().toISOString()
  const previousHead = recordedHead(store)
  // tree.revision is abbreviated; the recorded head is the full hash.
  const headMoved = tree.revision !== null && !previousHead?.startsWith(tree.revision)
  // The first scan reads recent history, so a new user's first briefing names recent work. Those commits
  // came before Continuum, so they are a baseline: never in the activity feed, "since you left" or the
  // commit list; the briefing shows them on their own line until something is committed after setup.
  const history = previousHead === null && tree.revision ? await recentHistory(root, tree.revision, new Date(occurredAt)) : []
  const found = history.length > 0 ? history : headMoved && tree.revision ? await commitsSince(root, tree.revision, previousHead) : []
  // HEAD moved back (reset, checkout of an older commit): no new commits, but record where HEAD is now,
  // or every later scan would look for new commits again.
  const commits = headMoved && found.length === 0 && tree.revision ? await commitsSince(root, tree.revision, null) : found
  const shared = await readShared(root)
  let changes: FileChange[] = []
  let imported = 0
  // Diff inside the transaction: another process may have recorded some of these changes already.
  store.transact(() => {
    changes = diffSnapshots(recordedFiles(store), tree.files)
    // Only the process that still sees the old HEAD records the new commits.
    // Oldest first, so HEAD is recorded last and the repository's recorded head ends on it.
    const commitEvents =
      recordedHead(store) === previousHead
        ? [...commits].reverse().map((commit) => (history.length > 0 ? commitEvent(commit, commit.committedAt, true, redactor, true) : commitEvent(commit, occurredAt, previousHead === null || found.length === 0, redactor)))
        : []
    const sharedEvents = importSharedEvents(store, shared.records, (text) => redactor.redact(text), occurredAt)
    imported = sharedEvents.length
    return [...commitEvents, ...changes.map((change) => toEvent(change, occurredAt, tree.revision, session)), ...sharedEvents]
  })
  return { changes, tree, shared: { imported, skipped: shared.skipped, error: shared.error } }
}
