import { ChevronRightIcon } from 'lucide-react'

/**
 * « Vos relevés vont jusqu’au 19 décembre »: between two messages, once a
 * conversation (`statementsLine`); a tap opens Relevés.
 */
export function StatementsLine({
  words,
  onOpen,
}: {
  words: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="text-primary touch-hitbox focus-visible:ring-ring/85 bubble-in relative flex min-h-[28px] items-center gap-[2px] self-center rounded-[10px] px-[8px] text-[14px] font-medium outline-none focus-visible:ring-3"
    >
      {words}
      <ChevronRightIcon aria-hidden className="size-[16px] shrink-0" />
    </button>
  )
}
