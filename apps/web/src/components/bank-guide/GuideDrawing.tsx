import { guideInk, isRinged } from '@capi/shared/bank-guides'
import type {
  BankGuide,
  GuidePiece,
  GuideRing,
  GuideStep,
} from '@capi/shared/bank-guides'
import { cn } from '@capi/ui/lib/utils'
import {
  CheckIcon,
  ChevronDownIcon,
  FileUpIcon,
  SearchIcon,
} from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'

/*
 * A bank's screen, drawn (#1594): its colour and its menu words, grey lines
 * for what the guide leaves out, and one place ringed. Never a copy: no
 * logo, no image. Sizes are fixed pixels, so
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
    case 'choices':
      return (
        <span className="flex w-fit flex-col gap-[4px]">
          {piece.items.map((item, at) => (
            <span
              key={item}
              className={cn(
                'flex h-[24px] items-center gap-[8px] rounded-[7px] pr-[10px] pl-[4px] text-[12px] font-medium',
                entry(at) && RING,
                entry(at) && 'bg-(--guide-paper)',
              )}
            >
              <ChoiceMark as={piece.as} on={at === piece.chosen} />
              {item}
            </span>
          ))}
        </span>
      )
    case 'tabs':
      return (
        <span className="border-foreground/10 -mx-[12px] mt-auto -mb-[10px] flex h-[40px] shrink-0 items-center justify-between border-t px-[8px]">
          {piece.items.map((item, at) => (
            <span
              key={item}
              className={cn(
                'rounded-[6px] px-[4px] py-[4px] text-[10px] font-medium',
                entry(at) && RING,
              )}
            >
              {item}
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

/** The mark before a choice: a round one, or a square one to tick. */
function ChoiceMark({ as, on }: { as: 'radio' | 'check'; on: boolean }) {
  return (
    <span
      className={cn(
        'grid size-[15px] shrink-0 place-items-center border-[1.5px]',
        as === 'radio' ? 'rounded-full' : 'rounded-[3px]',
        on ? 'border-(--guide-accent)' : 'border-foreground/40',
        on && as === 'check' && 'bg-(--guide-accent) text-(--guide-accent-ink)',
      )}
    >
      {on && as === 'radio' && (
        <span className="size-[8px] rounded-full bg-(--guide-accent)" />
      )}
      {on && as === 'check' && (
        <CheckIcon aria-hidden className="size-[11px]" strokeWidth={3} />
      )}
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
function MenuWords({ step, light }: { step: GuideStep; light: boolean }) {
  return step.nav.map((word, at) => (
    <span
      key={word}
      className={cn(
        'shrink-0 rounded-[6px] px-[5px] py-[3px] text-[12px] font-medium',
        light && 'flex items-center gap-[3px]',
        step.open === at &&
          'relative text-(--guide-accent) after:absolute after:inset-x-0 after:-bottom-[6px] after:h-[2px] after:bg-(--guide-accent)',
        step.ring.at === 'nav' && step.ring.index === at && RING,
        step.ring.at === 'nav' &&
          step.ring.index === at &&
          'bg-(--guide-bar) [--guide-paper:var(--guide-bar)]',
      )}
    >
      {word}
      {light && <ChevronDownIcon aria-hidden className="size-[10px]" />}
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
  const light = guide.menu === 'light'
  const color = app ? (guide.appColor ?? guide.color) : guide.color
  const style = {
    '--guide-color': color,
    '--guide-ink': guideInk(color),
    '--guide-bar': light ? '#ffffff' : guide.color,
    '--guide-band': guide.band ?? guide.color,
    '--guide-band-ink': guideInk(guide.band ?? guide.color),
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
        <PhoneFrame name={step.title ?? guide.name}>{body}</PhoneFrame>
      </Screen>
    )
  return (
    <Screen style={style} label={label}>
      <span
        className={cn(
          'relative z-1 flex h-[38px] shrink-0 items-center gap-[10px] overflow-hidden bg-(--guide-bar) px-[12px]',
          light
            ? 'text-[#1d1d1b] shadow-[0_1px_5px_rgb(0_0_0/0.14)]'
            : 'text-(--guide-ink)',
        )}
      >
        <span
          className={cn(
            'shrink-0 text-[13px] font-bold tracking-tight',
            light && 'text-(--guide-color)',
          )}
        >
          {guide.name}
        </span>
        {/* A word that does not fit goes whole (the next line is hidden). */}
        <span className="-ml-[6px] flex h-[38px] min-w-0 flex-1 flex-wrap content-start items-center gap-x-[10px] gap-y-[20px] overflow-hidden py-[7px] pl-[6px]">
          <MenuWords step={step} light={light} />
        </span>
      </span>
      {step.title && (
        <span className="flex h-[30px] shrink-0 items-center bg-(--guide-band) px-[14px] text-[12px] font-semibold text-(--guide-band-ink)">
          <span className="truncate">{step.title}</span>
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
          <span className="flex h-[36px] items-center px-[12px]">
            <span className="truncate text-[13px] font-bold tracking-tight">
              {name}
            </span>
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
export function CapiScreen({ pdf = false }: { pdf?: boolean }) {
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
        <span className="text-muted-foreground text-[12px]">
          {pdf ? 'extrait.pdf' : 'export.csv'}
        </span>
      </span>
    </Screen>
  )
}
