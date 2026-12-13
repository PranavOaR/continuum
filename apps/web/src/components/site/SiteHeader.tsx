import { Menu, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { cn } from '../../utils/cn'
import { buttonClass } from '../shared/buttonClass'
import { Logo } from '../shared/Logo'
import { HERO_ID, HOME_SECTIONS, sectionHref } from './siteNav'
import { useOverSky } from './useOverSky'

const linkClass = (isActive: boolean, isSky: boolean) =>
  cn(
    'block rounded-full px-3 py-1.5 text-[14px] tracking-[-0.005em] transition-colors duration-200',
    isSky ? (isActive ? 'bg-white/18 text-white' : 'text-white/85 hover:text-white') : isActive ? 'bg-accent-tint text-fg' : 'text-muted hover:text-fg',
  )

/** The website's header: a floating glass pill, tinted while over the home page's sky. On phones, the links move into a menu. */
export function SiteHeader({ activeId = '' }: { activeId?: string }) {
  const { pathname } = useLocation()
  const isHome = pathname === '/'
  const isDocs = pathname.startsWith('/docs')
  const isSky = useOverSky(HERO_ID, isHome)
  // The page the menu was opened on: on any other page (after following a link) it is closed.
  const [menuOpenOn, setMenuOpenOn] = useState<string | null>(null)
  const isMenuOpen = menuOpenOn === pathname
  const setMenuOpen = (isOpen: boolean) => setMenuOpenOn(isOpen ? pathname : null)
  const menuId = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  // The open menu is a white card, so the bar above it matches.
  const tone = isSky && !isMenuOpen ? 'sky' : 'paper'

  // Escape closes it too, and puts focus back on the button that opened it.
  useEffect(() => {
    if (!isMenuOpen) return
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMenuOpenOn(null)
      toggleRef.current?.focus()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [isMenuOpen])

  const links = [
    ...HOME_SECTIONS.map((section) => ({ key: section.id, label: section.label, href: sectionHref(section.id, isHome), isActive: isHome && activeId === section.id, isRoute: false })),
    { key: 'docs', label: 'Docs', href: '/docs', isActive: isDocs, isRoute: true },
  ]
  const renderLink = (link: (typeof links)[number], className: string) =>
    link.isRoute ? (
      <Link to={link.href} aria-current={link.isActive ? 'page' : undefined} className={className} onClick={() => setMenuOpen(false)}>
        {link.label}
      </Link>
    ) : (
      <a href={link.href} aria-current={link.isActive ? 'location' : undefined} className={className} onClick={() => setMenuOpen(false)}>
        {link.label}
      </a>
    )

  return (
    <header className="pointer-events-none fixed inset-x-0 top-[clamp(0.75rem,1.5vw,1.25rem)] z-30">
      <div className="mx-auto max-w-[1160px] px-4 sm:px-8">
        <nav
          aria-label="Main"
          data-tone={tone}
          className="site-nav-shell pointer-events-auto grid h-14 grid-cols-[auto_1fr_auto] items-center gap-2 rounded-full py-2 pr-2 pl-4 sm:gap-4 sm:pl-5"
        >
          <Link to="/" aria-label="Continuum home" className="rounded-full">
            <Logo tone={tone === 'sky' ? 'sky' : 'default'} />
          </Link>
          <ul className="hidden items-center justify-center gap-1 md:flex">
            {links.map((link) => (
              <li key={link.key}>{renderLink(link, linkClass(link.isActive, tone === 'sky'))}</li>
            ))}
          </ul>
          <div className="col-start-3 flex items-center gap-1">
            <a
              href={sectionHref('get-started', isHome)}
              className={cn(
                'inline-flex h-10 items-center rounded-full border px-4 text-[13.5px] font-medium whitespace-nowrap transition-colors duration-200',
                tone === 'sky' ? 'border-white/50 text-white hover:border-white hover:bg-white hover:text-sky-deep' : 'border-line-strong text-fg hover:border-fg hover:bg-fg hover:text-bg',
              )}
            >
              Open dashboard
            </a>
            <button
              ref={toggleRef}
              type="button"
              className={cn(buttonClass('ghost', 'md', 'size-10 px-0 md:hidden'), tone === 'sky' && 'text-white hover:bg-white/15 hover:text-white')}
              aria-expanded={isMenuOpen}
              aria-controls={menuId}
              aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMenuOpen(!isMenuOpen)}
            >
              {isMenuOpen ? <X aria-hidden /> : <Menu aria-hidden />}
            </button>
          </div>
        </nav>
        {isMenuOpen && (
          <ul id={menuId} className="site-tile pointer-events-auto mt-2 bg-surface p-2 md:hidden">
            {links.map((link) => (
              <li key={link.key}>
                {renderLink(link, cn('block rounded-xl px-4 py-3 text-[15px]', link.isActive ? 'bg-accent-tint text-fg' : 'text-muted hover:text-fg'))}
              </li>
            ))}
          </ul>
        )}
      </div>
    </header>
  )
}
