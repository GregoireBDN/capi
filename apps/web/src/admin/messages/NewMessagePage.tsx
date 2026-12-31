import { Button, Input, Label, Textarea, cn } from '@capi/ui'
import {
  ANNOUNCEMENT_BODY_MAX,
  ANNOUNCEMENT_KINDS,
  ANNOUNCEMENT_PAGES,
  ANNOUNCEMENT_REPEATS,
  ANNOUNCEMENT_TITLE_MAX,
} from '@capi/shared/announcements'
import { keysOf } from '@capi/shared/usage'
import { useNavigate } from '@tanstack/react-router'
import { SendIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { AdminAnnouncementsDto } from '#/api/types.gen'
import { LoadError } from '#/components/errors'
import { toast } from '#/lib/toast'
import { Pile } from '../charts/bead'
import { Page } from '../pages/parts'
import { persons } from '../pages/persons'
import { ADMIN_PAGES, ADMIN_PATHS } from '../paths'
import {
  audienceName,
  audienceOf,
  draftOf,
  lengthName,
  startName,
  toSend,
  withKind,
} from './draft'
import type { Draft } from './draft'
import { asPerson } from './faces'
import { KIND_ICONS } from './kind-icons'
import { PhonePreview } from './PhonePreview'
import { useMessages, useSendMessage } from './queries'
import { SetPanel } from './SetPanel'
import type { Setting } from './SetPanel'
import { SetRow } from './SetRow'

/**
 * « Nouveau message » (#1850, the owner's choice of 2026-12-31, « Téléphone
 * et réglages »): the phone as people will see it, beside the few things to
 * set, who it is for at the end.
 */
export function NewMessagePage() {
  const { data, error, refetch } = useMessages()
  return (
    <Page page={ADMIN_PAGES.newMessage} back={ADMIN_PAGES.messages}>
      {data && <Making {...data} />}
      {!data && error && <LoadError error={error} onRetry={refetch} />}
    </Page>
  )
}

function Making({ people, today, installable }: AdminAnnouncementsDto) {
  const [draft, setDraft] = useState(() => draftOf('app'))
  const set = (change: Partial<Draft>) =>
    setDraft((now) => ({ ...now, ...change }))
  const { kind, page, image } = draft
  const reached = audienceOf(draft, people)
  // The words as they are typed, their place kept before the first one.
  const message = {
    kind,
    title: draft.title.trim() || 'Ton titre',
    body: draft.body.trim() || null,
    page,
    image,
  }
  return (
    <div className="grid gap-5 @min-[34rem]:grid-cols-[auto_minmax(0,1fr)] @min-[34rem]:items-start @min-[34rem]:gap-9">
      <PhonePreview message={message} />
      <div className="min-w-0 space-y-4">
        <Kinds
          kind={kind}
          onKind={(next) => setDraft((now) => withKind(now, next))}
        />
        {kind === 'text' && <Words draft={draft} onSet={set} />}
        <Settings
          draft={draft}
          reached={reached.length}
          today={today}
          people={people}
          onSet={set}
        />
        <Send
          draft={draft}
          today={today}
          reached={reached}
          missingLink={kind === 'app' && !installable}
        />
      </div>
    </div>
  )
}

/** The three kinds, side by side: white, the chosen one in the blue. */
function Kinds({
  kind,
  onKind,
}: {
  kind: Draft['kind']
  onKind: (kind: Draft['kind']) => void
}) {
  return (
    <div role="radiogroup" aria-label="Message" className="flex gap-2.5">
      {keysOf(ANNOUNCEMENT_KINDS).map((one) => {
        const Icon = KIND_ICONS[one]
        const on = one === kind
        return (
          <button
            key={one}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onKind(one)}
            className={cn(
              'rounded-card focus-visible:ring-ring/50 flex min-h-[4.1rem] min-w-0 flex-1 flex-col items-center justify-center gap-1.5 px-1 text-sm font-semibold outline-none focus-visible:ring-[3px]',
              on
                ? 'bg-primary text-primary-foreground shadow-glass-sm'
                : 'card-surface [&_svg]:text-primary',
            )}
          >
            <Icon aria-hidden className="size-6" strokeWidth={1.8} />
            {ANNOUNCEMENT_KINDS[one]}
          </button>
        )
      })}
    </div>
  )
}

function Words({
  draft,
  onSet,
}: {
  draft: Draft
  onSet: (change: Partial<Draft>) => void
}) {
  const id = useId()
  return (
    <div className="card-surface rounded-card space-y-3 p-3.5">
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-title`}>Titre</Label>
        <Input
          id={`${id}-title`}
          value={draft.title}
          maxLength={ANNOUNCEMENT_TITLE_MAX}
          onChange={(event) => onSet({ title: event.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-body`}>Une phrase</Label>
        <Textarea
          id={`${id}-body`}
          rows={2}
          value={draft.body}
          maxLength={ANNOUNCEMENT_BODY_MAX}
          onChange={(event) => onSet({ body: event.target.value })}
        />
      </div>
    </div>
  )
}

/** The rows, and the one panel they open. */
function Settings({
  draft,
  reached,
  today,
  people,
  onSet,
}: {
  draft: Draft
  reached: number
  today: string
  people: AdminAnnouncementsDto['people']
  onSet: (change: Partial<Draft>) => void
}) {
  const [setting, setSetting] = useState<Setting | null>(null)
  const [open, setOpen] = useState(false)
  const opens = (next: Setting) => () => {
    setSetting(next)
    setOpen(true)
  }
  return (
    <>
      <ul className="card-surface rounded-card p-1">
        {draft.kind === 'text' && (
          <SetRow
            glyph="link"
            name="Bouton"
            value={draft.page ? ANNOUNCEMENT_PAGES[draft.page].action : 'Aucun'}
            onOpen={opens('page')}
          />
        )}
        <SetRow
          glyph="users"
          name="Pour qui"
          value={audienceName(draft.audience, reached)}
          onOpen={opens('audience')}
        />
        <SetRow
          glyph="calendar-dot"
          name="Dès"
          value={startName(draft, today)}
          onOpen={opens('start')}
        />
        <SetRow
          glyph="hourglass-medium"
          name="Pendant"
          value={lengthName(draft, today)}
          onOpen={opens('length')}
        />
        <SetRow
          glyph="eye"
          name="Montrer"
          value={ANNOUNCEMENT_REPEATS[draft.repeat]}
          onOpen={opens('repeat')}
        />
      </ul>
      <SetPanel
        setting={setting}
        open={open}
        draft={draft}
        people={people}
        today={today}
        onSet={onSet}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

/** Who will see it, then the key that says how many. */
function Send({
  draft,
  today,
  reached,
  missingLink,
}: {
  draft: Draft
  today: string
  reached: AdminAnnouncementsDto['people']
  missingLink: boolean
}) {
  const navigate = useNavigate()
  const send = useSendMessage()
  const later = draft.startsOn !== null
  const count = persons(reached.length)
  const blank = draft.kind === 'text' && draft.title.trim() === ''
  return (
    <div className="space-y-3.5">
      <p className="text-muted-foreground flex min-h-8 items-center gap-3 px-1 text-sm">
        {reached.length > 0 && <Pile people={reached.map(asPerson)} />}
        {missingLink
          ? 'Le lien de l’app manque sur le serveur.'
          : whoSees(reached.length)}
      </p>
      <Button
        size="xl"
        fullWidth
        disabled={reached.length === 0 || blank || missingLink}
        loading={send.isPending}
        onClick={() =>
          send.mutate(toSend(draft, today), {
            onSuccess: () => {
              toast.success(later ? 'Message prévu' : `Envoyé à ${count}`)
              void navigate({ href: ADMIN_PATHS.messages })
            },
            onError: () => toast.error('Pas envoyé, réessaie'),
          })
        }
      >
        <SendIcon />
        {reached.length === 0
          ? 'Envoyer'
          : `${later ? 'Prévoir pour' : 'Envoyer à'} ${count}`}
      </Button>
    </div>
  )
}

const whoSees = (count: number) => {
  if (count === 0) return 'Personne ne le verra'
  return count === 1 ? 'Une personne le verra' : `${count} personnes le verront`
}
