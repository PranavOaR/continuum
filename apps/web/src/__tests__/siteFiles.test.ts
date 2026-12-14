// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { llmsFullTxt, llmsTxt, sitemap } from '../../siteFiles'
import { DOCS_INDEX, docsPath } from '../site/docsIndex'

describe('files generated for search engines and AI assistants', () => {
  it('the sitemap lists home, every docs page, pricing, security, changelog and privacy, each with a last-changed day', () => {
    const xml = sitemap()
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])
    expect(locs).toEqual(['/', ...DOCS_INDEX.map((page) => docsPath(page.slug)), '/pricing', '/security', '/changelog', '/privacy'].map((path) => `https://continuumgroup.dev${path}`))
    expect([...xml.matchAll(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g)]).toHaveLength(locs.length)
  })

  it('llms.txt links every docs page as Markdown', () => {
    const text = llmsTxt()
    expect(text.startsWith('# Continuum\n')).toBe(true)
    for (const page of DOCS_INDEX) expect(text).toContain(`[${page.title}](https://continuumgroup.dev/docs/${page.file})`)
  })

  it('llms-full.txt carries every docs page in sidebar order', () => {
    const text = llmsFullTxt()
    // Each page opens with a comment naming its address; a page's title can also appear as a subheading elsewhere.
    const positions = DOCS_INDEX.map((page) => text.indexOf(`<!-- https://continuumgroup.dev${docsPath(page.slug)} -->`))
    expect(positions.every((position) => position > 0)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
  })
})
