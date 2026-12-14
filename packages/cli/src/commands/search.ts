import { loadContinuumIgnore, openWorkspace, readWorkingTreeWithSymbols, repositoryRedactor } from '@continuum/capture'
import { projectState, renderSearch, searchMemory, shareable } from '@continuum/context'
import { EXIT_OK, EXIT_USAGE, type Io } from '../io'
import { printJson, redactDeep, takeJsonFlag } from '../json'

export const SEARCH_USAGE = 'Usage: continuum search [--limit <n>] [--json] <words ...>'
const DEFAULT_LIMIT = 10
const MAX_LIMIT = 50

interface SearchArgs {
  query: string
  limit: number
}

function parseSearchArgs(args: readonly string[]): SearchArgs | { error: string } {
  const words: string[] = []
  let limit = DEFAULT_LIMIT
  for (let index = 0; index < args.length; index += 1) {
    const token = args[index]
    if (token === '--limit') {
      const value = Number(args[index + 1])
      if (!Number.isInteger(value) || value < 1 || value > MAX_LIMIT) return { error: `--limit must be a whole number from 1 to ${MAX_LIMIT}` }
      limit = value
      index += 1
    } else if (token.startsWith('--')) return { error: `Unknown option for search: ${token}` }
    else words.push(token)
  }
  const query = words.join(' ').trim()
  return query === '' ? { error: 'Give the words to look for' } : { query, limit }
}

/** Searches recorded decisions, issues, attempts, tasks and session notes for some words. */
export async function searchCommand(io: Io, args: readonly string[]): Promise<number> {
  const flag = takeJsonFlag(args)
  const parsed = 'error' in flag ? flag : parseSearchArgs(flag.rest)
  if ('error' in parsed) {
    io.err(`continuum: ${parsed.error}`)
    io.err(SEARCH_USAGE)
    return EXIT_USAGE
  }
  const { workspace, store } = await openWorkspace(io.cwd)
  try {
    const now = io.now()
    const [tree, { redact }, isIgnored] = await Promise.all([readWorkingTreeWithSymbols(store, workspace.root), repositoryRedactor(workspace.root), loadContinuumIgnore(workspace.root)])
    const results = searchMemory(store, projectState(store, tree, now), parsed.query, { limit: parsed.limit, now })
    // Shown the way capture stores: masked by today's redaction rules, with nothing .continuumignore lists.
    const shown = shareable(results, { redact, isIgnored })
    if ('isJson' in flag && flag.isJson) printJson(io, { query: redact(parsed.query), results: redactDeep(shown, redact) })
    else io.out(redact(renderSearch(shown, parsed.query, now)))
    return EXIT_OK
  } finally {
    store.close()
  }
}
