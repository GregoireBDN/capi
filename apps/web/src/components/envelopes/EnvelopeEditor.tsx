import {
  ConfirmDialog,
  DateField,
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
import type { ComponentProps } from 'react'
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
import { colorIcon } from '@capi/shared/flags'
import { NAME_MAX } from '@capi/shared/envelope-steps'
import { DEFAULT_CATEGORY_COLOR } from '@capi/shared/palette'
import { plural } from '@capi/shared/plural'
import { QUESTIONS } from '@capi/shared/questions'
import {
  categoryIconComponent,
  colorPages,
  IdentityCard,
} from '#/components/categories'
import type { ColorStep } from '#/components/categories'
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
import { PaysPage } from './EnvelopeEditorPages'
import {
  afterEnvelopesChanged,
  envelopeErrorMessage,
  removeEnvelope,
  updateEnvelope,
} from './queries'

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

/** « Archiver » (or « Restaurer ») and « Supprimer », under the main key. */
const footKeys = (
  { archived }: EnvelopeSummaryDto,
  keys: { disabled: boolean; onArchive: () => void; onDelete: () => void },
): ComponentProps<typeof HalfFormSheet>['second'] => [
  {
    icon: archived ? ArchiveRestoreIcon : ArchiveIcon,
    label: archived ? 'Restaurer' : 'Archiver',
    variant: 'secondary',
    disabled: keys.disabled,
    onClick: keys.onArchive,
  },
  {
    icon: Trash2Icon,
    label: 'Supprimer',
    name: 'Supprimer l’enveloppe',
    variant: 'danger',
    disabled: keys.disabled,
    onClick: keys.onDelete,
  },
]

/** « Supprimer Vacances ? », with the envelope's own icon (#1875). */
function DeleteQuestion({
  envelope,
  remove,
  ...shown
}: {
  envelope: EnvelopeSummaryDto
  remove: { isPending: boolean; mutate: () => void }
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <ConfirmDialog
      {...shown}
      question={QUESTIONS.envelope(envelope.name)}
      look={{
        icon: categoryIconComponent(envelope.icon),
        color: envelope.color,
      }}
      loading={remove.isPending}
      onConfirm={() => remove.mutate()}
    />
  )
}

/**
 * « Modifier » an envelope (#1271), a half panel like a category's: its badge
 * (a tap changes the icon) and its name, a row each for the name and the colour
 * under it (#1707), then for what it aims at, for when, and the categories it
 * pays for, ticked on a page of the same panel. « Enregistrer » keeps it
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
  /** What takes the form's place in the panel: « Paie pour », the colours. */
  const [shown, setShown] = useState<'pays' | ColorStep | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [tried, setTried] = useState(false)
  // Before the panel is drawn, or it would open on the last one's values.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setDraft(editorDraft(envelope))
      setShown(null)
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

  const look = {
    icon: draft.icon as CategoryIcon,
    color: draft.color ?? DEFAULT_CATEGORY_COLOR,
  }
  const pages: Record<'pays' | ColorStep, HalfSheetPage> = {
    pays: {
      title: 'Paie pour',
      onBack: () => setShown(null),
      content: (
        <PaysPage
          categories={categories.data ?? []}
          value={draft.categoryIds}
          onChange={(categoryIds) => change({ categoryIds })}
        />
      ),
    },
    ...colorPages({
      value: look.color,
      icon: colorIcon(look.icon),
      onShow: setShown,
      onPick: (color) => change({ color }),
    }),
  }

  return (
    <HalfFormSheet
      open={open}
      onClose={close}
      title="Enveloppe"
      description="Son nom, son icône, sa couleur, son objectif et ce qu’elle paie."
      card
      unsaved={changed}
      disabled={!changed || busy}
      loading={save.isPending}
      onSubmit={() => {
        setTried(true)
        if (draftError(draft, itemised) === null) save.mutate(draft)
      }}
      page={shown ? pages[shown] : undefined}
      second={footKeys(envelope, {
        disabled: busy || save.isPending,
        onArchive: () => archive.mutate(),
        onDelete: () => setDeleting(true),
      })}
    >
      <IdentityCard
        value={{ ...look, name: draft.name }}
        unnamed="Enveloppe"
        placeholder="Vacances"
        maxLength={NAME_MAX}
        error={error && noName ? error : undefined}
        onChange={change}
        onFlag={(icon) => change({ icon })}
        onColor={() => setShown('color')}
      />
      <EnvelopeRows
        draft={draft}
        itemised={itemised}
        error={error && !noName ? error : undefined}
        onChange={change}
        onPays={() => setShown('pays')}
      />
      <DeleteQuestion
        envelope={envelope}
        open={open && deleting}
        onOpenChange={setDeleting}
        remove={remove}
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
