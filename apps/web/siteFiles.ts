import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import { DOCS_INDEX, docsPath } from './src/site/docsIndex.ts'
import { HOME_DESCRIPTION, SITE_URL } from './src/site/siteIdentity.ts'

const docsDir = new URL('./src/site/docs/', import.meta.url)
const readDoc = (file: string) => readFileSync(new URL(file, docsDir), 'utf8')

/** The day a file last changed in git, for the sitemap; the build day when git can't say (a shallow or missing history). */
function lastChanged(path: URL): string {
  try {
    const day = execFileSync('git', ['log', '-1', '--format=%cs', '--', path.pathname], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return day
  } catch {
    // No git, or not a repository: fall through to today.
  }
  return new Date().toISOString().slice(0, 10)
}

const escapeXml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

/** Every public page with the source file whose last change dates it. */
function sitePages(): { path: string; source: URL }[] {
  return [
    { path: '/', source: new URL('./src/pages/LandingPage.tsx', import.meta.url) },
    ...DOCS_INDEX.map((page) => ({ path: docsPath(page.slug), source: new URL(page.file, docsDir) })),
    { path: '/pricing', source: new URL('./src/site/pages/pricing.md', import.meta.url) },
    { path: '/security', source: new URL('./src/site/pages/security.md', import.meta.url) },
    { path: '/changelog', source: new URL('../../CHANGELOG.md', import.meta.url) },
    { path: '/privacy', source: new URL('./src/pages/PrivacyPage.tsx', import.meta.url) },
  ]
}

export function sitemap(): string {
  const urls = sitePages().map(({ path, source }) => `  <url><loc>${escapeXml(`${SITE_URL}${path}`)}</loc><lastmod>${lastChanged(source)}</lastmod></url>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
}

/** Where a docs page's Markdown is served: /docs/<file>, beside the page itself. */
const markdownPath = (file: string) => `docs/${file}`

/** llms.txt (llmstxt.org): what Continuum is and where its docs are, as Markdown an AI assistant reads first. */
export function llmsTxt(): string {
  const links = DOCS_INDEX.map((page) => `- [${page.title}](${SITE_URL}/${markdownPath(page.file)})`)
  return [
    '# Continuum',
    '',
    `> ${HOME_DESCRIPTION}`,
    '',
    'Install with `npx getcontinuum setup` in a git repository: it connects every supported agent installed on the machine, or name one (claude-code, codex, cursor, vscode, antigravity). Requires Node.js 22.13 or newer.',
    '',
    '## Docs',
    '',
    ...links,
    '',
    '## Optional',
    '',
    `- [All docs in one file](${SITE_URL}/llms-full.txt)`,
    `- [Privacy](${SITE_URL}/privacy)`,
    '',
  ].join('\n')
}

/** llms-full.txt: every docs page in one Markdown file, in sidebar order. */
export function llmsFullTxt(): string {
  return [`# Continuum docs\n\n> ${HOME_DESCRIPTION}\n`, ...DOCS_INDEX.map((page) => `<!-- ${SITE_URL}${docsPath(page.slug)} -->\n\n${readDoc(page.file).trim()}\n`)].join('\n')
}

/**
 * Files the website serves for search engines and AI assistants, generated from the docs list at build time
 * so a new page is never missed: sitemap.xml with each page's last change, llms.txt, llms-full.txt, and each
 * docs page as Markdown at /docs/<file>.md.
 */
export function siteFiles(): Plugin {
  return {
    name: 'continuum-site-files',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap() })
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llmsTxt() })
      this.emitFile({ type: 'asset', fileName: 'llms-full.txt', source: llmsFullTxt() })
      for (const page of DOCS_INDEX) this.emitFile({ type: 'asset', fileName: markdownPath(page.file), source: readDoc(page.file) })
    },
  }
}
