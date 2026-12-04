import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

/** The admin's test email (#677, its screen in the admin page #560): whether the user sees it, and what it shows. */
export class EmailStatusDto {
  @ApiProperty({
    type: Boolean,
    description:
      'Whether the signed-in user is the admin (the oldest account until roles land with #546): only they may send the test email.',
  })
  admin!: boolean

  @ApiProperty({
    type: Boolean,
    description:
      'Whether SMTP is configured (SMTP_HOST). Admin only, else false.',
  })
  configured!: boolean

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The sender address (EMAIL_FROM). Admin only, else null.',
  })
  from!: string | null
}

/** What « Envoyer un email de test » did. */
export class EmailTestResultDto {
  @ApiProperty({ enum: ['sent', 'failed', 'not_configured'] })
  status!: 'sent' | 'failed' | 'not_configured'

  @ApiProperty({ type: String, description: "The admin's own address." })
  to!: string

  @ApiPropertyOptional({
    type: String,
    description:
      'When it failed: the SMTP error class (`EAUTH 535`, `ECONNECTION`, `TIMEOUT`…), never its message.',
  })
  error?: string
}
