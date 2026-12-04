import { Button, Skeleton } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import {
  CircleAlertIcon,
  CircleCheckIcon,
  ChevronRightIcon,
  ClockIcon,
  HourglassIcon,
  MailIcon,
  PauseIcon,
  UserPlusIcon,
  WalletIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import type { AdminUserDto } from '#/api/types.gen'
import { initials } from '#/components/app-shell/initials'
import { EmailsSheet } from './EmailsSheet'
import { InviteSheet } from './InviteSheet'
import { UserSheet } from './UserSheet'
import { adminUsersQuery, emailStatusQuery } from './queries'
import { avatarColor, shortAge, shortDay } from './user-labels'

/**
 * Réglages › Utilisateurs (#560, the owner's « A · Liste + feuille »): one
 * row per account, its state as a dot and icons, a tap opening its sheet
 * with « Suspendre » and « Supprimer »; « Inviter » on top, the emails as
 * one row under the list. Counts only, never anyone's data (ADR 0009).
 */
export function UsersAdminPage() {
  const users = useQuery(adminUsersQuery)
  const emails = useQuery(emailStatusQuery)
  const [openId, setOpenId] = useState<string | null>(null)
  const [inviting, setInviting] = useState(false)
  const [emailsOpen, setEmailsOpen] = useState(false)
  const now = new Date()
  const opened = users.data?.find((user) => user.id === openId) ?? null

  return (
    <div className="space-y-5">
      <Button
        size="lg"
        fullWidth
        iconStart={<UserPlusIcon />}
        onClick={() => setInviting(true)}
      >
        Inviter
      </Button>

      <ul aria-label="Utilisateurs" className="glass-card rounded-card p-1">
        {users.isPending
          ? [0, 1].map((i) => (
              <li key={i} className="flex min-h-15 items-center gap-3 px-2.5">
                <Skeleton className="size-10 rounded-full" />
                <Skeleton className="h-4 w-32" />
              </li>
            ))
          : users.data?.map((user) => (
              <UserRow
                key={user.id}
                user={user}
                now={now}
                onOpen={user.you ? undefined : () => setOpenId(user.id)}
              />
            ))}
      </ul>

      <div className="glass-card rounded-card p-1">
        <button
          type="button"
          onClick={() => setEmailsOpen(true)}
          className="hover:bg-muted/60 focus-visible:ring-ring/50 rounded-control flex min-h-15 w-full items-center gap-3 px-2.5 py-2 text-left outline-none focus-visible:ring-[3px]"
        >
          <span
            aria-hidden
            className={cn(
              'grid size-10 shrink-0 place-items-center rounded-full [&_svg]:size-5',
              emails.data?.configured === false
                ? 'bg-warning/15 text-warning'
                : 'bg-success/12 text-success',
            )}
          >
            <MailIcon />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Emails</span>
            <span className="text-muted-foreground block truncate text-xs">
              {emails.data?.from ?? (emails.data ? 'Pas configuré' : '\u00a0')}
            </span>
          </span>
          {emails.data &&
            (emails.data.configured ? (
              <CircleCheckIcon
                aria-label="Configuré"
                className="text-success size-5 shrink-0"
              />
            ) : (
              <CircleAlertIcon
                aria-label="Pas configuré"
                className="text-warning size-5 shrink-0"
              />
            ))}
        </button>
      </div>

      <InviteSheet open={inviting} onOpenChange={setInviting} />
      <UserSheet user={opened} now={now} onClose={() => setOpenId(null)} />
      <EmailsSheet open={emailsOpen} onOpenChange={setEmailsOpen} />
    </div>
  )
}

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

/** One fact under the name: an icon and a word or a figure. */
function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap [&_svg]:size-3.5">
      {icon}
      {children}
    </span>
  )
}

/** What a row says under the name, as icons and a figure or a date. */
export function UserFacts({ user, now }: { user: AdminUserDto; now: Date }) {
  if (user.state === 'invited') {
    const expired =
      user.invitationExpiresAt !== null &&
      Date.parse(user.invitationExpiresAt) <= now.getTime()
    return (
      <Fact icon={<HourglassIcon aria-label="Invité" />}>
        {expired
          ? 'lien expiré'
          : user.invitationExpiresAt
            ? `invité · ${shortDay(user.invitationExpiresAt)}`
            : 'invité'}
      </Fact>
    )
  }
  return (
    <>
      {user.state === 'suspended' && (
        <Fact icon={<PauseIcon aria-hidden />}>suspendu</Fact>
      )}
      {user.state === 'active' && user.accounts !== null && (
        <Fact icon={<WalletIcon aria-label="Comptes" />}>{user.accounts}</Fact>
      )}
      {user.state === 'active' && (
        <Fact icon={<ClockIcon aria-label="Dernière connexion" />}>
          {user.lastSignInAt ? shortAge(user.lastSignInAt, now) : 'jamais'}
        </Fact>
      )}
    </>
  )
}

function UserRow({
  user,
  now,
  onOpen,
}: {
  user: AdminUserDto
  now: Date
  /** Opens the user's sheet; none on the admin's own row. */
  onOpen?: () => void
}) {
  const body = (
    <>
      <UserAvatar user={user} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span
            className={cn(
              'truncate font-medium',
              user.state === 'invited' && 'text-muted-foreground',
            )}
          >
            {user.name}
          </span>
          {user.role === 'admin' && (
            <span className="bg-primary/12 text-primary shrink-0 rounded-full px-2 py-0.5 text-[0.6rem] font-semibold">
              Admin
            </span>
          )}
        </span>
        <span className="text-muted-foreground mt-0.5 flex items-center gap-2.5 text-xs">
          <UserFacts user={user} now={now} />
        </span>
      </span>
    </>
  )
  const row = 'flex min-h-15 w-full items-center gap-3 px-2.5 py-2 text-left'
  return (
    <li>
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`${user.name}, ouvrir`}
          className={cn(
            row,
            'hover:bg-muted/60 focus-visible:ring-ring/50 rounded-control outline-none focus-visible:ring-[3px]',
          )}
        >
          {body}
          <ChevronRightIcon
            aria-hidden
            className="text-muted-foreground size-4 shrink-0"
          />
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  )
}
