import type { ContinuumEvent } from '@continuum/core'
import { describe, expect, it } from 'vitest'
import { redactEvent, type TextRedactor } from '../redactEvent'

/** Masks the word SECRET, counting each one, like the real redactor does with keys and tokens. */
const fake: TextRedactor = {
  redactWithCount(text) {
    const parts = text.split('SECRET')
    return { text: parts.join('[redacted]'), count: parts.length - 1 }
  },
}

const base = { evidence: 'agent-reported', source: 'adapter:claude-code', occurredAt: '2026-12-06T10:00:00.000Z' } as const

describe('redactEvent', () => {
  it('masks free text in a session note and counts it', () => {
    const event = { ...base, type: 'session.progress', payload: { sessionId: 's1', note: 'Used SECRET to log in' } } as ContinuumEvent

    const result = redactEvent(event, fake)

    expect(result.count).toBe(1)
    expect(result.event.payload).toEqual({ sessionId: 's1', note: 'Used [redacted] to log in' })
  })

  it('masks every free-text field of a task, including steps and criteria', () => {
    const event = {
      ...base,
      type: 'task.upserted',
      payload: {
        id: 't1',
        title: 'Rotate SECRET',
        status: 'in-progress',
        objective: 'SECRET gone',
        nextAction: 'Revoke SECRET',
        acceptanceCriteria: [{ text: 'No SECRET in logs', met: false }],
        completedSteps: ['Found SECRET'],
        remainingSteps: ['Delete SECRET'],
      },
    } as ContinuumEvent

    const result = redactEvent(event, fake)

    expect(result.count).toBe(6)
    expect(JSON.stringify(result.event)).not.toContain('SECRET')
    expect(result.event.payload).toMatchObject({ id: 't1', status: 'in-progress', acceptanceCriteria: [{ text: 'No [redacted] in logs', met: false }] })
  })

  it('never touches identifiers, paths or hashes, even when they look like secrets', () => {
    const event = {
      ...base,
      type: 'check.recorded',
      payload: { name: 'SECRET suite', command: 'npm test --token=SECRET', exitCode: 1, durationMs: 10, ranAgainst: { 'file:src/SECRET.ts': 'SECRET-hash' }, outputTail: 'SECRET leaked' },
    } as ContinuumEvent

    const result = redactEvent(event, fake)

    expect(result.event.payload).toEqual({
      name: '[redacted] suite',
      command: 'npm test --token=[redacted]',
      exitCode: 1,
      durationMs: 10,
      ranAgainst: { 'file:src/SECRET.ts': 'SECRET-hash' },
      outputTail: '[redacted] leaked',
    })
  })

  it('masks a decision, a commit message and a prompt', () => {
    const memory = { ...base, type: 'memory.recorded', payload: { id: 'm1', kind: 'decision', title: 'SECRET', body: 'SECRET', anchors: { 'file:a.ts': 'h' } } } as ContinuumEvent
    const commit = { ...base, type: 'commit.recorded', payload: { hash: 'abc', message: 'Remove SECRET', files: ['a.ts'] } } as ContinuumEvent
    const prompt = { ...base, type: 'session.prompted', payload: { sessionId: 's1', prompt: 'SECRET please' } } as ContinuumEvent

    expect(redactEvent(memory, fake).count).toBe(2)
    expect(redactEvent(commit, fake).event.payload).toMatchObject({ message: 'Remove [redacted]', files: ['a.ts'] })
    expect(redactEvent(prompt, fake).event.payload).toMatchObject({ prompt: '[redacted] please' })
  })

  it('leaves events without free text as they are', () => {
    const event = { ...base, type: 'file.changed', payload: { path: 'src/SECRET.ts', contentHash: 'h', changeType: 'modified' } } as ContinuumEvent

    const result = redactEvent(event, fake)

    expect(result).toEqual({ event, count: 0 })
  })

  it('passes session links and forget records through untouched', () => {
    const events = [
      { ...base, type: 'session.started', payload: { sessionId: 'SECRET', agent: 'codex' } },
      { ...base, type: 'session.task', payload: { sessionId: 'SECRET', taskId: 'SECRET' } },
      { ...base, type: 'data.forgotten', payload: { scope: 'path', removedEvents: 1, changedEvents: 0 } },
    ] as ContinuumEvent[]

    for (const event of events) expect(redactEvent(event, fake)).toEqual({ event, count: 0 })
  })

  it('returns a new event and never changes the one it was given', () => {
    const event = { ...base, type: 'session.ended', payload: { sessionId: 's1', summary: 'SECRET' } } as ContinuumEvent
    const before = structuredClone(event)

    const result = redactEvent(event, fake)

    expect(event).toEqual(before)
    expect(result.event).not.toBe(event)
    expect(result.event.payload).toEqual({ sessionId: 's1', summary: '[redacted]' })
  })
})
