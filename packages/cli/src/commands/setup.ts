import { initWorkspace, locateWorkspace, readConfig, registerRepository, scanRepository, unregisterRepository } from '@continuum/capture'
import {
  isContinuumPluginEnabled,
  MCP_FILE,
  removeAntigravitySetup,
  removeClaudeCodeSetup,
  removeCodexSetup,
  removeCursorSetup,
  removeVsCodeSetup,
  setupAntigravity,
  setupClaudeCode,
  setupCodex,
  setupCursor,
  setupVsCode,
  type Invocation,
  type SetupResult,
} from '@continuum/claude-code'
import { printBanner } from '../banner'
import { commandGuide } from '../commandGuide'
import { detectAgents, machineEnvironment } from '../detectAgents'
import { PLUGIN_AND_SETUP, PLUGIN_AND_SETUP_FIX } from '../doctor'
import { EXIT_OK, EXIT_USAGE, type Io } from '../io'

interface Target {
  name: string
  setup: (root: string, invocation: Invocation) => Promise<SetupResult>
  remove: (root: string) => Promise<SetupResult>
  /** What to do next, shown after setup. */
  next: (invocation: Invocation) => string[]
  /** What can be committed to share the setup with your team, when it runs through npx. */
  shared: string
}

export const TARGETS: Record<string, Target> = {
  'claude-code': {
    name: 'Claude Code',
    setup: setupClaudeCode,
    remove: removeClaudeCodeSetup,
    next: () => [
      'Next: start (or restart) Claude Code in this repository and approve the "continuum" MCP server.',
      'New sessions are briefed on where the last one left off; edits and progress are recorded as you work.',
    ],
    shared: MCP_FILE,
  },
  codex: {
    name: 'Codex',
    setup: setupCodex,
    remove: removeCodexSetup,
    next: () => [
      'Next: start Codex in this repository and trust the project when it asks (Codex loads .codex/ only for trusted projects).',
      'Then run /hooks in Codex and trust the Continuum hooks; Codex runs new hooks only after you review them.',
      'New sessions are briefed on where the last one left off; edits (apply_patch) and progress are recorded as you work.',
      'Codex does not report exit codes, so record tests with `continuum run -- <command>` for verified results.',
    ],
    shared: '.codex/',
  },
  cursor: {
    name: 'Cursor',
    setup: setupCursor,
    remove: removeCursorSetup,
    next: () => [
      'Next: open this repository in Cursor and enable the "continuum" MCP server in Settings → MCP.',
      'The always-applied rule asks Cursor to read the handoff first and keep the task current through the MCP tools.',
      'Cursor has no hooks Continuum uses: run `continuum session start --agent cursor` and `continuum start` to capture its edits.',
    ],
    shared: '.cursor/',
  },
  vscode: {
    name: 'VS Code (GitHub Copilot)',
    setup: setupVsCode,
    remove: removeVsCodeSetup,
    next: () => [
      'Next: open this repository in VS Code, trust the workspace, and start the "continuum" server when VS Code offers to (or from .vscode/mcp.json).',
      'Copilot agent sessions are then briefed on where the last one left off, and its edits and progress are recorded as you work.',
      'Agent hooks are a preview in VS Code 1.109+; check that the chat.useHooks setting is on. Without them, the instructions file asks Copilot to call get_handoff.',
      'VS Code does not report exit codes, so record tests with `continuum run -- <command>` for verified results.',
    ],
    shared: '.vscode/mcp.json and .github/',
  },
  antigravity: {
    name: 'Antigravity CLI',
    setup: setupAntigravity,
    remove: removeAntigravitySetup,
    next: () => [
      'Next: start Antigravity CLI (agy) in this repository. It loads .agents/hooks.json and .agents/mcp_config.json from the project.',
      'New conversations are briefed on where the last one left off, and its file edits are recorded as you work.',
      'Antigravity does not report exit codes, so record tests with `continuum run -- <command>` for verified results.',
    ],
    shared: '.agents/hooks.json',
  },
}

export const SETUP_USAGE = `Usage: continuum setup [${Object.keys(TARGETS).join('|')}] [--remove]
       With no agent, connects every one installed on this machine.`

function report(io: Io, result: SetupResult): void {
  for (const file of result.files) io.out(`  ${file.action.padEnd(9)} ${file.path}${file.note ? `: ${file.note}` : ''}`)
}

/** The npx command an invocation runs, as someone would type it (without Windows' `cmd /c`), or null when it runs no npx. */
function npxCommand({ command, args }: Invocation): string[] | null {
  const parts = command === 'cmd' && args[0] === '/c' ? args.slice(1) : [command, ...args]
  return parts[0] === 'npx' ? parts : null
}

async function removeTarget(io: Io, target: Target): Promise<number> {
  const { root } = await locateWorkspace(io.cwd)
  const result = await target.remove(root)
  await unregisterRepository(io.configDir, root)
  io.out(result.files.length === 0 ? `${target.name} was not set up here; nothing to remove.` : `Removed Continuum from ${target.name} for this repository:`)
  report(io, result)
  return EXIT_OK
}

/** Writes each agent's configuration, then records the repository once, so the files setup wrote are not later reported as changes no session explains. */
async function connect(io: Io, names: readonly string[], invocation: Invocation) {
  const { workspace, store, created } = await initWorkspace(io.cwd)
  const results: [string, SetupResult][] = []
  try {
    // A config capture cannot use would fail the scan below; refuse before writing anything.
    await readConfig(workspace.root)
    for (const name of names) results.push([name, await TARGETS[name].setup(workspace.root, invocation)])
    await scanRepository(store, workspace.root, { now: io.now })
  } finally {
    store.close()
  }
  await registerRepository(io.configDir, workspace.root, io.now())
  return { root: workspace.root, created, results }
}

function sharingNote(invocation: Invocation, shared: string): string {
  if (invocation.portable) return `The configuration runs Continuum through npx, so you can commit ${shared} to share it with your team.`
  if (npxCommand(invocation)) return 'The configuration runs Continuum through `cmd /c npx`, which works only on Windows, so it is kept out of git.'
  return `These files point at Continuum on this machine (${invocation.args.at(-1) ?? invocation.command}), so they are kept out of git.`
}

async function printConnected(io: Io, connected: Awaited<ReturnType<typeof connect>>, invocation: Invocation): Promise<void> {
  printBanner(io)
  for (const [index, [name, result]] of connected.results.entries()) {
    const target = TARGETS[name]
    if (index > 0) io.out('')
    io.out(`Connected ${target.name} to Continuum in ${connected.root}${connected.created && index === 0 ? ' (and initialized Continuum)' : ''}:`)
    report(io, result)
    io.out('')
    for (const line of target.next(invocation)) io.out(line)
  }
  io.out(sharingNote(invocation, connected.results.map(([name]) => TARGETS[name].shared).join(', ')))
  const npx = npxCommand(invocation)
  io.out('')
  for (const line of commandGuide(npx ? npx.join(' ') : 'continuum', io.terminal ?? {})) io.out(line)
  io.out('')
  // Last, so it is the line left on screen: the same command the agent's config runs, naming this exact package and version.
  io.out(`See what Continuum records: ${npx ? [...npx, 'serve'].join(' ') : 'continuum serve'}`)
  if (connected.results.some(([name]) => name === 'claude-code') && (await isContinuumPluginEnabled(connected.root, io.claudeConfigDir))) {
    io.err(`continuum: ${PLUGIN_AND_SETUP}.`)
    io.err(PLUGIN_AND_SETUP_FIX)
  }
}

/**
 * Connects (or disconnects) an agent to Continuum for this repository only. With no agent named, it
 * connects every agent installed on this machine (io.machine says where to look), and says which.
 */
export async function setupCommand(io: Io, args: readonly string[], invocation: Invocation): Promise<number> {
  const [targetName, ...flags] = args
  if (targetName === undefined) {
    const found = detectAgents(Object.keys(TARGETS), io.machine ?? machineEnvironment())
    if (found.length === 0) {
      io.err(`continuum: no supported agent found on this machine (looked for ${Object.values(TARGETS).map((target) => target.name).join(', ')}).`)
      io.err(SETUP_USAGE)
      return EXIT_USAGE
    }
    io.out(`Found ${found.map((name) => TARGETS[name].name).join(', ')} on this machine. Connecting ${found.length === 1 ? 'it' : 'each'} to this repository.`)
    io.out('')
    await printConnected(io, await connect(io, found, invocation), invocation)
    return EXIT_OK
  }
  const remove = flags.length === 1 && flags[0] === '--remove'
  const target = Object.hasOwn(TARGETS, targetName) ? TARGETS[targetName] : undefined
  if (!target || (flags.length > 0 && !remove)) {
    io.err(`continuum: unsupported setup target or option: ${args.join(' ')}`)
    io.err(SETUP_USAGE)
    return EXIT_USAGE
  }
  if (remove) return removeTarget(io, target)
  await printConnected(io, await connect(io, [targetName], invocation), invocation)
  return EXIT_OK
}
