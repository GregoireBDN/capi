import { TESTER_SIGN_UP } from '@capi/shared/privacy'
import type { TesterSeen } from '@capi/shared/privacy'
import { Button } from '@capi/ui'
import {
  ClockIcon,
  FlagIcon,
  LockIcon,
  PointerIcon,
  TriangleAlertIcon,
  UserIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const SEEN_ICONS: Record<TesterSeen, LucideIcon> = {
  name: UserIcon,
  step: FlagIcon,
  time: ClockIcon,
  blocked: TriangleAlertIcon,
}

/**
 * What a tester is told before the account exists (#1523), on a screen of its
 * own in the welcome's blue (the owner, 2026-12-29: the look of « Ce que je
 * vois », all of what is counted): why, what the person who invites looks at,
 * what stays the tester's, then « D'accord » opens the account. One column on
 * a phone, two on a computer.
 */
export function TesterStep({
  name,
  invitedBy,
  onNext,
}: {
  name: string
  invitedBy: string | null
  onNext: () => void
}) {
  return (
    <main className="welcome relative isolate flex flex-1 flex-col">
      <div aria-hidden className="welcome-backdrop" data-blue="" />
      <div className="welcome-blue welcome-rise mx-auto grid w-full max-w-sm flex-1 grid-rows-[auto_1fr_auto] gap-y-3 px-4 pt-5 pb-4 [@media(max-height:700px)]:gap-y-1.5 [@media(max-height:700px)]:pt-2 [@media(max-height:700px)]:pb-2 max-[359px]:gap-y-2 max-[359px]:px-3 max-[359px]:pt-2 max-[359px]:pb-2 sm:max-w-md sm:pt-10 lg:max-w-none lg:grid-cols-[minmax(0,22rem)_minmax(0,22rem)] lg:grid-rows-[1fr_auto_auto_1fr] lg:justify-center lg:gap-x-24 lg:gap-y-7">
        <header className="text-center lg:row-start-2 lg:self-end lg:text-left">
          <h1 className="font-heading text-[1.7rem] leading-tight font-bold tracking-tight lg:text-5xl">
            {TESTER_SIGN_UP.title}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm text-balance max-[359px]:text-xs sm:text-base lg:mt-3 lg:text-xl">
            {TESTER_SIGN_UP.why}
          </p>
          {invitedBy && (
            <p className="text-sm font-semibold max-[359px]:text-xs sm:text-base lg:mt-1 lg:text-xl">
              {invitedBy}
            </p>
          )}
        </header>
        <div className="flex flex-col justify-center gap-2 pt-6 sm:gap-2.5 sm:pt-8 lg:col-start-2 lg:row-span-4 lg:row-start-1">
          <Seen name={name} />
          <section className="bg-glass-fill rounded-sheet flex items-center gap-2.5 px-3 py-2 sm:gap-3 sm:px-3.5 sm:py-3">
            <span
              aria-hidden
              className="bg-primary text-primary-foreground grid size-8 shrink-0 sm:size-9 place-items-center rounded-full"
            >
              <LockIcon className="size-[1.1rem]" />
            </span>
            <div className="min-w-0 leading-snug">
              <h2 className="text-sm font-semibold max-[359px]:text-xs sm:text-base">
                {TESTER_SIGN_UP.own.label}
              </h2>
              <p className="text-muted-foreground text-xs sm:text-sm">
                {TESTER_SIGN_UP.own.note}
              </p>
            </div>
          </section>
        </div>
        <div className="space-y-1.5 text-center lg:row-start-3 lg:self-start lg:text-left">
          <Button type="button" size="xl" fullWidth onClick={onNext}>
            {TESTER_SIGN_UP.go}
          </Button>
          <p className="text-muted-foreground text-xs text-balance sm:text-sm">
            {TESTER_SIGN_UP.refuse}
          </p>
        </div>
      </div>
    </main>
  )
}

/** The white card under the friend's own initial: everything counted. */
function Seen({ name }: { name: string }) {
  return (
    <section className="card-surface rounded-sheet relative px-2.5 pt-8 pb-2.5 max-[359px]:px-2 sm:px-3 sm:pt-11 sm:pb-3">
      <span
        aria-hidden
        className="bg-primary text-primary-foreground absolute -top-6 left-1/2 grid size-12 sm:-top-8 sm:size-16 -translate-x-1/2 place-items-center rounded-full text-2xl font-bold sm:text-3xl shadow-[0_0_0_5px_color-mix(in_oklab,var(--w-on)_24%,var(--w-blue))]"
      >
        {name.trim().charAt(0).toUpperCase()}
      </span>
      <h2 className="text-center font-bold tracking-tight sm:text-lg">
        {TESTER_SIGN_UP.seenTitle}
      </h2>
      <ul className="mt-1.5 grid grid-cols-[1fr_1.12fr] gap-1.5 sm:mt-2.5 sm:gap-2">
        {TESTER_SIGN_UP.seen.map(({ key, label }) => (
          <Told key={key} icon={SEEN_ICONS[key]} label={label} />
        ))}
        <Told icon={PointerIcon} {...TESTER_SIGN_UP.used} />
      </ul>
    </section>
  )
}

/** One thing counted; with a `note`, the whole width. */
function Told({
  icon: Icon,
  label,
  note,
}: {
  icon: LucideIcon
  label: string
  note?: string
}) {
  return (
    <li className="bg-primary/8 rounded-control flex min-h-9 items-center gap-1.5 px-2 py-1.5 text-xs leading-snug font-semibold whitespace-nowrap has-[p]:col-span-2 max-[359px]:gap-1 max-[359px]:px-1 max-[359px]:text-[0.66rem] sm:min-h-11 sm:gap-2 sm:px-2.5 sm:py-2 sm:text-sm">
      <Icon
        aria-hidden
        className="text-primary size-4 shrink-0 max-[359px]:size-3.5 sm:size-[1.1rem]"
      />
      <div className="min-w-0">
        {label}
        {note && <p className="text-muted-foreground font-normal">{note}</p>}
      </div>
    </li>
  )
}
