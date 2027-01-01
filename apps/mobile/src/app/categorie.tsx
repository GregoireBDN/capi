import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Archive, ArchiveRestore } from 'lucide-react-native'
import { useState } from 'react'
import { categoryChanges } from '@capi/shared/categories'
import { DEFAULT_CATEGORY_COLOR } from '@capi/shared/palette'
import { TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import type { CategoryDto } from '#/api/types.gen'
import { Form, KindPage } from '#/categories/Form'
import type { Draft } from '#/categories/Form'
import { MovePage } from '#/categories/MovePage'
import {
  categoryFailure,
  createCategory,
  removeCategory,
  updateCategory,
} from '#/categories/queries'
import { useRemoval } from '#/categories/use-removal'
import { PalettePage, WheelPage } from '#/envelopes/Colors'
import { IconPage } from '#/envelopes/EditorPages'
import { FormPages } from '#/envelopes/FormPages'
import { haptic } from '#/lib/haptics'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'

/**
 * A category added or edited (#1286), a half panel: `?id=` edits that one,
 * none adds one, of the group `?kind=` names. Its icons, its
 * colours, its type and the category its content moves to are pages of the
 * same panel.
 */
export default function CategoryPanel() {
  const { id, kind } = useLocalSearchParams<{ id?: string; kind?: string }>()
  const categories = useQuery(categoriesQuery)
  // As it opened: a deleted category leaves the list before the panel closes.
  const [category] = useState(
    () => categories.data?.find((own) => own.id === id) ?? null,
  )
  return (
    <Sheet>
      {categories.data ? (
        <Editor
          category={category}
          categories={categories.data}
          kind={TRANSACTION_KINDS.find((own) => own === kind) ?? 'expense'}
        />
      ) : (
        categories.isError && (
          <LoadError
            error={categories.error}
            busy={categories.isFetching}
            onRetry={() => void categories.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

/** `kind`: the group a new one was added from. */
const draftOf = (
  category: CategoryDto | null,
  kind: TransactionKind,
): Draft => ({
  name: category?.name ?? '',
  kind: category?.kind ?? kind,
  color: category?.color ?? DEFAULT_CATEGORY_COLOR,
  icon: category ? category.icon : 'tag',
})

type Sending = 'save' | 'archive' | 'remove' | null
type Detail = 'icon' | 'color' | 'kind' | 'move'

function Editor({
  category,
  categories,
  kind,
}: {
  category: CategoryDto | null
  categories: readonly CategoryDto[]
  kind: TransactionKind
}) {
  const theme = useTheme()
  const [draft, setDraft] = useState(() => draftOf(category, kind))
  const [detail, setDetail] = useState<Detail>('icon')
  const [step, setStep] = useState(0)
  const changed =
    JSON.stringify(draft) !== JSON.stringify(draftOf(category, kind))
  const [sending, setSending] = useState<Sending>(null)
  const [error, setError] = useState<string | null>(null)
  const letGo = useUnsaved(changed && sending === null)
  const clear = () => setError(null)

  /** One request, then the panel closes on what it did. */
  async function send(
    kind: Exclude<Sending, null>,
    run: () => Promise<Parameters<typeof toast>[0]>,
  ) {
    if (sending) return
    setSending(kind)
    setError(null)
    try {
      const said = await run()
      haptic.done()
      letGo()
      router.back()
      toast(said)
    } catch (failure) {
      haptic.refused()
      setError(categoryFailure(failure))
      setSending(null)
    }
  }
  const change = (part: Partial<Draft>) => {
    clear()
    setDraft((current) => ({ ...current, ...part }))
  }
  const open = (page: Detail) => {
    clear()
    setDetail(page)
    setStep(1)
  }
  const back = () => setStep(0)
  const name = draft.name.trim()

  const save = () =>
    void send('save', async () => {
      if (!category) {
        const saved = await createCategory({ ...draft, name })
        return { text: `Catégorie ajoutée · ${saved.name}` }
      }
      const body = categoryChanges(category, { ...draft, name })
      // A name that only lost its spaces: nothing to send.
      if (Object.keys(body).length > 0) await updateCategory(category.id, body)
      return { text: `Catégorie modifiée · ${name}` }
    })

  const archive = (existing: CategoryDto) => {
    haptic.key()
    void send('archive', async () => {
      const archived = !existing.archivedAt
      const saved = await updateCategory(existing.id, { archived })
      if (!archived) return { text: `Catégorie restaurée · ${saved.name}` }
      return {
        text: `Catégorie archivée · ${saved.name}`,
        action: {
          label: 'Annuler',
          run: () => {
            haptic.key()
            updateCategory(saved.id, { archived: false }).catch(
              (failure: unknown) => toastFailed(categoryFailure(failure)),
            )
          },
        },
      }
    })
  }

  const remove = (existing: CategoryDto, target: CategoryDto | undefined) =>
    void send('remove', async () => {
      await removeCategory(existing.id, target?.id)
      return {
        text: target
          ? `Catégorie supprimée · Rangée dans ${target.name}`
          : `Catégorie supprimée · ${existing.name}`,
      }
    })

  const removal = useRemoval({
    category,
    categories,
    onRemove: remove,
    onChoose: () => open('move'),
  })

  const pages = {
    icon: (
      <IconPage
        value={draft.icon ?? 'tag'}
        color={draft.color}
        onBack={back}
        onPick={(icon) => change({ icon: icon as Draft['icon'] })}
      />
    ),
    color: (
      <PalettePage
        value={draft.color}
        back="Retour à la catégorie"
        onBack={back}
        onPick={(color) => change({ color })}
        onFree={() => setStep(2)}
      />
    ),
    kind: (
      <KindPage
        value={draft.kind}
        onBack={back}
        onPick={(next) => change({ kind: next })}
      />
    ),
    move: category && (
      <MovePage
        category={category}
        targets={removal.targets}
        value={removal.targetId}
        onBack={back}
        onPick={(target) => {
          back()
          removal.askWith(target)
        }}
      />
    ),
  }

  return (
    <>
      <FormPages
        step={step}
        onStep={setStep}
        form={
          <Form
            category={category}
            draft={draft}
            onChange={change}
            onOpen={open}
          />
        }
        detail={detail}
        pages={pages}
        wheel={
          <WheelPage
            value={draft.color}
            icon={draft.icon ?? 'tag'}
            onBack={() => setStep(1)}
            onPick={(color) => {
              change({ color })
              back()
            }}
          />
        }
      />
      {step === 0 && (
        <SaveDock
          label={category ? 'Enregistrer' : 'Ajouter'}
          onSave={save}
          onDelete={category ? removal.start : undefined}
          beside={
            category
              ? {
                  icon: category.archivedAt ? ArchiveRestore : Archive,
                  label: category.archivedAt ? 'Restaurer' : 'Archiver',
                  busy: sending === 'archive',
                  onPress: () => archive(category),
                }
              : undefined
          }
          busy={sending === 'save'}
          disabled={sending !== null || name === '' || !changed}
          above={
            error && (
              <T
                size={15}
                color={theme.destructive}
                accessibilityRole="alert"
                style={{ textAlign: 'center' }}
              >
                {error}
              </T>
            )
          }
        />
      )}
    </>
  )
}
