import { Button, ConfirmDialog, EmptyState, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { CircleCheckIcon, ZapIcon, SmartphoneIcon } from 'lucide-react'
import { useState } from 'react'
import type { CaptureInboxLineDto } from '#/api/types.gen'
import { CAPTURE_WORDS } from '@capi/shared/capture-setup'
import { accessTokensQuery } from '#/components/access-tokens'
import { PageHeader, PageTile } from '#/components/app-shell'
import { SectionTitle } from '#/components/shared'
import { currentDay } from '@capi/shared/calendar'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { LoadError } from '#/components/errors'
import {
  CAPTURED_PAGE,
  cardAccounts,
  splitCaptures,
} from '@capi/shared/captures'
import { CaptureLine } from './CaptureLine'
import { CaptureSheet } from './CaptureSheet'
import { DeclinedPile } from './DeclinedPile'
import { captureInboxQuery } from './queries'
import { useCaptureFiling } from './use-capture-filing'

/**
 * « Paiements notés » (#1017): the payments captured on the phone (Apple Pay,
 * dictation, a screenshot, Claude), waiting to be filed, oldest first. One
 * card each, those maybe declined asked about first (#1865); a tap opens the payment's panel (`CaptureSheet`): its
 * category, « Toujours » for a rule, « Valider » or delete. The bank row
 * replaces a filed line when the statement is imported. Reached from
 * « À faire », whose count the Menu tab carries.
 */
export function CapturePage() {
  const inbox = useQuery(captureInboxQuery)
  const categories = useQuery(categoriesQuery).data ?? []
  const accounts = cardAccounts(useQuery(accountsQuery).data ?? [])
  const tokens = useQuery(accessTokensQuery)
  const [opened, setOpened] = useState<CaptureInboxLineDto | null>(null)
  const navigate = useNavigate()
  // The one place the shortcut and its code are set up (#1821).
  const setUp = () => void navigate({ to: '/settings/capture' })
  const lines = inbox.data ?? []
  const { doubted, toFile } = splitCaptures(lines)
  const year = currentDay().slice(0, 4)

  const { file, keep, busy, askDelete, deleting } = useCaptureFiling(() =>
    setOpened(null),
  )
  const hasKey = (tokens.data ?? []).some((token) => token.scope === 'capture')

  return (
    <div className="@container space-y-4">
      <PageHeader
        title={CAPTURED_PAGE.title}
        description={CAPTURED_PAGE.subtitle}
        leading={<PageTile icon={<SmartphoneIcon />} />}
        actions={[
          {
            label: CAPTURE_WORDS.title,
            icon: <ZapIcon />,
            onSelect: setUp,
          },
        ]}
      />
      {inbox.isPending ? (
        <Skeleton
          className="h-48 rounded-xl"
          aria-busy="true"
          aria-label="Chargement"
        />
      ) : inbox.isError ? (
        <LoadError error={inbox.error} onRetry={() => inbox.refetch()} />
      ) : lines.length === 0 ? (
        <EmptyInbox hasKey={hasKey} onKey={setUp} />
      ) : (
        <div className="space-y-5">
          <DeclinedPile
            lines={doubted}
            year={year}
            busy={busy}
            onKeep={(line) => keep.mutate(line)}
            onDelete={askDelete}
          />
          {toFile.length > 0 && (
            <section>
              {doubted.length > 0 && (
                <SectionTitle
                  title="À classer"
                  end={
                    <span className="text-muted-foreground font-semibold tabular-nums">
                      {toFile.length}
                    </span>
                  }
                />
              )}
              <ul aria-label="Paiements à classer" className="space-y-2.5">
                {toFile.map((line) => (
                  <CaptureLine
                    key={line.id}
                    line={line}
                    year={year}
                    onOpen={() => setOpened(line)}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <CaptureSheet
        line={opened}
        categories={categories}
        accounts={accounts}
        year={year}
        busy={busy}
        onClose={() => setOpened(null)}
        onConfirm={(filing) => file.mutate(filing)}
        onDelete={askDelete}
      />
      <ConfirmDialog {...deleting} />
    </div>
  )
}

/** Nothing waiting; without a capture key yet, the way to make one. */
function EmptyInbox({ hasKey, onKey }: { hasKey: boolean; onKey: () => void }) {
  return (
    <EmptyState
      icon={<CircleCheckIcon />}
      title={CAPTURED_PAGE.empty}
      tone="var(--success)"
      actions={
        hasKey ? undefined : (
          <Button type="button" iconStart={<ZapIcon />} onClick={onKey}>
            Activer
          </Button>
        )
      }
    />
  )
}
