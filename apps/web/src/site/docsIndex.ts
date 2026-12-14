// The docs pages, in sidebar order: address, title and Markdown file (in ./docs). No imports, so the app
// (docsPages.ts adds each page's Markdown) and the Vite build (siteFiles.ts, which writes the sitemap and
// the llms files) read the same list.

export const DOCS_INDEX = [
  { slug: '', title: 'Getting started', file: 'getting-started.md' },
  { slug: 'agents', title: 'Agents', file: 'agents.md' },
  { slug: 'commands', title: 'Commands', file: 'commands.md' },
  { slug: 'data', title: 'What gets recorded', file: 'data.md' },
  { slug: 'benchmark', title: 'Handoff benchmark', file: 'benchmark.md' },
] as const

export type DocsFile = (typeof DOCS_INDEX)[number]['file']

export const docsPath = (slug: string) => (slug ? `/docs/${slug}` : '/docs')
