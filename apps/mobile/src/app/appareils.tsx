import { deviceKind, deviceName, reuseWords } from '@capi/shared/security'
import { useQuery } from '@tanstack/react-query'
import { Laptop, Smartphone, Tablet, X } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { SessionDto } from '#/api/types.gen'
import { Failure } from '#/auth/AuthFrame'
import { Identity } from '#/auth/Identity'
import { useFresh } from '#/auth/use-fresh'
import { PanelPage } from '#/budget/PanelPage'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { endSession, sessionsQuery } from '#/settings/security-queries'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { RoundKey } from '#/ui/RoundKey'
import { Row } from '#/ui/Row'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

const ICONS = { phone: Smartphone, tablet: Tablet, computer: Laptop } as const

/** « Ici » for this device, a red « ! » for one cut by reuse detection, ✕ to end another. */
function End({ session, onEnd }: { session: SessionDto; onEnd: () => void }) {
  const theme = useTheme()
  if (session.current)
    return (
      <View
        style={{
          borderRadius: 14,
          paddingHorizontal: 11,
          paddingVertical: 5,
          backgroundColor: theme.band,
        }}
      >
        <T size={15} weight={500} color={theme.primary}>
          Ici
        </T>
      </View>
    )
  if (session.reuseDetectedAt)
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={reuseWords(session.reuseDetectedAt)}
        style={{
          width: 28,
          height: 28,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.destructive,
        }}
      >
        <T size={15} weight={600} color="#ffffff">
          !
        </T>
      </View>
    )
  return (
    <RoundKey
      kind="band"
      icon={X}
      label={`Déconnecter ${deviceName(session)}`}
      onPress={onEnd}
    />
  )
}

/**
 * Sécurité › « Appareils », a half panel (#217): where the account is signed
 * in. Ending one signs that device out at its next renewal, within 15
 * minutes; the API wants a sign-in of the last five minutes for it. This
 * phone signs out from Réglages instead.
 */
export default function DevicesPanel() {
  const theme = useTheme()
  const sessions = useQuery(sessionsQuery)
  const [failure, setFailure] = useState<string | null>(null)
  const fresh = useFresh((error) => setFailure(saveFailure(error)))
  const end = (session: SessionDto) =>
    ask({
      title: `Déconnecter ${deviceName(session)} ?`,
      about: 'Il devra se reconnecter, au plus tard dans 15 minutes.',
      action: 'Déconnecter',
      cancel: 'Annuler',
      run: () => {
        setFailure(null)
        void fresh.run(async () => {
          await endSession(session.id)
          haptic.done()
          toast({ text: `Appareil déconnecté · ${deviceName(session)}` })
        })
      },
    })
  return (
    <Sheet>
      <PanelPage title="Mes appareils" foot={40}>
        {fresh.stale ? (
          <Identity label="Déconnecter l’appareil" onDone={fresh.again} />
        ) : sessions.data ? (
          <Card
            accessibilityLabel="Appareils"
            style={{ paddingVertical: 4, opacity: fresh.busy ? 0.5 : 1 }}
          >
            {sessions.data.map((session) => (
              <Row
                key={session.id}
                leading={
                  <Disc
                    icon={ICONS[deviceKind(session.device)]}
                    color={theme.chart6}
                  />
                }
                title={deviceName(session)}
                trailing={<End session={session} onEnd={() => end(session)} />}
              />
            ))}
          </Card>
        ) : (
          sessions.isError && (
            <LoadError
              error={sessions.error}
              busy={sessions.isFetching}
              onRetry={() => void sessions.refetch()}
            />
          )
        )}
        <Failure>{failure}</Failure>
      </PanelPage>
    </Sheet>
  )
}
