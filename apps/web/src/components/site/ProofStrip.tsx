import { Link } from 'react-router-dom'
import { HANDOFF_BENCHMARK, LATENCY, SCALE } from './siteStats'

const BRIEFING = LATENCY[0]
const [, SIZE, PRIVACY] = SCALE

/** The measured proof, on the hero's sky: the handoff benchmark, briefing speed, size and what leaves the machine. */
export function ProofStrip() {
  const items = [
    { value: HANDOFF_BENCHMARK.withMemory, unit: '', label: `handoff questions answered, vs ${HANDOFF_BENCHMARK.withoutMemory} without memory`, href: '/docs/benchmark' },
    { value: String(BRIEFING.endToEndMs), unit: 'ms', label: 'to brief a new session, end to end' },
    { value: SIZE.value, unit: SIZE.unit, label: 'one package, no native build' },
    { value: PRIVACY.value, unit: PRIVACY.unit, label: 'of your code leave your machine' },
  ]
  return (
    <ul aria-label="Measured" className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/25 bg-white/20 backdrop-blur-md lg:grid-cols-4">
      {items.map((item) => (
        <li key={item.label} className="bg-sky-deep/85 px-5 py-4 sm:px-6 sm:py-5">
          <p className="flex items-baseline gap-1.5 text-white tabular-nums">
            <span className="text-[28px] leading-none font-medium tracking-[-0.03em] sm:text-[32px]">{item.value}</span>
            {item.unit && <span className="font-mono text-[12.5px] text-white/80">{item.unit}</span>}
          </p>
          <p className="mt-2 text-[13.5px] leading-[1.45] text-white/90">
            {item.href ? (
              <Link to={item.href} className="underline decoration-white/40 underline-offset-4 hover:decoration-white">
                {item.label}
              </Link>
            ) : (
              item.label
            )}
          </p>
        </li>
      ))}
    </ul>
  )
}
