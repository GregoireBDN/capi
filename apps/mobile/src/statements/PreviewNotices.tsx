import {
  continuityLines,
  countsText,
  previewLabel,
} from '@capi/shared/import-preview'
import { formatSignedWholeEuros } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import { formatShortDay } from '@capi/shared/statements'
import { Columns3, Copy, TriangleAlert } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import type { ImportDetailDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { T } from '#/ui/T'

/**
 * The top of the preview (#1019): the account and the days the file covers,
 * what the rows to import add up to, and the counts in a few words when the
 * file holds more than new lines.
 */
export function PreviewSummary({
  detail,
  netCents,
  replacing,
  year,
}: {
  detail: ImportDetailDto
  netCents: number
  /** New rows replacing a payment noted by hand: not added. */
  replacing: number
  year: string
}) {
  const theme = useTheme()
  const { counts } = detail
  const onlyNew =
    counts.issues + counts.conflicts + counts.duplicates + replacing === 0
  return (
    <BigFigure
      label={previewLabel(detail, year)}
      value={formatSignedWholeEuros(netCents)}
      pill={
        // The new lines alone are counted by their days below.
        onlyNew ? undefined : (
          <T
            size={15}
            color={theme.muted}
            tabular
            numberOfLines={2}
            style={{ marginHorizontal: 5 }}
          >
            {countsText(detail.counts, replacing)}
          </T>
        )
      }
    />
  )
}

/**
 * What the owner must see before « Valider », in one quiet line: its icon
 * (amber when it warns) and its facts, or its title when it has none.
 */
function Notice({
  icon: Icon,
  title,
  lines = [],
  quiet = false,
}: {
  icon: LucideIcon
  title: string
  lines?: string[]
  /** Information only: grey instead of amber. */
  quiet?: boolean
}) {
  const theme = useTheme()
  return (
    <View
      accessible
      accessibilityRole={quiet ? undefined : 'alert'}
      accessibilityLabel={[title, ...lines].join(', ')}
      style={{ flexDirection: 'row', gap: 9, paddingHorizontal: 8 }}
    >
      <Icon
        size={18}
        color={quiet ? theme.muted : theme.amber}
        style={{ marginTop: 2 }}
      />
      <View style={{ flex: 1, gap: 2 }}>
        {(lines.length > 0 ? lines : [title]).map((line) => (
          <T key={line} size={16} color={theme.muted} tabular>
            {line}
          </T>
        ))}
      </View>
    </View>
  )
}

/**
 * What the file says before its lines: already imported, balances that do
 * not follow (said only then), columns its format does not read (#431).
 */
export function PreviewNotices({
  detail,
  year,
}: {
  detail: ImportDetailDto
  year: string
}) {
  const gaps = detail.preview ? continuityLines(detail.preview.continuity) : []
  const ignored = detail.preview?.ignoredColumns ?? []
  return (
    <>
      {detail.alreadyImported && (
        <Notice
          icon={Copy}
          title={`Déjà importé le ${formatShortDay(
            detail.alreadyImported.committedAt.slice(0, 10),
            year,
          )}`}
        />
      )}
      {gaps.length > 0 && (
        <Notice
          icon={TriangleAlert}
          title="Des opérations semblent manquer"
          lines={gaps}
        />
      )}
      {ignored.length > 0 && (
        <Notice
          quiet
          icon={Columns3}
          title={plural(ignored.length, 'colonne ignorée', 'colonnes ignorées')}
          lines={[`Non lues : ${ignored.map((n) => `« ${n} »`).join(', ')}.`]}
        />
      )}
    </>
  )
}
