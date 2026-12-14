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
    // On a pre-rendered page the visitor already saw what is on screen before the app rendered: show it
    // as it is instead of hiding it and fading it back in.
    const isPrerendered = document.getElementById('root')?.dataset.prerendered !== undefined
    document.querySelectorAll('[data-reveal]').forEach((element) => {
      if (isPrerendered && element.getBoundingClientRect().top < window.innerHeight) {
        element.setAttribute('data-revealed', 'instant')
        return
      }
      observer.observe(element)
    })
    root.classList.add(READY_CLASS)
    return () => {
      observer.disconnect()
      root.classList.remove(READY_CLASS)
    }
  }, [])
}
