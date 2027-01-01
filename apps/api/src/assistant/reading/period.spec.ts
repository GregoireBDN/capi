import { describe, expect, it } from 'vitest'
import { readPeriod } from './period'

/** A Tuesday. */
const TODAY = '2026-12-29'
const days = (question: string, today = TODAY) => {
  const period = readPeriod(question, today)
  return period && `${period.from} ${period.to}`
}

describe('readPeriod', () => {
  it.each([
    ['aujourd’hui', '2026-12-29 2026-12-29'],
    ['le resto d’hier', '2026-12-28 2026-12-28'],
    ['avant-hier', '2026-12-27 2026-12-27'],
    ['mes dépenses de samedi', '2026-12-26 2026-12-26'],
    ['mardi', '2026-12-29 2026-12-29'],
    ['le 12 novembre', '2026-11-12 2026-11-12'],
    ['le vingt et un novembre', '2026-11-21 2026-11-21'],
    ['le premier novembre 2025', '2025-11-01 2025-11-01'],
    ['le mois de novembre', '2026-11-01 2026-11-30'],
    ['le 1er janvier 2025', '2025-01-01 2025-01-01'],
    ['le 30 décembre', '2025-12-30 2025-12-30'],
    ['le 12/11', '2026-11-12 2026-11-12'],
    ['le 12/11/2025', '2025-11-12 2025-11-12'],
    ['cette semaine', '2026-12-28 2027-01-03'],
    ['la semaine dernière', '2026-12-21 2026-12-27'],
    ['ce week-end', '2026-12-26 2026-12-27'],
    ['le week-end dernier', '2026-12-26 2026-12-27'],
    ['ce mois-ci', '2026-12-01 2026-12-31'],
    ['le mois dernier', '2026-11-01 2026-11-30'],
    ['en février', '2026-02-01 2026-02-28'],
    ['en février 2024', '2024-02-01 2024-02-29'],
    ['sur 6 mois', '2026-07-01 2026-12-29'],
    ['les trois derniers mois', '2026-10-01 2026-12-29'],
    ['depuis un an', '2026-01-01 2026-12-29'],
    ['depuis janvier', '2026-01-01 2026-12-29'],
    ['depuis le 15 novembre', '2026-11-15 2026-12-29'],
    ['ce trimestre', '2026-10-01 2026-12-31'],
    ['le trimestre dernier', '2026-07-01 2026-09-30'],
    ['cette année', '2026-01-01 2026-12-31'],
    // Read as since ever, it gave the total of every year.
    ['depuis le début du mois', '2026-12-01 2026-12-31'],
    ['depuis le début de l’année', '2026-01-01 2026-12-31'],
    ['depuis le début de la semaine', '2026-12-28 2027-01-03'],
    ['depuis le début', '2000-01-01 2026-12-29'],
    ['l’année dernière', '2025-01-01 2025-12-31'],
    ['l’an dernier', '2025-01-01 2025-12-31'],
    ['en 2025', '2025-01-01 2025-12-31'],
  ])('reads « %s »', (question, expected) => {
    expect(days(question)).toBe(expected)
  })

  it('takes the last month of that name, the year before in January', () => {
    expect(days('en novembre', '2027-01-05')).toBe('2026-11-01 2026-11-30')
    expect(days('en janvier', '2027-01-05')).toBe('2027-01-01 2027-01-31')
  })

  it('counts « le week-end dernier » from the weekend begun', () => {
    expect(days('ce week-end', '2026-12-26')).toBe('2026-12-26 2026-12-27')
    expect(days('le week-end dernier', '2026-12-26')).toBe(
      '2026-12-19 2026-12-20',
    )
  })

  it.each([
    'combien il me restera à la fin du mois',
    'je dépense combien par mois en courses',
    'quel est mon solde',
    'le 31/02',
  ])('reads none in « %s »', (question) => {
    expect(days(question)).toBeNull()
  })
})
