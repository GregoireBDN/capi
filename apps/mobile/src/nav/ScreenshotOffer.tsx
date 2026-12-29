import { usePathname } from 'expo-router'
import { useScreenshotListener } from 'expo-screen-capture'
import { Platform } from 'react-native'
import { useMe } from '#/lib/queries'
import { toast } from '#/ui/Toast'
import { tellAbout } from './page-picture'

/**
 * A tester takes a screenshot the iPhone's way (#1687): a bubble offers to
 * tell what is wrong. The screenshot itself shows the amounts and stays in
 * their photos; Capi takes its own, covered. The one way in from a panel and
 * from the first minutes, which have no header.
 */
export function ScreenshotOffer() {
  const me = useMe()
  return Platform.OS === 'ios' && me.data?.testerSince ? <Offer /> : null
}

function Offer() {
  const path = usePathname()
  useScreenshotListener(() => {
    if (path === '/retour') return
    toast({
      text: 'Un souci ici ?',
      tone: 'info',
      action: { label: 'Le dire', run: () => void tellAbout(path) },
    })
  })
  return null
}
