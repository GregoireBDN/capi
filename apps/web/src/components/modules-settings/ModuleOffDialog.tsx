import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@capi/ui'
import { MODULE_GLYPHS, moduleTone } from '@capi/shared/module-settings'
import { MODULES } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { PowerOffIcon } from 'lucide-react'
import { SettingsTile } from '#/components/settings'

/**
 * Before a parent takes its children off with it (ADR 0013 § 4, #981): the
 * icons of what goes off, greyed, rather than a sentence (the owner:
 * « plus visuel »). Nothing is deleted.
 */
export function ModuleOffDialog({
  module,
  taken,
  onConfirm,
  onCancel,
}: {
  /** The module being switched off; null when closed. */
  module: ModuleId | null
  /** What goes off with it. */
  taken: readonly ModuleId[]
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Dialog open={module !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle className="text-balance">
            {module && <>Éteindre {MODULES[module].label}&nbsp;?</>}
          </DialogTitle>
          <DialogDescription>Rien n’est effacé.</DialogDescription>
        </DialogHeader>
        <ul
          aria-label="S’éteint aussi"
          className="flex flex-wrap justify-center gap-x-2 gap-y-3 py-1"
        >
          {taken.map((id) => (
            <li
              key={id}
              className="flex w-[88px] flex-col items-center gap-1.5 text-center"
            >
              <span className="relative">
                <SettingsTile
                  glyph={MODULE_GLYPHS[id]}
                  tone={moduleTone(id)}
                  off
                  className="size-[48px] [&_svg]:size-[28px]"
                />
                <span
                  aria-hidden
                  className="bg-card text-muted-foreground raised-surface absolute -right-1.5 -bottom-1.5 flex size-[22px] items-center justify-center rounded-full [&_svg]:size-[13px]"
                >
                  <PowerOffIcon />
                </span>
              </span>
              <span className="text-muted-foreground text-xs leading-tight text-balance break-normal hyphens-none">
                {MODULES[id].label}
              </span>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary" outline>
              Annuler
            </Button>
          </DialogClose>
          <Button variant="primary" onClick={onConfirm}>
            Éteindre
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
