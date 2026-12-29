import { SECURITY_BLOCKS, SECURITY_ROWS } from '@capi/shared/security-list'
import type { SecurityRowId } from '@capi/shared/security-list'
import { SettingsButtonRow } from '#/components/settings'

/** One line of Sécurité (#1644): its icon, its name, one word, a chevron. */
export function SecurityRow({
  row,
  block = 'entry',
  value,
  onClick,
}: {
  row: SecurityRowId
  block?: keyof typeof SECURITY_BLOCKS
  value?: string
  onClick: () => void
}) {
  const { label, glyph } = SECURITY_ROWS[row]
  return (
    <SettingsButtonRow
      tile={{ glyph, tone: SECURITY_BLOCKS[block].tone }}
      title={label}
      value={value ? { words: value } : undefined}
      opens
      onClick={onClick}
    />
  )
}
