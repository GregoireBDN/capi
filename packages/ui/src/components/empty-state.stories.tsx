import type { Meta, StoryObj } from '@storybook/react-vite'
import { ArrowLeftRightIcon, LineChartIcon, UploadIcon } from 'lucide-react'

import { Button } from './button'
import { Card, CardContent, CardHeader, CardTitle } from './card'
import { EmptyState } from './empty-state'

const meta = {
  title: 'Display/EmptyState',
  component: EmptyState,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The app’s empty state (« B · Grande pastille »): a big tinted disc, a few words, one clear action. `page` stands on its own in a card; `inline` sits inside a card or a chart area.',
      },
    },
  },
  args: {
    title: 'Rien en novembre 2026',
  },
} satisfies Meta<typeof EmptyState>

export default meta
type Story = StoryObj<typeof meta>

export const Page: Story = {
  render: (args) => (
    <div className="w-[min(28rem,90vw)]">
      <EmptyState
        {...args}
        icon={<ArrowLeftRightIcon />}
        actions={
          <>
            <Button>Voir septembre 2026</Button>
            <Button ghost size="sm" iconStart={<UploadIcon />}>
              Importer un relevé
            </Button>
          </>
        }
      />
    </div>
  ),
}

export const InlineInCard: Story = {
  args: {
    title: 'Une seule valeur',
  },
  render: (args) => (
    <Card className="w-[min(28rem,90vw)]">
      <CardHeader>
        <CardTitle>Évolution</CardTitle>
      </CardHeader>
      <CardContent>
        <EmptyState
          {...args}
          variant="inline"
          icon={<LineChartIcon />}
          actions={<Button>Mettre à jour</Button>}
        />
      </CardContent>
    </Card>
  ),
}

export const TitleOnly: Story = {
  args: { title: 'Tout est classé' },
  render: (args) => (
    <div className="w-[min(28rem,90vw)]">
      <EmptyState {...args} />
    </div>
  ),
}
