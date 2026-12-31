import {
  DOT_ON_I,
  DOT_RADIUS,
  NAME_A,
  NAME_C,
  NAME_I,
  NAME_P,
} from '@capi/shared/brand'
import {
  DOT_ROOM,
  FIRST_SCENE,
  HIDDEN_AMOUNT,
  NAME_AT,
  PADLOCK,
  WAY,
  drift,
  sceneAt,
  stillScene,
  wayPath,
} from '@capi/shared/tester-dot'
import type { DotScene } from '@capi/shared/tester-dot'
import { cn } from '@capi/ui'
import { useEffect, useRef } from 'react'
import { TesterPhone, TesterThanks, drawPhone } from './TesterPhone'

const REDUCED = '(prefers-reduced-motion: reduce)'
const part = (name: string) => `[data-part="${name}"]`

/** Puts one moment of the scene on the drawing, as attributes. */
function draw(svg: SVGSVGElement, act: number, scene: DotScene) {
  const set = (name: string, values: Record<string, string | number>) => {
    const node = svg.querySelector(part(name))
    for (const [key, value] of Object.entries(values))
      node?.setAttribute(key, String(value))
  }
  const seen = (name: string, share: number, leaving: boolean) =>
    set(name, {
      opacity: share,
      transform: `translate(0 ${drift(share, leaving)})`,
    })
  seen('name', scene.name, act > 0)
  seen('way', scene.way, act > 1)
  set('line', { d: wayPath(scene) })
  set('amount', { opacity: scene.amount })
  set('dot', {
    r: scene.r,
    transform: `translate(${scene.x} ${scene.y}) scale(${scene.sx} ${scene.sy})`,
  })
  set('lock', { opacity: scene.lock })
  set('shackle', { transform: `translate(0 ${-13 * (1 - scene.shut)})` })
  drawPhone(set, scene)
}

/**
 * The dot of Capi's « i » above what a tester reads (#1693): the act of the
 * screen, drawn from `@capi/shared/tester-dot` as in the phone app. Each act
 * starts from where the one before was left. With reduced motion, one still
 * picture an act.
 */
export function TesterDot({
  act,
  className,
}: {
  act: number
  className?: string
}) {
  const drawing = useRef<SVGSVGElement>(null)
  const last = useRef(FIRST_SCENE)

  useEffect(() => {
    const svg = drawing.current
    if (!svg) return
    if (window.matchMedia(REDUCED).matches) {
      last.current = stillScene(act)
      draw(svg, act, last.current)
      return
    }
    const from = last.current
    let began: number | null = null
    let frame = requestAnimationFrame(function next(now) {
      began ??= now
      last.current = sceneAt(act, now - began, from)
      draw(svg, act, last.current)
      frame = requestAnimationFrame(next)
    })
    return () => cancelAnimationFrame(frame)
  }, [act])

  return (
    <svg
      ref={drawing}
      aria-hidden
      viewBox={`0 0 ${DOT_ROOM.width} ${DOT_ROOM.height}`}
      className={cn('overflow-visible', className)}
      fill="currentColor"
    >
      <defs>
        <linearGradient
          id="tester-way"
          gradientUnits="userSpaceOnUse"
          x1={WAY.from - WAY.fade}
          x2={WAY.to + WAY.fade}
        >
          <stop stopColor="currentColor" stopOpacity="0" />
          <stop offset="0.18" stopColor="currentColor" />
          <stop offset="0.82" stopColor="currentColor" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g data-part="name" opacity="0">
        <path
          d={NAME_C + NAME_A + NAME_P + NAME_I}
          transform={`translate(${NAME_AT.x} ${NAME_AT.y}) scale(${NAME_AT.scale})`}
        />
      </g>
      <g data-part="way" opacity="0">
        <path
          data-part="line"
          fill="none"
          stroke="url(#tester-way)"
          strokeWidth={WAY.stroke}
          strokeLinejoin="round"
        />
      </g>
      <text
        data-part="amount"
        opacity="0"
        x={DOT_ROOM.width / 2}
        y={HIDDEN_AMOUNT.foot}
        textAnchor="middle"
        fontSize={HIDDEN_AMOUNT.size}
        className="font-figure"
      >
        {HIDDEN_AMOUNT.text}
      </text>
      <TesterPhone />
      <circle
        data-part="dot"
        r={DOT_RADIUS * NAME_AT.scale}
        transform={`translate(${DOT_ON_I.x} -2000)`}
      />
      <g data-part="lock" opacity="0" className="text-(--w-blue)">
        <path
          data-part="shackle"
          d={PADLOCK.shackle}
          fill="none"
          stroke="currentColor"
          strokeWidth={PADLOCK.stroke}
          strokeLinecap="round"
        />
        <rect
          x={PADLOCK.body.x}
          y={PADLOCK.body.y}
          width={PADLOCK.body.width}
          height={PADLOCK.body.height}
          rx={PADLOCK.body.radius}
          fill="currentColor"
        />
      </g>
      <TesterThanks />
    </svg>
  )
}
