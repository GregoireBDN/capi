import type { Meta, StoryObj } from '@storybook/react-vite'
import { cn } from '@capi/ui'
import { CheckIcon, ChevronRightIcon, MinusIcon, PlusIcon } from 'lucide-react'
import * as React from 'react'

/**
 * Prototypes for #909 (a delay in days) and #910 (« Budget presque
 * atteint »'s threshold in %), written only to choose (#351): the PR that
 * builds the choice deletes this file.
 */
const meta = {
  title: 'Prototypes/Seuils des alertes',
  parameters: { layout: 'fullscreen' },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

function Frame({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="bg-background min-h-screen p-3">
      <div className="bg-card rounded-card shadow-lg">
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <h2 className="text-base font-semibold">{title}</h2>
          <span className="bg-muted grid size-10 place-items-center rounded-full text-sm">
            ✕
          </span>
        </div>
        <div className="flex flex-col gap-5 px-4 pt-2 pb-6">{children}</div>
      </div>
    </div>
  )
}

function Label({
  children,
  figure,
}: {
  children: string
  figure?: React.ReactNode
}) {
  return (
    <div className="mx-1 mb-2 flex items-end justify-between gap-3">
      <h3 className="text-muted-foreground text-xs font-semibold">
        {children}
      </h3>
      {figure}
    </div>
  )
}

function Figure({ value, unit }: { value: string; unit: string }) {
  return (
    <span className="text-foreground text-2xl leading-none font-semibold tabular-nums">
      {value}
      <span className="text-muted-foreground ml-1 text-base font-medium">
        {unit}
      </span>
    </span>
  )
}

/** A slider drawn with plain pointer events (the prototype cannot reach radix). */
function useDrag(
  min: number,
  max: number,
  step: number,
  value: number,
  set: (v: number) => void,
) {
  const ref = React.useRef<HTMLDivElement>(null)
  const move = (clientX: number) => {
    const box = ref.current?.getBoundingClientRect()
    if (!box) return
    const ratio = Math.min(1, Math.max(0, (clientX - box.left) / box.width))
    set(Math.round((min + ratio * (max - min)) / step) * step)
  }
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
      move(e.clientX)
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (e.buttons) move(e.clientX)
    },
  }
  const pct = ((value - min) / (max - min)) * 100
  return { ref, handlers, pct }
}

/** A · Curseur: thin hollow track, big white knob, the figure above. */
function ThinSlider({
  min,
  max,
  step,
  value,
  onChange,
  marks,
  label,
}: {
  min: number
  max: number
  step: number
  value: number
  onChange: (v: number) => void
  marks: { at: number; text: string }[]
  label: string
}) {
  const { ref, handlers, pct } = useDrag(min, max, step, value, onChange)
  return (
    <div className="px-3">
      <div
        ref={ref}
        {...handlers}
        role="slider"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        tabIndex={0}
        className="relative flex h-11 touch-none items-center"
      >
        <div className="glass-bar h-2 w-full rounded-full">
          <div
            className="bg-primary h-full rounded-full"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span
          className="absolute size-7 -translate-x-1/2 rounded-full bg-white shadow-[0_1px_4px_rgb(15_23_42/35%),0_0_0_0.5px_rgb(15_23_42/8%)]"
          style={{ left: `${pct}%` }}
        />
      </div>
      <div className="text-muted-foreground relative h-4 text-xs">
        {marks.map((m) => (
          <span
            key={m.at}
            className={cn(
              'absolute whitespace-nowrap',
              m.at === min ? '-left-3' : m.at === max ? '-right-3' : '-translate-x-1/2',
            )}
            style={
              m.at === min || m.at === max
                ? undefined
                : { left: `${((m.at - min) / (max - min)) * 100}%` }
            }
          >
            {m.text}
          </span>
        ))}
      </div>
    </div>
  )
}

/** B · Jauge: the budget pill itself, filled up to the threshold. */
function Gauge({
  min,
  max,
  step,
  value,
  onChange,
  text,
  fill,
  label,
}: {
  min: number
  max: number
  step: number
  value: number
  onChange: (v: number) => void
  text: string
  fill: string
  label: string
}) {
  // The pill shows the whole 0→max, the knob only moves within min→max.
  const { ref, handlers } = useDrag(0, max, step, value, (v) =>
    onChange(Math.max(min, v)),
  )
  const pct = (value / max) * 100
  return (
    <div
      ref={ref}
      {...handlers}
      role="slider"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      tabIndex={0}
      className="glass-bar relative h-14 touch-none rounded-full p-1"
    >
      <div
        className="glass-pill relative flex h-full items-center justify-end rounded-full pr-1.5"
        style={
          {
            width: `max(2.75rem, ${pct}%)`,
            '--fill': fill,
          } as React.CSSProperties
        }
      >
        <span className="h-7 w-1.5 rounded-full bg-white shadow-[0_1px_3px_rgb(15_23_42/35%)]" />
      </div>
      {/* Inside the pill when it is wide enough, else just after it. */}
      <span
        className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-base font-semibold whitespace-nowrap tabular-nums"
        style={{ left: pct >= 45 ? '1.25rem' : `calc(${pct}% + 0.75rem)` }}
      >
        {text}
      </span>
    </div>
  )
}

/** C · − / +: two round keys, the figure between them. */
function Stepper({
  values,
  value,
  onChange,
  show,
  label,
}: {
  values: readonly number[]
  value: number
  onChange: (v: number) => void
  show: (v: number) => React.ReactNode
  label: string
}) {
  const i = values.indexOf(value)
  const key =
    'glass-key grid size-11 place-items-center rounded-full disabled:opacity-40'
  return (
    <div className="glass-bar flex items-center justify-between rounded-full p-1.5">
      <button
        type="button"
        aria-label={`${label} : moins`}
        className={key}
        disabled={i <= 0}
        onClick={() => onChange(values[i - 1]!)}
      >
        <MinusIcon className="size-5" />
      </button>
      <span aria-live="polite">{show(value)}</span>
      <button
        type="button"
        aria-label={`${label} : plus`}
        className={key}
        disabled={i >= values.length - 1}
        onClick={() => onChange(values[i + 1]!)}
      >
        <PlusIcon className="size-5" />
      </button>
    </div>
  )
}

/** D · Comme le Réveil: one row with the value, a list with a check. */
function ChoiceRow({
  label,
  options,
  value,
  onChange,
  open: openAtFirst = false,
}: {
  label: string
  options: { value: number; text: string }[]
  value: number
  onChange: (v: number) => void
  open?: boolean
}) {
  const [open, setOpen] = React.useState(openAtFirst)
  const current = options.find((o) => o.value === value)
  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="glass-card rounded-card flex min-h-11 items-center gap-3 py-2 pr-3 pl-4 text-left"
      >
        <span className="min-w-0 flex-1 text-sm">{label}</span>
        <span className="text-muted-foreground text-sm">{current?.text}</span>
        <ChevronRightIcon
          className={cn(
            'text-muted-foreground size-4 transition-transform',
            open && 'rotate-90',
          )}
        />
      </button>
      {open && (
        <div className="glass-card rounded-card py-1">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => onChange(o.value)}
              className="flex min-h-11 w-full items-center px-4 text-left text-sm"
            >
              <span className="flex-1">{o.text}</span>
              {o.value === value && <CheckIcon className="text-primary size-5" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const STALE = [7, 14, 21, 30, 60] as const
const STALE_WORDS: Record<number, string> = {
  7: '1 semaine',
  10: '10 jours',
  14: '2 semaines',
  21: '3 semaines',
  30: '1 mois',
  45: '45 jours',
  60: '2 mois',
}
const PERCENTS = [50, 60, 70, 75, 80, 85, 90, 95] as const
const AMBER = 'var(--chart-4)'

/* ---- #909 · délai en jours (« Relevé à importer ») ---- */

export const DelaiA: Story = {
  name: '909 · A · Curseur',
  render: function Render() {
    const [days, setDays] = React.useState(14)
    return (
      <Frame title="Relevé à importer">
        <div>
          <Label
            figure={<Figure value={String(days)} unit="jours" />}
          >
            Dernier relevé plus vieux que
          </Label>
          <ThinSlider
            label="Délai"
            min={7}
            max={60}
            step={1}
            value={days}
            onChange={setDays}
            marks={[
              { at: 7, text: '1 sem.' },
              { at: 30, text: '1 mois' },
              { at: 60, text: '2 mois' },
            ]}
          />
        </div>
      </Frame>
    )
  },
}

export const DelaiB: Story = {
  name: '909 · B · Jauge',
  render: function Render() {
    const [days, setDays] = React.useState(14)
    return (
      <Frame title="Relevé à importer">
        <div>
          <Label>Dernier relevé plus vieux que</Label>
          <Gauge
            label="Délai"
            min={7}
            max={60}
            step={1}
            value={days}
            onChange={setDays}
            text={`${days} jours`}
            fill="var(--primary)"
          />
        </div>
      </Frame>
    )
  },
}

export const DelaiC: Story = {
  name: '909 · C · Comme le Réveil',
  render: function Render() {
    const [days, setDays] = React.useState(14)
    return (
      <Frame title="Relevé à importer">
        <ChoiceRow
          label="Relevé plus vieux que"
          options={STALE.map((d) => ({ value: d, text: STALE_WORDS[d]! }))}
          value={days}
          onChange={setDays}
        />
      </Frame>
    )
  },
}

export const DelaiCOuvert: Story = {
  name: '909 · C · ouvert',
  render: function Render() {
    const [days, setDays] = React.useState(14)
    return (
      <Frame title="Relevé à importer">
        <ChoiceRow
          open
          label="Relevé plus vieux que"
          options={STALE.map((d) => ({ value: d, text: STALE_WORDS[d]! }))}
          value={days}
          onChange={setDays}
        />
      </Frame>
    )
  },
}

/* ---- #910 · seuil en % (« Budget presque atteint ») ---- */

export const SeuilA: Story = {
  name: '910 · A · Curseur',
  render: function Render() {
    const [pct, setPct] = React.useState(80)
    return (
      <Frame title="Budget presque atteint">
        <div>
          <Label figure={<Figure value={String(pct)} unit="%" />}>
            Prévenir à
          </Label>
          <ThinSlider
            label="Seuil"
            min={50}
            max={95}
            step={5}
            value={pct}
            onChange={setPct}
            marks={[
              { at: 50, text: '50' },
              { at: 70, text: '70' },
              { at: 95, text: '95' },
            ]}
          />
        </div>
      </Frame>
    )
  },
}

export const SeuilB: Story = {
  name: '910 · B · Jauge',
  render: function Render() {
    const [pct, setPct] = React.useState(80)
    return (
      <Frame title="Budget presque atteint">
        <div>
          <Label>Prévenir quand le budget est rempli à</Label>
          <Gauge
            label="Seuil"
            min={50}
            max={100}
            step={5}
            value={pct}
            onChange={(v) => setPct(Math.min(95, v))}
            text={`${pct} %`}
            fill={AMBER}
          />
        </div>
      </Frame>
    )
  },
}

export const SeuilC: Story = {
  name: '910 · C · Moins / plus',
  render: function Render() {
    const [pct, setPct] = React.useState(80)
    return (
      <Frame title="Budget presque atteint">
        <div>
          <Label>Prévenir à</Label>
          <Stepper
            label="Seuil"
            values={PERCENTS}
            value={pct}
            onChange={setPct}
            show={(v) => <Figure value={String(v)} unit="%" />}
          />
        </div>
      </Frame>
    )
  },
}

/* ---- #910 · styles de curseur plus simples (2e tour) ---- */

function SimpleSlider({
  value,
  onChange,
  track = 'h-1.5',
  color = 'bg-primary',
  bubble = false,
  notches = false,
  ends = false,
}: {
  value: number
  onChange: (v: number) => void
  track?: string
  color?: string
  bubble?: boolean
  notches?: boolean
  ends?: boolean
}) {
  const min = 50
  const max = 95
  const { ref, handlers, pct } = useDrag(min, max, 5, value, onChange)
  return (
    <div className="px-3.5">
      <div
        ref={ref}
        {...handlers}
        role="slider"
        aria-label="Seuil"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        tabIndex={0}
        className={cn(
          'relative flex touch-none items-center',
          bubble ? 'mt-9 h-11' : 'h-11',
        )}
      >
        <div className={cn('bg-muted w-full rounded-full', track)}>
          <div
            className={cn('h-full rounded-full', color)}
            style={{ width: `${pct}%` }}
          />
        </div>
        {notches &&
          Array.from({ length: (max - min) / 5 + 1 }, (_, i) => {
            const at = (i / ((max - min) / 5)) * 100
            return (
              <span
                key={i}
                className={cn(
                  'absolute size-1.5 -translate-x-1/2 rounded-full',
                  at <= pct ? 'bg-white/80' : 'bg-foreground/25',
                )}
                style={{ left: `${at}%` }}
              />
            )
          })}
        <span
          className="absolute size-7 -translate-x-1/2 rounded-full bg-white shadow-[0_1px_4px_rgb(15_23_42/35%),0_0_0_0.5px_rgb(15_23_42/8%)]"
          style={{ left: `${pct}%` }}
        />
        {bubble && (
          <span
            className="bg-foreground text-background absolute -top-8 -translate-x-1/2 rounded-full px-2.5 py-1 text-sm font-semibold whitespace-nowrap tabular-nums"
            style={{ left: `${pct}%` }}
          >
            {value} %
          </span>
        )}
      </div>
      {ends && (
        <div className="text-muted-foreground -mx-3.5 flex justify-between text-xs">
          <span>50 %</span>
          <span>95 %</span>
        </div>
      )}
    </div>
  )
}

function StyleStory({
  withFigure = true,
  ...props
}: Omit<React.ComponentProps<typeof SimpleSlider>, 'value' | 'onChange'> & {
  withFigure?: boolean
}) {
  const [pct, setPct] = React.useState(80)
  return (
    <Frame title="Budget presque atteint">
      <div>
        <Label
          figure={withFigure ? <Figure value={String(pct)} unit="%" /> : undefined}
        >
          Prévenir à
        </Label>
        <SimpleSlider value={pct} onChange={setPct} {...props} />
      </div>
    </Frame>
  )
}

export const Style1: Story = {
  name: '910 · 1 · Fin',
  render: () => <StyleStory />,
}
export const Style2: Story = {
  name: '910 · 2 · Bulle',
  render: () => <StyleStory withFigure={false} bubble />,
}
export const Style3: Story = {
  name: '910 · 3 · Épais ambre',
  render: () => <StyleStory track="h-3" color="bg-chart-4" ends />,
}
export const Style4: Story = {
  name: '910 · 4 · Crans',
  render: () => <StyleStory track="h-3" notches />,
}
