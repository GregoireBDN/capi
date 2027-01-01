import { Button } from '@capi/ui'
import { announcementWords } from '@capi/shared/announcements'
import type {
  AnnouncementImage,
  AnnouncementPage,
  AnnouncementSurface,
  AnnouncementText,
} from '@capi/shared/announcements'
import {
  BellIcon,
  ChartPieIcon,
  DownloadIcon,
  FileUpIcon,
  LandmarkIcon,
  LayoutGridIcon,
  MegaphoneIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ElementType, ReactNode } from 'react'
import { QrCode } from '#/components/auth'
import { CapiWordmark } from '#/components/brand'
import { CodePreview } from '#/components/data-key'
import { CaptureInviteArt } from './CaptureInviteArt'

const PAGE_ICONS: Record<AnnouncementPage, LucideIcon> = {
  statements: FileUpIcon,
  budget: ChartPieIcon,
  accounts: LandmarkIcon,
  notifications: BellIcon,
  modules: LayoutGridIcon,
}

/**
 * A message of the admin's (#1850, the owner's choice of 2026-12-31, « Écran
 * bleu entier »): the welcome's own blue, one title, one picture, one white
 * key, « Plus tard ». It measures itself, not the window: the admin site
 * draws the same one in a small phone while the message is being made.
 */
export function AnnouncementScreen({
  message,
  surface,
  installUrl,
  heading: Heading = 'h1',
  art,
  onAct,
  onClose,
}: {
  message: AnnouncementText
  surface: AnnouncementSurface
  installUrl: string | null
  /** The dialog's own title, where it is one. */
  heading?: ElementType
  /** In place of its picture: the admin's, for a message still to write. */
  art?: ReactNode
  onAct?: () => void
  onClose?: () => void
}) {
  const words = announcementWords(message, surface)
  return (
    <div className="welcome relative isolate flex h-full flex-col overflow-hidden [container:blue/size]">
      <div
        aria-hidden
        className="welcome-backdrop [--circle-unit:1cqmin]"
        data-blue=""
      />
      <div className="welcome-blue mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col overflow-y-auto px-4 pt-[calc(1.1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] @min-[40rem]/blue:justify-center">
        <CapiWordmark className="h-6 self-center" />
        <div className="welcome-rise flex flex-1 flex-col gap-2 pt-2 @min-[16rem]/blue:gap-4 @min-[16rem]/blue:pt-[7cqh] @min-[40rem]/blue:flex-none @min-[40rem]/blue:gap-6 @min-[40rem]/blue:pt-9">
          <div className="space-y-2">
            <Heading className="font-heading text-[1.6rem] leading-[1.05] font-semibold tracking-tight text-balance break-words @min-[16rem]/blue:text-[2rem] @min-[40rem]/blue:text-[2.5rem]">
              {words.title}
            </Heading>
            {words.note && (
              <p className="text-muted-foreground text-sm break-words @min-[16rem]/blue:text-base">
                {words.note}
              </p>
            )}
          </div>
          <div className="flex flex-1 flex-col justify-center @min-[16rem]/blue:py-2">
            {art || (
              <Art
                message={message}
                surface={surface}
                installUrl={installUrl}
              />
            )}
          </div>
          <div className="space-y-2">
            {words.action && (
              <ActKey
                href={message.kind === 'app' ? installUrl : null}
                onAct={onAct}
              >
                {message.kind === 'app' && <DownloadIcon />}
                {words.action}
              </ActKey>
            )}
            <Button
              size="lg"
              fullWidth
              ghost={words.action !== null}
              variant={words.action ? 'secondary' : 'primary'}
              onClick={onClose}
            >
              {words.close}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** The white key: out to TestFlight, or on to a page of Capi. */
function ActKey({
  href,
  onAct,
  children,
}: {
  href: string | null
  onAct?: () => void
  children: ReactNode
}) {
  if (!href)
    return (
      <Button size="lg" fullWidth onClick={onAct}>
        {children}
      </Button>
    )
  return (
    <Button asChild size="lg" fullWidth>
      <a href={href} target="_blank" rel="noreferrer" onClick={onAct}>
        {children}
      </a>
    </Button>
  )
}

const TILE = 'mx-auto grid size-32 place-items-center rounded-[1.8rem] bg-white'

/**
 * The admin's own picture, whole, whatever its shape: as wide or as tall as
 * the room left allows (`cqh`, the blue's own height).
 */
function OwnPicture({
  image: { src, width, height },
}: {
  image: AnnouncementImage
}) {
  return (
    <img
      src={src}
      alt=""
      width={width}
      height={height}
      className="shadow-glass-md mx-auto h-auto max-h-[44cqh] w-auto max-w-full rounded-[1.2rem] object-contain"
    />
  )
}

/** What it is about, on white: the app's icon, the code, a page. */
function Art({
  message: { kind, page, image },
  surface,
  installUrl,
}: {
  message: AnnouncementText
  surface: AnnouncementSurface
  installUrl: string | null
}) {
  if (kind === 'code') return <CodePreview />
  if (kind === 'capture') return <CaptureInviteArt />
  if (kind === 'app' && surface === 'computer' && installUrl)
    return (
      <div className="shadow-glass-md mx-auto rounded-[1.4rem] bg-white p-4">
        <QrCode text={installUrl} className="size-44" />
      </div>
    )
  if (kind === 'app')
    return (
      <div aria-hidden className={`${TILE} shadow-glass-md`}>
        <img src="/brand/capi-nom.svg" alt="" className="h-14 w-auto" />
      </div>
    )
  if (image) return <OwnPicture image={image} />
  const Icon = page ? PAGE_ICONS[page] : MegaphoneIcon
  return (
    <div aria-hidden className={`${TILE} shadow-glass-md text-(--w-blue)`}>
      <Icon className="size-14" strokeWidth={1.8} />
    </div>
  )
}
