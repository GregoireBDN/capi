import { SCOPE_LABELS, SCOPE_TABLE } from '@capi/shared/access-labels'
import { Check, Minus } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'

const COLUMN = 76

function Mark({ yes }: { yes: boolean }) {
  const theme = useTheme()
  return (
    <View
      accessible
      accessibilityLabel={yes ? 'oui' : 'non'}
      style={{ width: COLUMN, alignItems: 'center' }}
    >
      {yes ? (
        <Check size={20} color={theme.good} strokeWidth={2.6} />
      ) : (
        <Minus size={20} color={theme.track} strokeWidth={2.6} />
      )}
    </View>
  )
}

/**
 * « Que peut faire … ? » (#1289): a table, one line per thing and a ✓ under
 * « Lire » and « Classer », then the two keys that choose. Nothing deletes.
 */
export function ScopeTable({
  onChoose,
}: {
  onChoose: (scope: 'read' | 'write') => void
}) {
  const theme = useTheme()
  return (
    <>
      <Card style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
          {['Lire', 'Classer'].map((head) => (
            <T
              key={head}
              size={14.5}
              weight={600}
              color={theme.muted}
              style={{ width: COLUMN, textAlign: 'center' }}
            >
              {head}
            </T>
          ))}
        </View>
        {SCOPE_TABLE.map(({ key, label, read, write }) => (
          <View
            key={key}
            accessible
            accessibilityLabel={`${label} : lire ${read ? 'oui' : 'non'}, classer ${write ? 'oui' : 'non'}`}
            style={{
              minHeight: 38,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <T size={16.5} numberOfLines={1} style={{ flex: 1 }}>
              {label}
            </T>
            <Mark yes={read} />
            <Mark yes={write} />
          </View>
        ))}
      </Card>
      <Button
        kind="quiet"
        label={SCOPE_LABELS.read}
        onPress={() => onChoose('read')}
      />
      <Button label={SCOPE_LABELS.write} onPress={() => onChoose('write')} />
    </>
  )
}
