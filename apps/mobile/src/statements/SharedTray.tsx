import { isPdfFile } from '@capi/shared/import-queue'
import { useQuery } from '@tanstack/react-query'
import { FileSearch, FileSpreadsheet, Landmark, X } from 'lucide-react-native'
import { useState } from 'react'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { RoundKey } from '#/ui/RoundKey'
import { Row } from '#/ui/Row'
import { importsQuery } from './queries'
import { startQueue } from './queue'
import { dropGathered, readGathered, useGathered } from './shared-files'

/**
 * The files shared from another app (#1640), one under the other until
 * « Lire »: the next one shared joins them (the owner, 2026-12-29, as Claude
 * does with two pictures). Then each has its preview, in turn.
 */
export function SharedTray({ accounts }: { accounts: AccountDto[] }) {
  const theme = useTheme()
  const files = useGathered()
  const imports = useQuery(importsQuery).data ?? []
  const assistant = useModules()('assistant')
  const [busy, setBusy] = useState(false)
  if (files.length === 0) return null
  const read = async () => {
    haptic.key()
    setBusy(true)
    try {
      await readGathered((taken) =>
        startQueue(taken, { accounts, imports, picked: null, assistant }),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Card style={{ paddingVertical: 4 }}>
        {files.map((file) => {
          const pdf = isPdfFile(file)
          return (
            <Row
              key={file.uri}
              leading={
                <Disc
                  icon={pdf ? Landmark : FileSpreadsheet}
                  color={theme.primary}
                  size={44}
                />
              }
              title={file.name.replace(/\.(pdf|csv)$/i, '')}
              subtitle={pdf ? 'PDF' : 'CSV'}
              trailing={
                <RoundKey
                  icon={X}
                  label={`Retirer ${file.name}`}
                  disabled={busy}
                  onPress={() => {
                    haptic.key()
                    dropGathered(file)
                  }}
                />
              }
            />
          )
        })}
      </Card>
      <Button
        icon={FileSearch}
        label={
          files.length > 1
            ? `Lire les ${files.length} relevés`
            : 'Lire le relevé'
        }
        busy={busy}
        onPress={() => void read()}
      />
    </>
  )
}
