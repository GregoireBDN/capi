import { useQuery } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import {
  categoryInUse,
  describeUsage,
  moveTargets,
} from '@capi/shared/categories'
import type { CategoryDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { T } from '#/ui/T'
import { categoryFailure, usageQuery } from './queries'

/**
 * « Supprimer » (#266), a page of the category's panel: what uses it and,
 * when something does, the category of the same kind it all moves to, so
 * no operation is left without one.
 */
export function DeletePage({
  category,
  categories,
  busy,
  error,
  onBack,
  onDelete,
}: {
  category: CategoryDto
  categories: readonly CategoryDto[]
  busy: boolean
  error: string | null
  onBack: () => void
  /** With the category its content moves to, when something uses it. */
  onDelete: (target: CategoryDto | undefined) => void
}) {
  const theme = useTheme()
  const usage = useQuery(usageQuery(category.id))
  const [targetId, setTargetId] = useState<string | null>(null)
  const targets = moveTargets(categories, category)
  const moves = usage.data ? categoryInUse(usage.data) : false
  const said = usage.isError ? categoryFailure(usage.error) : error
  return (
    <DetailPage
      title={`Supprimer ${category.name} ?`}
      back="Retour à la catégorie"
      onBack={onBack}
    >
      {usage.data && (
        <T size={16.5} color={theme.muted}>
          {moves
            ? `${describeUsage(usage.data)} à déplacer vers une autre catégorie.`
            : 'Rien ne l’utilise.'}
        </T>
      )}
      {moves && targets.length > 0 && (
        <Card style={{ padding: 7 }}>
          <ChoiceRows
            value={targetId}
            onChange={setTargetId}
            options={targets.map(({ id, name, icon, color }) => ({
              value: id,
              label: name,
              icon: categoryIcon(icon),
              color: color ?? theme.muted,
            }))}
          />
        </Card>
      )}
      {moves && targets.length === 0 && (
        <T size={16.5} color={theme.destructive}>
          Aucune autre catégorie de ce type : ajoutes-en une d’abord.
        </T>
      )}
      {said && (
        <T
          size={16}
          weight={500}
          color={theme.destructive}
          accessibilityRole="alert"
          style={{ textAlign: 'center' }}
        >
          {said}
        </T>
      )}
      <View>
        <Button
          kind="danger"
          icon={Trash2}
          label={moves ? 'Déplacer et supprimer' : 'Supprimer'}
          busy={busy}
          disabled={!usage.data || (moves && targetId === null)}
          onPress={() =>
            onDelete(targets.find((target) => target.id === targetId))
          }
        />
      </View>
    </DetailPage>
  )
}
