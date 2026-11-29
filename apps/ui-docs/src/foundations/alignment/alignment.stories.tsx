import {
  Badge,
  Button,
  Checkbox,
  CountPill,
  Kbd,
  NotificationCount,
  PeriodBarLabel,
  RadioGroup,
  RadioGroupItem,
  SegmentedControl,
  SegmentedControlItem,
  Switch,
  Toggle,
} from '@capi/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  CalendarDaysIcon,
  EllipsisVerticalIcon,
  PlusIcon,
  XIcon,
} from 'lucide-react'
import { expect } from 'storybook/test'
import type { ReactNode } from 'react'

import { MAX_OFFSET, measureSpecimens, offCentre } from './measure'

/*
 * Foundations / Alignement (#563): every primitive that puts text or an icon
 * in a fixed box, measured on its pixels. The play function screenshots the
 * specimens with and without their ink and fails when one sits more than
 * 0.5 CSS px off its box's centre (or off its label, for an icon or a count
 * beside one). Labels here are capitals with flat tops and bottoms (« MAI »): the
 * eye centres a label on its capitals, which are then exactly its ink, with
 * no round letter's overshoot or descender to skew the measure.
 */

const meta: Meta = {
  title: 'Foundations/Alignement',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'Chaque contenu dans une boîte fixe (chiffres, icônes, libellés) est centré **sur son encre**, à 0,5 px près (#563).',
          '',
          '- **Un libellé se centre sur ses capitales** : son texte est dans un élément `cap-trim` (`text-box: trim-both cap alphabetic`). `Button`, `Badge`, `Toggle`, `SegmentedControlItem` et `Kbd` le font seuls pour un texte simple ; un libellé coupé par « … » prend `cap-trim-truncate`.',
          '- **Un nombre seul dans un disque** a des chiffres proportionnels : un « 1 » tabulaire tombe à droite du centre.',
          '- **Des tailles en pixels entiers** : Chromium pose la ligne de base sur un pixel entier, une icône de 23,1 px décale le texte voisin.',
          "- **Une icône se centre sur son dessin**, pas sur sa grille de 24 : la coche de `Checkbox` est descendue d'un demi-pas.",
          '',
          'Le test (`pnpm --filter @capi/ui-docs test-storybook`) photographie chaque spécimen avec et sans son contenu, en clair et en sombre, et échoue au-delà de 0,5 px. Une nouvelle primitive de ce genre y ajoute son spécimen.',
        ].join('\n'),
      },
    },
  },
}
export default meta

type Story = StoryObj

const PILL = '[data-slot=count-pill],[data-slot=notification-count]'
const DIGITS = `:is(${PILL}) > [aria-hidden]`

function Specimen({
  name,
  ink,
  box,
  refInk,
  axes,
  anywhere,
  children,
}: {
  name: string
  ink: string
  box?: string
  refInk?: string
  axes?: 'xy' | 'x' | 'y'
  /** Measured at every fraction of a pixel, not only on whole ones. */
  anywhere?: boolean
  children: ReactNode
}) {
  return (
    <div
      data-specimen={name}
      data-ink={ink}
      data-box={box}
      data-ref={refInk}
      data-axes={axes}
      data-anywhere={anywhere || undefined}
      className="flex min-h-[44px] min-w-0 items-center"
    >
      {children}
    </div>
  )
}

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-muted-foreground text-xs font-medium">{title}</h3>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {children}
      </div>
    </section>
  )
}

function Specimens() {
  return (
    // The app's 22px root (#349), as on the phone.
    <div data-app-root className="flex w-[380px] flex-col gap-3">
      <Row title="Comptes">
        {[1, 7, 12, 48, 120].map((value) => (
          <Specimen
            key={value}
            name={`CountPill ${value}`}
            box={PILL}
            ink={DIGITS}
            anywhere
          >
            <CountPill value={value} label="à revoir" />
          </Specimen>
        ))}
        <Specimen name="NotificationCount 3" box={PILL} ink={DIGITS} anywhere>
          <span className="relative inline-flex">
            <Button variant="secondary" pill>
              MAI
            </Button>
            <NotificationCount value={3} label="à revoir" />
          </span>
        </Specimen>
      </Row>

      <Row title="Icônes seules">
        {(
          [
            ['⋮', <EllipsisVerticalIcon key="i" />],
            ['+', <PlusIcon key="i" />],
            ['✕', <XIcon key="i" />],
            ['calendrier', <CalendarDaysIcon key="i" />],
          ] as const
        ).map(([name, icon]) => (
          <Specimen
            key={name}
            name={`Button icône ${name}`}
            box="button"
            ink="svg"
          >
            <Button variant="secondary" ghost iconOnly aria-label={name}>
              {icon}
            </Button>
          </Specimen>
        ))}
        <Specimen name="Toggle icône" box="button" ink="svg">
          <Toggle aria-label="Ajouter">
            <PlusIcon />
          </Toggle>
        </Specimen>
      </Row>

      <Row title="Icône et libellé">
        <Specimen
          name="Button libellé"
          box="button"
          ink="[data-slot=cap-text]"
          axes="y"
        >
          <Button variant="secondary" iconStart={<CalendarDaysIcon />}>
            MAI
          </Button>
        </Specimen>
        <Specimen
          name="Button icône · libellé"
          refInk="[data-slot=cap-text]"
          ink="svg"
        >
          <Button variant="secondary" iconStart={<CalendarDaysIcon />}>
            MAI
          </Button>
        </Specimen>
        <Specimen
          name="Badge libellé"
          box="[data-slot=badge]"
          ink="[data-slot=cap-text]"
          axes="y"
        >
          <Badge variant="secondary">MAI</Badge>
        </Specimen>
        <Specimen name="Kbd" box="kbd" ink="[data-slot=cap-text]">
          <Kbd>K</Kbd>
        </Specimen>
      </Row>

      <Row title="Barre du mois">
        <div className="@container w-full">
          <Specimen
            name="PeriodBarLabel libellé"
            box="button"
            ink="[aria-live] > span"
            axes="y"
          >
            <PeriodBarLabel text="MAI" />
          </Specimen>
          <Specimen
            name="PeriodBarLabel icône · libellé"
            refInk="[aria-live] > span"
            ink="svg"
          >
            <PeriodBarLabel text="MAI" />
          </Specimen>
        </div>
      </Row>

      <Row title="Segments">
        <Specimen
          name="SegmentedControl libellé"
          box="[data-state=on]"
          ink="[data-state=on] [data-slot=cap-text]"
          axes="y"
        >
          <SegmentedControl value="mois" onValueChange={() => {}}>
            <SegmentedControlItem value="mois">MOIS</SegmentedControlItem>
            <SegmentedControlItem value="an">AN</SegmentedControlItem>
          </SegmentedControl>
        </Specimen>
      </Row>

      <Row title="Cases">
        <Specimen name="Checkbox ✓" box="[data-slot=checkbox]" ink="svg">
          <Checkbox defaultChecked aria-label="Coché" />
        </Specimen>
        <Specimen
          name="Radio ●"
          box="[role=radio]"
          ink="[data-slot=radio-group-indicator] > span"
        >
          <RadioGroup defaultValue="a" aria-label="Choix">
            <RadioGroupItem value="a" aria-label="A" />
          </RadioGroup>
        </Specimen>
        <Specimen
          name="Switch rond"
          box="[data-slot=switch]"
          ink="[data-slot=switch-thumb]"
          axes="y"
        >
          <Switch defaultChecked aria-label="Activé" />
        </Specimen>
      </Row>

      <p className="text-muted-foreground text-xs">
        Chaque contenu est mesuré sur ses pixels, avec et sans son encre : il
        doit tomber à {MAX_OFFSET} px au plus du centre de sa boîte (ou de son
        libellé).
      </p>
    </div>
  )
}

/** Where each specimen lands within a pixel: the page puts it anywhere. */
const FRACTIONS = [0, 0.25, 0.5, 0.75]

async function expectCentred(canvasElement: HTMLElement) {
  // Only under `test-storybook` (Vitest's browser mode): the Storybook UI
  // has no screenshot.
  if (!('__vitest_browser__' in window)) return
  const html = document.documentElement
  const theme = html.className
  const failures: string[] = []
  try {
    for (const mode of ['light', 'dark'] as const) {
      html.classList.remove('light', 'dark')
      html.classList.add(mode)
      for (const fraction of FRACTIONS) {
        const measures = await measureSpecimens(canvasElement, fraction)
        console.info(
          '[alignement] %s +%s %s',
          mode,
          fraction,
          JSON.stringify(measures.map(({ name, dx, dy }) => [name, dx, dy])),
        )
        failures.push(
          ...offCentre(measures).map(
            (line) => `${mode} · +${fraction}px · ${line}`,
          ),
        )
      }
    }
  } finally {
    html.className = theme
  }
  await expect(failures).toEqual([])
}

export const Mesures: Story = {
  // A phone's width: the test iframe then fits the runner's page unscaled,
  // so a screenshot pixel is exactly half a CSS pixel.
  globals: { viewport: { value: 'mobile' } },
  render: () => <Specimens />,
  play: async ({ canvasElement }) => expectCentred(canvasElement),
}
