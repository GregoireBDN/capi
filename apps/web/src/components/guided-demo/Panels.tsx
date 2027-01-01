import type { DemoPanel } from '@capi/shared/guided-demo'
import {
  DEMO_BAKERY,
  DEMO_CATEGORIES,
  DEMO_CHOICES,
  DEMO_FRIENDS,
  DEMO_SHARED,
  DEMO_STATEMENT,
} from '@capi/shared/guided-demo-figures'
import { initials } from '@capi/shared/initials'
import { formatWholeEuros } from '@capi/shared/money'
import { IconDisc } from '@capi/ui'
import { categoryIconComponent } from '@capi/ui/components/category-icon'
import { cn } from '@capi/ui/lib/utils'
import { CheckIcon, FileTextIcon, UsersIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card, Figure, Line, Spot, inColor, keyLook } from './parts'
import { useStage } from './use-stage'
import { AskCapi } from './Talk'

const CONTENTS: Record<DemoPanel, () => ReactNode> = {
  files: Files,
  ask: AskCapi,
  category: Categories,
  share: Share,
}

/** The half panel over the page: it rises on a phone, a window elsewhere. */
export function Panel() {
  const { device, scene } = useStage()
  const Content = scene.panel && CONTENTS[scene.panel]
  const tall = scene.panel === 'ask'
  return (
    <>
      <div
        className={cn(
          'absolute inset-0 z-7 bg-[#1a2032]/40 opacity-0 transition-opacity duration-300',
          scene.open && 'opacity-100',
        )}
      />
      {/* Put in its place by the layout, never by a transform: the pointer
          goes where things are laid out (`middleOf`). */}
      <div
        className={cn(
          'absolute inset-0 z-8 flex justify-center',
          device === 'phone' ? 'items-end' : 'items-center',
        )}
      >
        <div
          className={cn(
            'relative bg-(--panel) [--card:var(--panel-card)]',
            'transition-[transform,opacity] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0',
            device === 'phone'
              ? cn(
                  'w-full rounded-t-[30px] px-[18px] pt-[28px] pb-[18px]',
                  tall && 'h-[90%]',
                  !scene.open && 'translate-y-[104%]',
                )
              : cn(
                  'w-[560px] rounded-[28px] p-[24px]',
                  tall && 'h-[92%] max-h-[620px] w-[808px]',
                  !scene.open && 'translate-y-[6%] scale-[0.96] opacity-0',
                ),
          )}
        >
          {device === 'phone' && (
            <span className="bg-muted-foreground/45 absolute top-[10px] left-1/2 -ml-[20px] h-[5px] w-[40px] rounded-full" />
          )}
          {Content && <Content />}
        </div>
      </div>
    </>
  )
}

const Title = ({ children }: { children: ReactNode }) => (
  <p className="mb-[14px] text-center text-[19px] font-semibold">{children}</p>
)

/** A phone's own files, the statement first. */
function Files() {
  const disc = (
    <IconDisc color="var(--chart-1)" tone="tint" size="lg">
      <FileTextIcon />
    </IconDisc>
  )
  return (
    <>
      <Title>Tes fichiers</Title>
      <Card>
        <Spot name="file">
          <Line disc={disc} label={DEMO_STATEMENT.file} />
        </Spot>
        <div className="opacity-45">
          <Line disc={disc} label={DEMO_STATEMENT.other} />
        </div>
      </Card>
    </>
  )
}

/** The baker's category, one of six. */
function Categories() {
  const { device, scene } = useStage()
  return (
    <>
      <Title>{DEMO_BAKERY}</Title>
      <div
        className={cn(
          'grid gap-[10px]',
          device === 'phone' ? 'grid-cols-2' : 'grid-cols-3',
        )}
      >
        {DEMO_CHOICES.map((key, at) => {
          const { name, color, icon } = DEMO_CATEGORIES[key]
          const Icon = categoryIconComponent(icon)
          const look = cn(
            'card-surface flex min-h-[56px] items-center gap-[11px] rounded-[19px] px-[14px] text-[17px] transition duration-200 [&_svg]:text-(--c)',
            at === 0 &&
              scene.picked &&
              'bg-(--c) text-white [&_svg]:text-white',
          )
          const inside = (
            <>
              <Icon className="size-[22px]" />
              {name}
            </>
          )
          return at === 0 ? (
            <Spot key={key} name="pick" className={look} style={inColor(color)}>
              {inside}
            </Spot>
          ) : (
            <div key={key} className={look} style={inColor(color)}>
              {inside}
            </div>
          )
        })}
      </div>
    </>
  )
}

/** A part that unfolds once it has something to say. */
const Fold = ({ open, children }: { open: boolean; children: ReactNode }) => (
  <div
    className={cn(
      'grid transition-[grid-template-rows] duration-400 ease-out motion-reduce:transition-none',
      open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
    )}
  >
    <div className="overflow-hidden">{children}</div>
  </div>
)

/** An expense paid for someone too: who, and each one's half. */
function Share() {
  const { scene } = useStage()
  const { label, cents, partCents } = DEMO_SHARED
  const half =
    'grid h-[44px] flex-1 place-items-center rounded-[13px] text-[16px] font-semibold'
  return (
    <>
      <Title>{label}</Title>
      <Figure className="mb-[18px] text-center text-[50px] [@container(height<500px)]:hidden">
        {formatWholeEuros(-cents)}
      </Figure>
      <Card className="mb-[16px]">
        <Line
          disc={
            <IconDisc color="var(--chart-7)" tone="tint" size="lg">
              <UsersIcon />
            </IconDisc>
          }
          label="J’ai payé pour quelqu’un"
          end={
            <Spot
              name="for-someone"
              className={cn(
                'bg-muted h-[28px] w-[48px] rounded-full p-[3px] transition-colors duration-200',
                scene.forSomeone && 'bg-primary',
              )}
            >
              <span
                className={cn(
                  'block size-[22px] rounded-full bg-white shadow transition-transform duration-200',
                  scene.forSomeone && 'translate-x-[20px]',
                )}
              />
            </Spot>
          }
        />
        <Fold open={scene.forSomeone}>
          <div className="flex justify-center gap-[12px] pt-[6px] pb-[12px]">
            {DEMO_FRIENDS.map((name, at) => {
              const look = cn(
                'flex w-[88px] flex-col items-center gap-[6px] rounded-[20px] py-[10px] text-[16px] transition-colors duration-200',
                at === 0 && scene.friend && 'bg-primary/15',
              )
              const face = (
                <>
                  <IconDisc color="var(--primary)" size="lg">
                    {initials(name)}
                  </IconDisc>
                  {name}
                </>
              )
              return at === 0 ? (
                <Spot key={name} name="friend" className={look}>
                  {face}
                </Spot>
              ) : (
                <div key={name} className={look}>
                  {face}
                </div>
              )
            })}
          </div>
        </Fold>
        <Fold open={scene.friend}>
          <div className="flex gap-[4px] px-[14px] pb-[12px]">
            <span className={cn(half, 'bg-primary text-primary-foreground')}>
              Toi {formatWholeEuros(partCents)}
            </span>
            <span className={cn(half, 'bg-primary/25')}>
              {DEMO_FRIENDS[0]} {formatWholeEuros(partCents)}
            </span>
          </div>
        </Fold>
      </Card>
      <Spot name="save" className={keyLook}>
        <CheckIcon />
        Enregistrer
      </Spot>
    </>
  )
}
