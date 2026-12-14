/**
 * Date phrases in a memory search ("retries last week", "since Monday"): read without a model, in the
 * local time of the machine running the search, since that is what "yesterday" means to the person typing.
 */

/** When a record must have been recorded to match: from `from`, up to but not including `to` (open-ended when null). */
export interface DateRange {
  /** The phrase as read, lowercased, e.g. "last week". */
  phrase: string
  from: Date
  to: Date | null
}

const DAY_MS = 86_400_000
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
/** "in the last N days" is a rolling window up to this many days. */
const MAX_DAYS = 3650

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
/** Weeks start on Monday. */
const startOfWeek = (date: Date) => addDays(startOfDay(date), -((date.getDay() + 6) % 7))

/** A real calendar date written YYYY-MM-DD, at local midnight; null for one like 2026-13-40. */
function parseDay(text: string): Date | null {
  const [year, month, date] = text.split('-').map(Number)
  const day = new Date(year, month - 1, date)
  return day.getFullYear() === year && day.getMonth() === month - 1 && day.getDate() === date ? day : null
}

interface Rule {
  pattern: RegExp
  range: (match: RegExpMatchArray, now: Date) => Omit<DateRange, 'phrase'> | null
  /** The phrase as read, when it differs from the matched text (which may carry "in the"). */
  phrase?: (match: RegExpMatchArray) => string
}

const RULES: readonly Rule[] = [
  { pattern: /\btoday\b/, range: (_match, now) => ({ from: startOfDay(now), to: null }) },
  { pattern: /\byesterday\b/, range: (_match, now) => ({ from: addDays(startOfDay(now), -1), to: startOfDay(now) }) },
  { pattern: /\bthis week\b/, range: (_match, now) => ({ from: startOfWeek(now), to: null }) },
  { pattern: /\blast week\b/, range: (_match, now) => ({ from: addDays(startOfWeek(now), -7), to: startOfWeek(now) }) },
  { pattern: /\bthis month\b/, range: (_match, now) => ({ from: new Date(now.getFullYear(), now.getMonth(), 1), to: null }) },
  { pattern: /\blast month\b/, range: (_match, now) => ({ from: new Date(now.getFullYear(), now.getMonth() - 1, 1), to: new Date(now.getFullYear(), now.getMonth(), 1) }) },
  {
    pattern: /\b(?:in the )?(?:last|past) (\d{1,4}) days?\b/,
    range: (match, now) => {
      const days = Number(match[1])
      return days >= 1 && days <= MAX_DAYS ? { from: new Date(now.getTime() - days * DAY_MS), to: null } : null
    },
    phrase: (match) => `last ${match[1]} days`,
  },
  {
    pattern: new RegExp(`\\bsince (${WEEKDAYS.join('|')})\\b`),
    range: (match, now) => ({ from: addDays(startOfDay(now), -((now.getDay() - WEEKDAYS.indexOf(match[1]) + 7) % 7)), to: null }),
  },
  {
    pattern: /\bsince (\d{4}-\d{2}-\d{2})\b/,
    range: (match) => {
      const from = parseDay(match[1])
      return from ? { from, to: null } : null
    },
  },
]

/** Takes the first date phrase out of a search query; the rest of its words are searched as usual. */
export function extractDateRange(query: string, now: Date): { words: string; range: DateRange | null } {
  const lowered = query.toLowerCase()
  for (const rule of RULES) {
    const match = lowered.match(rule.pattern)
    if (!match || match.index === undefined) continue
    const range = rule.range(match, now)
    if (!range) continue
    const words = `${query.slice(0, match.index)} ${query.slice(match.index + match[0].length)}`.replace(/\s+/g, ' ').trim()
    return { words, range: { phrase: rule.phrase ? rule.phrase(match) : match[0], ...range } }
  }
  return { words: query, range: null }
}

/** Whether a record's time falls inside the range; a record with no time never does. */
export function inRange(range: DateRange, recordedAt: string | null): boolean {
  if (recordedAt === null) return false
  const at = Date.parse(recordedAt)
  return !Number.isNaN(at) && at >= range.from.getTime() && (range.to === null || at < range.to.getTime())
}
