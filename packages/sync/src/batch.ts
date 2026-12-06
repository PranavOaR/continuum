import { MAX_BATCH_BYTES, MAX_BATCH_EVENTS, MAX_EVENT_BYTES } from './limits'
import type { SequencedEvent } from './schema'

export interface BatchLimits {
  maxEvents: number
  maxBatchBytes: number
  maxEventBytes: number
}

export interface BatchPlan {
  /** Batches to push in order; each fits every limit. */
  batches: SequencedEvent[][]
  /** Events larger than one event may be. They are not sent; the caller reports them. */
  oversized: SequencedEvent[]
}

const DEFAULT_LIMITS: BatchLimits = { maxEvents: MAX_BATCH_EVENTS, maxBatchBytes: MAX_BATCH_BYTES, maxEventBytes: MAX_EVENT_BYTES }
const encoder = new TextEncoder()

/** Serialized size of one event as it travels, in UTF-8 bytes. */
export function eventBytes(entry: SequencedEvent): number {
  return encoder.encode(JSON.stringify(entry)).length
}

/** Splits a backlog, oldest first, into batches the server will accept, keeping the order. */
export function planBatches(events: readonly SequencedEvent[], limits: Partial<BatchLimits> = {}): BatchPlan {
  const { maxEvents, maxBatchBytes, maxEventBytes } = { ...DEFAULT_LIMITS, ...limits }
  const batches: SequencedEvent[][] = []
  const oversized: SequencedEvent[] = []
  let current: SequencedEvent[] = []
  let currentBytes = 0

  for (const entry of events) {
    const bytes = eventBytes(entry)
    if (bytes > maxEventBytes) {
      oversized.push(entry)
      continue
    }
    if (current.length > 0 && (current.length >= maxEvents || currentBytes + bytes > maxBatchBytes)) {
      batches.push(current)
      current = []
      currentBytes = 0
    }
    current = [...current, entry]
    currentBytes += bytes
  }
  if (current.length > 0) batches.push(current)
  return { batches, oversized }
}
