import { Button, ConfirmDialog, Sheet, SheetBar, useIsMobile } from '@capi/ui'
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
import { FormSheetBody, HalfSheetContent } from '#/components/sheets'
import { useAuth } from '#/lib/auth-context'
import { needsReauth } from '#/lib/reauth'
import { InvitationLink } from './InvitationLink'
import { TesterSwitch } from './TesterSwitch'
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
  about,
  avatar,
  light,
  children,
}: {
  /** The user shown; `null` when closed. */
  user: AdminUserDto | null
  now: Date
  onClose: () => void
  /** Under the name, in place of the email; empty for nothing (#1683). */
  about?: string
  /** In place of the account's own: a tester's colour of the charts. */
  avatar?: ReactNode
  /** The admin site's: « Supprimer » as a quiet line, no « Suspendre ». */
  light?: boolean
  /** In place of the accounts and the last sign-in: a tester's days. */
  children?: ReactNode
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
      <HalfSheetContent isMobile={isMobile}>
        {shown && (
          <UserDetail
            user={shown}
            now={now}
            about={about}
            avatar={avatar}
            light={light}
            onDone={onClose}
          >
            {children}
          </UserDetail>
        )}
      </HalfSheetContent>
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

/** What the account says of itself: its invitation, or how it is used. */
function UserLines({ user, now }: { user: AdminUserDto; now: Date }) {
  const expiresAt = user.invitationExpiresAt
  if (user.state !== 'invited')
    return (
      <ul>
        <Line icon={<WalletIcon />}>{accountsLabel(user.accounts ?? 0)}</Line>
        <Line icon={user.state === 'suspended' ? <PauseIcon /> : <ClockIcon />}>
          {user.state === 'suspended'
            ? 'Suspendu'
            : signInLabel(user.lastSignInAt, now)}
        </Line>
      </ul>
    )
  const live = expiresAt !== null && Date.parse(expiresAt) > now.getTime()
  return (
    <ul>
      <Line icon={<ClockIcon />}>
        {live ? `Lien valable jusqu’au ${shortDay(expiresAt)}` : 'Lien expiré'}
      </Line>
      {/* Never accepted: it goes by itself 30 days after (#759). */}
      {expiresAt !== null && !live && user.invitationRemovedAt && (
        <Line icon={<Trash2Icon />}>
          {`Retirée le ${shortDay(user.invitationRemovedAt)}`}
        </Line>
      )}
    </ul>
  )
}

/** What ends something: a key in Capi's old page, a quiet line in the admin. */
const dangerLook = (light: boolean) =>
  light
    ? ({ size: 'sm', variant: 'danger', link: true } as const)
    : ({ size: 'lg', variant: 'danger', outline: true } as const)

/** « Renvoyer » (« Nouveau lien » for one to share, #1693) and « Annuler ». */
function InvitationActions({
  user,
  renewed,
  busy,
  light,
  onAct,
}: {
  user: AdminUserDto
  /** Its new link is already shown. */
  renewed: boolean
  busy: boolean
  light: boolean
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
        {...dangerLook(light)}
        disabled={disabled}
        iconStart={light ? undefined : <XIcon />}
        onClick={() => onAct('cancel')}
      >
        {light ? 'Annuler l’invitation' : 'Annuler'}
      </Button>
    </>
  )
}

/** « Suspendre » or « Réactiver », and « Supprimer », which asks first. */
function AccountActions({
  user,
  busy,
  light,
  onAct,
  removal,
}: {
  user: AdminUserDto
  busy: boolean
  light: boolean
  onAct: (action: 'suspend' | 'reactivate') => void
  removal: {
    asking: boolean
    onAsk: (asking: boolean) => void
    onConfirm: () => void
    pending: boolean
  }
}) {
  const suspended = user.state === 'suspended'
  return (
    <>
      {(suspended || !light) && (
        <Button
          size="lg"
          variant="secondary"
          disabled={busy}
          iconStart={suspended ? <PlayIcon /> : <PauseIcon />}
          onClick={() => onAct(suspended ? 'reactivate' : 'suspend')}
        >
          {suspended ? 'Réactiver' : 'Suspendre'}
        </Button>
      )}
      <ConfirmDialog
        open={removal.asking}
        onOpenChange={removal.onAsk}
        onConfirm={removal.onConfirm}
        title={`Supprimer ${user.name} ?`}
        description="Son compte et toutes ses données. Sans retour."
        confirmLabel="Supprimer"
        variant="danger"
        loading={removal.pending}
        trigger={
          <Button
            {...dangerLook(light)}
            disabled={busy}
            iconStart={light ? undefined : <Trash2Icon />}
          >
            {light ? 'Supprimer le compte' : 'Supprimer'}
          </Button>
        }
      />
    </>
  )
}

function UserDetail({
  user,
  now,
  about,
  avatar,
  light = false,
  onDone,
  children,
}: {
  user: AdminUserDto
  now: Date
  about?: string
  avatar?: ReactNode
  light?: boolean
  onDone: () => void
  children?: ReactNode
}) {
  const queryClient = useQueryClient()
  const { user: admin } = useAuth()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [reauthOpen, setReauthOpen] = useState(false)
  /** The new link of a friend invited by one to share (#1693). */
  const [link, setLink] = useState<string | null>(null)

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.admin }),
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
            {avatar ?? <UserAvatar user={user} />}
            <span className="min-w-0 truncate">{user.name}</span>
          </span>
        }
        description={about ?? user.email ?? 'Lien à partager'}
      />
      <FormSheetBody className="flex flex-col gap-4 space-y-0 pt-2 pb-5 [&>*]:shrink-0">
        {children ?? <UserLines user={user} now={now} />}

        {/* A link nobody opened has no account to count yet (#1693). */}
        {user.email !== null && <TesterSwitch user={user} />}

        {link && <InvitationLink name={user.name} link={link} />}

        {/* Side by side, one under the other on the narrowest phones. */}
        <div
          className={
            light
              ? 'grid justify-items-center gap-2.5 [&>[data-size=lg]]:w-full'
              : 'flex flex-wrap gap-2.5 [&>*]:min-w-[140px] [&>*]:flex-1'
          }
        >
          {invited ? (
            <InvitationActions
              user={user}
              renewed={link !== null}
              busy={busy}
              light={light}
              onAct={(action) => act.mutate(action)}
            />
          ) : (
            <AccountActions
              user={user}
              busy={busy}
              light={light}
              onAct={(action) => act.mutate(action)}
              removal={{
                asking: confirmOpen,
                onAsk: setConfirmOpen,
                onConfirm: () => remove.mutate(),
                pending: remove.isPending,
              }}
            />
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
      </FormSheetBody>
    </>
  )
}
