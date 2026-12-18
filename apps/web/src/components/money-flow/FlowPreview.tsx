import { Dialog, DialogContent, DialogTitle } from '@capi/ui'
import { Maximize2Icon } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { MoneyFlowDto } from '#/api/types.gen'
import { BLOCK_LOOKS, partName, SOURCE_LOOKS } from './blocks'
import { FlowChart } from './FlowChart'

/** The width the landscape chart is drawn at, then scaled. */
const DRAWN = 960
const LABEL = "Où va l'argent du mois"

function ChartOf({ data }: { data: MoneyFlowDto }) {
  return (
    <FlowChart
      wide
      label={LABEL}
      month={data.month}
      sources={data.sources.map((s) => ({ ...s, look: SOURCE_LOOKS[s.key] }))}
      targets={data.blocks.map((b) => {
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
      })}
    />
  )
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
 * phone's width): the landscape chart drawn wide, shrunk into a card; a
 * tap opens it full screen, turned sideways on a phone held upright so
 * turning the phone reads it.
 */
export function FlowPreview({ data }: { data: MoneyFlowDto }) {
  const [open, setOpen] = useState(false)
  const [box, boxSize] = useSize<HTMLDivElement>()
  const [chart, chartSize] = useSize<HTMLDivElement>()
  const scale = boxSize.width ? boxSize.width / DRAWN : 0
  return (
    <>
      <button
        type="button"
        aria-label="Agrandir le schéma"
        onClick={() => setOpen(true)}
        className="glass-card rounded-card focus-visible:ring-ring/50 relative block w-full p-3 text-left outline-none focus-visible:ring-[3px]"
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
        <span
          aria-hidden
          className="text-primary mt-2 flex items-center justify-end gap-1 text-xs font-semibold [&_svg]:size-3.5"
        >
          <Maximize2Icon />
          Agrandir
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-background inset-0 top-0 left-0 h-dvh w-screen max-w-none translate-x-0 translate-y-0 !rounded-none p-0 sm:max-w-none">
          <DialogTitle className="sr-only">Où va l’argent</DialogTitle>
          {open && <FullChart data={data} />}
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Full screen: as wide as the screen's long side, turned on a phone held upright. */
function FullChart({ data }: { data: MoneyFlowDto }) {
  const [screen, screenSize] = useSize<HTMLDivElement>()
  const [chart, chartSize] = useSize<HTMLDivElement>()
  const pad = 0
  const upright = screenSize.height > screenSize.width
  const long = Math.max(screenSize.width, screenSize.height) - pad
  const short = Math.min(screenSize.width, screenSize.height) - pad
  // The layout's height does not depend on its width: scale it to the
  // short side, then draw it wide enough to fill the long one.
  const scale = Math.min(1, chartSize.height ? short / chartSize.height : 1)
  const width = Math.max(long / (scale || 1), 600)
  return (
    // Room for the close button: above the chart held upright, beside it
    // held sideways.
    <div
      className={
        upright ? 'size-full px-3 pt-16 pb-3' : 'size-full py-3 pr-20 pl-3'
      }
    >
      <div ref={screen} className="relative size-full overflow-hidden">
        <div
          ref={chart}
          className="absolute top-1/2 left-1/2"
          style={{
            width,
            transform: `translate(-50%, -50%) ${upright ? 'rotate(-90deg)' : ''} scale(${scale})`,
          }}
        >
          <ChartOf data={data} />
        </div>
      </div>
    </div>
  )
}
