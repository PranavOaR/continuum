import type { ContinuumEvent, ContinuumEventType } from '@continuum/core'

/** The part of Continuum's redactor sync needs (`createRedactor` in @continuum/capture satisfies it). */
export interface TextRedactor {
  redactWithCount(text: string): { text: string; count: number }
}

export interface RedactedEvent {
  event: ContinuumEvent
  /** Secrets replaced across the event's free text. */
  count: number
}

type Mask = (text: string) => string
type PayloadOf<T extends ContinuumEventType> = Extract<ContinuumEvent, { type: T }>['payload']
type FreeText = { [T in ContinuumEventType]: (payload: PayloadOf<T>, mask: Mask) => PayloadOf<T> }

const optional = (text: string | undefined, mask: Mask) => (text === undefined ? undefined : mask(text))
const withOptional = <P extends object>(payload: P, field: keyof P & string, mask: Mask): P =>
  payload[field] === undefined ? payload : { ...payload, [field]: optional(payload[field] as string | undefined, mask) }

/**
 * Which fields of each event are free text a person or agent wrote. Only these
 * are redacted: identifiers, paths and hashes stay exact so the graph still
 * links up. A new event type will not compile until it is listed here.
 */
const FREE_TEXT: FreeText = {
  'session.started': (payload) => payload,
  'session.task': (payload) => payload,
  'file.changed': (payload) => payload,
  'data.forgotten': (payload) => payload,
  'session.progress': (payload, mask) => ({ ...payload, note: mask(payload.note) }),
  'session.ended': (payload, mask) => withOptional(payload, 'summary', mask),
  'session.prompted': (payload, mask) => ({ ...payload, prompt: mask(payload.prompt) }),
  'commit.recorded': (payload, mask) => ({ ...payload, message: mask(payload.message) }),
  'memory.recorded': (payload, mask) => ({ ...payload, title: mask(payload.title), body: mask(payload.body) }),
  'check.recorded': (payload, mask) => withOptional({ ...payload, name: mask(payload.name), command: mask(payload.command) }, 'outputTail', mask),
  'task.upserted': (payload, mask) => {
    const masked = { ...payload, title: mask(payload.title) }
    const withText = withOptional(withOptional(masked, 'objective', mask), 'nextAction', mask)
    return {
      ...withText,
      ...(payload.acceptanceCriteria ? { acceptanceCriteria: payload.acceptanceCriteria.map((criterion) => ({ ...criterion, text: mask(criterion.text) })) } : {}),
      ...(payload.completedSteps ? { completedSteps: payload.completedSteps.map(mask) } : {}),
      ...(payload.remainingSteps ? { remainingSteps: payload.remainingSteps.map(mask) } : {}),
    }
  },
}

/** A copy of `event` with every free-text field redacted; the event given is never changed. */
export function redactEvent(event: ContinuumEvent, redactor: TextRedactor): RedactedEvent {
  let count = 0
  const mask: Mask = (text) => {
    const result = redactor.redactWithCount(text)
    count += result.count
    return result.text
  }
  const redactPayload = FREE_TEXT[event.type] as (payload: ContinuumEvent['payload'], mask: Mask) => ContinuumEvent['payload']
  const payload = redactPayload(event.payload, mask)
  if (count === 0) return { event, count }
  return { event: { ...event, payload } as ContinuumEvent, count }
}
