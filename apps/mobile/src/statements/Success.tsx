import {
  addedWords,
  committedDetails,
  pdfTitle,
} from '@capi/shared/import-preview'
import { router } from 'expo-router'
import { Shapes } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { TextLink } from '#/ui/TextLink'
import { DoneCard } from './DoneCard'
import { KeepPdf } from './KeepPdf'
import type { PickedFile } from '#/lib/pick-files'
import type { Outcome } from './Preview'

/**
 * A statement added: the full blue card with how many operations came in,
 * what waits in « À revoir », the PDF to keep in the vault (#789), then the
 * next file of the same choice (#793) or the page again. The web's own.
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
  /** Files of the same choice wait: « Suivant » is then the card's key. */
  more: boolean
  onDone: () => void
}) {
  const theme = useTheme()
  const { detail, forReview, columns } = outcome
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
  const see = { label: 'Voir les opérations', onPress: () => open(false) }
  const done = { label: more ? 'Suivant' : 'Terminé', onPress: onDone }
  return (
    <View style={{ gap: 11 }}>
      <DoneCard
        detail={detail}
        year={year}
        columns={columns}
        count={detail.counts.inserted}
        words={addedWords(detail.counts.inserted)}
        details={committedDetails(detail.counts)}
        action={more ? done : see}
      />
      {forReview > 0 && (
        <Row
          card
          leading={<Disc icon={Shapes} color={theme.primary} size={42} />}
          title="À revoir"
          amount={String(forReview)}
          onPress={() => open(true)}
        />
      )}
      {file && (
        <KeepPdf
          row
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
      <TextLink {...(more ? see : done)} />
    </View>
  )
}
