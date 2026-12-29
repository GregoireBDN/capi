import {
  Button,
  ConfirmDialog,
  Sheet,
  SheetBar,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ClockIcon,
  LinkIcon,
  PauseIcon,
  PlayIcon,
  RefreshCwIcon,
  Trash2Icon,
  WalletIcon,
  XIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import type { AdminUserDto } from '#/api/types.gen'
import { ReauthSheet } from '#/components/auth'
import {
  cancelInvitation,
  invitationErrorMessage,
  invitationKeys,
  resendInvitation,
} from '#/components/invitations'
import { useAuth } from '#/lib/auth-context'
import { needsReauth } from '#/lib/reauth'
import { InvitationLink } from './InvitationLink'
import { UserAvatar } from './UserAvatar'
import {
  adminErrorMessage,
  adminUsersKeys,
  reactivateUser,
  removeUser,
  suspendUser,
} from './queries'
import { accountsLabel, shortDay, signInLabel } from './user-labels'

/**
 * A user's sheet (#560): who, how many accounts, the last sign-in, and the
 * actions: « Suspendre » / « Réactiver » and « Supprimer » (confirmed, a
 * fresh session asked when the last sign-in is too old); for an invitation,
 * « Renvoyer » (« Nouveau lien » for one to share, #1693) and « Annuler », and when an expired one goes by itself
 * (#759). From the bottom on a phone.
 */
export function UserSheet({
  user,
  now,
  onClose,
}: {
  /** The user shown; `null` when closed. */
  user: AdminUserDto | null
  now: Date
  onClose: () => void
}) {
  const isMobile = useIsMobile()
  // Kept while the sheet animates out.
  const [shown, setShown] = useState<AdminUserDto | null>(user)
  useEffect(() => {
    if (user) setShown(user)
  }, [user])

  return (
    <Sheet
      open={user !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <SheetContent side={isMobile ? 'bottom' : 'center'}>
        {shown && <UserDetail user={shown} now={now} onDone={onClose} />}
      </SheetContent>
    </Sheet>
  )
}

function Line({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex min-h-11 items-center gap-3 text-sm [&_svg]:size-5">
      <span aria-hidden className="text-muted-foreground">
        {icon}
      </span>
      {children}
    </li>
  )
}

/** « Renvoyer » (« Nouveau lien » for one to share, #1693) and « Annuler ». */
function InvitationActions({
  user,
  renewed,
  busy,
  onAct,
}: {
  user: AdminUserDto
  /** Its new link is already shown. */
  renewed: boolean
  busy: boolean
  onAct: (action: 'resend' | 'cancel') => void
}) {
  const disabled = busy || !user.invitationId
  return (
    <>
      {!renewed && (
        <Button
          size="lg"
          className="min-w-max!"
          variant="secondary"
          disabled={disabled}
          iconStart={user.invitationShared ? <LinkIcon /> : <RefreshCwIcon />}
          onClick={() => onAct('resend')}
        >
          {user.invitationShared ? 'Nouveau lien' : 'Renvoyer'}
        </Button>
      )}
      <Button
        size="lg"
        variant="danger"
        outline
        disabled={disabled}
        iconStart={<XIcon />}
        onClick={() => onAct('cancel')}
      >
        Annuler
      </Button>
    </>
  )
}

function UserDetail({
  user,
  now,
  onDone,
}: {
  user: AdminUserDto
  now: Date
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const { user: admin } = useAuth()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [reauthOpen, setReauthOpen] = useState(false)
  /** The new link of a friend invited by one to share (#1693). */
  const [link, setLink] = useState<string | null>(null)

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all }),
      queryClient.invalidateQueries({ queryKey: invitationKeys.all }),
    ])

  const act = useMutation({
    mutationFn: async (
      action: 'suspend' | 'reactivate' | 'resend' | 'cancel',
    ) => {
      if (action === 'suspend') await suspendUser(user.id)
      if (action === 'reactivate') await reactivateUser(user.id)
      if (action === 'resend')
        setLink((await resendInvitation(user.invitationId!)).link)
      if (action === 'cancel') await cancelInvitation(user.invitationId!)
      return action
    },
    onSuccess: async (action) => {
      // The new link is on the screen, which says it.
      if (action === 'resend' && user.invitationShared) return refresh()
      toast.success(
        {
          suspend: `Compte suspendu · ${user.name}`,
          reactivate: `Compte réactivé · ${user.name}`,
          resend: 'Invitation renvoyée',
          cancel: 'Invitation annulée',
        }[action],
      )
      if (action === 'cancel') onDone()
      await refresh()
    },
    onError: (error, action) =>
      toast.error(
        action === 'resend' || action === 'cancel'
          ? invitationErrorMessage(error)
          : adminErrorMessage(error),
      ),
  })

  const remove = useMutation({
    mutationFn: () => removeUser(user.id),
    onSuccess: async () => {
      setConfirmOpen(false)
      toast.success(`Compte supprimé · ${user.name}`)
      onDone()
      await refresh()
    },
    onError: (error) => {
      if (needsReauth(error)) {
        setConfirmOpen(false)
        setReauthOpen(true)
      } else {
        toast.error(adminErrorMessage(error))
      }
    },
  })

  const invited = user.state === 'invited'
  const busy = act.isPending || remove.isPending

  return (
    <>
      <SheetBar
        title={
          <span className="flex items-center gap-2.5">
            <UserAvatar user={user} />
            <span className="min-w-0 truncate">{user.name}</span>
          </span>
        }
        description={user.email ?? 'Lien à partager'}
      />
      <div className="flex flex-col gap-4 px-4 pt-2 pb-5">
        <ul>
          {invited ? (
            <>
              <Line icon={<ClockIcon />}>
                {user.invitationExpiresAt &&
                Date.parse(user.invitationExpiresAt) > now.getTime()
                  ? `Lien valable jusqu’au ${shortDay(user.invitationExpiresAt)}`
                  : 'Lien expiré'}
              </Line>
              {/* Never accepted: it goes by itself 30 days after (#759). */}
              {user.invitationExpiresAt &&
                Date.parse(user.invitationExpiresAt) <= now.getTime() &&
                user.invitationRemovedAt && (
                  <Line icon={<Trash2Icon />}>
                    {`Retirée le ${shortDay(user.invitationRemovedAt)}`}
                  </Line>
                )}
            </>
          ) : (
            <>
              <Line icon={<WalletIcon />}>
                {accountsLabel(user.accounts ?? 0)}
              </Line>
              <Line
                icon={
                  user.state === 'suspended' ? <PauseIcon /> : <ClockIcon />
                }
              >
                {user.state === 'suspended'
                  ? 'Suspendu'
                  : signInLabel(user.lastSignInAt, now)}
              </Line>
            </>
          )}
        </ul>

        {link && <InvitationLink name={user.name} link={link} />}

        {/* Side by side, one under the other on the narrowest phones. */}
        <div className="flex flex-wrap gap-2.5 [&>*]:min-w-[140px] [&>*]:flex-1">
          {invited ? (
            <InvitationActions
              user={user}
              renewed={link !== null}
              busy={busy}
              onAct={(action) => act.mutate(action)}
            />
          ) : (
            <>
              {user.state === 'suspended' ? (
                <Button
                  size="lg"
                  variant="secondary"
                  disabled={busy}
                  iconStart={<PlayIcon />}
                  onClick={() => act.mutate('reactivate')}
                >
                  Réactiver
                </Button>
              ) : (
                <Button
                  size="lg"
                  variant="secondary"
                  disabled={busy}
                  iconStart={<PauseIcon />}
                  onClick={() => act.mutate('suspend')}
                >
                  Suspendre
                </Button>
              )}
              <ConfirmDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                onConfirm={() => remove.mutate()}
                title={`Supprimer ${user.name} ?`}
                description="Son compte et toutes ses données. Sans retour."
                confirmLabel="Supprimer"
                variant="danger"
                loading={remove.isPending}
                trigger={
                  <Button
                    size="lg"
                    variant="danger"
                    outline
                    disabled={busy}
                    iconStart={<Trash2Icon />}
                  >
                    Supprimer
                  </Button>
                }
              />
            </>
          )}
        </div>

        {admin && (
          <ReauthSheet
            open={reauthOpen}
            onOpenChange={setReauthOpen}
            email={admin.email}
            purpose={`supprimer ${user.name}`}
            continueLabel="Supprimer"
            continueDescription="Dernière étape : son compte et toutes ses données seront supprimés."
            continueVariant="danger"
            onContinue={() => {
              setReauthOpen(false)
              remove.mutate()
            }}
          />
        )}
      </div>
    </>
  )
}
