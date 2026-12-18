import { Button, cn } from '@capi/ui'
import {
  CheckIcon,
  LayersIcon,
  MicIcon,
  PlusIcon,
  PointerIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { StepDialog } from '#/components/access'

/*
 * The steps the owner follows on his iPhone (#1018). He found a line of
 * iOS words unreadable, then several sentences on one sheet still unclear
 * (2026-12-18): one step per screen now, a title of two or three words, a
 * big drawing of the iPhone screen with what to tap in blue and a finger,
 * then « Suivant ».
 */

/** A drawn iPhone screen: its title bar, then its rows. */
function Screen({
  title,
  corner,
  children,
}: {
  title: string
  /** The bar's « + », circled when it is the one to tap. */
  corner?: 'plus' | 'tap-plus'
  children: ReactNode
}) {
  return (
    <div
      aria-hidden
      className="bg-background mx-auto w-full max-w-[19rem] space-y-2 rounded-[1.6rem] p-3.5 shadow-sm ring-1 ring-[color-mix(in_oklch,var(--foreground)_10%,transparent)]"
    >
      <div className="flex min-h-9 items-center gap-2 px-1">
        <p className="min-w-0 flex-1 text-base leading-tight font-bold">
          {title}
        </p>
        {corner && (
          <span
            className={cn(
              'relative grid size-9 place-items-center rounded-full',
              corner === 'tap-plus'
                ? 'bg-primary text-primary-foreground ring-primary/25 ring-4'
                : 'text-primary',
            )}
          >
            <PlusIcon className="size-5" strokeWidth={2.6} />
            {corner === 'tap-plus' && <Finger />}
          </span>
        )}
      </div>
      {children}
    </div>
  )
}

/** The finger on what to tap. */
const Finger = () => (
  <PointerIcon
    className="text-foreground fill-background absolute -right-2 -bottom-4 size-6"
    strokeWidth={2}
  />
)

/** A row of a drawn screen; `tap` is the one to tap, `checked` is ticked. */
function Row({
  children,
  tap = false,
  checked = false,
  end,
}: {
  children: ReactNode
  tap?: boolean
  checked?: boolean
  end?: ReactNode
}) {
  return (
    <div
      className={cn(
        'relative flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm',
        tap
          ? 'bg-primary text-primary-foreground ring-primary/25 font-semibold ring-4'
          : 'bg-card text-foreground',
      )}
    >
      <span className="min-w-0 flex-1 py-2 leading-tight">{children}</span>
      {end}
      {checked && <CheckIcon className="size-4 shrink-0" strokeWidth={3} />}
      {tap && !checked && <Finger />}
    </div>
  )
}

/** A variable of Shortcuts (Montant, Marchand…), blue like in iOS. */
const Token = ({ children }: { children: ReactNode }) => (
  <span className="bg-primary/15 text-primary rounded-md px-1.5 py-0.5 font-semibold">
    {children}
  </span>
)

/** An action block of Shortcuts, as drawn in its editor. */
function Action({
  name,
  tap = false,
  children,
}: {
  name: string
  tap?: boolean
  children?: ReactNode
}) {
  return (
    <div
      className={cn(
        'bg-card space-y-1.5 rounded-xl p-3 text-sm',
        tap && 'ring-primary ring-2',
      )}
    >
      <p className="flex items-center gap-1.5 font-semibold">
        <LayersIcon className="text-primary size-4" />
        {name}
      </p>
      {children}
    </div>
  )
}

/** The tab bar of the Raccourcis app, « Automatisation » chosen. */
const Tabs = () => (
  <div className="flex justify-center gap-4 px-1 pt-1 text-[0.7rem] whitespace-nowrap">
    <span className="text-muted-foreground">Raccourcis</span>
    <span className="text-primary font-semibold">Automatisation</span>
  </div>
)

type Step = { title: string; screen: ReactNode }

/** One step per screen: a short title, its drawing, « Suivant ». */
function StepsSheet({
  open,
  onClose,
  label,
  description,
  steps,
  footnote,
}: {
  open: boolean
  onClose: () => void
  label: string
  description: string
  steps: Step[]
  footnote?: string
}) {
  const [index, setIndex] = useState(0)
  useEffect(() => {
    if (open) setIndex(0)
  }, [open])
  const step = steps[index] ?? steps[0]
  const last = index === steps.length - 1
  return (
    <StepDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      label={label}
      description={description}
      title={step.title}
      step={[index + 1, steps.length]}
      onBack={index > 0 ? () => setIndex(index - 1) : undefined}
      action={
        <Button
          className="w-full"
          size="lg"
          onClick={() => (last ? onClose() : setIndex(index + 1))}
        >
          {last ? 'Terminé' : 'Suivant'}
        </Button>
      }
    >
      <div className="space-y-4 pt-2">
        {step.screen}
        {last && footnote && (
          <p className="text-muted-foreground text-center text-sm">
            {footnote}
          </p>
        )}
      </div>
    </StepDialog>
  )
}

const APPLE_PAY_STEPS: Step[] = [
  {
    title: 'Automatisation, puis +',
    screen: (
      <Screen title="Automatisation" corner="tap-plus">
        <Row>Aucune automatisation</Row>
        <Tabs />
      </Screen>
    ),
  },
  {
    title: 'Transaction',
    screen: (
      <Screen title="Nouvelle automatisation">
        <Row>Heure de la journée</Row>
        <Row>Alarme</Row>
        <Row tap>Transaction</Row>
        <Row>NFC</Row>
      </Screen>
    ),
  },
  {
    title: 'Vos cartes',
    screen: (
      <Screen title="Transaction">
        <Row tap checked>
          Votre carte
        </Row>
        <Row>Autre carte</Row>
        <Row tap checked>
          Exécuter immédiatement
        </Row>
      </Screen>
    ),
  },
  {
    title: 'Action Texte',
    screen: (
      <Screen title="Automatisation">
        <Action name="Texte" tap>
          <p className="leading-loose">
            <Token>Montant</Token>
            <br />
            <Token>Marchand</Token>
            <br />
            <Token>Carte ou pass</Token>
          </p>
        </Action>
      </Screen>
    ),
  },
  {
    title: 'Action Capi',
    screen: (
      <Screen title="Automatisation">
        <Action name="Texte">
          <p>
            <Token>Montant</Token> …
          </p>
        </Action>
        <Action name="Exécuter le raccourci" tap>
          <p className="leading-loose">
            <Token>Capi</Token> avec <Token>Texte</Token>
          </p>
        </Action>
      </Screen>
    ),
  },
]

const SIRI_STEPS: Step[] = [
  {
    title: '«\u00a0Dis Siri, Capi\u00a0»',
    screen: (
      <Screen title="Siri">
        <Row end={<MicIcon className="size-4" />}>Combien, et où ?</Row>
        <Row tap>8 € café</Row>
      </Screen>
    ),
  },
  {
    title: 'Bouton Action',
    screen: (
      <Screen title="Bouton Action">
        <Row>Silencieux</Row>
        <Row>Appareil photo</Row>
        <Row tap>Raccourci : Capi</Row>
      </Screen>
    ),
  },
]

/**
 * « Apple Pay » (#1018): the Wallet automation the owner makes once for his
 * cards (iOS cannot install it for him). It hands the payment's text to
 * the « Capi » shortcut, which sends it to Capi.
 */
export function ApplePaySheet(props: { open: boolean; onClose: () => void }) {
  return (
    <StepsSheet
      {...props}
      label="Apple Pay"
      description="Dans l’app Raccourcis, une fois."
      steps={APPLE_PAY_STEPS}
      footnote="Apple Pay seulement, pas la carte physique."
    />
  )
}

/** « Siri et bouton Action » (#1018): the shortcut with no automation. */
export function SiriSheet(props: { open: boolean; onClose: () => void }) {
  return (
    <StepsSheet
      {...props}
      label="Siri et bouton Action"
      description="Dire ou taper un paiement."
      steps={SIRI_STEPS}
    />
  )
}
