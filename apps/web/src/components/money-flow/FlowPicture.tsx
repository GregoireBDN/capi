import { Button } from '@capi/ui'
import { DownloadIcon, Share2Icon } from 'lucide-react'
import { useState } from 'react'
import type { MoneyFlowDto } from '#/api/types.gen'
import { formatMonth } from '@capi/shared/calendar'
import { FLOW_TITLE, partName } from '@capi/shared/money-flow'
import { toast } from '#/lib/toast'
import { BLOCK_LOOKS, SOURCE_LOOKS } from './blocks'
import { flowImage } from './flowImage'

/** The flow's places with their names and colours, for the chart and the PNG. */
export function itemsOf(data: MoneyFlowDto) {
  return {
    sources: data.sources.map((s) => ({ ...s, look: SOURCE_LOOKS[s.key] })),
    targets: data.blocks.map((b) => {
      const look = BLOCK_LOOKS[b.key]
      return {
        ...b,
        look,
        parts: b.parts.map((part) => ({
          key: part.key,
          amountCents: part.amountCents,
          look,
          name: partName(part),
        })),
      }
    }),
  }
}

const imageOf = (data: MoneyFlowDto) =>
  flowImage({
    title: `${FLOW_TITLE} · ${formatMonth(data.month)}`,
    ...itemsOf(data),
  })

/** Shares the PNG where the device can (the phone's sheet), else downloads it. */
async function saveImage(data: MoneyFlowDto) {
  const blob = await imageOf(data)
  const name = `ou-va-largent-${data.month}.png`
  const file = new File([blob], name, { type: 'image/png' })
  if ('canShare' in navigator && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => undefined)
    return
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * The whole flow as a PNG, every category on it (owner, 2026-12-18: « une
 * image en PNG »), made when asked and never stored: the phone's share
 * sheet, a download on a computer.
 */
export function FlowPictureKey({ data }: { data: MoneyFlowDto }) {
  const [saving, setSaving] = useState(false)
  return (
    <Button
      variant="secondary"
      className="w-full lg:w-auto"
      iconStart={
        <>
          <Share2Icon className="lg:hidden" />
          <DownloadIcon className="hidden lg:block" />
        </>
      }
      disabled={saving}
      onClick={() => {
        setSaving(true)
        void saveImage(data)
          .catch(() => toast.error('Image pas créée, réessayez'))
          .finally(() => setSaving(false))
      }}
    >
      <span className="lg:hidden">Partager l’image</span>
      <span className="hidden lg:inline">Télécharger l’image</span>
    </Button>
  )
}
