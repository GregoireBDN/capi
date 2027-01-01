import { DEMO_KEYS, DEMO_STEPS, demoLasts } from '@capi/shared/guided-demo'
import type { DemoDevice } from '@capi/shared/guided-demo'
import type { DemoPlay } from '@capi/shared/guided-demo-play'
import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useNavigate } from '@tanstack/react-router'
import { ArrowRightIcon, RotateCcwIcon, XIcon } from 'lucide-react'
import { useEffect } from 'react'
import { iris, irisFrom } from '#/lib/iris'
import { ROUTES } from '#/lib/routes'
import { DemoEnd } from './DemoEnd'
import { Stage } from './Stage'
import { useDemo } from './use-demo'
import { useDevice } from './use-device'

/**
 * « Voir un exemple », guided (#1913, the owner's « Petit téléphone sur
 * fond bleu », 2027-01-01): « Suivant » plays one gesture of Capi, made by
 * a finger on a phone, by the mouse on a computer. Words on top, Capi in
 * small under them, the two keys at the foot, all of it in the window.
 */
export function GuidedDemo() {
  const device = useDevice()
  return (
    <div
      className="welcome relative isolate -mb-4 flex h-[calc(100dvh-var(--env-strip)-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col pb-4"
      onPointerDownCapture={irisFrom}
    >
      <div aria-hidden className="welcome-backdrop" data-blue="" />
      {/* Another device (a window made wider) starts the step again. */}
      {device && <Demo key={device} device={device} />}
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

function Demo({ device }: { device: DemoDevice }) {
  const navigate = useNavigate()
  const { turn, play, ended, open } = useDemo(device)
  const last = play.step === DEMO_STEPS.length - 1
  const leave = () =>
    iris(() => navigate({ to: ROUTES.welcome, replace: true }))
  const back = () => {
    if (ended) iris(() => open(play.step))
    else if (play.step > 0) open(play.step - 1)
    else leave()
  }
  const next = () => {
    if (ended) return
    if (last) iris(() => open(DEMO_STEPS.length))
    else open(play.step + 1)
  }
  useKeys(back, next, leave)
  if (ended) {
    return (
      <div className="welcome-blue min-h-0 flex-1 pt-3">
        <DemoEnd onMine={leave} onAgain={() => iris(() => open(0))} />
      </div>
    )
  }
  return (
    <div className="demo-room" data-device={device}>
      <div className="welcome-blue [grid-area:head]">
        <Progress key={turn} play={play} device={device} />
        <div className="flex min-h-11 items-center justify-between">
          <Button
            variant="secondary"
            ghost
            iconStart={<RotateCcwIcon aria-hidden />}
            className={cn(
              '-ml-2.5 transition-opacity duration-300',
              !play.over && 'invisible opacity-0',
            )}
            onClick={() => open(play.step)}
          >
            {DEMO_KEYS.again}
          </Button>
          <Button
            variant="secondary"
            iconStart={<XIcon aria-hidden />}
            className="rounded-full"
            onClick={leave}
          >
            {DEMO_KEYS.leave}
          </Button>
        </div>
      </div>
      <Words step={play.step} device={device} />
      <div className="grid min-h-0 [container-type:size] place-items-center [grid-area:stage]">
        <Stage device={device} play={play} turn={turn} />
      </div>
      <div className="welcome-blue mx-auto grid w-full max-w-[400px] grid-cols-2 gap-2.5 [grid-area:keys]">
        <Button variant="secondary" size="lg" onClick={back}>
          {DEMO_KEYS.back}
        </Button>
        <Button
          size="lg"
          className={cn(play.over && 'demo-calls')}
          iconEnd={<ArrowRightIcon aria-hidden />}
          onClick={next}
        >
          {DEMO_KEYS.next}
        </Button>
      </div>
    </div>
  )
}

/** One part a step: the one being played fills in as it plays. */
function Progress({ play, device }: { play: DemoPlay; device: DemoDevice }) {
  return (
    <div
      role="img"
      aria-label={`Étape ${play.step + 1} sur ${DEMO_STEPS.length}`}
      className="flex gap-1.5 pt-3 pb-1"
    >
      {DEMO_STEPS.map(({ title }, at) => (
        <span
          key={title}
          className="h-1 flex-1 overflow-hidden rounded-full bg-current/30"
        >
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
