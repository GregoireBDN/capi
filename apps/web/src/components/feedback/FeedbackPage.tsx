import { SendIcon } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { FEEDBACK_TEXT_MAX } from '@capi/shared/feedback'
import type { PageFeedbackKind } from '@capi/shared/feedback'
import {
  cn,
  PanelBackKey,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Textarea,
} from '@capi/ui'
import {
  FORM_SHEET_FORM,
  FormSheetBody,
  FormSheetSave,
} from '#/components/sheets'
import { CoverPage } from './CoverPage'
import { KindChoice } from './KindChoice'
import { PictureKey } from './PictureKey'
import type { Stroke } from './picture-strokes'
import type { ThrownBy } from './screen-to-picture'
import { useSendFeedback } from './send-feedback'
import { useLeavePull } from './use-leave-pull'
import type { PagePicture } from './use-page-picture'

/**
 * « Un retour » (#1686): what was shown as a picture, what it is about, a few
 * words, « Envoyer ». The words go alone when the picture can't be drawn. A
 * whole page, the only one: it opens over panels (#1845), and a finger pulls
 * it away.
 */
export function FeedbackPage({
  open,
  onClose,
  picture,
}: {
  open: boolean
  /** `by`: a finger has begun it. */
  onClose: (by?: ThrownBy) => void
  picture: PagePicture
}) {
  const [covering, setCovering] = useState(false)
  const [strokes, setStrokes] = useState<readonly Stroke[]>([])
  const [text, setText] = useState('')
  const unsaved = text.trim() !== '' || strokes.length > 0
  // A finger over « Cacher une partie » covers, it never leaves.
  const pull = useLeavePull({ off: covering, asks: unsaved, onLeave: onClose })
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      unsaved={unsaved}
    >
      <SheetContent
        side="page"
        ref={pull}
        showCloseButton={false}
        // No keyboard before the picture is seen, and nothing ringed.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          ;(event.currentTarget as HTMLElement | null)?.focus()
        }}
      >
        <SheetDescription className="sr-only">
          Ton écran, montants et noms cachés, avec quelques mots.
        </SheetDescription>
        {covering && picture ? (
          <>
            <Top title="Cacher une partie">
              <PanelBackKey onClick={() => setCovering(false)} />
            </Top>
            <CoverPage
              picture={picture}
              strokes={strokes}
              onStrokes={setStrokes}
              onDone={() => setCovering(false)}
            />
          </>
        ) : (
          <>
            <Top title="Un retour">
              <SheetClose asChild data-leaves="">
                <PanelBackKey />
              </SheetClose>
            </Top>
            <Words
              {...{ picture, strokes, text }}
              onText={setText}
              onCover={() => setCovering(true)}
              onSent={() => onClose()}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

/** ‹ at the top left, the title in the middle, as on every panel. */
function Top({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid shrink-0 grid-cols-[40px_1fr_40px] items-center gap-2 px-4 pt-4 pb-3">
      {children}
      <SheetTitle className="text-center text-lg max-[360px]:text-base">
        {title}
      </SheetTitle>
    </div>
  )
}

function Words({
  picture,
  strokes,
  text,
  onText,
  onCover,
  onSent,
}: {
  picture: PagePicture
  strokes: readonly Stroke[]
  text: string
  onText: (text: string) => void
  onCover: () => void
  onSent: () => void
}) {
  const [kind, setKind] = useState<PageFeedbackKind>('bug')
  const send = useSendFeedback(onSent)
  // A wide screen's picture has the words beside it, a tall one's over them.
  const wide = window.innerWidth > window.innerHeight
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim() || picture === undefined || send.isPending) return
    send.mutate({ kind, text, picture: picture ?? null, strokes })
  }
  const kinds = <KindChoice value={kind} onChange={setKind} />
  const field = (
    <>
      <Textarea
        aria-label="Racontez-moi"
        placeholder="Racontez-moi…"
        value={text}
        maxLength={FEEDBACK_TEXT_MAX}
        onChange={(event) => onText(event.target.value)}
        className="bg-card min-h-24 flex-1 resize-none rounded-3xl p-4"
      />
      <p className="text-muted-foreground text-center text-xs">
        Montants et noms cachés
      </p>
    </>
  )
  const key = (
    <FormSheetSave
      main={{ icon: SendIcon, label: 'Envoyer' }}
      disabled={!text.trim() || picture === undefined}
      loading={send.isPending}
    />
  )
  const shot = <PictureKey {...{ picture, strokes, wide, onCover }} />
  if (wide)
    return (
      <form noValidate onSubmit={submit} className={FORM_SHEET_FORM}>
        <FormSheetBody className="mx-auto flex w-full max-w-6xl gap-6 space-y-0 pt-1 lg:my-auto lg:flex-none">
          <div className="min-w-0 flex-[3]">{shot}</div>
          <div className="flex min-w-56 flex-[2] flex-col gap-3 *:shrink-0">
            <div className="flex">{kinds}</div>
            {field}
            <div className="-mx-4 -mb-4">{key}</div>
          </div>
        </FormSheetBody>
      </form>
    )
  return (
    <form
      noValidate
      onSubmit={submit}
      className={cn(FORM_SHEET_FORM, 'mx-auto w-full max-w-xl')}
    >
      <FormSheetBody className="flex flex-col gap-3 space-y-0 pt-1">
        <div className="flex items-stretch gap-3">
          {shot}
          {kinds}
        </div>
        {field}
      </FormSheetBody>
      {key}
    </form>
  )
}
