import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  SegmentedControl,
  SegmentedControlItem,
  cn,
} from '@capi/ui'
import {
  ArrowRightIcon,
  CalendarIcon,
  ChevronLeftIcon,
  MinusIcon,
  PlusIcon,
  RepeatIcon,
  XIcon,
} from 'lucide-react'
import { useState } from 'react'

/**
 * #1027 prototypes: a monthly charge a contact pays from her own account
 * (a gym, 30 € a month, my half 15 €). Where it is entered, and how it
 * shows on her page. Deleted by the PR that builds the owner's choice (#351).
 */
const meta: Meta = {
  title: 'Prototypes/#1027 Payé par un contact chaque mois',
  parameters: { layout: 'fullscreen' },
}
export default meta

const OWED = 'text-emerald-700 dark:text-emerald-400'
const OWE = 'text-orange-700 dark:text-orange-400'
const CHIP_BASE =
  'flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium'
const CHIP = cn(CHIP_BASE, 'glass-bar')
const CHIP_ON_CLASS = cn(CHIP_BASE, 'glass-key')

function Mono({
  name,
  color,
  size = 'md',
}: {
  name: string
  color: string
  size?: 'sm' | 'md' | 'lg'
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-full leading-none font-semibold text-white',
        size === 'sm' && 'size-5 text-[0.55rem]',
        size === 'md' && 'size-7 text-xs',
        size === 'lg' && 'size-12 text-base',
      )}
      style={{ backgroundColor: color }}
    >
      {name.charAt(0)}
    </span>
  )
}

const HER = '#db2777'
const GYM = '#0891b2'

function Phone({
  title,
  back,
  children,
}: {
  title: string
  back?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="bg-background text-foreground mx-auto min-h-[844px] w-[390px] space-y-4 px-4 pt-6 pb-10">
      <header className="flex items-center gap-3">
        {back ? (
          <span className="glass-card grid size-11 place-items-center rounded-full">
            <ChevronLeftIcon className="size-5" />
          </span>
        ) : null}
        <h1 className="flex-1 text-2xl font-semibold">{title}</h1>
      </header>
      {children}
    </div>
  )
}

/** A full-screen sheet as the app shows one on the phone. */
function SheetFrame({
  title,
  children,
  action = 'Enregistrer',
}: {
  title: string
  children: React.ReactNode
  action?: string
}) {
  return (
    <div className="bg-background text-foreground mx-auto flex min-h-[844px] w-[390px] flex-col px-4 pt-6 pb-8">
      <header className="mb-6 flex items-center gap-3">
        <span className="glass-card grid size-11 place-items-center rounded-full">
          <ChevronLeftIcon className="size-5" />
        </span>
        <h2 className="flex-1 text-center text-lg font-semibold">{title}</h2>
        <span className="glass-card grid size-11 place-items-center rounded-full">
          <XIcon className="size-5" />
        </span>
      </header>
      <div className="flex-1 space-y-6">{children}</div>
      <Button size="lg" className="glass-key mt-6 w-full rounded-full">
        {action}
      </Button>
    </div>
  )
}

function Pill({
  name,
  color,
  cents,
  tone,
  badge,
  pale,
}: {
  name: string
  color: string
  cents: string
  tone: string
  badge?: React.ReactNode
  pale?: boolean
}) {
  return (
    <li className="glass-bar flex min-h-11 items-center gap-3 rounded-full py-1.5 pr-4 pl-2">
      <Mono name={name} color={color} />
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {badge}
      <span
        className={cn(
          'shrink-0 font-semibold whitespace-nowrap tabular-nums',
          tone,
          pale && 'opacity-55',
        )}
      >
        {cents}
      </span>
    </li>
  )
}

function SideTitle({
  title,
  sum,
  tone,
}: {
  title: string
  sum: string
  tone: string
}) {
  return (
    <h3 className="text-muted-foreground flex gap-3 px-1 text-sm font-medium">
      <span className="min-w-0 flex-1 truncate">{title}</span>
      <span className={cn('font-semibold tabular-nums', tone)}>{sum}</span>
    </h3>
  )
}

/** Her « Chaque mois » card once the gym is followed. */
function MonthlyCard({
  badge,
  addButton,
}: {
  badge: React.ReactNode
  addButton?: boolean
}) {
  return (
    <Card size="sm">
      <CardHeader className="flex flex-row items-center gap-x-3">
        <CardTitle className="flex-1">Chaque mois</CardTitle>
        <span className={cn('font-semibold tabular-nums', OWED)}>+5,80 €</span>
        {addButton ? (
          <span className="glass-key grid size-9 place-items-center rounded-full">
            <PlusIcon className="size-5" />
          </span>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <section className="space-y-2">
          <SideTitle title="Maëlle vous doit" sum="+20,80 €" tone={OWED} />
          <ul className="space-y-2">
            <Pill name="Fibre" color="#2563eb" cents="15 €" tone={OWED} />
            <Pill name="Streaming" color="#7c3aed" cents="5,80 €" tone={OWED} />
          </ul>
        </section>
        <section className="space-y-2">
          <SideTitle title="Vous lui devez" sum="−15 €" tone={OWE} />
          <ul className="space-y-2">
            <Pill
              name="Salle de sport"
              color={GYM}
              cents="15 €"
              tone={OWE}
              badge={badge}
            />
          </ul>
        </section>
      </CardContent>
    </Card>
  )
}

/** Her avatar small, « she pays it »: the badge of a charge she pays. */
const HerBadge = (
  <span className="flex shrink-0 items-center gap-1">
    <Mono name="Maëlle" color={HER} size="sm" />
  </span>
)

/** The day it is written, pale until it comes. */
const DayBadge = (
  <span className="text-muted-foreground flex shrink-0 items-center gap-1 text-xs tabular-nums">
    <CalendarIcon className="size-3.5" />5
  </span>
)

function Amount({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: string
}) {
  return (
    <div className="glass-card flex items-center gap-3 rounded-full px-5 py-3">
      <span className="text-muted-foreground flex-1 text-sm">{label}</span>
      <span className={cn('text-xl font-semibold tabular-nums', tone)}>
        {value}
      </span>
    </div>
  )
}

function DayStrip() {
  return (
    <div className="glass-card flex items-center gap-3 rounded-full py-1.5 pr-1.5 pl-5">
      <CalendarIcon className="text-muted-foreground size-5" />
      <span className="flex-1">Le 5 du mois</span>
      <span className="glass-bar grid size-11 place-items-center rounded-full">
        <MinusIcon className="size-4" />
      </span>
      <span className="glass-bar grid size-11 place-items-center rounded-full">
        <PlusIcon className="size-4" />
      </span>
    </div>
  )
}

/* ---------------------------------------------------------------- A ---- */

function AEntry() {
  const [when, setWhen] = useState<'once' | 'monthly'>('monthly')
  return (
    <SheetFrame title="Ma part">
      <div className="flex items-center justify-center gap-3">
        <Mono name="Maëlle" color={HER} size="lg" />
        <ArrowRightIcon className={cn('size-6', OWE)} />
        <span className="glass-card grid size-12 place-items-center rounded-full font-semibold">
          Moi
        </span>
      </div>
      <Amount label="Salle de sport" value="30 €" />
      <div className="grid grid-cols-3 gap-2">
        <span className={CHIP_ON_CLASS}>Moitié</span>
        <span className={CHIP}>Parts égales</span>
        <span className={CHIP}>Montant</span>
      </div>
      <SegmentedControl
        value={when}
        onValueChange={setWhen}
        fullWidth
        aria-label="Quand"
      >
        <SegmentedControlItem value="once">Une fois</SegmentedControlItem>
        <SegmentedControlItem value="monthly">
          <RepeatIcon className="size-4" /> Chaque mois
        </SegmentedControlItem>
      </SegmentedControl>
      {when === 'monthly' ? <DayStrip /> : null}
      <p className={cn('text-center text-lg font-semibold', OWE)}>
        Je dois 15 € à Maëlle
      </p>
    </SheetFrame>
  )
}

/* ---------------------------------------------------------------- B ---- */

function BEntry() {
  return (
    <SheetFrame title="Elle paie chaque mois">
      <div className="flex items-center justify-center gap-3">
        <Mono name="Maëlle" color={HER} size="lg" />
        <RepeatIcon className={cn('size-6', OWE)} />
        <span className="glass-card grid size-12 place-items-center rounded-full font-semibold">
          Moi
        </span>
      </div>
      <div className="glass-field flex min-h-12 items-center gap-3 rounded-full px-4">
        <Mono name="Salle de sport" color={GYM} />
        <span>Salle de sport</span>
      </div>
      <Amount label="Elle paie" value="30 €" />
      <div className="grid grid-cols-3 gap-2">
        <span className={CHIP_ON_CLASS}>Moitié</span>
        <span className={CHIP}>Parts égales</span>
        <span className={CHIP}>Montant</span>
      </div>
      <DayStrip />
      <p className={cn('text-center text-lg font-semibold', OWE)}>
        15 € par mois
      </p>
    </SheetFrame>
  )
}

/* ---------------------------------------------------------------- C ---- */

function CEntry() {
  return (
    <SheetFrame title="Nouvel abonnement">
      <div className="glass-field flex min-h-12 items-center gap-3 rounded-full px-4">
        <Mono name="Salle de sport" color={GYM} />
        <span>Salle de sport</span>
      </div>
      <Amount label="Chaque mois" value="30 €" />
      <section className="space-y-2">
        <h3 className="text-muted-foreground px-1 text-sm font-medium">
          Payé depuis
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <span className={CHIP}>Mon compte</span>
          <span className={CHIP_ON_CLASS}>
            <Mono name="Maëlle" color={HER} size="sm" /> Maëlle
          </span>
        </div>
      </section>
      <div className="grid grid-cols-3 gap-2">
        <span className={CHIP_ON_CLASS}>Moitié</span>
        <span className={CHIP}>Parts égales</span>
        <span className={CHIP}>Montant</span>
      </div>
      <DayStrip />
      <p className={cn('text-center text-lg font-semibold', OWE)}>
        Je lui dois 15 € par mois
      </p>
    </SheetFrame>
  )
}

function Result({
  badge,
  addButton,
}: {
  badge: React.ReactNode
  addButton?: boolean
}) {
  return (
    <Phone title="Maëlle" back>
      <MonthlyCard badge={badge} addButton={addButton} />
    </Phone>
  )
}

export const A_PayePourMoi_Saisie: StoryObj = { render: () => <AEntry /> }
export const A_PayePourMoi_Resultat: StoryObj = {
  render: () => <Result badge={DayBadge} />,
}
export const B_SaPage_Resultat: StoryObj = {
  render: () => <Result badge={DayBadge} addButton />,
}
export const B_SaPage_Saisie: StoryObj = { render: () => <BEntry /> }
export const C_Abonnements_Saisie: StoryObj = { render: () => <CEntry /> }
export const C_Abonnements_Resultat: StoryObj = {
  render: () => <Result badge={HerBadge} />,
}
