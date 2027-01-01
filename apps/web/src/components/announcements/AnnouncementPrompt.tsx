import { currentDay } from '@capi/shared/calendar'
import type { AnnouncementPage } from '@capi/shared/announcements'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Dialog } from 'radix-ui'
import { useEffect, useState } from 'react'
import { announcementsControllerNext, announcementsControllerView } from '#/api'
import type { AnnouncementDto } from '#/api/types.gen'
import { dataKeyQuery } from '#/components/data-key'
import { unwrap } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { welcomeStillAway } from '#/lib/welcome-resume'
import { AnnouncementScreen } from './AnnouncementScreen'
import { passedThisOpening } from './opening'
import { iosOf, surfaceOf } from './surface'

const PAGES = {
  statements: ROUTES.import,
  budget: ROUTES.budget,
  accounts: ROUTES.accounts,
  notifications: ROUTES.settingsNotifications,
  modules: ROUTES.settingsModules,
} as const satisfies Record<AnnouncementPage, string>

async function askNext() {
  const surface = surfaceOf(navigator)
  const { announcement } = await unwrap(
    announcementsControllerNext({
      body: { surface, ios: iosOf(navigator) },
      throwOnError: false,
    }),
  )
  return announcement && { announcement, surface }
}

let asked: { opening: string; answer: ReturnType<typeof askNext> } | null = null

/**
 * Asked once an opening, whatever has every query read again meanwhile
 * (the data opened with the password): a second message never comes behind
 * the first, nor does the first vanish once marked.
 */
const nextQuery = (userId: string, day: string) =>
  queryOptions({
    queryKey: ['announcement', userId, day] as const,
    queryFn: () => {
      const opening = `${userId} ${day}`
      if (asked?.opening !== opening) asked = { opening, answer: askNext() }
      return asked.answer
    },
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  })

/** Told as it goes: a message not marked is only shown once more. */
const mark = ({ id }: AnnouncementDto, done: boolean) =>
  void announcementsControllerView({
    path: { id },
    body: { done },
    throwOnError: false,
  }).catch(() => undefined)

/**
 * The admin's message (#1850), over the whole window when Capi opens: one an
 * opening, never right after the welcome nor while it waits, never before
 * the data is open on this device.
 */
export function AnnouncementPrompt({ userId }: { userId: string }) {
  const day = useOpeningDay()
  const unlocked = useQuery(dataKeyQuery).data?.unlocked === true
  const free = unlocked && !passedThisOpening() && !welcomeStillAway()
  const next = useQuery({ ...nextQuery(userId, day), enabled: free }).data
  const [closed, setClosed] = useState<string>()
  const announcement = next?.announcement
  const open = announcement !== undefined && closed !== announcement.id

  useEffect(() => {
    if (open) mark(announcement, false)
  }, [open, announcement])

  const navigate = useNavigate()
  if (!next || !announcement) return null
  const { kind, page } = announcement
  const close = () => setClosed(announcement.id)
  const act = () => {
    // The code and the app are done once they are there, not once tapped.
    if (kind === 'text' || kind === 'capture') mark(announcement, true)
    close()
    if (kind === 'code') void navigate({ to: ROUTES.recoveryKey })
    if (kind === 'capture')
      void navigate({
        to: ROUTES.settingsCapture,
        search: { pour: 'apple_pay' },
      })
    if (page) void navigate({ to: PAGES[page] })
  }
  return (
    <Dialog.Root open={open} onOpenChange={(shown) => !shown && close()}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          // The screen itself takes the focus: no key ringed by itself.
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            ;(event.currentTarget as HTMLElement | null)?.focus()
          }}
          className="data-[state=open]:animate-in data-[state=closed]:animate-out fade-in-0 fade-out-0 fixed inset-0 z-50 duration-300 outline-none motion-reduce:animate-none"
        >
          <AnnouncementScreen
            message={announcement}
            surface={next.surface}
            installUrl={announcement.installUrl}
            heading={Dialog.Title}
            onAct={act}
            onClose={kind === 'text' && !page ? act : close}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/**
 * The day Capi was opened: a window left open and come back to on another
 * day is an opening too, as the phone app's.
 */
function useOpeningDay(): string {
  const [day, setDay] = useState(currentDay)
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === 'visible') setDay(currentDay())
    }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])
  return day
}
