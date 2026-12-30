import { SETTING_ICONS } from '#/settings/setting-pages'
import {
  EXPORT_KINDS,
  exportCount,
  exportCountLabel,
  exportSince,
} from '@capi/shared/data-export'
import type { ExportKind } from '@capi/shared/data-export'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeftRight,
  Download,
  ExternalLink,
  HandCoins,
  Landmark,
  Mail,
  Target,
  TrendingUp,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import { Failure } from '#/auth/AuthFrame'
import { Identity } from '#/auth/Identity'
import { VaultFolder } from '#/documents/VaultFolder'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { openWeb } from '#/nav/open-web'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { exportNeedsSignIn, shareExport } from '#/settings/export'
import { exportSummaryQuery } from '#/settings/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

const ICONS: Record<ExportKind, LucideIcon> = {
  transactions: ArrowLeftRight,
  accounts: Landmark,
  budgets: Target,
  envelopes: Mail,
  receivables: HandCoins,
  investments: TrendingUp,
}

/** A browser build has no share sheet: the web page downloads there. */
const ON_PHONE = Platform.OS !== 'web'

/**
 * Réglages › Mes données (#548; the owner's « Le petit dossier »,
 * 2026-12-30, #1784), the web's page: the folder of Documents with an
 * arrow on its flap, since when under it, six tiles (an icon and a figure,
 * the word read aloud only), then « Tout télécharger » at the bottom. The
 * API wants a sign-in of the last five minutes: when it is older, the
 * password is asked on the page, then the archive is shared.
 */
export default function DataPage() {
  const theme = useTheme()
  const summary = useQuery(exportSummaryQuery).data
  const [busy, setBusy] = useState(false)
  const [stale, setStale] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  async function download() {
    if (busy) return
    if (!ON_PHONE) return openWeb('/settings/data')
    setBusy(true)
    setFailure(null)
    try {
      await shareExport()
      setStale(false)
    } catch (error) {
      haptic.refused()
      if (exportNeedsSignIn(error)) setStale(true)
      else setFailure('Téléchargement impossible, réessaie')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Screen fill>
      <PageHeader
        title="Mes données"
        icon={SETTING_ICONS.data}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      <View style={{ flex: 1, gap: 32 }}>
        <View style={{ alignItems: 'center', paddingTop: 4 }}>
          {/* The folder downloads too; the key says so. */}
          <Press
            sink={0.97}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            onPress={() => void download()}
          >
            <VaultFolder phase="closed" mark="download" />
          </Press>
          {/* Its room kept while the summary loads: nothing moves. */}
          <T
            size={16.5}
            color={theme.muted}
            maxFontSizeMultiplier={TIGHT_TEXT}
            style={{ marginTop: 18, minHeight: 22, textAlign: 'center' }}
          >
            {exportSince(summary?.since) ?? ''}
          </T>
          <View
            accessibilityLabel="Contenu"
            style={{ flexDirection: 'row', alignSelf: 'stretch', marginTop: 26 }}
          >
            {EXPORT_KINDS.map((kind) => {
              const value = summary?.[kind.key]
              const Icon = ICONS[kind.key]
              return (
                <View
                  key={kind.key}
                  accessible
                  accessibilityLabel={exportCountLabel(kind, value)}
                  style={{ flex: 1, alignItems: 'center', gap: 7 }}
                >
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 14,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: theme[kind.tone],
                    }}
                  >
                    <Icon size={21} color="#ffffff" />
                  </View>
                  <T
                    size={16.5}
                    weight={600}
                    tabular
                    numberOfLines={1}
                    maxFontSizeMultiplier={TIGHT_TEXT}
                  >
                    {exportCount(value)}
                  </T>
                </View>
              )
            })}
          </View>
        </View>
        <View style={{ marginTop: 'auto', gap: 12 }}>
          {stale ? (
            <Card style={{ padding: 18, gap: 14 }}>
              <T size={20} weight={600} style={{ textAlign: 'center' }}>
                C’est bien toi ?
              </T>
              <Identity label="Tout télécharger" onDone={download} />
            </Card>
          ) : (
            <>
              <Failure>{failure}</Failure>
              <Button
                icon={ON_PHONE ? Download : ExternalLink}
                label="Tout télécharger"
                busy={busy}
                onPress={() => void download()}
              />
            </>
          )}
        </View>
      </View>
    </Screen>
  )
}
