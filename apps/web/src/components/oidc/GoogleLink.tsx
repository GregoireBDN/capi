import { googleLinkWords } from '@capi/shared/security'
import { CheckIcon, PlusIcon } from 'lucide-react'
import { cn } from '@capi/ui/lib/utils'
import { GoogleIcon } from '#/components/auth'
import { StuckDiscs } from '#/components/brand'

/**
 * Sécurité › « Google » in one picture (#1520, the owner's « Pastilles
 * collées » and « Google en attente »), the phone app's own: Capi's disc in
 * front of Google's, stuck together. While nothing is linked Google's disc
 * is pale and a blue « + » sits under the joint; once linked it lights up
 * and the « + » becomes a ✓. Nothing moves between the two states. Sizes
 * are in px: the picture is the same on a phone and on a computer.
 */
export function GoogleLink({ linkedAt }: { linkedAt: string | null }) {
  const { linked, state, about } = googleLinkWords(linkedAt)
  const Sign = linked ? CheckIcon : PlusIcon
  return (
    <div className="flex flex-col items-center gap-[10px] py-[6px]">
      <StuckDiscs
        other={
          <GoogleIcon className={cn('size-[50px]', !linked && 'opacity-45')} />
        }
        otherClassName={linked ? 'card-surface' : 'track-surface'}
        sign={<Sign strokeWidth={3.5} />}
      />
      <p className="flex flex-col items-center gap-[2px] text-center">
        <span className="text-[26px] leading-tight font-semibold">{state}</span>
        <span className="text-muted-foreground text-[16px]">{about}</span>
      </p>
    </div>
  )
}
