import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  ChevronLeftIcon,
  CreditCardIcon,
  DownloadIcon,
  KeyRoundIcon,
  MicIcon,
  SmartphoneNfcIcon,
  ZapIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'

import { Button, IconDisc, ItemRow } from '@capi/ui'

/*
 * Prototypes for #1018 « Réglages › Saisie automatique », only to choose a
 * direction: deleted by the PR that builds the owner's choice (#351).
 * Synthetic data only.
 */

const meta = {
  title: 'Prototypes/Saisie automatique (#1018)',
  parameters: { layout: 'fullscreen' },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const CARDS = [
  { name: 'Visa Premier', account: 'Compte courant' },
  { name: 'Mastercard Jeune', account: 'Compte joint' },
]

function Page({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background text-foreground min-h-screen px-4 pt-3 pb-10">
      <div className="mx-auto max-w-xl space-y-5">
        <div className="text-muted-foreground flex min-h-11 items-center gap-1 text-sm font-medium">
          <ChevronLeftIcon className="size-4" aria-hidden /> Réglages
        </div>
        <h1 className="text-2xl font-bold tracking-tight">
          Saisie automatique
        </h1>
        {children}
      </div>
    </div>
  )
}

function Title({ children, end }: { children: ReactNode; end?: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 px-1">
      <h2 className="leading-tight font-bold tracking-tight">{children}</h2>
      {end}
    </div>
  )
}

/** An iOS word the owner taps, as a grey pill. */
function Ios({ children }: { children: ReactNode }) {
  return (
    <span className="bg-muted inline-flex rounded-md px-1.5 py-0.5 text-[0.8em] font-semibold whitespace-nowrap">
      {children}
    </span>
  )
}

function Cards() {
  return (
    <section>
      <Title>Cartes</Title>
      <ul className="space-y-2.5">
        {CARDS.map((card) => (
          <li key={card.name}>
            <ItemRow
              variant="card"
              leading={
                <IconDisc color="var(--chart-2)" tone="tint">
                  <CreditCardIcon />
                </IconDisc>
              }
              title={card.name}
              subtitle={card.account}
              onClick={() => {}}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

const Reach = () => (
  <p className="text-muted-foreground px-1 text-sm">
    Le téléphone doit joindre Capi (Tailscale).
  </p>
)

/* ---------------------------------------------------------------- A ---- */

function Step({
  n,
  title,
  children,
}: {
  n: number
  title: string
  children: ReactNode
}) {
  return (
    <li className="glass-card rounded-card flex gap-3 p-4">
      <span className="bg-primary text-primary-foreground grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold">
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-2.5">
        <h2 className="pt-1 leading-tight font-bold">{title}</h2>
        {children}
      </div>
    </li>
  )
}

const Chain = ({ words }: { words: string[] }) => (
  <p className="flex flex-wrap items-center gap-1 text-sm">
    {words.map((word, i) => (
      <span key={word} className="inline-flex items-center gap-1">
        {i > 0 && <span className="text-muted-foreground">›</span>}
        <Ios>{word}</Ios>
      </span>
    ))}
  </p>
)

export const A_Etapes: Story = {
  name: 'A · Étapes',
  render: () => (
    <Page>
      <ol className="space-y-2.5">
        <Step n={1} title="Le raccourci">
          <Button iconStart={<DownloadIcon />} className="w-full">
            Installer « Capi »
          </Button>
          <p className="text-muted-foreground text-sm">
            Il demande la clé et l’adresse une fois.
          </p>
        </Step>
        <Step n={2} title="Apple Pay">
          <Chain words={['Automatisation', '+', 'Transaction']} />
          <Chain words={['Cartes', 'Exécuter immédiatement']} />
          <Chain words={['Texte', 'Montant · Marchand · Carte']} />
          <Chain words={['Exécuter le raccourci', 'Capi']} />
        </Step>
        <Step n={3} title="Siri">
          <p className="text-sm">
            « Dis Siri, Capi » puis <Ios>8 € café</Ios>
          </p>
        </Step>
      </ol>
      <Cards />
      <Reach />
    </Page>
  ),
}

/* ---------------------------------------------------------------- B ---- */

export const B_TroisCartes: Story = {
  name: 'B · Trois cartes',
  render: () => (
    <Page>
      <div className="flex flex-col items-center gap-2 py-3 text-center">
        <IconDisc color="var(--success)" tone="tint" size="xl">
          <ZapIcon />
        </IconDisc>
        <p className="font-semibold">Clé active</p>
        <p className="text-muted-foreground text-sm">
          12 paiements notés ce mois
        </p>
      </div>
      <section>
        <Title>Installer</Title>
        <ul className="space-y-2.5">
          {[
            {
              icon: <KeyRoundIcon />,
              color: 'var(--primary)',
              title: 'Raccourci « Capi »',
              subtitle: 'Clé et adresse',
            },
            {
              icon: <SmartphoneNfcIcon />,
              color: 'var(--chart-1)',
              title: 'Apple Pay',
              subtitle: '4 étapes par carte',
            },
            {
              icon: <MicIcon />,
              color: 'var(--chart-4)',
              title: 'Siri et bouton Action',
              subtitle: '« 8 € café »',
            },
          ].map((row) => (
            <li key={row.title}>
              <ItemRow
                variant="card"
                leading={
                  <IconDisc color={row.color} tone="tint">
                    {row.icon}
                  </IconDisc>
                }
                title={row.title}
                subtitle={row.subtitle}
                onClick={() => {}}
              />
            </li>
          ))}
        </ul>
      </section>
      <Cards />
      <Reach />
    </Page>
  ),
}

/** The sheet « Apple Pay » opens in B. */
export const B_FeuilleApplePay: Story = {
  name: 'B · Feuille Apple Pay',
  render: () => (
    <div className="bg-background/60 flex min-h-screen flex-col justify-end">
      <div className="bg-background rounded-t-[1.4rem] px-4 pt-2 pb-8 shadow-xl">
        <div className="bg-muted-foreground/30 mx-auto mb-3 h-1.5 w-10 rounded-full" />
        <h2 className="pb-4 text-center text-lg font-bold">Apple Pay</h2>
        <ol className="space-y-2.5">
          {[
            [<Ios>Automatisation</Ios>, ' › ', <Ios>+</Ios>, ' › ', <Ios>Transaction</Ios>],
            ['Vos cartes, puis ', <Ios>Exécuter immédiatement</Ios>],
            [<Ios>Texte</Ios>, ' : Montant, Marchand, Carte, une par ligne'],
            [<Ios>Exécuter le raccourci</Ios>, ' › ', <Ios>Capi</Ios>, ' avec ce texte'],
          ].map((parts, i) => (
            <li
              key={i}
              className="glass-card rounded-card flex items-center gap-3 p-3"
            >
              <span className="bg-primary/15 text-primary grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold">
                {i + 1}
              </span>
              <p className="text-sm leading-relaxed">{parts}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  ),
}

/* ---------------------------------------------------------------- C ---- */

/** A drawn iPhone screen of the Shortcuts app, one per step. */
function Screen({
  caption,
  children,
}: {
  caption: string
  children: ReactNode
}) {
  return (
    <figure className="w-[11.5rem] shrink-0 snap-start space-y-2">
      <div className="bg-card h-64 space-y-2 overflow-hidden rounded-[1.6rem] border-4 border-[color-mix(in_oklch,var(--foreground)_12%,transparent)] p-3 shadow-sm">
        {children}
      </div>
      <figcaption className="px-1 text-sm font-semibold">{caption}</figcaption>
    </figure>
  )
}

const Bar = ({ text, on }: { text: string; on?: boolean }) => (
  <div
    className={
      on
        ? 'bg-primary text-primary-foreground rounded-lg px-2 py-1.5 text-[11px] font-semibold'
        : 'bg-muted rounded-lg px-2 py-1.5 text-[11px]'
    }
  >
    {text}
  </div>
)

export const C_Ecrans: Story = {
  name: 'C · Écrans',
  render: () => (
    <Page>
      <Button iconStart={<DownloadIcon />} className="w-full">
        Installer le raccourci « Capi »
      </Button>
      <section>
        <Title>Apple Pay</Title>
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
          <Screen caption="1 · Transaction">
            <Bar text="Automatisation" />
            <Bar text="Heure" />
            <Bar text="Transaction" on />
            <Bar text="NFC" />
          </Screen>
          <Screen caption="2 · Vos cartes">
            <Bar text="✓ Visa Premier" on />
            <Bar text="✓ Mastercard Jeune" on />
            <Bar text="Exécuter immédiatement" on />
          </Screen>
          <Screen caption="3 · Texte">
            <Bar text="Montant" on />
            <Bar text="Marchand" on />
            <Bar text="Carte" on />
          </Screen>
          <Screen caption="4 · Capi">
            <Bar text="Exécuter le raccourci" />
            <Bar text="Capi" on />
          </Screen>
        </div>
      </section>
      <section>
        <Title>Siri</Title>
        <div className="glass-card rounded-card flex items-center gap-3 p-4">
          <IconDisc color="var(--chart-4)" tone="tint">
            <MicIcon />
          </IconDisc>
          <p className="text-sm">
            « Dis Siri, Capi » puis <Ios>8 € café</Ios>
          </p>
        </div>
      </section>
      <Cards />
      <Reach />
    </Page>
  ),
}
