import {
  SKY_BODY,
  SKY_CLOUD,
  SKY_COLORS,
  SKY_CRATERS,
  SKY_HEIGHT,
  SKY_HILLS,
  SKY_STARS,
  skyClouds,
  skyHill,
  skyPath,
} from '@capi/shared/theme-sky'
import { useId } from 'react'
import type { RefObject } from 'react'

/**
 * The sky's picture, hidden until `drawSky` puts its parts, found by their
 * `data-sky`, in their places. An illustration: its colours stay the same in both themes.
 */
export function SkyDrawing({
  ref,
  width,
}: {
  ref: RefObject<SVGSVGElement | null>
  width: number
}) {
  const id = useId()
  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${width} ${SKY_HEIGHT}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      className="block size-full"
      style={{ visibility: 'hidden' }}
    >
      <defs>
        {(['day', 'dusk', 'night'] as const).map((hour) => (
          <linearGradient key={hour} id={id + hour} x2="0" y2="1">
            <stop stopColor={SKY_COLORS[hour][0]} />
            <stop offset="1" stopColor={SKY_COLORS[hour][1]} />
          </linearGradient>
        ))}
        <clipPath id={`${id}moon`}>
          <rect
            data-sky="moon"
            y={-SKY_BODY - 1}
            width={2 * SKY_BODY + 2}
            height={2 * SKY_BODY + 2}
          />
        </clipPath>
      </defs>
      {(['day', 'dusk', 'night'] as const).map((hour) => (
        <rect
          key={hour}
          data-sky={hour}
          width={width}
          height={SKY_HEIGHT}
          fill={`url(#${id}${hour})`}
        />
      ))}
      <g data-sky="stars" fill={SKY_COLORS.light}>
        {SKY_STARS.map(([x, y, r]) => (
          <circle key={x} cx={x * width} cy={y * SKY_HEIGHT} r={r} />
        ))}
      </g>
      <polyline
        points={skyPath(width)}
        fill="none"
        stroke={SKY_COLORS.light}
        strokeOpacity={0.5}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeDasharray=".1 9"
      />
      <g data-sky="clouds" fill={SKY_COLORS.light}>
        {skyClouds(width).map(({ x, y, scale }) => (
          <path
            key={scale}
            d={SKY_CLOUD}
            transform={`translate(${x} ${y}) scale(${scale})`}
          />
        ))}
      </g>
      <g data-sky="body">
        <circle data-sky="glow" fill={SKY_COLORS.glow} />
        <circle r={SKY_BODY} fill={SKY_COLORS.sun} />
        <g clipPath={`url(#${id}moon)`}>
          <circle r={SKY_BODY} fill={SKY_COLORS.moon} />
          {SKY_CRATERS.map(([cx, cy, r]) => (
            <circle key={r} cx={cx} cy={cy} r={r} fill={SKY_COLORS.crater} />
          ))}
        </g>
      </g>
      {SKY_HILLS.map((hill) => (
        <g key={hill.top}>
          <path d={skyHill(hill, width)} fill={hill.day} />
          <path data-sky="hills" d={skyHill(hill, width)} fill={hill.night} />
        </g>
      ))}
    </svg>
  )
}
