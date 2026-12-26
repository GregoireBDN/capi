import { AnswerFigure } from '@capi/ui'
import { AskButton } from '#/components/access'
import { formatCents } from '@capi/shared/money'

/**
 * The big figure of a section of Patrimoine (« Liquidités »,
 * « Investissements »): its total alone, on the page. No rate ring and no
 * latent gain beside it (the owner, 2026-12-26, undoing #944 here): each
 * account's row and page keep their own result.
 */
export function SectionFigure({ totalCents }: { totalCents: number }) {
  return <AnswerFigure size="card" value={formatCents(totalCents)} />
}

/**
 * At the end of the Investissements title (E, #1093): « ✳ Demander » to
 * update the investments (#1059).
 */
export function InvestmentsTools() {
  return <AskButton phrase="investments" compact />
}
