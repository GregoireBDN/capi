import {
  Sheet,
  SheetBar,
  SheetContent,
  Switch,
  TimeWheel,
  useIsMobile,
} from '@capi/ui'
import { useEffect, useState } from 'react'
import type { NotificationPreferencesDto } from '#/api/types.gen'

export type PreferenceSheetKind = 'quiet' | 'digest'

/**
 * « Ne pas déranger » (from, to) and « Résumé du jour » (#722): on or off,
 * then the times on a wheel each (#908), saved once it stops. Europe/Paris, as the server counts them.
 */
export function PreferenceSheet({
  kind,
  preferences,
  onChange,
  onClose,
}: {
  kind: PreferenceSheetKind | null
  preferences: NotificationPreferencesDto
  onChange: (next: Partial<NotificationPreferencesDto>) => void
  onClose: () => void
}) {
  const isMobile = useIsMobile()
  const [shown, setShown] = useState(kind)
  useEffect(() => {
    if (kind) setShown(kind)
  }, [kind])

  return (
    <Sheet
      open={kind !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <SheetContent side={isMobile ? 'bottom' : 'center'}>
        <SheetBar
          title={shown === 'digest' ? 'Résumé du jour' : 'Ne pas déranger'}
        />
        <div className="flex flex-col gap-5 px-4 pt-2 pb-5">
          <label className="card-surface rounded-card flex min-h-11 items-center gap-3 py-2 pr-3 pl-4 text-sm">
            <span className="min-w-0 flex-1">Activé</span>
            <Switch
              checked={
                shown === 'digest'
                  ? preferences.digestEnabled
                  : preferences.quietHoursEnabled
              }
              onCheckedChange={(on) =>
                onChange(
                  shown === 'digest'
                    ? { digestEnabled: on }
                    : { quietHoursEnabled: on },
                )
              }
            />
          </label>
          {shown === 'quiet' && (
            <div className="flex flex-col gap-5">
              <TimeField
                label="De"
                minute={preferences.quietStartMinute}
                refuse={preferences.quietEndMinute}
                onChange={(quietStartMinute) => onChange({ quietStartMinute })}
              />
              <TimeField
                label="À"
                minute={preferences.quietEndMinute}
                refuse={preferences.quietStartMinute}
                onChange={(quietEndMinute) => onChange({ quietEndMinute })}
              />
            </div>
          )}
          {shown === 'digest' && (
            <TimeField
              label="À"
              minute={preferences.digestMinute}
              onChange={(digestMinute) => onChange({ digestMinute })}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function TimeField({
  label,
  minute,
  refuse,
  onChange,
}: {
  label: string
  minute: number
  /** A time it may not take (quiet hours need a start and an end). */
  refuse?: number
  onChange: (minute: number) => void
}) {
  // Kept here so the wheel does not jump back while the save is on its way;
  // a refused time goes back to the saved one.
  const [value, setValue] = useState(minute)
  useEffect(() => setValue(minute), [minute])
  return (
    <div>
      <span className="text-muted-foreground mx-1 mb-2 block text-xs font-semibold">
        {label}
      </span>
      <TimeWheel
        label={label}
        value={value}
        onChange={(next) => {
          if (next === refuse) {
            setValue(minute)
            return
          }
          setValue(next)
          onChange(next)
        }}
      />
    </div>
  )
}
