import {
  committedDetails,
  forReviewWords,
  pdfTitle,
} from '@capi/shared/import-preview'
import { plural } from '@capi/shared/plural'
import { formatShortPeriod } from '@capi/shared/statements'
import { router } from 'expo-router'
import { CircleCheck } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import { KeepPdf } from './KeepPdf'
import type { PickedFile } from '#/lib/pick-files'
import type { Outcome } from './Preview'

/**
 * « Import terminé »: what was added and where, what waits in « À revoir »,
 * then the operations, the PDF kept in the vault (#789), and the next file
 * of the same choice (#793) or the page again.
 */
export function Success({
  outcome,
  year,
  file,
  more,
  onDone,
}: {
  outcome: Outcome
  year: string
  /** The file just imported, while this session still holds it. */
  file?: PickedFile
  /** Files of the same choice wait: « Suivant » instead of « Terminé ». */
  more: boolean
  onDone: () => void
}) {
  const theme = useTheme()
  const { detail, forReview } = outcome
  const details = committedDetails(detail.counts)
  const open = (review: boolean) => {
    haptic.open()
    router.push(
      review
        ? {
            pathname: '/transactions',
            params: { review: 'true', month: 'all' },
          }
        : '/transactions',
    )
  }
  return (
    <Card style={{ padding: 22, gap: 18, alignItems: 'center' }}>
      <Disc icon={CircleCheck} color={theme.good} size={68} />
      <View style={{ gap: 4, alignItems: 'center' }}>
        <T size={22} weight={600} accessibilityRole="header">
          Import terminé
        </T>
        <T style={{ textAlign: 'center' }}>
          {plural(
            detail.counts.inserted,
            'opération ajoutée',
            'opérations ajoutées',
          )}{' '}
          à {detail.accountName}
        </T>
        <T
          size={16}
          color={theme.muted}
          tabular
          style={{ textAlign: 'center' }}
        >
          {formatShortPeriod(detail.periodStart, detail.periodEnd, year)}
          {details ? ` · ${details}` : ''}
        </T>
        {forReview > 0 && (
          <T size={16} color={theme.amber} style={{ textAlign: 'center' }}>
            {forReviewWords(forReview)}
          </T>
        )}
      </View>
      <View style={{ alignSelf: 'stretch', gap: 10 }}>
        <Button
          kind={more ? 'quiet' : 'solid'}
          label="Voir les opérations"
          onPress={() => open(false)}
        />
        {forReview > 0 && (
          <Button kind="quiet" label="À revoir" onPress={() => open(true)} />
        )}
        {file && (
          <KeepPdf
            file={file}
            fields={{
              kind: 'bank_statement',
              title: pdfTitle(file.name),
              accountId: detail.accountId,
              importId: detail.id,
              periodStart: detail.periodStart ?? undefined,
              periodEnd: detail.periodEnd ?? undefined,
            }}
          />
        )}
        <Button
          kind={more ? 'solid' : 'quiet'}
          label={more ? 'Suivant' : 'Terminé'}
          onPress={onDone}
        />
      </View>
    </Card>
  )
}
