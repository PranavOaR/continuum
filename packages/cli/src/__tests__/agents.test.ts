import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { createSandbox, type Sandbox } from '@continuum/capture/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { setupCommand } from '../commands/setup'
import { EXIT_OK, EXIT_USAGE } from '../io'
import { cli, NOW, TEST_CLAUDE_DIR, TEST_CONFIG_DIR } from './harness'

const sandboxes: Sandbox[] = []
afterEach(() => {
  for (const repo of sandboxes.splice(0)) repo.cleanup()
})

function sandbox() {
  const repo = createSandbox({ 'src/login.ts': 'export const login = () => {}\n', 'package.json': '{}' })
  sandboxes.push(repo)
  return repo
}

interface Handler {
  command: string
  args: string[]
}

/** The exact command Claude Code would run for a hook event, read from the generated settings. */
function configuredHook(root: string, event: string): Handler {
  const settings = JSON.parse(readFileSync(join(root, '.claude/settings.local.json'), 'utf8'))
  return settings.hooks[event][0].hooks[0]
}

function fireHook(root: string, event: string, fields: Record<string, unknown>, sessionId: string): string {
  const { command, args } = configuredHook(root, event)
  const payload = JSON.stringify({ session_id: sessionId, cwd: root, transcript_path: '/t.jsonl', hook_event_name: event, ...fields })
  return execFileSync(command, args, { cwd: root, input: payload, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] })
}

describe('continuum setup through npx', () => {
  it('records the files it writes, so they are never reported as unexplained changes', async () => {
    const repo = sandbox()
    const io = { cwd: repo.root, out: () => {}, err: () => {}, now: () => NOW, configDir: TEST_CONFIG_DIR, claudeConfigDir: TEST_CLAUDE_DIR } as unknown as Parameters<typeof setupCommand>[0]
    // Through npx the files are portable, so they are not kept out of git and scans see them.
    const npx = { command: 'npx', args: ['-y', 'getcontinuum@0.1.0'], portable: true }
    for (const target of ['claude-code', 'codex', 'cursor']) expect(await setupCommand(io, [target], npx)).toBe(0)
    const status = (await cli(repo.root, ['status'])).out
    expect(status).toContain('all recorded')
    expect((await cli(repo.root, ['handoff'])).out).not.toContain('Changed outside agent sessions')
  })
})

describe('continuum setup through npx on Windows', () => {
  it('keeps the cmd /c configuration out of git, and names the npx command to type', async () => {
    const repo = sandbox()
    const out: string[] = []
    const io = { cwd: repo.root, out: (line: string) => out.push(line), err: () => {}, now: () => NOW, configDir: TEST_CONFIG_DIR, claudeConfigDir: TEST_CLAUDE_DIR } as unknown as Parameters<typeof setupCommand>[0]
    const windows = { command: 'cmd', args: ['/c', 'npx', '-y', 'getcontinuum@0.1.0'], portable: false }
    expect(await setupCommand(io, ['claude-code'], windows)).toBe(0)
    expect(JSON.parse(readFileSync(join(repo.root, '.mcp.json'), 'utf8')).mcpServers.continuum).toEqual({ command: 'cmd', args: ['/c', 'npx', '-y', 'getcontinuum@0.1.0', 'mcp'] })
    expect(readFileSync(join(repo.root, '.git/info/exclude'), 'utf8')).toContain('/.mcp.json')
    expect(out).toContain('The configuration runs Continuum through `cmd /c npx`, which works only on Windows, so it is kept out of git.')
    expect(out.at(-1)).toBe('See what Continuum records: npx -y getcontinuum@0.1.0 serve')
  })
})

describe('continuum setup claude-code', () => {
  it('changes nothing when the repository config cannot be used', async () => {
    const repo = sandbox()
    await cli(repo.root, ['init'])
    writeFileSync(join(repo.root, '.continuum/config.json'), JSON.stringify({ redactPatterns: ['(unclosed'] }))
    const setup = await cli(repo.root, ['setup', 'claude-code'])
    expect(setup.code).not.toBe(0)
    expect(setup.err).toContain('(unclosed')
    expect(existsSync(join(repo.root, '.claude/settings.local.json'))).toBe(false)
  })

  it('warns when the Continuum plugin is also enabled, since every hook would then run twice', async () => {
    const repo = sandbox()
    mkdirSync(join(repo.root, '.claude'), { recursive: true })
    writeFileSync(join(repo.root, '.claude/settings.json'), JSON.stringify({ enabledPlugins: { 'continuum@continuum': true } }))
    const setup = await cli(repo.root, ['setup', 'claude-code'])
    expect(setup.code).toBe(0)
    expect(setup.err).toContain('plugin')
    expect(setup.err).toContain('setup claude-code --remove')
    expect((await cli(sandbox().root, ['setup', 'claude-code'])).err).toBe('')
  })

  it('initializes, wires hooks and MCP, and removes them again', async () => {
    const repo = sandbox()
    const setup = await cli(repo.root, ['setup', 'claude-code'])
    expect(setup.code).toBe(0)
    expect(setup.out).toContain('(and initialized Continuum)')
    expect(setup.out.trim().split('\n').at(-1)).toBe('See what Continuum records: continuum serve')
    expect(setup.out).toContain('created   .claude/settings.local.json')
    expect(setup.out).toContain('created   .mcp.json')
    expect(repo.git('status', '--porcelain')).not.toMatch(/\.mcp\.json|\.claude|\.continuum/)
    expect((await cli(repo.root, ['status'])).out).toContain('2 tracked files · all recorded')

    const removed = await cli(repo.root, ['setup', 'claude-code', '--remove'])
    expect(removed.out).toContain('removed   .claude/settings.local.json')
    expect(existsSync(join(repo.root, '.mcp.json'))).toBe(false)
  })

  it('removing from a repository that never used Continuum creates nothing', async () => {
    const repo = sandbox()
    const result = await cli(repo.root, ['setup', 'claude-code', '--remove'])
    expect(result.out).toContain('nothing to remove')
    expect(existsSync(join(repo.root, '.continuum'))).toBe(false)
  })

  it('validates its arguments', async () => {
    const repo = sandbox()
    expect(await cli(repo.root, ['setup'])).toMatchObject({ code: EXIT_USAGE, err: expect.stringContaining('no supported agent found on this machine') })
    expect((await cli(repo.root, ['setup', 'windsurf'])).err).toContain('unsupported setup target')
    expect((await cli(repo.root, ['setup', 'claude-code', '--force'])).code).toBe(EXIT_USAGE)
  })
})

describe('continuum setup with no agent', () => {
  const machineWith = (paths: string[]) => ({ path: '/usr/local/bin', home: '/home/dev', platform: 'linux' as const, exists: (path: string) => paths.includes(path.replaceAll('\\', '/')) })

  it('connects every agent installed on this machine, and says which', async () => {
    const repo = sandbox()
    const result = await cli(repo.root, ['setup'], { machine: machineWith(['/usr/local/bin/claude', '/home/dev/.codex']) })
    expect(result.code).toBe(EXIT_OK)
    expect(result.out).toContain('Found Claude Code, Codex on this machine. Connecting each to this repository.')
    expect(result.out).toContain('Connected Claude Code to Continuum')
    expect(result.out).toContain('Connected Codex to Continuum')
    expect(result.out).not.toContain('Connected Cursor')
    // One closing guide and one last line, however many agents were connected.
    expect(result.out.match(/See what Continuum records:/g)).toHaveLength(1)
  })

  it('finds an agent by its command alone, as Antigravity CLI is found', async () => {
    const repo = sandbox()
    const result = await cli(repo.root, ['setup'], { machine: machineWith(['/usr/local/bin/agy']) })
    expect(result.out).toContain('Found Antigravity CLI on this machine. Connecting it to this repository.')
  })
})

describe('continuum ingest', () => {
  it('ignores repositories without Continuum and reports malformed payloads without blocking', async () => {
    const repo = sandbox()
    const payload = JSON.stringify({ session_id: 's', cwd: repo.root, hook_event_name: 'Stop' })
    expect(await cli(repo.root, ['ingest'], { readStdin: async () => payload })).toMatchObject({ code: 0, out: '' })
    const bad = await cli(repo.root, ['ingest'], { readStdin: async () => '{nope' })
    expect(bad.code).toBe(1)
    expect(bad.err).toContain('Invalid Claude Code hook payload: not JSON')
  })

  it('answers a Stop hook with a systemMessage, which Claude Code shows the user', async () => {
    const repo = sandbox()
    await cli(repo.root, ['setup', 'claude-code'])
    const send = (fields: Record<string, unknown>) =>
      cli(repo.root, ['ingest'], { readStdin: async () => JSON.stringify({ session_id: 's', cwd: repo.root, transcript_path: '/t.jsonl', ...fields }) })
    await send({ hook_event_name: 'SessionStart', source: 'startup' })
    writeFileSync(join(repo.root, 'src/login.ts'), 'export const login = () => true\n')
    await send({ hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: join(repo.root, 'src/login.ts') } })
    const stop = await send({ hook_event_name: 'Stop', last_assistant_message: 'Done.' })
    expect(JSON.parse(stop.out)).toEqual({ systemMessage: 'Continuum recorded 1 file edit for the next session.' })
  })
})

describe('continuum handoff', () => {
  it('prints the briefing and validates --max-chars', async () => {
    const repo = sandbox()
    await cli(repo.root, ['init'])
    const result = await cli(repo.root, ['handoff', '--max-chars', '800'])
    expect(result.out).toContain('# Continuum handoff:')
    expect(result.out.length).toBeLessThanOrEqual(800)
    expect((await cli(repo.root, ['handoff', '--max-chars', '10'])).code).toBe(EXIT_USAGE)
    expect((await cli(repo.root, ['handoff', 'extra'])).err).toContain('Unexpected arguments: extra')
  })
})

describe('Claude Code session, end to end through the configured commands', () => {
  it('captures one session and briefs the next one', async () => {
    const repo = sandbox()
    await cli(repo.root, ['setup', 'claude-code'])

    // Session 1: Claude edits a file, reports progress, and the session ends.
    expect(fireHook(repo.root, 'SessionStart', { source: 'startup' }, 'one')).toBe('')
    repo.write('src/login.ts', 'export const login = (user: string) => user\n')
    fireHook(repo.root, 'PostToolUse', { tool_name: 'Edit', tool_input: { file_path: join(repo.root, 'src/login.ts') } }, 'one')
    fireHook(repo.root, 'Stop', { last_assistant_message: 'Login now takes a user. Next: add the session cookie.' }, 'one')
    fireHook(repo.root, 'SessionEnd', { reason: 'prompt_input_exit' }, 'one')

    // Session 2 starts fresh and is told where session 1 left off.
    const output = JSON.parse(fireHook(repo.root, 'SessionStart', { source: 'startup' }, 'two'))
    expect(output.hookSpecificOutput.hookEventName).toBe('SessionStart')
    const context: string = output.hookSpecificOutput.additionalContext
    expect(context).toContain('"Login now takes a user. Next: add the session cookie."')
    expect(context).toContain('Files it changed: `src/login.ts`')

    // The agent can pull the same state over MCP, using the configured server command.
    const server = JSON.parse(readFileSync(join(repo.root, '.mcp.json'), 'utf8')).mcpServers.continuum
    const transport = new StdioClientTransport({ command: server.command, args: server.args, cwd: repo.root, stderr: 'pipe' })
    const client = new Client({ name: 'e2e', version: '0' })
    await client.connect(transport)
    try {
      const recorded = await client.callTool({ name: 'record_decision', arguments: { title: 'Cookie is httpOnly', files: ['src/login.ts'] } })
      expect(recorded.isError).toBeFalsy()
      const handoff = await client.callTool({ name: 'get_handoff', arguments: {} })
      const text = (handoff.content as { text: string }[])[0].text
      expect(text).toContain('Decision: Cookie is httpOnly.')
      expect(text).toContain('Login now takes a user.')
    } finally {
      await client.close()
    }
  }, 60_000)
})

describe('VS Code (Copilot) session, end to end through the configured commands', () => {
  /** Runs a configured VS Code hook as VS Code does: one shell string, the payload on stdin, from the workspace folder. */
  function fireVsCodeHook(root: string, event: string, fields: Record<string, unknown>, sessionId: string): string {
    const { hooks } = JSON.parse(readFileSync(join(root, '.github/hooks/continuum.json'), 'utf8'))
    const payload = JSON.stringify({ timestamp: NOW.toISOString(), session_id: sessionId, hook_event_name: event, ...fields })
    return execFileSync('sh', ['-c', hooks[event][0].command], { cwd: root, input: payload, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] })
  }

  /** PostToolUse records in the background; wait until the edit is in the store. */
  async function waitForHandoff(root: string, text: string): Promise<string> {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const { out } = await cli(root, ['handoff'])
      if (out.includes(text)) return out
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error(`the handoff never showed ${text}`)
  }

  it('captures an edit without cwd in the payload, briefs the next chat, and serves MCP from the workspace folder', async () => {
    const repo = sandbox()
    await cli(repo.root, ['setup', 'vscode'])

    expect(fireVsCodeHook(repo.root, 'SessionStart', { source: 'new' }, 'chat-1')).toBe('')
    repo.write('src/login.ts', 'export const login = (user: string) => user\n')
    // VS Code may leave out cwd; the hook runs in the workspace folder.
    expect(fireVsCodeHook(repo.root, 'PostToolUse', { tool_name: 'replace_string_in_file', tool_input: { filePath: join(repo.root, 'src/login.ts') }, tool_response: '' }, 'chat-1')).toBe('')
    expect(await waitForHandoff(repo.root, 'Files it changed: `src/login.ts`')).toContain('VS Code Copilot session')

    const output = JSON.parse(fireVsCodeHook(repo.root, 'SessionStart', { source: 'new' }, 'chat-2'))
    expect(output.hookSpecificOutput).toMatchObject({ hookEventName: 'SessionStart', additionalContext: expect.stringContaining('`src/login.ts`') })

    const server = JSON.parse(readFileSync(join(repo.root, '.vscode/mcp.json'), 'utf8')).servers.continuum
    expect(server.cwd).toBe('${workspaceFolder}')
    const transport = new StdioClientTransport({ command: server.command, args: server.args, cwd: server.cwd.replace('${workspaceFolder}', repo.root), stderr: 'pipe' })
    const client = new Client({ name: 'e2e-vscode', version: '0' })
    await client.connect(transport)
    try {
      const handoff = await client.callTool({ name: 'get_handoff', arguments: {} })
      // The second chat is now the latest session; the first one, with its edit, is listed before it.
      const text = (handoff.content as { text: string }[])[0].text
      expect(text).toContain('Latest: VS Code Copilot session')
      expect(text).toContain('## Earlier sessions')
    } finally {
      await client.close()
    }
  }, 60_000)
})

describe('continuum setup antigravity', () => {
  const payload = (root: string, extra: Record<string, unknown> = {}) => JSON.stringify({ conversationId: 'agy-1', workspacePaths: [root], transcriptPath: '/t.json', ...extra })

  it('connects Antigravity CLI, whose hooks reply with the JSON it reads, and uninstall removes it all', async () => {
    const repo = createSandbox({ 'src/app.ts': 'export const app = 1\n' })
    sandboxes.push(repo)
    const setup = await cli(repo.root, ['setup', 'antigravity'])
    expect(setup.code).toBe(EXIT_OK)
    expect(setup.out).toContain('Connected Antigravity CLI to Continuum')
    expect(setup.out).toContain('.agents/hooks.json')
    expect((await cli(repo.root, ['doctor'])).out).toContain('✓ Antigravity CLI hooks registered')

    const ingest = (event: string, extra: Record<string, unknown> = {}) => cli(repo.root, ['ingest', '--agent', 'antigravity', '--event', event], { readStdin: async () => payload(repo.root, extra) })
    expect(JSON.parse((await ingest('SessionStart')).out)).toEqual({})
    repo.write('src/app.ts', 'export const app = 2\n')
    expect(JSON.parse((await ingest('PostToolUse', { toolCall: { name: 'write_to_file', args: { TargetFile: join(repo.root, 'src/app.ts') } } })).out)).toEqual({})
    expect(JSON.parse((await ingest('Stop', { fullyIdle: true })).out)).toEqual({ decision: 'stop' })
    const next = JSON.parse((await cli(repo.root, ['ingest', '--agent', 'antigravity', '--event', 'SessionStart'], { readStdin: async () => payload(repo.root, { conversationId: 'agy-2' }) })).out)
    expect(next.injectSteps[0].systemMessage.systemMessage).toContain('Antigravity CLI session')
    expect(next.injectSteps[0].systemMessage.systemMessage).toContain('`src/app.ts`')

    const removed = await cli(repo.root, ['uninstall'])
    expect(removed.out).toContain('.agents/hooks.json')
    expect(existsSync(join(repo.root, '.agents'))).toBe(false)
  })

  it('still replies, and exits 0, when the payload cannot be read', async () => {
    const repo = createSandbox({ 'a.ts': 'a' })
    sandboxes.push(repo)
    await cli(repo.root, ['setup', 'antigravity'])
    const broken = await cli(repo.root, ['ingest', '--agent', 'antigravity', '--event', 'Stop'], { readStdin: async () => 'not json' })
    expect(broken.code).toBe(EXIT_OK)
    expect(JSON.parse(broken.out)).toEqual({ decision: 'stop' })
    expect(broken.err).toContain('continuum:')
  })
})
