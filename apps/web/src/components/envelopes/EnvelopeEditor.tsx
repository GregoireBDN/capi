import {
  DateField,
  FieldError,
  SETTING_GROUP_CLASS,
  SettingRow,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CalendarIcon,
  TagsIcon,
  TargetIcon,
  Trash2Icon,
} from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from '#/lib/toast'
import type { CategoryIcon, EnvelopeSummaryDto } from '#/api/types.gen'
import { LARGE_AMOUNT_CENTS } from '@capi/shared/amounts'
import {
  draftBody,
  draftChanged,
  draftError,
  editorDraft,
} from '@capi/shared/envelope-editor'
import type { EditorDraft } from '@capi/shared/envelope-editor'
import { NAME_MAX } from '@capi/shared/envelope-steps'
import { DEFAULT_CATEGORY_COLOR } from '@capi/shared/palette'
import { plural } from '@capi/shared/plural'
import { IdentityCard } from '#/components/categories'
import {
  BARE_DATE,
  BareAmountField,
  FieldLine,
  HalfFormSheet,
  WHOLE_VALUE,
} from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'
import { categoriesQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { DeleteEnvelopePage, PaysPage } from './EnvelopeEditorPages'
import {
  afterEnvelopesChanged,
  envelopeErrorMessage,
  removeEnvelope,
  updateEnvelope,
} from './queries'

/** What takes the form's place in the panel; null, the form itself. */
type EditorPage = 'pays' | 'delete' | null

/** The envelope's requests; each one closes the panel on what it did. */
function useEnvelopeActions(envelope: EnvelopeSummaryDto, close: () => void) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const onError = (e: unknown) => toast.error(envelopeErrorMessage(e))
  const save = useMutation({
    mutationFn: (draft: EditorDraft) =>
      updateEnvelope(envelope.id, {
        ...draftBody(draft, envelope.estimate !== null),
        icon: draft.icon,
      }),
    onSuccess: async () => {
      await afterEnvelopesChanged(queryClient)
      toast.success('Enveloppe enregistrée')
      close()
    },
    onError,
  })
  const archive = useMutation({
    mutationFn: () =>
      updateEnvelope(envelope.id, { archived: !envelope.archived }),
    onSuccess: async () => {
      await afterEnvelopesChanged(queryClient)
      toast.success(
        envelope.archived ? 'Enveloppe restaurée' : 'Enveloppe archivée',
      )
      close()
    },
    onError,
  })
  const remove = useMutation({
    mutationFn: () => removeEnvelope(envelope.id),
    onSuccess: async () => {
      close()
      void navigate({ to: ROUTES.reserves })
      await afterEnvelopesChanged(queryClient)
      toast.success('Enveloppe supprimée')
    },
    onError,
  })
  return { save, archive, remove }
}

/**
 * « Modifier » an envelope (#1271), a half panel like a category's: a card in
 * its colour holds its badge (a tap changes the icon), its name and the
 * colours, then a row each for what it aims at, for when, and the categories
 * it pays for, ticked on a page of the same panel. « Enregistrer » keeps it
 * all at once; archive or delete it under (its money goes back to « libre »).
 */
export function EnvelopeEditor({
  open,
  onOpenChange,
  envelope,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  envelope: EnvelopeSummaryDto
}) {
  const categories = useQuery({ ...categoriesQuery, enabled: open })
  const [draft, setDraft] = useState(() => editorDraft(envelope))
  const [page, setPage] = useState<EditorPage>(null)
  const [tried, setTried] = useState(false)
  // Before the panel is drawn, or it would open on the last one's values.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setDraft(editorDraft(envelope))
      setPage(null)
      setTried(false)
    }
  }
  const change = (part: Partial<EditorDraft>) =>
    setDraft((current) => ({ ...current, ...part }))

  const close = () => onOpenChange(false)
  const { save, archive, remove } = useEnvelopeActions(envelope, close)
  const itemised = envelope.estimate !== null
  const busy = archive.isPending || remove.isPending
  const changed = draftChanged(draft, envelope)
  const error = tried ? draftError(draft, itemised) : null
  const noName = draft.name.trim() === ''

  function shownPage(): HalfSheetPage | undefined {
    const onBack = () => setPage(null)
    if (page === 'pays')
      return {
        title: 'Paie pour',
        onBack,
        content: (
          <PaysPage
            categories={categories.data ?? []}
            value={draft.categoryIds}
            onChange={(categoryIds) => change({ categoryIds })}
          />
        ),
      }
    if (page === 'delete')
      return {
        title: `Supprimer « ${envelope.name} » ?`,
        onBack,
        content: (
          <DeleteEnvelopePage
            loading={remove.isPending}
            onDelete={() => remove.mutate()}
          />
        ),
      }
    return undefined
  }

  return (
    <HalfFormSheet
      open={open}
      onClose={close}
      title="Enveloppe"
      description="Son nom, son icône, sa couleur, son objectif et ce qu’elle paie."
      unsaved={changed}
      disabled={!changed || busy}
      loading={save.isPending}
      onSubmit={() => {
        setTried(true)
        if (draftError(draft, itemised) === null) save.mutate(draft)
      }}
      page={shownPage()}
      second={[
        {
          icon: envelope.archived ? ArchiveRestoreIcon : ArchiveIcon,
          label: envelope.archived ? 'Restaurer' : 'Archiver',
          variant: 'secondary',
          disabled: busy || save.isPending,
          onClick: () => archive.mutate(),
        },
        {
          icon: Trash2Icon,
          label: 'Supprimer',
          name: 'Supprimer l’enveloppe',
          variant: 'danger',
          disabled: busy || save.isPending,
          onClick: () => setPage('delete'),
        },
      ]}
    >
      <div className="space-y-2">
        <IdentityCard
          value={{
            name: draft.name,
            icon: draft.icon as CategoryIcon,
            color: draft.color ?? DEFAULT_CATEGORY_COLOR,
          }}
          maxLength={NAME_MAX}
          invalid={tried && noName}
          onChange={change}
        />
        {error && noName && <FieldError className="px-1">{error}</FieldError>}
      </div>
      <EnvelopeRows
        draft={draft}
        itemised={itemised}
        error={error && !noName ? error : undefined}
        onChange={change}
        onPays={() => setPage('pays')}
      />
    </HalfFormSheet>
  )
}

/** What it aims at, for when, and what it pays for: a row each. */
function EnvelopeRows({
  draft,
  itemised,
  error,
  onChange,
  onPays,
}: {
  draft: EditorDraft
  /** With an estimate the target is its lines: not typed here. */
  itemised: boolean
  /** What is wrong with the amount. */
  error?: string
  onChange: (part: Partial<EditorDraft>) => void
  onPays: () => void
}) {
  const id = useId()
  const paid = draft.categoryIds.length
  return (
    <div className={SETTING_GROUP_CLASS}>
      {!itemised && (
        <FieldLine
          icon={TargetIcon}
          color="var(--chart-1)"
          label="Montant visé"
          htmlFor={`${id}-target`}
          stacks
          error={error}
        >
          <BareAmountField
            id={`${id}-target`}
            maxCents={LARGE_AMOUNT_CENTS}
            placeholder="Sans objectif"
            aria-invalid={error !== undefined}
            value={draft.target}
            onValueChange={(target) => onChange({ target })}
          />
        </FieldLine>
      )}
      <FieldLine
        icon={CalendarIcon}
        color="var(--chart-2)"
        label="Pour le"
        htmlFor={`${id}-date`}
      >
        <DateField
          id={`${id}-date`}
          title="Pour le"
          clearable
          placeholder="Sans échéance"
          value={draft.dueDate ?? ''}
          onChange={(day) => onChange({ dueDate: day || null })}
          className={BARE_DATE}
        />
      </FieldLine>
      <SettingRow
        className={WHOLE_VALUE}
        icon={TagsIcon}
        color="var(--chart-4)"
        label="Paie pour"
        value={paid === 0 ? 'Rien' : plural(paid, 'catégorie', 'catégories')}
        onClick={onPays}
      />
    </div>
  )
}
