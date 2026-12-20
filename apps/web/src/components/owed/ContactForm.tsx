import { Button, cn, IconDisc, Input } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowDownLeftIcon,
  CalendarDaysIcon,
  ChevronRightIcon,
  Trash2Icon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import type { ContactDto } from '#/api/types.gen'
import { EditorHeader, FORM_SHEET_FORM, FormSheetBody } from '#/components/sheets'
import { removeContactPhoto, setContactPhoto } from './contact-photo'
import { DayPicker, WordChips, wordsToSave } from './ContactFields'
import { PhotoDisc, useShownPhoto } from './ContactPhotoField'
import type { PhotoDraft } from './ContactPhotoField'
import {
  afterOwedChanged,
  createContact,
  owedErrorMessage,
  removeContact,
  updateContact,
} from './queries'

// MOCKUP ONLY (#1245): the three directions shown to the owner.
type Variant = 'A' | 'B' | 'C'
function mockVariant(): Variant {
  if (typeof localStorage === 'undefined') return 'A'
  const v = localStorage.getItem('capi.contact-mock')
  return v === 'B' || v === 'C' ? v : 'A'
}

const BLUE = 'var(--chart-1)'
const GREEN = 'var(--chart-income)'

/**
 * A contact's editor (#1245): the photo, the name, the words of their bank
 * labels as chips, the usual day of their repayments; « Enregistrer » at
 * the bottom, under the thumb. No explanatory sentence.
 */
export function ContactForm({
  contact,
  onDone,
}: {
  contact: ContactDto | null
  onDone: () => void
}) {
  const variant = mockVariant()
  const queryClient = useQueryClient()
  const [name, setName] = useState(contact?.name ?? '')
  const [words, setWords] = useState<string[]>(contact?.matchLabels ?? [])
  const [pending, setPending] = useState('')
  const [day, setDay] = useState<number | null>(contact?.repaymentDay ?? null)
  const [open, setOpen] = useState<'words' | 'day' | null>(null)
  const [photoDraft, setPhotoDraft] = useState<PhotoDraft>(undefined)
  const photo = useShownPhoto(contact, photoDraft)
  const ok = name.trim() !== ''
  const done = async (text: string) => {
    onDone()
    await afterOwedChanged(queryClient)
    toast.success(text)
  }
  const save = useMutation({
    mutationFn: async () => {
      const body = {
        name: name.trim(),
        matchLabels: wordsToSave(words, pending),
        repaymentDay: day,
      }
      const saved = contact
        ? await updateContact(contact.id, body)
        : await createContact(body)
      if (typeof photoDraft === 'string') {
        await setContactPhoto(saved.id, photoDraft)
      } else if (photoDraft === null && contact?.photoAt) {
        await removeContactPhoto(saved.id)
      }
      return saved
    },
    onSuccess: () => done(contact ? 'Contact modifié' : 'Contact ajouté'),
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const archive = useMutation({
    mutationFn: () =>
      updateContact(contact!.id, { archived: !contact!.archivedAt }),
    onSuccess: () =>
      done(contact!.archivedAt ? 'Contact rétabli' : 'Contact archivé'),
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const remove = useMutation({
    mutationFn: () => removeContact(contact!.id),
    onSuccess: () => done('Contact supprimé'),
    onError: (error) => toast.error(owedErrorMessage(error)),
  })

  const disc = (className?: string, discClassName?: string) => (
    <PhotoDisc
      name={name}
      photo={photo}
      onChange={setPhotoDraft}
      className={className}
      discClassName={discClassName}
    />
  )
  const nameInput = (className?: string) => (
    <Input
      id="contact-name"
      aria-label="Nom"
      placeholder="Nom"
      autoComplete="off"
      maxLength={60}
      value={name}
      onChange={(event) => setName(event.target.value)}
      className={className}
    />
  )
  const wordChips = (
    <WordChips
      id="contact-words"
      words={words}
      onChange={setWords}
      pending={pending}
      onPendingChange={setPending}
    />
  )
  const archiveLabel = contact?.archivedAt ? 'Rétablir' : 'Archiver'
  const ArchiveGlyph = contact?.archivedAt ? ArchiveRestoreIcon : ArchiveIcon
  const submit = (
    <Button
      type="submit"
      size="xl"
      className="min-w-0 flex-1"
      disabled={!ok}
      loading={save.isPending}
    >
      {contact ? 'Enregistrer' : 'Ajouter'}
    </Button>
  )
  const iconKeys = contact && (
    <>
      <Button
        type="button"
        variant="secondary"
        size="xl"
        iconOnly
        aria-label={archiveLabel}
        loading={archive.isPending}
        onClick={() => archive.mutate()}
      >
        <ArchiveGlyph aria-hidden />
      </Button>
      <Button
        type="button"
        variant="danger"
        ghost
        size="xl"
        iconOnly
        aria-label="Supprimer"
        loading={remove.isPending}
        onClick={() => remove.mutate()}
      >
        <Trash2Icon aria-hidden />
      </Button>
    </>
  )

  let body: ReactNode
  let footer: ReactNode
  let onBack: (() => void) | undefined
  let title = contact ? 'Contact' : 'Nouveau contact'
  if (variant === 'A') {
    // A · Fiche: the big disc, the name, two cards, the actions at the bottom.
    body = (
      <>
        <div className="flex justify-center pt-2">
          {disc(undefined, 'size-24 text-3xl')}
        </div>
        {nameInput('h-12 text-center text-xl font-semibold')}
        <Section icon={<ArrowDownLeftIcon />} color={GREEN} label="Virements" id="l-words">
          {wordChips}
        </Section>
        <Section icon={<CalendarDaysIcon />} color={BLUE} label="Jour" id="l-day">
          <DayPicker value={day} onChange={setDay} layout="strip" labelledBy="l-day" />
        </Section>
      </>
    )
    footer = (
      <>
        {iconKeys}
        {submit}
      </>
    )
  } else if (variant === 'B') {
    // B · Calendrier: photo and name side by side, the whole month at once.
    body = (
      <>
        <div className="flex items-center gap-3 pt-1">
          {disc('shrink-0', 'size-16 text-xl')}
          {nameInput('h-12 flex-1 text-lg font-semibold')}
        </div>
        <Section icon={<ArrowDownLeftIcon />} color={GREEN} label="Virements" id="l-words">
          {wordChips}
        </Section>
        <Section icon={<CalendarDaysIcon />} color={BLUE} label="Jour" id="l-day">
          <DayPicker value={day} onChange={setDay} layout="grid" labelledBy="l-day" />
        </Section>
        {contact && (
          <div className="flex justify-center gap-2 pt-1">
            <Button type="button" variant="secondary" ghost size="sm" loading={archive.isPending} onClick={() => archive.mutate()}>
              <ArchiveGlyph aria-hidden />
              {archiveLabel}
            </Button>
            <Button type="button" variant="danger" ghost size="sm" loading={remove.isPending} onClick={() => remove.mutate()}>
              <Trash2Icon aria-hidden />
              Supprimer
            </Button>
          </div>
        )}
      </>
    )
    footer = submit
  } else if (open === null) {
    // C · Lignes: a short summary, each line opens its own screen.
    body = (
      <>
        <div className="flex flex-col items-center gap-3 pt-2">
          {disc(undefined, 'size-24 text-3xl')}
          {nameInput('h-12 text-center text-xl font-semibold')}
        </div>
        <div className="card-surface rounded-card py-1">
          <Line
            icon={<ArrowDownLeftIcon />}
            color={GREEN}
            label="Virements"
            value={wordsToSave(words, pending).join(', ') || '—'}
            onClick={() => setOpen('words')}
          />
          <Line
            icon={<CalendarDaysIcon />}
            color={BLUE}
            label="Jour"
            value={day === null ? 'Fin du mois' : `le ${day}`}
            onClick={() => setOpen('day')}
          />
        </div>
        {contact && (
          <div className="card-surface rounded-card py-1">
            <Line icon={<ArchiveGlyph />} label={archiveLabel} onClick={() => archive.mutate()} />
            <Line icon={<Trash2Icon />} label="Supprimer" danger onClick={() => remove.mutate()} />
          </div>
        )}
      </>
    )
    footer = submit
  } else {
    onBack = () => setOpen(null)
    title = open === 'words' ? 'Virements' : 'Jour'
    body =
      open === 'words' ? (
        <div className="card-surface rounded-card p-3">{wordChips}</div>
      ) : (
        <DayPicker value={day} onChange={setDay} layout="grid" labelledBy="l-day" />
      )
    footer = (
      <Button type="button" size="xl" className="flex-1" onClick={onBack}>
        OK
      </Button>
    )
  }

  return (
    <form
      className={FORM_SHEET_FORM}
      onSubmit={(event) => {
        event.preventDefault()
        if (ok) save.mutate()
      }}
    >
      <EditorHeader title={title} onBack={onBack} />
      <FormSheetBody className="space-y-5">{body}</FormSheetBody>
      {/* At the bottom, under the thumb (the owner, 2026-12-20). */}
      <div
        data-slot="contact-form-footer"
        className="flex shrink-0 items-center gap-2 px-4 pt-2 pb-4 in-data-keyboard-open:pb-[calc(var(--keyboard-accessory,0px)+0.5rem)]"
      >
        {footer}
      </div>
    </form>
  )
}

function Section({
  icon,
  color,
  label,
  id,
  children,
}: {
  icon: ReactNode
  color: string
  label: string
  id: string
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

function Line({
  icon,
  color,
  label,
  value,
  danger = false,
  onClick,
}: {
  icon: ReactNode
  color?: string
  label: string
  value?: string
  danger?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'hover:bg-muted flex min-h-11 w-full items-center gap-3 px-3 text-left text-base',
        danger && 'text-destructive',
      )}
    >
      <IconDisc color={color} tone="tint" size="sm">
        {icon}
      </IconDisc>
      <span className="shrink-0">{label}</span>
      {value !== undefined && (
        <>
          <span className="text-muted-foreground min-w-0 flex-1 truncate text-right">
            {value}
          </span>
          <ChevronRightIcon className="text-muted-foreground size-4 shrink-0" aria-hidden />
        </>
      )}
    </button>
  )
}
