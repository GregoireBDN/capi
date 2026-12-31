import { Button, IconDisc } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { CAPTURE_WORDS, stepHeard } from '@capi/shared/capture-setup'
import type { SetupGuide, SetupStep } from '@capi/shared/capture-setup'
import {
  CheckIcon,
  CopyIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { writeClipboard } from '#/lib/clipboard'
import { InstallStep, useInstall } from './InstallStep'
import { PhoneScreen, ScreenApp } from './PhoneScreen'
import { SetupGlyph } from './setup-icons'

/*
 * The steps of a way, one a screen (#1781, the owner's « Dans la page »,
 * 2026-12-30): numbered rounds linked by a line on top, the step in a white
 * card, the words to tap in Raccourcis as solid blue chips, « Retour » and
 * « Suivant » side by side. He had found the earlier pale chips and grey
 * verbs on the pale panel hard to read. The same block is a half panel on a
 * phone and sits in the page on a computer.
 */

/** A word to find and tap in Raccourcis. */
const Chip = ({ children }: { children: ReactNode }) => (
  <span className="key-primary inline-flex min-h-[32px] items-center rounded-full px-3 text-sm font-semibold">
    {children}
  </span>
)

/** Where one is: a round per step, those done ticked, a tap goes to one. */
function Stepper({
  count,
  at,
  onAt,
}: {
  count: number
  at: number
  onAt: (at: number) => void
}) {
  return (
    <ol className="flex shrink-0 items-center px-2">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className={cn('flex items-center', i > 0 && 'flex-1')}>
          {i > 0 && (
            <span
              aria-hidden
              className={cn(
                'mx-1.5 h-[4px] flex-1 rounded-full',
                i <= at ? 'bg-primary' : 'bg-primary/25',
              )}
            />
          )}
          <button
            type="button"
            aria-label={`Étape ${i + 1}`}
            aria-current={i === at ? 'step' : undefined}
            onClick={() => onAt(i)}
            className={cn(
              'touch-hitbox relative flex size-[30px] shrink-0 items-center justify-center rounded-full text-[14px] leading-none font-bold tabular-nums outline-none',
              'focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-offset-2',
              i <= at ? 'key-primary' : 'card-surface text-muted-foreground',
              i === at && 'ring-primary/30 ring-4',
            )}
          >
            {i < at ? (
              <CheckIcon
                aria-hidden
                className="size-[15px]"
                strokeWidth={3.2}
              />
            ) : (
              i + 1
            )}
          </button>
        </li>
      ))}
    </ol>
  )
}

/**
 * « Copier », on the corner of the field the sentence is written in
 * (the owner's « La phrase dans l'écran », 2026-12-30).
 */
function CopyKey({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const Icon = copied ? CheckIcon : CopyIcon
  return (
    <button
      type="button"
      onClick={() =>
        void writeClipboard(text).then(
          () => setCopied(true),
          () => undefined,
        )
      }
      className="key-primary ring-background touch-hitbox focus-visible:outline-ring relative flex h-[38px] items-center gap-[7px] rounded-full px-[15px] text-[14.5px] leading-none font-semibold ring-[3px] focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <Icon aria-hidden className="size-[15px]" strokeWidth={2.6} />
      {copied ? CAPTURE_WORDS.copied : CAPTURE_WORDS.copy}
    </button>
  )
}

/** One step: its icon, its few words, what to tap. */
function StepCard({
  step,
  heard,
  onInstall,
}: {
  step: SetupStep
  heard: string
  onInstall: () => void
}) {
  // A drawn telephone is cut by the card: it stands on its foot, or hangs
  // from its top when what to tap is at the bottom of the screen.
  const low = step.screen?.foot !== undefined
  const phone = step.screen && (
    <PhoneScreen
      screen={step.screen}
      corner={step.describe && <CopyKey text={step.describe} />}
    />
  )
  return (
    <section
      aria-label={heard}
      className={cn(
        'card-surface flex flex-[1_0_auto] flex-col items-center gap-3 overflow-hidden rounded-3xl px-4 text-center',
        !low && 'pt-5',
        (low || !step.screen) && 'pb-5',
        !step.screen && 'justify-center',
      )}
    >
      {low && phone}
      {step.screen ? (
        <ScreenApp screen={step.screen} />
      ) : (
        <IconDisc color="var(--primary)" size="xl">
          <SetupGlyph icon={step.icon} />
        </IconDisc>
      )}
      <h3 className="w-full text-lg leading-tight font-semibold text-balance">
        {step.say}
      </h3>
      <div className="flex flex-col items-center gap-2.5 empty:hidden">
        {step.does.map(({ verb, tap }) => (
          <p
            key={tap}
            className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 text-sm font-medium"
          >
            <span>{verb}</span>
            <Chip>{tap}</Chip>
          </p>
        ))}
        {step.installs && (
          <Button type="button" size="xl" onClick={onInstall}>
            {CAPTURE_WORDS.start}
          </Button>
        )}
      </div>
      {!low && phone}
    </section>
  )
}

/**
 * A way's steps: `at` is the step shown, `end` what the last step offers in
 * place of « Suivant » (« Ouvrir Raccourcis » on a phone). The first step
 * installs the shortcut right here (`InstallStep`): never a second panel,
 * and « Retour » always goes one back (the owner, 2026-12-31).
 */
export function GuideSteps({
  guide,
  at,
  onAt,
  end,
}: {
  guide: SetupGuide
  at: number
  onAt: (at: number) => void
  end?: ReactNode
}) {
  const count = guide.steps.length
  const last = at === count - 1
  const step = guide.steps[at]
  const install = useInstall()
  const installing = step.installs !== undefined && install.phase !== 'start'
  // How long and who: a choice moves on, not « Suivant ».
  const asking =
    installing && install.phase !== 'ready' && install.phase !== 'link'
  return (
    <div className="flex min-h-full flex-1 flex-col gap-4">
      <Stepper count={count} at={at} onAt={onAt} />
      {installing && step.installs ? (
        <InstallStep install={install} file={step.installs} />
      ) : (
        <StepCard
          step={step}
          heard={stepHeard(step, at, count)}
          onInstall={install.begin}
        />
      )}
      {/* Side by side, back on the left, as in the app (his ask, 2026-12-30). */}
      <div className="flex shrink-0 gap-2">
        {(at > 0 || installing) && (
          <Button
            type="button"
            variant="secondary"
            size="xl"
            className="min-w-0 flex-1 px-2 whitespace-nowrap max-[360px]:gap-0"
            iconStart={
              <ArrowLeftIcon aria-hidden className="max-[360px]:hidden" />
            }
            onClick={() => (installing ? install.back() : onAt(at - 1))}
          >
            {CAPTURE_WORDS.back}
          </Button>
        )}
        {asking ? null : last ? (
          end
        ) : (
          <Button
            type="button"
            variant={step.installs ? 'secondary' : 'primary'}
            size="xl"
            className="min-w-0 flex-[1.8] px-2 whitespace-nowrap"
            iconEnd={<ArrowRightIcon aria-hidden />}
            onClick={() =>
              installing && install.phase === 'ready'
                ? install.next()
                : onAt(at + 1)
            }
          >
            {step.installs && !installing
              ? CAPTURE_WORDS.installed
              : CAPTURE_WORDS.next}
          </Button>
        )}
      </div>
    </div>
  )
}
