import { resolve } from 'node:path'
import { CommandNotFoundError, InvalidConfigError, NotAGitRepositoryError, UnreadableIgnoreFileError, WatchUnavailableError } from '@continuum/capture'
import { InvalidHookPayloadError, SetupError } from '@continuum/claude-code'
import { PortInUseError } from '@continuum/daemon'
import { InvalidProfileError } from '@continuum/capture'
import { profileCommand } from './commands/profile'
import { checkCommand } from './commands/check'
import { compactCommand } from './commands/compact'
import { configCommand } from './commands/config'
import { doctorCommand } from './commands/doctor'
import { forgetCommand } from './commands/forget'
import { handoffCommand } from './commands/handoff'
import { exportCommand, importCommand } from './commands/history'
import { ingestCommand } from './commands/ingest'
import { initCommand } from './commands/init'
import { mcpCommand } from './commands/mcp'
import { RUN_USAGE, runCommand } from './commands/run'
import { scanCommand } from './commands/scan'
import { searchCommand } from './commands/search'
import { shareCommand } from './commands/share'
import { sessionCommand } from './commands/session'
import { serveCommand } from './commands/serve'
import { setupCommand } from './commands/setup'
import { startCommand } from './commands/start'
import { statusCommand } from './commands/status'
import { uninstallCommand } from './commands/uninstall'
import { updateCommand } from './commands/update'
import { whyCommand } from './commands/why'
import { printBanner } from './banner'
import { VERSION } from './build'
import { selfInvocation } from './invocation'
import { serveWorkerOptions } from './supervisor'
import { EXIT_FAILURE, EXIT_NOT_FOUND, EXIT_OK, EXIT_USAGE, type Io } from './io'
import { NotInitializedError } from '@continuum/capture'
import { StoreVersionError } from '@continuum/store'


export const HELP = `continuum — keep AI coding work continuous across sessions and agents

Usage: continuum [-C <dir>] <command> [options]

Commands
  init                 Set up Continuum in this git repository and record its files
  start                Watch the repository and record changes until Ctrl-C
  scan                 Record changes since the last scan, once
  status               Show tracked files, unrecorded changes and check results
  run -- <command>     Run a check (tests, lint, build) and record it as verified
                       ${RUN_USAGE.replace('Usage: ', '')}
  handoff              Print where the project left off, for any agent or chat
  search <words ...>   Search recorded decisions, issues, tasks and session notes;
                       a date phrase narrows it (last week, since monday, yesterday)
  why <file[#symbol]>  Show the decisions, tasks and checks behind a piece of code
  share [<id> | --all] Share decisions with your team through .continuum-decisions.json,
                       committed like code (--remove <id> to take one back out)
  check [--strict]     List decisions whose anchored code the staged changes alter,
                       for a pre-commit hook; exits 0 unless --strict
  serve [repo ...]     Open the dashboard for these repositories on 127.0.0.1
  session start|note|end  Record a session for an agent without hooks (Cursor, a chat)
  setup [agent]        Connect claude-code, codex, cursor, vscode or antigravity to this repository
                       (--remove to undo); with no agent, connects every one installed here
  config [name on|off] Show or change settings: recall, reflection, agent-checks,
                       prompts, receipts, update-check
  profile [add|remove] Your preferences for every repository ("Use pnpm"), kept on
                       this machine and carried by every briefing
  compact              Fold events older than 30 days into a checkpoint (--keep-days <n>)
  export <file>        Write the recorded history to a JSON file (import <file> restores it)
  forget               Permanently remove recorded data: --path, --session or --before
  doctor [--report]    Check the install and this repository's setup, with fixes;
                       --report prints a scrubbed report to attach to an issue,
                       and --report --open starts that issue in your browser
  update [--all]       Point the agents connected here (--all: in every repository)
                       at this version; run it as npx getcontinuum@latest update
  uninstall [--purge]  Disconnect every agent; --purge also deletes .continuum/

Used by agents
  mcp                  Serve the Continuum MCP server on stdio
  ingest               Record one Claude Code hook payload from stdin

Options
  --json               On status, search, why, handoff and doctor: print one JSON
                       document for scripts and CI (it carries "version": 1)
  -C, --cwd <dir>      Run as if started in <dir>
  -h, --help           Show this help
  -v, --version        Show the version

Everything stays on this machine, in .continuum/ at the repository root, except
what you share with continuum share.`

export { VERSION }

type Command = (io: Io, args: readonly string[]) => Promise<number>

const COMMANDS: Record<string, Command> = {
  init: (io) => initCommand(io),
  start: (io) => startCommand(io),
  scan: (io) => scanCommand(io),
  status: (io, args) => statusCommand(io, args),
  run: (io, args) => runCommand(io, args),
  handoff: (io, args) => handoffCommand(io, args),
  search: (io, args) => searchCommand(io, args),
  why: (io, args) => whyCommand(io, args),
  share: (io, args) => shareCommand(io, args),
  check: (io, args) => checkCommand(io, args),
  serve: async (io, args) => serveCommand(io, args, VERSION, await serveWorkerOptions()),
  session: (io, args) => sessionCommand(io, args),
  setup: (io, args) => setupCommand(io, args, selfInvocation()),
  mcp: (io) => mcpCommand(io, VERSION),
  ingest: (io, args) => ingestCommand(io, args),
  compact: (io, args) => compactCommand(io, args),
  config: (io, args) => configCommand(io, args),
  profile: (io, args) => profileCommand(io, args),
  forget: (io, args) => forgetCommand(io, args),
  export: (io, args) => exportCommand(io, args),
  import: (io, args) => importCommand(io, args),
  doctor: (io, args) => doctorCommand(io, args, selfInvocation()),
  uninstall: (io, args) => uninstallCommand(io, args),
  update: (io, args) => updateCommand(io, args, selfInvocation()),
}

interface GlobalArgs {
  cwd?: string
  help: boolean
  version: boolean
  rest: string[]
}

/** Parses global options up to the command name; the command parses the rest. */
function parseGlobal(argv: readonly string[]): GlobalArgs | { error: string } {
  const parsed: GlobalArgs = { help: false, version: false, rest: [] }
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]
    if (token === '-h' || token === '--help') parsed.help = true
    else if (token === '-v' || token === '--version') parsed.version = true
    else if (token === '-C' || token === '--cwd') {
      const value = argv[index + 1]
      if (!value) return { error: `${token} needs a directory` }
      parsed.cwd = value
      index += 1
    } else if (token.startsWith('-')) return { error: `Unknown option: ${token}` }
    else {
      parsed.rest = argv.slice(index)
      break
    }
  }
  return parsed
}

/** Commands that stop gracefully on Ctrl-C/SIGTERM; every other command keeps Node's default of exiting at once. */
const INTERRUPTIBLE = new Set(['start', 'run', 'serve'])

/** The command argv runs, e.g. "serve" for `continuum -C repo serve`; null when there is none. */
export function commandName(argv: readonly string[]): string | null {
  const parsed = parseGlobal(argv)
  return 'error' in parsed ? null : (parsed.rest[0] ?? null)
}

export function handlesInterrupts(argv: readonly string[]): boolean {
  const parsed = parseGlobal(argv)
  return !('error' in parsed) && INTERRUPTIBLE.has(parsed.rest[0] ?? '')
}

function exitCodeFor(error: unknown): number {
  if (error instanceof CommandNotFoundError) return EXIT_NOT_FOUND
  return EXIT_FAILURE
}

function isExpected(error: unknown): error is Error {
  return (
    error instanceof NotAGitRepositoryError ||
    error instanceof NotInitializedError ||
    error instanceof CommandNotFoundError ||
    error instanceof WatchUnavailableError ||
    error instanceof SetupError ||
    error instanceof PortInUseError ||
    error instanceof InvalidHookPayloadError ||
    error instanceof StoreVersionError ||
    error instanceof InvalidConfigError ||
    error instanceof InvalidProfileError ||
    error instanceof UnreadableIgnoreFileError
  )
}

export async function main(argv: readonly string[], io: Io): Promise<number> {
  const parsed = parseGlobal(argv)
  if ('error' in parsed) {
    io.err(`continuum: ${parsed.error}`)
    io.err('Run `continuum --help` for usage.')
    return EXIT_USAGE
  }
  if (parsed.version) {
    io.out(VERSION)
    return EXIT_OK
  }
  const [name, ...args] = parsed.rest
  if (parsed.help || !name) {
    printBanner(io)
    io.out(HELP)
    return parsed.help ? EXIT_OK : EXIT_USAGE
  }
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined
  if (!command) {
    io.err(`continuum: unknown command "${name}". Run \`continuum --help\` for usage.`)
    return EXIT_USAGE
  }
  const scoped: Io = parsed.cwd ? { ...io, cwd: resolve(io.cwd, parsed.cwd) } : io
  // Started now, so the registry's answer arrives while the command works; shown after its output.
  const update = io.updateCheck?.(name)
  try {
    const code = await command(scoped, args)
    const notice = await update?.finish()
    if (notice) io.err(notice)
    return code
  } catch (error) {
    if (isExpected(error)) io.err(`continuum: ${error.message}`)
    else io.err(`continuum: unexpected error: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`)
    return exitCodeFor(error)
  }
}
