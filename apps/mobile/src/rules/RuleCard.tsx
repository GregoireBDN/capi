import { ChevronRight, Tag } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { ink, pale, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import type { RuleEditor } from './use-rule-editor'

const PATTERN_MAX = 255

/**
 * The rule itself (#1254, the owner's choice): one card, the word looked
 * for on white, over the category it files into, on that category's own
 * colour. The word is typed where it stands; the category opens its page.
 */
export function RuleCard({
  editor,
  onCategory,
}: {
  editor: RuleEditor
  onCategory: () => void
}) {
  const theme = useTheme()
  const { form, category, errors, change } = editor
  const regex = form.matchType === 'regex'
  const color = category?.color ?? theme.primary
  const words = regex ? 'Le libellé correspond à' : 'Le libellé contient'
  return (
    <Card style={{ overflow: 'hidden' }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 }}>
        <T
          size={15.5}
          color={errors.labelPattern ? theme.destructive : theme.muted}
        >
          {words}
        </T>
        <TextInput
          accessibilityLabel={words}
          placeholder={regex ? '^PRLV .*EDF' : 'UBER EATS'}
          placeholderTextColor={theme.muted}
          value={form.labelPattern}
          maxLength={PATTERN_MAX}
          maxFontSizeMultiplier={LARGEST_TEXT}
          autoCapitalize={regex ? 'none' : 'characters'}
          autoCorrect={false}
          spellCheck={false}
          returnKeyType="done"
          onChangeText={(labelPattern) => change({ labelPattern })}
          style={{
            minHeight: 48,
            minWidth: 0,
            fontSize: regex ? 18 : 23,
            fontFamily: face(regex ? 500 : 700),
            color: theme.foreground,
          }}
        />
      </View>
      <Press
        sink={0.98}
        accessibilityLabel={`Classer dans : ${category?.name ?? 'choisir une catégorie'}`}
        onPress={() => {
          haptic.open()
          onCategory()
        }}
        style={{
          minHeight: 72,
          gap: 13,
          paddingHorizontal: 16,
          paddingVertical: 12,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: pale(color, theme.card, theme),
        }}
      >
        <Disc
          icon={category ? categoryIcon(category.icon) : Tag}
          color={color}
          size={42}
          solid
        />
        <View style={{ flex: 1 }}>
          <T size={20} weight={700} numberOfLines={2}>
            {category?.name ?? 'Choisir une catégorie'}
          </T>
          {category?.archivedAt && (
            <T size={15.5} color={theme.amber}>
              Catégorie archivée
            </T>
          )}
        </View>
        <ChevronRight size={20} color={ink(color, theme)} />
      </Press>
    </Card>
  )
}
