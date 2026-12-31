import { PRIVACY_ART, PRIVACY_ART_BOX } from '@capi/shared/privacy-art'
import type { ArtPart, ArtShape, PrivacyArt } from '@capi/shared/privacy-art'
import type { PrivacyCardId } from '@capi/shared/privacy'
import type { CSSProperties } from 'react'
import { cn } from '@capi/ui/lib/utils'

const { width, height } = PRIVACY_ART_BOX

/** A move in shares of the drawing, so that it follows the card's width. */
function startOf({ x = 0, y = 0, turn = 0 }: NonNullable<ArtPart['from']>) {
  const across = (x / width) * 100
  const down = (y / height) * 100
  return `translate(${across}%, ${down}%) rotate(${turn}deg)`
}

function Shape({ shape, art }: { shape: ArtShape; art: PrivacyArt }) {
  const { d, paint, opacity, line, at } = shape
  const color = paint === 'main' ? '#ffffff' : art[paint]
  return (
    <path
      d={d}
      transform={at}
      opacity={opacity}
      fill={line ? 'none' : color}
      stroke={line ? color : undefined}
      strokeWidth={line}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  )
}

/**
 * A card's drawing (#1855), shared with the phone app: its parts go to their
 * place once the card is `seen`.
 */
export function PrivacyArtwork({
  id,
  seen,
}: {
  id: PrivacyCardId
  seen: boolean
}) {
  const art = PRIVACY_ART[id]
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-[18px]"
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {art.parts.map((part, index) => (
        <svg
          key={index}
          viewBox={`0 0 ${width} ${height}`}
          className={cn(
            'absolute inset-0 size-full overflow-visible',
            part.from && (seen ? 'privacy-part-seen' : 'privacy-part'),
          )}
          style={
            part.from &&
            ({ '--privacy-from': startOf(part.from) } as CSSProperties)
          }
        >
          {part.shapes.map((shape) => (
            <Shape key={shape.d} shape={shape} art={art} />
          ))}
        </svg>
      ))}
    </div>
  )
}
