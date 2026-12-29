import type { BankLogo } from '@capi/shared/bank-logos'
import bnp from '../../assets/banks/bnp.png'
import bourso from '../../assets/banks/bourso.png'
import cic from '../../assets/banks/cic.png'
import creditMutuel from '../../assets/banks/credit-mutuel.png'
import laBanquePostale from '../../assets/banks/la-banque-postale.png'
import lcl from '../../assets/banks/lcl.png'
import societeGenerale from '../../assets/banks/societe-generale.png'

/** The logos the app carries (`assets/banks/`), by the name the rule gives. */
export const BANK_LOGOS: Record<BankLogo, number> = {
  bnp,
  bourso,
  cic,
  'credit-mutuel': creditMutuel,
  'la-banque-postale': laBanquePostale,
  lcl,
  'societe-generale': societeGenerale,
}
