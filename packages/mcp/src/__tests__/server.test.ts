import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { initWorkspace, openWorkspace, runCheck, scanRepository } from '@continuum/capture'
import { createSandbox, type Sandbox } from '@continuum/capture/testing'
import { Writable } from 'node:stream'
import { afterEach, describe, expect, it } from 'vitest'
import { createContinuumServer } from '../server'

const NOW = new Date('2026-10-16T12:00:00.000Z')
const sandboxes: Sandbox[] = []
const clients: Client[] = []
const dirs: string[] = []

afterEach(async () => {
  for (const client of clients.splice(0)) await client.close()
  for (const repo of sandboxes.splice(0)) repo.cleanup()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const silent = () => new Writable({ write: (_chunk, _encoding, done) => done() })

async function connect(cwd: string) {
  const server = createContinuumServer({ cwd, version: '0.0.0-test', now: () => NOW })
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'test-client', version: '0.0.0' })
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
  clients.push(client)
  return client
}

async function initializedRepo(files: Record<string, string> = { 'src/auth.ts': 'auth', 'src/db.ts': 'db', '.gitignore': 'dist/\n' }) {
  const repo = createSandbox(files)
  sandboxes.push(repo)
  const { store } = await initWorkspace(repo.root)
  await scanRepository(store, repo.root)
  await runCheck(store, { root: repo.root, command: process.execPath, args: ['-e', '0'], name: 'unit', stdout: silent(), stderr: silent() })
  store.close()
  return repo
}

function text(result: Awaited<ReturnType<Client['callTool']>>): string {
  const [first] = result.content as { type: string; text: string }[]
  return first?.text ?? ''
}

describe('Continuum MCP server', () => {
  it('lists its tools with read-only hints on the read tools', async () => {
    const client = await connect((await initializedRepo()).root)
    const { tools } = await client.listTools()
    expect(tools.map((tool) => tool.name).sort()).toEqual(['get_context', 'get_handoff', 'get_project_state', 'get_replay', 'record_decision', 'search_memory', 'start_task', 'update_task', 'why'])
    expect(tools.find((tool) => tool.name === 'search_memory')?.annotations?.readOnlyHint).toBe(true)
    expect(tools.find((tool) => tool.name === 'get_handoff')?.annotations?.readOnlyHint).toBe(true)
    expect(tools.find((tool) => tool.name === 'why')?.annotations?.readOnlyHint).toBe(true)
    expect(tools.find((tool) => tool.name === 'get_replay')?.annotations?.readOnlyHint).toBe(true)
    expect(tools.find((tool) => tool.name === 'record_decision')?.annotations?.readOnlyHint).toBe(false)
  })

  it('why explains a file from the decisions anchored to it', async () => {
    const repo = await initializedRepo()
    const client = await connect(repo.root)
    await client.callTool({ name: 'start_task', arguments: { title: 'Billing webhooks' } })
    await client.callTool({ name: 'record_decision', arguments: { title: 'Retries are safe', body: 'Handlers check the idempotency key.', files: ['src/db.ts'] } })
    const why = text(await client.callTool({ name: 'why', arguments: { target: 'src/db.ts' } }))
    expect(why).toContain('Retries are safe')
    expect(why).toContain('What is recorded about src/db.ts: 1 decision')
  })

  it('why refuses a path outside the repository', async () => {
    const client = await connect((await initializedRepo()).root)
    const result = await client.callTool({ name: 'why', arguments: { target: '../elsewhere.ts' } })
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('not a path inside this repository')
  })

  it("get_replay tells the current task's history, oldest first, with evidence labels", async () => {
    const repo = await initializedRepo()
    const client = await connect(repo.root)
    await client.callTool({ name: 'start_task', arguments: { title: 'Billing webhooks' } })
    await client.callTool({ name: 'record_decision', arguments: { title: 'Retries are safe', body: 'Handlers check the idempotency key.', files: ['src/db.ts'] } })
    const replay = text(await client.callTool({ name: 'get_replay', arguments: {} }))
    expect(replay).toContain('Replay of task "Billing webhooks"')
    expect(replay.indexOf('Task started: Billing webhooks')).toBeLessThan(replay.indexOf('Retries are safe'))
    expect(replay).toContain('[agent-reported]')
  })

  it('get_replay refuses an unknown task', async () => {
    const client = await connect((await initializedRepo()).root)
    const result = await client.callTool({ name: 'get_replay', arguments: { task_id: 'nope' } })
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('No task "nope"')
  })

  it('search_memory finds a decision recorded on an earlier task by a word in its body', async () => {
    const repo = await initializedRepo()
    const client = await connect(repo.root)
    await client.callTool({ name: 'start_task', arguments: { title: 'Billing webhooks' } })
    await client.callTool({ name: 'record_decision', arguments: { title: 'Retries are safe', body: 'Handlers check the idempotency key before writing.', files: ['src/db.ts'] } })
    await client.callTool({ name: 'update_task', arguments: { status: 'completed' } })
    await client.callTool({ name: 'start_task', arguments: { title: 'Google sign-in' } })

    const found = text(await client.callTool({ name: 'search_memory', arguments: { query: 'idempotency' } }))
    expect(found).toContain('1 record matches "idempotency"')
    expect(found).toContain('[agent-reported] decision: Retries are safe')
    expect(found).toContain('task "Billing webhooks"')
    expect(found).toContain('anchored to src/db.ts')
    expect(text(await client.callTool({ name: 'search_memory', arguments: { query: 'kubernetes' } }))).toContain('Nothing recorded matches "kubernetes"')
    expect((await client.callTool({ name: 'search_memory', arguments: { query: '  ' } })).isError).toBe(true)
  })

  it("search_memory masks results with today's redaction patterns and hides anchors .continuumignore lists", async () => {
    const repo = await initializedRepo()
    const client = await connect(repo.root)
    await client.callTool({ name: 'record_decision', arguments: { title: 'Customer ACME-123456 needs webhooks', body: 'Agreed on the call.', files: ['src/db.ts'] } })
    writeFileSync(join(repo.root, '.continuum', 'config.json'), JSON.stringify({ redactPatterns: ['ACME-[0-9]{6}'] }))
    writeFileSync(join(repo.root, '.continuumignore'), 'src/db.ts\n')

    const found = text(await client.callTool({ name: 'search_memory', arguments: { query: 'webhooks ACME-123456' } }))
    expect(found).toContain('Customer [redacted] needs webhooks')
    expect(found).not.toContain('ACME-123456')
    expect(found).not.toContain('src/db.ts')
  })

  it('get_context lifts a decision that holds the words of the query', async () => {
    const repo = await initializedRepo()
    const client = await connect(repo.root)
    await client.callTool({ name: 'record_decision', arguments: { title: 'Retries are safe', body: 'Handlers check the idempotency key.' } })
    await client.callTool({ name: 'record_decision', arguments: { title: 'Use pnpm', body: 'Workspaces.' } })
    const ranked = text(await client.callTool({ name: 'get_context', arguments: { query: 'idempotency' } }))
    expect(ranked).toMatch(/matches "idempotency"; project-wide\) \[agent-reported\] decision: Retries are safe/)
    expect(ranked.indexOf('Retries are safe')).toBeLessThan(ranked.indexOf('Use pnpm'))
  })

  it('returns ranked context within a token budget', async () => {
    const client = await connect((await initializedRepo()).root)
    const ranked = text(await client.callTool({ name: 'get_context', arguments: { budget_tokens: 400 } }))
    expect(ranked).toContain('Context ranked for this task (score; why).')
    expect(ranked).toMatch(/- \(\d\.\d\d; [^)]+\) \[verified\] unit: PASSED/)
    const unknown = await client.callTool({ name: 'get_context', arguments: { task_id: 'nope' } })
    expect(unknown.isError).toBe(true)
  })

  it('returns a handoff judged against the current code', async () => {
    const repo = await initializedRepo()
    const client = await connect(repo.root)
    expect(text(await client.callTool({ name: 'get_handoff', arguments: {} }))).toContain('- [verified] passed: `unit`')
    repo.write('src/auth.ts', 'changed')
    const handoff = text(await client.callTool({ name: 'get_handoff', arguments: {} }))
    expect(handoff).toContain('OUT OF DATE: `unit`')
    expect(handoff).toContain('changed since: `src/auth.ts`')
    expect(handoff).toContain('- modified `src/auth.ts`')
  })

  it('honours and validates the handoff size limit', async () => {
    const client = await connect((await initializedRepo()).root)
    const short = text(await client.callTool({ name: 'get_handoff', arguments: { max_chars: 1000 } }))
    expect(short.length).toBeLessThanOrEqual(1000)
    const invalid = await client.callTool({ name: 'get_handoff', arguments: { max_chars: 5 } })
    expect(invalid.isError).toBe(true)
  })

  it('returns structured state as JSON', async () => {
    const client = await connect((await initializedRepo()).root)
    const state = JSON.parse(text(await client.callTool({ name: 'get_project_state', arguments: {} })))
    expect(state).toMatchObject({ files: { tracked: 3, unrecorded: [], unrecordedTotal: 0 }, checks: [{ name: 'unit', status: 'passed' }] })
  })

  it('tells agents nothing about records you resolved', async () => {
    const repo = await initializedRepo()
    const client = await connect(repo.root)
    await client.callTool({ name: 'record_decision', arguments: { title: 'Still applies', kind: 'decision' } })
    await client.callTool({ name: 'record_decision', arguments: { title: 'Fixed long ago', kind: 'known-issue' } })
    const { store } = await openWorkspace(repo.root)
    const key = store.graph.keysOfKind('memory').find((candidate) => store.graph.get(candidate)?.props.title === 'Fixed long ago') as string
    store.record({ type: 'memory.recorded', payload: { id: key.slice('memory:'.length), kind: 'known-issue', title: 'Fixed long ago', body: '', anchors: {}, review: 'resolved' }, evidence: 'user-reported', source: 'dashboard', occurredAt: NOW.toISOString() })
    store.close()

    const state = text(await client.callTool({ name: 'get_project_state', arguments: {} }))
    expect(state).toContain('Still applies')
    expect(state).not.toContain('Fixed long ago')
    expect(state).not.toContain('resolvedDecisions')
    expect(text(await client.callTool({ name: 'get_handoff', arguments: {} }))).not.toContain('Fixed long ago')
    expect(text(await client.callTool({ name: 'get_context', arguments: {} }))).not.toContain('Fixed long ago')
  })

  it('records decisions anchored to files and flags them when those files change', async () => {
    const repo = await initializedRepo()
    const client = await connect(join(repo.root, 'src'))
    const recorded = await client.callTool({
      name: 'record_decision',
      arguments: { title: 'Sessions live in db.ts', body: 'Do not cache sessions in auth.ts.', files: ['db.ts'] },
    })
    expect(recorded.isError).toBeFalsy()
    expect(text(recorded)).toMatch(/^Recorded decision [0-9a-f-]{36}, anchored to 1 file\./)
    expect(text(await client.callTool({ name: 'get_handoff', arguments: {} }))).toContain('[agent-reported] Decision: Sessions live in db.ts. Do not cache sessions in auth.ts.')
    repo.write('src/db.ts', 'rewritten')
    expect(text(await client.callTool({ name: 'get_handoff', arguments: {} }))).toContain('(anchored code changed since: `src/db.ts`)')
  })

  it('redacts secrets in recorded notes', async () => {
    const repo = await initializedRepo()
    const client = await connect(repo.root)
    const value = ['not', 'real', 'value'].join('-')
    await client.callTool({ name: 'record_decision', arguments: { title: 'Staging creds', body: `Use API_KEY=${value} for staging`, kind: 'known-issue' } })
    const handoff = text(await client.callTool({ name: 'get_handoff', arguments: {} }))
    expect(handoff).toContain('Known issue: Staging creds. Use API_KEY=[redacted] for staging')
    expect(handoff).not.toContain(value)
  })

  it("masks the repository's own patterns in decisions and tasks", async () => {
    const repo = await initializedRepo()
    repo.write('.continuum/config.json', JSON.stringify({ redactPatterns: ['CUST-[0-9]{5}'] }))
    const client = await connect(repo.root)
    await client.callTool({ name: 'record_decision', arguments: { title: 'Refund CUST-12345', body: 'Only CUST-12345 is affected', kind: 'known-issue' } })
    await client.callTool({ name: 'start_task', arguments: { title: 'Fix CUST-54321 import', steps: ['Reproduce with CUST-54321'] } })
    await client.callTool({ name: 'update_task', arguments: { next_action: 'Email CUST-54321' } })
    const handoff = text(await client.callTool({ name: 'get_handoff', arguments: {} }))
    expect(handoff).toContain('Refund [redacted]')
    expect(handoff).toContain('Fix [redacted] import')
    expect(handoff).not.toMatch(/CUST-\d/)
  })

  it('tells the agent to fix a config it cannot read, and records nothing', async () => {
    const repo = await initializedRepo()
    repo.write('.continuum/config.json', '{ "redactPatterns": [')
    const client = await connect(repo.root)
    const result = await client.callTool({ name: 'record_decision', arguments: { title: 'anything' } })
    expect(result.isError).toBe(true)
    expect(text(result)).toMatch(/config\.json is not valid/)
  })

  it('rejects anchors outside the repository, ignored by git, or missing', async () => {
    const repo = await initializedRepo()
    repo.write('dist/out.js', 'built')
    const client = await connect(repo.root)
    const attempt = (files: string[]) => client.callTool({ name: 'record_decision', arguments: { title: 't', files } })
    expect(text(await attempt(['../outside.ts']))).toContain('Files must be inside the repository: ../outside.ts')
    expect(text(await attempt(['dist/out.js']))).toContain('Files ignored by git cannot anchor a decision: dist/out.js')
    expect(text(await attempt(['src/nope.ts']))).toContain('Files not found (symlinks are not followed): src/nope.ts')
    symlinkSync('/etc/hosts', join(repo.root, 'hosts-link'))
    expect(text(await attempt(['hosts-link']))).toContain('Files not found (symlinks are not followed): hosts-link')
    expect((await attempt(['src/nope.ts'])).isError).toBe(true)
  })

  it('explains how to set up Continuum when the repository has none', async () => {
    const repo = createSandbox({ 'a.ts': 'a' })
    sandboxes.push(repo)
    const client = await connect(repo.root)
    const result = await client.callTool({ name: 'get_handoff', arguments: {} })
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('Run `continuum init` first')
    const plain = mkdtempSync(join(tmpdir(), 'continuum-plain-'))
    dirs.push(plain)
    expect(text(await (await connect(plain)).callTool({ name: 'get_project_state', arguments: {} }))).toContain('Not inside a git repository')
  })
})

describe('decisions anchored to a symbol', () => {
  const AUTH = 'export function login(user: string) {\n  return user\n}\n\nexport function logout() {\n  return null\n}\n'

  it('go stale only when that symbol changes, not when the rest of its file does', async () => {
    const repo = await initializedRepo({ 'src/auth.ts': AUTH })
    const client = await connect(repo.root)
    const recorded = await client.callTool({ name: 'record_decision', arguments: { title: 'login returns the raw user', files: ['src/auth.ts#login'] } })
    expect(recorded.isError).toBeFalsy()

    repo.write('src/auth.ts', AUTH.replace('return null', 'return undefined'))
    const afterOther = text(await client.callTool({ name: 'get_handoff', arguments: {} }))
    expect(afterOther).toContain('login returns the raw user')
    expect(afterOther).not.toContain('anchored code changed')

    repo.write('src/auth.ts', AUTH.replace('return user', 'return user.trim()'))
    const afterLogin = text(await client.callTool({ name: 'get_handoff', arguments: {} }))
    expect(afterLogin).toContain('(anchored code changed since: `src/auth.ts#login`)')
  })

  it('treats an existing file whose name contains # as a file', async () => {
    const repo = await initializedRepo({ 'docs/a#b.md': 'notes', 'src/auth.ts': AUTH })
    const client = await connect(repo.root)
    expect((await client.callTool({ name: 'record_decision', arguments: { title: 'Docs layout', files: ['docs/a#b.md'] } })).isError).toBeFalsy()
  })

  it('names the symbols that do exist when asked for one that does not', async () => {
    const repo = await initializedRepo({ 'src/auth.ts': AUTH })
    const client = await connect(repo.root)
    const result = await client.callTool({ name: 'record_decision', arguments: { title: 't', files: ['src/auth.ts#signin'] } })
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('No top-level "signin" in src/auth.ts. Its symbols: login, logout.')
  })
})
