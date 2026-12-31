import { Input, Label, SettingDisc, Textarea } from '@capi/ui'
import {
  ANNOUNCEMENT_BODY_MAX,
  ANNOUNCEMENT_PAGES,
  ANNOUNCEMENT_TITLE_MAX,
} from '@capi/shared/announcements'
import type { AnnouncementPage } from '@capi/shared/announcements'
import { keysOf } from '@capi/shared/usage'
import { AppWindowIcon, BanIcon, ChevronRightIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { ChoiceList } from '#/components/shared'
import { Panel } from '../pages/parts'
import type { Draft } from './draft'
import { PictureField } from './PictureField'

/** « Ton message »: its picture, its words, and where its key leads. */
export function WordsStep({
  draft,
  onSet,
}: {
  draft: Draft
  onSet: (change: Partial<Draft>) => void
}) {
  const id = useId()
  return (
    <div className="card-surface rounded-card space-y-3 p-3.5">
      <PictureField
        image={draft.image}
        onChange={(image) => onSet({ image })}
      />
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
        <Label htmlFor={`${id}-body`}>Phrase</Label>
        <Textarea
          id={`${id}-body`}
          rows={2}
          value={draft.body}
          maxLength={ANNOUNCEMENT_BODY_MAX}
          onChange={(event) => onSet({ body: event.target.value })}
        />
      </div>
      <PageField page={draft.page} onChange={(page) => onSet({ page })} />
    </div>
  )
}

const NO_PAGE = 'none'

/** The page its key opens, or none: people only read it. */
function PageField({
  page,
  onChange,
}: {
  page: AnnouncementPage | null
  onChange: (page: AnnouncementPage | null) => void
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="space-y-1.5">
      <Label id={id}>Bouton</Label>
      <button
        type="button"
        aria-labelledby={`${id} ${id}-value`}
        onClick={() => setOpen(true)}
        className="field-filled rounded-control focus-visible:ring-ring/50 flex min-h-11 w-full items-center justify-between px-3 text-left text-base outline-none focus-visible:ring-[3px] md:text-sm"
      >
        <span id={`${id}-value`}>
          {page ? ANNOUNCEMENT_PAGES[page].action : 'D’accord'}
        </span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </button>
      <Panel open={open} onClose={() => setOpen(false)} title="Bouton">
        <ChoiceList
          label="Bouton"
          choices={[
            {
              id: NO_PAGE,
              icon: <SettingDisc icon={BanIcon} />,
              label: 'D’accord',
              note: 'Ferme le message',
            },
            ...keysOf(ANNOUNCEMENT_PAGES).map((one) => ({
              id: one,
              icon: <SettingDisc icon={AppWindowIcon} />,
              label: ANNOUNCEMENT_PAGES[one].action,
              note: `Ouvre ${ANNOUNCEMENT_PAGES[one].name}`,
            })),
          ]}
          value={page ?? NO_PAGE}
          onChange={(next) => {
            onChange(next === NO_PAGE ? null : (next as AnnouncementPage))
            setOpen(false)
          }}
        />
      </Panel>
    </div>
  )
}
