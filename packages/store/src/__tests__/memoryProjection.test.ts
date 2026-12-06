import type { ContinuumEvent } from '@continuum/core'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ContextStore } from '../contextStore'
import { MemoryProjection } from '../memoryProjection'
import { ev } from './fixtures'

const on = (day: number, event: ContinuumEvent): ContinuumEvent => ({ ...event, occurredAt: `2026-10-${String(day).padStart(2, '0')}T10:00:00.000Z` })

/** Every event type the projector folds, including stored coverage and a dashboard edit. */
function history(store: ContextStore): void {
  store.record(on(1, ev.file('src/a.ts', 'h-a1')))
  store.record(on(1, ev.task('auth')))
  store.record(on(1, { ...ev.task('ui', 'Polish the console'), evidence: 'user-reported', source: 'dashboard' }))
  store.record(on(2, ev.sessionStart('s1', 'auth')))
  store.record(on(2, ev.sessionProgress('s1', 'Callback wired')))
  store.record(on(2, ev.file('src/a.ts', 'h-a2', { sessionId: 's1', taskId: 'auth' })))
  store.transact(() => [on(3, ev.checkCovered('npm test', store.putCoverage({ 'file:src/a.ts': 'h-a2' })))])
  store.record(on(3, ev.check('npm run lint', 1, { 'file:src/a.ts': 'h-a2' })))
  store.record(on(3, ev.memory('decision', { 'file:src/a.ts': 'h-a2' }, 'auth')))
  store.record(on(4, ev.sessionEnd('s1', 'Wired the callback')))
  store.record(on(20, ev.file('src/a.ts', 'h-a3')))
  store.record(on(20, ev.file('src/b.ts', null)))
  store.record(on(21, ev.sessionStart('s2', 'auth')))
}

const exported = (store: ContextStore) => JSON.parse(JSON.stringify(store.exportHistory()))

describe('MemoryProjection', () => {
  it('projects an exported history into the same graph as the SQLite store', () => {
    // Arrange
    const store = ContextStore.open(':memory:')
    history(store)

    // Act
    const projection = MemoryProjection.fromHistory(exported(store))

    // Assert
    expect(projection.snapshot()).toEqual(store.snapshot())
    expect(projection.lastSeq).toBe(store.eventCount())
    store.close()
  })

  it('starts from a compaction checkpoint and gives the same graph', () => {
    const store = ContextStore.open(':memory:')
    history(store)
    store.compact(new Date('2026-10-03T00:00:00Z'))

    const projection = MemoryProjection.fromHistory(exported(store))

    expect(projection.snapshot()).toEqual(store.snapshot())
    store.close()
  })

  it('applies later events on top, as a sync push would', () => {
    const store = ContextStore.open(':memory:')
    history(store)
    const projection = MemoryProjection.fromHistory(exported(store))
    store.record(on(22, ev.sessionEnd('s2', 'Done')))
    store.record(on(22, ev.memory('later', { 'file:src/a.ts': 'h-a3' }, 'auth')))
    const newer = exported(store).events.slice(-2)

    projection.apply(newer)

    expect(projection.snapshot()).toEqual(store.snapshot())
    expect(projection.lastSeq).toBe(newer[1].seq)
    store.close()
  })

  it('refuses events that are not after the last applied sequence', () => {
    const store = ContextStore.open(':memory:')
    history(store)
    const history_ = exported(store)
    const projection = MemoryProjection.fromHistory(history_)
    const before = projection.snapshot()

    expect(() => projection.apply([history_.events[0]])).toThrow(/sequence numbers must increase/)
    expect(projection.snapshot()).toEqual(before)
    store.close()
  })

  it('leaves the graph unchanged when a batch fails part way', () => {
    const store = ContextStore.open(':memory:')
    history(store)
    const history_ = exported(store)
    const projection = MemoryProjection.fromHistory(history_)
    const before = projection.snapshot()
    const good = { seq: projection.lastSeq + 1, event: on(23, ev.task('extra')) }
    const broken = { seq: projection.lastSeq + 2, event: on(23, ev.checkCovered('npm test', 'missing-manifest')) }

    expect(() => projection.apply([good, broken])).toThrow(/Coverage manifest/)
    expect(projection.snapshot()).toEqual(before)
    expect(projection.lastSeq).toBe(history_.events.at(-1).seq)
    store.close()
  })

  it('rejects a malformed export', () => {
    expect(() => MemoryProjection.fromHistory({ format: 'other' } as never)).toThrow(/not a valid Continuum history export/)
  })

  it('starts empty', () => {
    const projection = MemoryProjection.empty()
    expect(projection.snapshot()).toEqual({ nodes: [], edges: [] })
    expect(projection.lastSeq).toBe(0)
  })
})

describe('the projection entry point', () => {
  it('never loads node:sqlite, so it runs on serverless hosts', async () => {
    const entry = fileURLToPath(new URL('../projection.ts', import.meta.url))

    const result = await build({ entryPoints: [entry], bundle: true, write: false, platform: 'node', format: 'esm', metafile: true, logLevel: 'silent' })

    const output = result.outputFiles[0].text
    expect(output).not.toContain('node:sqlite')
    expect(Object.keys(result.metafile.inputs).some((input) => input.endsWith('contextStore.ts'))).toBe(false)
  })
})
