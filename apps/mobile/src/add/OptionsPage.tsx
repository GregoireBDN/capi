import {
  ChevronRight,
  HandCoins,
  PencilLine,
  ReceiptText,
  Zap,
} from 'lucide-react-native'
import { ScrollView } from 'react-native'
import { formatCents } from '@capi/shared/money'
import { EMPTY_SHARE } from '@capi/shared/shares'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { CategorySharingCard } from '#/owed/CategorySharingCard'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { NoteRow, SettingRow, SwitchRow, TextRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import type { Draft } from './draft'
import type { Entry } from './entry'
import type { Receipt } from './receipt'
import { ReceiptRow } from './ReceiptRow'
import { Recap } from './Recap'

/** Who shares it, or my part of what someone else paid: opens its screen. */
function ShareRow({
  draft,
  entry,
  onOpen,
}: {
  draft: Draft
  entry: Entry
  onOpen: () => void
}) {
  const theme = useTheme()
  const { payer, split } = entry
  const usual = split.usual !== null
  if (usual && split.by === 'mine') return null
  // Who paid is on the recap above: the row keeps room for the figure.
  const label = payer ? 'Ma part' : usual ? 'Partager autrement' : 'Partager'
  const spoken = payer ? `Je dois à ${payer.name}` : label
  const value = payer
    ? `${formatCents(entry.myPart)}${draft.monthly ? ' / mois' : ''}`
    : entry.sharing && !usual
      ? draft.share.people.map(({ name }) => name).join(', ')
      : null
  return (
    <Press
      sink={0.98}
      accessibilityLabel={value ? `${spoken}, ${value}` : spoken}
      onPress={() => {
        haptic.open()
        onOpen()
      }}
    >
      <SettingRow icon={payer ? ReceiptText : HandCoins} color={theme.chart2}>
        <T size={18} numberOfLines={1} style={{ flexShrink: 1 }}>
          {label}
        </T>
        <T
          size={17}
          color={entry.shareError ? theme.destructive : theme.muted}
          tabular
          numberOfLines={1}
          style={{ flex: 1, textAlign: 'right', minWidth: payer ? 90 : 0 }}
        >
          {value ?? ''}
        </T>
        <ChevronRight size={20} color={theme.muted} />
      </SettingRow>
    </Press>
  )
}

/** What ✓ refuses on this step, in a few words. */
function refusal(entry: Entry): string | null {
  if (entry.labelMissing) return 'Sans catégorie, ajoute un libellé'
  if (!entry.shareError) return null
  return entry.payer
    ? 'Ma part doit être entre 0 et l’addition'
    : 'Les parts dépassent la dépense'
}

export function OptionsPage({
  draft,
  entry,
  receipt,
  receipts,
  tried,
  error,
  onChange,
  onReceipt,
  onShare,
}: {
  draft: Draft
  entry: Entry
  receipt: Receipt | null
  /** The documents module is on. */
  receipts: boolean
  /** ✓ was pressed: what lacks is said. */
  tried: boolean
  /** Why the save failed. */
  error: string | null
  onChange: (change: Partial<Draft>) => void
  onReceipt: (receipt: Receipt | null) => void
  /** Opens « Partager », or « Ma part ». */
  onShare: () => void
}) {
  const theme = useTheme()
  const said = error ?? (tried ? refusal(entry) : null)
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        padding: 18,
        paddingTop: 34,
        paddingBottom: 130,
        gap: 16,
      }}
    >
      <Recap draft={draft} entry={entry} />
      {entry.split.usual && (
        <CategorySharingCard
          totalCents={entry.cents}
          sharing={entry.split}
          onMine={(justForMe) => onChange({ justForMe, share: EMPTY_SHARE })}
        />
      )}
      <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
        <TextRow
          icon={PencilLine}
          color={theme.chart1}
          label="Libellé"
          value={draft.label}
          maxLength={200}
          onChange={(label) => onChange({ label })}
        />
        {/* A transfer has none; « Chaque mois » keeps its label only. */}
        {receipts && !entry.transfer && !entry.monthly && (
          <ReceiptRow receipt={receipt} onChange={onReceipt} />
        )}
        {entry.canShare && (
          <ShareRow draft={draft} entry={entry} onOpen={onShare} />
        )}
        {!entry.monthly && (
          <>
            <SwitchRow
              icon={Zap}
              color={theme.chart4}
              label="Exceptionnelle"
              value={draft.isOneOff}
              onChange={(isOneOff) => onChange({ isOneOff })}
            />
            <NoteRow
              color={theme.chart7}
              value={draft.note}
              maxLength={500}
              onChange={(note) => onChange({ note })}
            />
          </>
        )}
      </Card>
      {said && (
        <T
          size={16}
          weight={500}
          color={theme.destructive}
          accessibilityRole="alert"
          style={{ textAlign: 'center' }}
        >
          {said}
        </T>
      )}
    </ScrollView>
  )
}
