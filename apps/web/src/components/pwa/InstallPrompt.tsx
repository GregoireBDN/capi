import {
  ArrowDown,
  ArrowUpRight,
  Download,
  Ellipsis,
  PanelBottom,
  Share,
  SquarePlus,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import {
  Button,
  Checkbox,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  useIsMobile,
} from '@capi/ui'
import { useAppEnvironment } from '#/lib/app-environment'
import { detectBrowser, isStandalone } from '#/lib/pwa/browser'
import {
  installPromptAllowed,
  readInstallPrompt,
} from '#/lib/pwa/install-allowed'
import {
  dismissUntilReload,
  readInstallChoices,
  setAlwaysOpen,
  setNeverAsk,
  setSaidInstalled,
} from '#/lib/pwa/install-choices'
import { decideInstallPrompt } from '#/lib/pwa/install-decision'
import type { InstallPromptKind } from '#/lib/pwa/install-decision'
import {
  canPromptInstall,
  installEventsSnapshot,
  isInstalled,
  openInInstalledApp,
  promptInstall,
  subscribeInstallEvents,
} from '#/lib/pwa/install-events'
import { useLaunchQueue } from '#/lib/pwa/launch-queue'
import { useHydrated } from '#/lib/use-hydrated'

/**
 * Offers to install Capi when it runs in a browser tab, then, once installed,
 * to open it in the app (#539, the owner's « A · Feuille »): a glass sheet
 * from the bottom on a phone, in the middle on a computer. What it offers
 * depends on what the browser allows (`decideInstallPrompt`); never in the
 * installed app, on a local server or a preview (`installPromptAllowed`).
 */
export function InstallPrompt() {
  useLaunchQueue()
  const hydrated = useHydrated()
  const environment = useAppEnvironment()
  // Re-renders when `beforeinstallprompt` or `appinstalled` arrive.
  useSyncExternalStore(subscribeInstallEvents, installEventsSnapshot, () => '')
  // Undefined until the browser answered whether Capi is installed.
  const [installed, setInstalled] = useState<boolean | null | undefined>()
  // Read on the client only: the server renders nothing here.
  const [choices, setChoices] = useState(readInstallChoices)
  // What the sheet shows, frozen once it opens (an event arriving behind it
  // must not change it under the finger).
  const [shown, setShown] = useState<SheetKind | null>(null)

  useEffect(() => {
    let live = true
    void isInstalled().then((value) => {
      if (live) setInstalled(value)
    })
    return () => {
      live = false
    }
  }, [])

  const kind: InstallPromptKind =
    !hydrated || installed === undefined
      ? 'none'
      : decideInstallPrompt({
          allowed: installPromptAllowed(
            environment,
            readInstallPrompt(),
            window.location.search,
          ),
          standalone: isStandalone(),
          ...detectBrowser(
            navigator.userAgent,
            navigator.platform,
            navigator.maxTouchPoints,
          ),
          canPrompt: canPromptInstall(),
          installed,
          choices,
        })

  useEffect(() => {
    if (shown !== null || kind === 'none') return
    if (kind === 'handoff') {
      // « Toujours ouvrir dans l'app »: straight to the app, the tab says so.
      openInInstalledApp()
      setShown('handed')
      return
    }
    setShown(kind)
  }, [kind, shown])

  if (shown === null) return null

  const close = () => {
    setShown(null)
    setChoices(readInstallChoices())
  }

  return (
    <InstallSheet
      kind={shown}
      onDone={close}
      onHanded={() => setShown('handed')}
    />
  )
}

type SheetKind = Exclude<InstallPromptKind, 'none' | 'handoff'> | 'handed'

const COPY: Record<
  SheetKind,
  { title: string; description: string; box?: string }
> = {
  install: {
    title: 'Installer Capi',
    description: 'Capi comme une app, sur cet appareil.',
    box: 'Ne plus me demander',
  },
  'howto-ios': {
    title: 'Installer Capi',
    description: 'Dans Safari : Partager, puis Sur l’écran d’accueil.',
    box: 'Ne plus me demander',
  },
  'howto-mac': {
    title: 'Installer Capi',
    description: 'Dans Safari : Partager, puis Ajouter au Dock.',
    box: 'Ne plus me demander',
  },
  open: {
    title: 'Ouvrir dans l’app',
    description: 'Capi est installée sur cet ordinateur.',
    box: 'Toujours ouvrir dans l’app',
  },
  'home-screen': {
    title: 'Capi est installée',
    description: 'Ouvrez-la depuis l’écran d’accueil.',
    box: 'Ne plus me demander',
  },
  handed: {
    title: 'Ouvert dans l’app',
    description: 'Capi continue dans sa fenêtre.',
  },
}

function InstallSheet({
  kind,
  onDone,
  onHanded,
}: {
  kind: SheetKind
  onDone: () => void
  onHanded: () => void
}) {
  const isMobile = useIsMobile()
  const boxId = useId()
  const [ticked, setTicked] = useState(false)
  const [pending, setPending] = useState(false)
  const copy = COPY[kind]

  /** « Non », « Rester ici » or a tap outside: asked again after a reload. */
  const decline = () => {
    if (ticked && kind !== 'open') setNeverAsk(true)
    dismissUntilReload()
    onDone()
  }

  /** « C'est fait » under Safari's how-to: Safari cannot see it otherwise. */
  const done = () => {
    setSaidInstalled(true)
    if (ticked) setNeverAsk(true)
    dismissUntilReload()
    onDone()
  }

  const install = async () => {
    if (ticked) setNeverAsk(true)
    setPending(true)
    const accepted = await promptInstall()
    setPending(false)
    // Refused in the browser's own dialog: not again until a reload.
    if (!accepted) dismissUntilReload()
    onDone()
  }

  const open = () => {
    if (ticked) setAlwaysOpen(true)
    dismissUntilReload()
    openInInstalledApp()
    onHanded()
  }

  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next) decline()
      }}
    >
      <SheetContent
        side={isMobile ? 'bottom' : 'center'}
        showCloseButton={false}
        // As narrow as its words on a computer.
        className="data-[side=center]:sm:max-w-sm"
      >
        {/* The sheet keeps its own edges clear of the notch and the home
            indicator; the padding of the prompt goes inside. */}
        <div className="flex flex-col items-center gap-4 px-6 pt-7 pb-6 text-center">
          <PromptIcon kind={kind} />
          <div className="space-y-1">
            <SheetTitle className="font-heading text-xl font-semibold tracking-tight">
              {copy.title}
            </SheetTitle>
            {/* The how-to says it with its steps; the others show one icon. */}
            {/* A tab cannot open the app there: says where it is. */}
            <SheetDescription
              className={
                kind === 'home-screen'
                  ? 'text-muted-foreground text-sm text-balance'
                  : 'sr-only'
              }
            >
              {kind === 'home-screen' && onMac()
                ? 'Ouvrez-la depuis le Dock.'
                : copy.description}
            </SheetDescription>
          </div>

          {kind === 'howto-ios' && <IosGuide />}
          {kind === 'howto-mac' && (
            <Steps
              steps={[
                { icon: Share, label: 'Partager' },
                { icon: PanelBottom, label: 'Ajouter au Dock' },
              ]}
            />
          )}

          <div className="mt-2 w-full space-y-2">
            {kind === 'install' && (
              <>
                <Button
                  size="lg"
                  fullWidth
                  className="rounded-xl"
                  loading={pending}
                  onClick={() => void install()}
                >
                  <Download />
                  Installer
                </Button>
                <SecondButton onClick={decline}>Non</SecondButton>
              </>
            )}
            {kind === 'open' && (
              <>
                <Button
                  size="lg"
                  fullWidth
                  className="rounded-xl"
                  onClick={open}
                >
                  Ouvrir
                </Button>
                <SecondButton onClick={decline}>Rester ici</SecondButton>
              </>
            )}
            {(kind === 'howto-ios' || kind === 'howto-mac') && (
              <>
                <Button
                  size="lg"
                  fullWidth
                  className="rounded-xl"
                  onClick={done}
                >
                  C’est fait
                </Button>
                <SecondButton onClick={decline}>Plus tard</SecondButton>
              </>
            )}
            {kind === 'home-screen' && (
              <Button
                size="lg"
                fullWidth
                className="rounded-xl"
                onClick={decline}
              >
                OK
              </Button>
            )}
            {kind === 'handed' && (
              <>
                <Button
                  size="lg"
                  fullWidth
                  className="rounded-xl"
                  onClick={openInInstalledApp}
                >
                  Rouvrir l’app
                </Button>
                <SecondButton onClick={decline}>Rester ici</SecondButton>
              </>
            )}
          </div>

          {copy.box && (
            <div className="flex items-center justify-center gap-2 pt-1">
              <Checkbox
                id={boxId}
                checked={ticked}
                onCheckedChange={(value) => setTicked(value === true)}
              />
              <label
                htmlFor={boxId}
                className="text-muted-foreground cursor-pointer text-sm"
              >
                {copy.box}
              </label>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function SecondButton({
  onClick,
  children,
}: {
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Button
      variant="primary"
      ghost
      size="lg"
      fullWidth
      className="rounded-xl"
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

/** The app's own icon; with an arrow when it is about opening it. */
function PromptIcon({ kind }: { kind: SheetKind }) {
  const opens = kind === 'open' || kind === 'handed' || kind === 'home-screen'
  return (
    <span aria-hidden className="relative shrink-0">
      <img
        src="/icons/icon-192.png"
        alt=""
        width={56}
        height={56}
        className="size-14 rounded-2xl shadow-sm"
      />
      {opens && (
        <span className="bg-primary text-primary-foreground key-shadow absolute -right-1.5 -bottom-1.5 grid size-6 place-items-center rounded-full">
          <ArrowUpRight className="size-4" />
        </span>
      )}
    </span>
  )
}

function Steps({ steps }: { steps: { icon: LucideIcon; label: string }[] }) {
  return (
    <ol className="w-full space-y-2 text-left text-sm">
      {steps.map(({ icon: Icon, label }, index) => (
        <li
          key={label}
          className="raised-surface flex items-center gap-3 rounded-xl px-3 py-2.5"
        >
          <span className="bg-primary text-primary-foreground grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold">
            {index + 1}
          </span>
          <Icon aria-hidden className="text-primary size-5 shrink-0" />
          {label}
        </li>
      ))}
    </ol>
  )
}

/**
 * The iPhone how-to (#539): Safari lets no site install itself, so the sheet
 * shows the three taps as small pictures of what Safari shows, the one to
 * touch lit, and an arrow down to Safari's bar under the page (iPhone: the
 * bar is at the bottom; iOS 26 puts « Partager » behind « ⋯ »).
 */
function IosGuide() {
  const iphone =
    typeof navigator !== 'undefined' && /iPhone|iPod/.test(navigator.userAgent)
  return (
    <div className="w-full space-y-3">
      <ol className="grid w-full grid-cols-3 gap-2 text-xs">
        <GuideTile step={1} caption="Partager">
          <span className="raised-surface flex items-center gap-1.5 rounded-full px-2 py-1.5">
            <Ellipsis aria-hidden className="text-muted-foreground size-4" />
            <span className="bg-primary/15 ring-primary/50 grid size-7 place-items-center rounded-full ring-2 motion-safe:animate-pulse">
              <Share aria-hidden className="text-primary size-4" />
            </span>
          </span>
        </GuideTile>
        <GuideTile step={2} caption="Sur l’écran d’accueil">
          <span className="raised-surface ring-primary/50 flex items-center gap-1.5 rounded-lg px-2 py-1.5 ring-2">
            <SquarePlus aria-hidden className="text-primary size-4" />
            <span className="bg-muted-foreground/30 h-1.5 w-8 rounded-full" />
          </span>
        </GuideTile>
        <GuideTile step={3} caption="Ajouter">
          <span className="bg-primary text-primary-foreground rounded-full px-3 py-1 font-semibold">
            Ajouter
          </span>
        </GuideTile>
      </ol>
      {iphone && (
        <ArrowDown
          aria-hidden
          className="text-primary mx-auto size-6 motion-safe:animate-bounce"
        />
      )}
    </div>
  )
}

function GuideTile({
  step,
  caption,
  children,
}: {
  step: number
  caption: string
  children: React.ReactNode
}) {
  return (
    <li className="flex flex-col items-center gap-2">
      <span className="bg-primary text-primary-foreground grid size-5 place-items-center rounded-full text-[0.65rem] font-semibold">
        {step}
      </span>
      <span className="grid h-10 place-items-center">{children}</span>
      <span className="text-muted-foreground leading-tight text-balance break-normal">
        {caption}
      </span>
    </li>
  )
}

function onMac(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    detectBrowser(
      navigator.userAgent,
      navigator.platform,
      navigator.maxTouchPoints,
    ).browser === 'mac-safari'
  )
}
