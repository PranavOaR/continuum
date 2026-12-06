import { eventBytes } from './batch'
import { MAX_BATCH_BYTES, MAX_BATCH_EVENTS, MAX_EVENT_BYTES, SYNC_PROTOCOL_VERSION } from './limits'
import { pushRequestSchema, type PushRequest, type SyncError, type SyncErrorCode } from './schema'

export type CheckResult<T> = { ok: true; value: T } | { ok: false; error: SyncError }

const fail = (code: SyncErrorCode, message: string): CheckResult<never> => ({ ok: false, error: { code, message } })
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Checks a push body from an untrusted client, cheapest test first: the
 * protocol version, the batch size, then the full schema, sizes in bytes and
 * order. Each failure carries the error code the response reports.
 */
export function checkPush(body: unknown): CheckResult<PushRequest> {
  if (!isRecord(body)) return fail('invalid-request', 'The request body must be a JSON object.')
  if (body.protocol !== SYNC_PROTOCOL_VERSION) {
    return fail('protocol-unsupported', `This server speaks sync protocol ${SYNC_PROTOCOL_VERSION}; the client sent protocol ${String(body.protocol)}. Update Continuum.`)
  }
  if (Array.isArray(body.events) && body.events.length > MAX_BATCH_EVENTS) {
    return fail('batch-too-large', `A push holds at most ${MAX_BATCH_EVENTS} events; this one has ${body.events.length}.`)
  }

  const parsed = pushRequestSchema.safeParse(body)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return fail('invalid-request', `${issue.path.join('.') || 'body'}: ${issue.message}`)
  }
  const request = parsed.data

  const sizeError = checkSizes(request)
  if (sizeError) return sizeError
  return checkOrder(request) ?? { ok: true, value: request }
}

function checkSizes(request: PushRequest): CheckResult<never> | undefined {
  let total = 0
  for (const entry of request.events) {
    const bytes = eventBytes(entry)
    if (bytes > MAX_EVENT_BYTES) return fail('batch-too-large', `Event ${entry.seq} is ${bytes} bytes; one event may be at most ${MAX_EVENT_BYTES}.`)
    total += bytes
  }
  return total > MAX_BATCH_BYTES ? fail('batch-too-large', `This push is ${total} bytes; a push may be at most ${MAX_BATCH_BYTES}.`) : undefined
}

function checkOrder(request: PushRequest): CheckResult<never> | undefined {
  let previous = request.after
  for (const { seq } of request.events) {
    if (seq <= previous) return fail('out-of-order', `Sequence numbers must increase past ${request.after}; ${seq} came after ${previous}.`)
    previous = seq
  }
  return undefined
}
