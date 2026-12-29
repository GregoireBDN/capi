import {
  balanceRefused,
  changeWords,
  offeredSources,
  saveSource,
  SOURCE_LABELS,
  sourceErrorMessage,
  sourceStep,
} from '@capi/shared/account-source'
import type {
  AccountSource,
  BankFeed,
  SourceKind,
} from '@capi/shared/account-source'
import { ChoiceTiles } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  FileUpIcon,
  LandmarkIcon,
  LinkIcon,
  PencilLineIcon,
  RefreshCwIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import { afterAccountsChanged, updateAccount } from '#/components/account-core'
import {
  bankKeys,
  renewConsent,
  setFeed,
  useBankPage,
} from '#/components/bank-connections'
import { HalfFormSheet } from '#/components/sheets'
import { ApiRequestError } from '#/lib/queries'

const LOOKS: Record<SourceKind, { icon: LucideIcon; color: string }> = {
  bank: { icon: LandmarkIcon, color: 'var(--chart-1)' },
  file: { icon: FileUpIcon, color: 'var(--chart-7)' },
  balance: { icon: PencilLineIcon, color: 'var(--chart-4)' },
}

export interface SourceSheetProps {
  open: boolean
  onClose: () => void
  accountId: string
  source: AccountSource
  /** A provider is set up for this user. */
  available: boolean
  /** The bank accounts that could feed it now, the likeliest first. */
  feeds: readonly BankFeed[]
  /** How many statements it holds: « Solde seul » is refused with one. */
  statements: number
  /** No bank is connected yet: off to choose one. */
  onLinkBank: () => void
}

/**
 * An account's source, to change (#1524): one card per source, the current
 * one ringed, what the change does in a few words, then « Enregistrer ».
 */
export function SourceSheet(props: SourceSheetProps) {
  // Mounted with each opening: it starts on the account's own source.
  return props.open ? <Opened {...props} /> : null
}

function Opened({
  onClose,
  accountId,
  source,
  available,
  feeds,
  statements,
  onLinkBank,
}: SourceSheetProps) {
  const queryClient = useQueryClient()
  const [chosen, setChosen] = useState<SourceKind>(source.kind)
  const renew = useBankPage(renewConsent)
  const feed = source.feed ?? feeds.at(0)
  const save = useMutation({
    mutationFn: () =>
      saveSource(
        { accountId, from: source, to: chosen, feed },
        {
          setFeed,
          setBalanceOnly: (id, balanceOnly) =>
            updateAccount(id, { balanceOnly }),
        },
      ),
    onSuccess: () => {
      toast.success(`Source : ${SOURCE_LABELS[chosen]}`)
      onClose()
    },
    onError: (error) =>
      toast.error(
        sourceErrorMessage(
          error instanceof ApiRequestError ? error.status : null,
        ),
      ),
    onSettled: () =>
      Promise.all([
        afterAccountsChanged(queryClient),
        queryClient.invalidateQueries({ queryKey: bankKeys.all }),
      ]),
  })
  const refused = balanceRefused(source, statements)
  const step = sourceStep(source, chosen, feeds)
  const words: Record<SourceKind, string | undefined> = {
    bank: source.renew ? 'À renouveler' : feed?.bankName,
    file: undefined,
    balance: refused ? 'Déjà des opérations' : undefined,
  }
  return (
    <HalfFormSheet
      open
      onClose={onClose}
      title="Source"
      description="D’où viennent les opérations du compte"
      loading={save.isPending || renew.isPending || renew.isSuccess}
      disabled={step === 'same'}
      main={
        step === 'renew'
          ? { icon: RefreshCwIcon, label: 'Renouveler' }
          : step === 'link'
            ? { icon: LinkIcon, label: 'Relier ma banque' }
            : undefined
      }
      unsaved={chosen !== source.kind}
      onSubmit={() => {
        if (step === 'renew' && source.feed)
          renew.mutate(source.feed.connectionId)
        else if (step === 'link') onLinkBank()
        else save.mutate()
      }}
    >
      <ChoiceTiles
        layout="cards"
        aria-label="Source du compte"
        value={chosen}
        onValueChange={setChosen}
        options={offeredSources(source, available).map((kind) => {
          const { icon: Icon, color } = LOOKS[kind]
          return {
            value: kind,
            label: SOURCE_LABELS[kind],
            icon: <Icon />,
            color,
            description: words[kind],
            disabled: kind === 'balance' && refused,
          }
        })}
      />
      {/* Its room is kept: the panel never changes height (#1279). */}
      <p
        aria-live="polite"
        className="text-muted-foreground min-h-5 px-1 text-center text-sm"
      >
        {changeWords(source.kind, chosen)}
      </p>
    </HalfFormSheet>
  )
}
