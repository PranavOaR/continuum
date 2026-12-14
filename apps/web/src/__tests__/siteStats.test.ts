import { describe, expect, it } from 'vitest'
import { HANDOFF_BENCHMARK } from '../components/site/siteStats'
import benchmark from '../site/docs/benchmark.md?raw'

describe('the numbers on the home page', () => {
  it('quote the handoff benchmark as its docs page reports it', () => {
    const totals = benchmark.split('\n').find((line) => line.includes('All questions')) ?? ''
    expect(totals).toContain(HANDOFF_BENCHMARK.withMemory)
    expect(totals).toContain(HANDOFF_BENCHMARK.withoutMemory)
  })
})
