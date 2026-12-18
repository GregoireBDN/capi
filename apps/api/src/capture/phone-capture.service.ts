import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { captureCardsTable } from '#/database/schema'
import { CAPTURE_CARD_NAME_MAX } from './capture-cards.schema'
import { knownCards, placeCard } from './capture-cards'
import { readCapturedAmount } from './capture-amount'
import { readPhrase, readWalletText } from './capture-phrase'
import { CaptureService } from './capture.service'
import { CAPTURE_MERCHANT_MAX } from './dto/capture.dto'
import type {
  CaptureCardsDto,
  PhoneCaptureDto,
  PhoneCaptureResultDto,
} from './dto/phone-capture.dto'

/**
 * What the phone shows when a payment cannot be noted: French, since the
 * shortcut shows it as is, and never the text sent.
 */
export const PHONE_ERRORS = {
  DICTATION:
    'Capi n’a pas compris. Dites un montant et le lieu, par exemple « 8 € café ».',
  APPLE_PAY:
    'Capi n’a pas trouvé le montant. Vérifiez l’automatisation : montant, marchand, carte, une par ligne.',
  AMOUNT: 'Ce montant n’est pas valide.',
} as const

const EUROS = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
})

/**
 * The « Capi » shortcut (#1018): a phrase said to Siri or typed, or the
 * Apple Pay automation's text, read here and noted as one captured line
 * (`CaptureService.capture`); and the cards it names, each placed on the
 * account it pays from.
 */
@Injectable()
export class PhoneCaptureService {
  constructor(
    private readonly database: DatabaseService,
    private readonly capture: CaptureService,
  ) {}

  private get db() {
    return this.database.db
  }

  async note(
    dto: PhoneCaptureDto,
    now: Date = new Date(),
  ): Promise<PhoneCaptureResultDto> {
    const read =
      dto.source === 'dictation'
        ? readPhrase(dto.text)
        : readWalletText(dto.text)
    if (!read) {
      throw new BadRequestException(
        dto.source === 'dictation'
          ? PHONE_ERRORS.DICTATION
          : PHONE_ERRORS.APPLE_PAY,
      )
    }
    let amount: ReturnType<typeof readCapturedAmount>
    try {
      amount = readCapturedAmount(read.amount, read.currency)
    } catch {
      throw new BadRequestException(PHONE_ERRORS.AMOUNT)
    }
    const merchant = read.merchant.slice(0, CAPTURE_MERCHANT_MAX)
    const result = await this.capture.capture(
      {
        lines: [
          {
            amount: read.amount,
            currency: read.currency,
            merchant,
            card: read.card?.slice(0, CAPTURE_CARD_NAME_MAX),
            source: dto.source,
            // Each call is a payment of its own.
            key: `phone:${randomUUID()}`,
          },
        ],
      },
      now,
    )
    const shown =
      amount.capturedAmount === null
        ? EUROS.format(Math.abs(amount.amountCents) / 100)
        : `${amount.capturedAmount.replace('-', '').replace('.', ',')} ${amount.capturedCurrency}`
    return { id: result.lines[0].id, noted: `${shown} · ${merchant}` }
  }

  /** The cards already placed, by name. */
  async cards(): Promise<CaptureCardsDto> {
    const cards = [...(await knownCards(this.db)).values()]
    cards.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    return { cards }
  }

  /** A card onto another account: its waiting lines move with it. */
  async moveCard(id: string, accountId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [card] = await tx
        .select({ name: captureCardsTable.name })
        .from(captureCardsTable)
        .where(eq(captureCardsTable.id, id))
      if (!card) throw new NotFoundException('Card not found')
      await placeCard(tx, card.name, accountId)
    })
  }

  /** Forgets a card: its next payment asks again. */
  async forgetCard(id: string): Promise<void> {
    const [gone] = await this.db
      .delete(captureCardsTable)
      .where(eq(captureCardsTable.id, id))
      .returning({ id: captureCardsTable.id })
    if (!gone) throw new NotFoundException('Card not found')
  }
}
