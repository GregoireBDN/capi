import { Button, IconDisc, Input } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowDownLeftIcon,
  CalendarDaysIcon,
  Trash2Icon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import type { ContactDto } from '#/api/types.gen'
import {
  EditorHeader,
  FORM_SHEET_FORM,
  FormSheetBody,
} from '#/components/sheets'
import { removeContactPhoto, setContactPhoto } from './contact-photo'
import { DayPicker, WordChips, wordsToSave } from './ContactFields'
import { MockBody, mockRound2 } from './ContactMockups'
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
 * A contact's editor (#1245, the owner's « A · Fiche »): the big photo
 * disc, the name, the words of their bank labels as chips, the usual day of
 * their repayments as a row of days; « Enregistrer » at the bottom, under
 * the thumb, with archive and delete as two round keys beside it. No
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
  const [day, setDay] = useState<number | null>(contact?.repaymentDay ?? null)
  const [photoDraft, setPhotoDraft] = useState<PhotoDraft>(undefined)
  const photo = useShownPhoto(contact, photoDraft)
  const actions = useContactActions(contact, onDone)
  const ok = name.trim() !== ''
  const mock = mockRound2()
  const draft = {
    body: {
      name: name.trim(),
      matchLabels: wordsToSave(words, pending),
      repaymentDay: day,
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
      <EditorHeader title={contact ? 'Contact' : 'Nouveau contact'} />
      {/* While typing, the bottom keys sit above the keyboard: the body
          needs no room of its own there. */}
      <FormSheetBody className="space-y-5 in-data-keyboard-open:pb-4!">
        {mock ? (
          <>
            <div className="flex items-center gap-3 pt-1">
              <PhotoDisc
                name={name}
                photo={photo}
                onChange={setPhotoDraft}
                className="shrink-0"
                discClassName="size-16 text-xl"
              />
              <Input
                aria-label="Nom"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="h-12 flex-1 text-lg font-semibold md:text-lg"
              />
            </div>
            <MockBody
              variant={mock}
              words={words}
              setWords={setWords}
              pending={pending}
              setPending={setPending}
              day={day}
              setDay={setDay}
            />
          </>
        ) : (
          <>
            <div className="flex justify-center pt-2">
              <PhotoDisc
                name={name}
                photo={photo}
                onChange={setPhotoDraft}
                discClassName="size-24 text-3xl"
              />
            </div>
            <Input
              id="contact-name"
              aria-label="Nom"
              placeholder="Nom"
              autoComplete="off"
              maxLength={60}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="h-12 text-center text-xl font-semibold md:text-xl"
            />
            <Section
              id="contact-words-label"
              icon={<ArrowDownLeftIcon />}
              color="var(--chart-income)"
              label="Virements"
            >
              <WordChips
                id="contact-words"
                labelledBy="contact-words-label"
                words={words}
                onChange={setWords}
                pending={pending}
                onPendingChange={setPending}
              />
            </Section>
            <Section
              id="contact-day-label"
              icon={<CalendarDaysIcon />}
              color="var(--chart-1)"
              label="Jour"
            >
              <DayPicker
                value={day}
                onChange={setDay}
                labelledBy="contact-day-label"
              />
            </Section>
          </>
        )}
      </FormSheetBody>
      {/* At the bottom, under the thumb (the owner, 2026-12-20); above the
          keyboard and its accessory bar while one types. */}
      <div
        data-slot="contact-form-keys"
        className="flex shrink-0 items-center gap-2 px-4 pt-2 pb-4 in-data-keyboard-open:pb-[calc(var(--keyboard-accessory,0px)+0.5rem)]"
      >
        {contact && <ContactKeys contact={contact} actions={actions} />}
        <Button
          type="submit"
          size="xl"
          className="min-w-0 flex-1 whitespace-nowrap"
          disabled={!ok}
          loading={actions.save.isPending}
        >
          {contact ? 'Enregistrer' : 'Ajouter'}
        </Button>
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
 * Archive (or bring back) and delete, two round keys beside the main one.
 * A contact with a history cannot be deleted: the API says so in a toast.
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
    <>
      <Button
        type="button"
        variant="secondary"
        size="lg"
        iconOnly
        aria-label={archived ? 'Rétablir' : 'Archiver'}
        loading={actions.archive.isPending}
        onClick={() => actions.archive.mutate()}
      >
        <ArchiveGlyph aria-hidden />
      </Button>
      <Button
        type="button"
        variant="danger"
        ghost
        size="lg"
        iconOnly
        aria-label="Supprimer"
        loading={actions.remove.isPending}
        onClick={() => actions.remove.mutate()}
      >
        <Trash2Icon aria-hidden />
      </Button>
    </>
  )
}

/** A card with a tinted icon and a one-word label over its field. */
function Section({
  id,
  icon,
  color,
  label,
  children,
}: {
  id: string
  icon: ReactNode
  color: string
  label: string
  children: ReactNode
}) {
  return (
    <section className="card-surface rounded-card space-y-3 p-3">
      <div className="flex items-center gap-2">
        <IconDisc color={color} tone="tint" size="sm">
          {icon}
        </IconDisc>
        <h3 id={id} className="text-sm font-medium">
          {label}
        </h3>
      </div>
      {children}
    </section>
  )
}
