import { describe, expect, it } from 'vitest'
import { SYNC_PROTOCOL_VERSION } from '../limits'
import { pushRequestSchema, pushResponseSchema, sequencedEventSchema, syncEnvelope } from '../schema'

const event = (type: string, payload: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  type,
  payload,
  evidence: 'observed',
  source: 'watcher:git',
  occurredAt: '2026-12-06T10:00:00.000Z',
  ...extra,
})

const request = (events: unknown[], extra: Record<string, unknown> = {}) => ({
  protocol: SYNC_PROTOCOL_VERSION,
  clientId: '3f1c0a52-8d4e-4b7a-9a2f-6a0c1e2d3b4f',
  repository: 'github.com/acme/api',
  after: 0,
  events,
  ...extra,
})

describe('sequencedEventSchema', () => {
  it('accepts one event of every type', () => {
    const valid = [
      event('session.started', { sessionId: 's1', agent: 'claude-code', taskId: 't1', resumed: true }),
      event('session.progress', { sessionId: 's1', note: 'n' }, { evidence: 'agent-reported' }),
      event('session.ended', { sessionId: 's1' }),
      event('session.task', { sessionId: 's1', taskId: 't1' }),
      event('session.prompted', { sessionId: 's1', prompt: 'p' }),
      event('file.changed', { path: 'a.ts', contentHash: null, changeType: 'deleted' }),
      event('check.recorded', { name: 'test', command: 'npm test', exitCode: 0, durationMs: 5, ranAgainst: { 'file:a.ts': 'h' } }, { evidence: 'verified' }),
      event('memory.recorded', { id: 'm1', kind: 'decision', title: 't', body: 'b', anchors: {}, review: 'still-valid' }),
      event('task.upserted', { id: 't1', title: 't', status: 'blocked', acceptanceCriteria: [{ text: 'x', met: true }], editedFields: ['status'] }, { evidence: 'user-reported' }),
      event('commit.recorded', { hash: 'abc', message: 'm', files: ['a.ts'], baseline: true }),
      event('data.forgotten', { scope: 'path', removedEvents: 2, changedEvents: 0 }),
    ]

    for (const [index, entry] of valid.entries()) {
      expect(sequencedEventSchema.safeParse({ seq: index + 1, event: entry }).success, entry.type).toBe(true)
    }
  })

  it('rejects an unknown type, a bad payload, bad evidence and a bad timestamp', () => {
    const invalid = [
      event('memory.deleted', { id: 'm1' }),
      event('file.changed', { path: 'a.ts', contentHash: 'h', changeType: 'renamed' }),
      event('task.upserted', { id: 't1', status: 'in-progress' }),
      event('session.started', { sessionId: 's1', agent: 'claude-code' }, { evidence: 'trust-me' }),
      event('session.started', { sessionId: 's1', agent: 'claude-code' }, { occurredAt: 'yesterday' }),
    ]

    for (const entry of invalid) expect(sequencedEventSchema.safeParse({ seq: 1, event: entry }).success, JSON.stringify(entry)).toBe(false)
  })

  it('rejects a sequence number that is not a positive integer', () => {
    const entry = event('session.task', { sessionId: 's1', taskId: 't1' })
    for (const seq of [0, -1, 1.5, '1']) expect(sequencedEventSchema.safeParse({ seq, event: entry }).success).toBe(false)
  })
})

describe('pushRequestSchema', () => {
  const one = { seq: 1, event: event('session.task', { sessionId: 's1', taskId: 't1' }) }

  it('accepts a well-formed push', () => {
    expect(pushRequestSchema.safeParse(request([one])).success).toBe(true)
  })

  it('rejects another protocol version, a bad client id, an empty batch and a negative cursor', () => {
    expect(pushRequestSchema.safeParse(request([one], { protocol: SYNC_PROTOCOL_VERSION + 1 })).success).toBe(false)
    expect(pushRequestSchema.safeParse(request([one], { clientId: 'laptop' })).success).toBe(false)
    expect(pushRequestSchema.safeParse(request([])).success).toBe(false)
    expect(pushRequestSchema.safeParse(request([one], { after: -1 })).success).toBe(false)
  })

  it('drops unknown fields instead of passing them on', () => {
    const parsed = pushRequestSchema.parse(request([one], { admin: true }))
    expect(parsed).not.toHaveProperty('admin')
  })
})

describe('syncEnvelope', () => {
  const envelope = syncEnvelope(pushResponseSchema)

  it('accepts success with data and failure with an error', () => {
    expect(envelope.safeParse({ ok: true, data: { accepted: 1, duplicates: 0, redacted: 0, cursor: 1 }, error: null }).success).toBe(true)
    expect(envelope.safeParse({ ok: false, data: null, error: { code: 'out-of-order', message: 'Expected 4.' } }).success).toBe(true)
  })

  it('rejects a success without data and an unknown error code', () => {
    expect(envelope.safeParse({ ok: true, data: null, error: null }).success).toBe(false)
    expect(envelope.safeParse({ ok: false, data: null, error: { code: 'oops', message: 'x' } }).success).toBe(false)
  })
})
