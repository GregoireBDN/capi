import { Button, cn, Input } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CheckIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import type { ContactDto } from '#/api/types.gen'
import {
  EditorHeader,
  FORM_SHEET_FORM,
  FORM_SHEET_KEY,
  FORM_SHEET_SECOND_KEY as SECOND_KEY,
  FormSheetBody,
} from '#/components/sheets'
import { removeContactPhoto, setContactPhoto } from './contact-photo'
import { SectionTitle } from '#/components/shared'
import { wordsToSave } from '@capi/shared/people'
import { WordRows } from './ContactFields'
import { PhotoDisc, useShownPhoto } from './ContactPhotoField'
import type { PhotoDraft } from './ContactPhotoField'
import {
  afterOwedChanged,
  createContact,
  owedErrorMessage,
  removeContact,
  updateContact,
} from './queries'

/**
 * A contact's editor (#1245, the owner's « 1 · Liste », 2026-12-22): the
 * photo beside the name, then one row per word of their bank labels and a
 * row to add one; no usual day; « Enregistrer » at the bottom, under the
 * thumb, with archive and delete under it. No
 * explanatory sentence.
 */
export function ContactForm({
  contact,
  onDone,
}: {
  contact: ContactDto | null
  onDone: () => void
}) {
  const [name, setName] = useState(contact?.name ?? '')
  const [words, setWords] = useState<string[]>(contact?.matchLabels ?? [])
  const [pending, setPending] = useState('')
  const [photoDraft, setPhotoDraft] = useState<PhotoDraft>(undefined)
  const photo = useShownPhoto(contact, photoDraft)
  const actions = useContactActions(contact, onDone)
  const ok = name.trim() !== ''
  const MainIcon = contact ? CheckIcon : PlusIcon
  const draft = {
    body: {
      name: name.trim(),
      matchLabels: wordsToSave(words, pending),
      // No usual day any more (the owner, 2026-12-22): a repayment is
      // never expected before the month ends; saving clears an old one.
      repaymentDay: null,
    },
    photo: photoDraft,
  }
  return (
    <form
      className={FORM_SHEET_FORM}
      onSubmit={(event) => {
        event.preventDefault()
        if (ok) actions.save.mutate(draft)
      }}
    >
      <EditorHeader
        title={
          <span className="sr-only">
            {contact ? 'Contact' : 'Nouveau contact'}
          </span>
        }
      />
      {/* While typing, the bottom keys sit above the keyboard: the body
          needs no room of its own there. */}
      <FormSheetBody className="space-y-5 in-data-keyboard-open:pb-4!">
        <h2 className="text-3xl font-bold tracking-tight break-words">
          {name.trim() || 'Nouveau contact'}
        </h2>
        <div className="flex justify-center">
          <PhotoDisc
            name={name}
            photo={photo}
            onChange={setPhotoDraft}
            discClassName="size-28 text-4xl"
          />
        </div>
        <section className="space-y-1">
          <SectionTitle level={3} id="contact-name-title" title="Nom" />
          <Input
            id="contact-name"
            aria-labelledby="contact-name-title"
            placeholder="Nom"
            autoComplete="off"
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </section>
        <section className="space-y-1">
          <SectionTitle level={3} title="Virements" />
          <WordRows
            words={words}
            onChange={setWords}
            pending={pending}
            onPendingChange={setPending}
          />
        </section>
      </FormSheetBody>
      {/* At the bottom, under the thumb (the owner, 2026-12-20); above the
          keyboard and its accessory bar while one types. */}
      <div
        data-slot="contact-form-keys"
        className="flex shrink-0 flex-col gap-2 px-4 pt-2 pb-4 in-data-keyboard-open:pb-[calc(var(--keyboard-accessory,0px)+0.5rem)]"
      >
        <Button
          type="submit"
          className={FORM_SHEET_KEY}
          disabled={!ok}
          loading={actions.save.isPending}
        >
          {!actions.save.isPending && (
            <MainIcon aria-hidden strokeWidth={2.6} />
          )}
          {contact ? 'Enregistrer' : 'Ajouter'}
        </Button>
        {contact && <ContactKeys contact={contact} actions={actions} />}
      </div>
    </form>
  )
}

type Draft = {
  body: { name: string; matchLabels: string[]; repaymentDay: number | null }
  photo: PhotoDraft
}

function useContactActions(contact: ContactDto | null, onDone: () => void) {
  const queryClient = useQueryClient()
  const done = async (text: string) => {
    onDone()
    await afterOwedChanged(queryClient)
    toast.success(text)
  }
  const onError = (error: unknown) => toast.error(owedErrorMessage(error))
  const save = useMutation({
    mutationFn: async ({ body, photo }: Draft) => {
      const saved = contact
        ? await updateContact(contact.id, body)
        : await createContact(body)
      if (typeof photo === 'string') {
        await setContactPhoto(saved.id, photo)
      } else if (photo === null && contact?.photoAt) {
        await removeContactPhoto(saved.id)
      }
      return saved
    },
    onSuccess: () => done(contact ? 'Contact modifié' : 'Contact ajouté'),
    onError,
  })
  const archive = useMutation({
    mutationFn: () =>
      updateContact(contact!.id, { archived: !contact!.archivedAt }),
    onSuccess: () =>
      done(contact!.archivedAt ? 'Contact rétabli' : 'Contact archivé'),
    onError,
  })
  const remove = useMutation({
    mutationFn: () => removeContact(contact!.id),
    onSuccess: () => done('Contact supprimé'),
    onError,
  })
  return { save, archive, remove }
}

/**
 * Archive (or bring back) and delete, under the main key, put away while the
 * keyboard is open. A contact with a history cannot be deleted: the API says
 * so in a toast.
 */
function ContactKeys({
  contact,
  actions,
}: {
  contact: ContactDto
  actions: ReturnType<typeof useContactActions>
}) {
  const archived = contact.archivedAt !== null
  const ArchiveGlyph = archived ? ArchiveRestoreIcon : ArchiveIcon
  return (
    <div className="flex flex-wrap gap-2 in-data-keyboard-open:hidden">
      <Button
        type="button"
        variant="secondary"
        className={cn(SECOND_KEY, 'text-primary')}
        loading={actions.archive.isPending}
        onClick={() => actions.archive.mutate()}
      >
        <ArchiveGlyph aria-hidden />
        {archived ? 'Rétablir' : 'Archiver'}
      </Button>
      <Button
        type="button"
        variant="danger"
        className={SECOND_KEY}
        loading={actions.remove.isPending}
        onClick={() => actions.remove.mutate()}
      >
        <Trash2Icon aria-hidden />
        Supprimer
      </Button>
    </div>
  )
}
