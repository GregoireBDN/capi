import { Redirect, router } from 'expo-router'
import { useState } from 'react'
import { ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { monthAsked } from '#/ui/ask-month'
import { MonthPicker } from '#/ui/Months'
import { Sheet } from '#/ui/Sheet'
import { PANEL_ROOM } from '#/ui/PanelTop'

/** The month picker of the page that asked for it (`askMonth`). */
export default function Months() {
  const { bottom } = useSafeAreaInsets()
  const [asked] = useState(monthAsked)
  // Nobody asked: a link opened it. Signed in, the sign-in sends on to the
  // home screen.
  if (!asked) return <Redirect href="/connexion" />
  const { onPick, onYear, onAll } = asked
  return (
    <Sheet>
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={{
          ...PANEL_ROOM,
          paddingBottom: Math.max(bottom, 18),
        }}
      >
        <MonthPicker
          {...asked}
          onPick={(month) => {
            router.back()
            onPick(month)
          }}
          onYear={
            onYear &&
            ((year) => {
              router.back()
              onYear(year)
            })
          }
          onAll={
            onAll &&
            (() => {
              router.back()
              onAll()
            })
          }
        />
      </ScrollView>
    </Sheet>
  )
}
