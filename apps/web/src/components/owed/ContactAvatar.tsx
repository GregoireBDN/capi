import { cn } from '@capi/ui'
import { QueryClientContext, useQuery } from '@tanstack/react-query'
import { Link2Icon } from 'lucide-react'
import { useContext } from 'react'
import { useModuleQuery } from '#/lib/modules'
import { contactPhotoQuery } from './contact-photo'
import { contactsQuery } from './queries'

/** Discs for contacts: one per name, never a meaning (#359). */
const COLORS = [
  'bg-chart-1',
  'bg-chart-2',
  'bg-chart-3',
  'bg-chart-4',
  'bg-chart-5',
  'bg-chart-6',
  'bg-chart-7',
  'bg-chart-8',
]

/** A contact's disc colour (a `bg-chart-*` class), the same everywhere. */
export function colorOfContact(name: string): string {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return COLORS[hash % COLORS.length]
}

/** A contact's colour as a CSS value (`var(--chart-3)`), for a tile. */
export function contactColor(name: string): string {
  return `var(--${colorOfContact(name).slice('bg-'.length)})`
}

/** Up to two initials. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters =
    words.length > 1
      ? `${words[0][0]}${words[1][0]}`
      : (words[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}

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
 * initials on their own colour; `linked`: a small link badge, the contact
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
        'font-semibold text-white',
        colorOfContact(name),
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  )
}
