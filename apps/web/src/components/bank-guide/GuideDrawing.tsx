import { guideInk, isRinged } from '@capi/shared/bank-guides'
import type {
  BankGuide,
  GuidePiece,
  GuideRing,
  GuideStep,
} from '@capi/shared/bank-guides'
import { cn } from '@capi/ui/lib/utils'
import { FileUpIcon, PencilLineIcon, SearchIcon } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'

/*
 * A bank's screen, drawn (#1594): its colour and its menu words, grey lines
 * for what the guide leaves out, and one place ringed. Never a copy: no
 * logo, no image, and « Dessin » on each one. Sizes are fixed pixels, so
 * every step is as tall as the others and the panel never moves.
 */

/** The ring: Capi's blue, with a rim of paper so it reads on any colour. */
const RING =
  'outline-primary relative z-1 shadow-[0_0_0_3px_var(--guide-paper)] outline-[2.5px] outline-offset-[3px] outline-solid'

const LINE: Record<'short' | 'medium' | 'long', string> = {
  short: 'w-1/3',
  medium: 'w-3/5',
  long: 'w-11/12',
}

const GREY = 'bg-foreground/10 h-[8px] rounded-full'

function Piece({
  piece,
  at: place,
  ring,
}: {
  piece: GuidePiece
  /** Its place on the screen, from the top. */
  at: number
  ring: GuideRing
}) {
  const whole = isRinged(ring, place)
  const entry = (item: number) => isRinged(ring, place, item)
  switch (piece.kind) {
    case 'line':
      return <span className={cn('block', GREY, LINE[piece.width])} />
    case 'row':
      return (
        <span
          className={cn(
            'bg-foreground/5 flex h-[34px] items-center gap-2 rounded-[9px] px-[10px]',
            whole && RING,
          )}
        >
          {piece.label && (
            <span className="shrink-0 text-[12px] font-semibold">
              {piece.label}
            </span>
          )}
          <span className={cn(GREY, 'min-w-0 flex-1')} />
          <span className={cn(GREY, 'guide-tail w-[34px] shrink-0')} />
        </span>
      )
    case 'button':
      return (
        <span
          className={cn(
            'flex h-[32px] w-fit max-w-full items-center rounded-full px-[14px] text-[12px] font-semibold',
            piece.filled
              ? 'bg-(--guide-accent) text-(--guide-accent-ink)'
              : 'border-foreground/25 border-[1.5px]',
            whole && RING,
          )}
        >
          <span className="truncate">{piece.label}</span>
        </span>
      )
    case 'dates':
      return (
        <span className={cn('flex w-fit gap-2 rounded-[9px]', whole && RING)}>
          {['01/12', '28/12'].map((day) => (
            <span
              key={day}
              className="border-foreground/20 text-muted-foreground flex h-[30px] w-[72px] items-center rounded-[8px] border-[1.5px] px-[9px] text-[12px] tabular-nums"
            >
              {day}
            </span>
          ))}
        </span>
      )
    case 'search':
      return (
        <span
          className={cn(
            'bg-foreground/8 ml-auto grid size-[34px] place-items-center rounded-full',
            whole && RING,
          )}
        >
          <SearchIcon aria-hidden className="size-[16px]" />
        </span>
      )
    case 'menu':
      return (
        <span className="bg-foreground/5 flex w-[190px] max-w-full flex-col gap-[2px] rounded-[10px] p-[5px]">
          {piece.items.map((item, at) => (
            <span
              key={item}
              className={cn(
                'flex h-[28px] items-center rounded-[7px] px-[9px] text-[12px] font-medium',
                entry(at) && RING,
                entry(at) && 'bg-(--guide-paper)',
              )}
            >
              <span className="truncate">{item}</span>
            </span>
          ))}
        </span>
      )
    case 'chips':
      return (
        <span className="flex flex-wrap gap-[6px]">
          {piece.items.map((item, at) => (
            <span
              key={item}
              className={cn(
                'flex h-[28px] items-center rounded-full px-[12px] text-[12px] font-semibold',
                at === 0
                  ? 'bg-(--guide-accent) text-(--guide-accent-ink)'
                  : 'bg-foreground/8',
                entry(at) && RING,
              )}
            >
              {item}
            </span>
          ))}
        </span>
      )
  }
}

/**
 * The mark of every bank screen: this is a drawing, not the bank's site.
 * In the bank's bar, in its two inks swapped, so it reads on any colour.
 */
function DrawingMark() {
  return (
    <span className="flex h-[22px] shrink-0 items-center gap-[5px] rounded-full bg-(--guide-ink) px-[9px] text-[11px] font-semibold text-(--guide-color) [&_svg]:size-[11px]">
      <PencilLineIcon aria-hidden />
      Dessin
    </span>
  )
}

function Screen({
  style,
  label,
  children,
}: {
  style?: CSSProperties
  label: string
  children: ReactNode
}) {
  return (
    <div
      role="img"
      aria-label={label}
      style={style}
      className="card-surface text-foreground relative flex h-[228px] flex-col overflow-hidden rounded-[16px] bg-(--guide-paper) [--guide-paper:var(--card)] select-none"
    >
      {children}
    </div>
  )
}

/** The words of the bank's menu, one of them ringed when it is pressed. */
function MenuWords({ step, tabs }: { step: GuideStep; tabs: boolean }) {
  return step.nav.map((word, at) => (
    <span
      key={word}
      className={cn(
        'shrink-0 rounded-[6px] px-[5px] py-[3px] text-[12px] font-medium',
        tabs && at === 0 && 'shadow-[inset_0_-2px_0_var(--guide-accent)]',
        step.ring.at === 'nav' && step.ring.index === at && RING,
        step.ring.at === 'nav' &&
          step.ring.index === at &&
          !tabs &&
          'bg-(--guide-color)',
      )}
    >
      {word}
    </span>
  ))
}

/** One step of a bank's guide, drawn in the bank's colours. */
export function BankScreen({
  guide,
  step,
  app = false,
}: {
  guide: BankGuide
  step: GuideStep
  /** The bank's app: its bar carries no menu words. */
  app?: boolean
}) {
  const tabs = guide.menu === 'tabs' && !app
  const style = {
    '--guide-color': guide.color,
    '--guide-ink': guideInk(guide.color),
    '--guide-accent': guide.accent,
    '--guide-accent-ink': guideInk(guide.accent),
  } as CSSProperties
  const label = `Dessin d’un écran ${app ? 'de l’appli' : 'du site'} ${guide.name} : ${step.say} ${step.quote ?? ''}`
  const body = step.body.map((piece, at) => (
    <Piece key={at} piece={piece} at={at} ring={step.ring} />
  ))
  if (app)
    return (
      <Screen style={style} label={label}>
        <PhoneFrame name={guide.name}>{body}</PhoneFrame>
      </Screen>
    )
  return (
    <Screen style={style} label={label}>
      <span className="flex h-[38px] shrink-0 items-center gap-[10px] overflow-hidden bg-(--guide-color) px-[12px] text-(--guide-ink)">
        <span className="shrink-0 text-[13px] font-bold tracking-tight">
          {guide.name}
        </span>
        {/* On a narrow screen the words give way, never the mark. */}
        <span className="-my-[6px] -ml-[6px] flex min-w-0 flex-1 items-center gap-[10px] overflow-hidden py-[6px] pl-[6px]">
          {!tabs && <MenuWords step={step} tabs={false} />}
        </span>
        <DrawingMark />
      </span>
      {tabs && (
        <span className="bg-foreground/5 flex h-[32px] shrink-0 items-center gap-[8px] overflow-hidden px-[10px]">
          <MenuWords step={step} tabs />
        </span>
      )}
      <span className="flex min-h-0 flex-1 flex-col justify-center gap-[10px] px-[14px] py-[12px]">
        {body}
      </span>
    </Screen>
  )
}

/**
 * A screen of the bank's app: the top of a phone, cut by the drawing's
 * edge, so one sees at once it is not the website (the owner, 2026-12-28).
 * A narrow screen: a row keeps its name and drops its last grey line.
 */
function PhoneFrame({ name, children }: { name: string; children: ReactNode }) {
  return (
    <span className="bg-foreground/5 flex flex-1 justify-center">
      <span className="border-foreground/80 mt-[14px] flex w-[216px] flex-col overflow-hidden rounded-t-[30px] border-[5px] border-b-0 bg-(--guide-paper) [&_.guide-tail]:hidden">
        <span className="flex shrink-0 flex-col bg-(--guide-color) text-(--guide-ink)">
          <span className="mx-auto mt-[6px] h-[6px] w-[52px] rounded-full bg-(--guide-ink) opacity-35" />
          <span className="flex h-[36px] items-center justify-between gap-[8px] px-[12px]">
            <span className="truncate text-[13px] font-bold tracking-tight">
              {name}
            </span>
            <DrawingMark />
          </span>
        </span>
        <span className="flex min-h-0 flex-1 flex-col justify-center gap-[10px] px-[12px] py-[10px]">
          {children}
        </span>
      </span>
    </span>
  )
}

/** The last screen is Capi's own: the file goes back where it is read. */
export function CapiScreen() {
  return (
    <Screen label="Capi : déposer le relevé">
      <span className="bg-primary text-primary-foreground flex h-[38px] shrink-0 items-center gap-[10px] px-[12px]">
        <span className="text-[13px] font-bold tracking-tight">Capi</span>
        <span className="text-[12px] font-medium">Relevés</span>
      </span>
      <span className="flex flex-1 flex-col items-center justify-center gap-[8px]">
        <span className="bg-primary/10 text-primary grid size-[44px] place-items-center rounded-full">
          <FileUpIcon aria-hidden className="size-[22px]" />
        </span>
        <span className="text-[13px] font-semibold">Déposer un relevé</span>
        <span className="text-muted-foreground text-[12px]">export.csv</span>
      </span>
    </Screen>
  )
}
