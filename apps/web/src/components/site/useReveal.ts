import { useEffect } from 'react'

const READY_CLASS = 'reveal-ready'

/**
 * Elements marked `data-reveal` rise into place the first time they scroll into view.
 * Content is only hidden once this has run, so without JavaScript (or without
 * IntersectionObserver) everything simply shows. Reduced motion is handled in CSS.
 */
export function useReveal(): void {
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return
    const root = document.documentElement
    const observer = new IntersectionObserver(
      (entries) => {
        entries
          .filter((entry) => entry.isIntersecting)
          .forEach((entry) => {
            entry.target.setAttribute('data-revealed', '')
            observer.unobserve(entry.target)
          })
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    document.querySelectorAll('[data-reveal]').forEach((element) => observer.observe(element))
    root.classList.add(READY_CLASS)
    return () => {
      observer.disconnect()
      root.classList.remove(READY_CLASS)
    }
  }, [])
}
