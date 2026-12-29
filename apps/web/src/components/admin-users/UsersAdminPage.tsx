import { Button, Skeleton } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import {
  CircleAlertIcon,
  CircleCheckIcon,
  MailIcon,
  UserPlusIcon,
} from 'lucide-react'
import { useState } from 'react'
import { EmailsSheet } from './EmailsSheet'
import { InviteSheet } from './InviteSheet'
import { UserRow } from './UserRow'
import { UserSheet } from './UserSheet'
import { adminUsersQuery, emailStatusQuery } from './queries'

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

      <ul aria-label="Utilisateurs" className="card-surface rounded-card p-1">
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

      <div className="card-surface rounded-card p-1">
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
