/* Mockups of #1250 (A, B, C), removed by the commit that builds the choice. */
import { Button, cn } from '@capi/ui'
import { SectionTitle } from '#/components/shared'
import { CalendarRangeIcon, ChevronRightIcon, PiggyBankIcon } from 'lucide-react'
import { useState } from 'react'
import { PageHeader, PageTile } from '#/components/app-shell'
import { VividCard } from '#/components/shared/VividCard'
import { formatWholeEuros } from '#/lib/money'
import { SubscriptionMark } from './SubscriptionMark'

const M = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const LONG = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
const ITEMS = [
  { m: 0, d: 12, name: 'Assurance habitation', cents: 18600, icon: 'icon:house', fixed: true },
  { m: 2, d: 18, name: 'Strava', cents: 6000, icon: null, fixed: false },
  { m: 2, d: 27, name: 'Eau de Paris', cents: 8400, icon: 'icon:droplets', fixed: true },
  { m: 3, d: 14, name: 'Nom de domaine', cents: 1400, icon: 'icon:globe', fixed: false },
  { m: 5, d: 27, name: 'Eau de Paris', cents: 8400, icon: 'icon:droplets', fixed: true },
  { m: 6, d: 2, name: 'Carte Avantage', cents: 4900, icon: 'icon:train-front', fixed: true },
  { m: 8, d: 10, name: 'Licence escalade', cents: 14500, icon: 'icon:dumbbell', fixed: true },
  { m: 8, d: 27, name: 'Eau de Paris', cents: 8400, icon: 'icon:droplets', fixed: true },
  { m: 10, d: 9, name: 'GMF Auto', cents: 42000, icon: 'icon:car', fixed: true },
  { m: 11, d: 27, name: 'Eau de Paris', cents: 8400, icon: 'icon:droplets', fixed: true },
  { m: 11, d: 28, name: 'Securix Antivirus', cents: 5999, icon: null, fixed: false },
]
type Item = (typeof ITEMS)[number]
const MONTHS = M.map((_, m) => {
  const items = ITEMS.filter((i) => i.m === m)
  return { m, items, cents: items.reduce((s, i) => s + i.cents, 0) }
})
const TOTAL = ITEMS.reduce((s, i) => s + i.cents, 0)
const MAX = Math.max(...MONTHS.map((m) => m.cents))
const AVG = Math.ceil(TOTAL / 1200) * 100
const colorOf = (i: Item) => (i.fixed ? 'var(--chart-1)' : 'var(--chart-7)')
const e = formatWholeEuros

function Head() {
  return (
    <PageHeader
      title="L’année qui vient"
      back={{ to: '/subscriptions', label: 'Abonnements' } as never}
      leading={<PageTile icon={<CalendarRangeIcon />} back />}
    />
  )
}
function Figure({ value, children }: { value: string; children: React.ReactNode }) {
  return (
    <section className="px-1">
      <span className="font-figure block text-[2.545rem] leading-none">{value}</span>
      <span className="text-muted-foreground mt-1.5 block text-sm">{children}</span>
    </section>
  )
}
function Save() {
  return (
    <section className="card-surface rounded-card flex items-center gap-3 p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full text-white max-[359px]:hidden [&_svg]:size-5" style={{ background: 'var(--chart-savings)' }}>
        <PiggyBankIcon />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold whitespace-nowrap tabular-nums">{e(AVG)}</span>
        <span className="text-muted-foreground block text-xs whitespace-nowrap">par mois</span>
      </span>
      <Button className="max-[359px]:text-xs">Mettre de côté</Button>
    </section>
  )
}
function ItemCard({ i }: { i: Item }) {
  return (
    <li className="card-surface flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2 max-[359px]:gap-2 max-[359px]:px-2.5">
      <SubscriptionMark name={i.name} icon={i.icon} color={colorOf(i)} size="lg" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{i.name}</span>
        <span className="text-muted-foreground block text-xs">{i.d} {M[i.m]}</span>
      </span>
      <span className="font-bold whitespace-nowrap tabular-nums">{e(i.cents)}</span>
      <ChevronRightIcon className="text-muted-foreground size-4 shrink-0 max-[359px]:hidden" />
    </li>
  )
}

function A() {
  const [sel, setSel] = useState(8)
  return (
    <>
      <Figure value={e(TOTAL)}>à payer en 2027</Figure>
      <ol className="grid grid-cols-3 gap-2 min-[380px]:grid-cols-4">
        {MONTHS.map(({ m, cents }) => {
          const share = cents / MAX
          const strong = share > 0.45
          return (
            <li key={m}>
              <button
                type="button"
                onClick={() => setSel(m)}
                className={cn('flex h-[3.6rem] w-full flex-col justify-between rounded-2xl px-2.5 py-2 text-left shadow-[var(--glass-shadow-sm)]', !cents && 'bg-card opacity-60', sel === m && 'ring-foreground ring-2')}
                style={cents ? { backgroundColor: `color-mix(in oklab, var(--chart-expense) ${Math.round(12 + share * 80)}%, var(--card))` } : undefined}
              >
                <span className={cn('text-xs capitalize', strong ? 'text-foreground' : 'text-muted-foreground')}>{M[m].replace('.', '')}</span>
                <span className="text-[0.75rem] leading-none font-bold whitespace-nowrap tabular-nums">{cents ? e(cents) : '—'}</span>
              </button>
            </li>
          )
        })}
      </ol>
      <section className="space-y-3">
        <SectionTitle title={LONG[sel]} />
        <ul className="space-y-2">{MONTHS[sel].items.map((i) => <ItemCard key={i.name} i={i} />)}</ul>
      </section>
      <Save />
    </>
  )
}

function B() {
  const [sel, setSel] = useState<number>(10)
  const H = 170
  return (
    <>
      <Figure value={e(TOTAL)}>à payer en 2027</Figure>
      <section>
        <div className="relative flex items-end gap-1" style={{ height: H + 30 }}>
          {MONTHS.map(({ m, cents }) => (
            <button type="button" key={m} onClick={() => setSel(m)} aria-label={LONG[m]} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
              {sel === m && <span className="mb-1 text-xs font-bold whitespace-nowrap tabular-nums">{e(cents)}</span>}
              <span
                className="block w-full rounded-lg"
                style={{ height: cents ? Math.max(10, (cents / MAX) * H) : 5, background: cents ? `linear-gradient(to top, color-mix(in oklab, var(--chart-expense) ${sel === m ? '100%' : '55%'}, var(--card)), color-mix(in oklab, var(--chart-expense) ${sel === m ? '80%' : '38%'}, var(--card)))` : 'var(--muted)' }}
              />
            </button>
          ))}
          <span className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed" style={{ bottom: ((AVG / MAX) * H), borderColor: 'var(--chart-savings)' }} />
        </div>
        <div className="mt-1.5 flex gap-1">
          {M.map((n, m) => <span key={m} className={cn('flex-1 text-center text-xs uppercase', sel === m ? 'font-bold' : 'text-muted-foreground')}>{n[0]}</span>)}
        </div>
        <p className="mt-3 flex items-center gap-2 text-sm whitespace-nowrap max-[359px]:text-xs">
          <span className="w-6 shrink-0 border-t-2 border-dashed" style={{ borderColor: 'var(--chart-savings)' }} />
          <b className="tabular-nums">{e(AVG)}</b><span className="text-muted-foreground">par mois en moyenne</span>
        </p>
      </section>
      <section className="space-y-3">
        <SectionTitle title={LONG[sel]} />
        <ul className="space-y-2">{MONTHS[sel].items.map((i) => <ItemCard key={i.name + i.m} i={i} />)}</ul>
      </section>
      <Save />
    </>
  )
}

function C() {
  return (
    <>
      <Figure value={e(AVG)}>par mois · {e(TOTAL)} en 2027</Figure>
      <Button size="lg" iconStart={<PiggyBankIcon />} className="w-full">Mettre de côté</Button>
      <ol className="space-y-2">
        {MONTHS.filter((x) => x.cents).map(({ m, items, cents }) => (
          <li key={m}>
            <VividCard value={cents / MAX} color="var(--chart-expense)" label={LONG[m]} className="overflow-hidden">
              <div className="relative space-y-2 px-3 py-3">
                <p className="flex justify-between gap-3 font-bold">
                  <span>{LONG[m]}</span>
                  <span className="whitespace-nowrap tabular-nums">{e(cents)}</span>
                </p>
                <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {items.map((i) => (
                    <li key={i.name} className="flex min-w-0 items-center gap-2">
                      <SubscriptionMark name={i.name} icon={i.icon} color={colorOf(i)} size="sm" />
                      <span className="truncate text-sm">{i.name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </VividCard>
          </li>
        ))}
      </ol>
    </>
  )
}

export function YearEntry() {
  return (
    <a href="#annee" className="card-surface rounded-card flex min-h-16 items-center gap-3 p-3">
      <span className="grid size-9 shrink-0 max-[359px]:hidden place-items-center rounded-full text-white [&_svg]:size-5" style={{ background: 'var(--chart-expense)' }}><CalendarRangeIcon /></span>
      <span className="min-w-0 flex-1 space-y-2">
        <span className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-medium whitespace-nowrap max-[359px]:text-xs">L’année qui vient</span>
          <span className="font-bold whitespace-nowrap tabular-nums max-[359px]:text-sm">{e(TOTAL)}</span>
        </span>
        <span className="flex h-6 items-end gap-1">
          {MONTHS.map(({ m, cents }) => <span key={m} className="flex-1 rounded-sm" style={{ height: cents ? `${Math.max(18, (cents / MAX) * 100)}%` : 3, background: cents ? 'var(--chart-expense)' : 'var(--muted)' }} />)}
        </span>
      </span>
      <ChevronRightIcon className="text-muted-foreground size-4 shrink-0" />
    </a>
  )
}

export function YearProto({ v }: { v: string }) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Head />
      {v === 'A' ? <A /> : v === 'B' ? <B /> : <C />}
    </div>
  )
}
