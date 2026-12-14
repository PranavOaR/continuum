import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SitePage } from '../components/site/SitePage'
import { DOCS_PAGES, docsPath } from '../site/docsPages'
import { PROSE, inAppLinks, renderMarkdown } from '../site/prose'
import { cn } from '../utils/cn'
import { SiteNotFoundPage } from './SiteNotFoundPage'

export function DocsPage() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const page = DOCS_PAGES.find((candidate) => candidate.slug === slug)
  // Our own Markdown, rendered once per page.
  const html = useMemo(() => (page ? renderMarkdown(page.markdown) : ''), [page])
  if (!page) return <SiteNotFoundPage />

  const onContentClick = inAppLinks(navigate)

  return (
    <SitePage title={`${page.title} · Docs`}>
      <div className="mx-auto grid max-w-[1160px] gap-10 px-4 py-14 sm:px-8 md:grid-cols-[200px_minmax(0,1fr)] md:py-20">
        <nav aria-label="Docs" className="min-w-0">
          <p className="mb-3 label-mono text-subtle">Docs</p>
          <ul className="flex gap-1 overflow-x-auto md:flex-col">
            {DOCS_PAGES.map((candidate) => (
              <li key={candidate.slug} className="shrink-0">
                <Link
                  to={docsPath(candidate.slug)}
                  aria-current={candidate.slug === slug ? 'page' : undefined}
                  className={cn('block rounded-md px-3 py-1.5 text-[14px] whitespace-nowrap', candidate.slug === slug ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg')}
                >
                  {candidate.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <article className={cn(PROSE, 'max-w-[760px]')} onClick={onContentClick} dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </SitePage>
  )
}
