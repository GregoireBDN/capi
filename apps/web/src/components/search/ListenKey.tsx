import { SquareIcon, Volume2Icon } from 'lucide-react'
import { cn } from '@capi/ui'
import { LISTEN } from '@capi/shared/answer-reader'

/** A small disc beside an answer. */
export const BESIDE =
  'touch-hitbox focus-visible:ring-ring/85 relative grid size-[36px] shrink-0 place-items-center rounded-full outline-none focus-visible:ring-3 [&_svg]:size-[18px]'
export const BESIDE_PALE =
  'bg-primary/10 text-primary active:bg-primary/20 md:hover:bg-primary/15'

/** « Écouter » (#1677), beside an answer; solid while it is read. */
export function ListenKey({
  isReading,
  onPress,
}: {
  isReading: boolean
  onPress: () => void
}) {
  const label = isReading ? LISTEN.stop : LISTEN.start
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onPress}
      className={cn(BESIDE, isReading ? 'key-primary' : BESIDE_PALE)}
    >
      {isReading ? (
        <SquareIcon aria-hidden className="size-[14px]! fill-current" />
      ) : (
        <Volume2Icon aria-hidden />
      )}
    </button>
  )
}
