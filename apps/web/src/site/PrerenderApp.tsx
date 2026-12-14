import { StrictMode } from 'react'
import { StaticRouterProvider, type StaticHandlerContext, createStaticRouter } from 'react-router-dom'
import { PreferencesProvider } from '../state/PreferencesProvider'

/** The website as the build renders it: the same providers as the browser (mountSite.tsx), with a static router. */
export function PrerenderApp({ router, context }: { router: ReturnType<typeof createStaticRouter>; context: StaticHandlerContext }) {
  return (
    <StrictMode>
      <PreferencesProvider>
        <StaticRouterProvider router={router} context={context} hydrate={false} />
      </PreferencesProvider>
    </StrictMode>
  )
}
