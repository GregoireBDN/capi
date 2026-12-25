import {
  callLines,
  endLabel,
  formatAge,
  formatDay,
  SCOPE_LABELS,
} from '@capi/shared/access-labels'
import type { AccessItem } from '@capi/shared/accesses'
import { useQuery } from '@tanstack/react-query'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { accessCallsQuery } from './queries'

function Fact({ label, children }: { label: string; children: string }) {
  const theme = useTheme()
  return (
    <View
      accessible
      style={{
        minHeight: 44,
        gap: 12,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <T size={16.5} color={theme.muted}>
        {label}
      </T>
      <T size={16.5} weight={500} style={{ flex: 1, textAlign: 'right' }}>
        {children}
      </T>
    </View>
  )
}

/** What it may do, its last use and its end. */
export function AccessFacts({
  access,
  now,
}: {
  access: AccessItem
  now: Date
}) {
  const renews = access.kind === 'app' && !access.expired && access.expiresAt
  return (
    <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
      <Fact label="Peut">{SCOPE_LABELS[access.scope]}</Fact>
      <Fact label="Utilisé">
        {access.lastUsedAt ? formatAge(access.lastUsedAt, now) : 'jamais'}
      </Fact>
      <Fact label="Fin">
        {renews
          ? `à renouveler le ${formatDay(renews)}`
          : endLabel(access.expiresAt, access.expired)}
      </Fact>
    </Card>
  )
}

/**
 * « Ce qu’il a fait »: its last calls as sentences, never a route, an amount
 * or a label; the API keeps them 90 days.
 */
export function AccessCalls({
  access,
  now,
}: {
  access: AccessItem
  now: Date
}) {
  const theme = useTheme()
  const calls = useQuery(accessCallsQuery(access))
  const lines = callLines(calls.data ?? [])
  return (
    <View style={{ gap: 8 }}>
      <T size={17} weight={600} accessibilityRole="header">
        Ce qu’il a fait
      </T>
      {lines.length > 0 ? (
        <Card
          accessibilityLabel="Derniers appels"
          style={{ paddingHorizontal: 16, paddingVertical: 6 }}
        >
          {lines.map((line) => (
            <View
              key={line.id}
              accessible
              style={{
                minHeight: 40,
                gap: 10,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <T size={16} style={{ flex: 1 }}>
                {line.label}
              </T>
              {line.refused && (
                <T size={14.5} weight={600} color={theme.destructive}>
                  Refusé
                </T>
              )}
              <T size={14.5} color={theme.muted}>
                {formatAge(line.createdAt, now)}
              </T>
            </View>
          ))}
        </Card>
      ) : (
        <T size={16} color={calls.isError ? theme.destructive : theme.muted}>
          {calls.isError
            ? 'Ses derniers appels ne se lisent pas'
            : calls.isPending
              ? ' '
              : 'Rien pour l’instant'}
        </T>
      )}
    </View>
  )
}
