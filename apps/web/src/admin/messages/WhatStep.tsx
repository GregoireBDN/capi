import { ANNOUNCEMENT_KINDS } from '@capi/shared/announcements'
import type { AnnouncementKind } from '@capi/shared/announcements'
import { keysOf } from '@capi/shared/usage'
import { ImagePlusIcon } from 'lucide-react'
import { PhonePreview } from './PhonePreview'

const NONE = { title: null, body: null, page: null, image: null }
/** A message still to write, its places named. */
const BLANK = {
  kind: 'text' as const,
  title: 'Ton titre',
  body: 'Ta phrase',
  page: null,
  image: null,
}

/** « Que veux-tu montrer ? »: each one as people would see it. */
export function WhatStep({
  installable,
  onPick,
}: {
  installable: boolean
  onPick: (kind: AnnouncementKind) => void
}) {
  return (
    <div className="space-y-3">
      <ul className="grid grid-cols-3 gap-2 pt-2 @min-[34rem]:gap-6">
        {keysOf(ANNOUNCEMENT_KINDS).map((kind) => (
          <li
            key={kind}
            className="group relative flex flex-col items-center gap-1.5 pt-1.5"
          >
            <span
              aria-hidden
              className="transition-transform duration-200 group-has-disabled:opacity-50 group-has-enabled:group-hover:-translate-y-1 motion-reduce:transition-none"
            >
              <PhonePreview
                size="thumb"
                message={kind === 'text' ? BLANK : { kind, ...NONE }}
                art={kind === 'text' && <YourPicture />}
              />
            </span>
            {/* The phone draws keys of its own: this one lies over it all. */}
            <button
              type="button"
              disabled={kind === 'app' && !installable}
              onClick={() => onPick(kind)}
              className="focus-visible:after:ring-ring/50 min-h-11 text-xs font-semibold @min-[34rem]:text-sm outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-[3px] disabled:opacity-50"
            >
              {ANNOUNCEMENT_KINDS[kind]}
            </button>
          </li>
        ))}
      </ul>
      {!installable && (
        <p className="text-muted-foreground px-1 text-sm">
          Le lien de l’app manque sur le serveur.
        </p>
      )}
    </div>
  )
}

function YourPicture() {
  return (
    <div className="mx-auto grid size-48 place-content-center justify-items-center gap-2 rounded-[1.8rem] border-[3px] border-dashed border-white/60 text-white">
      <ImagePlusIcon className="size-12" strokeWidth={1.8} />
      Ton image
    </div>
  )
}
