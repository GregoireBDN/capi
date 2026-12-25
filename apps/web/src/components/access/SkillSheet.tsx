import { Button, cn } from '@capi/ui'
import { SKILL_VERSION } from '@capi/shared'
import { CircleCheckIcon, DownloadIcon, RefreshCwIcon } from 'lucide-react'
import { formatCalendarDate } from '@capi/shared/money'
import type { SkillState } from '@capi/shared/assistants'
import { StepDialog } from './StepDialog'

/** Built from `skills/capi/` by `scripts/build-skill-zip.mjs` (#497). */
const SKILL_ZIP_URL = '/capi-skill.zip'

/** Whether claude.ai holds Capi's methods (#1057), above the steps. */
function SkillStatus({ skill }: { skill: SkillState }) {
  if (skill === 'none') return null
  const current = skill === 'current'
  const Icon = current ? CircleCheckIcon : RefreshCwIcon
  return (
    <p
      className={cn(
        'flex items-center gap-2 rounded-[14px] px-3 py-2.5 font-medium',
        current
          ? 'bg-success/15 text-success'
          : 'bg-warning/20 text-warning-foreground dark:text-warning',
      )}
    >
      <Icon aria-hidden className="size-[20px] shrink-0" />
      {current
        ? 'Votre Skill est à jour'
        : `Nouvelle version du ${formatCalendarDate(SKILL_VERSION.slice(0, 10))}`}
    </p>
  )
}

/**
 * « Le Skill Capi » (#497): the zip of the Skill (methods only, no access or
 * data) and the few steps to install it; the owner wants as little text as
 * possible.
 */
export function SkillSheet({
  open,
  skill,
  onClose,
}: {
  open: boolean
  /** The Skill Claude last reported (#1057). */
  skill: SkillState
  onClose: () => void
}) {
  return (
    <StepDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      label="Installer le Skill Capi"
      description="Les méthodes de Claude pour Capi."
      title="Le Skill Capi"
      action={
        <Button
          asChild
          variant="primary"
          className="min-h-11 flex-1 font-medium"
        >
          <a href={SKILL_ZIP_URL} download="capi-skill.zip">
            <DownloadIcon aria-hidden className="size-4" />
            Télécharger le Skill
          </a>
        </Button>
      }
    >
      <div className="space-y-4 text-sm">
        <SkillStatus skill={skill} />
        <ol className="list-decimal space-y-1 pl-5">
          <li>claude.ai › Paramètres › Fonctionnalités</li>
          {skill === 'old' && <li>Skills › «&nbsp;capi&nbsp;» › Supprimer</li>}
          <li>Skills › «&nbsp;Importer un skill&nbsp;» › ce fichier</li>
        </ol>
        <p className="text-muted-foreground">
          Claude Code&nbsp;: décompressez-le dans <code>~/.claude/skills/</code>
        </p>
      </div>
    </StepDialog>
  )
}
