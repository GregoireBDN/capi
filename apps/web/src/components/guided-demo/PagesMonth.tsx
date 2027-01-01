import {
  DEMO_BAKERY,
  DEMO_BUDGET_LEFT_CENTS,
  DEMO_BUDGETS,
  DEMO_CATEGORIES,
  DEMO_OPERATIONS,
  DEMO_SORTED,
  DEMO_SPENDING,
  DEMO_SPENT_CENTS,
} from '@capi/shared/guided-demo-figures'
import { DEMO_COUNTS } from '@capi/shared/guided-demo'
import { DEMO_FIELDS } from '@capi/shared/guided-demo-words'
import { formatWholeEuros } from '@capi/shared/money'
import { cn } from '@capi/ui/lib/utils'
import {
  ArrowLeftRightIcon,
  ChartPieIcon,
  FileUpIcon,
  PlusIcon,
  SearchIcon,
} from 'lucide-react'
import {
  Card,
  CategoryDisc,
  Count,
  Figure,
  Label,
  Operation,
  PageTop,
  Spot,
  inColor,
  keyLook,
} from './parts'
import { useStage } from './use-stage'

const MONTH = 'Décembre'

/** « Relevés »: where the statement is given. */
export function Statements() {
  const { device, scene } = useStage()
  return (
    <>
      <PageTop icon={FileUpIcon} title="Relevés" />
      <Spot
        name="drop"
        className={cn(
          'bg-primary/10 mb-[14px] flex h-[238px] flex-col items-center justify-center gap-[12px] rounded-[28px] text-[21px] font-semibold transition duration-200 group-data-tight/demo:h-[176px]',
          device === 'computer' && 'h-[300px]',
          scene.file === 'over' && 'bg-primary/25 scale-[1.015]',
        )}
      >
        <span className="card-surface text-primary grid size-[76px] place-items-center rounded-full">
          <FileUpIcon className="size-[36px]" />
        </span>
        Ton relevé de banque
      </Spot>
      {device === 'phone' && (
        <Spot name="add" className={keyLook}>
          <PlusIcon />
          Ajouter un relevé
        </Spot>
      )}
    </>
  )
}

/** What is read in it, sorted one after the other. */
export function Sorted() {
  const { scene } = useStage()
  return (
    <>
      <PageTop icon={ArrowLeftRightIcon} title="Opérations" note={MONTH} />
      <Figure>
        <Count value={scene.read} ms={DEMO_COUNTS.read} format={String} />
      </Figure>
      <Label className="mt-[4px] mb-[14px]">dépenses lues</Label>
      <Card className={cn(scene.listed === 0 && 'invisible')}>
        {DEMO_SORTED.slice(0, scene.listed).map((row, at) => (
          <div key={row.label} className="demo-pops">
            <Operation row={row} sorted={at < scene.sorted} missing="…" />
          </div>
        ))}
      </Card>
    </>
  )
}

/** The dashboard: the field one asks in, then where the money goes. */
export function Home() {
  const { scene } = useStage()
  const most = DEMO_SPENDING[0].cents
  return (
    <>
      <div className="mb-[16px] flex items-center gap-[15px]">
        <span className="card-surface w-[60px] overflow-hidden rounded-[15px] text-center font-bold">
          <span className="bg-primary text-primary-foreground block text-[13px] leading-[22px]">
            DÉC.
          </span>
          <span className="block text-[25px] leading-[40px]">18</span>
        </span>
        <div className="leading-[1.15]">
          <p className="text-[26px] font-semibold tracking-[-0.02em]">
            Tableau de bord
          </p>
          <p className="text-primary font-semibold">Vendredi</p>
        </div>
      </div>
      <Spot
        name="ask"
        className="card-surface text-muted-foreground mb-[20px] flex h-[56px] items-center gap-[12px] rounded-full px-[18px] text-[17px]"
      >
        <SearchIcon className="text-primary size-[22px]" />
        {DEMO_FIELDS.capi}
      </Spot>
      <Label>Dépensés en décembre</Label>
      <Figure className="mt-[2px] mb-[16px]">
        <Count
          value={scene.filled ? DEMO_SPENT_CENTS : 0}
          ms={DEMO_COUNTS.spent}
          format={formatWholeEuros}
        />
      </Figure>
      {DEMO_SPENDING.map(({ category, cents }) => (
        <div
          key={category}
          className="bg-card relative isolate mb-[10px] flex h-[56px] items-center gap-[12px] overflow-hidden rounded-full pr-[18px] pl-[8px] font-semibold shadow-(--glass-shadow-sm)"
          style={inColor(DEMO_CATEGORIES[category].color)}
        >
          <span
            className="absolute inset-y-0 left-0 -z-1 rounded-full bg-[color-mix(in_srgb,var(--c)_52%,var(--card))] transition-[width] duration-1000 ease-out motion-reduce:transition-none"
            style={{
              // Never narrower than the disc it starts under.
              width: scene.filled
                ? `max(56px, ${(cents / most) * 100}%)`
                : '0%',
            }}
          />
          <CategoryDisc of={category} />
          {DEMO_CATEGORIES[category].name}
          <b className="ml-auto font-semibold tabular-nums">
            <Count
              value={scene.filled ? cents : 0}
              ms={DEMO_COUNTS.spent}
              format={formatWholeEuros}
            />
          </b>
        </div>
      ))}
    </>
  )
}

/** The month's operations; the baker's take their category one by one. */
export function Operations() {
  const { scene } = useStage()
  let baker = 0
  return (
    <>
      <PageTop icon={ArrowLeftRightIcon} title="Opérations" note={MONTH} />
      <Card>
        {DEMO_OPERATIONS.map((row, at) => {
          if (row.label !== DEMO_BAKERY)
            return row.category === 'restaurants' ? (
              <Spot key={at} name="pizzeria">
                <Operation row={row} />
              </Spot>
            ) : (
              <Operation key={at} row={row} />
            )
          baker += 1
          const line = <Operation row={row} sorted={baker <= scene.fixed} />
          return baker === 1 ? (
            <Spot key={at} name="bakery">
              {line}
            </Spot>
          ) : (
            <div key={at}>{line}</div>
          )
        })}
      </Card>
    </>
  )
}

/** The budget the assistant wrote, each line coming up to its amount. */
export function Budget() {
  const { scene } = useStage()
  return (
    <>
      <PageTop icon={ChartPieIcon} title="Budget" note={MONTH} />
      <Label>Reste à dépenser</Label>
      <Figure className="mt-[2px] mb-[18px]">
        <Count
          value={scene.made ? DEMO_BUDGET_LEFT_CENTS : 0}
          ms={DEMO_COUNTS.spent}
          format={formatWholeEuros}
        />
      </Figure>
      {DEMO_BUDGETS.map(({ category, spentCents, limitCents }, at) => (
        <div
          key={category}
          className={cn(
            'card-surface mb-[10px] flex items-center gap-[14px] rounded-[24px] px-[16px] py-[12px] transition-opacity duration-300 group-data-tight/demo:mb-[8px] group-data-tight/demo:py-[9px]',
            !scene.made && 'opacity-50',
          )}
          style={inColor(DEMO_CATEGORIES[category].color)}
        >
          <CategoryDisc of={category} />
          <div className="min-w-0 flex-1">
            <p className="mb-[7px] flex justify-between font-semibold">
              {DEMO_CATEGORIES[category].name}
              <span className="text-muted-foreground tabular-nums">
                {scene.made ? formatWholeEuros(limitCents) : '…'}
              </span>
            </p>
            <div className="h-[30px] overflow-hidden rounded-[10px] bg-[color-mix(in_srgb,var(--c)_20%,var(--card))]">
              <div
                className="flex h-full items-center overflow-hidden rounded-[10px] bg-(--c) pl-[12px] text-[16px] font-semibold whitespace-nowrap text-white transition-[width] duration-700 ease-out motion-reduce:transition-none"
                style={{
                  width: scene.made
                    ? `${(spentCents / limitCents) * 100}%`
                    : '0%',
                  paddingLeft: scene.made ? undefined : 0,
                  transitionDelay: `${at * 120}ms`,
                }}
              >
                {formatWholeEuros(spentCents)}
              </div>
            </div>
          </div>
        </div>
      ))}
    </>
  )
}
