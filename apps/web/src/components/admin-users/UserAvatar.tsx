import { cn } from '@capi/ui/lib/utils'
import type { AdminUserDto } from '#/api/types.gen'
import { initials } from '#/components/app-shell'
import { avatarColor } from './user-labels'

/** The avatar: initials on the user's colour, the state as a dot. */
export function UserAvatar({
  user,
  size = 'md',
}: {
  user: AdminUserDto
  size?: 'md' | 'lg'
}) {
  const dot =
    user.state === 'active'
      ? 'bg-success'
      : user.state === 'suspended'
        ? 'bg-warning'
        : null
  return (
    <span
      aria-hidden
      className={cn(
        'relative grid shrink-0 place-items-center rounded-full font-semibold text-white',
        size === 'lg' ? 'size-13 text-base' : 'size-10 text-sm',
      )}
      style={{ backgroundColor: avatarColor(user) }}
    >
      {initials(user.name)}
      {dot && size === 'md' && (
        <span
          className={cn(
            'ring-card absolute -right-px -bottom-px size-3 rounded-full ring-2',
            dot,
          )}
        />
      )}
    </span>
  )
}
