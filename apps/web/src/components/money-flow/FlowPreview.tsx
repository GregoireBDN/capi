import { Button, Dialog, DialogContent, DialogTitle } from '@capi/ui'
import { DownloadIcon, ImageIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { MoneyFlowDto } from '#/api/types.gen'
import { partName } from '@capi/shared/money-flow'
import { BLOCK_LOOKS, SOURCE_LOOKS } from './blocks'
import { FlowChart } from './FlowChart'
import { flowImage } from './flowImage'
import { formatMonth } from '@capi/shared/calendar'

/** The width the landscape chart is drawn at, then scaled. */
const DRAWN = 960
const LABEL = "Où va l'argent du mois"

function itemsOf(data: MoneyFlowDto) {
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

function ChartOf({ data }: { data: MoneyFlowDto }) {
  return <FlowChart wide label={LABEL} month={data.month} {...itemsOf(data)} />
}

const imageOf = (data: MoneyFlowDto) =>
  flowImage({
    title: `Où va l’argent · ${formatMonth(data.month)}`,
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

/** Width and height of an element, kept up to date. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const update = () =>
      setSize({ width: node.offsetWidth, height: node.offsetHeight })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

/**
 * The flow as a picture (owner, 2026-12-18: nothing is readable on a
 * phone's width, « une image en PNG »): the landscape chart drawn wide,
 * shrunk into a card; « Voir l'image » makes the PNG and shows it full
 * screen, turned sideways on a phone held upright; « Télécharger » shares
 * or saves it. Nothing is stored: the image is made each time.
 */
export function FlowPreview({ data }: { data: MoneyFlowDto }) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [box, boxSize] = useSize<HTMLDivElement>()
  const [chart, chartSize] = useSize<HTMLDivElement>()
  const scale = boxSize.width ? boxSize.width / DRAWN : 0
  return (
    <div className="space-y-2">
      <button
        type="button"
        aria-label="Voir l’image du schéma"
        onClick={() => setOpen(true)}
        className="card-surface rounded-card focus-visible:ring-ring/50 block w-full p-3 text-left outline-none focus-visible:ring-[3px]"
      >
        <div
          ref={box}
          className="relative overflow-hidden"
          style={{ height: chartSize.height * scale }}
        >
          <div
            ref={chart}
            inert
            aria-hidden
            className="pointer-events-none absolute top-0 left-0 origin-top-left"
            style={{ width: DRAWN, transform: `scale(${scale})` }}
          >
            <ChartOf data={data} />
          </div>
        </div>
      </button>
      <div className="grid gap-2 @min-[320px]:grid-cols-2">
        <Button
          variant="secondary"
          iconStart={<ImageIcon />}
          onClick={() => setOpen(true)}
        >
          Voir l’image
        </Button>
        <Button
          variant="secondary"
          iconStart={<DownloadIcon />}
          disabled={saving}
          onClick={() => {
            setSaving(true)
            void saveImage(data).finally(() => setSaving(false))
          }}
        >
          Télécharger
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-background inset-0 top-0 left-0 h-dvh w-screen max-w-none translate-x-0 translate-y-0 !rounded-none p-0 sm:max-w-none">
          <DialogTitle className="sr-only">Où va l’argent</DialogTitle>
          {open && <FullImage data={data} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** The PNG full screen: turned sideways on a phone held upright. */
function FullImage({ data }: { data: MoneyFlowDto }) {
  const [url, setUrl] = useState<string | null>(null)
  const [screen, size] = useSize<HTMLDivElement>()
  useEffect(() => {
    // A data: URL, the only kind the CSP's img-src lets in.
    let live = true
    void imageOf(data).then((blob) => {
      const reader = new FileReader()
      reader.onload = () => {
        if (live && typeof reader.result === 'string') setUrl(reader.result)
      }
      reader.readAsDataURL(blob)
    })
    return () => {
      live = false
    }
  }, [data])
  const upright = size.height > size.width
  return (
    // Room for the close button: above the image held upright, beside it
    // held sideways.
    <div
      className={
        upright ? 'size-full px-3 pt-16 pb-3' : 'size-full py-3 pr-20 pl-3'
      }
    >
      <div ref={screen} className="relative size-full overflow-hidden">
        {url && (
          <img
            src={url}
            alt="Où va l’argent du mois"
            className="absolute top-1/2 left-1/2 max-w-none object-contain"
            style={{
              width: upright ? size.height : size.width,
              height: upright ? size.width : size.height,
              transform: `translate(-50%, -50%) ${upright ? 'rotate(-90deg)' : ''}`,
            }}
          />
        )}
      </div>
    </div>
  )
}
