import type { Meta, StoryObj } from '@storybook/react-vite'
import * as React from 'react'
import { expect, within } from 'storybook/test'

import { CategoryIcon } from './category-icon'
import { OptionGroup, OptionRow, OptionTile } from './option-list'

const meta = {
  title: 'Display/OptionList',
  component: OptionRow,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'Rows of a list of choices under titles (#396: « Habituels », « Les plus utilisées », « Toutes les catégories »): the whole row a rounded tile at least 52px high; the chosen one a solid raised tile of the primary colour with a check (#544). Put the groups in a `role="radiogroup"`.',
      },
    },
  },
  args: { label: '' },
} satisfies Meta<typeof OptionRow>

export default meta
type Story = StoryObj<typeof meta>

/** Synthetic categories. */
const CATEGORIES = [
  { id: 'groceries', name: 'Courses', color: '#d97706', icon: 'shopping-cart' },
  { id: 'rent', name: 'Loyer', color: '#dc2626', icon: 'house' },
  { id: 'transport', name: 'Transport', color: '#0891b2', icon: 'train-front' },
]

function Categories() {
  const [chosen, setChosen] = React.useState('groceries')
  return (
    <div
      role="radiogroup"
      aria-label="Catégorie"
      className="max-w-sm border py-1.5"
    >
      <OptionGroup title="Habituels">
        <OptionRow
          leading={<CategoryIcon icon="shopping-cart" color="#d97706" />}
          label="Boulangerie Démo"
          detail="Courses"
          onClick={() => setChosen('groceries')}
        />
      </OptionGroup>
      <OptionGroup title="Toutes les catégories">
        {CATEGORIES.map((category) => (
          <OptionRow
            key={category.id}
            selected={chosen === category.id}
            leading={
              <CategoryIcon icon={category.icon} color={category.color} />
            }
            label={category.name}
            onClick={() => setChosen(category.id)}
          />
        ))}
      </OptionGroup>
    </div>
  )
}

export const Default: Story = {
  render: () => <Categories />,
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('radio', { name: 'Loyer' }))
    await expect(canvas.getByRole('radio', { name: 'Loyer' })).toBeChecked()
    await expect(
      canvas.getByRole('group', { name: 'Toutes les catégories' }),
    ).toBeInTheDocument()
  },
}

/** Synthetic usual labels (#1231). */
const HABITS = [
  { label: 'Brasserie Démo', color: '#d97706', icon: 'utensils' },
  { label: 'Boulangerie Démo', color: '#d97706', icon: 'shopping-cart' },
]

function Tiles() {
  const [chosen, setChosen] = React.useState('Brasserie Démo')
  return (
    <div role="radiogroup" aria-label="Catégorie" className="max-w-sm border">
      <OptionGroup title="Raccourcis" layout="tiles" titleHidden>
        {[
          ...HABITS.map((habit) => ({ ...habit, name: habit.label })),
          ...CATEGORIES,
        ].map((choice) => (
          <OptionTile
            key={choice.name}
            selected={chosen === choice.name}
            leading={<CategoryIcon icon={choice.icon} color={choice.color} />}
            label={choice.name}
            onClick={() => setChosen(choice.name)}
          />
        ))}
        <OptionTile
          role="button"
          leading={<CategoryIcon icon="circle-help" color={null} />}
          label="Autre"
        />
      </OptionGroup>
    </div>
  )
}

/**
 * White tiles, two a line on a phone and three where there is room
 * (#1834): an icon and its name beside it, the chosen one in the primary colour.
 */
export const Tiled: Story = {
  render: () => <Tiles />,
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('radio', { name: 'Loyer' }))
    await expect(canvas.getByRole('radio', { name: 'Loyer' })).toBeChecked()
    await expect(canvas.getByRole('button', { name: 'Autre' })).toBeVisible()
  },
}
