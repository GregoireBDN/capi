import { Input, Sheet, SheetContent, SheetTitle, useIsMobile } from '@capi/ui'
import { useEffect, useState } from 'react'
import type { NotificationPreferencesDto } from '#/api/types.gen'
import { minuteOf, timeValue } from './kinds'

export type PreferenceSheetKind = 'quiet' | 'digest'

/**
 * The times of « Ne pas déranger » (from, to) and « Résumé du jour » (#722),
 * saved when a field is left. Europe/Paris, as the server counts them.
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
        <div className="flex flex-col gap-5 px-4 pt-6 pb-5">
          <SheetTitle className="font-heading pr-12 text-lg font-semibold">
            {shown === 'digest' ? 'Résumé du jour' : 'Ne pas déranger'}
          </SheetTitle>
          {shown === 'quiet' && (
            <div className="grid grid-cols-2 gap-3">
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
  const [value, setValue] = useState(timeValue(minute))
  useEffect(() => setValue(timeValue(minute)), [minute])
  return (
    <label className="block">
      <span className="text-muted-foreground mx-1 mb-2 block text-xs font-semibold">
        {label}
      </span>
      <Input
        type="time"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => {
          const next = minuteOf(value)
          if (next === null || next === refuse) setValue(timeValue(minute))
          else if (next !== minute) onChange(next)
        }}
        className="h-14 text-center text-2xl font-semibold tabular-nums"
      />
    </label>
  )
}
