import type { BankLogo } from '@capi/shared/bank-logos'
import banquePopulaire from '../../assets/banks/banque-populaire.png'
import bnp from '../../assets/banks/bnp.png'
import bourso from '../../assets/banks/bourso.png'
import caisseEpargne from '../../assets/banks/caisse-epargne.png'
import cic from '../../assets/banks/cic.png'
import creditAgricole from '../../assets/banks/credit-agricole.png'
import creditMutuel from '../../assets/banks/credit-mutuel.png'
import helloBank from '../../assets/banks/hello-bank.png'
import laBanquePostale from '../../assets/banks/la-banque-postale.png'
import lcl from '../../assets/banks/lcl.png'
import n26 from '../../assets/banks/n26.png'
import revolut from '../../assets/banks/revolut.png'
import societeGenerale from '../../assets/banks/societe-generale.png'
import tradeRepublic from '../../assets/banks/trade-republic.png'
import wise from '../../assets/banks/wise.png'

/** The logos the app carries (`assets/banks/`), by the name the rule gives. */
export const BANK_LOGOS: Record<BankLogo, number> = {
  'banque-populaire': banquePopulaire,
  bnp,
  bourso,
  'caisse-epargne': caisseEpargne,
  cic,
  'credit-agricole': creditAgricole,
  'credit-mutuel': creditMutuel,
  'hello-bank': helloBank,
  'la-banque-postale': laBanquePostale,
  lcl,
  n26,
  revolut,
  'societe-generale': societeGenerale,
  'trade-republic': tradeRepublic,
  wise,
}
