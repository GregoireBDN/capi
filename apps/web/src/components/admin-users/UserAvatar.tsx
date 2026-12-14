import { IconDisc } from '@capi/ui'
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
    <IconDisc
      color={avatarColor(user)}
      size="xl"
      className={cn(
        'relative',
        size === 'lg' ? 'size-13 text-base' : 'text-sm',
      )}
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
    </IconDisc>
  )
}
