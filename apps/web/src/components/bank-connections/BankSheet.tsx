import {
  Button,
  ConfirmDialog,
  Sheet,
  SheetBar,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { RefreshCwIcon, UnlinkIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { AccountDto, BankConnectionDto, ImportDetailDto } from '#/api'
import {
  FORM_SHEET_KEY,
  FormSheetBody,
  FormSheetFooter,
  HalfSheetContent,
} from '#/components/sheets'
import { formatShortDay } from '@capi/shared/period'
import { consentLeft, feedsOf, suggestFeeds } from './connection'
import type { ConsentLeft } from './connection'
import { FeedRows } from './FeedRows'
import { RenewSoon } from './parts'
import {
  bankErrorMessage,
  bankKeys,
  endConnection,
  renewConsent,
  setFeed,
} from './queries'
import { useBankPage, useBankUpdate } from './use-bank-update'
import type { Feeds } from './use-bank-update'

interface BankSheetProps {
  /** The bank shown; undefined: closed. */
  connection: BankConnectionDto | undefined
  /** The accounts it may feed. */
  accounts: readonly AccountDto[]
  today: string
  onClose: () => void
  onReads: (reads: ImportDetailDto[]) => void
}

/**
 * A connected bank's panel (#1314): first the account each of the bank's
 * feeds, then the end of its consent, « Renouveler » and « Ne plus relier ».
 */
export function BankSheet({ connection, ...props }: BankSheetProps) {
  const isMobile = useIsMobile()
  return (
    <Sheet
      open={connection !== undefined}
      onOpenChange={(open) => !open && props.onClose()}
    >
      <HalfSheetContent isMobile={isMobile}>
        {connection && (
          <>
            <SheetBar title={connection.bankName} />
            <SheetDescription className="sr-only">
              Les comptes reliés et l’accord donné à la banque
            </SheetDescription>
            {connection.state === 'active' &&
            feedsOf(connection).length === 0 ? (
              <FirstFeeds connection={connection} {...props} />
            ) : (
              <Settings connection={connection} {...props} />
            )}
          </>
        )}
      </HalfSheetContent>
    </Sheet>
  )
}

type BodyProps = Omit<BankSheetProps, 'connection'> & {
  connection: BankConnectionDto
}

/** Nothing is fed yet: the accounts guessed, to confirm by updating them. */
function FirstFeeds({ connection, accounts, onClose, onReads }: BodyProps) {
  const [feeds, setFeeds] = useState<Feeds>(() =>
    suggestFeeds(connection, accounts),
  )
  const update = useBankUpdate(onReads)
  return (
    <>
      <FormSheetBody className="pt-1 pb-2">
        <FeedRows
          connection={connection}
          accounts={accounts}
          feeds={feeds}
          disabled={update.isPending}
          onChange={(id, accountId) =>
            setFeeds((prev) => ({
              ...withoutAccount(prev, accountId),
              [id]: accountId,
            }))
          }
        />
      </FormSheetBody>
      <FormSheetFooter>
        <Button
          className={FORM_SHEET_KEY}
          disabled={!Object.values(feeds).some(Boolean)}
          loading={update.isPending}
          onClick={() =>
            update.mutate({ connection, feeds }, { onSettled: onClose })
          }
        >
          <RefreshCwIcon aria-hidden />
          Mettre à jour
        </Button>
        <EndKey connection={connection} onEnded={onClose} />
      </FormSheetFooter>
    </>
  )
}

/** An account has one feed: choosing it here takes it from the other. */
function withoutAccount(feeds: Feeds, accountId: string | null): Feeds {
  return Object.fromEntries(
    Object.entries(feeds).map(([id, fed]) => [
      id,
      fed === accountId ? null : fed,
    ]),
  )
}

function Settings({ connection, accounts, today, onClose }: BodyProps) {
  const queryClient = useQueryClient()
  const left = consentLeft(connection, today)
  const renew = useBankPage(renewConsent)
  const feed = useMutation({
    mutationFn: setFeed,
    onError: (error) => toast.error(bankErrorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: bankKeys.all }),
  })
  return (
    <>
      <FormSheetBody className="pt-1 pb-2">
        {left && <ConsentEnd left={left} today={today} />}
        <FeedRows
          connection={connection}
          accounts={accounts}
          feeds={Object.fromEntries(
            connection.accounts.map(({ id, accountId }) => [id, accountId]),
          )}
          disabled={feed.isPending}
          onChange={(connectedAccountId, accountId) =>
            feed.mutate({ id: connection.id, connectedAccountId, accountId })
          }
        />
      </FormSheetBody>
      <FormSheetFooter>
        <Button
          className={FORM_SHEET_KEY}
          loading={renew.isPending || renew.isSuccess}
          onClick={() => renew.mutate(connection.id)}
        >
          <RefreshCwIcon aria-hidden />
          Renouveler
        </Button>
        <EndKey connection={connection} onEnded={onClose} />
      </FormSheetFooter>
    </>
  )
}

/** The consent's last day, amber in its last week. */
function ConsentEnd({ left, today }: { left: ConsentLeft; today: string }) {
  const until = formatShortDay(left.until, today.slice(0, 4))
  if (left.soon) return <RenewSoon until={until} />
  return (
    <p className="text-muted-foreground px-1 text-sm">
      Accord jusqu’au {until}
    </p>
  )
}

/** « Ne plus relier », asked again: a new consent is needed to come back. */
function EndKey({
  connection,
  onEnded,
}: {
  connection: BankConnectionDto
  onEnded: () => void
}) {
  const queryClient = useQueryClient()
  const [asking, setAsking] = useState(false)
  const end = useMutation({
    mutationFn: () => endConnection(connection.id),
    onSuccess: async ({ consentEnded }) => {
      setAsking(false)
      onEnded()
      await queryClient.invalidateQueries({ queryKey: bankKeys.all })
      toast.success(
        consentEnded
          ? `${connection.bankName} n’est plus reliée`
          : `Retirez aussi l’accès sur le site de ${connection.bankName}`,
      )
    },
    onError: (error) => toast.error(bankErrorMessage(error)),
  })
  return (
    <>
      <Button
        variant="danger"
        ghost
        className={FORM_SHEET_KEY}
        onClick={() => setAsking(true)}
      >
        <UnlinkIcon aria-hidden />
        Ne plus relier
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={(open) => !end.isPending && setAsking(open)}
        onConfirm={() => end.mutate()}
        title={`Ne plus relier ${connection.bankName} ?`}
        description="Vos opérations restent dans Capi."
        confirmLabel="Ne plus relier"
        cancelLabel="Annuler"
        variant="danger"
        loading={end.isPending}
      />
    </>
  )
}
