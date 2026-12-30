import {
  EXPORT_KINDS,
  exportCount,
  exportCountLabel,
  exportSince,
  fileNameOf,
} from '@capi/shared/data-export'
import type { ExportKind, ExportTone } from '@capi/shared/data-export'
import { Button, IconDisc } from '@capi/ui'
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
import { useState } from 'react'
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
 * since when under it, six tiles (an icon and a figure, the word read
 * aloud only), then « Tout télécharger », at the bottom on a phone. The
 * API wants a fresh session; when the last sign-in is too old,
 * `ReauthSheet` asks for the password or a passkey, then a last press
 * downloads (a download needs a user gesture).
 */
export function DataExportPanel({ email }: { email: string }) {
  const summary = useQuery(dataExportSummaryQuery)
  const [downloading, setDownloading] = useState(false)
  const [reauthOpen, setReauthOpen] = useState(false)
  const section = useFillToPageEnd()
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
      className="flex flex-col items-center md:items-start"
    >
      <div className="flex w-full flex-col items-center md:max-w-[420px]">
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
        <ul aria-label="Contenu" className="mt-[26px] grid w-full grid-cols-6 gap-x-[6px]">
          {EXPORT_KINDS.map((kind) => {
            const value = summary.data?.[kind.key]
            const Icon = ICONS[kind.key]
            return (
              <li
                key={kind.key}
                aria-label={exportCountLabel(kind, value)}
                className="flex flex-col items-center gap-[7px]"
              >
                <IconDisc
                  color={COLORS[kind.tone]}
                  tone="solid"
                  shape="tile"
                  className="aspect-square size-auto w-full max-w-[44px] rounded-[14px] text-white [&_svg]:size-[21px]"
                >
                  <Icon />
                </IconDisc>
                <span
                  aria-hidden
                  className="text-[16.5px] leading-none font-semibold whitespace-nowrap tabular-nums"
                >
                  {exportCount(value)}
                </span>
              </li>
            )
          })}
        </ul>
      </div>

      {/* The key at the bottom on a phone, under the thumb. */}
      <div aria-hidden className="min-h-[30px] flex-1 md:flex-none" />
      <Button
        type="button"
        size="lg"
        className="w-full md:max-w-[420px]"
        iconStart={<DownloadIcon />}
        loading={downloading}
        onClick={() => void download()}
      >
        Tout télécharger
      </Button>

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
