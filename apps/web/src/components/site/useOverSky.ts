import { useEffect, useState } from 'react'

/** The header turns from sky glass to paper glass once the sky's bottom edge rises past this point. */
const SWITCH_AT_PX = 180

/** True while the floating header sits over the hero's sky (the element with `skyId`). */
export function useOverSky(skyId: string, isEnabled: boolean): boolean {
  const [isOverSky, setOverSky] = useState(isEnabled)

  useEffect(() => {
    if (!isEnabled) return
    let frame = 0
    const measure = () => {
      frame = 0
      const sky = document.getElementById(skyId)
      setOverSky(sky !== null && sky.getBoundingClientRect().bottom > SWITCH_AT_PX)
    }
    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame !== 0) window.cancelAnimationFrame(frame)
    }
  }, [skyId, isEnabled])

  return isEnabled && isOverSky
}
