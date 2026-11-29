import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, userEvent, within } from 'storybook/test'

import { PeriodBar, PeriodBarLabel, PeriodBarStatus } from './period-bar'
import type { PeriodBarStatusProps } from './period-bar'

/* Synthetic months, formatted like the app's month navigator. */
const LONG = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const SHORT = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const date = (index: number) => new Date(Date.UTC(2026, index, 1))
const long = (index: number) => {
  const text = LONG.format(date(index))
  return text.charAt(0).toUpperCase() + text.slice(1)
}
const short = (index: number) => SHORT.format(date(index))

function MonthBar({ initial = 10 }: { initial?: number }) {
  const [month, setMonth] = useState(initial)
  return (
    <PeriodBar
      aria-label="Mois"
      previous={{
        label: 'Mois précédent',
        disabled: month === 0,
        onClick: () => setMonth(month - 1),
      }}
      next={{
        label: 'Mois suivant',
        disabled: month === 11,
        onClick: () => setMonth(month + 1),
      }}
    >
      <PeriodBarLabel
        aria-label={`${long(month)}, choisir un mois`}
        text={long(month)}
        shortText={short(month)}
      />
    </PeriodBar>
  )
}

/** A frame of a given width, the bar's container, in the header's colours. */
function Frame({ width, label }: { width: number; label: string }) {
  return (
    <figure className="space-y-1.5">
      <figcaption className="text-muted-foreground text-xs">{label}</figcaption>
      <div
        data-frame={width}
        className="@container flex h-12 items-center border-y bg-glass-chrome px-2"
        style={{ width }}
      >
        <MonthBar />
      </div>
    </figure>
  )
}

const meta = {
  title: 'Navigation/PeriodBar',
  component: PeriodBar,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The month of a month page, part of the app’s frame (#401, then #505, the owner’s « barre d’outils + état »): ‹ · 📅 period ⌄ · ›, round arrows on the glass fill, the period a raised white button ready for `PopoverTrigger asChild` (its short text under 300px of container). A `PeriodBarStatus` between the period and › says how far its data goes (the app shows it on a computer only). The app lays it on a white toolbar at the top of the page’s column.',
      },
    },
  },
} satisfies Meta<typeof PeriodBar>

export default meta
type Story = StoryObj<typeof meta>

const noop = () => undefined

export const Default: Story = {
  args: {
    previous: { label: 'Mois précédent', onClick: noop },
    next: { label: 'Mois suivant', onClick: noop },
    children: null,
  },
  render: () => (
    <div className="@container w-[390px] bg-glass-chrome px-2">
      <MonthBar />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      canvas.getByRole('button', { name: 'Novembre 2026, choisir un mois' }),
    ).toBeInTheDocument()
    await userEvent.click(canvas.getByRole('button', { name: 'Mois suivant' }))
    await expect(
      canvas.getByRole('button', { name: 'Décembre 2026, choisir un mois' }),
    ).toBeInTheDocument()
    // The latest month: no further.
    await expect(
      canvas.getByRole('button', { name: 'Mois suivant' }),
    ).toBeDisabled()
  },
}

/** Phones and the computer's header: the arrows stay at the edges. */
export const Widths: Story = {
  args: Default.args,
  render: () => (
    <div className="space-y-4">
      <Frame width={320} label="320px (phone)" />
      <Frame width={390} label="390px (phone)" />
      <Frame width={280} label="280px: short label" />
      <Frame width={880} label="Computer: the page column beside the sidebar" />
    </div>
  ),
}

const STATES: { label: string; status: PeriodBarStatusProps }[] = [
  {
    label: 'Partial',
    status: {
      tone: 'partial',
      text: 'Données jusqu’au 16 nov. · comparées au 1–16 oct.',
      shortText: 'Jusqu’au 16 nov.',
      progress: 16 / 30,
    },
  },
  { label: 'Complete', status: { tone: 'complete', text: 'Mois complet' } },
  { label: 'Closed', status: { tone: 'closed', text: 'le 3 oct.' } },
  {
    label: 'Empty',
    status: {
      tone: 'empty',
      text: 'Aucune donnée importée',
      shortText: 'Aucune donnée',
    },
  },
]

/** On a computer: the month's state between the period and › (#505). */
export const WithStatus: Story = {
  args: Default.args,
  render: () => (
    <div className="w-[880px] space-y-4">
      {STATES.map(({ label, status }) => (
        <figure key={label} className="space-y-1.5">
          <figcaption className="text-muted-foreground text-xs">
            {label}
          </figcaption>
          <div className="bg-card @container rounded-full p-[4px] shadow-[var(--glass-edge),var(--glass-shadow-md)]">
            <PeriodBar
              aria-label="Mois"
              previous={{ label: 'Mois précédent', onClick: noop }}
              next={{
                label: 'Mois suivant',
                onClick: noop,
                disabled: status.tone === 'partial',
              }}
            >
              <PeriodBarLabel text="Novembre 2026" className="flex-none" />
              <PeriodBarStatus {...status} />
            </PeriodBar>
          </div>
        </figure>
      ))}
    </div>
  ),
}

const MONTHS = Array.from({ length: 12 }, (_, index) => index)
/** Every month of the year, long and short: the room the period keeps (#591). */
const RESERVE = MONTHS.map(long)
const RESERVE_SHORT = MONTHS.map((index) => {
  const text = short(index)
  return text.charAt(0).toUpperCase() + text.slice(1)
})

/**
 * Every month one under the other (#591): the period keeps the room of the
 * widest name, so the arrows, the period and the state never move or resize
 * when the month changes, on a phone or a computer.
 */
export const StableWidth: Story = {
  args: Default.args,
  render: () => (
    <div className="space-y-6">
      {[
        { width: 880, status: true, label: 'Computer, with the state' },
        { width: 390, status: false, label: '390px (phone)' },
        { width: 320, status: false, label: '320px (phone)' },
      ].map(({ width, status, label }) => (
        <figure key={width} className="space-y-1.5">
          <figcaption className="text-muted-foreground text-xs">
            {label}
          </figcaption>
          <div className="space-y-1" style={{ width }}>
            {MONTHS.map((index) => (
              <div
                key={index}
                data-month={index}
                className="@container bg-glass-chrome px-2 py-1"
              >
                <PeriodBar
                  aria-label="Mois"
                  previous={{ label: 'Mois précédent', onClick: noop }}
                  next={{ label: 'Mois suivant', onClick: noop }}
                >
                  <PeriodBarLabel
                    text={long(index)}
                    shortText={RESERVE_SHORT[index]}
                    reserve={RESERVE}
                    shortReserve={RESERVE_SHORT}
                    className={status ? 'flex-none' : undefined}
                  />
                  {status && (
                    <PeriodBarStatus
                      tone={index === 10 ? 'partial' : 'complete'}
                      text={
                        index === 10
                          ? 'Données jusqu’au 16 nov. · comparées au 1–16 oct.'
                          : 'Mois complet'
                      }
                      shortText={index === 10 ? 'Jusqu’au 16 nov.' : undefined}
                      progress={16 / 30}
                    />
                  )}
                </PeriodBar>
              </div>
            ))}
          </div>
        </figure>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    // Every period of a column is as wide, and starts at the same place.
    for (const frame of canvasElement.querySelectorAll('figure')) {
      const labels = [
        ...frame.querySelectorAll('[data-slot="period-bar-label"]'),
      ].map((label) => label.getBoundingClientRect())
      for (const rect of labels) {
        await expect(Math.round(rect.width)).toBe(Math.round(labels[0].width))
        await expect(Math.round(rect.left)).toBe(Math.round(labels[0].left))
      }
    }
    // Each bar fits its frame, 320px included.
    for (const bar of canvasElement.querySelectorAll('[data-month]')) {
      await expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth)
    }
  },
}
