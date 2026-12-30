import {
  VAULT_FLAP,
  VAULT_FOLDER_HEIGHT,
  VAULT_FOLDER_WIDTH,
  VAULT_IDLE_MS,
  VAULT_LEAVE_DELAY_MS,
  VAULT_LEAVE_MS,
  VAULT_OK_MS,
  VAULT_SHEET,
  VAULT_SHEETS,
  VAULT_SHEETS_FADE_MS,
  VAULT_SHEET_LAG,
} from '@capi/shared/vault-folder'
import type { VaultPhase } from '@capi/shared/vault-folder'
import {
  DownloadIcon,
  LockKeyholeIcon,
  LockKeyholeOpenIcon,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import { KIND_LOOK } from './DocumentDisc'

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
/** The idle rocking, to the transform in `--vault-peek` (globals.css). */
const ROCK = `vault-rock ${VAULT_IDLE_MS}ms ease-in-out infinite alternate`

const sheetAt = (lift: number) => `translateY(${lift}px)`
const flapAt = (angle: number) => `rotateX(${angle}deg)`

/** A part's place for the phase, rocking towards `peek` at rest. */
function pose(
  phase: VaultPhase,
  at: { rest: string; peek: string; open: string; lag?: number },
): CSSProperties {
  if (phase === 'closed')
    return {
      transform: at.rest,
      animation: ROCK,
      ['--vault-peek' as string]: at.peek,
    }
  // Over the open vault the folder arrives already open.
  if (phase === 'leaving') return { transform: at.open }
  // A keyframe, not a transition: leaving the rocking for a transition
  // jumped straight to the end in the browser.
  const lag = Math.round((at.lag ?? 0) * VAULT_OK_MS)
  return {
    transform: at.rest,
    animation: `vault-open ${VAULT_OK_MS - lag}ms ${EASE} ${lag}ms forwards`,
    ['--vault-open' as string]: at.open,
  }
}

/** A sheet's head, the block it becomes in small: its kind's disc, a line. */
function SheetHead({ kind }: { kind: (typeof VAULT_SHEETS)[number]['kind'] }) {
  const { icon: Icon, tone } = KIND_LOOK[kind]
  const { disc, line } = VAULT_SHEET
  return (
    <>
      <span
        className="absolute flex items-center justify-center rounded-full"
        style={{
          left: disc.left,
          top: disc.top,
          width: disc.size,
          height: disc.size,
          background: `color-mix(in oklab, ${tone} 18%, white)`,
          color: tone,
        }}
      >
        <Icon style={{ width: disc.icon, height: disc.icon }} />
      </span>
      <span className="bg-primary/20 absolute rounded-full" style={line} />
    </>
  )
}

/**
 * The closed vault: a blue folder whose sheets stick out, alone on the page
 * (the owner's « Dossier », 2026-12-28). At rest the sheets and the flap
 * rock; it stays so while the vault asks who is there; once it said yes the
 * flap falls open and the sheets rise; `leaving`, drawn over the open vault, sinks and fades while the
 * folders fly out of it. With « Réduire les animations » nothing rocks.
 * `mark` is what the flap carries: the padlock, or the arrow of « Mes
 * données », the same folder taken away (#1784), which never opens.
 */
export function VaultFolder({
  phase,
  mark = 'lock',
}: {
  phase: VaultPhase
  mark?: 'lock' | 'download'
}) {
  return (
    <div
      aria-hidden
      data-testid="vault-folder"
      data-phase={phase}
      className="vault-folder relative"
      style={{
        width: VAULT_FOLDER_WIDTH,
        height: VAULT_FOLDER_HEIGHT,
        perspective: 700,
        animation:
          phase === 'leaving'
            ? `vault-leave ${VAULT_LEAVE_MS}ms ${EASE} ${VAULT_LEAVE_DELAY_MS}ms both`
            : undefined,
      }}
    >
      <div className="absolute inset-x-0 top-[22px] bottom-0 rounded-[22px] bg-[color-mix(in_oklab,var(--primary)_80%,black)]">
        <div className="absolute -top-[22px] left-0 h-[44px] w-[96px] rounded-t-[16px] bg-[color-mix(in_oklab,var(--primary)_80%,black)]" />
      </div>
      {VAULT_SHEETS.map((sheet, index) => (
        <div
          key={sheet.kind}
          className="absolute bg-white shadow-[0_0_0_0.5px_rgb(15_23_42/0.08),0_-2px_8px_rgb(15_23_42/0.12)]"
          style={{
            left: VAULT_SHEET.left,
            top: VAULT_SHEET.top,
            width: VAULT_SHEET.width,
            height: VAULT_SHEET.height,
            borderRadius: VAULT_SHEET.radius,
            ...pose(phase, {
              rest: sheetAt(sheet.rest),
              peek: sheetAt(sheet.peek),
              open: sheetAt(sheet.out),
              lag: VAULT_SHEET_LAG[index],
            }),
            // The blocks take the sheets' place: the paper fades under them.
            ...(phase === 'leaving' && {
              animation: `vault-fade ${VAULT_SHEETS_FADE_MS}ms ease-out both`,
            }),
          }}
        >
          <SheetHead kind={sheet.kind} />
        </div>
      ))}
      <div
        className="bg-primary text-primary-foreground absolute inset-x-0 bottom-0 flex h-[128px] origin-bottom items-center justify-center rounded-[22px] shadow-[0_20px_30px_-20px_var(--primary)]"
        style={pose(phase, {
          rest: flapAt(0),
          peek: flapAt(VAULT_FLAP.rest),
          open: flapAt(VAULT_FLAP.open),
        })}
      >
        {/* The padlock opens first: it is why the flap falls. */}
        {mark === 'download' ? (
          <DownloadIcon className="size-[44px]" strokeWidth={2} />
        ) : phase === 'closed' ? (
          <LockKeyholeIcon className="size-[44px]" strokeWidth={2} />
        ) : (
          <LockKeyholeOpenIcon
            className="size-[44px]"
            strokeWidth={2}
            style={
              phase === 'ok'
                ? { animation: `vault-unlock 220ms ${EASE} both` }
                : undefined
            }
          />
        )}
      </div>
    </div>
  )
}
