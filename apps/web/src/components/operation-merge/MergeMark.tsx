import { MergeIcon } from 'lucide-react'

/** Between two cards: what is above becomes what is under. */
export function MergeMark() {
  return (
    <span
      aria-hidden
      className="bg-primary text-primary-foreground relative z-1 mx-auto -my-2 grid size-[42px] place-items-center rounded-full"
    >
      <MergeIcon className="size-[21px]" />
    </span>
  )
}
