import { Fact, FactList, ItemRow } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { ClockIcon, HourglassIcon, PauseIcon, WalletIcon } from 'lucide-react'
import type { AdminUserDto } from '#/api/types.gen'
import { UserAvatar } from './UserAvatar'
import { shortAge, shortDay } from './user-labels'

/** What a row says under the name, as icons and a figure or a date. */
function UserFacts({ user, now }: { user: AdminUserDto; now: Date }) {
  if (user.state === 'invited') {
    const expired =
      user.invitationExpiresAt !== null &&
      Date.parse(user.invitationExpiresAt) <= now.getTime()
    return (
      <FactList layout="inline">
        <Fact label="Invité" icon={<HourglassIcon aria-hidden />}>
          {expired
            ? 'lien expiré'
            : user.invitationExpiresAt
              ? `invité · ${shortDay(user.invitationExpiresAt)}`
              : 'invité'}
        </Fact>
      </FactList>
    )
  }
  return (
    <FactList layout="inline">
      {user.state === 'suspended' && (
        <Fact label="État" icon={<PauseIcon aria-hidden />}>
          suspendu
        </Fact>
      )}
      {user.state === 'active' && user.accounts !== null && (
        <Fact label="Comptes" icon={<WalletIcon aria-hidden />}>
          {user.accounts}
        </Fact>
      )}
      {user.state === 'active' && (
        <Fact label="Dernière connexion" icon={<ClockIcon aria-hidden />}>
          {user.lastSignInAt ? shortAge(user.lastSignInAt, now) : 'jamais'}
        </Fact>
      )}
    </FactList>
  )
}

/** An account in the list: who, its state as a dot and icons. */
export function UserRow({
  user,
  now,
  onOpen,
}: {
  user: AdminUserDto
  now: Date
  /** Opens the user's sheet; none on the admin's own row. */
  onOpen?: () => void
}) {
  return (
    <li>
      <ItemRow
        className="min-h-15 rounded-control px-2.5"
        leading={<UserAvatar user={user} />}
        title={
          <span
            className={cn(
              'flex min-w-0 items-center gap-2',
              user.state === 'invited' && 'text-muted-foreground',
            )}
          >
            <span className="truncate">{user.name}</span>
            {user.role === 'admin' && (
              <span className="bg-primary/12 text-primary shrink-0 rounded-full px-2 py-0.5 text-[0.6rem] font-semibold">
                Admin
              </span>
            )}
          </span>
        }
        subtitle={<UserFacts user={user} now={now} />}
        {...(onOpen
          ? { onClick: onOpen, 'aria-label': `${user.name}, ouvrir` }
          : {})}
      />
    </li>
  )
}
