/** « 1 personne », « 3 personnes ». */
export const persons = (n: number) => `${n}\u00a0personne${n > 1 ? 's' : ''}`

/** « aujourd’hui », « hier », « il y a 3 jours ». */
export function agoLabel(days: number): string {
  if (days <= 0) return 'aujourd’hui'
  return days === 1 ? 'hier' : `il y a\u00a0${days}\u00a0jours`
}
