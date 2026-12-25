import { useSyncExternalStore } from 'react'
import { forecastThreshold, keepForecastThreshold } from '#/lib/device'

/**
 * What the forecast is asked for, shared by the page and its « Réglages »
 * panel: the accounts and the day-to-day estimate last until the app closes
 * (like on the web page), the threshold is kept on the phone.
 */
export interface ForecastSettings {
  /** The accounts chosen; undefined lets the API pick the checking accounts. */
  accountIds: string[] | undefined
  includeVariable: boolean
  thresholdCents: number
}

let chosen: Pick<ForecastSettings, 'accountIds' | 'includeVariable'> = {
  accountIds: undefined,
  includeVariable: true,
}
let shown: ForecastSettings | undefined
const listeners = new Set<() => void>()

function snapshot(): ForecastSettings {
  const thresholdCents = forecastThreshold()
  // The same object until something changes: React compares it.
  if (
    shown?.thresholdCents !== thresholdCents ||
    shown.accountIds !== chosen.accountIds ||
    shown.includeVariable !== chosen.includeVariable
  )
    shown = { ...chosen, thresholdCents }
  return shown
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function setForecast(change: Partial<ForecastSettings>) {
  const { thresholdCents, ...rest } = change
  if (thresholdCents !== undefined) keepForecastThreshold(thresholdCents)
  chosen = { ...chosen, ...rest }
  for (const listener of listeners) listener()
}

export const useForecastSettings = () =>
  useSyncExternalStore(subscribe, snapshot, snapshot)

/**
 * The chosen accounts still there (another account may have signed in
 * since); none left is the API's own choice again.
 */
export function chosenAccounts(
  accountIds: readonly string[] | undefined,
  known: readonly { id: string }[] | undefined,
): string[] | undefined {
  if (!accountIds || !known) return undefined
  const kept = accountIds.filter((id) => known.some((a) => a.id === id))
  return kept.length > 0 ? kept : undefined
}
