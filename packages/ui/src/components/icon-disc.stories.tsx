import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { CheckIcon, LandmarkIcon, PlusIcon, ZapIcon } from 'lucide-react'

import { IconDisc } from './icon-disc'

const meta = {
  title: 'Display/IconDisc',
  component: IconDisc,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The one round badge in front of a row (#1101): a monogram or an icon on a colour (`solid`, white glyph), its tint (`tint`, the categories and settings) or the muted surface. Sizes in fixed pixels whatever the root: xs 20, sm 28, md 32, lg 40, xl 56, hero 80 (what a money panel is about). `shape="tile"` is the rounded square of category icons. Hidden from screen readers unless it has a `label`.',
      },
    },
  },
} satisfies Meta<typeof IconDisc>

export default meta
type Story = StoryObj<typeof meta>

export const Tones: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <IconDisc color="var(--chart-7)" monogram="Netflix" size="lg" />
      <IconDisc color="var(--chart-2)" tone="tint">
        <ZapIcon />
      </IconDisc>
      <IconDisc color="var(--chart-2)" tone="tint" shape="tile">
        <ZapIcon />
      </IconDisc>
      <IconDisc>
        <LandmarkIcon />
      </IconDisc>
      <IconDisc color="var(--primary)" label="Ajouter">
        <PlusIcon />
      </IconDisc>
      <IconDisc className="bg-success/15 text-success" label="Activé">
        <CheckIcon />
      </IconDisc>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('img', { name: 'Ajouter' })).toBeVisible()
    await expect(canvas.getByText('N')).toBeVisible()
  },
}

export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      {(['xs', 'sm', 'md', 'lg', 'xl', 'hero'] as const).map((size) => (
        <IconDisc
          key={size}
          size={size}
          color="var(--chart-1)"
          monogram="Capi"
        />
      ))}
    </div>
  ),
}
