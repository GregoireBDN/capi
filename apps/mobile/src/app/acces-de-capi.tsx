import {
  accessTime,
  DATABASE_ACCESS,
  DATABASE_ACCESS_LABELS,
} from '@capi/shared/privacy'
import { useQuery } from '@tanstack/react-query'
import { Copy, ShieldCheck, Terminal } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useTheme } from '#/lib/theme'
import type { Tone } from '#/lib/theme'
import { databaseAccessesQuery } from '#/settings/queries'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { PanelPage } from '#/ui/PanelPage'
import { Row } from '#/ui/Row'
import { Sheet } from '#/ui/Sheet'

const LOOKS = {
  direct: [Terminal, 'warning'],
  dump: [Copy, 'destructive'],
} as const satisfies Record<string, [LucideIcon, Tone]>

/**
 * Réglages › Confidentialité › « Accès de Capi », a half panel (#743): every
 * time the person who runs the server opened the database outside the app
 * over the last year, when and how, never what.
 */
export default function DatabaseAccessPanel() {
  const theme = useTheme()
  const accesses = useQuery(databaseAccessesQuery).data?.accesses
  return (
    <Sheet>
      <PanelPage title={DATABASE_ACCESS.title} foot={40}>
        {accesses && (
          <Card style={{ paddingVertical: 4 }}>
            {accesses.length === 0 && (
              <Row
                leading={<Disc icon={ShieldCheck} color={theme.chart3} />}
                title={DATABASE_ACCESS.none}
              />
            )}
            {accesses.map(({ at, kind }) => (
              <Row
                key={`${at}-${kind}`}
                leading={
                  <Disc icon={LOOKS[kind][0]} color={theme[LOOKS[kind][1]]} />
                }
                title={DATABASE_ACCESS_LABELS[kind]}
                subtitle={accessTime(at)}
              />
            ))}
          </Card>
        )}
      </PanelPage>
    </Sheet>
  )
}
