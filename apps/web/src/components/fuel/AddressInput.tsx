import { Input, Spinner } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { MapPinIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { PlaceDto } from '#/api/types.gen'
import { searchPlaces } from '#/components/owed'

/** Wait after the last key before asking for suggestions. */
const PACE_MS = 350
/** Shortest text worth asking about (the API's bound). */
const TEXT_MIN = 3

/**
 * An address typed with suggestions (#1125): the text goes to IGN through
 * the API, a picked suggestion gives its point. Nothing is kept: the
 * address only serves to compute the km.
 */
export function AddressInput({
  id,
  placeholder,
  value,
  onPick,
  icon,
  autoFocus = false,
  'aria-label': ariaLabel,
}: {
  id?: string
  placeholder: string
  value: PlaceDto | null
  onPick: (place: PlaceDto | null) => void
  icon?: ReactNode
  autoFocus?: boolean
  'aria-label'?: string
}) {
  const listId = useId()
  const [text, setText] = useState(value?.label ?? '')
  const [places, setPlaces] = useState<PlaceDto[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const abort = useRef<AbortController | null>(null)

  useEffect(() => {
    const query = text.trim()
    if (!open || query.length < TEXT_MIN || query === value?.label) {
      setPlaces([])
      setLoading(false)
      return
    }
    setLoading(true)
    const timer = setTimeout(() => {
      abort.current?.abort()
      const controller = new AbortController()
      abort.current = controller
      searchPlaces(query, controller.signal)
        .then((answer) => {
          if (!controller.signal.aborted) setPlaces(answer.places)
        })
        .catch(() => {
          if (!controller.signal.aborted) setPlaces([])
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, PACE_MS)
    return () => clearTimeout(timer)
  }, [text, open, value?.label])

  useEffect(() => () => abort.current?.abort(), [])

  const pick = (place: PlaceDto) => {
    setText(place.label)
    setOpen(false)
    setPlaces([])
    onPick(place)
  }
  const shown = open && places.length > 0
  return (
    <div className="relative min-w-0 flex-1">
      <div className="relative">
        {icon && (
          <span className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center [&_svg]:size-[1.1rem]">
            {icon}
          </span>
        )}
        <Input
          id={id}
          value={text}
          placeholder={placeholder}
          aria-label={ariaLabel}
          autoComplete="off"
          autoFocus={autoFocus}
          role="combobox"
          aria-expanded={shown}
          aria-controls={listId}
          aria-autocomplete="list"
          className={cn(icon && 'pl-10', loading && 'pr-10')}
          onChange={(event) => {
            setText(event.target.value)
            setOpen(true)
            if (value) onPick(null)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && shown) {
              event.preventDefault()
              pick(places[0])
            }
          }}
        />
        {loading && (
          <span className="absolute inset-y-0 right-3 flex items-center">
            <Spinner className="size-4" />
          </span>
        )}
      </div>
      {shown && (
        <ul
          id={listId}
          role="listbox"
          className="glass-card absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-2xl py-1"
        >
          {places.map((place) => (
            <li
              key={`${place.label}${place.lon}${place.lat}`}
              role="option"
              aria-selected={false}
              className="touch-hitbox hover:bg-muted/60 flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2"
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => pick(place)}
            >
              <MapPinIcon className="text-muted-foreground size-4 shrink-0" />
              <span className="min-w-0 truncate">{place.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
