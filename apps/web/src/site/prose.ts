import { marked } from 'marked'
import type { MouseEvent } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { cn } from '../utils/cn'

/** Styles for the rendered Markdown, in the site's type scale. */
export const PROSE = cn(
  'min-w-0 text-[15.5px] leading-[1.7] text-muted',
  '[&_h1]:mb-6 [&_h1]:text-[34px] [&_h1]:leading-[1.15] [&_h1]:font-normal [&_h1]:tracking-display [&_h1]:text-fg',
  '[&_h2]:mt-12 [&_h2]:mb-4 [&_h2]:text-[22px] [&_h2]:font-normal [&_h2]:tracking-[-0.02em] [&_h2]:text-fg',
  '[&_p]:my-4 [&_ul]:my-4 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 [&_strong]:font-medium [&_strong]:text-fg',
  '[&_a]:text-accent [&_a]:underline [&_a]:decoration-accent/40 [&_a]:underline-offset-4 hover:[&_a]:decoration-accent',
  '[&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-surface-2 [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:py-px [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.88em] [&_:not(pre)>code]:text-fg',
  '[&_pre]:my-5 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-line [&_pre]:bg-surface [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-[13px] [&_pre]:leading-[1.65] [&_pre]:text-fg',
  '[&_table]:my-5 [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto [&_table]:text-[14px]',
  '[&_th]:border-b [&_th]:border-line [&_th]:py-2 [&_th]:pr-6 [&_th]:text-left [&_th]:font-medium [&_th]:text-fg',
  '[&_td]:border-b [&_td]:border-line [&_td]:py-2.5 [&_td]:pr-6 [&_td]:align-top',
)

/** Our own Markdown (never visitor input) as HTML; links to other sites open in a new tab. */
export function renderMarkdown(markdown: string): string {
  return (marked.parse(markdown, { async: false }) as string).replace(/<a href="https:/g, '<a target="_blank" rel="noreferrer" href="https:')
}

/** A click handler for rendered Markdown: links to other pages of the site stay in the app instead of reloading. */
export function inAppLinks(navigate: NavigateFunction) {
  return (event: MouseEvent<HTMLElement>) => {
    const anchor = (event.target as HTMLElement).closest('a')
    const href = anchor?.getAttribute('href')
    const isModified = event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
    // A same-site path ('/x', not the protocol-relative '//host'), opened normally, without a target or download.
    if (!href || !/^\/(?!\/)/.test(href) || isModified || event.defaultPrevented || anchor?.target || anchor?.hasAttribute('download')) return
    event.preventDefault()
    navigate(href)
  }
}
