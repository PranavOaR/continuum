import { createElement } from 'react'
import { prerender } from 'react-dom/static'
import { createStaticHandler, createStaticRouter } from 'react-router-dom'
import { PAGE_META, SITE_URL, canonicalUrl } from './pageMeta'
import { PrerenderApp } from './PrerenderApp'
import { SITE_ROUTES } from './siteRoutes'

export { PAGE_META, canonicalUrl }

/**
 * The website page at `path`, rendered to HTML at build time (scripts/prerender.mjs), so search engines,
 * link previews and AI assistants read its content without running JavaScript. Waits for lazily loaded
 * pages (the docs) to resolve.
 */
export async function render(path: string): Promise<string> {
  const handler = createStaticHandler(SITE_ROUTES)
  const context = await handler.query(new Request(`${SITE_URL}${path}`))
  if (context instanceof Response) throw new Error(`${path} redirected (${context.status}); only pages are pre-rendered`)
  const router = createStaticRouter(handler.dataRoutes, context)
  const { prelude } = await prerender(createElement(PrerenderApp, { router, context }))
  return new Response(prelude).text()
}
