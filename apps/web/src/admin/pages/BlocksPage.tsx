import { EmptyState } from '@capi/ui'
import { USAGE_CAUSES } from '@capi/shared/usage'
import { BLOCK_KINDS, countedOf } from '@capi/shared/usage-reading'
import type { BlockKind, SeenBlock } from '@capi/shared/usage-reading'
import { CircleCheckIcon } from 'lucide-react'
import { useState } from 'react'
import { BlockRows } from '../charts/BlockRows'
import { ChartBlock } from '../charts/ChartBlock'
import { Of } from '../charts/verdict'
import type { Figures } from '../figures'
import { ADMIN_PAGES } from '../paths'
import { Group, Page, Panel, Quiet, Section } from './parts'
import { persons } from './persons'
import { SCREEN_LOOK } from './usage-look'
import { WithFigures } from './WithFigures'

const KINDS = ['fix', 'follow', 'one'] as const satisfies readonly BlockKind[]

/** Blocages (#1683): what stopped people, the most people first. */
export function BlocksPage() {
  return (
    <Page page={ADMIN_PAGES.blocks}>
      <WithFigures>{(figures) => <Blocks {...figures} />}</WithFigures>
    </Page>
  )
}

function Blocks({ testers, base, blocks }: Figures) {
  const [shown, setShown] = useState<SeenBlock | null>(null)
  const [open, setOpen] = useState(false)
  const show = (block: SeenBlock) => {
    setShown(block)
    setOpen(true)
  }
  if (blocks.length === 0)
    return (
      <EmptyState
        icon={<CircleCheckIcon />}
        tone="var(--done)"
        title="Rien ne bloque"
        note="En deux semaines"
      />
    )
  const stopped = countedOf(testers).filter((t) =>
    blocks.some((block) => block.who.includes(t)),
  )
  return (
    <div className="space-y-5">
      <ChartBlock
        label="Testeurs bloqués, en 2 semaines"
        figure={<Of n={stopped.length} of={base} />}
      />
      {KINDS.map((kind) => {
        const rows = blocks.filter((block) => block.kind === kind)
        if (rows.length === 0) return null
        return (
          <Section key={kind} title={BLOCK_KINDS[kind]}>
            <BlockRows blocks={rows} base={base} onOpen={show} />
          </Section>
        )
      })}
      <BlockPanel block={shown} open={open} onClose={() => setOpen(false)} />
    </div>
  )
}

function BlockPanel({
  block,
  open,
  onClose,
}: {
  block: SeenBlock | null
  open: boolean
  onClose: () => void
}) {
  if (!block) return null
  return (
    <Panel
      open={open}
      onClose={onClose}
      title={block.name}
      description={`${block.times} fois en 2 semaines`}
    >
      <Group name={persons(block.who.length)} people={block.who} />
      <ul className="bg-card rounded-card space-y-1 p-3">
        {block.causes.map(({ cause, screen, times }) => (
          <li
            key={`${cause} ${screen}`}
            className="flex min-h-11 items-center justify-between gap-3 text-sm"
          >
            <span className="min-w-0">
              <span className="block leading-snug font-medium">
                {USAGE_CAUSES[cause]}
              </span>
              <span className="text-muted-foreground block text-xs">
                {SCREEN_LOOK[screen].name}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">{`${times} fois`}</span>
          </li>
        ))}
      </ul>
      {block.id === 'statement_refused' && (
        <Quiet>Le fichier n’est ni gardé ni montré.</Quiet>
      )}
    </Panel>
  )
}
