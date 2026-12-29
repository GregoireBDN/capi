import {
  GUIDE_PLACES,
  guideDetour,
  guideInk,
  guidePlaceWord,
} from '@capi/shared/bank-guides'
import type { BankGuide, GuidePlace } from '@capi/shared/bank-guides'
import type { CSSProperties } from 'react'

/*
 * The devices are drawn in white on the band, whatever the theme: a white
 * bar with the bank's name, a few grey lines, a button in its accent.
 */
const DEVICE =
  'flex flex-col overflow-hidden border-[4px] border-[#1d1d1b] bg-white text-[#1d1d1b]'

function Lines() {
  return (
    <span className="flex flex-1 flex-col gap-[6px] p-[8px]">
      <span className="h-[5px] w-3/4 shrink-0 rounded-full bg-[#1d1d1b]/12" />
      <span className="h-[5px] w-full shrink-0 rounded-full bg-[#1d1d1b]/12" />
      <span className="mt-[1px] h-[10px] w-1/2 shrink-0 rounded-full bg-(--art-accent)" />
    </span>
  )
}

function Computer({ name }: { name: string }) {
  return (
    <span className="flex flex-col items-center">
      <span className={`${DEVICE} h-[78px] w-[118px] rounded-[8px]`}>
        <span className="flex h-[17px] shrink-0 items-center px-[7px] text-[8px] font-bold">
          {name}
        </span>
        <Lines />
      </span>
      <span className="h-[7px] w-[138px] rounded-b-[8px] bg-[#9aa1b2]" />
    </span>
  )
}

function Phone() {
  return (
    <span className={`${DEVICE} h-[96px] w-[58px] rounded-[13px]`}>
      <span className="mx-auto mt-[4px] mb-[16px] h-[4px] w-[18px] shrink-0 rounded-full bg-[#1d1d1b]/40" />
      <Lines />
    </span>
  )
}

/**
 * « Où ? »: its site or its app, asked first for every bank; the steps that
 * follow are that place's alone. Two bands in the bank's colour, a small
 * computer and a small phone standing in them: there will only ever be two
 * (the owner's choice, 2026-12-29). A place without steps says which one it
 * goes through.
 */
export function BankGuidePlaces({
  guide,
  onPick,
}: {
  guide: BankGuide
  onPick: (place: GuidePlace) => void
}) {
  const inks = {
    '--art': guide.color,
    '--art-ink': guideInk(guide.color),
    '--art-accent': guide.accent,
  } as CSSProperties
  return (
    <ul className="space-y-3" style={inks}>
      {GUIDE_PLACES.map((place) => {
        const detour = guideDetour(guide, place)
        return (
          <li key={place}>
            <button
              type="button"
              onClick={() => onPick(place)}
              className="rounded-card focus-visible:ring-ring/50 flex h-[104px] w-full items-center justify-between overflow-hidden bg-(--art) pr-[14px] pl-[20px] text-left text-(--art-ink) transition-transform outline-none focus-visible:ring-3 active:scale-[0.98] motion-reduce:transition-none dark:bg-[color-mix(in_oklab,var(--art)_82%,white)]"
            >
              <span className="flex min-w-0 flex-col gap-[3px]">
                <span className="text-[17px] leading-tight font-semibold">
                  {guidePlaceWord(place)}
                </span>
                {detour && (
                  <span className="text-[13px] leading-tight opacity-80">
                    {detour}
                  </span>
                )}
              </span>
              <span
                aria-hidden
                className="flex w-[138px] shrink-0 justify-center self-start pt-[19px]"
              >
                {place === 'site' ? <Computer name={guide.name} /> : <Phone />}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
