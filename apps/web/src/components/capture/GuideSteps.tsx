import { Button, IconDisc } from '@capi/ui'
import {
  CAPTURE_WORDS,
  openShortcut,
  readyHeard,
} from '@capi/shared/capture-setup'
import type { SetupGuide, SetupReady } from '@capi/shared/capture-setup'
import { ArrowLeftIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { InstallStep, useInstall } from './InstallStep'
import { SetupGlyph } from './setup-icons'
import { SwitchScene } from './SwitchScene'

/*
 * Setting a way up (#1821): the shortcut to install, to link, then ready,
 * one white card and one blue key at a time. No numbered rounds nor
 * « Suivant » (the owner, 2026-12-31): each key goes on by itself. The same
 * block is a half panel on a phone and sits in the page on a computer.
 */

/** A word to find and tap on the iPhone. */
const Chip = ({ children }: { children: ReactNode }) => (
  <span className="key-primary inline-flex min-h-[32px] items-center rounded-full px-3 text-sm font-semibold">
    {children}
  </span>
)

/** What to say or tap, a line each. */
const Gestures = ({ does }: Pick<SetupReady, 'does'>) => (
  <div className="flex flex-col items-center gap-2.5">
    {does.map(({ verb, tap }) => (
      <p
        key={tap}
        className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 text-sm font-medium"
      >
        <span>{verb}</span>
        <Chip>{tap}</Chip>
      </p>
    ))}
  </div>
)

/** Linked: how to use it, or the switch left to turn on. */
function ReadyCard({ ready }: { ready: SetupReady }) {
  return (
    <section
      aria-label={readyHeard(ready)}
      className="card-surface flex flex-[1_0_auto] flex-col items-center justify-center gap-4 rounded-3xl px-4 py-5 text-center"
    >
      {!ready.switchOn && (
        <IconDisc color="var(--primary)" size="xl">
          <SetupGlyph icon={ready.icon} />
        </IconDisc>
      )}
      <h3 className="w-full text-lg leading-tight font-semibold text-balance">
        {ready.say}
      </h3>
      {/* A switch to find is shown, not told (the owner, 2026-12-31). */}
      {ready.switchOn ? <SwitchScene /> : <Gestures does={ready.does} />}
    </section>
  )
}

const KEY =
  'min-w-0 flex-[1.8] px-2 whitespace-nowrap max-[360px]:whitespace-normal'

/** The blue key once ready: the shortcut's switch, else it is over. */
function ReadyKey({
  guide,
  onDone,
}: {
  guide: SetupGuide
  onDone: () => void
}) {
  if (!guide.ready.switchOn)
    return (
      <Button type="button" size="xl" className={KEY} onClick={onDone}>
        {CAPTURE_WORDS.done}
      </Button>
    )
  return (
    <Button asChild size="xl" className={KEY}>
      <a href={openShortcut(guide.shortcut)}>{CAPTURE_WORDS.openShortcut}</a>
    </Button>
  )
}

/** `onDone` closes the panel; a computer has none, nor that last key. */
export function GuideSteps({
  guide,
  onDone,
}: {
  guide: SetupGuide
  onDone?: () => void
}) {
  const install = useInstall()
  const { phase } = install
  return (
    <div className="flex min-h-full flex-1 flex-col gap-4">
      {phase === 'ready' ? (
        <ReadyCard ready={guide.ready} />
      ) : (
        <InstallStep install={install} phase={phase} file={guide.shortcut} />
      )}
      <div className="flex shrink-0 gap-2">
        {phase !== 'install' && (
          <Button
            type="button"
            variant="secondary"
            size="xl"
            className="min-w-0 flex-1 px-2 whitespace-nowrap max-[360px]:gap-0"
            iconStart={
              <ArrowLeftIcon aria-hidden className="max-[360px]:hidden" />
            }
            onClick={install.back}
          >
            {CAPTURE_WORDS.back}
          </Button>
        )}
        {(phase === 'install' || phase === 'link') && (
          <Button
            type="button"
            variant="secondary"
            size="xl"
            className={KEY}
            onClick={install.pass}
          >
            {phase === 'install'
              ? CAPTURE_WORDS.installed
              : CAPTURE_WORDS.linked}
          </Button>
        )}
        {phase === 'ready' && onDone && (
          <ReadyKey guide={guide} onDone={onDone} />
        )}
      </div>
    </div>
  )
}
