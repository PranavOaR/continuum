import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Writable } from 'node:stream'
import type { Io } from '../io'
import { main } from '../main'

export const NOW = new Date('2026-10-16T12:00:00.000Z')

/** Tests never touch the real ~/.config/continuum. */
export const TEST_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'continuum-config-'))
process.once('exit', () => rmSync(TEST_CONFIG_DIR, { recursive: true, force: true }))

/** Nor the real ~/.claude, whose enabled plugins would change what setup and doctor report. */
export const TEST_CLAUDE_DIR = mkdtempSync(join(tmpdir(), 'continuum-claude-'))
process.once('exit', () => rmSync(TEST_CLAUDE_DIR, { recursive: true, force: true }))

function sink(lines: string[]) {
  return new Writable({
    write(chunk, _encoding, done) {
      lines.push(chunk.toString())
      done()
    },
  })
}

/** Runs the CLI in-process and captures what it prints. */
export async function cli(cwd: string, argv: string[], extra: Partial<Io> = {}) {
  const out: string[] = []
  const err: string[] = []
  const raw: string[] = []
  const code = await main(argv, {
    cwd,
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    now: () => NOW,
    // No agent is installed on the test's machine unless a test says so: setup must never find the real ones.
    machine: { path: '', home: '/nonexistent-home', platform: 'linux', exists: () => false },
    stdout: sink(raw),
    stderr: sink(raw),
    signal: new AbortController().signal,
    readStdin: async () => '',
    configDir: TEST_CONFIG_DIR,
    claudeConfigDir: TEST_CLAUDE_DIR,
    ...extra,
  })
  return { code, out: out.join('\n'), err: err.join('\n'), raw: raw.join('') }
}
