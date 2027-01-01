import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { router, useSegments } from 'expo-router'
import { useEffect, useState } from 'react'
import { AppState, Platform } from 'react-native'
import type { UserDto } from '#/api/types.gen'
import { isExample } from '#/lib/example'
import { useOpening } from '#/lib/opening'
import { dataKeyQuery } from '#/lib/queries'
import { useWelcomeInTheWay } from '#/lib/welcome'
import { askMessage, giveMessage } from './message'

/** « Saisie automatique » (#1866) needs to know: 27 of « 27.1 ». */
const IOS =
  Platform.OS === 'ios' ? Number.parseInt(String(Platform.Version), 10) : null

/**
 * The day Capi was opened: come back to on another day, it is an opening
 * too, as on the web.
 */
function useOpeningDay(): string {
  const [day, setDay] = useState(currentDay)
  useEffect(() => {
    const state = AppState.addEventListener('change', (now) => {
      if (now === 'active') setDay(currentDay())
    })
    return () => state.remove()
  }, [])
  return day
}

/**
 * Opens the admin's message (#1850) over the tabs, one an opening: never
 * right after the welcome, over a panel, before the data is open on this
 * phone, nor while the example is looked at.
 */
export function useMessage(user: UserDto | null | undefined) {
  const day = useOpeningDay()
  const welcome = useWelcomeInTheWay()
  const { covered } = useOpening()
  const onTabs = useSegments()[0] === '(onglets)'
  const unlocked = useQuery(dataKeyQuery).data?.unlocked === true
  /** The day whose message was shown, or gave way to the welcome. */
  const [passed, setPassed] = useState<string>()
  useEffect(() => {
    if (welcome) setPassed(day)
  }, [welcome, day])

  const userId = user && !isExample(user) ? user.id : undefined
  const free =
    unlocked && onTabs && !covered && !welcome && passed !== day && userId
  useEffect(() => {
    if (!free) return
    let gone = false
    void askMessage(`${free} ${day}`, IOS).then((message) => {
      if (gone || !message) return
      setPassed(day)
      giveMessage(message)
      router.push('/message')
    })
    return () => {
      gone = true
    }
  }, [free, day])
}
