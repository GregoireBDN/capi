import { DEMO_WIDTHS } from '@capi/shared/guided-demo'
import type { DemoDevice, DemoPage, DemoTarget } from '@capi/shared/guided-demo'
import type { DemoPlay } from '@capi/shared/guided-demo-play'
import { cn } from '@capi/ui/lib/utils'
import {
  ArrowLeftRightIcon,
  ChartPieIcon,
  CheckIcon,
  FileUpIcon,
  HouseIcon,
  LandmarkIcon,
  LayoutGridIcon,
  PiggyBankIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  UsersIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import { CapiWordmark } from '#/components/brand'
import { Envelopes, Menu, Owed, Worth } from './PagesMenu'
import { Budget, Home, Operations, Sorted, Statements } from './PagesMonth'
import { Panel } from './Panels'
import { Spot } from './parts'
import { Pointer, Sheet } from './Pointer'
import { StageContext, useFit, useStage } from './use-stage'
import { Assistant } from './Talk'

const PAGES: Record<Exclude<DemoPage, 'assistant'>, () => ReactNode> = {
  statements: Statements,
  sorted: Sorted,
  home: Home,
  budget: Budget,
  envelopes: Envelopes,
  operations: Operations,
  menu: Menu,
  owed: Owed,
  worth: Worth,
}

/**
 * Capi in small, as it is, with the finger or the mouse that uses it: a
 * picture, which nothing in the page can reach. It is drawn at its real
 * width, then made as small as the case.
 */
export function Stage({
  device,
  play,
  turn,
}: {
  device: DemoDevice
  play: DemoPlay
  /** How many steps were opened so far. */
  turn: number
}) {
  const room = useRef<HTMLDivElement>(null)
  const screen = useRef<HTMLDivElement>(null)
  const fit = useFit(room, device)
  const stage = useMemo(() => ({ device, play }), [device, play])
  return (
    <div
      ref={room}
      aria-hidden
      inert
      className={cn(
        'bg-background text-foreground relative h-full overflow-hidden text-left shadow-[0_30px_50px_-24px_#061a52b3] select-none',
        device === 'phone'
          ? 'w-[min(330px,94cqw,85cqh)] max-h-[710px] rounded-[min(44px,12.5cqw,11.3cqh)] border-[7px] border-[#14161c]'
          : 'max-h-[590px] w-full max-w-[920px] rounded-[18px]',
      )}
    >
      {fit && (
        <StageContext value={stage}>
          <div
            ref={screen}
            data-tight={fit.tight || undefined}
            className="group/demo bg-background absolute top-0 left-0 origin-top-left [container-type:size] overflow-hidden text-[18px] leading-[1.3]"
            style={{
              width: DEMO_WIDTHS[device],
              height: fit.height,
              transform: `scale(${fit.scale})`,
            }}
          >
            {device === 'phone' ? <Phone /> : <Computer />}
            {/* A step opens without the panel of the one before. */}
            <Panel key={turn} />
            <Kept />
            <Pointer screen={screen} height={fit.height} />
          </div>
        </StageContext>
      )}
    </div>
  )
}

/** « C'est retenu », said from the top: over the page, not its title. */
function Kept() {
  const { device, scene } = useStage()
  return (
    <div
      className={cn(
        device === 'phone' ? 'left-1/2' : 'left-[721px]',
        'bg-foreground text-background absolute top-[14px] z-9 flex h-[48px] -translate-x-1/2 items-center gap-[10px] rounded-full pr-[18px] pl-[8px] text-[16.5px] font-semibold whitespace-nowrap transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0',
        !scene.kept && '-translate-y-[150%]',
      )}
    >
      <span className="bg-done text-done-foreground grid size-[32px] place-items-center rounded-full">
        <CheckIcon className="size-[20px]" />
      </span>
      C’est retenu
    </div>
  )
}

function Page({ of }: { of: Exclude<DemoPage, 'assistant'> }) {
  const Shown = PAGES[of]
  return (
    <div key={of} className="demo-pages">
      <Shown />
    </div>
  )
}

/** The place lit in the bar or the column: the file read is operations. */
const litFor = (page: DemoPage) => (page === 'sorted' ? 'operations' : page)

interface Place {
  page: string
  icon: LucideIcon
  label: string
  spot?: DemoTarget
}

const TABS: readonly Place[] = [
  { page: 'home', icon: HouseIcon, label: 'Accueil', spot: 'nav-home' },
  { page: 'budget', icon: ChartPieIcon, label: 'Budget' },
  { page: 'add', icon: PlusIcon, label: 'Ajouter' },
  {
    page: 'operations',
    icon: ArrowLeftRightIcon,
    label: 'Opérations',
    spot: 'nav-operations',
  },
  { page: 'menu', icon: LayoutGridIcon, label: 'Menu', spot: 'nav-menu' },
]

/** A phone: Capi's bar on top, the page, the tab bar over its end. */
function Phone() {
  const { scene } = useStage()
  const { page } = scene
  if (page === 'assistant')
    return (
      <div key="assistant" className="demo-pages h-full">
        <Assistant />
      </div>
    )
  const shown = litFor(page)
  const lit = TABS.some((tab) => tab.page === shown) ? shown : 'menu'
  const round =
    'card-surface grid size-[38px] place-items-center rounded-full [&_svg]:size-[19px]'
  return (
    <>
      <div className="flex h-[58px] items-center gap-[9px] px-[16px] pt-[9px]">
        <CapiWordmark className="mr-auto h-[31px]" />
        <span className={round}>
          <SearchIcon />
        </span>
        <span className={round}>
          <SettingsIcon />
        </span>
      </div>
      <div className="px-[20px] pt-[10px]">
        <Page key={page} of={page} />
      </div>
      <div className="bg-card/95 absolute inset-x-[14px] bottom-[13px] z-4 flex h-[54px] items-center rounded-full p-[5px] shadow-lg">
        {TABS.map(({ page: to, icon: Icon, spot }) => {
          const inside =
            to === 'add' ? (
              <span className="bg-primary text-primary-foreground grid size-[42px] place-items-center rounded-full">
                <Icon className="size-[24px]" />
              </span>
            ) : (
              <span
                className={cn(
                  'grid h-[44px] w-full place-items-center rounded-full',
                  to === lit && 'bg-primary/15 text-primary',
                )}
              >
                <Icon className="size-[24px]" />
              </span>
            )
          const look = 'grid flex-1 place-items-center'
          return spot ? (
            <Spot key={to} name={spot} className={look}>
              {inside}
            </Spot>
          ) : (
            <div key={to} className={look}>
              {inside}
            </div>
          )
        })}
      </div>
    </>
  )
}

const SIDE: readonly Place[] = [
  { ...TABS[0], label: 'Tableau de bord' },
  TABS[1],
  TABS[3],
  { page: 'envelopes', icon: PiggyBankIcon, label: 'Réserves' },
  {
    page: 'worth',
    icon: LandmarkIcon,
    label: 'Patrimoine',
    spot: 'nav-worth',
  },
  {
    page: 'owed',
    icon: UsersIcon,
    label: 'Remboursements',
    spot: 'nav-owed',
  },
  { page: 'statements', icon: FileUpIcon, label: 'Relevés' },
]

/** What the assistant makes, on Capi's page beside it. */
const MADE = { budget: 'budget', project: 'envelopes', capi: 'home' } as const

/** A computer: the column of pages, then the page on its own sheet. */
function Computer() {
  const { scene } = useStage()
  const { page } = scene
  if (page === 'assistant')
    return (
      <div className="bg-sidebar flex h-full gap-[14px] p-[14px]">
        <div className="w-[520px] overflow-hidden rounded-[18px] shadow-md">
          <Assistant />
        </div>
        <div className="bg-background flex-1 overflow-hidden rounded-[18px] px-[36px] pt-[20px] shadow-md">
          <CapiWordmark className="mb-[18px] h-[31px]" />
          <Page of={MADE[scene.chat]} />
        </div>
      </div>
    )
  const lit = litFor(page)
  return (
    <div className="bg-sidebar flex h-full">
      <div className="w-[262px] shrink-0 px-[10px] pt-[18px]">
        <CapiWordmark className="mb-[18px] ml-[10px] h-[34px]" />
        {SIDE.map(({ page: to, icon: Icon, label, spot }) => {
          const look = cn(
            'flex h-[46px] items-center gap-[13px] rounded-[13px] px-[13px] font-medium',
            to === lit && 'bg-primary/15 [&_svg]:text-primary font-semibold',
          )
          const inside = (
            <>
              <Icon className="size-[24px]" />
              {label}
            </>
          )
          return spot ? (
            <Spot key={to} name={spot} className={look}>
              {inside}
            </Spot>
          ) : (
            <div key={to} className={look}>
              {inside}
            </div>
          )
        })}
      </div>
      <div className="bg-background relative mt-[14px] flex-1 rounded-tl-[20px] shadow-[inset_2px_2px_8px_#0f172a12]">
        <div className="mx-auto max-w-[860px] px-[40px] pt-[28px]">
          <Page key={page} of={page} />
        </div>
      </div>
      {page === 'statements' && scene.file === 'waiting' && (
        <Spot name="file" className="absolute top-[46px] right-[46px] z-6">
          <Sheet />
        </Spot>
      )}
    </div>
  )
}
