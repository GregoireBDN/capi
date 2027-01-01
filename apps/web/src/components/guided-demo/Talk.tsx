import { DEMO_COUNTS } from '@capi/shared/guided-demo'
import {
  DEMO_BUDGETS,
  DEMO_CATEGORIES,
  DEMO_ENVELOPE,
  DEMO_MONTH_END,
  DEMO_RESTAURANTS,
} from '@capi/shared/guided-demo-figures'
import {
  DEMO_AI,
  DEMO_CHATS,
  DEMO_FIELDS,
  DEMO_LETTER_MS,
} from '@capi/shared/guided-demo-words'
import type { DemoBubble } from '@capi/shared/guided-demo-words'
import { formatWholeEuros } from '@capi/shared/money'
import { IconDisc } from '@capi/ui'
import { categoryIconComponent } from '@capi/ui/components/category-icon'
import { cn } from '@capi/ui/lib/utils'
import { ArrowUpIcon, CheckIcon, SearchIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Mosaic } from '#/components/search'
import { AiLogo } from './AiLogo'
import { CategoryDisc, Count, Figure, Spot, TripDisc, inColor } from './parts'
import { useStage } from './use-stage'

/** The words being typed, one letter after the other. */
function Typed({ text, long }: { text: string; long: boolean }) {
  const [length, setLength] = useState(0)
  useEffect(() => {
    if (length >= text.length) return
    const timer = setTimeout(() => setLength(length + 1), DEMO_LETTER_MS)
    return () => clearTimeout(timer)
  }, [length, text])
  return (
    <span className={cn(!long && 'truncate')}>
      {text.slice(0, length)}
      <span className="ml-px animate-pulse font-normal">|</span>
    </span>
  )
}

/**
 * The field of a conversation: what is typed in it, and its arrow. The
 * assistant's grows with a long request.
 */
function Field({ empty, quiet }: { empty: string; quiet: boolean }) {
  const { scene } = useStage()
  return (
    <div
      className={cn(
        'flex min-h-[56px] shrink-0 items-center gap-[12px] rounded-[28px] pr-[8px] pl-[18px] text-[17px]',
        quiet ? 'bg-(--ai-bubble)' : 'card-surface',
      )}
    >
      {!quiet && <SearchIcon className="text-primary size-[22px] shrink-0" />}
      <span className="flex min-w-0 flex-1 py-[8px] leading-[1.25]">
        {scene.typed === null ? (
          <span className="opacity-60">{empty}</span>
        ) : (
          <Typed key={scene.typed} text={scene.typed} long={quiet} />
        )}
      </span>
      <Spot
        name="send"
        className={cn(
          'mb-[8px] grid size-[40px] shrink-0 place-items-center self-end rounded-full',
          quiet ? 'bg-(--ai-ink) text-(--ai-page)' : 'key-primary',
        )}
      >
        <ArrowUpIcon className="size-[22px]" />
      </Spot>
    </div>
  )
}

/** Bubbles one under the other, the last ones always seen. */
function Bubbles({
  hidden,
  children,
}: {
  hidden?: boolean
  children: ReactNode
}) {
  return (
    <div
      hidden={hidden}
      className="relative min-h-0 flex-1 overflow-hidden [mask-image:linear-gradient(transparent,black_18px)]"
    >
      <div className="absolute inset-x-0 bottom-0 flex flex-col pb-[14px]">
        {children}
      </div>
    </div>
  )
}

/** A bubble that makes its own room as it comes. */
function Coming({ children }: { children: ReactNode }) {
  return (
    <div className="demo-unfolds">
      <div className="min-h-0">{children}</div>
    </div>
  )
}

const Dots = () => (
  <span className="bubble-dots">
    <i />
    <i />
    <i />
  </span>
)

const mine =
  'mt-[14px] ml-auto w-fit max-w-[86%] rounded-[22px] rounded-br-[6px] px-[16px] py-[10px] text-[17px] leading-snug'

/** The panel « Demander à Capi » rises with: its mosaic, then its answers. */
export function AskCapi() {
  const { scene } = useStage()
  const said = DEMO_CHATS.capi.slice(0, scene.said)
  return (
    <div className="flex h-full flex-col">
      {scene.said === 0 ? (
        <div className="min-h-0 flex-1 overflow-hidden pb-[14px]">
          <Mosaic onAsk={() => undefined} />
        </div>
      ) : (
        <Bubbles>
          {said.map((bubble, at) => (
            <Coming key={at}>
              {bubble.by === 'me' ? (
                <p className={cn(mine, 'bg-primary text-primary-foreground')}>
                  {bubble.text}
                </p>
              ) : (
                <CapiBubble>
                  <Answer bubble={bubble} />
                </CapiBubble>
              )}
            </Coming>
          ))}
          {scene.thinking && (
            <Coming>
              <CapiBubble narrow>
                <Dots />
              </CapiBubble>
            </Coming>
          )}
        </Bubbles>
      )}
      <Field empty={DEMO_FIELDS.capi} quiet={false} />
    </div>
  )
}

function CapiBubble({
  narrow = false,
  children,
}: {
  narrow?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'card-surface mt-[14px] mb-[6px] rounded-[22px] rounded-bl-[6px] p-[16px]',
        narrow ? 'w-fit' : 'w-[88%] max-w-[440px]',
      )}
    >
      {children}
    </div>
  )
}

function Answer({ bubble }: { bubble: DemoBubble }) {
  if (bubble.by !== 'capi') return null
  return bubble.answer === 'month-end' ? <MonthEnd /> : <Restaurants />
}

const shown = 'text-[44px]'
const under = 'text-muted-foreground mt-[6px] text-[15px]'

function MonthEnd() {
  return (
    <>
      <p className="mb-[10px] font-semibold">Fin du mois</p>
      <Figure className={shown}>
        <Arriving cents={DEMO_MONTH_END.cents} />
      </Figure>
      <p className={under}>environ, le 31 décembre</p>
      <div className="mt-[10px]">
        {DEMO_MONTH_END.rows.map(({ label, icon, cents }) => {
          const Icon = categoryIconComponent(icon)
          return (
            <div
              key={label}
              className="flex min-h-[46px] items-center gap-[11px] text-[16.5px]"
            >
              <IconDisc color="var(--chart-1)" tone="tint" size="md">
                <Icon />
              </IconDisc>
              <span className="flex-1 font-medium">{label}</span>
              <span className="tabular-nums">{formatWholeEuros(cents)}</span>
            </div>
          )
        })}
      </div>
    </>
  )
}

function Restaurants() {
  const { months, cents, since } = DEMO_RESTAURANTS
  const most = Math.max(...months.map((month) => month.cents))
  return (
    <div style={inColor(DEMO_CATEGORIES.restaurants.color)}>
      <p className="mb-[10px] font-semibold">
        {DEMO_CATEGORIES.restaurants.name}
      </p>
      <Figure className={shown}>
        <Arriving cents={cents} />
      </Figure>
      <p className={under}>{since}</p>
      <div className="mt-[14px] flex h-[120px] items-end justify-between px-[6px] group-data-tight/demo:h-[96px]">
        {months.map((month, at) => (
          <div
            key={month.label}
            className="text-muted-foreground flex h-full flex-col items-center justify-end gap-[6px] text-[13px]"
          >
            <div
              className={cn(
                'demo-grows w-[26px] rounded-[6px] bg-(--c)',
                // The month under way.
                at === months.length - 1 && 'opacity-40',
              )}
              style={{
                height: `${(month.cents / most) * 78}%`,
                animationDelay: `${at * 60}ms`,
              }}
            />
            {month.label}
          </div>
        ))}
      </div>
    </div>
  )
}

/** A figure counted from zero as its answer comes. */
function Arriving({ cents }: { cents: number }) {
  const [come, setCome] = useState(false)
  useEffect(() => setCome(true), [])
  return (
    <Count
      value={come ? cents : 0}
      ms={DEMO_COUNTS.answer}
      format={formatWholeEuros}
    />
  )
}

/** Its own colours, light and dark, which the classes below choose from. */
const AI_COLORS = Object.fromEntries(
  (['light', 'dark'] as const).flatMap((theme) =>
    Object.entries(DEMO_AI[theme]).map(([of, color]) => [
      `--${theme}-${of}`,
      color,
    ]),
  ),
) as CSSProperties
const AI_LIGHT =
  '[--ai-page:var(--light-page)] [--ai-bubble:var(--light-bubble)] [--ai-ink:var(--light-ink)] [--ai-card:var(--light-card)]'
const AI_DARK =
  'dark:[--ai-page:var(--dark-page)] dark:[--ai-bubble:var(--dark-bubble)] dark:[--ai-ink:var(--dark-ink)] dark:[--ai-card:var(--dark-card)]'

/** The assistant linked to Capi, in an app of its own. */
export function Assistant() {
  const { scene } = useStage()
  const said = DEMO_CHATS[scene.chat].slice(0, scene.said)
  return (
    <div
      className={cn(
        'flex h-full flex-col bg-(--ai-page) px-[18px] pt-[14px] pb-[16px] text-(--ai-ink)',
        AI_LIGHT,
        AI_DARK,
      )}
      style={AI_COLORS}
    >
      <div className="flex h-[52px] shrink-0 items-center gap-[10px] text-[22px] font-semibold tracking-[-0.02em]">
        <AiLogo className="size-[44px]" />
        {DEMO_AI.name}
        <span className="text-chart-delta-good ml-auto flex items-center gap-[5px] text-[14px] font-medium tracking-normal">
          <CheckIcon className="size-[16px]" />
          {DEMO_AI.linked}
        </span>
      </div>
      {scene.said === 0 && (
        <div className="grid flex-1 content-center justify-items-center gap-[10px] text-[20px] font-medium">
          <AiLogo className="size-[104px]" />
          {DEMO_AI.hello}
        </div>
      )}
      <Bubbles hidden={scene.said === 0}>
        {said.map((bubble, at) => (
          <Coming key={at}>
            {bubble.by === 'me' ? (
              <p className={cn(mine, 'bg-(--ai-bubble)')}>{bubble.text}</p>
            ) : (
              <AiSays>
                {bubble.by === 'assistant' && (
                  <>
                    {bubble.text}
                    {bubble.card === 'budget' && <BudgetCard />}
                    {bubble.card === 'trip' && <TripCard />}
                  </>
                )}
              </AiSays>
            )}
          </Coming>
        ))}
        {scene.thinking && (
          <Coming>
            <AiSays>
              <div className="flex items-center gap-[10px]">
                <Dots />
                <Thinks />
              </div>
            </AiSays>
          </Coming>
        )}
      </Bubbles>
      <Field empty={DEMO_FIELDS.assistant} quiet />
    </div>
  )
}

/** What it thinks of, while it does. */
function Thinks() {
  const { scene } = useStage()
  const next = DEMO_CHATS[scene.chat].at(scene.said)
  if (next?.by !== 'assistant' || !next.thinks) return null
  return <span className="opacity-60">{next.thinks}</span>
}

function AiSays({ children }: { children: ReactNode }) {
  return (
    <div className="mt-[16px] mb-[4px] flex gap-[10px] text-[17px] leading-snug">
      <AiLogo className="size-[34px] shrink-0" />
      <div className="min-w-0 flex-1 pt-[6px]">{children}</div>
    </div>
  )
}

const card =
  'mt-[10px] rounded-[18px] bg-(--ai-card) px-[14px] py-[6px] shadow-[0_1px_2px_#0000001a,0_8px_20px_-14px_#00000059]'

/** A line of a card: what it is, and its amount. */
function CardLine({
  disc,
  label,
  cents,
}: {
  disc: ReactNode
  label: string
  cents: number
}) {
  return (
    <p className="flex min-h-[48px] items-center gap-[11px]">
      {disc}
      <span className="flex-1">{label}</span>
      <b className="font-semibold tabular-nums">{formatWholeEuros(cents)}</b>
    </p>
  )
}

const BudgetCard = () => (
  <div className={card}>
    {DEMO_BUDGETS.map(({ category, limitCents }) => (
      <CardLine
        key={category}
        disc={<CategoryDisc of={category} />}
        label={DEMO_CATEGORIES[category].name}
        cents={limitCents}
      />
    ))}
  </div>
)

/** The trip's budget, expense by expense. */
const TripCard = () => (
  <div className={card}>
    {DEMO_ENVELOPE.lines.map(({ label, icon, cents }) => (
      <CardLine
        key={label}
        disc={<TripDisc icon={icon} />}
        label={label}
        cents={cents}
      />
    ))}
  </div>
)
