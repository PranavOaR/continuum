import type { Io } from './io'

/** The flag that switches a read command (status, search, why, handoff, doctor) to JSON output. */
export const JSON_FLAG = '--json'

/** The shape version every JSON output carries; it changes only when a field is removed or changes meaning. */
export const JSON_VERSION = 1

/** Takes `--json` out of a command's arguments. Given twice, it is a usage error. */
export function takeJsonFlag(args: readonly string[]): { isJson: boolean; rest: string[] } | { error: string } {
  const count = args.filter((arg) => arg === JSON_FLAG).length
  if (count > 1) return { error: `${JSON_FLAG} was given more than once` }
  return { isJson: count === 1, rest: args.filter((arg) => arg !== JSON_FLAG) }
}

/** Every string in a value, however deeply nested, passed through `redact`; numbers, booleans and null are kept. */
export function redactDeep<T>(value: T, redact: (text: string) => string): T {
  if (typeof value === 'string') return redact(value) as T
  if (Array.isArray(value)) return value.map((item) => redactDeep(item, redact)) as T
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redactDeep(item, redact)])) as T
  }
  return value
}

/** Prints one JSON document on stdout, so a script can parse the whole output. */
export function printJson(io: Io, payload: Record<string, unknown>): void {
  io.out(JSON.stringify({ version: JSON_VERSION, ...payload }, null, 2))
}
