import type { ContinuumEvent } from '@continuum/core'
import { describe, expect, it } from 'vitest'
import { eventBytes, planBatches } from '../batch'
import type { SequencedEvent } from '../schema'

const entry = (seq: number, note = 'n'): SequencedEvent => ({
  seq,
  event: { type: 'session.progress', payload: { sessionId: 's1', note }, evidence: 'agent-reported', source: 'test', occurredAt: '2026-12-06T10:00:00.000Z' } as ContinuumEvent,
})

describe('planBatches', () => {
  it('keeps a small backlog in one batch, in order', () => {
    const events = [entry(1), entry(2), entry(3)]

    const plan = planBatches(events)

    expect(plan).toEqual({ batches: [events], oversized: [] })
  })

  it('starts a new batch at the event limit', () => {
    const events = [1, 2, 3, 4, 5].map((seq) => entry(seq))

    const plan = planBatches(events, { maxEvents: 2 })

    expect(plan.batches.map((batch) => batch.map((item) => item.seq))).toEqual([[1, 2], [3, 4], [5]])
  })

  it('starts a new batch before the byte limit is passed', () => {
    const events = [entry(1, 'a'.repeat(100)), entry(2, 'b'.repeat(100)), entry(3, 'c'.repeat(100))]
    const limit = eventBytes(events[0]) * 2

    const plan = planBatches(events, { maxBatchBytes: limit })

    expect(plan.batches.map((batch) => batch.length)).toEqual([2, 1])
    for (const batch of plan.batches) expect(batch.reduce((total, item) => total + eventBytes(item), 0)).toBeLessThanOrEqual(limit)
  })

  it('sets aside an event too large to send on its own, and sends the rest', () => {
    const big = entry(2, 'x'.repeat(500))

    const plan = planBatches([entry(1), big, entry(3)], { maxEventBytes: 300 })

    expect(plan.oversized).toEqual([big])
    expect(plan.batches.flat().map((item) => item.seq)).toEqual([1, 3])
  })

  it('counts bytes, not characters', () => {
    expect(eventBytes(entry(1, 'é'))).toBe(eventBytes(entry(1, 'e')) + 1)
  })

  it('plans nothing for an empty backlog', () => {
    expect(planBatches([])).toEqual({ batches: [], oversized: [] })
  })
})
