import { APP_RETURN } from '@capi/shared/bank-connection'
import { router } from 'expo-router'
import { openAuthSessionAsync } from 'expo-web-browser'
import { Platform } from 'react-native'
import { haptic } from '#/lib/haptics'
import { welcomeBank } from '#/lib/welcome'
import { toast } from '#/ui/Toast'
import { bankAnswer } from './answer'
import { bankChanged, bankError, finishConsent } from './queries'

/** The bank's own panel: its accounts, its consent. */
export function openBank(id: string, replace = false) {
  const to = { pathname: '/banque', params: { id } } as const
  if (replace) router.replace(to)
  else router.push(to)
}

/**
 * Saves the bank's answer, then hands the connection's id to `open` (the
 * bank's panel). A code is good once: whoever calls this never does twice
 * for one answer.
 */
export async function saveAnswer(
  answer: { state: string; code: string | null } | null,
  open: (id: string) => void,
): Promise<boolean> {
  if (!answer?.code) {
    haptic.refused()
    toast({ text: 'Banque non reliée' })
    return false
  }
  try {
    const connection = await finishConsent({
      state: answer.state,
      code: answer.code,
    })
    await bankChanged()
    haptic.done()
    open(connection.id)
    return true
  } catch (error) {
    haptic.refused()
    toast({ text: bankError(error) })
    return false
  }
}

/**
 * Off to the bank's page (#1502), in the iPhone's own browser sheet: Capi
 * never sees what is typed there. The sheet shares no session with the app,
 * so the web page the bank comes back to hands its answer over
 * (`capi://import/bank`), and the app saves it. `fromPanel`: the bank's
 * panel then takes the place of the one that asked.
 */
export async function goToBank(
  ask: () => Promise<{ url: string }>,
  fromPanel: boolean,
): Promise<void> {
  let url: string
  try {
    url = (await ask()).url
  } catch (error) {
    haptic.refused()
    toast({ text: bankError(error) })
    return
  }
  // A browser build leaves for the bank's page and comes back to
  // `/import/bank`, like the web app.
  if (Platform.OS === 'web') return window.location.assign(url)
  const back = await openAuthSessionAsync(url, APP_RETURN)
  // Closed by hand: nothing was asked, nothing to say.
  if (back.type !== 'success') return
  await saveAnswer(bankAnswer(back.url), (id) => {
    // Asked from the welcome: its accounts are shown there.
    if (!welcomeBank(id)) return openBank(id, fromPanel)
    router.dismissTo('/')
    router.push('/bienvenue')
  })
}
