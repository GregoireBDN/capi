import { privacyCards } from '@capi/shared/privacy'
import { PRIVACY_ART } from '@capi/shared/privacy-art'
import { PosterRow } from '#/components/posters'
import { useModuleOn } from '#/lib/modules'

/**
 * Who sees the money (#1855), in Réglages › Confidentialité and on top of
 * `/confidentialite`. No card for the assistants while « Assistant IA » is
 * off (#1053).
 */
export function PrivacyCards() {
  const cards = privacyCards(useModuleOn('assistant'))
  return (
    <PosterRow
      label="Qui voit ton argent"
      cards={cards.map((card) => ({ ...card, art: PRIVACY_ART[card.id] }))}
    />
  )
}
