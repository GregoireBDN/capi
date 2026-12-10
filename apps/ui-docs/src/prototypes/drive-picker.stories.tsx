import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  Button,
  Card,
  CardContent,
  NativeSelect,
  NativeSelectOption,
  cn,
} from '@capi/ui'
import { FileUpIcon, SmartphoneIcon } from 'lucide-react'

/**
 * #898 prototypes: where « Depuis Google Drive » sits on the import card.
 * Deleted by the PR that builds the owner's choice (#351).
 */
const meta: Meta = {
  title: 'Prototypes/#898 Google Drive',
  parameters: { layout: 'fullscreen' },
}
export default meta

/** Google Drive's mark, as Google's branding guide shows it. */
function DriveLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 87.3 78" className={className} aria-hidden>
      <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
      <path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z" fill="#00ac47" />
      <path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335" />
      <path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
      <path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
      <path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
    </svg>
  )
}

function AccountChip() {
  return (
    <NativeSelect
      aria-label="Compte"
      className="max-w-full [&>select]:rounded-full [&>select]:pl-4"
      defaultValue="a"
    >
      <NativeSelectOption value="a">Compte courant · CIC</NativeSelectOption>
    </NativeSelect>
  )
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-xl space-y-4 p-4">
      <h1 className="text-2xl font-semibold">Importer</h1>
      <Card>
        <CardContent className="space-y-4">{children}</CardContent>
      </Card>
    </div>
  )
}

const zone =
  'rounded-card flex flex-col items-center gap-3 border-2 border-dashed px-4 py-5 text-center'

function Round({
  children,
  tone = 'primary',
}: {
  children: React.ReactNode
  tone?: 'primary' | 'plain'
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-12 place-items-center rounded-full',
        tone === 'primary' ? 'bg-primary/10 text-primary' : 'bg-glass-fill',
      )}
    >
      {children}
    </span>
  )
}

/** A · the drop area as today, one Drive pill under it. */
export const A_BoutonDessous: StoryObj = {
  name: 'A · Bouton dessous',
  render: () => (
    <Page>
      <div className={zone}>
        <Round>
          <FileUpIcon className="size-6" />
        </Round>
        <span className="font-semibold">Ajouter des documents</span>
        <AccountChip />
      </div>
      <Button variant="secondary" size="xl" className="w-full rounded-full">
        <DriveLogo className="size-5" />
        Google Drive
      </Button>
    </Page>
  ),
}

/** B · two sources side by side in the drop area, the account under them. */
export const B_DeuxSources: StoryObj = {
  name: 'B · Deux sources',
  render: () => (
    <Page>
      <div className={zone}>
        <div className="grid w-full grid-cols-2 gap-3">
          <button
            type="button"
            className="flex flex-col items-center gap-2 rounded-2xl py-2"
          >
            <Round>
              <SmartphoneIcon className="size-6" />
            </Round>
            <span className="font-semibold">Téléphone</span>
          </button>
          <button
            type="button"
            className="flex flex-col items-center gap-2 rounded-2xl py-2"
          >
            <Round tone="plain">
              <DriveLogo className="size-6" />
            </Round>
            <span className="font-semibold">Drive</span>
          </button>
        </div>
        <AccountChip />
      </div>
    </Page>
  ),
}

/** C · a small Drive pill inside the drop area, beside the account. */
export const C_Pastille: StoryObj = {
  name: 'C · Pastille',
  render: () => (
    <Page>
      <div className={zone}>
        <Round>
          <FileUpIcon className="size-6" />
        </Round>
        <span className="font-semibold">Ajouter des documents</span>
        <div className="flex max-w-full flex-wrap items-center justify-center gap-2">
          <AccountChip />
          <Button
            variant="secondary"
            size="lg"
            iconOnly
            aria-label="Depuis Google Drive"
            className="size-11 rounded-full"
          >
            <DriveLogo className="size-5" />
          </Button>
        </div>
      </div>
    </Page>
  ),
}
