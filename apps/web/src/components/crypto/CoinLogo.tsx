import type { CSSProperties } from 'react'
import { Picture } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { assetColor, isHexColor, textOn } from '@capi/shared/crypto-colors'
import { coinLogoUrl } from './coin-logo-url'

/** Ethereum's diamond, drawn in a 24-unit disc. */
function EthGlyph() {
  return (
    <>
      <path d="M12 4.2 7.6 12 12 14.6 16.4 12z" fill="currentColor" />
      <path
        d="M12 15.6 7.6 13 12 19.8 16.4 13z"
        fill="currentColor"
        opacity={0.8}
      />
    </>
  )
}

/** The coin's sign (₿, €) or its ticker, centred in the disc. */
function TextGlyph({ text }: { text: string }) {
  const size = text.length > 3 ? 6.4 : text.length > 1 ? 8 : 14
  return (
    <text
      x="12"
      y="12"
      dy="0.35em"
      textAnchor="middle"
      fontSize={size}
      fontWeight={800}
      fill="currentColor"
      style={{ fontFamily: 'system-ui, sans-serif' }}
    >
      {text}
    </text>
  )
}

const SIGNS: Record<string, string> = { BTC: '₿', EUR: '€', '€': '€' }

/**
 * A coin as a full disc of its own colour with its sign in white (the
 * owner, #1095: « intègre mieux l'image BTC, c'est trop petit »): ₿ for
 * Bitcoin, Ethereum's diamond, € for the euros waiting, else the ticker.
 * A ring of the card's colour and a soft glow of the coin's colour lift it
 * off a filled row or the ring. A coin the app has a logo for shows that
 * logo instead (#1204), served by the app itself. Size it with `className`.
 */
export function CoinLogo({
  symbol,
  color,
  className,
  style,
}: {
  symbol: string
  /** Its part's colour in the split, else the coin's own colour. */
  color?: string
  className?: string
  style?: CSSProperties
}) {
  const ticker = symbol.trim().toUpperCase()
  const fill = color ?? assetColor(ticker) ?? 'var(--chart-other)'
  const frame = cn(
    'ring-card shrink-0 rounded-full ring-[3px]',
    'shadow-[0_4px_10px_-4px_var(--coin)]',
    className,
  )
  const sign = ticker === 'ETH' ? undefined : SIGNS[ticker]
  // A sign is drawn white, as on the coins' own logos (it is decoration, the
  // name sits beside it); a ticker takes the readable ink.
  const ink =
    ticker !== 'ETH' && sign === undefined && isHexColor(fill)
      ? textOn(fill)
      : '#ffffff'
  const disc = (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={frame}
      style={{ ...style, color: ink, ['--coin' as string]: fill }}
    >
      <circle cx="12" cy="12" r="12" fill={fill} />
      {ticker === 'ETH' ? (
        <EthGlyph />
      ) : (
        <TextGlyph text={sign ?? ticker.slice(0, 4)} />
      )}
    </svg>
  )
  const logo = coinLogoUrl(ticker)
  if (logo === undefined) return disc
  return (
    <Picture
      src={logo}
      aria-hidden
      decoding="async"
      className={frame}
      style={{ ...style, ['--coin' as string]: assetColor(ticker) ?? fill }}
      fallback={disc}
    />
  )
}
