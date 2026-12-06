import { describe, expect, it } from 'vitest'
import { CONTINUUM_EVENT_TYPES, isContinuumEventType } from '../events'

describe('CONTINUUM_EVENT_TYPES', () => {
  it('lists each event type once', () => {
    expect(new Set(CONTINUUM_EVENT_TYPES).size).toBe(CONTINUUM_EVENT_TYPES.length)
  })

  it('recognizes known types and rejects others', () => {
    expect(isContinuumEventType('memory.recorded')).toBe(true)
    expect(isContinuumEventType('memory.deleted')).toBe(false)
    expect(isContinuumEventType(42)).toBe(false)
  })
})
