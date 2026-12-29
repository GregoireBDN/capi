import { IconDisc, ItemRow } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { CreditCardIcon, ZapIcon, ZapOffIcon } from 'lucide-react'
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
  hasCaptureKey,
  shortcutSubtitle,
} from '@capi/shared/capture-setup'
import type { SetupGuideKey } from '@capi/shared/capture-setup'
import { cardAccounts } from '@capi/shared/captures'
import { CardSheet } from './CardSheet'
import { captureCardsQuery } from './queries'
import { SETUP_COLORS, SetupGlyph } from './setup-icons'
import { GuideSheet } from './ShortcutSheets'

type Opened = SetupGuideKey | null

/**
 * Réglages › Saisie automatique (#1018, the owner's choice « B · Trois
 * cartes »): whether a capture key is active, in big; one card per thing to
 * install (the « Capi » shortcut with its key, the Apple Pay automation,
 * Siri and the Action button, the share sheet's « Capi · capture » for a
 * screenshot or a receipt, #1020), each opening its few steps; then the cards
 * the shortcut has named and the account each pays from.
 */
export function AutoCapturePage() {
  const { user } = useAuth()
  const tokens = useQuery(accessTokensQuery)
  const cards = useQuery(captureCardsQuery)
  const accounts = useQuery(accountsQuery).data ?? []
  const [keyOpen, setKeyOpen] = useState(false)
  const [opened, setOpened] = useState<Opened>(null)
  const [card, setCard] = useState<CaptureCardDto | null>(null)
  const hasKey = hasCaptureKey(tokens.data ?? [])

  return (
    <div className="@container space-y-6">
      <PageHeader title={CAPTURE_WORDS.title} />

      <KeyState active={hasKey} loading={tokens.isPending} />

      <section aria-labelledby="capture-install">
        <SectionTitle id="capture-install" title={CAPTURE_WORDS.install} />
        <ul className="space-y-2.5">
          <InstallRow
            icon={<SetupGlyph icon="key" />}
            color={SETUP_COLORS.primary}
            title={CAPTURE_WORDS.shortcut}
            subtitle={shortcutSubtitle(hasKey)}
            onClick={() => setKeyOpen(true)}
          />
          {CAPTURE_GUIDES.map((guide) => (
            <InstallRow
              key={guide.key}
              icon={<SetupGlyph icon={guide.icon} />}
              color={SETUP_COLORS[guide.tone]}
              title={guide.title}
              subtitle={guide.subtitle}
              onClick={() => setOpened(guide.key)}
            />
          ))}
        </ul>
      </section>

      {(cards.data ?? []).length > 0 && (
        <section aria-labelledby="capture-cards">
          <SectionTitle id="capture-cards" title={CAPTURE_WORDS.cards} />
          <ul className="space-y-2.5">
            {(cards.data ?? []).map((row) => (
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
                    accounts.find((account) => account.id === row.accountId)
                      ?.name
                  }
                  onClick={() => setCard(row)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-muted-foreground px-1 text-sm">
        {CAPTURE_WORDS.reach}
      </p>

      <ConnectSheet
        target={keyOpen ? 'phone' : null}
        onClose={() => setKeyOpen(false)}
        email={user?.email ?? ''}
        takenNames={(tokens.data ?? []).map((token) => token.name)}
      />
      {CAPTURE_GUIDES.map((guide) => (
        <GuideSheet
          key={guide.key}
          guide={guide}
          open={opened === guide.key}
          onClose={() => setOpened(null)}
        />
      ))}
      <CardSheet
        card={card}
        accounts={cardAccounts(accounts)}
        onClose={() => setCard(null)}
      />
    </div>
  )
}

/** The key's state in big: what the shortcut needs to reach Capi. */
function KeyState({ active, loading }: { active: boolean; loading: boolean }) {
  if (loading) return <div className="h-32" aria-busy="true" />
  return (
    <div className="flex flex-col items-center gap-2 py-2 text-center">
      <IconDisc
        color={active ? 'var(--success)' : 'var(--muted-foreground)'}
        tone="tint"
        size="xl"
      >
        {active ? <ZapIcon /> : <ZapOffIcon />}
      </IconDisc>
      <p className="font-semibold">
        {active ? CAPTURE_WORDS.keyActive : CAPTURE_WORDS.noKey}
      </p>
    </div>
  )
}

function InstallRow({
  icon,
  color,
  title,
  subtitle,
  onClick,
}: {
  icon: React.ReactNode
  color: string
  title: string
  subtitle: string
  onClick: () => void
}) {
  return (
    <li>
      <ItemRow
        variant="card"
        leading={
          <IconDisc color={color} tone="tint">
            {icon}
          </IconDisc>
        }
        title={title}
        wrapTitle
        subtitle={subtitle}
        onClick={onClick}
      />
    </li>
  )
}
