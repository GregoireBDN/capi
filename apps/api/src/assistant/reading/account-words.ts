import type { AccountType } from '#/database/schema'

/**
 * What people call an account of each type, in folded words: nobody says
 * « Titres-restaurant », everybody says « ma carte resto ». In order: the
 * precise ones first, « mon compte » last.
 */
export const ACCOUNT_WORDS: readonly (readonly [AccountType, RegExp])[] = [
  [
    'meal_voucher',
    /\b(?:(?:cartes?|tickets?|titres?|cheques?)(?: de)? (?:restos?|restaus?|restaurants?|repas|cantine|dejeuner)|swile|edenred|sodexo|pluxee|bimpli|apetiz|up dejeuner|tr)\b/,
  ],
  ['gift_card', /\b(?:cartes?|cheques?|bons?) cadeaux?\b/],
  ['employee_savings', /\b(?:pee|percol?|epargne salariale|interessement)\b/],
  ['life_insurance', /\bassurances? vie\b/],
  ['securities', /\b(?:comptes? titres?|cto)\b/],
  ['brokerage', /\bpea\b/],
  ['savings', /\b(?:livrets?|ldds?|lep|pel|cel|comptes? epargne)\b/],
  [
    'checking',
    /\b(?:comptes? (?:courants?|cheques?|bancaires?|principal)|cartes? (?:bleues?|bancaires?|visa|mastercard|de credit)|cb|(?:mon|ma|le|ce|du|au) (?:compte(?! rendu)|carte))\b/,
  ],
]

/** Several accounts of a type, or one the user has not. */
export const ACCOUNT_TYPE_TITLES: Record<AccountType, string> = {
  checking: 'Comptes courants',
  savings: 'Livrets',
  meal_voucher: 'Titres-restaurant',
  gift_card: 'Cartes cadeaux',
  brokerage: 'PEA',
  securities: 'Comptes-titres',
  life_insurance: 'Assurances vie',
  employee_savings: 'Épargne salariale',
  crypto: 'Crypto',
}
