import { cn } from '@capi/ui'
import { CheckIcon, MicIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { StepDialog } from '#/components/access'

/*
 * The steps the owner follows on his iPhone (#1018). He found a line of
 * iOS words in pills unreadable (2026-12-18): each step is now one short
 * sentence over a drawing of the screen it happens on, what to tap in
 * blue.
 */

/** A drawn iPhone screen: its title, then its rows. */
function Screen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div
      aria-hidden
      className="bg-background mx-auto w-full max-w-[15rem] space-y-1.5 rounded-[1.1rem] p-2.5 shadow-sm ring-1 ring-[color-mix(in_oklch,var(--foreground)_10%,transparent)]"
    >
      <p className="px-1 pb-0.5 text-[0.7rem] font-bold">{title}</p>
      {children}
    </div>
  )
}

/** A row of a drawn screen; `tap` is the one to tap, in blue. */
function Row({
  children,
  tap = false,
  end,
}: {
  children: ReactNode
  tap?: boolean
  end?: ReactNode
}) {
  return (
    <div
      className={cn(
        'flex min-h-7 items-center gap-1.5 rounded-lg px-2 text-[0.65rem]',
        tap
          ? 'bg-primary text-primary-foreground font-semibold'
          : 'bg-card text-foreground',
      )}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {end}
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
function Action({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="bg-card space-y-1 rounded-lg p-2 text-[0.65rem]">
      <p className="text-muted-foreground font-semibold">{name}</p>
      {children}
    </div>
  )
}

/** One step: its number and sentence, then the screen it happens on. */
function Steps({ steps }: { steps: { say: string; screen: ReactNode }[] }) {
  return (
    <ol className="space-y-3">
      {steps.map((step, i) => (
        <li key={step.say} className="glass-card rounded-card space-y-3 p-3.5">
          <p className="flex items-start gap-2.5 font-semibold">
            <span
              aria-hidden
              className="bg-primary text-primary-foreground grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold"
            >
              {i + 1}
            </span>
            <span className="pt-0.5">{step.say}</span>
          </p>
          {step.screen}
        </li>
      ))}
    </ol>
  )
}

const Check = () => <CheckIcon className="size-3" strokeWidth={3} />

/**
 * « Apple Pay » (#1018): the Wallet automation the owner makes once for his
 * cards (iOS cannot install it for him). It hands the payment's text to
 * the « Capi » shortcut, which sends it to Capi.
 */
export function ApplePaySheet({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  return (
    <StepDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      label="Apple Pay"
      description="Dans l’app Raccourcis, une fois."
      title="Apple Pay"
    >
      <div className="space-y-4">
        <Steps
          steps={[
            {
              say: 'Raccourcis › Automatisation › +, puis Transaction',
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
              say: 'Cochez vos cartes et «\u00a0Exécuter immédiatement\u00a0»',
              screen: (
                <Screen title="Transaction">
                  <Row tap end={<Check />}>
                    Votre carte
                  </Row>
                  <Row>Autre carte</Row>
                  <Row tap end={<Check />}>
                    Exécuter immédiatement
                  </Row>
                </Screen>
              ),
            },
            {
              say: 'Action «\u00a0Texte\u00a0»\u00a0: Montant, Marchand, Carte, une ligne chacun',
              screen: (
                <Screen title="Nouvelle automatisation vide">
                  <Action name="Texte">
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
              say: 'Action «\u00a0Exécuter le raccourci\u00a0»\u00a0: Capi, avec le Texte',
              screen: (
                <Screen title="Nouvelle automatisation vide">
                  <Action name="Texte">
                    <p>
                      <Token>Montant</Token> …
                    </p>
                  </Action>
                  <Action name="Exécuter le raccourci">
                    <p className="leading-loose">
                      Exécuter <Token>Capi</Token> avec <Token>Texte</Token>
                    </p>
                  </Action>
                </Screen>
              ),
            },
          ]}
        />
        <p className="text-muted-foreground px-1 text-sm">
          Apple Pay seulement, pas la carte physique.
        </p>
      </div>
    </StepDialog>
  )
}

/** « Siri et bouton Action » (#1018): the shortcut with no automation. */
export function SiriSheet({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  return (
    <StepDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      label="Siri et bouton Action"
      description="Dire ou taper un paiement."
      title="Siri et bouton Action"
    >
      <Steps
        steps={[
          {
            say: '«\u00a0Dis Siri, Capi\u00a0», puis le montant et le lieu',
            screen: (
              <Screen title="Siri">
                <Row end={<MicIcon className="size-3" />}>Combien, et où ?</Row>
                <Row tap>8 € café</Row>
                <Row>23,50 boulangerie</Row>
              </Screen>
            ),
          },
          {
            say: 'Ou le bouton Action : Réglages › Bouton Action › Raccourci › Capi',
            screen: (
              <Screen title="Bouton Action">
                <Row>Silencieux</Row>
                <Row>Appareil photo</Row>
                <Row tap>Raccourci : Capi</Row>
              </Screen>
            ),
          },
        ]}
      />
    </StepDialog>
  )
}
