import { describe, expect, it } from 'vitest'
import { MAX_BATCH_BYTES, MAX_BATCH_EVENTS, MAX_EVENT_BYTES } from '../limits'

describe('sync limits', () => {
  it('fit the largest single event inside one batch', () => {
    expect(MAX_EVENT_BYTES).toBeLessThanOrEqual(MAX_BATCH_BYTES)
    expect(MAX_BATCH_EVENTS).toBeGreaterThan(0)
  })

  it('stay under the 4.5 MB request body limit of a Vercel Function', () => {
    expect(MAX_BATCH_BYTES).toBeLessThan(4_500_000)
  })
})
