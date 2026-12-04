/**
 * Prototypes for #561 (a contact linked to a Capi user): three directions
 * for the owner to choose from. Deleted by the PR that builds the chosen one.
 * Synthetic people only: « Alex » is the one who records, « Sam » the friend.
 */
import {
  Badge,
  Button,
  Card,
  CardContent,
  ItemList,
  ItemListGroup,
  ItemListRow,
  cn,
} from '@capi/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  ArrowLeftIcon,
  CheckCheckIcon,
  CheckIcon,
  ClockIcon,
  Link2Icon,
  MailIcon,
  MenuIcon,
  MessageCircleIcon,
  PizzaIcon,
  PlusIcon,
  TrainFrontIcon,
  UserIcon,
  XIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'

const meta: Meta = {
  title: 'Prototypes/#561 Contact relié',
  parameters: { layout: 'fullscreen' },
}
export default meta
type Story = StoryObj

const GREEN = 'text-emerald-700 dark:text-emerald-400'
const ORANGE = 'text-orange-700 dark:text-orange-400'

function Avatar({
  name,
  linked = false,
  color = 'bg-chart-2',
  size = 'md',
}: {
  name: string
  linked?: boolean
  color?: string
  size?: 'md' | 'lg'
}) {
  return (
    <span className="relative inline-flex shrink-0">
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-full font-semibold text-white',
          size === 'lg' ? 'size-12 text-sm' : 'size-8 text-xs',
          color,
        )}
      >
        {name.slice(0, 2).toUpperCase()}
      </span>
      {linked && (
        <span className="bg-primary text-primary-foreground ring-background absolute -right-1 -bottom-1 grid size-[18px] place-items-center rounded-full ring-2">
          <Link2Icon className="size-[11px]" />
        </span>
      )}
    </span>
  )
}

function Phone({
  caption,
  page,
  title,
  children,
  sheet,
  height = 720,
}: {
  caption: string
  page: string
  title: string
  children: ReactNode
  sheet?: ReactNode
  height?: number
}) {
  return (
    <figure className="space-y-1.5">
      <figcaption className="text-muted-foreground px-1 text-xs">
        {caption}
      </figcaption>
      <div
        data-glass-frame
        style={{ height }}
        className="bg-background text-foreground relative w-[390px] overflow-hidden rounded-[1.6rem] shadow-[0_0_0_1px_rgb(0_0_0/8%)]"
      >
        <div className="glass-chrome relative z-20 flex h-12 items-center gap-2 px-2">
          <span className="grid size-11 place-items-center">
            <MenuIcon className="size-[1.1rem]" />
          </span>
          <span className="text-primary text-xl font-extrabold tracking-tight">
            Capi
          </span>
          <span className="text-glass-muted-foreground text-sm">{page}</span>
        </div>
        <div className="space-y-4 p-3">
          <div className="flex items-center gap-2">
            <ArrowLeftIcon className="text-muted-foreground size-[1rem]" />
            <h1 className="text-xl font-bold">{title}</h1>
          </div>
          {children}
        </div>
        {sheet && (
          <>
            <div className="glass-overlay absolute inset-0 z-30" />
            <div className="glass-panel rounded-t-sheet absolute inset-x-0 bottom-0 z-40 space-y-3 p-4 pb-6">
              <div className="bg-foreground/20 mx-auto h-1 w-10 rounded-full" />
              {sheet}
            </div>
          </>
        )}
      </div>
    </figure>
  )
}

function Board({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background flex min-h-svh flex-wrap items-start gap-6 p-6">
      {children}
    </div>
  )
}

function Tiles({ owed, owe }: { owed: string; owe: string }) {
  return (
    <Card size="sm">
      <CardContent className="grid grid-cols-2 gap-2">
        <div>
          <p className="text-muted-foreground text-xs">On me doit</p>
          <p className={cn('text-xl font-bold tabular-nums', GREEN)}>{owed}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Je dois</p>
          <p className={cn('text-xl font-bold tabular-nums', ORANGE)}>{owe}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <span className="bg-muted text-foreground grid size-8 place-items-center rounded-full [&>svg]:size-4">
      {children}
    </span>
  )
}

/** The two-sided state of an item, as the one who recorded it sees it. */
function State({ kind }: { kind: 'waiting' | 'ok' | 'disputed' }) {
  if (kind === 'ok')
    return (
      <span className={cn('inline-flex items-center gap-1 text-xs', GREEN)}>
        <CheckCheckIcon className="size-3.5" /> vu
      </span>
    )
  if (kind === 'disputed')
    return (
      <span className={cn('inline-flex items-center gap-1 text-xs', ORANGE)}>
        <MessageCircleIcon className="size-3.5" /> contesté
      </span>
    )
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
      <ClockIcon className="size-3.5" /> envoyé
    </span>
  )
}

/* ------------------------------------------------------------------------ */
/* Linking, the same in every direction                                      */
/* ------------------------------------------------------------------------ */

export const Relier: Story = {
  name: '0 · Relier (commun)',
  render: () => (
    <Board>
      <Phone
        caption="1 · Alex, page de Sam › « Relier »"
        page="Dépenses partagées"
        title="Sam"
        sheet={
          <>
            <div className="flex items-center gap-3">
              <Avatar name="Sam" />
              <Link2Icon className="text-muted-foreground size-4" />
              <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-full">
                <UserIcon className="size-4" />
              </span>
            </div>
            <h3 className="text-base font-semibold">Sam a Capi ?</h3>
            <div className="glass-field-filled rounded-control flex h-11 items-center gap-2 px-3 text-sm">
              <MailIcon className="text-muted-foreground size-4" />
              sam@exemple.fr
            </div>
            <Button fullWidth iconStart={<Link2Icon />}>
              Relier
            </Button>
          </>
        }
      >
        <Tiles owed="42,50 €" owe="0 €" />
        <Card size="sm">
          <CardContent>
            <ItemList>
              <ItemListGroup title="À rembourser">
                <ItemListRow
                  icon={<Icon><PizzaIcon /></Icon>}
                  title="Pizzas"
                  subtitle="28 nov."
                  value="18 €"
                />
              </ItemListGroup>
            </ItemList>
          </CardContent>
        </Card>
      </Phone>

      <Phone
        caption="2 · Sam reçoit la demande"
        page="Dépenses partagées"
        title="Dépenses partagées"
      >
        <Card size="sm" className="ring-primary/40 ring-2">
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              <Avatar name="Alex" color="bg-chart-4" size="lg" linked />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Alex</p>
                <p className="text-muted-foreground text-sm">veut vous relier</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" outline iconStart={<XIcon />}>
                Non
              </Button>
              <Button iconStart={<CheckIcon />}>Accepter</Button>
            </div>
          </CardContent>
        </Card>
        <Tiles owed="0 €" owe="12 €" />
      </Phone>

      <Phone
        caption="3 · Sam choisit son contact pour Alex"
        page="Dépenses partagées"
        title="Dépenses partagées"
        sheet={
          <>
            <h3 className="text-base font-semibold">Alex, c’est qui ?</h3>
            <div className="divide-border rounded-control divide-y border">
              {[
                { name: 'Alex Martin', hint: 'proposé', on: true },
                { name: 'Léa', hint: '', on: false },
                { name: 'Nouveau contact « Alex »', hint: '', on: false },
              ].map((row) => (
                <div
                  key={row.name}
                  className="flex min-h-12 items-center gap-3 px-3"
                >
                  {row.name.startsWith('Nouveau') ? (
                    <Icon>
                      <PlusIcon />
                    </Icon>
                  ) : (
                    <Avatar name={row.name} color="bg-chart-4" />
                  )}
                  <span className="flex-1 text-sm">{row.name}</span>
                  {row.on && <CheckIcon className="text-primary size-4" />}
                </div>
              ))}
            </div>
            <Button fullWidth iconStart={<Link2Icon />}>
              Relier
            </Button>
          </>
        }
      >
        <Tiles owed="0 €" owe="12 €" />
      </Phone>
    </Board>
  ),
}

/* ------------------------------------------------------------------------ */
/* A · Dans la liste                                                         */
/* ------------------------------------------------------------------------ */

export const DansLaListe: Story = {
  name: 'A · Dans la liste',
  render: () => (
    <Board>
      <Phone
        caption="Sam : ce qu’Alex note arrive dans « Je dois »"
        page="Dépenses partagées"
        title="Alex"
      >
        <div className="flex items-center gap-3 px-1">
          <Avatar name="Alex" color="bg-chart-4" size="lg" linked />
          <span className="text-muted-foreground text-sm">Relié</span>
        </div>
        <Tiles owed="0 €" owe="42,50 €" />
        <Card size="sm">
          <CardContent>
            <ItemList>
              <ItemListGroup title="Vous lui devez" total="42,50 €">
                <ItemListRow
                  icon={<Icon><PizzaIcon /></Icon>}
                  title={
                    <span className="flex items-center gap-2">
                      Pizzas <Badge>Nouveau</Badge>
                    </span>
                  }
                  subtitle="28 nov. · Alex"
                  value="18 €"
                />
                <ItemListRow
                  icon={<Icon><TrainFrontIcon /></Icon>}
                  title="Train"
                  subtitle="20 nov. · Alex"
                  value="24,50 €"
                />
              </ItemListGroup>
            </ItemList>
          </CardContent>
        </Card>
      </Phone>
      <Phone
        caption="Sam ouvre la ligne : d’accord ou contester"
        page="Dépenses partagées"
        title="Alex"
        sheet={
          <>
            <div className="flex items-center gap-3">
              <Icon>
                <PizzaIcon />
              </Icon>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Pizzas</p>
                <p className="text-muted-foreground text-sm">
                  28 nov. · noté par Alex
                </p>
              </div>
              <span className={cn('text-xl font-bold', ORANGE)}>18 €</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                outline
                iconStart={<MessageCircleIcon />}
              >
                Contester
              </Button>
              <Button iconStart={<CheckIcon />}>D’accord</Button>
            </div>
            <Button variant="secondary" ghost fullWidth>
              Je rembourse…
            </Button>
          </>
        }
      >
        <Tiles owed="0 €" owe="42,50 €" />
      </Phone>
      <Phone
        caption="Alex voit où en est chaque ligne"
        page="Dépenses partagées"
        title="Sam"
      >
        <Tiles owed="42,50 €" owe="0 €" />
        <Card size="sm">
          <CardContent>
            <ItemList>
              <ItemListGroup title="Il vous doit" total="42,50 €">
                <ItemListRow
                  icon={<Icon><PizzaIcon /></Icon>}
                  title="Pizzas"
                  subtitle={<State kind="waiting" />}
                  value="18 €"
                />
                <ItemListRow
                  icon={<Icon><TrainFrontIcon /></Icon>}
                  title="Train"
                  subtitle={<State kind="ok" />}
                  value="24,50 €"
                />
              </ItemListGroup>
            </ItemList>
          </CardContent>
        </Card>
      </Phone>
    </Board>
  ),
}

/* ------------------------------------------------------------------------ */
/* B · À confirmer d'abord                                                   */
/* ------------------------------------------------------------------------ */

function ConfirmRow({
  icon,
  title,
  date,
  amount,
}: {
  icon: ReactNode
  title: string
  date: string
  amount: string
}) {
  return (
    <div className="flex min-h-12 items-center gap-2">
      <Icon>{icon}</Icon>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-muted-foreground text-xs">{date}</p>
      </div>
      <span className="text-sm font-semibold tabular-nums">{amount}</span>
      <Button
        size="sm"
        variant="secondary"
        outline
        iconOnly
        aria-label="Contester"
        iconStart={<MessageCircleIcon />}
      />
      <Button size="sm" iconOnly aria-label="D’accord" iconStart={<CheckIcon />} />
    </div>
  )
}

export const AConfirmer: Story = {
  name: 'B · À confirmer d’abord',
  render: () => (
    <Board>
      <Phone
        caption="Sam : rien ne compte avant son ✓"
        page="Dépenses partagées"
        title="Dépenses partagées"
      >
        <Card size="sm" className="ring-primary/40 ring-2">
          <CardContent className="space-y-1">
            <div className="flex items-center gap-2 pb-1">
              <Avatar name="Alex" color="bg-chart-4" linked />
              <p className="flex-1 font-semibold">À confirmer</p>
              <Button size="sm" ghost variant="primary">
                Tout ✓
              </Button>
            </div>
            <ConfirmRow
              icon={<PizzaIcon />}
              title="Pizzas"
              date="28 nov."
              amount="18 €"
            />
            <ConfirmRow
              icon={<TrainFrontIcon />}
              title="Train"
              date="20 nov."
              amount="24,50 €"
            />
          </CardContent>
        </Card>
        <Tiles owed="0 €" owe="12 €" />
        <Card size="sm">
          <CardContent>
            <ItemList>
              <ItemListGroup title="Je dois">
                <ItemListRow
                  icon={<Avatar name="Léa" color="bg-chart-6" />}
                  iconClassName="bg-transparent"
                  title="Léa"
                  subtitle="il y a 5 jours"
                  value="12 €"
                />
              </ItemListGroup>
            </ItemList>
          </CardContent>
        </Card>
      </Phone>
      <Phone
        caption="Sam conteste : un mot pour Alex"
        page="Dépenses partagées"
        title="Dépenses partagées"
        sheet={
          <>
            <div className="flex items-center gap-3">
              <Icon>
                <TrainFrontIcon />
              </Icon>
              <p className="flex-1 font-semibold">Billets de train</p>
              <span className="font-bold">24,50 €</span>
            </div>
            <div className="glass-field-filled rounded-control min-h-20 p-3 text-sm">
              J’ai payé mon billet moi-même
            </div>
            <Button fullWidth iconStart={<MessageCircleIcon />}>
              Envoyer à Alex
            </Button>
          </>
        }
      >
        <Tiles owed="0 €" owe="12 €" />
      </Phone>
      <Phone
        caption="Alex : chaque ligne dit sa réponse"
        page="Dépenses partagées"
        title="Sam"
      >
        <Tiles owed="18 €" owe="0 €" />
        <Card size="sm">
          <CardContent>
            <ItemList>
              <ItemListGroup title="Il vous doit" total="18 €">
                <ItemListRow
                  icon={<Icon><PizzaIcon /></Icon>}
                  title="Pizzas"
                  subtitle={<State kind="ok" />}
                  value="18 €"
                />
              </ItemListGroup>
              <ItemListGroup title="En attente de Sam">
                <ItemListRow
                  icon={<Icon><TrainFrontIcon /></Icon>}
                  title="Train"
                  subtitle={
                    <span className="space-y-0.5">
                      <State kind="disputed" />
                      <span className="text-muted-foreground block text-xs italic">
                        « Déjà payé »
                      </span>
                    </span>
                  }
                  value={<span className="text-muted-foreground">24,50 €</span>}
                />
              </ItemListGroup>
            </ItemList>
          </CardContent>
        </Card>
      </Phone>
    </Board>
  ),
}

/* ------------------------------------------------------------------------ */
/* C · Fil partagé                                                           */
/* ------------------------------------------------------------------------ */

function Bubble({
  mine,
  icon,
  title,
  amount,
  date,
  tone,
  children,
}: {
  mine: boolean
  icon: ReactNode
  title: string
  amount: string
  date: string
  tone: string
  children?: ReactNode
}) {
  return (
    <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'w-[78%] space-y-1 rounded-2xl p-3',
          mine
            ? 'bg-primary/12 rounded-br-md'
            : 'bg-muted rounded-bl-md',
        )}
      >
        <div className="flex items-center gap-2">
          <Icon>{icon}</Icon>
          <span className="flex-1 text-sm font-medium">{title}</span>
          <span className={cn('font-bold tabular-nums', tone)}>{amount}</span>
        </div>
        <div className="text-muted-foreground flex items-center justify-between text-xs">
          <span>{date}</span>
          {children}
        </div>
      </div>
    </div>
  )
}

export const Fil: Story = {
  name: 'C · Fil partagé',
  render: () => (
    <Board>
      <Phone
        caption="Sam : une conversation avec Alex"
        page="Dépenses partagées"
        title="Alex"
        height={760}
      >
        <div className="flex items-center justify-center gap-2">
          <Avatar name="Alex" color="bg-chart-4" linked />
          <span className={cn('text-lg font-bold', ORANGE)}>
            Je dois 22,50 €
          </span>
        </div>
        <div className="space-y-2">
          <Bubble
            mine={false}
            icon={<TrainFrontIcon />}
            title="Train"
            amount="24,50 €"
            date="20 nov. · Alex"
            tone={ORANGE}
          >
            <CheckCheckIcon className={cn('size-4', GREEN)} />
          </Bubble>
          <Bubble
            mine
            icon={<CheckIcon />}
            title="Remboursé"
            amount="−20 €"
            date="24 nov. · vous"
            tone={GREEN}
          >
            <CheckCheckIcon className={cn('size-4', GREEN)} />
          </Bubble>
          <Bubble
            mine={false}
            icon={<PizzaIcon />}
            title="Pizzas"
            amount="18 €"
            date="28 nov. · Alex"
            tone={ORANGE}
          />
          <div className="flex justify-start gap-2 pl-3">
            <Button size="sm" variant="secondary" outline>
              Contester
            </Button>
            <Button size="sm" iconStart={<CheckIcon />}>
              D’accord
            </Button>
          </div>
        </div>
        <div className="glass-bar absolute inset-x-3 bottom-3 grid grid-cols-2 gap-1 rounded-full p-[4px]">
          <Button pill variant="secondary" ghost iconStart={<PlusIcon />}>
            Dépense
          </Button>
          <Button pill iconStart={<CheckIcon />}>
            Rembourser
          </Button>
        </div>
      </Phone>
      <Phone
        caption="Contester = répondre dans le fil"
        page="Dépenses partagées"
        title="Alex"
        height={760}
      >
        <div className="flex items-center justify-center gap-2">
          <Avatar name="Alex" color="bg-chart-4" linked />
          <span className={cn('text-lg font-bold', ORANGE)}>
            Je dois 18 €
          </span>
        </div>
        <div className="space-y-2">
          <Bubble
            mine={false}
            icon={<TrainFrontIcon />}
            title="Train"
            amount="24,50 €"
            date="20 nov. · Alex"
            tone="text-muted-foreground line-through"
          >
            <MessageCircleIcon className={cn('size-4', ORANGE)} />
          </Bubble>
          <div className="flex justify-end">
            <p className="bg-primary text-primary-foreground max-w-[70%] rounded-2xl rounded-br-md px-3 py-2 text-sm">
              J’ai payé mon billet moi-même
            </p>
          </div>
          <div className="flex justify-start">
            <p className="bg-muted max-w-[70%] rounded-2xl rounded-bl-md px-3 py-2 text-sm">
              Ah oui, je l’enlève 👍
            </p>
          </div>
          <Bubble
            mine={false}
            icon={<PizzaIcon />}
            title="Pizzas"
            amount="18 €"
            date="28 nov. · Alex"
            tone={ORANGE}
          >
            <CheckCheckIcon className={cn('size-4', GREEN)} />
          </Bubble>
        </div>
        <div className="glass-bar absolute inset-x-3 bottom-3 grid grid-cols-2 gap-1 rounded-full p-[4px]">
          <Button pill variant="secondary" ghost iconStart={<PlusIcon />}>
            Dépense
          </Button>
          <Button pill iconStart={<CheckIcon />}>
            Rembourser
          </Button>
        </div>
      </Phone>
    </Board>
  ),
}
