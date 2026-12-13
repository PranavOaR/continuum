import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { PreferencesProvider } from '../state/PreferencesProvider'
import { SITE_ROUTES } from './siteRoutes'

/**
 * continuumgroup.dev: the landing page, without the dashboard, its data services or the demo dataset.
 * Public pages arrive pre-rendered (scripts/prerender.mjs) so search engines and link previews read them,
 * but the browser renders them afresh rather than hydrating: the site's Content-Security-Policy blocks the
 * style attributes that hydration would have to keep, while styles React sets through the DOM are allowed.
 */
export function mount(rootElement: HTMLElement): void {
  rootElement.replaceChildren()
  createRoot(rootElement).render(
    <StrictMode>
      {/* The landing page's animations respect the visitor's "reduce motion" preference. */}
      <PreferencesProvider>
        <RouterProvider router={createBrowserRouter(SITE_ROUTES)} />
      </PreferencesProvider>
    </StrictMode>,
  )
}
