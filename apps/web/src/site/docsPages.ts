import agents from './docs/agents.md?raw'
import benchmark from './docs/benchmark.md?raw'
import commands from './docs/commands.md?raw'
import data from './docs/data.md?raw'
import gettingStarted from './docs/getting-started.md?raw'
import { DOCS_INDEX, type DocsFile } from './docsIndex'

export { docsPath } from './docsIndex'

const MARKDOWN: Record<DocsFile, string> = {
  'getting-started.md': gettingStarted,
  'agents.md': agents,
  'commands.md': commands,
  'data.md': data,
  'benchmark.md': benchmark,
}

/** The docs, in sidebar order, with their Markdown. The Markdown files are part of the site, never visitor input. */
export const DOCS_PAGES = DOCS_INDEX.map((page) => ({ ...page, markdown: MARKDOWN[page.file] }))
