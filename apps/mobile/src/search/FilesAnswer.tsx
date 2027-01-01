import { ArrowUpRight, FileLock } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import {
  AccessibilityInfo,
  ActivityIndicator,
  Linking,
  View,
} from 'react-native'
import { linkToPage } from '@capi/shared/conversation'
import {
  fileKey,
  givenBubbles,
  givenName,
  handOverFiles,
  keepKey,
} from '@capi/shared/given-files'
import type { Answered, KnownFile } from '@capi/shared/given-files'
import { AssistantLogo } from '#/assistants/AssistantLogo'
import { useConnected } from '#/assistants/use-connected'
import { fileGiven } from '#/filing/file-given'
import type { Added } from '#/filing/look'
import { PLACE_LOOK } from '#/filing/PlaceTiles'
import { useLooked } from '#/filing/use-filing'
import type { Filed } from '#/filing/use-filing'
import { haptic } from '#/lib/haptics'
import { useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { T, TIGHT_TEXT } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import { toastFailed } from '#/ui/Toast'
import { LinkKey, OnceRead, Quiet, Said } from './AnswerBubble'
import type { BubbleKeys } from './AnswerBubble'
import { NoAnswer, Waiting } from './NoAnswer'
import { heard, spokenFiles } from './spoken'

type Row = Answered<Filed>

const DISC = 40

/**
 * What Capi says of the files given to it (#1676): what each one is, with
 * one key to where a shared file goes; those it cannot read go to the
 * user's own assistant. Nothing is written here, and nothing kept.
 */
export function FilesAnswer({
  files,
  onOpenLink,
}: { files: readonly Added[] } & Pick<BubbleKeys, 'onOpenLink'>) {
  const { documents, accounts, payslips, assistant } = useLooked(files)
  const userId = useMe().data?.id
  const [leaving, setLeaving] = useState(false)
  const { rows, unread, filed } = givenBubbles(documents, accounts)
  const said = spokenFiles(rows)
  // With some it cannot read, all is said at once, there.
  useAnnounced(unread.length === 0 ? said : null)

  const file = (chosen: readonly Filed[]) => {
    if (leaving || !userId) return
    haptic.open()
    setLeaving(true)
    void fileGiven(userId, chosen, payslips).catch(() => {
      haptic.refused()
      toastFailed('Pas ajouté, réessaie')
      setLeaving(false)
    })
  }
  return (
    <>
      {rows.length > 0 && (
        <Recognised
          rows={rows}
          alone={files.length === 1}
          count={filed.length}
          onFile={() => file(filed)}
        />
      )}
      {unread.length > 0 && (
        <Said wide>
          {assistant ? (
            <HandOver
              count={unread.length}
              said={said}
              onConnect={() => onOpenLink(linkToPage('/assistants'))}
            />
          ) : (
            <Unreadable said={said} />
          )}
          <KeepKey rows={unread} onFile={file} />
        </Said>
      )}
    </>
  )
}

/** VoiceOver says what comes, as of an answer. */
function useAnnounced(said: string | null) {
  useEffect(() => {
    if (said) AccessibilityInfo.announceForAccessibility(said)
  }, [said])
}

/** What came before it is said, or nothing yet. */
const withTitle = (said: string | null, title: string) =>
  said === null ? null : heard([said, title])

/** « Assistant IA » is off: none is named. */
function Unreadable({ said }: { said: string | null }) {
  const title = 'Capi ne sait pas le lire'
  useAnnounced(withTitle(said, title))
  return (
    <T size={17} weight={600}>
      {title}
    </T>
  )
}

/** One file with its figure, or a row each, over the key that files them. */
function Recognised({
  rows,
  alone,
  count,
  onFile,
}: {
  rows: readonly Row[]
  alone: boolean
  /** How many the key files. */
  count: number
  onFile: () => void
}) {
  const [{ answer, given }] = rows
  if (alone && answer.kind === 'reading') return <Waiting />
  if (alone && answer.kind === 'failed')
    return <NoAnswer onRetry={given.retry} />
  return (
    <Said wide>
      {alone && answer.kind === 'known' ? (
        <Known file={answer} />
      ) : (
        rows.map((row) => (
          <FileRow key={row.given.key} {...row} alone={alone} />
        ))
      )}
      {count > 0 && <LinkKey label={fileKey(count)} onPress={onFile} />}
    </Said>
  )
}

function PlaceDisc({ place }: Pick<KnownFile, 'place'>) {
  const theme = useTheme()
  const { icon, tone } = PLACE_LOOK[place]
  return <Disc icon={icon} color={theme[tone]} size={DISC} />
}

function Known({ file: { place, title, big, under } }: { file: KnownFile }) {
  return (
    <>
      <View style={TITLE}>
        <PlaceDisc place={place} />
        <T size={17} weight={600} style={{ flexShrink: 1 }}>
          {title}
        </T>
      </View>
      {big && (
        <T
          size={44}
          weight="figure"
          tabular
          maxFontSizeMultiplier={1}
          adjustsFontSizeToFit
          numberOfLines={1}
          style={{ marginTop: 8 }}
        >
          {big}
        </T>
      )}
      <Quiet size={16} words={under} top={big ? 2 : 6} />
    </>
  )
}

const TITLE = { flexDirection: 'row', alignItems: 'center', gap: 10 } as const

/** Its place's icon, a padlock, or a wheel while it is read. */
function RowMark({ answer }: Pick<Row, 'answer'>) {
  const theme = useTheme()
  if (answer.kind === 'known') return <PlaceDisc place={answer.place} />
  if (answer.kind === 'refused')
    return <Disc icon={FileLock} color={theme.primary} size={DISC} />
  return (
    <View style={{ width: DISC }}>
      {answer.kind === 'reading' && <ActivityIndicator color={theme.primary} />}
    </View>
  )
}

/** One file among others, or one that cannot be opened. */
function FileRow({ given, answer, alone }: Row & { alone: boolean }) {
  const theme = useTheme()
  const known = answer.kind === 'known' ? answer : null
  const reason = answer.kind === 'refused' ? answer.reason : null
  return (
    <View style={[TITLE, { minHeight: 48 }]}>
      <RowMark answer={answer} />
      <View style={{ flex: 1, minWidth: 0 }}>
        {/* Alone, the user's bubble over it has the name. */}
        {(known || !alone) && (
          <T size={17} weight={500} numberOfLines={known ? 2 : 1}>
            {known?.title ?? givenName(given.file)}
          </T>
        )}
        {reason && (
          <T
            size={alone ? 17 : 14}
            weight={alone ? 600 : 400}
            color={alone ? undefined : theme.muted}
          >
            {reason}
          </T>
        )}
      </View>
      {known?.aside && (
        <T
          size={16}
          tabular
          color={theme.muted}
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ flexShrink: 0 }}
        >
          {known.aside}
        </T>
      )}
      {answer.kind === 'failed' && (
        <TextLink label="Réessayer" onPress={given.retry} />
      )}
    </View>
  )
}

/**
 * What only an assistant reads: the three steps, done by the user in their
 * own. Capi sends it nothing, and says neither the file's name nor what is in it.
 */
function HandOver({
  count,
  said,
  onConnect,
}: {
  count: number
  /** Of the other files, to be heard first. */
  said: string | null
  onConnect: () => void
}) {
  const connected = useConnected()
  const { title, steps, link, connect } = handOverFiles(count, connected ?? [])
  useAnnounced(connected && withTitle(said, title))
  return (
    <OnceRead read={connected !== null}>
      <View style={TITLE}>
        <AssistantLogo id={link?.assistant ?? 'claude'} size={DISC} />
        <T size={17} weight={600} style={{ flexShrink: 1 }}>
          {title}
        </T>
      </View>
      {link ? (
        <>
          <Steps steps={steps} />
          <LinkKey
            label={steps[0]}
            icon={ArrowUpRight}
            onPress={() => {
              haptic.open()
              void Linking.openURL(link.href)
            }}
          />
        </>
      ) : (
        <>
          <Quiet size={16} top={6} words={connect} />
          <LinkKey label="Brancher Claude" onPress={onConnect} />
        </>
      )}
    </OnceRead>
  )
}

/** The vault keeps what Capi cannot read, as the user says it is. */
function KeepKey({
  rows,
  onFile,
}: {
  rows: readonly Row[]
  onFile: (files: readonly Filed[]) => void
}) {
  const kept = rows.filter(
    ({ answer }) => answer.kind === 'unread' && answer.keeps,
  )
  if (kept.length === 0) return null
  return (
    <LinkKey
      beside
      icon={null}
      label={keepKey(kept.length)}
      onPress={() => onFile(kept.map(({ given }) => given))}
    />
  )
}

function Steps({ steps }: { steps: readonly string[] }) {
  const theme = useTheme()
  return (
    <View style={{ marginTop: 14, gap: 10 }}>
      {steps.map((step, at) => (
        <View key={step} accessible style={[TITLE, { gap: 12 }]}>
          <Disc letters={String(at + 1)} color={theme.primary} size={30} />
          <T size={17} style={{ flexShrink: 1 }}>
            {step}
          </T>
        </View>
      ))}
    </View>
  )
}
