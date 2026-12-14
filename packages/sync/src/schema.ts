import { AGENTS, CHANGE_LABEL, CONTINUUM_EVENT_TYPES, EVIDENCE_LABEL, MEMORY_KIND_LABEL, type AgentType, type ContinuumEvent, type ContinuumEventType } from '@continuum/core'
import { z } from 'zod'
import { MAX_BATCH_EVENTS, MAX_ID_CHARS, SYNC_PROTOCOL_VERSION } from './limits'

type PayloadOf<T extends ContinuumEventType> = Extract<ContinuumEvent, { type: T }>['payload']

/** The keys of a label record, as a non-empty tuple for z.enum. */
const keysOf = <K extends string>(record: Record<K, unknown>) => Object.keys(record) as [K, ...K[]]

const id = z.string().min(1).max(MAX_ID_CHARS)
const hashMap = z.record(z.string(), z.string())
const count = z.int().min(0)

const evidence = z.enum(keysOf(EVIDENCE_LABEL))
const agent = z.enum(AGENTS.map((entry) => entry.id) as [AgentType, ...AgentType[]])
const changeType = z.enum(keysOf(CHANGE_LABEL))
const memoryKind = z.enum(keysOf(MEMORY_KIND_LABEL))
const memoryReview = z.enum(['resolved', 'still-valid'])
const taskField = z.enum(['status', 'nextAction', 'steps', 'criteria', 'created'])
const taskStatus = z.enum(['planned', 'in-progress', 'blocked', 'completed'])

/** One schema per event type; `satisfies` keeps each in step with @continuum/core's payload types. */
const PAYLOADS = {
  'session.started': z.object({ sessionId: id, agent, taskId: id.optional(), resumed: z.boolean().optional() }),
  'session.progress': z.object({ sessionId: id, note: z.string() }),
  'session.ended': z.object({ sessionId: id, summary: z.string().optional() }),
  'session.task': z.object({ sessionId: id, taskId: id }),
  'session.prompted': z.object({ sessionId: id, prompt: z.string() }),
  'file.changed': z.object({
    path: z.string().min(1),
    contentHash: z.string().nullable(),
    changeType,
    additions: count.optional(),
    deletions: count.optional(),
    sessionId: id.optional(),
    taskId: id.optional(),
  }),
  'check.recorded': z.object({
    name: z.string().min(1),
    command: z.string(),
    exitCode: z.int(),
    durationMs: z.number().min(0),
    coverage: z.string().optional(),
    ranAgainst: hashMap.optional(),
    outputTail: z.string().optional(),
  }),
  'memory.recorded': z.object({
    id,
    kind: memoryKind,
    title: z.string(),
    body: z.string(),
    taskId: id.optional(),
    anchors: hashMap,
    review: memoryReview.optional(),
    sharedHash: z.string().optional(),
  }),
  'task.upserted': z.object({
    id,
    title: z.string(),
    objective: z.string().optional(),
    status: taskStatus,
    nextAction: z.string().optional(),
    acceptanceCriteria: z.array(z.object({ text: z.string(), met: z.boolean() })).optional(),
    completedSteps: z.array(z.string()).optional(),
    remainingSteps: z.array(z.string()).optional(),
    editedFields: z.array(taskField).optional(),
  }),
  'commit.recorded': z.object({ hash: id, message: z.string(), files: z.array(z.string()), baseline: z.boolean().optional(), history: z.boolean().optional(), committedAt: z.string().optional() }),
  'data.forgotten': z.object({ scope: z.enum(['path', 'session', 'before']), removedEvents: count, changedEvents: count }),
} satisfies { [T in ContinuumEventType]: z.ZodType<PayloadOf<T>> }

// zod strips keys a schema does not name, so a field added to a payload in core but not here would be
// dropped in sync without a sound. This fails to compile instead, naming the missing field.
type UnlistedFields = { [T in ContinuumEventType]: Exclude<keyof PayloadOf<T>, keyof z.output<(typeof PAYLOADS)[T]>> }[ContinuumEventType]
const everyFieldListed: [UnlistedFields] extends [never] ? true : UnlistedFields = true
void everyFieldListed

const eventBase = { evidence, source: id, occurredAt: z.iso.datetime({ offset: true }), revision: id.optional() }

/** An event as the client's log holds it, validated down to its payload. */
export const continuumEventSchema = z.discriminatedUnion(
  'type',
  CONTINUUM_EVENT_TYPES.map((type) => z.object({ type: z.literal(type), payload: PAYLOADS[type], ...eventBase })) as unknown as [
    z.ZodObject<{ type: z.ZodLiteral<ContinuumEventType> }>,
    ...z.ZodObject<{ type: z.ZodLiteral<ContinuumEventType> }>[],
  ],
) as unknown as z.ZodType<ContinuumEvent>

export const sequencedEventSchema = z.object({ seq: z.int().positive(), event: continuumEventSchema })

/** One push: events after `after`, the last sequence number the client knows the server holds. */
export const pushRequestSchema = z.object({
  protocol: z.literal(SYNC_PROTOCOL_VERSION),
  /** Random per clone; with `seq` it makes a retried push idempotent. */
  clientId: z.uuid(),
  /** The repository's identity on the server, e.g. its normalized remote URL. */
  repository: id,
  after: count,
  events: z.array(sequencedEventSchema).min(1).max(MAX_BATCH_EVENTS),
})

export const pushResponseSchema = z.object({
  accepted: count,
  /** Events the server already held from an earlier, retried push. */
  duplicates: count,
  /** Secrets the server masked on the way in that the client had missed. */
  redacted: count,
  /** The highest sequence number the server now holds for this client. */
  cursor: count,
})

export const SYNC_ERROR_CODES = ['protocol-unsupported', 'invalid-request', 'batch-too-large', 'out-of-order', 'unauthorized', 'forbidden', 'rate-limited', 'server-error'] as const

export const syncErrorSchema = z.object({ code: z.enum(SYNC_ERROR_CODES), message: z.string() })

/** The response envelope every sync endpoint uses: data on success, an error otherwise. */
export function syncEnvelope<T extends z.ZodType>(data: T) {
  return z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), data, error: z.null() }),
    z.object({ ok: z.literal(false), data: z.null(), error: syncErrorSchema }),
  ])
}

export type SequencedEvent = z.infer<typeof sequencedEventSchema>
export type PushRequest = z.infer<typeof pushRequestSchema>
export type PushResponse = z.infer<typeof pushResponseSchema>
export type SyncError = z.infer<typeof syncErrorSchema>
export type SyncErrorCode = SyncError['code']
