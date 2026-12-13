import { describe, expect, it } from 'vitest'
import { extractDateRange } from '../datePhrase'

// Wednesday 18 November 2026, 15:30 local time.
const NOW = new Date(2026, 10, 18, 15, 30)
const day = (month: number, date: number) => new Date(2026, month, date)

describe('date phrases in a search', () => {
  it('leaves a query with no date phrase alone', () => {
    expect(extractDateRange('webhook retries', NOW)).toEqual({ words: 'webhook retries', range: null })
  })

  it('reads today and yesterday as calendar days', () => {
    expect(extractDateRange('retries today', NOW)).toEqual({ words: 'retries', range: { phrase: 'today', from: day(10, 18), to: null } })
    expect(extractDateRange('yesterday retries', NOW)).toEqual({ words: 'retries', range: { phrase: 'yesterday', from: day(10, 17), to: day(10, 18) } })
  })

  it('reads this week and last week as weeks starting on Monday', () => {
    expect(extractDateRange('this week', NOW).range).toEqual({ phrase: 'this week', from: day(10, 16), to: null })
    expect(extractDateRange('what changed last week', NOW)).toEqual({ words: 'what changed', range: { phrase: 'last week', from: day(10, 9), to: day(10, 16) } })
  })

  it('reads this month and last month', () => {
    expect(extractDateRange('this month', NOW).range).toEqual({ phrase: 'this month', from: day(10, 1), to: null })
    expect(extractDateRange('last month', NOW).range).toEqual({ phrase: 'last month', from: day(9, 1), to: day(10, 1) })
  })

  it('reads the last N days as a rolling window', () => {
    expect(extractDateRange('auth in the last 3 days', NOW)).toEqual({ words: 'auth', range: { phrase: 'last 3 days', from: new Date(NOW.getTime() - 3 * 86_400_000), to: null } })
    expect(extractDateRange('past 10 days auth', NOW).range?.from).toEqual(new Date(NOW.getTime() - 10 * 86_400_000))
  })

  it('reads since a weekday as its most recent day, today included', () => {
    expect(extractDateRange('since Monday', NOW).range).toEqual({ phrase: 'since monday', from: day(10, 16), to: null })
    expect(extractDateRange('since wednesday', NOW).range?.from).toEqual(day(10, 18))
    expect(extractDateRange('since thursday', NOW).range?.from).toEqual(day(10, 12))
  })

  it('reads since a date', () => {
    expect(extractDateRange('billing since 2026-11-01', NOW)).toEqual({ words: 'billing', range: { phrase: 'since 2026-11-01', from: day(10, 1), to: null } })
  })

  it('is case-insensitive and ignores a word that only looks like a phrase', () => {
    expect(extractDateRange('Retries LAST WEEK', NOW).range?.phrase).toBe('last week')
    expect(extractDateRange('todays plan', NOW).range).toBeNull()
    expect(extractDateRange('since 2026-13-40', NOW).range).toBeNull()
  })
})
