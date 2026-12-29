import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Keyboard, View } from 'react-native'
import type {
  CategoryDto,
  SharedBudgetMonthDto,
  SharedLineDto,
} from '#/api/types.gen'
import type { SharedLineParams } from '#/budget/open'
import { sharedLineQuery } from '#/budget/shared-queries'
import { SharedCategoriesPage } from '#/budget/SharedCategoriesPage'
import { SharedLineForm } from '#/budget/SharedLineForm'
import { IconPage } from '#/envelopes/EditorPages'
import { useTheme } from '#/lib/theme'
import { SharedLinePage } from '#/budget/SharedLinePage'
import { useLineMapping, useSharedLine } from '#/budget/use-shared-line'
import { categoriesQuery, sharedMonthQuery } from '#/lib/queries'
import { EmptyState } from '#/ui/EmptyState'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet } from '#/ui/Sheet'

type Page = 'line' | 'categories' | 'form' | 'icon'

/**
 * A shared budget's line, one half panel (#562, #1267): an existing line
 * opens on who paid what, a new one on its form. Its categories, its form
 * and the icons are pages of the same panel.
 */
export default function SharedLinePanel() {
  const params = useLocalSearchParams() as unknown as SharedLineParams
  const month = useQuery(sharedMonthQuery(params.budget, params.month))
  const categories = useQuery(categoriesQuery)
  const failed = month.isError ? month : categories.isError ? categories : null
  const line = month.data?.lines.find(({ id }) => id === params.line)
  const ready = month.data && categories.data
  return (
    <Sheet>
      {ready && (line || !params.line) ? (
        <Editor
          key={line?.id ?? 'new'}
          params={params}
          data={month.data}
          line={line}
          categories={categories.data}
        />
      ) : ready ? (
        <View style={{ padding: 18, paddingTop: 40 }}>
          <EmptyState icon={SearchX} title="Ligne introuvable" />
        </View>
      ) : (
        failed && (
          <LoadError
            error={failed.error}
            busy={failed.isFetching}
            onRetry={() => void failed.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

function Editor({
  params,
  data,
  line,
  categories,
}: {
  params: SharedLineParams
  data: SharedBudgetMonthDto
  line: SharedLineDto | undefined
  categories: readonly CategoryDto[]
}) {
  const pages: Page[] = line
    ? ['line', 'categories', 'form', 'icon']
    : ['form', 'icon']
  const theme = useTheme()
  const [page, setPage] = useState<Page>(pages[0])
  const form = useSharedLine({ budget: params.budget, month: data.month, line })
  const mapping = useLineMapping(line)
  const detail = useQuery({
    ...sharedLineQuery(line?.id ?? '', data.month),
    enabled: line !== undefined,
  })
  const go = (next: Page) => {
    Keyboard.dismiss()
    setPage(next)
  }
  const toLine = { label: 'Retour à la ligne', onPress: () => go('line') }
  const toForm = { label: 'Retour au formulaire', onPress: () => go('form') }
  const expense = categories.filter(
    (category) => category.kind === 'expense' && !category.archivedAt,
  )

  const shown: Record<Page, ReactNode> = {
    line: line && (
      <SharedLinePage
        data={data}
        line={line}
        detail={detail.data}
        categories={expense}
        busy={mapping.busy}
        onEdit={() => go('form')}
        onCategories={() => {
          mapping.reset()
          go('categories')
        }}
        onShare={mapping.share}
      />
    ),
    categories: line && (
      <SharedCategoriesPage
        categories={expense}
        picked={mapping.picked}
        back={toLine}
        onToggle={mapping.toggle}
      />
    ),
    form: (
      <SharedLineForm
        draft={form.draft}
        month={data.month}
        color={line?.color ?? null}
        spentCents={line?.spentCents ?? null}
        existing={line !== undefined}
        errors={form.errors}
        failure={form.failure}
        onBack={line ? toLine.onPress : undefined}
        onChange={form.change}
        onIcon={() => go('icon')}
      />
    ),
    icon: (
      <IconPage
        value={form.draft.icon}
        color={line?.color ?? theme.primary}
        back={toForm.label}
        onBack={toForm.onPress}
        onPick={(icon) => form.change({ icon })}
      />
    ),
  }

  return (
    <>
      <PanelPages
        step={pages.indexOf(page)}
        onStep={(step) => setPage(pages[step])}
        locked
      >
        {pages.map((own) => shown[own])}
      </PanelPages>
      {page === 'form' && (
        <SaveDock
          busy={form.saving}
          onSave={form.save}
          onDelete={line ? form.askEnd : undefined}
        />
      )}
      {page === 'categories' && (
        <SaveDock
          busy={mapping.busy}
          onSave={() => mapping.saveCategories(() => go('line'))}
        />
      )}
    </>
  )
}
