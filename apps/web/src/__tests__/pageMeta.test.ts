import { describe, expect, it } from 'vitest'
import { DOCS_PAGES, docsPath } from '../site/docsPages'
import { PAGE_META, canonicalUrl, describeMarkdown } from '../site/pageMeta'

describe('page meta for the pre-rendered website', () => {
  it('covers home, every docs page, pricing, security, changelog and privacy, each once', () => {
    const paths = PAGE_META.map((meta) => meta.path)
    expect(paths).toEqual(['/', ...DOCS_PAGES.map((page) => docsPath(page.slug)), '/pricing', '/security', '/changelog', '/privacy'])
    expect(new Set(paths).size).toBe(paths.length)
  })

  it('gives every page its own title and a description search results can show whole', () => {
    expect(new Set(PAGE_META.map((meta) => meta.title)).size).toBe(PAGE_META.length)
    for (const meta of PAGE_META) {
      expect(meta.description.length, meta.path).toBeGreaterThan(40)
      expect(meta.description.length, meta.path).toBeLessThanOrEqual(180)
    }
  })

  it('names each page as its own canonical address', () => {
    expect(canonicalUrl('/')).toBe('https://continuumgroup.dev/')
    expect(canonicalUrl('/docs/agents')).toBe('https://continuumgroup.dev/docs/agents')
  })

  it('describes a doc page by its first paragraph, as plain text', () => {
    const markdown = '# Title\n\n```sh\nnpx x\n```\n\nRuns **on your machine**, with [the docs](/docs) and `code`.\n\nSecond paragraph.'
    expect(describeMarkdown(markdown)).toBe('Runs on your machine, with the docs and code.')
  })

  it('cuts a long first paragraph at a word, with an ellipsis', () => {
    const description = describeMarkdown(`${'word '.repeat(60)}end`)
    expect(description.length).toBeLessThanOrEqual(160)
    expect(description.endsWith('…')).toBe(true)
    expect(description).not.toMatch(/ …$/)
  })
})
