import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { captureCardsTable } from '#/database/schema'
import { CAPTURE_CARD_NAME_MAX } from '#/database/schema'
import { knownCards, placeCard } from './capture-cards'
import { markWay, usedWays } from './capture-ways'
import { parisToday } from '#/common/calendar'
import { type CapturedAmount, readCapturedAmount } from './capture-amount'
import { type ImageSource, readImageText } from './capture-image'
import { readPhrase, readWalletText } from './capture-phrase'
import { CaptureService } from './capture.service'
import { CAPTURE_MERCHANT_MAX } from './dto/capture.dto'
import {
  type CaptureCardsDto,
  type CaptureWaysDto,
  PHONE_TEXT_MAX,
  type PhoneCaptureDto,
  type PhoneSource,
  type PhoneCaptureResultDto,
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
  TOO_LONG: 'Ce texte est trop long pour un paiement.',
  IMAGE: 'Capi n’a trouvé aucun paiement sur cette image.',
} as const

/** Unreadable lines quoted in the phone's message, at most. */
const UNREADABLE_SHOWN = 3

const EUROS = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
})

/** An amount as the phone shows it: `8,50 €`, or `18,99 USD` as typed. */
function shownAmount(amount: CapturedAmount): string {
  return amount.capturedAmount === null
    ? EUROS.format(Math.abs(amount.amountCents) / 100)
    : `${amount.capturedAmount.replace('-', '').replace('.', ',')} ${amount.capturedCurrency}`
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`

/**
 * What the phone shows after an image (#1020): the payment when it was
 * the only one, else how many; those already there; the lines not read.
 */
function imageNoted(
  {
    created,
    skipped,
    unreadable,
  }: { created: number; skipped: number; unreadable: readonly string[] },
  only: () => string,
): string {
  const parts = [
    created === 0
      ? 'Déjà noté, rien de nouveau'
      : created === 1 && skipped === 0
        ? only()
        : plural(created, 'paiement noté', 'paiements notés'),
  ]
  if (created > 0 && skipped > 0) {
    parts.push(plural(skipped, 'déjà noté', 'déjà notés'))
  }
  parts.push(...unreadablePart(unreadable))
  return parts.join(' · ')
}

/** The lines of an image that gave no payment, quoted for the phone. */
function unreadablePart(unreadable: readonly string[]): string[] {
  if (unreadable.length === 0) return []
  const quoted = unreadable
    .slice(0, UNREADABLE_SHOWN)
    .map((line) => `«\u00a0${line}\u00a0»`)
    .join(', ')
  const more = unreadable.length > UNREADABLE_SHOWN ? '…' : ''
  return [`Illisible : ${quoted}${more}`]
}

/**
 * What a capture key learns after an image (#1224): how many payments the
 * text gave, never which were already in Capi. The key reads nothing, so
 * « déjà noté » or a row id would tell it whether a payment of that amount
 * is there around that day.
 */
function blindNoted(read: number, unreadable: readonly string[]): string {
  return [
    plural(read, 'paiement reçu', 'paiements reçus'),
    ...unreadablePart(unreadable),
  ].join(' · ')
}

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

  /**
   * `blind`: the caller is a capture key (#1224), which reads nothing, so
   * an image's answer never says which payments were already there.
   */
  async note(
    dto: PhoneCaptureDto,
    now: Date = new Date(),
    blind = false,
  ): Promise<PhoneCaptureResultDto> {
    if (dto.source === 'screenshot' || dto.source === 'photo') {
      return this.noteImage(dto.text, dto.source, { now, blind })
    }
    if (dto.text.length > PHONE_TEXT_MAX) {
      throw new BadRequestException(PHONE_ERRORS.TOO_LONG)
    }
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
    await markWay(this.db, dto.source)
    return {
      id: result.lines[0].id,
      noted: `${shownAmount(amount)} · ${merchant}`,
      skipped: 0,
      unreadable: [],
    }
  }

  /**
   * The text iOS read from a screenshot or a receipt photo (#1020): every
   * payment it shows, except those already in Capi. The key of each line
   * is its own; what makes a second share add nothing is the check
   * against the rows already there.
   */
  private async noteImage(
    text: string,
    sent: ImageSource,
    { now, blind }: { now: Date; blind: boolean },
  ): Promise<PhoneCaptureResultDto> {
    const reading = readImageText(text, sent, parisToday(now))
    if (reading.payments.length === 0) {
      throw new BadRequestException(PHONE_ERRORS.IMAGE)
    }
    const lines = reading.payments.map((payment) => ({
      ...payment,
      merchant: payment.merchant.slice(0, CAPTURE_MERCHANT_MAX),
      source: reading.source,
      key: `image:${randomUUID()}`,
    }))
    let amounts: CapturedAmount[]
    try {
      amounts = lines.map((line) =>
        readCapturedAmount(line.amount, line.currency),
      )
    } catch {
      throw new BadRequestException(PHONE_ERRORS.AMOUNT)
    }
    const { created, skipped } = await this.capture.captureNew(lines, now)
    // The way works even when every payment was already there.
    await markWay(this.db, reading.source)
    if (blind) {
      return {
        id: null,
        noted: blindNoted(lines.length, reading.unreadable),
        skipped: 0,
        unreadable: reading.unreadable,
      }
    }
    return {
      id: created[0] ?? null,
      noted: imageNoted(
        { created: created.length, skipped, unreadable: reading.unreadable },
        () => `${shownAmount(amounts[0])} · ${lines[0].merchant}`,
      ),
      skipped,
      unreadable: reading.unreadable,
    }
  }

  /** The cards already placed, by name. */
  async cards(): Promise<CaptureCardsDto> {
    const cards = [...(await knownCards(this.db)).values()]
    cards.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    return { cards }
  }

  /** The ways that already noted a payment (#1781). */
  async ways(): Promise<CaptureWaysDto> {
    return { sources: (await usedWays(this.db)) as PhoneSource[] }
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
