import { formatWholeEuros } from '@capi/shared/money'
import type { DeckIcon, DeckPart } from '@capi/shared/welcome-deck'
import { IconDisc, SplitBar } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import {
  CarIcon,
  CheckIcon,
  DumbbellIcon,
  FileTextIcon,
  MusicIcon,
  PlaneIcon,
  ReceiptIcon,
  TvIcon,
  UserIcon,
  WalletIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const ICONS: Record<DeckIcon, LucideIcon> = {
  music: MusicIcon,
  sport: DumbbellIcon,
  tv: TvIcon,
  person: UserIcon,
  plane: PlaneIcon,
  car: CarIcon,
  receipt: ReceiptIcon,
  wallet: WalletIcon,
  file: FileTextIcon,
  check: CheckIcon,
}

function Part({ part }: { part: DeckPart }) {
  switch (part.kind) {
    case 'figure':
      return (
        <div>
          <p className="text-muted-foreground text-[15px]">{part.label}</p>
          <p className="font-figure mb-1 text-[56px] leading-none">
            {formatWholeEuros(part.cents)}
          </p>
        </div>
      )
    case 'row': {
      const Icon = ICONS[part.icon]
      return (
        <div className="bg-card flex items-center gap-2.5 rounded-[16px] px-3 py-1.5 text-[15.5px] font-semibold max-[359px]:text-[14px]">
          <IconDisc color="var(--primary)" tone="tint" size="sm">
            <Icon />
          </IconDisc>
          <span className="min-w-0 flex-1 truncate">{part.label}</span>
          {part.cents !== undefined && (
            <span className="tabular-nums">{formatWholeEuros(part.cents)}</span>
          )}
        </div>
      )
    }
    case 'bar':
      return (
        <SplitBar
          size="lg"
          parts={[
            { value: part.share, color: 'var(--primary)' },
            { value: 1 - part.share, color: 'var(--primary)', fill: 'pale' },
          ]}
        />
      )
    case 'curve':
      return (
        <svg
          viewBox="0 0 300 90"
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          className="stroke-primary w-full"
        >
          <path d="M4 80C50 74 60 50 100 54S160 64 190 36 250 30 296 8" />
        </svg>
      )
    case 'months':
      return (
        <>
          <p className="text-muted-foreground text-[15px]">{part.label}</p>
          <div className="flex h-[130px] items-end gap-[7px]">
            {part.shares.map((share, month) => (
              <span
                key={month}
                style={{ height: `${share * 100}%` }}
                className={cn(
                  'flex-1 rounded-[7px]',
                  share === 1 ? 'bg-primary' : 'bg-primary/35',
                )}
              />
            ))}
          </div>
        </>
      )
    case 'question':
      return (
        <p className="bg-primary text-primary-foreground self-end rounded-[20px] rounded-br-[6px] px-[15px] py-2.5 text-[17px] font-medium">
          {part.text}
        </p>
      )
    case 'answer':
      return (
        <p className="bg-card self-start rounded-[20px] rounded-bl-[6px] px-[15px] py-2.5 text-[17px] font-medium">
          {part.text}
        </p>
      )
  }
}

/** What a part of Capi gives, drawn with made-up figures. */
export function NeedPicture({ parts }: { parts: readonly DeckPart[] }) {
  return (
    <div aria-hidden className="contents">
      {parts.map((part, index) => (
        <div
          key={index}
          // A short screen has no room for a figure and three rows.
          className={cn(
            'contents',
            index > 2 &&
              part.kind === 'row' &&
              '[@media(max-height:760px)]:hidden',
          )}
        >
          <Part part={part} />
        </div>
      ))}
    </div>
  )
}
