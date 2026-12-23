import { Inbox, PiggyBank, Plus, RotateCw } from 'lucide-react-native'
import { View } from 'react-native'
import { ERROR_TITLES } from '#/lib/error-kind'
import type { ErrorKind } from '#/lib/error-kind'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { ErrorScreen } from '#/ui/ErrorScreen'
import { Shown } from './Frame'

const nothing = () => undefined

export function Empties() {
  const theme = useTheme()
  return (
    <>
      <Shown title="Page vide">
        <EmptyState icon={PiggyBank} title="Pas encore de budget">
          <Button icon={Plus} label="Créer un budget" onPress={nothing} />
        </EmptyState>
      </Shown>
      <Shown title="Dans une carte">
        <Card>
          <EmptyState
            inline
            icon={Inbox}
            color={theme.chart3}
            title="Rien à confirmer"
            note="Dernier relevé le 16 déc."
          />
        </Card>
      </Shown>
    </>
  )
}

export function Errors() {
  return (Object.keys(ERROR_TITLES) as ErrorKind[]).map((kind) => (
    <View key={kind}>
      <ErrorScreen kind={kind}>
        {kind === 'server' && (
          <Button icon={RotateCw} label="Réessayer" onPress={nothing} />
        )}
      </ErrorScreen>
    </View>
  ))
}
