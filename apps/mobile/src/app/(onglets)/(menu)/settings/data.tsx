import { SETTING_ICONS } from '#/settings/setting-pages'
import { EXPORT_KINDS, exportCount } from '@capi/shared/data-export'
import type { ExportKind } from '@capi/shared/data-export'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeftRight,
  Download,
  ExternalLink,
  FileSpreadsheet,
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
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import type { Tone } from '#/lib/theme'
import { openWeb } from '#/nav/open-web'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { exportNeedsSignIn, shareExport } from '#/settings/export'
import { exportSummaryQuery } from '#/settings/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T, TIGHT_TEXT } from '#/ui/T'

/** Each tile's icon and colour (#548, direction B). */
const LOOKS: Record<ExportKind, [LucideIcon, Tone]> = {
  accounts: [Landmark, 'primary'],
  transactions: [ArrowLeftRight, 'chart1'],
  budgets: [Target, 'chart3'],
  envelopes: [Mail, 'warning'],
  receivables: [HandCoins, 'destructive'],
  investments: [TrendingUp, 'chart3'],
}

/** A browser build has no share sheet: the web page downloads there. */
const ON_PHONE = Platform.OS !== 'web'

/**
 * Réglages › Mes données (#548): what the archive holds as six tiles, then
 * one button. The API wants a sign-in of the last five minutes: when it is
 * older, the password is asked on the page, then the zip is shared.
 */
export default function DataPage() {
  const theme = useTheme()
  const summary = useQuery(exportSummaryQuery).data
  const [busy, setBusy] = useState(false)
  const [stale, setStale] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  async function download() {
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
    <Screen>
      <PageHeader
        title="Mes données"
        icon={SETTING_ICONS.data}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      <View
        accessibilityLabel="Contenu"
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}
      >
        {EXPORT_KINDS.map(({ key, one, many }) => {
          const value = summary?.[key]
          const [icon, tone] = LOOKS[key]
          return (
            <Card
              key={key}
              accessible
              style={{
                flexGrow: 1,
                flexBasis: '30%',
                alignItems: 'center',
                paddingVertical: 14,
                paddingHorizontal: 4,
                gap: 2,
              }}
            >
              <Disc
                icon={icon}
                color={theme[tone]}
                style={{ marginBottom: 6 }}
              />
              <T
                size={20}
                weight={600}
                tabular
                maxFontSizeMultiplier={TIGHT_TEXT}
              >
                {exportCount(value)}
              </T>
              <T
                size={15}
                color={theme.muted}
                numberOfLines={1}
                maxFontSizeMultiplier={TIGHT_TEXT}
              >
                {value === 1 ? one : many}
              </T>
            </Card>
          )
        })}
      </View>
      {stale ? (
        <Card style={{ padding: 18, gap: 14 }}>
          <T size={20} weight={600} style={{ textAlign: 'center' }}>
            C’est bien toi ?
          </T>
          <Identity label="Télécharger le zip" onDone={download} />
        </Card>
      ) : (
        <View style={{ gap: 12 }}>
          <Button
            icon={ON_PHONE ? Download : ExternalLink}
            label="Télécharger le zip"
            busy={busy}
            onPress={() => void download()}
          />
          <Failure>{failure}</Failure>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 7,
            }}
          >
            <FileSpreadsheet size={16} color={theme.muted} />
            <T size={15.5} color={theme.muted}>
              Un fichier par sujet
            </T>
          </View>
        </View>
      )}
    </Screen>
  )
}
