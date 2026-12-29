import { IconDisc } from '@capi/ui'
import type { SeenBlock } from '@capi/shared/usage-reading'
import { Pile } from './bead'
import { BLOCK_LOOK } from './block-look'
import { peopleRows } from './bubble'
import { StepRows } from './StepRows'
import { peopleSteps } from './steps'
import { Of } from './verdict'

/** What stopped people, a line each: how many, and who. */
export function BlockRows({
  blocks,
  base,
  onOpen,
}: {
  blocks: readonly SeenBlock[]
  base: number
  onOpen: (block: SeenBlock) => void
}) {
  return (
    <StepRows
      lines={blocks.map((block) => {
        const { icon: Icon, color } = BLOCK_LOOK[block.id]
        const people = block.who.length
        return {
          key: block.id,
          label: `${block.name}, ${people} sur ${base}`,
          lead: (
            <IconDisc color={color} tone="tint" size="lg">
              <Icon />
            </IconDisc>
          ),
          name: block.name,
          steps: peopleSteps(people, base, color),
          faces: <Pile people={block.who} />,
          figure: <Of n={people} of={base} />,
          said: { title: block.name, rows: peopleRows(block.who) },
          onOpen: () => onOpen(block),
        }
      })}
    />
  )
}
