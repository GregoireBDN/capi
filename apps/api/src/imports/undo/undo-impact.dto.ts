import { ApiProperty } from '@nestjs/swagger'

export class ImportUndoImpactDto {
  @ApiProperty({
    type: 'integer',
    description:
      'Rows edited by hand that undoing deletes with their edits: filed by hand (not by a rule), kind changed, note, split, corrected amount or date, transfer link set by hand, one-off flag, prepaid subscription link. Absorbed rows are left out.',
  })
  editedCount!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Manual transactions absorbed by reconciliation: undoing puts them back as manual transactions.',
  })
  absorbedManualCount!: number
}
