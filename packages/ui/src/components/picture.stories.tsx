import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fireEvent, waitFor } from 'storybook/test'
import { LandmarkIcon } from 'lucide-react'

import { IconDisc } from './icon-disc'
import { Picture } from './picture'

/** A blue square, carried by the story: no request. */
const HERE =
  'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2240%22%3E%3Crect width=%2240%22 height=%2240%22 fill=%22%232f63e1%22/%3E%3C/svg%3E'

const meta = {
  title: 'Display/Picture',
  component: Picture,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'A logo or picture the app serves itself. While its file does not come (a refused request, no network), `fallback` stands in its place, never the browser’s broken image, and the file is asked again by itself: after 2 s, 8 s, 30 s and 60 s, then when the network or the page comes back.',
      },
    },
  },
} satisfies Meta<typeof Picture>

export default meta
type Story = StoryObj<typeof meta>

const tile =
  'border-border grid size-[40px] place-items-center overflow-hidden rounded-[12px] border bg-white'

export const Loaded: Story = {
  args: { src: HERE },
  render: (args) => (
    <span className={tile}>
      <Picture {...args} className="size-full" />
    </span>
  ),
}

export const Missing: Story = {
  args: { src: HERE },
  render: (args) => (
    <span className={tile}>
      <Picture
        {...args}
        className="size-full"
        data-testid="picture"
        fallback={
          <IconDisc
            color="var(--primary)"
            monogram="Banque"
            className="size-full rounded-none"
          />
        }
      />
    </span>
  ),
  play: async ({ canvas }) => {
    await fireEvent.error(canvas.getByTestId('picture'))
    await expect(canvas.getByText('B')).toBeVisible()
    await expect(canvas.getByTestId('picture')).not.toBeVisible()
    // The file comes at last: the picture takes its place back.
    await fireEvent.load(canvas.getByTestId('picture'))
    await waitFor(() => expect(canvas.queryByText('B')).toBeNull())
    await fireEvent.error(canvas.getByTestId('picture'))
  },
}

export const MissingOnADisc: Story = {
  args: { src: HERE },
  render: (args) => (
    <span className="grid size-[40px] place-items-center overflow-hidden rounded-full bg-white text-[#2f63e1] shadow-[0_1px_3px_#0f172a26]">
      <Picture
        {...args}
        className="size-[28px]"
        data-testid="picture"
        fallback={<LandmarkIcon className="size-[20px]" />}
      />
    </span>
  ),
  play: async ({ canvas }) => {
    await fireEvent.error(canvas.getByTestId('picture'))
    await expect(canvas.getByTestId('picture')).not.toBeVisible()
  },
}
