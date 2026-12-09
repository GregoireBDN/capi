import {
  Button,
  Sheet,
  SheetBar,
  SheetBarAction,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Switch,
  cn,
} from '@capi/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { BellIcon, CheckIcon, MoonIcon, WalletIcon, XIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/*
 * Prototype (#891): one close cross for every panel. Three directions next
 * to today's two crosses, on a bottom sheet and a full-screen editor. Deleted
 * by the PR that builds the owner's choice.
 */

const meta: Meta = {
  title: 'Prototypes/Croix de fermeture',
  parameters: { layout: 'fullscreen' },
}
export default meta
type Story = StoryObj

type Direction = 'actuel' | 'A' | 'B' | 'C'

/** A page behind the panel, so the overlay has something to dim. */
function Page() {
  return (
    <div data-app-root className="min-h-svh bg-background p-4">
      <div className="mb-4 h-10 w-40 rounded-full glass-bar" />
      {['Courses', 'Loyer', 'Sorties', 'Transport', 'Santé'].map((name) => (
        <div key={name} className="mb-3 h-16 rounded-2xl bg-card glass-well" />
      ))}
      <div aria-hidden className="fixed inset-0 bg-black/30" />
    </div>
  )
}

function Row({
  icon,
  label,
  on,
}: {
  icon: ReactNode
  label: string
  on?: boolean
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-card px-4 py-3 glass-well [&_svg]:size-[18px]">
      <span className="text-primary">{icon}</span>
      <span className="flex-1 text-[16px]">{label}</span>
      <Switch defaultChecked={on} aria-label={label} />
    </div>
  )
}

function Body() {
  return (
    <div className="flex flex-col gap-3 px-4 pb-8">
      <Row icon={<BellIcon />} label="Notification" on />
      <Row icon={<WalletIcon />} label="Montant du seuil" on />
      <Row icon={<MoonIcon />} label="Heures calmes" />
    </div>
  )
}

/** The close control of each direction (a 44px target around what is drawn). */
function Close({ direction }: { direction: Exclude<Direction, 'actuel'> }) {
  const disc = {
    // A · Givré: a raised frosted disc, neutral, the ✕ in the text colour.
    A: 'size-[40px] bg-card glass-well text-foreground [&_svg]:size-[18px]',
    // B · Pastille: a small grey disc, the ✕ bold and grey (iOS).
    B: 'size-[30px] bg-foreground/8 dark:bg-foreground/14 text-muted-foreground [&_svg]:size-[14px]',
    // C · Bleu pâle: a pale primary disc, the ✕ in the primary colour.
    C: 'size-[34px] bg-primary/12 text-primary dark:bg-primary/30 [&_svg]:size-[16px]',
  }[direction]
  return (
    <button
      type="button"
      aria-label="Fermer"
      className="relative grid size-[44px] shrink-0 place-items-center rounded-full"
    >
      <span className={cn('grid place-items-center rounded-full', disc)}>
        <XIcon aria-hidden strokeWidth={direction === 'B' ? 3 : 2.4} />
      </span>
    </button>
  )
}

function Title({
  children,
  center,
}: {
  children: ReactNode
  center?: boolean
}) {
  return (
    <SheetTitle
      className={cn(
        'line-clamp-2 min-w-0 flex-1 text-[17px] leading-tight',
        center ? 'text-center' : 'text-left',
      )}
    >
      {children}
    </SheetTitle>
  )
}

const Spacer = () => <span aria-hidden className="size-[44px] shrink-0" />

function Handle() {
  return (
    <span
      aria-hidden
      className="mx-auto mt-2 block h-[5px] w-9 rounded-full bg-foreground/20"
    />
  )
}

/** The bar on top of a bottom sheet, per direction. */
function BottomBar({
  direction,
  title = 'Budget dépassé',
}: {
  direction: Exclude<Direction, 'actuel'>
  title?: string
}) {
  if (direction === 'A')
    return (
      <div className="flex min-h-[60px] items-center gap-1 px-2 py-2">
        <Close direction="A" />
        <Title center>{title}</Title>
        <Spacer />
      </div>
    )
  return (
    <>
      {direction === 'C' && <Handle />}
      <div className="flex min-h-[56px] items-center gap-1 py-1 pr-2 pl-4">
        <Title>{title}</Title>
        <Close direction={direction} />
      </div>
    </>
  )
}

function BottomSheet({
  direction,
  title,
}: {
  direction: Direction
  title?: string
}) {
  return (
    <>
      <Page />
      <Sheet open modal={false}>
        <SheetContent
          side="bottom"
          showCloseButton={direction === 'actuel'}
          onInteractOutside={(e) => e.preventDefault()}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          {direction === 'actuel' ? (
            <SheetHeader>
              <SheetTitle>{title ?? 'Budget dépassé'}</SheetTitle>
            </SheetHeader>
          ) : (
            <BottomBar direction={direction} title={title} />
          )}
          <SheetDescription className="sr-only">Prototype</SheetDescription>
          <Body />
        </SheetContent>
      </Sheet>
    </>
  )
}

/** The bar of a full-screen editor, per direction (✓ stays the blue key). */
function EditorBar({
  direction,
  title = 'Nouvelle opération',
}: {
  direction: Exclude<Direction, 'actuel'>
  title?: string
}) {
  const check = (
    <SheetBarAction
      label="Enregistrer"
      icon={<CheckIcon aria-hidden strokeWidth={2.6} />}
    />
  )
  return (
    <div className="relative z-10 shrink-0 bg-glass-chrome shadow-glass-chrome">
      {direction === 'B' ? (
        <div className="flex min-h-[56px] items-center gap-2 py-2 pr-2 pl-4">
          <Title>{title}</Title>
          {check}
          <Close direction="B" />
        </div>
      ) : (
        <div className="flex min-h-[56px] items-center gap-1 px-1 py-2 pr-3">
          <Close direction={direction} />
          <Title center>{title}</Title>
          {check}
        </div>
      )}
    </div>
  )
}

function Editor({
  direction,
  title,
}: {
  direction: Direction
  title?: string
}) {
  return (
    <Sheet open modal={false}>
      <SheetContent
        side="screen"
        onInteractOutside={(e) => e.preventDefault()}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        {direction === 'actuel' ? (
          <SheetBar
            title="Nouvelle opération"
            action={<SheetBarAction label="Enregistrer" />}
          />
        ) : (
          <EditorBar direction={direction} title={title} />
        )}
        <SheetDescription className="sr-only">Prototype</SheetDescription>
        <div data-app-root className="flex flex-col gap-3 p-4">
          <div className="h-14 rounded-2xl glass-bar" />
          <div className="h-14 rounded-2xl glass-bar" />
          <div className="h-14 rounded-2xl glass-bar" />
          <Button fullWidth variant="secondary">
            Catégorie
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

export const ActuelPanneau: Story = {
  render: () => <BottomSheet direction="actuel" />,
}
export const APanneau: Story = { render: () => <BottomSheet direction="A" /> }
export const BPanneau: Story = { render: () => <BottomSheet direction="B" /> }
export const CPanneau: Story = { render: () => <BottomSheet direction="C" /> }
export const ActuelEditeur: Story = {
  render: () => <Editor direction="actuel" />,
}
export const AEditeur: Story = { render: () => <Editor direction="A" /> }
export const BEditeur: Story = { render: () => <Editor direction="B" /> }
export const CEditeur: Story = { render: () => <Editor direction="C" /> }

const LONG_SHEET = 'Budget Restaurants et sorties dépassé ce mois-ci'
const LONG_EDITOR = 'Remboursement du week-end à Bordeaux avec Camille'
export const ALongPanneau: Story = {
  render: () => <BottomSheet direction="A" title={LONG_SHEET} />,
}
export const ALongEditeur: Story = {
  render: () => <Editor direction="A" title={LONG_EDITOR} />,
}

/* Long titles (the owner disliked a centred title on two lines). */
type TitleMode = 'gauche' | 'grand' | 'coupe'

function ModeBar({
  mode,
  title,
  editor,
}: {
  mode: TitleMode
  title: string
  editor?: boolean
}) {
  const check = editor ? (
    <SheetBarAction
      label="Enregistrer"
      icon={<CheckIcon aria-hidden strokeWidth={2.6} />}
    />
  ) : (
    <Spacer />
  )
  const bar = editor ? 'bg-glass-chrome shadow-glass-chrome' : ''
  if (mode === 'grand')
    return (
      <>
        <div
          className={cn(
            'relative z-10 flex min-h-[56px] items-center justify-between px-1 py-2 pr-3',
            bar,
          )}
        >
          <Close direction="A" />
          {check}
        </div>
        <SheetTitle className="px-4 pt-1 pb-3 font-heading text-[22px] leading-tight font-semibold">
          {title}
        </SheetTitle>
      </>
    )
  return (
    <div
      className={cn(
        'relative z-10 flex min-h-[56px] items-center gap-1 px-1 py-2 pr-3',
        bar,
      )}
    >
      <Close direction="A" />
      <SheetTitle
        className={cn(
          'min-w-0 flex-1 text-[17px] leading-tight',
          mode === 'gauche'
            ? 'line-clamp-2 pl-1 text-left'
            : 'truncate text-center',
        )}
      >
        {title}
      </SheetTitle>
      {check}
    </div>
  )
}

function ModeSheet({ mode, title }: { mode: TitleMode; title: string }) {
  return (
    <>
      <Page />
      <Sheet open modal={false}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          onInteractOutside={(e) => e.preventDefault()}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <ModeBar mode={mode} title={title} />
          <SheetDescription className="sr-only">Prototype</SheetDescription>
          <Body />
        </SheetContent>
      </Sheet>
    </>
  )
}

function ModeEditor({ mode, title }: { mode: TitleMode; title: string }) {
  return (
    <Sheet open modal={false}>
      <SheetContent
        side="screen"
        showCloseButton={false}
        onInteractOutside={(e) => e.preventDefault()}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <ModeBar mode={mode} title={title} editor />
        <SheetDescription className="sr-only">Prototype</SheetDescription>
        <div data-app-root className="flex flex-col gap-3 p-4">
          <div className="h-14 rounded-2xl glass-bar" />
          <div className="h-14 rounded-2xl glass-bar" />
          <div className="h-14 rounded-2xl glass-bar" />
        </div>
      </SheetContent>
    </Sheet>
  )
}

const modeStories = (mode: TitleMode) => ({
  court: { render: () => <ModeSheet mode={mode} title="Budget dépassé" /> },
  long: { render: () => <ModeSheet mode={mode} title={LONG_SHEET} /> },
  editeur: { render: () => <ModeEditor mode={mode} title={LONG_EDITOR} /> },
})
const G = modeStories('gauche')
const R = modeStories('grand')
const T = modeStories('coupe')
export const GaucheCourt: Story = G.court
export const GaucheLong: Story = G.long
export const GaucheEditeur: Story = G.editeur
export const GrandCourt: Story = R.court
export const GrandLong: Story = R.long
export const GrandEditeur: Story = R.editeur
export const CoupeCourt: Story = T.court
export const CoupeLong: Story = T.long
export const CoupeEditeur: Story = T.editeur

/* Round 3 (2026-12-09): the ✕ stays on the right, the title on the left in
   full (as many lines as it takes). Editors: ✓ beside the ✕ (1) or ✓ as a
   round key floating at the bottom right (2). */
function RightBar({
  title,
  editor,
  checkInBar,
}: {
  title: string
  editor?: boolean
  checkInBar?: boolean
}) {
  return (
    <div
      className={cn(
        'relative z-10 flex min-h-[56px] items-center gap-1.5 py-2 pr-1 pl-4',
        editor && 'bg-glass-chrome shadow-glass-chrome',
      )}
    >
      <SheetTitle className="min-w-0 flex-1 text-left text-[17px] leading-tight font-semibold">
        {title}
      </SheetTitle>
      {checkInBar && (
        <SheetBarAction
          label="Enregistrer"
          icon={<CheckIcon aria-hidden strokeWidth={2.6} />}
        />
      )}
      <Close direction="A" />
    </div>
  )
}

function RightSheet({ title }: { title: string }) {
  return (
    <>
      <Page />
      <Sheet open modal={false}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          onInteractOutside={(e) => e.preventDefault()}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <RightBar title={title} />
          <SheetDescription className="sr-only">Prototype</SheetDescription>
          <Body />
        </SheetContent>
      </Sheet>
    </>
  )
}

function RightEditor({
  title,
  floating,
}: {
  title: string
  floating?: boolean
}) {
  return (
    <Sheet open modal={false}>
      <SheetContent
        side="screen"
        showCloseButton={false}
        onInteractOutside={(e) => e.preventDefault()}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <RightBar title={title} editor checkInBar={!floating} />
        <SheetDescription className="sr-only">Prototype</SheetDescription>
        <div data-app-root className="flex flex-col gap-3 p-4">
          <div className="h-14 rounded-2xl glass-bar" />
          <div className="h-14 rounded-2xl glass-bar" />
          <div className="h-14 rounded-2xl glass-bar" />
        </div>
        {floating && (
          <SheetBarAction
            label="Enregistrer"
            icon={<CheckIcon aria-hidden strokeWidth={2.6} />}
            className="absolute right-4 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] size-[56px] [&_svg]:size-[24px]"
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

export const DroiteCourt: Story = {
  render: () => <RightSheet title="Budget dépassé" />,
}
export const DroiteLong: Story = {
  render: () => <RightSheet title={LONG_SHEET} />,
}
export const DroiteEditeurBarre: Story = {
  render: () => <RightEditor title={LONG_EDITOR} />,
}
export const DroiteEditeurFlottant: Story = {
  render: () => <RightEditor title={LONG_EDITOR} floating />,
}
export const DroiteEditeurCourt: Story = {
  render: () => <RightEditor title="Nouvelle opération" />,
}
