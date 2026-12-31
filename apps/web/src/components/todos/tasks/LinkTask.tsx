import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { TaskCard, TaskKey } from '../TaskCard'

/** A task done on its own page: what it is, and the key that opens it. */
export function LinkTask({
  sub,
  figure,
  label,
  link,
}: {
  sub?: string
  figure?: string
  label: string
  link: LinkProps
}) {
  return (
    <TaskCard sub={sub} figure={figure}>
      <OpenKey label={label} link={link} />
    </TaskCard>
  )
}

export function OpenKey({ label, link }: { label: string; link: LinkProps }) {
  return (
    <TaskKey asChild className="w-full">
      <Link {...link}>{label}</Link>
    </TaskKey>
  )
}
