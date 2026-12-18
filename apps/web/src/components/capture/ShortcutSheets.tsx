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

/** A gesture: a verb, then the word to tap in Raccourcis. */
type Do = { verb: string; tap: string }

type Step = {
  icon: ReactNode
  color: string
  say: string
  does: Do[]
  /** The lines to type in a Texte action, each one a variable. */
  lines?: string[]
}

/** A word to find and tap in Raccourcis. */
const Chip = ({ children }: { children: ReactNode }) => (
  <span className="bg-primary/12 text-primary inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold">
    {children}
  </span>
)

/** The Texte action's box: one variable per line, numbered. */
function TextLines({ lines }: { lines: string[] }) {
  return (
    <div className="bg-card space-y-1.5 rounded-2xl p-3 shadow-sm">
      {lines.map((line, i) => (
        <p key={line} className="flex items-center gap-2.5">
          <span className="text-muted-foreground w-3 text-xs font-semibold tabular-nums">
            {i + 1}
          </span>
          <Chip>{line}</Chip>
        </p>
      ))}
    </div>
  )
}

/** The steps as a line linking coloured discs, all on one screen. */
function Frieze({ steps }: { steps: Step[] }) {
  return (
    <ol className="space-y-[22px]">
      {steps.map((step, i) => (
        <li key={step.say} className="relative flex items-start gap-3.5">
          {i < steps.length - 1 && (
            <span
              aria-hidden
              className="bg-border absolute top-[56px] -bottom-[22px] left-[27px] w-0.5"
            />
          )}
          <IconDisc color={step.color} size="xl" className="shrink-0">
            {step.icon}
          </IconDisc>
          <div className="min-w-0 flex-1 space-y-2 pt-2">
            <p className="text-base font-semibold">{step.say}</p>
            {step.does.map((d) => (
              <p
                key={d.tap}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
              >
                <span className="text-muted-foreground">{d.verb}</span>
                <Chip>{d.tap}</Chip>
              </p>
            ))}
            {step.lines && <TextLines lines={step.lines} />}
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
    say: 'Nouvelle automatisation',
    does: [{ verb: 'Touchez', tap: '+' }],
  },
  {
    icon: <CreditCardIcon />,
    color: 'var(--chart-2)',
    say: 'Quand je paie',
    does: [
      { verb: 'Choisissez', tap: 'Transaction' },
      { verb: 'Cochez', tap: 'Vos cartes' },
      { verb: 'Sans rien demander :', tap: 'Exécuter immédiatement' },
    ],
  },
  {
    icon: <TypeIcon />,
    color: 'var(--chart-3)',
    say: 'Le paiement en texte',
    does: [{ verb: 'Ajoutez l’action', tap: 'Texte' }],
    lines: ['Montant', 'Marchand', 'Carte ou pass'],
  },
  {
    icon: <PlayIcon />,
    color: 'var(--chart-4)',
    say: 'L’envoyer à Capi',
    does: [
      { verb: 'Ajoutez l’action', tap: 'Exécuter le raccourci' },
      { verb: 'Choisissez', tap: 'Capi' },
    ],
  },
]

const SIRI_STEPS: Step[] = [
  {
    icon: <MicIcon />,
    color: 'var(--chart-1)',
    say: 'Siri',
    does: [
      { verb: 'Dites', tap: '«\u00a0Dis Siri, Capi\u00a0»' },
      { verb: 'Puis', tap: '8 € café' },
    ],
  },
  {
    icon: <SmartphoneIcon />,
    color: 'var(--chart-4)',
    say: 'Bouton Action',
    does: [
      { verb: 'Dans Réglages :', tap: 'Raccourci' },
      { verb: 'Choisissez', tap: 'Capi' },
    ],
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
