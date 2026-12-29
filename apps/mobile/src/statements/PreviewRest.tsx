import { previewSections } from '@capi/shared/import-preview'
import { useState } from 'react'
import { View } from 'react-native'
import type { ImportDetailDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { NewsCard } from './NewsCard'
import type { LineProps } from './PreviewLines'
import { NewByDay, restFolds } from './rest-folds'
import type { Fold } from './rest-folds'

/**
 * What a statement holds besides its questions (#1649), the web's own:
 * « Nouvelles » as one card, then every other kind of lines folded into one
 * row of a card. One opens at a time: its lines show under it, and the rows
 * after it go on in a card of their own.
 */
export function PreviewRest({
  detail,
  line,
}: {
  detail: ImportDetailDto
  line: LineProps
}) {
  const theme = useTheme()
  const [open, setOpen] = useState<string | null>(null)
  const { news } = previewSections(detail.preview?.rows ?? [])
  const folds = restFolds({ detail, line, theme }).filter(
    ({ count }) => count > 0,
  )
  const toggle = (key: string) => {
    haptic.key()
    setOpen(key === open ? null : key)
  }
  const at = folds.findIndex(({ key }) => key === open)
  const rows = (some: Fold[]) =>
    some.length > 0 && (
      <Card style={{ paddingVertical: 4 }}>
        {some.map((fold) => (
          <Row
            key={fold.key}
            leading={<Disc icon={fold.icon} color={fold.color} />}
            title={fold.title}
            amount={String(fold.count)}
            open={fold.key === open}
            onPress={() => toggle(fold.key)}
          />
        ))}
      </Card>
    )
  if (news.length + folds.length === 0) return null
  return (
    <View style={{ gap: 12 }}>
      {news.length > 0 && (
        <NewsCard
          rows={news}
          line={line}
          open={open === 'news'}
          onToggle={() => toggle('news')}
        />
      )}
      {open === 'news' && <NewByDay rows={news} line={line} />}
      {rows(at < 0 ? folds : folds.slice(0, at + 1))}
      {at >= 0 && <View style={{ gap: 8 }}>{folds[at].lines()}</View>}
      {at >= 0 && rows(folds.slice(at + 1))}
    </View>
  )
}
