import { ArrowRight } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { Logo } from '../shared/Logo'
import { sectionHref } from './siteNav'

type FooterLink = { label: string; section?: string; to?: string }

const COLUMNS: readonly { title: string; links: readonly FooterLink[] }[] = [
  {
    title: 'Product',
    links: [
      { label: 'Demo', section: 'demo' },
      { label: 'How it works', section: 'how-it-works' },
      { label: 'Features', section: 'features' },
      { label: 'Get started', section: 'get-started' },
      { label: 'Pricing', to: '/pricing' },
    ],
  },
  { title: 'Learn', links: [{ label: 'Docs', to: '/docs' }, { label: 'Changelog', to: '/changelog' }, { label: 'FAQ', section: 'faq' }] },
  { title: 'Trust', links: [{ label: 'Security', to: '/security' }, { label: 'Privacy', to: '/privacy' }] },
]

/** Read once: the page is never open across a new year long enough to matter. */
const YEAR = new Date().getFullYear()

const LINK_CLASS = 'rounded-sm text-[14.5px] text-white/85 transition-colors hover:text-white focus-visible:outline-white'

/** The brand's thread, drawn across the footer's sky in place of an illustration. */
function SkyThread() {
  return (
    <svg aria-hidden viewBox="0 0 1200 260" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%] w-full" fill="none">
      <path d="M-20 210 C 180 210, 260 70, 470 110 S 760 230, 940 140 S 1130 40, 1220 60" stroke="rgb(255 255 255 / 0.28)" strokeWidth="2" strokeDasharray="5 9" />
      <circle cx="470" cy="110" r="5" fill="rgb(255 255 255 / 0.7)" />
      <circle cx="940" cy="140" r="5" fill="rgb(255 255 255 / 0.7)" />
      <circle cx="1140" cy="52" r="10" fill="#fff" />
    </svg>
  )
}

export function SiteFooter() {
  const isHome = useLocation().pathname === '/'
  const renderLink = (link: FooterLink) =>
    link.to ? (
      <Link to={link.to} className={LINK_CLASS}>
        {link.label}
      </Link>
    ) : (
      <a href={sectionHref(link.section ?? '', isHome)} className={LINK_CLASS}>
        {link.label}
      </a>
    )

  return (
    <footer className="site-veil site-footer">
      <SkyThread />
      <div className="relative z-[2] mx-auto max-w-[1160px] px-4 pt-[clamp(9rem,14vw,12rem)] pb-12 sm:px-8">
        <div className="site-on-sky max-w-[640px]">
          <h2 className="text-[32px] leading-[1.08] font-medium tracking-[-0.035em] text-balance sm:text-[48px]">Stop rebuilding context. Start where the work left off.</h2>
          <p className="mt-5 max-w-[520px] text-[17px] leading-[1.6] text-white/90">
            One command connects your agent. Your dashboard runs on your machine, and your code and records never leave it.
          </p>
          <a href={sectionHref('get-started', isHome)} className="mt-8 site-cta inline-flex h-12 items-center gap-2.5 rounded-full px-7 text-[15.5px] font-medium [&_svg]:size-4">
            Get started <ArrowRight aria-hidden />
          </a>
        </div>

        <div className="mt-24 grid gap-10 border-t border-white/20 pt-10 md:grid-cols-[1.4fr_2fr]">
          <div>
            <Logo tone="sky" />
            <p className="mt-3 text-[14px] text-white/80">Your work continues. Your agents change.</p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {COLUMNS.map((column) => (
              <div key={column.title}>
                <p className="text-[13px] font-medium text-white">{column.title}</p>
                <ul className="mt-4 grid gap-2.5">
                  {column.links.map((link) => (
                    <li key={link.label}>{renderLink(link)}</li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <p className="mt-14 text-[13px] text-white/75">© {YEAR} Continuum · Free to use, runs on your machine</p>
      </div>
    </footer>
  )
}
