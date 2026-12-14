import { briefingPreferences, openWorkspace, readWorkingTreeWithSymbols, repositoryRedactor } from '@continuum/capture'
import { DEFAULT_HANDOFF_CHARS, projectState, renderHandoff } from '@continuum/context'
import { EXIT_OK, EXIT_USAGE, type Io } from '../io'
import { printJson, takeJsonFlag } from '../json'

export const HANDOFF_USAGE = 'Usage: continuum handoff [--max-chars <n>] [--json]'
const MIN_CHARS = 500

function parseMaxChars(args: readonly string[]): number | { error: string } {
  if (args.length === 0) return DEFAULT_HANDOFF_CHARS
  const [flag, value, ...rest] = args
  if (flag !== '--max-chars' || rest.length > 0) return { error: `Unexpected arguments: ${args.join(' ')}` }
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < MIN_CHARS) return { error: `--max-chars must be a whole number of at least ${MIN_CHARS}` }
  return parsed
}

/** Prints the same briefing agents get, for pasting into any tool. */
export async function handoffCommand(io: Io, args: readonly string[]): Promise<number> {
  const flag = takeJsonFlag(args)
  const maxChars = 'error' in flag ? flag : parseMaxChars(flag.rest)
  if (typeof maxChars !== 'number') {
    io.err(`continuum: ${maxChars.error}`)
    io.err(HANDOFF_USAGE)
    return EXIT_USAGE
  }
  const { workspace, store } = await openWorkspace(io.cwd)
  try {
    const now = io.now()
    const preferences = await briefingPreferences(io.configDir, (await repositoryRedactor(workspace.root)).redact)
    const briefing = renderHandoff(projectState(store, await readWorkingTreeWithSymbols(store, workspace.root), now), { now, maxChars, preferences })
    if ('isJson' in flag && flag.isJson) printJson(io, { briefing, chars: briefing.length })
    else io.out(briefing)
    return EXIT_OK
  } finally {
    store.close()
  }
}
