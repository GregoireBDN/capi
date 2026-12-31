import { Column, Row, Section, Text } from '@react-email/components'
import { emailTokens as t } from '#/email/tokens'

/** A shared expense, said in full. */
export interface EmailExpense {
  name: string
  /** « 19 novembre » */
  day: string
  /** « 24,00 € » */
  amount: string
  /** « sur 48,00 € », when the amount is only a part. */
  outOf?: string
  /** Why it is contested. */
  note?: string
}

/**
 * The shared expenses of a friend's email, read like a bill: each title and
 * its day on the left, its amount on the right, then their total.
 */
export function EmailBill({
  expenses,
  total,
}: {
  expenses: EmailExpense[]
  total?: string
}) {
  return (
    <>
      {expenses.map((expense, i) => (
        <BillRow key={i} {...expense} />
      ))}
      {total ? <BillRow name="Total" amount={total} total /> : null}
    </>
  )
}

function BillRow({
  name,
  day,
  amount,
  outOf,
  note,
  total = false,
}: Omit<EmailExpense, 'day'> & { day?: string; total?: boolean }) {
  const size = total ? totalText : null
  return (
    <Section className="mail-rows">
      <Row style={expenseRow}>
        <Column style={expenseLeft}>
          <Text style={{ ...expenseText, ...size }} className="c-fg">
            {name}
          </Text>
          {[day, note].map((small) =>
            small ? (
              <Text key={small} style={expenseSmall} className="c-muted">
                {small}
              </Text>
            ) : null,
          )}
        </Column>
        <Column style={expenseRight}>
          <Text
            style={{ ...expenseAmount, ...size }}
            className="c-fg mail-amount"
          >
            {amount}
          </Text>
          {outOf ? (
            <Text
              style={{ ...expenseSmall, textAlign: 'right' }}
              className="c-muted mail-amount"
            >
              {outOf}
            </Text>
          ) : null}
        </Column>
      </Row>
    </Section>
  )
}

const expenseRow: React.CSSProperties = { padding: '0 18px' }

const expenseLeft: React.CSSProperties = {
  paddingBottom: '14px',
  verticalAlign: 'top',
}

const expenseRight: React.CSSProperties = {
  ...expenseLeft,
  paddingLeft: '12px',
  whiteSpace: 'nowrap',
}

const expenseText: React.CSSProperties = {
  color: t.foreground,
  fontSize: '20px',
  fontWeight: 500,
  letterSpacing: '-0.3px',
  lineHeight: 1.35,
  margin: 0,
  wordBreak: 'break-word',
}

const expenseAmount: React.CSSProperties = {
  ...expenseText,
  fontWeight: 600,
  textAlign: 'right',
}

const totalText: React.CSSProperties = {
  fontSize: '26px',
  fontWeight: 700,
  letterSpacing: '-0.8px',
}

const expenseSmall: React.CSSProperties = {
  color: t.mutedFg,
  fontSize: '16px',
  lineHeight: 1.4,
  margin: 0,
  wordBreak: 'break-word',
}
