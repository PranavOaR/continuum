import type { DetectEnvironment } from './detectAgents'
import type { Writable } from 'node:stream'

/** Everything a command touches in the outside world, injected so commands are testable in-process. */
export interface Io {
  cwd: string
  /** Where `setup` with no agent looks for installed agents; the real machine when absent. Tests pass a fake one. */
  machine?: DetectEnvironment
  out: (line: string) => void
  err: (line: string) => void
  now: () => Date
  /** Aborted on Ctrl-C / SIGTERM: stops `start` and the command under `run`. */
  signal: AbortSignal
  /** Reads all of stdin (hook payloads arrive there). */
  readStdin: () => Promise<string>
  /** Where Continuum keeps per-user state: the registry of connected repositories. */
  configDir: string
  /** Claude Code's user settings directory, read to see whether the Continuum plugin is enabled. */
  claudeConfigDir: string
  /** Lines that open a command starting Continuum; empty unless someone is reading at a terminal. */
  banner?: readonly string[]
  /** The terminal someone is reading at, for output drawn to fit it (setup's command table); absent for agents and pipes. */
  terminal?: { columns: number; hasColour: boolean }
  /** Starts the check for a newer Continuum for this command; its line is shown after the command. Absent in tests and checkouts. */
  updateCheck?: (command: string) => { finish(): Promise<string | null> }
  /** Raw streams for child-process output (`run`); default to the process's own. */
  stdout?: Writable
  stderr?: Writable
}

export const EXIT_OK = 0
export const EXIT_FAILURE = 1
export const EXIT_USAGE = 2
/** Shell convention for "command not found". */
export const EXIT_NOT_FOUND = 127
