import {
  VAULT_FLAP,
  VAULT_FOLDER_HEIGHT,
  VAULT_FOLDER_WIDTH,
  VAULT_IDLE_MS,
  VAULT_LEAVE_DELAY_MS,
  VAULT_LEAVE_MS,
  VAULT_OK_MS,
  VAULT_SHEETS,
  VAULT_SHEETS_FADE_MS,
  VAULT_SHEET_LAG,
} from '@capi/shared/vault-folder'
import type { VaultPhase } from '@capi/shared/vault-folder'
import { LockKeyholeIcon, LockKeyholeOpenIcon } from 'lucide-react'
import type { CSSProperties } from 'react'

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
/** The idle rocking, to the transform in `--vault-peek` (globals.css). */
const ROCK = `vault-rock ${VAULT_IDLE_MS}ms ease-in-out infinite alternate`
const LINES = [18, 36, 54]

const sheetAt = ([tilt, lift]: readonly [number, number]) =>
  `translateY(${lift}px) rotate(${tilt}deg)`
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

/**
 * The closed vault: a blue folder whose sheets stick out, alone on the page
 * (the owner's « Dossier », 2026-12-28). At rest the sheets and the flap
 * rock; it stays so while the vault asks who is there; once it said yes the
 * flap falls open and the sheets rise; `leaving`, drawn over the open vault, sinks and fades while the
 * folders fly out of it. With « Réduire les animations » nothing rocks.
 */
export function VaultFolder({ phase }: { phase: VaultPhase }) {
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
          key={index}
          className="absolute inset-x-[24px] top-[36px] h-[130px] origin-bottom rounded-[12px] bg-white shadow-sm"
          style={{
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
          {LINES.map((line) => (
            <span
              key={line}
              className="bg-primary/20 absolute right-[40px] left-[16px] h-[8px] rounded-full"
              style={{ top: line }}
            />
          ))}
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
        {phase === 'closed' ? (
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
