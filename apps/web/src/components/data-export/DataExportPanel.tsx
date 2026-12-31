import {
  EXPORT_KINDS,
  exportCount,
  exportCountLabel,
  exportName,
  exportSince,
  fileNameOf,
} from '@capi/shared/data-export'
import type { ExportKind, ExportTone } from '@capi/shared/data-export'
import { Button, deep } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeftRightIcon,
  DownloadIcon,
  HandCoinsIcon,
  LandmarkIcon,
  MailIcon,
  TargetIcon,
  TrendingUpIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from '#/lib/toast'
import { dataExportControllerDownload } from '#/api'
import { ReauthSheet } from '#/components/auth'
import { VaultFolder } from '#/components/documents'
import { ApiRequestError, unwrap } from '#/lib/queries'
import { needsReauth } from '#/lib/reauth'
import { useFillToPageEnd } from '#/lib/use-fill-to-page-end'
import { dataExportSummaryQuery } from './queries'

const ICONS: Record<ExportKind, LucideIcon> = {
  transactions: ArrowLeftRightIcon,
  accounts: LandmarkIcon,
  budgets: TargetIcon,
  envelopes: MailIcon,
  receivables: HandCoinsIcon,
  investments: TrendingUpIcon,
}

const COLORS: Record<ExportTone, string> = {
  primary: 'var(--primary)',
  chart2: 'var(--chart-2)',
  chart3: 'var(--chart-3)',
  chart5: 'var(--chart-5)',
  chart6: 'var(--chart-6)',
  chart7: 'var(--chart-7)',
}

/** Saves `blob` under `fileName` (an anchor click: works in iOS Safari too). */
function save(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  // Safari reads the blob after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Réglages › Mes données (#548; the owner's « Le petit dossier »,
 * 2026-12-30, #1784): the folder of Documents with an arrow on its flap,
 * since when under it, six white tiles (an icon, its name, a figure, two a
 * line: the owner's « Côte à côte, avec les noms », 2026-12-31), then
 * « Tout télécharger », at the bottom on a phone; on a computer the tiles
 * and the key sit beside the folder. The
 * API wants a fresh session; when the last sign-in is too old,
 * `ReauthSheet` asks for the password or a passkey, then a last press
 * downloads (a download needs a user gesture).
 */
export function DataExportPanel({ email }: { email: string }) {
  const summary = useQuery(dataExportSummaryQuery)
  const [downloading, setDownloading] = useState(false)
  const [reauthOpen, setReauthOpen] = useState(false)
  const dock = useRef<HTMLDivElement>(null)
  const section = useFillToPageEnd(dock)
  const since = exportSince(summary.data?.since)

  async function download() {
    if (downloading) return
    setDownloading(true)
    try {
      const result = await dataExportControllerDownload({
        parseAs: 'blob',
        throwOnError: false,
      })
      const blob: unknown = await unwrap(Promise.resolve(result))
      if (!(blob instanceof Blob)) throw new ApiRequestError(null, null)
      save(
        blob,
        fileNameOf(result.response?.headers.get('content-disposition') ?? null),
      )
    } catch (error) {
      if (needsReauth(error)) setReauthOpen(true)
      else toast.error('Pas téléchargé, réessayez')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <section
      ref={section}
      aria-label="Mes données"
      className="flex flex-col @min-[640px]:flex-row @min-[640px]:items-start @min-[640px]:gap-[44px]"
    >
      <div className="flex flex-col items-center">
        {/* The folder downloads too; the key says so. */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          className="mt-[18px] cursor-pointer rounded-[22px] outline-none transition-[scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]"
          onClick={() => void download()}
        >
          <VaultFolder phase="closed" mark="download" />
        </button>
        {/* Its room kept while the summary loads: nothing moves. */}
        <p className="text-muted-foreground mt-[18px] min-h-[22px] text-center text-[16.5px] leading-[22px]">
          {since}
        </p>
      </div>

      {/* Beside the folder on a computer, under it on a phone. */}
      <div className="flex w-full flex-1 flex-col @min-[640px]:w-auto @min-[640px]:pt-[18px]">
        <ul
          aria-label="Contenu"
          className="mt-[26px] grid grid-cols-1 gap-[9px] @min-[330px]:grid-cols-2 @min-[640px]:mt-0"
        >
          {EXPORT_KINDS.map((kind) => {
            const value = summary.data?.[kind.key]
            const Icon = ICONS[kind.key]
            return (
              <li
                key={kind.key}
                aria-label={exportCountLabel(kind, value)}
                className="card-surface flex min-h-[54px] min-w-0 items-center gap-[8px] rounded-[22px] px-[12px] @min-[640px]:gap-[10px] @min-[640px]:px-[14px]"
              >
                <Icon
                  aria-hidden
                  className="size-[20px] shrink-0"
                  style={{ color: COLORS[kind.tone] }}
                />
                <span
                  aria-hidden
                  className="min-w-0 flex-1 truncate text-[14.5px] font-medium @min-[640px]:text-[16px]"
                >
                  {exportName(kind, value)}
                </span>
                <span
                  aria-hidden
                  className="text-[15px] font-semibold whitespace-nowrap tabular-nums @min-[640px]:text-[16.5px]"
                >
                  {exportCount(value)}
                </span>
              </li>
            )
          })}
        </ul>
        {/* The key at the bottom on a phone, under the thumb. */}
        <div
          aria-hidden
          className="min-h-[22px] flex-1 @min-[640px]:flex-none"
        />
        {/* On a phone the key stays over the tab bar while the page moves. */}
        <div
          ref={dock}
          // The tab bar's own shape, right over it: its width, its height,
          // its round ends (the owner, 2026-12-31).
          className="sticky bottom-[calc(10px+var(--page-safe-bottom,env(safe-area-inset-bottom)))] z-10 ml-[50%] w-[min(calc(100vw-1rem),360px)] -translate-x-1/2 @min-[640px]:static @min-[640px]:ml-0 @min-[640px]:w-full @min-[640px]:translate-x-0"
        >
          {/* The tiles fade away under the key, down to the tab bar. */}
          <span
            aria-hidden
            className="via-background to-background pointer-events-none absolute -inset-x-[1rem] -top-6 h-[calc(200%+6rem)] bg-linear-to-b from-transparent via-20% @min-[640px]:hidden"
          />
          <Button
            type="button"
            size="lg"
            className="relative h-[52px] w-full rounded-full text-white"
            // Night blue (the owner, 2026-12-31): the folder's own blue, gone deep.
            style={{ backgroundColor: deep('var(--primary)') }}
            iconStart={<DownloadIcon />}
            loading={downloading}
            onClick={() => void download()}
          >
            Tout télécharger
          </Button>
        </div>
      </div>

      <ReauthSheet
        open={reauthOpen}
        onOpenChange={setReauthOpen}
        email={email}
        purpose="télécharger vos données"
        continueLabel="Tout télécharger"
        continueDescription="Dernière étape : le téléchargement démarre."
        onContinue={() => {
          setReauthOpen(false)
          void download()
        }}
      />
    </section>
  )
}
