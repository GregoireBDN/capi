import { Button } from '@capi/ui'
import { EyeIcon } from 'lucide-react'
import { useState } from 'react'
import { leaveExample } from '#/lib/example'

/**
 * The mark of « Voir un exemple » on every page (#1538, the owner's
 * « Cadre bleu », 2026-12-30): Capi sits in the welcome's blue, a band
 * above it saying « Exemple » with the way out, « Mettre mes chiffres »,
 * and a blue edge around the page with rounded corners. The band is
 * `--example-band` high (`routes/_app.tsx`); the edge is drawn over the
 * shell, so no page is laid out differently inside it.
 */
function ExampleBand() {
  const [leaving, setLeaving] = useState(false)
  return (
    <div data-example-band className="welcome relative z-40 shrink-0">
      <div className="welcome-blue flex h-(--example-band) items-center justify-between gap-2 bg-(--w-blue) pr-2.5 pl-4">
        <p className="flex shrink-0 items-center gap-2 font-semibold whitespace-nowrap">
          {/* On the narrowest phones the words take the eye's room. */}
          <EyeIcon
            aria-hidden
            className="size-[1.1rem] shrink-0 max-[340px]:hidden"
          />
          <span className="cap-trim">Exemple</span>
        </p>
        <Button
          size="sm"
          loading={leaving}
          onClick={() => {
            setLeaving(true)
            void leaveExample()
          }}
        >
          Mettre mes chiffres
        </Button>
      </div>
    </div>
  )
}

/** The band and the edge, in the signed-in shell. */
export function ExampleFrame() {
  return (
    <>
      <ExampleBand />
      <ExampleEdge />
    </>
  )
}

/** The blue edge around the pages, under the band; touches go through. */
function ExampleEdge() {
  return (
    <div
      aria-hidden
      data-example-edge
      className="pointer-events-none absolute inset-x-1.5 top-[calc(var(--env-strip)+var(--example-band))] bottom-1.5 z-30 rounded-[1.2rem] shadow-[0_0_0_2rem_var(--primary)] [clip-path:inset(0_-2rem_-2rem_-2rem)]"
    />
  )
}
