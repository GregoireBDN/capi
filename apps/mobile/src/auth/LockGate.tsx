import { enableAppSwitcherProtectionAsync } from 'expo-screen-capture'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AppState, Keyboard, Platform, StyleSheet, View } from 'react-native'
import { FullWindowOverlay } from 'react-native-screens'
import { jar } from '#/lib/api-client'
import { locksWithFaceId } from '#/lib/device'
import { askOwner, canAskOwner } from '#/lib/face-id'
import { haptic } from '#/lib/haptics'
import { locksOnReturn } from '#/lib/lock'
import { signOut } from '#/lib/queries'
import { LockScreen } from './LockScreen'

/** The strongest blur: a big figure is not read through it. */
const BLUR = 1

const holdsSession = () => Boolean(jar?.header())
const locks = () => holdsSession() && locksWithFaceId()

/**
 * Asks for Face ID when Capi opens and after a minute away, over whatever
 * was open, which stays as it was. iOS blurs the app by itself in the app
 * switcher. While Capi opens, Face ID waits for the opening's cover to go:
 * the phone's own question (its code, full screen, in Expo Go) would hide
 * the opening (the owner, 2026-12-30). It keeps a person who holds the open
 * phone out; the session itself is the Keychain's and the API's to protect.
 */
export function LockGate({
  children,
  dressed,
  floating,
  above,
}: {
  children: ReactNode
  /** Capi's letters are loaded: the lock's words can be drawn. */
  dressed: boolean
  /**
   * Over every page and panel, never over the lock: the bubbles name what
   * the user keeps, and a tester's word is about a page.
   */
  floating: ReactNode
  /** Over the lock too: the opening's cover (#1529), `null` once gone. */
  above: ReactNode
}) {
  const [locked, setLocked] = useState(locks)
  const leftAt = useRef<number | null>(null)
  const asking = useRef(false)

  const unlock = useCallback(async () => {
    if (asking.current) return
    asking.current = true
    try {
      // A phone without a code has no owner to tell from anyone else.
      if (!(await canAskOwner())) return setLocked(false)
      if (await askOwner()) {
        haptic.done()
        setLocked(false)
      }
    } catch {
      // Still locked: the button asks again.
    } finally {
      asking.current = false
    }
  }, [])

  useEffect(() => {
    if (Platform.OS === 'ios')
      enableAppSwitcherProtectionAsync(BLUR).catch(() => undefined)
  }, [])

  useEffect(() => {
    const state = AppState.addEventListener('change', (now) => {
      // Face ID itself makes the app « inactive », never « background ».
      if (now === 'background') leftAt.current = Date.now()
      if (now !== 'active') return
      if (locksOnReturn(leftAt.current, Date.now()) && locks()) setLocked(true)
      leftAt.current = null
    })
    return () => state.remove()
  }, [])

  useEffect(() => {
    if (locked) Keyboard.dismiss()
  }, [locked])

  // Asked once the opening's cover is gone, never over it.
  const covered = Boolean(above)
  useEffect(() => {
    if (locked && !covered && AppState.currentState === 'active') void unlock()
  }, [locked, covered, unlock])

  const cover = locked && dressed && (
    <LockScreen
      onUnlock={() => {
        haptic.key()
        void unlock()
      }}
      onSignOut={() => {
        void signOut().then(() => setLocked(false))
      }}
    />
  )
  // One view holds the two: the overlay itself puts on top whatever is drawn
  // last, and the lock, which waits for the letters, hid the whole opening.
  const layers = (cover || above) && (
    <View
      collapsable={false}
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
    >
      {cover}
      {above}
    </View>
  )
  return (
    <>
      {children}
      {!cover && floating}
      {/* On an iPhone a half panel lies over the app's own views. */}
      {layers && Platform.OS === 'ios' ? (
        <FullWindowOverlay>{layers}</FullWindowOverlay>
      ) : (
        layers
      )}
    </>
  )
}
