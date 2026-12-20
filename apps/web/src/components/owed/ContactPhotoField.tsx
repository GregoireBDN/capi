import { cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { CameraIcon, XIcon } from 'lucide-react'
import { useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import type { ContactDto } from '#/api/types.gen'
import { ContactAvatar } from './ContactAvatar'
import { contactPhotoQuery, loadPicture } from './contact-photo'
import { PhotoCropSheet } from './PhotoCropSheet'

/**
 * What the editor does with the photo on « Enregistrer »: `undefined`
 * nothing, `null` removes it, a data URL sets it.
 */
export type PhotoDraft = string | null | undefined

/** The photo shown: the draft once touched, else the contact's own. */
export function useShownPhoto(
  contact: Pick<ContactDto, 'id' | 'photoAt'> | null,
  draft: PhotoDraft,
): string | null {
  const saved = useQuery(
    contactPhotoQuery(contact ?? { id: '', photoAt: null }),
  )
  return draft === undefined ? (saved.data ?? null) : draft
}

/**
 * Picking a picture (the phone offers the camera and the library), then
 * cutting its square: `input` goes on a file input, `sheet` beside it.
 */
export function useCropFlow(onCropped: (jpeg: string) => void) {
  const [picture, setPicture] = useState<HTMLImageElement | null>(null)
  const ref = useRef<HTMLInputElement>(null)
  const onChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      setPicture(await loadPicture(file))
    } catch {
      toast.error('Cette image ne s’ouvre pas')
    }
  }
  return {
    /** Opens the picker from a menu item. */
    open: () => ref.current?.click(),
    input: (
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(event) => void onChange(event)}
      />
    ),
    sheet: (
      <PhotoCropSheet
        picture={picture}
        onClose={() => setPicture(null)}
        onDone={(jpeg) => {
          setPicture(null)
          onCropped(jpeg)
        }}
      />
    ),
  }
}

/**
 * A contact's big disc that takes a photo: a tap picks one (the camera
 * badge while there is none), the ✕ badge removes it.
 */
export function PhotoDisc({
  name,
  photo,
  onChange,
  className,
  discClassName,
}: {
  name: string
  photo: string | null
  onChange: (photo: string | null) => void
  className?: string
  discClassName?: string
}) {
  const flow = useCropFlow(onChange)
  return (
    <span className={cn('relative inline-flex', className)}>
      <label
        aria-label={photo ? 'Changer la photo' : 'Ajouter une photo'}
        className="focus-within:ring-ring/50 cursor-pointer rounded-full focus-within:ring-[3px]"
      >
        <ContactAvatar
          name={name || '?'}
          photo={photo}
          className={cn('size-20 text-2xl', discClassName)}
        />
        {!photo && (
          <Badge className="-right-0.5 -bottom-0.5">
            <CameraIcon className="size-3" />
          </Badge>
        )}
        {flow.input}
      </label>
      {photo && (
        <button
          type="button"
          aria-label="Retirer la photo"
          className="touch-hitbox absolute -top-0.5 -right-0.5"
          onClick={() => onChange(null)}
        >
          <Badge muted>
            <XIcon className="size-3" />
          </Badge>
        </button>
      )}
      {flow.sheet}
    </span>
  )
}

function Badge({
  children,
  muted = false,
  className,
}: {
  children: ReactNode
  muted?: boolean
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'ring-background grid size-6 place-items-center rounded-full shadow ring-2',
        muted
          ? 'bg-muted text-foreground'
          : 'bg-primary text-primary-foreground',
        !muted && 'absolute',
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Variant C (#1227 mockups): a « Photo » row, small disc and two keys. */
export function PhotoRow({
  name,
  photo,
  onChange,
}: {
  name: string
  photo: string | null
  onChange: (photo: string | null) => void
}) {
  const flow = useCropFlow(onChange)
  const key =
    'field-fill inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium'
  return (
    <div className="flex items-center gap-3">
      <ContactAvatar
        name={name || '?'}
        photo={photo}
        className="size-12 text-base"
      />
      <label className={cn(key, 'cursor-pointer')}>
        <CameraIcon className="text-primary size-4" aria-hidden />
        {photo ? 'Changer la photo' : 'Ajouter une photo'}
        {flow.input}
      </label>
      {photo && (
        <button
          type="button"
          aria-label="Retirer la photo"
          className={cn(key, 'px-3')}
          onClick={() => onChange(null)}
        >
          <XIcon className="size-4" aria-hidden />
        </button>
      )}
      {flow.sheet}
    </div>
  )
}
