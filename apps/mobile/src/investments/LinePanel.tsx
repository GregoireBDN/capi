import { decimalToInput, formatPrice } from '@capi/shared/crypto-format'
import { formatCalendarDate } from '@capi/shared/money'
import {
  lineBody,
  lineErrors,
  normalizeIsin,
  readPrice,
  shortName,
} from '@capi/shared/positions'
import type { LineFormErrors } from '@capi/shared/positions'
import { useQuery } from '@tanstack/react-query'
import { Hash, ScanBarcode, Tag, Type } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { WeekCard } from '#/add/WeekCard'
import type { PositionLineDto, SecurityDto } from '#/api/types.gen'
import { AnswerKey, Named, PanelPage, Refused } from '#/crypto/PanelParts'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { SaveDock } from '#/ui/KeyboardDock'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { useSave } from './Forms'
import { lineColor, Ticker } from './Lines'
import { removeLine, saveLine, savePrice, securitiesQuery } from './queries'

const NAME_MAX = 200
const ISIN_MAX = 16

/** The security at the top of its pages: its ticker, its name, its ISIN. */
function Recap({
  line,
  index,
}: {
  line: { name: string; ticker: string | null; isin: string }
  /** Its place among the account's lines: its colour. */
  index: number
}) {
  const theme = useTheme()
  return (
    <View
      accessible
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
    >
      <Ticker line={line} color={lineColor(index, theme)} />
      <View style={{ flex: 1 }}>
        <T weight={600} numberOfLines={2}>
          {shortName(line.name)}
        </T>
        <T size={15} color={theme.muted} tabular>
          {`ISIN ${line.isin}`}
        </T>
      </View>
    </View>
  )
}

/** The securities named before whose name or ISIN holds what is typed. */
function matching(
  securities: readonly SecurityDto[],
  typed: string,
  held: readonly string[],
) {
  const words = typed.trim().toLowerCase()
  const isin = normalizeIsin(typed)
  return securities
    .filter(
      (security) =>
        !held.includes(security.isin) &&
        (words === '' ||
          security.isin.includes(isin) ||
          security.name.toLowerCase().includes(words)),
    )
    .slice(0, 6)
}

type Step = 'isin' | 'figures'

/** Which security: its ISIN, or one named before. */
function IsinStep({
  text,
  error,
  securities,
  onChange,
  onPick,
}: {
  text: string
  error?: string
  securities: readonly SecurityDto[]
  onChange: (text: string) => void
  onPick: (isin: string) => void
}) {
  return (
    <>
      <Named name="ISIN, sur votre relevé à côté du nom">
        <TextField
          icon={ScanBarcode}
          label="ex. FR0000000000"
          accessibilityLabel="ISIN"
          value={text}
          onChange={onChange}
          autoCapitalize="characters"
          autoCorrect={false}
          autoFocus
          maxLength={ISIN_MAX}
          error={error}
        />
      </Named>
      {securities.map((security) => (
        <AnswerKey
          key={security.isin}
          label={shortName(security.name)}
          hint={security.isin}
          onPress={() => {
            haptic.choice()
            onPick(security.isin)
          }}
        />
      ))}
    </>
  )
}

/** The name a toast says: the one typed, else the security's. */
const saidName = (typed: string, known: string) =>
  shortName(typed.trim() || known)

/** The panel's words, and the room its keys take at the foot. */
const ADDING = {
  title: 'Ajouter une ligne',
  save: 'Ajouter',
  saved: 'ajoutée',
  foot: 190,
}
const CHANGING = {
  title: 'Modifier la ligne',
  save: 'Enregistrer',
  saved: 'mise à jour',
  foot: 250,
}

/** A line's figures as the fields write them; empty for a new one. */
function startValues(line?: PositionLineDto): LineValues {
  return {
    isin: line?.isin ?? '',
    name: line?.name ?? '',
    quantity: line ? decimalToInput(line.quantity) : '',
    unitCost: line?.unitCostEur ? decimalToInput(line.unitCostEur) : '',
  }
}

type LineValues = {
  isin: string
  name: string
  quantity: string
  unitCost: string
}

/** Its name when it is new, how many parts and what one cost. */
function FiguresStep({
  values,
  set,
  shown,
  known,
  isin,
  index,
  focus,
}: {
  values: LineValues
  set: (change: Partial<LineValues>) => void
  shown: LineFormErrors
  known: { name: string; ticker: string | null } | null
  isin: string
  index: number
  /** The quantity takes the keyboard: the security is known already. */
  focus: boolean
}) {
  return (
    <>
      {known ? (
        <Recap line={{ ...known, isin }} index={index} />
      ) : (
        <Named name={`Nom de la ligne · ISIN ${isin}`}>
          <TextField
            icon={Type}
            label="ex. ETF Monde"
            accessibilityLabel="Nom de la ligne"
            value={values.name}
            onChange={(text) => set({ name: text })}
            maxLength={NAME_MAX}
            error={shown.name}
          />
        </Named>
      )}
      <Named name="Quantité, en parts">
        <TextField
          icon={Hash}
          label="ex. 12"
          accessibilityLabel="Quantité, en parts"
          value={values.quantity}
          onChange={(quantity) => set({ quantity })}
          keyboardType="decimal-pad"
          autoFocus={focus}
          error={shown.quantity}
        />
      </Named>
      <Named name="PRU, en euros par part (facultatif)">
        <TextField
          icon={Tag}
          label="ex. 412,52"
          accessibilityLabel="PRU, prix de revient unitaire en euros"
          value={values.unitCost}
          onChange={(unitCost) => set({ unitCost })}
          keyboardType="decimal-pad"
          error={shown.unitCost}
          hint="Il donne le résultat de la ligne."
        />
      </Named>
    </>
  )
}

/**
 * Adds or changes a line as of today (ADR 0006: today's statement, or a
 * copy of the latest one dated today), or takes it off (sold). One decision
 * a page, like a crypto line (#1280): which security, by its ISIN or one
 * named before, alone on its page; then its name when it is new, how many
 * parts and what one cost. A line being changed keeps its security and
 * opens on its figures.
 */
export function LineForm({
  accountId,
  line,
  index,
  held,
}: {
  accountId: string
  /** The ISINs the account holds already: not offered again. */
  held: readonly string[]
  /** The line to change; a new one without it. */
  line?: PositionLineDto
  /** The line's place among the account's lines, or their count for a new one. */
  index: number
}) {
  const securities = useQuery({ ...securitiesQuery, enabled: !line })
  const [step, setStep] = useState<Step>(line ? 'figures' : 'isin')
  const [values, setValues] = useState(() => startValues(line))
  const words = line ? CHANGING : ADDING
  const [tried, setTried] = useState<ReadonlySet<Step>>(new Set())
  const { busy, refusal, run } = useSave()
  const set = (change: Partial<typeof values>) =>
    setValues((before) => ({ ...before, ...change }))
  const isin = normalizeIsin(values.isin)
  const known =
    line ?? securities.data?.find((security) => security.isin === isin) ?? null
  const errors = lineErrors(values, known?.name ?? null)
  const shown: LineFormErrors = tried.has(step) ? errors : {}
  const name = saidName(values.name, known?.name ?? isin)

  function next() {
    setTried((before) => new Set(before).add(step))
    if (step === 'isin') {
      if (!errors.isin) {
        haptic.open()
        setStep('figures')
      }
      return
    }
    if (Object.keys(errors).length > 0) return
    void run(
      () => saveLine(accountId, isin, lineBody(values)),
      `Ligne ${words.saved} · ${name}`,
    )
  }
  const remove =
    line &&
    (() =>
      ask({
        title: `Retirer ${shortName(line.name)} ?`,
        about:
          'La ligne ne compte plus à partir d’aujourd’hui (vendue) ; les relevés passés la gardent.',
        action: 'Retirer',
        run: () =>
          void run(
            () => removeLine(accountId, line.isin),
            `Ligne retirée · ${shortName(line.name)}`,
          ),
      }))

  return (
    <>
      <PanelPage
        title={words.title}
        onBack={!line && step === 'figures' ? () => setStep('isin') : undefined}
        foot={words.foot}
      >
        {step === 'isin' ? (
          <IsinStep
            text={values.isin}
            error={shown.isin}
            securities={matching(securities.data ?? [], values.isin, held)}
            onChange={(text) => set({ isin: text })}
            onPick={(picked) => {
              set({ isin: picked })
              setStep('figures')
            }}
          />
        ) : (
          <FiguresStep
            values={values}
            set={set}
            shown={shown}
            known={known}
            isin={isin}
            index={index}
            focus={known !== null && !line}
          />
        )}
      </PanelPage>
      <SaveDock
        label={step === 'isin' ? 'Suivant' : words.save}
        onSave={next}
        busy={busy}
        above={<Refused text={refusal} />}
        deleteLabel="Retirer la ligne"
        onDelete={remove}
      />
    </>
  )
}

/**
 * The price of one part on a day, typed by hand (« manuel », #413): the
 * price as exact text, then its day, today at the latest.
 */
export function PriceForm({
  line,
  index,
  today,
}: {
  line: PositionLineDto
  index: number
  today: string
}) {
  const [text, setText] = useState(() =>
    line.priceEur ? decimalToInput(line.priceEur) : '',
  )
  const [day, setDay] = useState(today)
  const { busy, refusal, run } = useSave()
  const price = readPrice(text)
  return (
    <>
      <PanelPage title="Cours" foot={190}>
        <Recap line={line} index={index} />
        <Named name="Cours d’une part, en euros">
          <TextField
            icon={Tag}
            label="ex. 498,32"
            accessibilityLabel="Cours d’une part, en euros"
            value={text}
            onChange={setText}
            keyboardType="decimal-pad"
            autoFocus
            error={
              text.trim() !== '' && price === null
                ? 'Cours invalide (ex. 498,32)'
                : undefined
            }
          />
        </Named>
        <Named name="Cours du">
          <WeekCard value={day} today={today} onChange={setDay} />
        </Named>
      </PanelPage>
      <SaveDock
        onSave={() => {
          if (price === null) return
          void run(
            () => savePrice(line.isin, day, price),
            `${formatPrice(price)} au ${formatCalendarDate(day)} · ${shortName(line.name)}`,
          )
        }}
        busy={busy}
        disabled={price === null}
        above={<Refused text={refusal} />}
      />
    </>
  )
}
