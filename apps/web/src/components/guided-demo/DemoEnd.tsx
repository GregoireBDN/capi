import { DEMO_END } from '@capi/shared/guided-demo'
import { Button } from '@capi/ui'
import { useState } from 'react'
import { seeExample } from '#/lib/example'
import { toast } from '#/lib/toast'

/** After the last gesture: one's own figures, or Capi whole to walk in. */
export function DemoEnd({
  onMine,
  onAgain,
}: {
  onMine: () => void
  onAgain: () => void
}) {
  const [opening, setOpening] = useState(false)
  return (
    <div className="welcome-rise mx-auto flex h-full w-full max-w-md flex-col sm:text-center">
      <h1 className="font-figure mt-auto text-[clamp(96px,34vw,136px)] leading-[0.9] font-bold whitespace-nowrap sm:text-[190px]">
        {DEMO_END.title}
        <span className="demo-drops ml-[0.06em] inline-block size-[0.17em] rounded-full bg-current" />
      </h1>
      <p className="text-muted-foreground mt-3 mb-auto whitespace-pre-line">
        {DEMO_END.line}
      </p>
      <div className="grid gap-2">
        <Button size="lg" fullWidth onClick={onMine}>
          {DEMO_END.mine}
        </Button>
        <Button variant="secondary" size="lg" fullWidth onClick={onAgain}>
          {DEMO_END.again}
        </Button>
        <Button
          variant="secondary"
          ghost
          size="lg"
          fullWidth
          loading={opening}
          onClick={() => {
            setOpening(true)
            seeExample().catch(() => {
              setOpening(false)
              toast.error('Exemple pas ouvert, réessaie')
            })
          }}
        >
          {DEMO_END.free}
        </Button>
      </div>
    </div>
  )
}
