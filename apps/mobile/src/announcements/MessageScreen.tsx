import { announcementWords } from '@capi/shared/announcements'
import type {
  AnnouncementImage,
  AnnouncementPage,
  AnnouncementText,
} from '@capi/shared/announcements'
import { Bell, LayoutGrid, Megaphone } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View, useWindowDimensions } from 'react-native'
import { useTheme } from '#/lib/theme'
import { PAGE_ICONS } from '#/nav/page-icons'
import { CodePreview } from '#/settings/CodePreview'
import { Image } from '#/ui/covered'
import { BlueContext } from '#/welcome/ink'
import { Key, Title } from '#/welcome/parts'
import { Foot, Rise, Screen } from '#/welcome/Stage'
import { CaptureInviteArt } from './CaptureInviteArt'
import { pictureSize } from './message'

const ICONS: Record<AnnouncementPage, LucideIcon> = {
  statements: PAGE_ICONS['/import'],
  budget: PAGE_ICONS['/budget'],
  accounts: PAGE_ICONS['/accounts'],
  notifications: Bell,
  modules: LayoutGrid,
}

/**
 * A message of the admin's (#1850, the owner's choice of 2026-12-31,
 * « Écran bleu entier »): the welcome's own blue, one title, one picture,
 * one white key, « Plus tard ». The web's `AnnouncementScreen`, without the
 * message about the app: whoever reads this has it.
 */
export function MessageScreen({
  message,
  onAct,
  onClose,
}: {
  message: AnnouncementText
  onAct: () => void
  onClose: () => void
}) {
  const theme = useTheme()
  const words = announcementWords(message, 'app')
  return (
    <View style={{ flex: 1, backgroundColor: theme.primary }}>
      <BlueContext value={true}>
        <Screen>
          <Rise at={0}>
            <Title title={words.title} note={words.note ?? undefined} />
          </Rise>
          <View style={{ flexGrow: 1, justifyContent: 'center' }}>
            <Rise at={1}>
              {message.kind === 'code' ? (
                <CodePreview />
              ) : message.kind === 'capture' ? (
                <CaptureInviteArt />
              ) : message.image ? (
                <OwnPicture image={message.image} />
              ) : (
                <Picture page={message.page} />
              )}
            </Rise>
          </View>
          <Foot>
            {words.action && <Key label={words.action} onPress={onAct} />}
            <Key
              quiet={words.action !== null}
              label={words.close}
              onPress={onClose}
            />
          </Foot>
        </Screen>
      </BlueContext>
    </View>
  )
}

/**
 * The admin's own picture, whole, whatever its shape: as wide as the column,
 * or as tall as the room between the title and the keys.
 */
function OwnPicture({ image }: { image: AnnouncementImage }) {
  const theme = useTheme()
  const window = useWindowDimensions()
  const { width, height } = pictureSize(image, window)
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ alignSelf: 'center', borderRadius: 26, boxShadow: theme.shadow }}
    >
      <Image
        source={{ uri: image.src }}
        style={{ width, height, borderRadius: 26 }}
      />
    </View>
  )
}

/** The page it leads to, or a loudhailer, on a white tile. */
function Picture({ page }: { page: AnnouncementPage | null }) {
  const theme = useTheme()
  const Icon = page ? ICONS[page] : Megaphone
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        alignSelf: 'center',
        width: 140,
        height: 140,
        borderRadius: 40,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.onPrimary,
        boxShadow: theme.shadow,
      }}
    >
      <Icon size={62} strokeWidth={1.8} color={theme.primary} />
    </View>
  )
}
