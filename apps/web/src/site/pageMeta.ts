import { DOCS_PAGES, docsPath } from './docsPages'
import pricing from './pages/pricing.md?raw'
import security from './pages/security.md?raw'
import { HOME_DESCRIPTION, HOME_TITLE, SITE_URL } from './siteIdentity'

export { SITE_URL }

/** What search engines and link previews read for one page: its address, title and description. */
export interface PageMeta {
  path: string
  title: string
  description: string
}

/** Search results cut descriptions near this length. */
const DESCRIPTION_MAX = 160

/** The first paragraph of a doc page, as plain text: its description. */
export function describeMarkdown(markdown: string): string {
  const paragraph =
    markdown
      .split(/\n\s*\n/)
      .map((block) => block.trim())
      .find((block) => block && !/^(#|```|\||-|\*|\d+\.|>|<)/.test(block)) ?? ''
  const text = paragraph
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*_]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length <= DESCRIPTION_MAX) return text
  const cut = text.slice(0, DESCRIPTION_MAX - 1)
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

/** Every page the website pre-renders, with its own title, description and canonical address. */
export const PAGE_META: readonly PageMeta[] = [
  { path: '/', title: HOME_TITLE, description: HOME_DESCRIPTION },
  ...DOCS_PAGES.map((page) => ({ path: docsPath(page.slug), title: `${page.title} · Continuum docs`, description: describeMarkdown(page.markdown) })),
  { path: '/pricing', title: 'Pricing · Continuum', description: describeMarkdown(pricing) },
  { path: '/security', title: 'Security · Continuum', description: describeMarkdown(security) },
  { path: '/changelog', title: 'Changelog · Continuum', description: 'Every Continuum release, newest first: what changed for the CLI, the MCP server, the dashboard and the website.' },
  { path: '/privacy', title: 'Privacy · Continuum', description: 'How Continuum handles your data: your code and records stay on your machine, and this website sets no cookies and runs no analytics.' },
]

export const canonicalUrl = (path: string) => `${SITE_URL}${path === '/' ? '/' : path}`
