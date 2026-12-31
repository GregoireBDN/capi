import { SettingDisc, cn } from '@capi/ui'
import type { AnnouncementImage } from '@capi/shared/announcements'
import { ImagePlusIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import { imageOf } from './image'

/** The admin's own picture: picked, or dropped here from a computer. */
export function PictureField({
  image,
  onChange,
}: {
  image: AnnouncementImage | null
  onChange: (image: AnnouncementImage | null) => void
}) {
  const [over, setOver] = useState(false)
  const take = async (file: File | undefined) => {
    if (!file) return
    try {
      onChange(await imageOf(file))
    } catch {
      toast.error('Cette image ne s’ouvre pas')
    }
  }
  return (
    <div
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        void take(event.dataTransfer.files[0])
      }}
      className={cn(
        'rounded-control flex bg-[color-mix(in_srgb,var(--primary)_8%,var(--card))] items-center gap-1 pr-1',
        over && 'ring-primary ring-2',
      )}
    >
      <label className="focus-within:ring-ring/50 rounded-control flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 px-2.5 py-1.5 text-sm font-semibold focus-within:ring-[3px]">
        {image ? (
          <img
            src={image.src}
            alt=""
            className="size-10 rounded-lg object-cover object-top"
          />
        ) : (
          <SettingDisc icon={ImagePlusIcon} />
        )}
        {image ? 'Changer l’image' : 'Ajouter une image'}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const [file] = event.target.files ?? []
            void take(file)
            event.target.value = ''
          }}
        />
      </label>
      {image && (
        <button
          type="button"
          aria-label="Retirer l’image"
          onClick={() => onChange(null)}
          className="text-muted-foreground focus-visible:ring-ring/50 grid size-11 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px]"
        >
          <XIcon className="size-5" />
        </button>
      )}
    </div>
  )
}
