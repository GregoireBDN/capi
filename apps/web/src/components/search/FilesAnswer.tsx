import { ArrowUpRightIcon, ChevronRightIcon, FileLockIcon } from 'lucide-react'
import { cn, IconDisc, Spinner } from '@capi/ui'
import { linkToPage } from '@capi/shared/conversation'
import {
  fileKey,
  givenBubbles,
  givenName,
  handOverFiles,
  keepKey,
} from '@capi/shared/given-files'
import type { Answered, KnownFile } from '@capi/shared/given-files'
import { AssistantLogo, useConnectedOnceRead } from '#/components/access'
import { PLACE_LOOK, useFileDocuments, useLooked } from '#/components/filing'
import type { Added, Filed } from '#/components/filing'
import { useTakeFiles } from '#/components/import'
import { useModuleOn } from '#/lib/modules'
import { ROUTES } from '#/lib/routes'
import { setSearchOpen } from '#/lib/search-open'
import { KEY, KEY_BESIDE, Said, Waiting } from './AnswerBubble'
import type { BubbleKeys } from './AnswerBubble'

type Row = Answered<Filed>

/**
 * What Capi says of the files given to it (#1676): what each one is, with
 * one key to where a shared file goes; those it cannot read go to the
 * user's own assistant. Nothing is written here, and nothing kept.
 */
export function FilesAnswer({
  files,
  onOpenLink,
}: { files: readonly Added[] } & Pick<BubbleKeys, 'onOpenLink'>) {
  const { documents, accounts } = useLooked(files)
  const take = useTakeFiles(accounts, useFileDocuments())
  const { rows, unread, filed } = givenBubbles(documents, accounts)
  /** « Ranger », where a file added on Relevés goes too. */
  const file = (chosen: readonly Filed[]) => {
    setSearchOpen(false)
    take(
      chosen.map((each) => each.file),
      null,
    )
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
        <Unread
          rows={unread}
          onFile={file}
          onConnect={() => onOpenLink(linkToPage(ROUTES.assistants))}
        />
      )}
    </>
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
        <ul>
          {rows.map((row) => (
            <FileRow key={row.given.key} {...row} alone={alone} />
          ))}
        </ul>
      )}
      {count > 0 && (
        <button
          type="button"
          className={cn(KEY, 'key-primary')}
          onClick={onFile}
        >
          {fileKey(count)}
          <ChevronRightIcon aria-hidden className="size-[18px]" />
        </button>
      )}
    </Said>
  )
}

function NoAnswer({ onRetry }: { onRetry: () => void }) {
  return (
    <Said>
      <p className="text-[16px] font-semibold">Pas de réponse.</p>
      <Retry onPress={onRetry} className="mt-[4px]" />
    </Said>
  )
}

function Retry({
  onPress,
  className,
}: {
  onPress: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      className={cn(
        'text-primary touch-hitbox focus-visible:ring-ring/85 relative min-h-[36px] rounded-[10px] text-[16px] font-semibold outline-none focus-visible:ring-3',
        className,
      )}
    >
      Réessayer
    </button>
  )
}

function PlaceDisc({ place }: Pick<KnownFile, 'place'>) {
  const { icon: Icon, tone } = PLACE_LOOK[place]
  return (
    <IconDisc size="lg" color={tone} tone="tint">
      <Icon />
    </IconDisc>
  )
}

function Known({ file: { place, title, big, under } }: { file: KnownFile }) {
  return (
    <>
      <p className="flex items-center gap-[10px] text-[16px] leading-snug font-semibold">
        <PlaceDisc place={place} />
        {title}
      </p>
      {big && (
        <p className="font-figure mt-[10px] text-[min(44px,14cqi)] leading-none whitespace-nowrap">
          {big}
        </p>
      )}
      {under && (
        <p className="text-muted-foreground mt-[6px] text-[15px]">{under}</p>
      )}
    </>
  )
}

/** One file among others, or one that cannot be opened. */
function FileRow({ given, answer, alone }: Row & { alone: boolean }) {
  const known = answer.kind === 'known' ? answer : null
  return (
    <li className="flex min-h-[48px] items-center gap-[10px] text-[16px]">
      {known ? (
        <PlaceDisc place={known.place} />
      ) : answer.kind === 'refused' ? (
        <IconDisc size="lg" color="var(--primary)" tone="tint">
          <FileLockIcon />
        </IconDisc>
      ) : (
        <span className="grid size-[40px] shrink-0 place-items-center">
          {answer.kind === 'reading' && <Spinner className="size-5" />}
        </span>
      )}
      <span className="min-w-0 flex-1">
        {known ? (
          <span className="font-medium">{known.title}</span>
        ) : (
          // Alone, the user's bubble over it has the name.
          !alone && (
            <span data-secret className="block truncate font-medium">
              {givenName(given.file)}
            </span>
          )
        )}
        {answer.kind === 'refused' && (
          <span
            className={cn(
              'block',
              alone
                ? 'font-semibold'
                : 'text-muted-foreground text-[14px] leading-snug',
            )}
          >
            {answer.reason}
          </span>
        )}
      </span>
      {known?.aside && (
        <span className="text-muted-foreground shrink-0 text-[15px] tabular-nums">
          {known.aside}
        </span>
      )}
      {answer.kind === 'failed' && <Retry onPress={given.retry} />}
    </li>
  )
}

/**
 * What only an assistant reads: the three steps, done by the user in their
 * own. Capi sends it nothing, and says neither the file's name nor what is in it.
 */
function Unread({
  rows,
  onFile,
  onConnect,
}: {
  rows: readonly Row[]
  onFile: (files: readonly Filed[]) => void
  onConnect: () => void
}) {
  const assistant = useModuleOn('assistant')
  const connected = useConnectedOnceRead()
  const kept = rows.filter(
    ({ answer }) => answer.kind === 'unread' && answer.keeps,
  )
  const { title, steps, link, connect } = handOverFiles(
    rows.length,
    connected ?? [],
  )
  return (
    <Said wide>
      {assistant ? (
        // Its place is kept while the assistants are read.
        <div className={cn(!connected && 'invisible')}>
          <p className="flex items-center gap-[10px] text-[16px] leading-snug font-semibold">
            <AssistantLogo id={link?.assistant ?? 'claude'} size="sm" />
            <span className="text-balance">{title}</span>
          </p>
          {link ? (
            <>
              <Steps steps={steps} />
              <a
                href={link.href}
                target="_blank"
                rel="noreferrer noopener"
                className={cn(KEY, 'key-primary')}
              >
                {steps[0]}
                <ArrowUpRightIcon aria-hidden className="size-[18px]" />
              </a>
            </>
          ) : (
            <>
              <p className="text-muted-foreground mt-[6px] text-[15px]">
                {connect}
              </p>
              <button
                type="button"
                className={cn(KEY, 'key-primary')}
                onClick={onConnect}
              >
                Brancher Claude
                <ChevronRightIcon aria-hidden className="size-[18px]" />
              </button>
            </>
          )}
        </div>
      ) : (
        <p className="text-[16px] leading-snug font-semibold">
          Capi ne sait pas le lire
        </p>
      )}
      {kept.length > 0 && (
        <button
          type="button"
          className={cn(KEY, KEY_BESIDE)}
          onClick={() => onFile(kept.map(({ given }) => given))}
        >
          {keepKey(kept.length)}
        </button>
      )}
    </Said>
  )
}

function Steps({ steps }: { steps: readonly string[] }) {
  return (
    <ol className="mt-[14px] space-y-[10px]">
      {steps.map((step, at) => (
        <li key={step} className="flex items-center gap-[12px] text-[16px]">
          <span
            aria-hidden
            className="bg-primary/10 text-primary grid size-[30px] shrink-0 place-items-center rounded-full text-[15px] font-semibold"
          >
            {at + 1}
          </span>
          {step}
        </li>
      ))}
    </ol>
  )
}
