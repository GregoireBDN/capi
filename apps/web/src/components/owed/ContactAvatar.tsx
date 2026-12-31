import { cn, deep } from '@capi/ui'
import { QueryClientContext, useQuery } from '@tanstack/react-query'
import { Link2Icon } from 'lucide-react'
import { initialsOf } from '@capi/shared/people'
import { useContext } from 'react'
import { useModuleQuery } from '#/lib/modules'
import { contactPhotoQuery } from './contact-photo'
import { contactsQuery } from './queries'

/**
 * Beside the user's own blue, in a bar two people share or on the square of
 * a car: the same blue gone deep, so the two stay apart.
 */
export const CONTACT_PART = deep('var(--primary)')

interface AvatarProps {
  name: string
  size?: 'sm' | 'md'
  linked?: boolean
  className?: string
  /** A photo to show instead of the contact's own (the editor's draft). */
  photo?: string | null
}

/**
 * A contact's disc: their photo when they have one (#1227), else their
 * initials on the one blue of every badge; `linked`: a small link badge, the contact
 * is linked to a Capi user (#561). Found by name, so every place that
 * shows a contact shows their photo.
 */
export function ContactAvatar(props: AvatarProps) {
  // Outside the app (a story, a test without a query client): no photo.
  const queryClient = useContext(QueryClientContext)
  if (props.photo !== undefined || !queryClient) {
    return <Avatar {...props} photo={props.photo ?? null} />
  }
  return <AvatarWithPhoto {...props} />
}

function AvatarWithPhoto(props: AvatarProps) {
  return <Avatar {...props} photo={useContactPhoto(props.name)} />
}

/**
 * The photo of the contact of this name (#1227), a `data:` URL, or null.
 * Needs the app's query client.
 */
export function useContactPhoto(name: string): string | null {
  const key = name.trim().toLowerCase()
  const contacts = useModuleQuery('shared-expenses', {
    ...contactsQuery(true),
    staleTime: 60_000,
  })
  const contact = contacts.data?.find(
    (c) => c.photoAt && c.name.trim().toLowerCase() === key,
  )
  const photo = useQuery(
    contactPhotoQuery(contact ?? { id: '', photoAt: null }),
  )
  return photo.data ?? null
}

function Avatar({
  name,
  size = 'md',
  linked = false,
  className,
  photo,
}: AvatarProps & { photo: string | null }) {
  if (linked) {
    return (
      <span className="relative inline-flex shrink-0">
        <Avatar name={name} size={size} className={className} photo={photo} />
        <span
          aria-hidden
          className="bg-primary text-primary-foreground ring-background absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full ring-2"
        >
          <Link2Icon className="size-2.5" />
        </span>
      </span>
    )
  }
  const box = cn(
    'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full',
    size === 'sm' ? 'size-7 text-[0.6rem]' : 'size-8 text-xs',
  )
  if (photo) {
    return (
      <span aria-hidden className={cn(box, 'bg-muted', className)}>
        <img src={photo} alt="" className="size-full object-cover" />
      </span>
    )
  }
  return (
    <span
      aria-hidden
      className={cn(
        box,
        'bg-primary text-primary-foreground font-semibold',
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  )
}
