import { describe, expect, it } from 'vitest'
import { checkPush } from '../checkPush'
import { MAX_BATCH_EVENTS, SYNC_PROTOCOL_VERSION } from '../limits'

const entry = (seq: number, note = 'n') => ({
  seq,
  event: { type: 'session.progress', payload: { sessionId: 's1', note }, evidence: 'agent-reported', source: 'test', occurredAt: '2026-12-06T10:00:00.000Z' },
})

const push = (events: unknown[], extra: Record<string, unknown> = {}) => ({
  protocol: SYNC_PROTOCOL_VERSION,
  clientId: '3f1c0a52-8d4e-4b7a-9a2f-6a0c1e2d3b4f',
  repository: 'github.com/acme/api',
  after: 0,
  events,
  ...extra,
})

describe('checkPush', () => {
  it('accepts a valid push and returns it parsed', () => {
    const result = checkPush(push([entry(1), entry(3)]))

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.events.map((item) => item.seq)).toEqual([1, 3])
  })

  it('refuses another protocol version before reading the rest', () => {
    const result = checkPush({ protocol: SYNC_PROTOCOL_VERSION + 1, anything: 'else' })

    expect(result).toEqual({ ok: false, error: { code: 'protocol-unsupported', message: expect.stringMatching(/protocol 2/) } })
  })

  it('names the first invalid field', () => {
    const result = checkPush(push([entry(1), { ...entry(2), event: { ...entry(2).event, evidence: 'trust-me' } }]))

    expect(result).toEqual({ ok: false, error: { code: 'invalid-request', message: expect.stringContaining('events.1.event') } })
  })

  it('refuses a body that is not an object', () => {
    expect(checkPush('events')).toMatchObject({ ok: false, error: { code: 'invalid-request' } })
    expect(checkPush(null)).toMatchObject({ ok: false, error: { code: 'invalid-request' } })
  })

  it('refuses events that do not increase, or that are not after the cursor', () => {
    expect(checkPush(push([entry(2), entry(2)]))).toMatchObject({ ok: false, error: { code: 'out-of-order' } })
    expect(checkPush(push([entry(5)], { after: 5 }))).toMatchObject({ ok: false, error: { code: 'out-of-order' } })
  })

  it('refuses a batch over the event or byte limit', () => {
    const many = Array.from({ length: MAX_BATCH_EVENTS + 1 }, (_, index) => entry(index + 1))
    const huge = [entry(1, 'x'.repeat(300_000))]

    expect(checkPush(push(many))).toMatchObject({ ok: false, error: { code: 'batch-too-large' } })
    expect(checkPush(push(huge))).toMatchObject({ ok: false, error: { code: 'batch-too-large' } })
  })
})
