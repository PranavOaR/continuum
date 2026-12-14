import { ArrowRight, Play } from 'lucide-react'
import { useEffect, type CSSProperties } from 'react'
import { ActivityFlow } from '../components/landing/ActivityFlow'
import { FeatureList } from '../components/landing/FeatureList'
import { useScrollSpy } from '../components/landing/useScrollSpy'
import { Faq } from '../components/site/Faq'
import { Measured } from '../components/site/Measured'
import { Eyebrow, SectionTitle } from '../components/site/SectionHeading'
import { SiteFooter } from '../components/site/SiteFooter'
import { SiteHeader } from '../components/site/SiteHeader'
import { SPY_IDS } from '../components/site/siteNav'
import { useReveal } from '../components/site/useReveal'
import { cn } from '../utils/cn'
import { AgentPicker } from '../components/site/AgentPicker'
import { DemoVideo } from '../components/site/DemoVideo'
import { InstallCommand } from '../components/site/InstallCommand'
import { ProofStrip } from '../components/site/ProofStrip'
import { SetupPromptButton } from '../components/site/SetupPromptButton'
import { GET_STARTED, STALE_TEST_VIDEO } from '../components/site/siteContent'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useScrollToTop } from '../hooks/useScrollToTop'


const PROBLEMS = [
  { title: 'Every new session starts blank', body: 'You re-explain the architecture, the task, and what was already tried — again.' },
  { title: 'Handoffs are written by hand', body: 'Summaries come from memory, and quietly drift from what actually changed.' },
  { title: 'Unfinished work hides', body: 'Which files changed? Which tests ran? What was abandoned? It all takes digging.' },
]

/** The brand's thread motif, drawn once beneath a word in the headline. */
function ThreadUnderline() {
  return (
    <svg aria-hidden viewBox="0 0 300 24" preserveAspectRatio="none" className="absolute -bottom-2 left-0 h-3.5 w-full overflow-visible" fill="none">
      <path d="M2 16 C 60 4, 110 22, 160 12 S 250 4, 298 14" pathLength={1} className="cn-draw stroke-white/90" strokeWidth="3" strokeLinecap="round" />
      <circle cx="298" cy="14" r="4.5" className="fill-white" />
    </svg>
  )
}

const CONTAINER = 'mx-auto max-w-[1160px] px-4 sm:px-8'

/** Staggers the rise of a group of revealed elements. */
const revealDelay = (ms: number) => ({ '--reveal-delay': `${ms}ms` }) as CSSProperties

function Hero() {
  return (
    <section id="product" className="site-veil site-sky scroll-mt-24 overflow-hidden">
      <div className={cn(CONTAINER, 'relative z-[2] grid items-center gap-14 pt-36 pb-[clamp(11rem,18vh,15rem)] lg:grid-cols-[1.1fr_1fr] lg:pt-44')}>
        <div className="site-on-sky">
          <h1 data-reveal className="text-[44px] leading-[1.04] font-medium tracking-[-0.04em] sm:text-[60px] lg:text-[62px]">
            <span className="block">
              Your work{' '}
              <span className="relative inline-block whitespace-nowrap">
                continues.
                <ThreadUnderline />
              </span>
            </span>
            <span className="block text-white/80">Your agents change.</span>
          </h1>
          <p data-reveal style={revealDelay(110)} className="mt-7 max-w-[540px] text-[17px] leading-[1.6] text-balance sm:text-[18px]">
            Switch between AI coding agents without losing your project's context, progress, or next steps. Continuum keeps track of what changed, what
            remains unfinished, and what the next agent needs to know.
          </p>
          <div data-reveal style={revealDelay(220)} className="mt-9 flex flex-wrap items-center gap-3">
            <a href="#get-started" className="site-cta inline-flex h-12 items-center gap-2.5 rounded-full px-7 text-[15.5px] font-medium [&_svg]:size-4">
              Get started <ArrowRight aria-hidden />
            </a>
            <a
              href="#demo"
              className="inline-flex h-12 items-center gap-2.5 rounded-full border border-white/35 bg-white/12 px-6 text-[15.5px] font-medium text-white backdrop-blur-md transition-colors hover:bg-white/20 [&_svg]:size-4"
            >
              <Play aria-hidden /> Watch the demo
            </a>
          </div>
        </div>

        <div data-reveal style={revealDelay(330)} className="site-ring site-ring-on-sky bg-surface p-5 sm:p-7">
          <p className="text-[15px] font-medium tracking-[-0.01em] text-fg">Connect your agent in one command</p>
          <p className="mt-1 mb-5 text-[13.5px] text-muted">Designed for the agents you already use. Pick yours.</p>
          <AgentPicker />
          <div className="mt-4 border-t border-line pt-4">
            <SetupPromptButton />
          </div>
        </div>

        <div data-reveal style={revealDelay(440)} className="lg:col-span-2">
          <ProofStrip />
        </div>
      </div>
    </section>
  )
}

const NOT_LIST = [
  { title: 'Not a search over your code', body: 'Agents already read the repository. Continuum holds what the code can’t tell them: decisions, attempts, and which checks still hold.' },
  { title: 'Not a cloud', body: 'It runs on your machine, with no account and no telemetry. Your code and records never leave it.' },
  { title: 'Not a chat memory', body: 'It records evidence about the work, labelled verified, observed, agent-reported or set by you, not a summary of what was said.' },
]

/** Answers the comparison question before it is asked. */
function NotSection() {
  return (
    <section id="what-it-is-not" className="scroll-mt-24 py-24 sm:py-28">
      <div className={CONTAINER}>
        <Eyebrow>What Continuum is not</Eyebrow>
        <SectionTitle lead="Plenty of tools give agents memory. Continuum does one job: it tells the next agent where the work stands, and how sure it can be.">
          Built for one job.
        </SectionTitle>
        <ul className="grid gap-4 md:grid-cols-3">
          {NOT_LIST.map((item, index) => (
            <li key={item.title} data-reveal style={revealDelay(index * 80)} className="site-tile p-7 sm:p-8">
              <h3 className="text-[21px] leading-[1.25] font-medium tracking-[-0.02em] text-balance text-fg">{item.title}</h3>
              <p className="mt-2.5 text-[15px] leading-[1.6] text-pretty text-muted">{item.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function DemoSection() {
  return (
    <section id="demo" className="scroll-mt-24 pt-8 pb-24 sm:pb-28">
      <div className={CONTAINER}>
        <Eyebrow>See it work</Eyebrow>
        <SectionTitle lead="A real handoff, start to finish: Claude Code starts a task, Codex finishes it from Continuum's briefing, and the dashboard shows every step.">
          One task. Two agents. Nothing lost.
        </SectionTitle>
        <div data-reveal>
          <DemoVideo />
        </div>
        <div className="mt-24 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-center">
          <div data-reveal>
            <h3 className="text-[26px] leading-[1.15] font-medium tracking-[-0.03em] text-balance text-fg sm:text-[30px]">A passing test, then the code moved.</h3>
            <p className="mt-4 text-[16px] leading-[1.6] text-pretty text-muted">
              Friday, Claude Code's tests pass. A line changes by hand before the weekend. Monday, Codex's briefing marks the check out of date before Codex trusts it, the re-run fails, and the task replay shows exactly where it went stale.
            </p>
          </div>
          <div data-reveal style={revealDelay(110)}>
            <DemoVideo video={STALE_TEST_VIDEO} />
          </div>
        </div>
      </div>
    </section>
  )
}

function ProblemSection() {
  return (
    <section id="problem" className="scroll-mt-24 py-24 sm:py-28">
      <div className={CONTAINER}>
        <Eyebrow>The problem</Eyebrow>
        <SectionTitle lead="Developers move between Claude Code, Codex, Cursor, Copilot and Antigravity for usage limits, model strengths, or preference. The repository moves with them. The understanding of the work does not.">
          Your code stays. Your context disappears.
        </SectionTitle>
        <ol className="grid gap-4 md:grid-cols-3">
          {PROBLEMS.map((problem, index) => (
            <li key={problem.title} data-reveal style={revealDelay(index * 80)} className="site-tile flex min-h-[280px] flex-col p-7 sm:p-8">
              <h3 className="text-[21px] leading-[1.25] font-medium tracking-[-0.02em] text-balance text-fg">{problem.title}</h3>
              <p className="mt-2.5 text-[15px] leading-[1.6] text-pretty text-muted">{problem.body}</p>
              <span aria-hidden className="mt-auto pt-8 text-[64px] leading-none font-medium tracking-[-0.05em] text-accent/25">
                0{index + 1}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/** The install steps as cards that stack as you scroll, each pinned a little below the last. */
function GetStarted() {
  return (
    <section id="get-started" className="scroll-mt-24 py-24 sm:py-28">
      <div className={CONTAINER}>
        <Eyebrow>Get started</Eyebrow>
        <SectionTitle lead="Needs Node.js 22.13 or newer and git. Everything runs on your machine.">Set up in a few minutes.</SectionTitle>
        <ol className="flex flex-col gap-6">
          {GET_STARTED.map((step, index) => (
            <li key={step.title} className="md:sticky" style={{ top: `calc(6.5rem + ${index} * 1.25rem)` }}>
              <article className="site-tile grid min-w-0 gap-8 p-7 sm:p-10 md:min-h-[300px] md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-center md:gap-12">
                <div className="min-w-0">
                  <span aria-hidden className="block text-[56px] leading-none font-medium tracking-[-0.05em] text-accent sm:text-[80px]">
                    0{index + 1}
                  </span>
                  <h3 className="mt-6 text-[26px] leading-[1.1] font-medium tracking-[-0.03em] text-fg sm:text-[32px]">{step.title}</h3>
                  <p className="mt-3 text-[15.5px] leading-[1.6] text-pretty text-muted">{step.body}</p>
                </div>
                {step.command && (
                  <div className="min-w-0 rounded-2xl bg-surface/70 p-4 shadow-[inset_0_0_0_1px_var(--line)] sm:p-6">
                    {step.command === 'pick-agent' ? <AgentPicker /> : <InstallCommand command={step.command} />}
                  </div>
                )}
              </article>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export function LandingPage() {
  useDocumentTitle('')
  useScrollToTop()
  const activeId = useScrollSpy(SPY_IDS)
  useReveal()
  // Arriving at /#section from another page: scroll there now, again once images have loaded and
  // shifted the layout, and whenever the hash changes.
  useEffect(() => {
    const scrollToHash = () => {
      if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView()
    }
    scrollToHash()
    if (document.readyState !== 'complete') window.addEventListener('load', scrollToHash, { once: true })
    window.addEventListener('hashchange', scrollToHash)
    return () => {
      window.removeEventListener('load', scrollToHash)
      window.removeEventListener('hashchange', scrollToHash)
    }
  }, [])

  return (
    <div className="min-h-dvh bg-bg">
      <SiteHeader activeId={activeId} />
      <main>
        <Hero />
        <DemoSection />

        <section id="how-it-works" className="scroll-mt-24 py-24 sm:py-28">
          <div className={CONTAINER}>
            <Eyebrow>How it works</Eyebrow>
            <SectionTitle lead="Continuum captures supported agent activity and project changes, connects them to the work they belong to, and condenses the result into context the next agent can use.">
              From one agent's session to the next agent's context.
            </SectionTitle>
            <div data-reveal>
              <ActivityFlow />
            </div>
          </div>
        </section>

        <ProblemSection />

        <section id="features" className="scroll-mt-24 py-24 sm:py-28">
          <div className={CONTAINER}>
            <Eyebrow>Features</Eyebrow>
            <SectionTitle lead="An evolving, evidence-backed picture of the actual software project.">More than a conversation summary.</SectionTitle>
            <FeatureList />
          </div>
        </section>

        <NotSection />
        <Measured />
        <GetStarted />
        <Faq />
      </main>

      <SiteFooter />
    </div>
  )
}
