import type { ReactNode } from 'react'
import { StepDialog } from '#/components/access'

/** A word the owner taps in iOS, as a grey pill. */
function Ios({ children }: { children: ReactNode }) {
  return (
    <span className="bg-muted rounded-md px-1.5 py-0.5 text-[0.85em] leading-loose font-semibold box-decoration-clone">
      {children}
    </span>
  )
}

const Then = () => (
  <span aria-hidden className="text-muted-foreground px-0.5">
    ›
  </span>
)

/** A step's second line: what goes with the words to tap. */
const Hint = ({ children }: { children: ReactNode }) => (
  <span className="text-muted-foreground mt-1 block">{children}</span>
)

/** Numbered steps, each its own card: the iOS words in pills. */
function Steps({ steps }: { steps: ReactNode[] }) {
  return (
    <ol className="space-y-2.5">
      {steps.map((step, i) => (
        <li
          key={i}
          className="glass-card rounded-card flex items-center gap-3 p-3"
        >
          <span
            aria-hidden
            className="bg-primary/15 text-primary grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold"
          >
            {i + 1}
          </span>
          <p className="min-w-0 text-sm leading-relaxed">{step}</p>
        </li>
      ))}
    </ol>
  )
}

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
      description="L’automatisation qui envoie chaque paiement à Capi."
      title="Apple Pay"
    >
      <div className="space-y-4">
        <Steps
          steps={[
            <>
              <Ios>Raccourcis</Ios> <Then /> <Ios>Automatisation</Ios> <Then />{' '}
              <Ios>+</Ios> <Then /> <Ios>Transaction</Ios>
            </>,
            <>
              Vos cartes, puis <Ios>Exécuter immédiatement</Ios>
            </>,
            <>
              <Ios>Texte</Ios>
              <Hint>Montant, Marchand, Carte ou pass : un par ligne</Hint>
            </>,
            <>
              <Ios>Exécuter le raccourci</Ios> <Then /> <Ios>Capi</Ios>
              <Hint>Entrée : le texte</Hint>
            </>,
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
      <div className="space-y-4">
        <Steps
          steps={[
            <>
              «&nbsp;Dis Siri, Capi&nbsp;», puis <Ios>8 € café</Ios>
            </>,
            <>
              <Ios>Réglages</Ios> <Then /> <Ios>Bouton Action</Ios> <Then />{' '}
              <Ios>Raccourci</Ios> <Then /> <Ios>Capi</Ios>
            </>,
          ]}
        />
        <p className="flex flex-wrap gap-1.5 px-1 text-sm">
          <Ios>café 8</Ios> <Ios>23,50 boulangerie</Ios>{' '}
          <Ios>12 $ taxi</Ios>
        </p>
      </div>
    </StepDialog>
  )
}
