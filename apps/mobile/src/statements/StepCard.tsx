import { readRows } from '@capi/shared/csv-rows'
import { isPdfFile } from '@capi/shared/import-queue'
import { shownStep } from '@capi/shared/next-steps'
import type { NextSteps } from '@capi/shared/next-steps'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { PdfPage } from '#/documents/PdfPage'
import type { PickedFile } from '#/lib/pick-files'
import { pale, useTheme } from '#/lib/theme'
import { CsvSheet } from './CsvSheet'
import { importQuery } from './queries'
import type { Step } from './queue'
import { StepBody } from './StepBody'
import { StepWords } from './StepWords'

const RADIUS = 30
/** The page shown is cut by the white card, which covers its corner. */
const PICTURE = { most: 236, least: 150, share: 0.28, top: 22, width: 0.8 }

/**
 * The step on screen (#1648): the document, then what it is and what is left
 * to do of it, across the page. One at a time (the owner, 2026-12-29).
 */
export function StepCard({
  list,
  accounts,
  alone = false,
}: {
  list: NextSteps<PickedFile>
  accounts: AccountDto[]
  /** One file on Relevés: its preview opens as soon as it is read. */
  alone?: boolean
}) {
  const theme = useTheme()
  const step = shownStep(list)
  if (!step) return null
  return (
    <View
      style={{
        borderRadius: RADIUS,
        overflow: 'hidden',
        backgroundColor: pale(theme.primary, theme.card, theme),
      }}
    >
      <Picture key={`page-${step.key}`} step={step} />
      <View
        style={{
          padding: 18,
          gap: 16,
          borderRadius: RADIUS,
          backgroundColor: theme.card,
          boxShadow: theme.shadow,
        }}
      >
        <StepWords step={step} list={list} accounts={accounts} />
        {!step.done && (
          <StepBody
            key={step.key}
            step={step}
            accounts={accounts}
            alone={alone}
          />
        )}
      </View>
    </View>
  )
}

/** The top of its first page, an export's operations; else nothing. */
function Picture({ step: { item, importId } }: { step: Step }) {
  const { height: screen } = useWindowDimensions()
  const [width, setWidth] = useState(0)
  const read = useQuery({
    ...importQuery(importId ?? ''),
    enabled: importId !== null,
  }).data?.preview
  if (item.kind === 'kept' || item.kind === 'error') return null
  const sheet = Math.round(width * PICTURE.width)
  const height = Math.max(
    PICTURE.least,
    Math.min(PICTURE.most, screen * PICTURE.share),
  )
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{
        height,
        marginBottom: -RADIUS,
        paddingTop: PICTURE.top,
        alignItems: 'center',
        overflow: 'hidden',
      }}
    >
      {width > 0 &&
        (isPdfFile(item.file) ? (
          <PdfPage
            uri={item.file.uri}
            width={sheet}
            height={height}
            radius={14}
          />
        ) : (
          <CsvSheet
            width={sheet}
            height={height}
            csv={read ? readRows(read.rows) : undefined}
          />
        ))}
    </View>
  )
}
