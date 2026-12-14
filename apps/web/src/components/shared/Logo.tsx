import type { CSSProperties } from "react";
import { cn } from "../../utils/cn";

const THREAD = "M6 22C6 13 16 11 16 16s10 3 10-6";
const NAME = "continuum";

/** `sky`: drawn in white, for the website's blue hero and footer. */
export type LogoTone = "default" | "sky";

/**
 * Seven chips that the mark breaks into on hover. Each has its pose on the thread (position, tangent angle
 * and a squash so it reads as a piece of the line, or of the ring and accent dot at the ends) and its slot
 * on the orbit ring. Positions are in the 32×32 viewBox.
 */
const CHIPS = [
  {
    x: 6,
    y: 22,
    a: 0,
    sx: 1.25,
    sy: 1.25,
    ox: 6.3,
    oy: 18.42,
    cls: "fill-bg stroke-fg",
    sky: "fill-transparent stroke-white",
    stroke: true,
  },
  {
    x: 7.5,
    y: 16.66,
    a: -57,
    sx: 1.1,
    sy: 0.52,
    ox: 8.01,
    oy: 9.98,
    cls: "fill-fg",
    sky: "fill-white",
  },
  {
    x: 11.95,
    y: 13.45,
    a: -13,
    sx: 1.1,
    sy: 0.52,
    ox: 15.83,
    oy: 6.0,
    cls: "fill-fg",
    sky: "fill-white",
  },
  {
    x: 16,
    y: 16,
    a: 89,
    sx: 1.1,
    sy: 0.52,
    ox: 11.93,
    oy: 25.14,
    cls: "fill-fg",
    sky: "fill-white",
  },
  {
    x: 20.05,
    y: 18.55,
    a: -13,
    sx: 1.1,
    sy: 0.52,
    ox: 20.54,
    oy: 24.91,
    cls: "fill-fg",
    sky: "fill-white",
  },
  {
    x: 24.5,
    y: 15.34,
    a: -57,
    sx: 1.1,
    sy: 0.52,
    ox: 25.82,
    oy: 17.91,
    cls: "fill-fg",
    sky: "fill-white",
  },
  {
    x: 26,
    y: 10,
    a: 0,
    sx: 1.35,
    sy: 1.35,
    ox: 23.66,
    oy: 9.57,
    cls: "fill-accent",
    sky: "fill-white",
  },
];

/**
 * A continuous thread through three states: where work started, the handoff point, and where it continues.
 * On hover (or keyboard focus of the link around it) the mark breaks into seven chips that fly into a ring,
 * spin once like a loader, then snap back into the thread; the accent dot pops with a ripple and the
 * letters of the name roll over. See `.cn-logo` in globals.css.
 */
export function LogoMark({
  className,
  tone = "default",
}: {
  className?: string;
  tone?: LogoTone;
}) {
  const isSky = tone === "sky";
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden
      className={cn("cn-logo-mark size-6 overflow-visible", className)}
    >
      <g className="cn-logo-whole">
        <path
          d={THREAD}
          className={cn("cn-logo-thread", isSky ? "stroke-white" : "stroke-fg")}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle
          cx="16"
          cy="16"
          r="1.9"
          className={cn("cn-logo-handoff", isSky ? "fill-white" : "fill-fg")}
        />
        <circle
          cx="6"
          cy="22"
          r="3"
          className={cn(
            "cn-logo-start",
            isSky ? "fill-transparent stroke-white" : "fill-bg stroke-fg",
          )}
          strokeWidth="2"
        />
        <circle
          cx="26"
          cy="10"
          r="3.4"
          className={cn("cn-logo-end", isSky ? "fill-white" : "fill-accent")}
        />
      </g>
      <circle
        cx="26"
        cy="10"
        r="3.4"
        className={cn(
          "cn-logo-ripple",
          isSky ? "stroke-white" : "stroke-accent",
        )}
        strokeWidth="1"
      />
      <g className="cn-logo-orbit">
        {CHIPS.map((c, i) => (
          <rect
            key={i}
            x="-2.3"
            y="-2.3"
            width="4.6"
            height="4.6"
            rx="1.4"
            className={cn("cn-logo-chip", isSky ? c.sky : c.cls)}
            strokeWidth={c.stroke ? 1.4 : undefined}
            style={
              {
                "--lx": `${c.x}px`,
                "--ly": `${c.y}px`,
                "--la": `${c.a}deg`,
                "--sx": c.sx,
                "--sy": c.sy,
                "--ox": `${c.ox}px`,
                "--oy": `${c.oy}px`,
                "--i": i,
              } as CSSProperties
            }
          />
        ))}
      </g>
    </svg>
  );
}

export function Logo({
  className,
  tone = "default",
}: {
  className?: string;
  tone?: LogoTone;
}) {
  return (
    <span className={cn("cn-logo inline-flex items-center gap-2", className)}>
      <LogoMark tone={tone} />
      <span
        className={cn(
          "cn-logo-name text-[18px] font-medium tracking-[-0.035em] transition-colors",
          tone === "sky" ? "text-white" : "text-fg",
        )}
      >
        <span className="sr-only">{NAME}</span>
        <span aria-hidden className="inline-flex">
          {NAME.split("").map((ch, i) => (
            <span
              key={i}
              className="cn-logo-char"
              style={{ "--i": i } as CSSProperties}
            >
              <span>{ch}</span>
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}
