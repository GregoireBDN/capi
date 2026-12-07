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
function BottomBar({ direction }: { direction: Exclude<Direction, 'actuel'> }) {
  const title = 'Budget dépassé'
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

function BottomSheet({ direction }: { direction: Direction }) {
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
              <SheetTitle>Budget dépassé</SheetTitle>
            </SheetHeader>
          ) : (
            <BottomBar direction={direction} />
          )}
          <SheetDescription className="sr-only">Prototype</SheetDescription>
          <Body />
        </SheetContent>
      </Sheet>
    </>
  )
}

/** The bar of a full-screen editor, per direction (✓ stays the blue key). */
function EditorBar({ direction }: { direction: Exclude<Direction, 'actuel'> }) {
  const check = (
    <SheetBarAction
      label="Enregistrer"
      icon={<CheckIcon aria-hidden strokeWidth={2.6} />}
    />
  )
  const title = 'Nouvelle opération'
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

function Editor({ direction }: { direction: Direction }) {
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
          <EditorBar direction={direction} />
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
