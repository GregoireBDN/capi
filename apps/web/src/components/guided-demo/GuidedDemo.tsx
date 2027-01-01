import { DEMO_KEYS, DEMO_STEPS, demoLasts } from '@capi/shared/guided-demo'
import type { DemoDevice } from '@capi/shared/guided-demo'
import type { DemoPlay } from '@capi/shared/guided-demo-play'
import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { ArrowRightIcon } from 'lucide-react'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { iris, irisFrom } from '#/lib/iris'
import { DemoEnd } from './DemoEnd'
import { Stage } from './Stage'
import { useDemo } from './use-demo'
import { useDevice } from './use-device'

interface DemoProps {
  /** The welcome's bar, the same as over its other screens. */
  bar: ReactNode
  /** The demo passed, or seen: what follows it. */
  onLeave: () => void
}

/**
 * The demo the welcome opens on, guided (#1913, the owner's « Petit téléphone sur
 * fond bleu », 2027-01-01): gestures of Capi that play one after the other,
 * made by a finger on a phone, by the mouse on a computer. Words on top,
 * Capi in small under them, the two keys at the foot, all of it in the
 * window.
 */
export function GuidedDemo(props: DemoProps) {
  const device = useDevice()
  return (
    <div
      className="welcome relative isolate -mb-4 flex h-[calc(100dvh-var(--env-strip)-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col pb-4"
      onPointerDownCapture={irisFrom}
    >
      <div aria-hidden className="welcome-backdrop" data-blue="" />
      {/* Another device (a window made wider) starts the step again. */}
      {device && <Demo key={device} device={device} {...props} />}
    </div>
  )
}

/** ← and → go from a step to the next, as the keys do, and Esc leaves. */
function useKeys(onBack: () => void, onNext: () => void, onLeave: () => void) {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'ArrowLeft') onBack()
      if (event.key === 'ArrowRight') onNext()
      if (event.key === 'Escape') onLeave()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [onBack, onNext, onLeave])
}

function Demo({
  device,
  bar,
  onLeave: leave,
}: DemoProps & { device: DemoDevice }) {
  const { turn, play, ended, open, next } = useDemo(device)
  const back = () => {
    if (ended) iris(() => open(play.step))
    else if (play.step > 0) open(play.step - 1)
  }
  useKeys(back, next, leave)
  if (ended) {
    return (
      <div className="welcome-blue flex min-h-0 flex-1 flex-col">
        {bar}
        <div className="min-h-0 flex-1">
          <DemoEnd onMine={leave} onAgain={() => iris(() => open(0))} />
        </div>
      </div>
    )
  }
  return (
    <div className="demo-room" data-device={device}>
      <div className="welcome-blue [grid-area:head]">
        {bar}
        <Progress key={turn} play={play} device={device} onOpen={open} />
      </div>
      <Words step={play.step} device={device} />
      <div className="grid min-h-0 [container-type:size] place-items-center [grid-area:stage]">
        <Stage device={device} play={play} turn={turn} />
      </div>
      <div className="welcome-blue mx-auto grid w-full max-w-[400px] gap-1 [grid-area:keys]">
        <Button
          variant="secondary"
          ghost
          className="justify-self-center"
          onClick={leave}
        >
          {DEMO_KEYS.leave}
        </Button>
        <Button
          size="lg"
          iconEnd={<ArrowRightIcon aria-hidden />}
          onClick={next}
        >
          {DEMO_KEYS.next}
        </Button>
      </div>
    </div>
  )
}

/**
 * One part a step: the one being played fills in as it plays. A touch plays
 * its step from the start, the way back to one just seen.
 */
function Progress({
  play,
  device,
  onOpen,
}: {
  play: DemoPlay
  device: DemoDevice
  onOpen: (step: number) => void
}) {
  return (
    <div className="-mx-[3px] -mt-1.5 flex">
      {DEMO_STEPS.map(({ title }, at) => (
        <button
          key={title}
          type="button"
          aria-label={title}
          aria-current={at === play.step ? 'step' : undefined}
          className="focus-visible:ring-ring/50 flex h-[44px] min-w-0 flex-1 items-center rounded-lg px-[3px] outline-none focus-visible:ring-[3px]"
          onClick={() => onOpen(at)}
        >
          <span className="h-1 w-full overflow-hidden rounded-full bg-current/30">
            {at <= play.step && (
              <span
                className={cn(
                  'block h-full rounded-full bg-current',
                  at === play.step && 'demo-fills',
                )}
                style={{ animationDuration: `${demoLasts(at, device)}ms` }}
              />
            )}
          </span>
        </button>
      ))}
    </div>
  )
}

/** What the step shows, in a few words. */
function Words({ step, device }: { step: number; device: DemoDevice }) {
  const { title, line } = DEMO_STEPS[step]
  return (
    <div
      aria-live="polite"
      className="welcome-blue pb-4 [grid-area:words] sm:text-center"
    >
      <div key={step} className="welcome-rise">
        <h1 className="font-heading text-[clamp(26px,8.6vw,35px)] leading-[1.05] font-semibold tracking-tight text-balance sm:text-[40px]">
          {title}
        </h1>
        <p className="text-muted-foreground mt-2 min-h-[2.6em] text-[17px] leading-[1.3] text-balance min-[390px]:min-h-0">
          {line(device)}
        </p>
      </div>
    </div>
  )
}
