import { Input, Spinner } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { MapPinIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { PlaceDto } from '#/api/types.gen'
import { searchPlaces } from '#/components/owed'

/** Wait after the last key before asking for suggestions. */
const PACE_MS = 350
/** Shortest text worth asking about (the API's bound). */
const TEXT_MIN = 3

/**
 * « 8 Rue de la Paix 75002 Paris » → the street, then « 75002 Paris », so
 * a whole address reads on a phone (the owner, #1125). A label without a
 * postcode stays on one line.
 */
export function addressLines(label: string): [string, string | null] {
  const match = /^(.*\S)\s+(\d{5}\s.*)$/.exec(label)
  return match ? [match[1], match[2]] : [label, null]
}

/** An address on its two lines. */
function AddressLines({ label }: { label: string }) {
  const [street, city] = addressLines(label)
  return (
    <span className="min-w-0 text-left">
      <span className="block break-words">{street}</span>
      {city && (
        <span className="text-muted-foreground block text-sm break-words">
          {city}
        </span>
      )}
    </span>
  )
}

/**
 * An address typed with suggestions (#1125): the text goes to IGN through
 * the API, a picked suggestion gives its point and shows in full, on two
 * lines; a tap types it again. Nothing is kept: the address only serves
 * to compute the km.
 */
export function AddressInput({
  placeholder,
  value,
  onPick,
  autoFocus = false,
  'aria-label': ariaLabel,
}: {
  placeholder: string
  value: PlaceDto | null
  onPick: (place: PlaceDto | null) => void
  autoFocus?: boolean
  'aria-label'?: string
}) {
  const listId = useId()
  const [text, setText] = useState(value?.label ?? '')
  const [places, setPlaces] = useState<PlaceDto[]>([])
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(value === null)
  const [loading, setLoading] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const input = useRef<HTMLInputElement>(null)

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
    setEditing(false)
    onPick(place)
  }

  if (value && !editing) {
    return (
      <button
        type="button"
        aria-label={`${ariaLabel ?? placeholder} : ${value.label}`}
        className="glass-field-filled rounded-control flex min-h-9 w-full min-w-0 flex-1 items-center px-3 py-2"
        onClick={() => {
          setEditing(true)
          requestAnimationFrame(() => input.current?.select())
        }}
      >
        <AddressLines label={value.label} />
      </button>
    )
  }

  const shown = open && places.length > 0
  return (
    <div className="relative min-w-0 flex-1">
      <div className="relative">
        <Input
          ref={input}
          value={text}
          placeholder={placeholder}
          aria-label={ariaLabel}
          autoComplete="off"
          autoFocus={autoFocus || value !== null}
          role="combobox"
          aria-expanded={shown}
          aria-controls={listId}
          aria-autocomplete="list"
          className={cn(loading && 'pr-10')}
          onChange={(event) => {
            setText(event.target.value)
            setOpen(true)
            if (value) onPick(null)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() =>
            setTimeout(() => {
              setOpen(false)
              if (value) setEditing(false)
            }, 150)
          }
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
              <AddressLines label={place.label} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
