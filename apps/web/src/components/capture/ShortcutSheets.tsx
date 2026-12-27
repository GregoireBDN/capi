import { Button, IconDisc } from '@capi/ui'
import { CAPTURE_WORDS, SHORTCUTS_APP } from '@capi/shared/capture-setup'
import type { SetupGuide, SetupStep } from '@capi/shared/capture-setup'
import type { ReactNode } from 'react'
import { StepDialog } from '#/components/access'
import { SETUP_COLORS, SetupGlyph } from './setup-icons'

/*
 * The steps the owner follows on his iPhone (#1018). He refused iOS words
 * in rows, then one screen per step with Suivant and drawn iPhone screens
 * (2026-12-18), and chose « A · Frise »: every step on one panel, a line
 * linking coloured discs, a few words each and the words to tap in
 * Raccourcis as blue chips.
 */

/** A word to find and tap in Raccourcis. */
const Chip = ({ children }: { children: ReactNode }) => (
  <span className="bg-primary/12 text-primary inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold">
    {children}
  </span>
)

/** The Texte action's box: one variable per line, numbered. */
function TextLines({ lines }: { lines: readonly string[] }) {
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
function Frieze({ steps }: { steps: readonly SetupStep[] }) {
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
          <IconDisc
            color={SETUP_COLORS[step.tone]}
            size="xl"
            className="shrink-0"
          >
            <SetupGlyph icon={step.icon} />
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

/**
 * One thing to set up on the iPhone, its steps on one panel: the Apple Pay
 * automation the owner makes once for his cards (iOS cannot install it for
 * him), Siri and the Action button, or the share sheet's « Capi · capture »
 * for a screenshot or a receipt (#1020). The words are `CAPTURE_GUIDES`,
 * shared with the phone app (#1503).
 */
export function GuideSheet({
  guide,
  open,
  onClose,
}: {
  guide: SetupGuide
  open: boolean
  onClose: () => void
}) {
  return (
    <StepDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      label={guide.title}
      description={guide.description}
      title={guide.title}
      action={
        <Button asChild size="lg" className="w-full">
          <a href={SHORTCUTS_APP}>{CAPTURE_WORDS.openShortcuts}</a>
        </Button>
      }
    >
      <div className="pt-2">
        <Frieze steps={guide.steps} />
      </div>
    </StepDialog>
  )
}
