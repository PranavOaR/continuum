import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { openWorkspace } from '@continuum/capture'
import { createSandbox, type Sandbox } from '@continuum/capture/testing'
import { hashContent } from '@continuum/store'
import { afterEach, describe, expect, it } from 'vitest'
import { EXIT_OK, EXIT_USAGE } from '../io'
import { redactDeep } from '../json'
import { cli, NOW } from './harness'

const sandboxes: Sandbox[] = []
afterEach(() => {
  for (const repo of sandboxes.splice(0)) repo.cleanup()
})

const SESSION = 'export const createSession = () => 1\n'

/** A repository with a decision anchored to src/session.ts and a masked customer id in its title. */
async function repoWithMemory() {
  const repo = createSandbox({ 'src/session.ts': SESSION, 'README.md': 'r' })
  sandboxes.push(repo)
  await cli(repo.root, ['init'])
  const { store } = await openWorkspace(repo.root)
  const at = new Date(NOW.getTime() - 3_600_000).toISOString()
  store.recordAll([
    { type: 'task.upserted', payload: { id: 'billing', title: 'Invoice export', status: 'completed' }, evidence: 'agent-reported', source: 'mcp', occurredAt: at },
    { type: 'memory.recorded', payload: { id: 'idem', kind: 'decision', title: 'Retries are safe for ACME-123456', body: 'Handlers check the idempotency key.', taskId: 'billing', anchors: { 'file:src/session.ts': hashContent(SESSION) } }, evidence: 'agent-reported', source: 'mcp', occurredAt: at },
  ])
  store.close()
  writeFileSync(join(repo.root, '.continuum', 'config.json'), JSON.stringify({ redactPatterns: ['ACME-[0-9]{6}'] }))
  return repo
}

/** Runs a command and parses its output, which must be one JSON document and nothing else. */
async function json(cwd: string, argv: string[]) {
  const result = await cli(cwd, argv)
  expect(result.code).toBe(EXIT_OK)
  return JSON.parse(result.out)
}

describe('--json on read commands', () => {
  it('search prints its results as JSON, masked like the text output', async () => {
    const repo = await repoWithMemory()
    const output = await json(repo.root, ['search', 'retries', '--json'])
    expect(output).toMatchObject({ version: 1, query: 'retries' })
    expect(output.results).toHaveLength(1)
    expect(output.results[0]).toMatchObject({ kind: 'decision', title: 'Retries are safe for [redacted]', evidence: 'agent-reported', task: 'Invoice export', anchors: ['src/session.ts'] })
  })

  it('takes --json before the words too', async () => {
    const repo = await repoWithMemory()
    expect((await json(repo.root, ['search', '--json', 'idempotency'])).results).toHaveLength(1)
  })

  it('why prints the records behind a file', async () => {
    const repo = await repoWithMemory()
    const output = await json(repo.root, ['why', 'src/session.ts', '--json'])
    expect(output).toMatchObject({ version: 1, target: 'src/session.ts', known: true })
    expect(output.decisions[0].decision.title).toBe('Retries are safe for [redacted]')
  })

  it('handoff prints the briefing text and its length', async () => {
    const repo = await repoWithMemory()
    const output = await json(repo.root, ['handoff', '--json'])
    expect(output.version).toBe(1)
    expect(typeof output.briefing).toBe('string')
    expect(output.chars).toBe(output.briefing.length)
  })

  it('status prints the workspace, files and checks', async () => {
    const repo = await repoWithMemory()
    const output = await json(repo.root, ['status', '--json'])
    expect(output).toMatchObject({ version: 1, workspace: repo.root, trackedFiles: 2, unrecordedChanges: 0, checks: [] })
    expect(Array.isArray(output.hooks)).toBe(true)
  })

  it('doctor prints its findings and whether any failed', async () => {
    const repo = await repoWithMemory()
    const result = await cli(repo.root, ['doctor', '--json'])
    const output = JSON.parse(result.out)
    expect(output.version).toBe(1)
    expect(output.findings.length).toBeGreaterThan(0)
    for (const finding of output.findings) expect(['ok', 'warn', 'fail']).toContain(finding.status)
    expect(output.failures).toBe(output.findings.filter((finding: { status: string }) => finding.status === 'fail').length)
  })

  it('refuses --json given twice', async () => {
    const repo = await repoWithMemory()
    expect((await cli(repo.root, ['status', '--json', '--json'])).code).toBe(EXIT_USAGE)
  })
})

describe('redactDeep', () => {
  it('masks every string in nested objects and arrays, and leaves other values alone', () => {
    const mask = (text: string) => text.replaceAll('secret', '[redacted]')
    expect(redactDeep({ a: 'a secret', b: [{ c: 'secret' }, 2, null, true] }, mask)).toEqual({ a: 'a [redacted]', b: [{ c: '[redacted]' }, 2, null, true] })
  })
})
