import { Button, cn, CountPill, Skeleton } from '@capi/ui'
import { figureWidth } from '@capi/shared/amounts'
import type { PanelFact } from '@capi/shared/panel-facts'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTaskPlace } from './task-place'

/** « Plus tard », in the primary colour, without a fill. */
export function LaterKey({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-primary focus-visible:ring-ring/50 mx-auto flex min-h-[48px] items-center rounded-full px-5 text-[17px] font-semibold outline-none focus-visible:ring-[3px]"
    >
      Plus tard
    </button>
  )
}

/** The main key of a task, and the pale one beside it. */
export function TaskKey({
  pale = false,
  className,
  ...props
}: React.ComponentProps<typeof Button> & { pale?: boolean }) {
  return (
    <Button
      type="button"
      className={cn(
        'min-h-[52px] min-w-0 flex-1 rounded-full text-[17px] font-semibold',
        pale &&
          'bg-primary/12 text-primary hover:bg-primary/18 active:bg-primary/22 shadow-none',
        className,
      )}
      {...props}
    />
  )
}

/** The round pale badge of a task, its icon in the primary colour. */
export function TaskDisc({
  icon: Icon,
  className,
}: {
  icon: LucideIcon
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'bg-primary/12 text-primary grid shrink-0 place-items-center rounded-full',
        className,
      )}
    >
      <Icon strokeWidth={2} />
    </span>
  )
}

const FIGURE = { phone: 62, main: 66, small: 44 } as const

/** An amount written big, smaller when its card is too narrow for it. */
function Figure({ text, size }: { text: string; size: number }) {
  return (
    <p className="@container w-full">
      <span
        className="font-figure block leading-none whitespace-nowrap"
        style={{
          fontSize: `min(${size}px, calc(94cqi / ${Math.max(figureWidth(text), 1).toFixed(3)}))`,
        }}
      >
        {text}
      </span>
    </p>
  )
}

/** What is known beside the figure, a line each. */
function Facts({ facts }: { facts: readonly PanelFact[] }) {
  if (facts.length === 0) return null
  return (
    <dl className="w-full space-y-[10px] px-1">
      {facts.map(({ label, value }) => (
        <div
          key={label}
          className="flex items-center justify-between gap-3 text-[17px] leading-tight"
        >
          <dt className="text-muted-foreground min-w-0 text-left">{label}</dt>
          <dd className="font-semibold whitespace-nowrap tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

interface TaskCardProps {
  /** The card's icon on a phone, when it is not the task's own. */
  icon?: LucideIcon
  /** What it is about: a merchant, an account. The task's name without. */
  name?: string
  /** Opens it whole: its editor, its panel. */
  onOpen?: () => void
  sub?: string
  /** An amount written, or the field it is typed in. */
  figure?: string | ReactNode
  /** On a computer, the figure of the card that leads. */
  lead?: boolean
  facts?: readonly PanelFact[]
  /** How many wait in this task. */
  count?: number
  /** With several, « Plus tard » is offered on a computer too. */
  items?: readonly { id: string }[]
  children?: ReactNode
}

/**
 * The white card of a task (#1868, the owner's « fait sur place »): on a
 * phone its round badge, its name and its figure in the middle, « Plus
 * tard » under it; on a computer the task's name on top, all of them open
 * side by side.
 */
export function TaskCard(props: TaskCardProps) {
  const { look } = useTaskPlace()
  return look === 'phone' ? <PhoneCard {...props} /> : <DeskCard {...props} />
}

function Subject({
  name,
  onOpen,
  sub,
  className,
}: Pick<TaskCardProps, 'name' | 'onOpen' | 'sub'> & { className: string }) {
  return (
    <div className="max-w-full min-w-0">
      {name && (
        <p
          className={cn(
            'leading-tight font-semibold tracking-[-0.02em] text-balance break-words',
            className,
          )}
        >
          {onOpen ? (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={onOpen}
              className="touch-hitbox focus-visible:ring-ring/50 rounded-lg outline-none hover:underline focus-visible:ring-[3px]"
            >
              {name}
            </button>
          ) : (
            name
          )}
        </p>
      )}
      {sub && (
        <p className="text-muted-foreground pt-[3px] text-[17px] leading-snug">
          {sub}
        </p>
      )}
    </div>
  )
}

function PhoneCard({
  icon,
  name,
  onOpen,
  sub,
  figure,
  facts = [],
  count = 0,
  items,
  children,
}: TaskCardProps) {
  const { task, later } = useTaskPlace()
  return (
    <>
      <section
        aria-label={task.title}
        className="card-surface rounded-card relative flex flex-col items-center gap-[12px] p-[20px] text-center"
      >
        {count > 1 && (
          <TaskCount
            count={count}
            className="absolute top-[18px] right-[18px]"
          />
        )}
        <TaskDisc
          icon={icon ?? task.icon}
          className="size-[56px] [&_svg]:size-[29px]"
        />
        <div className="-mt-[3px] max-w-full">
          <Subject
            name={name ?? task.title}
            onOpen={onOpen}
            sub={sub}
            className="text-[24px]"
          />
        </div>
        {typeof figure === 'string' ? (
          <Figure text={figure} size={FIGURE.phone} />
        ) : (
          figure
        )}
        <Facts facts={facts} />
        {children}
      </section>
      <div className="pt-[6px]">
        <LaterKey onClick={() => later(items)} />
      </div>
    </>
  )
}

function DeskCard({
  name,
  onOpen,
  sub,
  figure,
  lead = false,
  count = 0,
  items = [],
  children,
}: TaskCardProps) {
  const { later } = useTaskPlace()
  return (
    <DeskFrame count={count}>
      {(name ?? sub ?? figure) && (
        <div className="flex flex-col items-center gap-[14px] text-center">
          <Subject
            name={name}
            onOpen={onOpen}
            sub={sub}
            className={lead ? 'text-[25px]' : 'text-[21px]'}
          />
          {typeof figure === 'string' ? (
            <Figure text={figure} size={lead ? FIGURE.main : FIGURE.small} />
          ) : (
            figure
          )}
        </div>
      )}
      <div className="mt-auto">
        {children}
        {items.length > 1 && (
          <div className="-mb-[12px] pt-[4px]">
            <LaterKey onClick={() => later(items)} />
          </div>
        )}
      </div>
    </DeskFrame>
  )
}

/** A task's card on a computer: its badge, its name, how many. */
export function DeskFrame({
  count = 0,
  children,
}: {
  count?: number
  children: ReactNode
}) {
  const { task } = useTaskPlace()
  return (
    <section
      aria-label={task.title}
      className="card-surface rounded-card flex h-full flex-col gap-[16px] p-[20px]"
    >
      {/* In a narrow card, the name goes whole under its badge. */}
      <div className="flex min-h-[46px] flex-wrap items-center justify-between gap-x-[13px] gap-y-[10px] @[300px]:flex-nowrap">
        <TaskDisc
          icon={task.icon}
          className="size-[46px] [&_svg]:size-[24px]"
        />
        <h2 className="order-1 min-w-0 basis-full text-[20px] leading-tight font-semibold tracking-[-0.02em] [overflow-wrap:normal] @[300px]:order-none @[300px]:flex-1 @[300px]:basis-auto">
          {task.title}
        </h2>
        {count > 1 && <TaskCount count={count} />}
      </div>
      {children}
    </section>
  )
}

/** How many wait, pale like the badge. */
function TaskCount({
  count,
  className,
}: {
  count: number
  className?: string
}) {
  return (
    <CountPill
      value={count}
      label="à faire"
      className={cn(
        'bg-primary/12 text-primary! **:text-primary! h-[30px] min-w-[36px] px-2.5 text-[16px]',
        className,
      )}
    />
  )
}

/** The room a task takes while what it holds is read. */
export function TaskWaiting() {
  const { task } = useTaskPlace()
  return (
    <Skeleton
      className="rounded-card h-[300px] w-full"
      aria-busy="true"
      aria-label={`Chargement : ${task.title}`}
    />
  )
}
