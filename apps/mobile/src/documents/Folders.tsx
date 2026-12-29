import {
  fileTile,
  FILED_KINDS,
  folderName,
  KIND_NAMES,
  MONTH_NAMES,
  SHORT_MONTHS,
} from '@capi/shared/documents'
import type { DocumentKind, DocumentSection } from '@capi/shared/documents'
import { ChevronRight, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import type { AccountDto, DocumentDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { pale, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { T, TIGHT_TEXT } from '#/ui/T'
import { FlyIn } from './flight'
import { KIND_LOOK } from './kinds'

type Section = DocumentSection<DocumentDto>

/**
 * The year's folders, one card each (the owner, 2026-12-09: « juste compte
 * courant, et après on voit les différents mois »): an account's
 * statements, the payslips, the receipts, the rest. A folder opens in place
 * under its row and closes the same way.
 */
export function Folders({
  sections,
  accounts,
  openKey,
  flyFrom,
  onToggle,
  onOpen,
}: {
  sections: Section[]
  /** How many blocks fly out of the folder before these cards. */
  flyFrom: number
  accounts: readonly AccountDto[]
  openKey: string | null
  onToggle: (section: Section) => void
  onOpen: (doc: DocumentDto) => void
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 12 }}>
      {sections.map((section, index) => {
        const { icon, tone } = KIND_LOOK[section.kind]
        const open = section.key === openKey
        return (
          <FlyIn key={section.key} index={flyFrom + index}>
            <Card>
              <Row
                leading={<Disc icon={icon} color={theme[tone]} />}
                title={folderName(section, accounts)}
                amount={
                  <T color={theme.muted} tabular>
                    {section.docs.length}
                  </T>
                }
                open={open}
                onPress={() => {
                  haptic.key()
                  onToggle(section)
                }}
              />
              {open && (
                <View
                  style={{ paddingHorizontal: 8, paddingBottom: 8, gap: 4 }}
                >
                  {section.docs.map((doc) => (
                    <FileRow
                      key={doc.id}
                      doc={doc}
                      onOpen={() => onOpen(doc)}
                    />
                  ))}
                </View>
              )}
            </Card>
          </FlyIn>
        )
      })}
    </View>
  )
}

/**
 * A file of an open folder (« C · Mois sur le bouton », the owner,
 * 2026-12-09): a tile in the kind's colour with the month (a receipt: its
 * day and month), the name, ›.
 */
function FileRow({ doc, onOpen }: { doc: DocumentDto; onOpen: () => void }) {
  const theme = useTheme()
  const tone = theme[KIND_LOOK[doc.kind].tone]
  const { day, month } = fileTile(doc)
  const name = doc.title || KIND_NAMES[doc.kind].one
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`${day ? `${day} ` : ''}${MONTH_NAMES[month]}, ${name}`}
      onPress={() => {
        haptic.open()
        onOpen()
      }}
      style={{
        minHeight: 56,
        borderRadius: 18,
        paddingHorizontal: 6,
        gap: 13,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <View
        style={{
          width: 46,
          height: 46,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pale(tone, theme.card, theme),
        }}
      >
        {day && (
          <T
            size={16}
            weight={700}
            color={tone}
            tabular
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {day}
          </T>
        )}
        <T
          size={day ? 11 : 13}
          weight={700}
          color={tone}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {SHORT_MONTHS[month].toUpperCase()}
        </T>
      </View>
      <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
        {name}
      </T>
      <ChevronRight size={20} color={theme.muted} />
    </Press>
  )
}

/**
 * The vault open with nothing in it (« B · Dossiers prêts », the owner,
 * 2026-12-18): the folders it will hold, each with a + that files a PDF
 * straight into it.
 */
export function EmptyFolders({
  flyFrom,
  onAdd,
}: {
  flyFrom: number
  onAdd: (kind: DocumentKind) => void
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 12 }}>
      {FILED_KINDS.map((kind, index) => {
        const { icon, tone } = KIND_LOOK[kind]
        return (
          <FlyIn key={kind} index={flyFrom + index}>
            <Card>
              <Press
                sink={0.98}
                accessibilityLabel={`${KIND_NAMES[kind].many} : ajouter un PDF`}
                onPress={() => onAdd(kind)}
                style={{
                  minHeight: 64,
                  paddingHorizontal: 14,
                  gap: 13,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                <Disc icon={icon} color={theme[tone]} />
                <T weight={500} style={{ flex: 1 }}>
                  {KIND_NAMES[kind].many}
                </T>
                <Disc icon={Plus} color={theme.primary} size={36} />
              </Press>
            </Card>
          </FlyIn>
        )
      })}
    </View>
  )
}
