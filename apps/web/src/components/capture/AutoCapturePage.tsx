import { IconDisc, ItemRow, pale, useIsMobile } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import { CheckIcon, CreditCardIcon, SmartphoneIcon } from 'lucide-react'
import { useState } from 'react'
import type { CaptureCardDto } from '#/api/types.gen'
import { ConnectSheet } from '#/components/access'
import { accessTokensQuery } from '#/components/access-tokens'
import { PageHeader } from '#/components/app-shell'
import { SectionTitle } from '#/components/shared'
import { useAuth } from '#/lib/auth-context'
import { accountsQuery } from '#/lib/queries'
import {
  CAPTURE_GUIDES,
  CAPTURE_WORDS,
  captureGuide,
  firstWayToDo,
  ON_IPHONE,
  waysCount,
  wayWorks,
} from '@capi/shared/capture-setup'
import type { SetupGuide, SetupGuideKey } from '@capi/shared/capture-setup'
import { cardAccounts } from '@capi/shared/captures'
import { CardSheet } from './CardSheet'
import { GuideSteps } from './GuideSteps'
import { captureCardsQuery, captureWaysQuery } from './queries'
import { SETUP_COLORS, SetupGlyph } from './setup-icons'
import { GuideSheet } from './ShortcutSheets'

/** The way whose steps show, and the step. */
interface Shown {
  key: SetupGuideKey
  at: number
}

/**
 * Réglages › Saisie automatique (#1018, redone in #1781 on the owner's
 * « Le compteur » and « Dans la page »): how many of the three ways to note
 * a payment without typing already work, in big, with its bar; one card
 * per way (when paying with Apple Pay, by saying it, with a photo), ticked
 * once Capi received a payment by it; then the cards the shortcut has named
 * and the account each pays from. A way's steps open as a half panel on a
 * phone and sit beside the list on a computer, never in a panel there.
 */
export function AutoCapturePage() {
  const isMobile = useIsMobile()
  const used = useQuery(captureWaysQuery).data ?? []
  const [picked, setPicked] = useState<Shown | null>(null)
  // The code's panel replaces the steps while it is open, then gives the
  // next step back: never a panel over a panel.
  const [resume, setResume] = useState<Shown | null>(null)

  const shown =
    picked ?? (isMobile ? null : { key: firstWayToDo(used).key, at: 0 })
  const guide = captureGuide(shown?.key) ?? null
  const setAt = (at: number) => shown && setPicked({ key: shown.key, at })
  const install = () => {
    if (!shown) return
    setResume({ key: shown.key, at: shown.at + 1 })
    if (isMobile) setPicked(null)
  }
  const installed = () => {
    setPicked(resume)
    setResume(null)
  }

  return (
    <div className="@container space-y-6">
      <PageHeader title={CAPTURE_WORDS.title} />
      {/* One column; on a wide enough computer the steps sit beside the
          list. Narrower, they come right under the three ways. */}
      <div className="grid gap-6 @min-[640px]:grid-cols-2 @min-[640px]:items-start">
        <div className="min-w-0 space-y-6">
          <WaysFigure used={used} />
          <ul className="space-y-2.5">
            {CAPTURE_GUIDES.map((way) => (
              <WayRow
                key={way.key}
                way={way}
                works={wayWorks(way, used)}
                current={!isMobile && way.key === shown?.key}
                onOpen={() => setPicked({ key: way.key, at: 0 })}
              />
            ))}
          </ul>
        </div>
        {!isMobile && guide && shown && (
          <section
            aria-label={guide.title}
            className="flex min-h-[520px] min-w-0 flex-col gap-3 @min-[640px]:row-span-2"
          >
            {/* All of it happens on the iPhone (#1806): said above the steps. */}
            <p className="bg-primary/12 text-primary flex min-h-[30px] items-center gap-1.5 self-center rounded-full px-3 text-[14.5px] leading-none font-semibold">
              <SmartphoneIcon aria-hidden className="size-[15px]" />
              {ON_IPHONE}
            </p>
            <GuideSteps
              guide={guide}
              at={shown.at}
              onAt={setAt}
              onInstall={install}
            />
          </section>
        )}
        <MyCards />
      </div>

      <GuideSheet
        guide={isMobile ? guide : null}
        at={shown?.at ?? 0}
        onAt={setAt}
        onInstall={install}
        onClose={() => setPicked(null)}
      />
      <CodeSheet open={resume !== null} onClose={installed} />
    </div>
  )
}

/** « 1 sur 3 » in big, on the page, and its bar of one part per way. */
function WaysFigure({ used }: { used: readonly string[] }) {
  const { done, of } = waysCount(used)
  return (
    <div
      role="img"
      aria-label={`${done} sur ${of} ${done > 1 ? 'activées' : 'activée'}`}
      className="flex flex-col items-center gap-3 pt-1"
    >
      <p className="font-figure text-[56px] leading-none whitespace-nowrap">
        {done}
        <span className="text-muted-foreground text-[30px]"> sur {of}</span>
      </p>
      <div className="flex w-[min(100%,13rem)] gap-1.5">
        {CAPTURE_GUIDES.map((way) => (
          <span
            key={way.key}
            className="h-[8px] flex-1 rounded-full"
            style={{
              backgroundColor: wayWorks(way, used)
                ? 'var(--primary)'
                : pale('var(--primary)'),
            }}
          />
        ))}
      </div>
    </div>
  )
}

/** A way: its icon, its name, a round ticked once it works. */
function WayRow({
  way,
  works,
  current,
  onOpen,
}: {
  way: SetupGuide
  works: boolean
  /** Its steps show beside the list (a computer). */
  current: boolean
  onOpen: () => void
}) {
  return (
    <li>
      <ItemRow
        variant="card"
        chevron="none"
        aria-current={current ? 'true' : undefined}
        className={cn(current && 'ring-primary ring-2')}
        leading={
          <IconDisc color={SETUP_COLORS[way.tone]} tone="tint" size="lg">
            <SetupGlyph icon={way.icon} />
          </IconDisc>
        }
        title={way.title}
        wrapTitle
        trailing={
          <span
            role="img"
            aria-label={works ? CAPTURE_WORDS.works : CAPTURE_WORDS.toDo}
            className={cn(
              'flex size-[28px] shrink-0 items-center justify-center rounded-full',
              works
                ? 'key-primary'
                : 'border-muted-foreground/40 border-[2.5px]',
            )}
          >
            {works && (
              <CheckIcon aria-hidden className="size-[16px]" strokeWidth={3} />
            )}
          </span>
        }
        onClick={onOpen}
      />
    </li>
  )
}

/** The cards the shortcut has named, each with the account it pays from. */
function MyCards() {
  const cards = useQuery(captureCardsQuery).data ?? []
  const accounts = useQuery(accountsQuery).data ?? []
  const [card, setCard] = useState<CaptureCardDto | null>(null)
  if (cards.length === 0) return null
  return (
    <section aria-labelledby="capture-cards">
      <SectionTitle id="capture-cards" title={CAPTURE_WORDS.cards} />
      <ul className="space-y-2.5">
        {cards.map((row) => (
          <li key={row.id}>
            <ItemRow
              variant="card"
              leading={
                <IconDisc color="var(--chart-2)" tone="tint">
                  <CreditCardIcon />
                </IconDisc>
              }
              title={row.name}
              wrapTitle
              subtitle={
                accounts.find((account) => account.id === row.accountId)?.name
              }
              onClick={() => setCard(row)}
            />
          </li>
        ))}
      </ul>
      <CardSheet
        card={card}
        accounts={cardAccounts(accounts)}
        onClose={() => setCard(null)}
      />
    </section>
  )
}

/** The code the shortcut asks when it is installed, shown once. */
function CodeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth()
  const tokens = useQuery(accessTokensQuery)
  return (
    <ConnectSheet
      target={open ? 'phone' : null}
      onClose={onClose}
      email={user?.email ?? ''}
      takenNames={(tokens.data ?? []).map((token) => token.name)}
    />
  )
}
