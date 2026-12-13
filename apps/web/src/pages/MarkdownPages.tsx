import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { SitePage } from '../components/site/SitePage'
import pricing from '../site/pages/pricing.md?raw'
import security from '../site/pages/security.md?raw'
import { PROSE, inAppLinks, renderMarkdown } from '../site/prose'
import { cn } from '../utils/cn'

/** A website page written in Markdown (ours, never visitor input), in the docs' type scale. */
export function MarkdownPage({ title, markdown }: { title: string; markdown: string }) {
  const navigate = useNavigate()
  const html = useMemo(() => renderMarkdown(markdown), [markdown])
  return (
    <SitePage title={title}>
      <div className="mx-auto max-w-[1160px] px-4 py-14 sm:px-8 md:py-20">
        <article className={cn(PROSE, 'max-w-[760px]')} onClick={inAppLinks(navigate)} dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </SitePage>
  )
}

export function PricingPage() {
  return <MarkdownPage title="Pricing" markdown={pricing} />
}

export function SecurityPage() {
  return <MarkdownPage title="Security" markdown={security} />
}
