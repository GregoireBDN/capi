import { Button, IconDisc } from '@capi/ui'
import {
  CreditCardIcon,
  MicIcon,
  PlayIcon,
  SmartphoneIcon,
  TypeIcon,
  ZapIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { StepDialog } from '#/components/access'

/*
 * The steps the owner follows on his iPhone (#1018). He refused iOS words
 * in rows, then one screen per step with Suivant and drawn iPhone screens
 * (2026-12-18), and chose « A · Frise »: every step on one panel, a line
 * linking coloured discs, a few words each and the words to tap in
 * Raccourcis as blue chips.
 */

type Step = { icon: ReactNode; color: string; say: string; chips: string[] }

/** A word to find and tap in Raccourcis. */
const Chip = ({ children }: { children: ReactNode }) => (
  <span className="bg-primary/12 text-primary inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold">
    {children}
  </span>
)

/** The steps as a line linking coloured discs, all on one screen. */
function Frieze({ steps }: { steps: Step[] }) {
  return (
    <ol className="space-y-[20px]">
      {steps.map((step, i) => (
        <li key={step.say} className="relative flex items-start gap-3.5">
          {i < steps.length - 1 && (
            <span
              aria-hidden
              className="bg-border absolute top-[56px] -bottom-[20px] left-[27px] w-0.5"
            />
          )}
          <IconDisc color={step.color} size="xl" className="shrink-0">
            {step.icon}
          </IconDisc>
          <div className="min-w-0 space-y-1.5 pt-2">
            <p className="text-base font-semibold">{step.say}</p>
            <div className="flex flex-wrap gap-1.5">
              {step.chips.map((chip) => (
                <Chip key={chip}>{chip}</Chip>
              ))}
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}

function StepsSheet({
  open,
  onClose,
  label,
  description,
  steps,
}: {
  open: boolean
  onClose: () => void
  label: string
  description: string
  steps: Step[]
}) {
  return (
    <StepDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      label={label}
      description={description}
      title={label}
      action={
        <Button asChild size="lg" className="w-full">
          <a href="shortcuts://">Ouvrir Raccourcis</a>
        </Button>
      }
    >
      <div className="pt-2">
        <Frieze steps={steps} />
      </div>
    </StepDialog>
  )
}

const APPLE_PAY_STEPS: Step[] = [
  {
    icon: <ZapIcon />,
    color: 'var(--chart-1)',
    say: 'Automatisation',
    chips: ['+'],
  },
  {
    icon: <CreditCardIcon />,
    color: 'var(--chart-2)',
    say: 'Transaction',
    chips: ['Vos cartes', 'Immédiatement'],
  },
  {
    icon: <TypeIcon />,
    color: 'var(--chart-3)',
    say: 'Action Texte',
    chips: ['Montant', 'Marchand', 'Carte'],
  },
  {
    icon: <PlayIcon />,
    color: 'var(--chart-4)',
    say: 'Exécuter le raccourci',
    chips: ['Capi'],
  },
]

const SIRI_STEPS: Step[] = [
  {
    icon: <MicIcon />,
    color: 'var(--chart-1)',
    say: '«\u00a0Dis Siri, Capi\u00a0»',
    chips: ['8 € café'],
  },
  {
    icon: <SmartphoneIcon />,
    color: 'var(--chart-4)',
    say: 'Bouton Action',
    chips: ['Raccourci', 'Capi'],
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
