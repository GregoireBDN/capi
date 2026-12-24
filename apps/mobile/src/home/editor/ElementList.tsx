import { ELEMENT_RULES, hasSettings, newElement } from '@capi/shared/dashboard'
import type { ElementType } from '@capi/shared/dashboard'
import { useQuery } from '@tanstack/react-query'
import { GripVertical, Plus, RotateCcw, Settings } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { accountsQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardWidgetDto } from '#/api/types.gen'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { Row } from '#/ui/Row'
import { moved, SortList } from '#/ui/SortList'
import { T } from '#/ui/T'
import { ROW } from './Choice'
import { EyeKey } from './EyeKey'
import { ELEMENT_LOOKS } from './looks'

/**
 * « Personnaliser »: one row per element in its order, held by its grip to
 * move it, an eye to show it, its accounts as small discs; ⚙ opens its
 * settings. « Ajouter » lists the elements not placed, « Par défaut » brings
 * today's dashboard back.
 */
export function ElementList({
  draft,
  missing,
  canReset,
  onDraft,
  onReset,
  onOpen,
  onDragging,
}: {
  draft: DashboardWidgetDto[]
  /** The catalogue's elements not placed yet. */
  missing: ElementType[]
  canReset: boolean
  onDraft: (draft: DashboardWidgetDto[]) => void
  onReset: () => void
  onOpen: (type: ElementType) => void
  onDragging: (dragging: boolean) => void
}) {
  const theme = useTheme()
  return (
    <>
      <View
        style={{
          gap: 6,
          paddingHorizontal: 5,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <GripVertical size={16} color={theme.muted} />
        <T size={15.5} color={theme.muted}>
          Maintenir pour déplacer
        </T>
      </View>
      <SortList
        items={draft}
        keyOf={(widget) => widget.type}
        nameOf={(widget) => ELEMENT_RULES[widget.type].name}
        height={ROW}
        onDragging={onDragging}
        onMove={(from, to) => onDraft(moved(draft, from, to))}
      >
        {(widget) => (
          <ElementRow
            widget={widget}
            onShow={(shown) =>
              onDraft(
                draft.map((own) =>
                  own.type === widget.type ? { ...own, hidden: !shown } : own,
                ),
              )
            }
            onOpen={() => onOpen(widget.type)}
          />
        )}
      </SortList>
      {missing.length > 0 && (
        <View style={{ gap: 9, marginTop: 6 }}>
          <T size={15.5} color={theme.muted} style={{ paddingHorizontal: 5 }}>
            Ajouter
          </T>
          <Card style={{ paddingVertical: 4 }}>
            {missing.map((type) => {
              const { icon, tone } = ELEMENT_LOOKS[type]
              const { name } = ELEMENT_RULES[type]
              return (
                <Press
                  key={type}
                  sink={0.98}
                  accessibilityLabel={`Ajouter ${name}`}
                  onPress={() => {
                    haptic.choice()
                    onDraft([...draft, newElement(type)])
                  }}
                >
                  <Row
                    leading={<Disc icon={icon} color={theme[tone]} />}
                    title={name}
                    trailing={<Disc icon={Plus} color={theme.primary} />}
                  />
                </Press>
              )
            })}
          </Card>
        </View>
      )}
      <Button
        kind="quiet"
        icon={RotateCcw}
        label="Par défaut"
        disabled={!canReset}
        onPress={() => {
          haptic.key()
          onReset()
        }}
      />
    </>
  )
}

function ElementRow({
  widget,
  onShow,
  onOpen,
}: {
  widget: DashboardWidgetDto
  onShow: (shown: boolean) => void
  onOpen: () => void
}) {
  const theme = useTheme()
  const { name } = ELEMENT_RULES[widget.type]
  const { icon, tone } = ELEMENT_LOOKS[widget.type]
  const settable = hasSettings(widget.type)
  return (
    <>
      {/* The name opens the settings too; ⚙ is the key that says so. */}
      <Press
        sink={0.98}
        disabled={!settable}
        accessibilityLabel={settable ? `Réglages de ${name}` : name}
        onPress={() => {
          haptic.open()
          onOpen()
        }}
        style={{
          flex: 1,
          alignSelf: 'stretch',
          gap: 12,
          paddingLeft: 4,
          flexDirection: 'row',
          alignItems: 'center',
          opacity: widget.hidden ? 0.45 : 1,
        }}
      >
        <Disc icon={icon} color={theme[tone]} />
        <View style={{ flex: 1, gap: 2 }}>
          <T size={18} weight={500} numberOfLines={1}>
            {name}
          </T>
          <ChosenAccounts ids={widget.accountIds} />
        </View>
      </Press>
      <EyeKey name={name} shown={!widget.hidden} onChange={onShow} />
      <View style={{ width: 44, marginRight: 6 }}>
        {settable && (
          <RoundKey
            label={`Réglages de ${name}`}
            icon={Settings}
            onPress={() => {
              haptic.open()
              onOpen()
            }}
          />
        )}
      </View>
    </>
  )
}

/** The chosen accounts of an element, as their kinds' discs. */
function ChosenAccounts({ ids }: { ids: string[] | null }) {
  const theme = useTheme()
  const { data } = useQuery(accountsQuery)
  if (ids === null || !data) return null
  const accounts = data.filter((account) => ids.includes(account.id))
  if (accounts.length === 0)
    return (
      <T size={14.5} color={theme.amber}>
        Aucun compte
      </T>
    )
  return (
    <View
      accessibilityLabel={`${accounts.length} comptes choisis`}
      style={{ flexDirection: 'row', gap: 4, overflow: 'hidden' }}
    >
      {accounts.map(({ id, type }) => (
        <Disc
          key={id}
          size={18}
          icon={ACCOUNT_ICONS[type].icon}
          color={theme[ACCOUNT_ICONS[type].tone]}
        />
      ))}
    </View>
  )
}
