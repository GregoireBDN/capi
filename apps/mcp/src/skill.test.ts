/**
 * The « Capi » Skill (`skills/capi/`, #497) holds the methods the tool
 * descriptions no longer repeat. These checks keep it in step with the server:
 * every tool it names exists, its links resolve, and it carries no secret.
 */
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { investmentsImportPrompt } from './investments-prompt.js'
import { monthReviewPrompt } from './prompts.js'
import { connect } from './test/mock-api.js'
import {
  PROMPT_FILES,
  SKILL_FILES,
  SKILL_VERSION_PATTERN,
  skillBundle,
  skillVersion,
} from './skill.js'
import { STANDARD_FORMAT, STANDARD_FORMAT_HELP } from './tools/import-writes.js'
import { tools } from './tools/index.js'

const SKILL_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../skills/capi',
)

function skillFiles(): { path: string; text: string }[] {
  const references = readdirSync(join(SKILL_DIR, 'references')).map((name) =>
    join('references', name),
  )
  return ['SKILL.md', ...references].map((path) => ({
    path,
    text: readFileSync(join(SKILL_DIR, path), 'utf8'),
  }))
}

/** Upper bound of the tool definitions sent on `tools/list`, in characters
 * (50,306 before #497, 43,006 after it, 41,366 after the slimming of #529; descriptions slimmed again for `update_month_review`, #534):
 * methods go in the Skill, not here. Raised from 45,000 to 50,000 by the
 * owner's choice in #529, to leave room for the few new tools of #519's
 * phase 2 (envelopes, rules, subscriptions review); slim existing
 * descriptions before raising it again (done for `todo_list`, #532, and for
 * `year_review`, #666, and for the tools of #794). */
const TOOL_DEFINITIONS_BUDGET = 50_000

describe('Capi skill', () => {
  it('has the frontmatter claude.ai and Claude Code expect', () => {
    const skill = readFileSync(join(SKILL_DIR, 'SKILL.md'), 'utf8')
    const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(skill)?.[1] ?? ''
    expect(frontmatter).toMatch(/^name: capi$/m)
    const description = /^description: (.+)$/m.exec(frontmatter)?.[1] ?? ''
    expect(description.length).toBeGreaterThan(40)
    expect(description.length).toBeLessThanOrEqual(1024)
    expect(description).not.toMatch(/[<>]/)
  })

  it('names only tools the server has, and links only its own files', () => {
    const names = new Set(tools.map((t) => t.name))
    const toolLike = /`([a-z]+(?:_[a-z]+)+)`/g
    // Arguments and values written in backticks, not tools.
    const notTools = new Set(['value_date', 'bank_statement', 'starts_on'])
    for (const { path, text } of skillFiles()) {
      for (const [, name] of text.matchAll(toolLike)) {
        if (name && !notTools.has(name))
          expect(names, `${path}: ${name}`).toContain(name)
      }
      for (const [, target] of text.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
        if (!target) continue
        const base = path.startsWith('references/')
          ? join(SKILL_DIR, 'references')
          : SKILL_DIR
        expect(
          () => readFileSync(join(base, target)),
          `${path}: ${target}`,
        ).not.toThrow()
      }
    }
  })

  it('covers the methods that left the tool descriptions', () => {
    const all = skillFiles()
      .map((f) => f.text)
      .join('\n')
    for (const name of [
      'preview_bank_import',
      'commit_bank_import',
      'close_months',
      'set_budget_targets',
      'add_investment_snapshots',
      'sync_security_positions',
      'sync_crypto_holdings',
      'set_invested_amount',
      'link_repayment',
      'share_expense',
      'paid_for_me',
      'note_fuel_trip',
      'split_transaction',
      'create_rule',
      'create_envelope',
      'add_to_envelope',
      'review_subscriptions',
      'add_payslip',
      'file_document',
    ])
      expect(all).toContain(`\`${name}\``)
    expect(all).toContain('date;amount;label;balance')
    expect(all).toContain('confirm: true')
  })

  it('asks the tools for the figures they give (#519 phase 1, #528)', () => {
    const read = (file: string) => readFileSync(join(SKILL_DIR, file), 'utf8')
    const finances = read('references/point-finances.md')
    for (const cited of [
      '`kind: income`',
      '`kind: savings`',
      '`months: 12`',
      '« Libre sur les comptes bancaires »',
      '« Moyennes par mois (mois complets) »',
    ])
      expect(finances).toContain(cited)
    expect(read('references/projet.md')).toContain('`kind: savings`')
    expect(read('references/crypto.md')).toContain('« sans coût connu »')
    const skill = read('SKILL.md')
    for (const row of [
      '`spending_history` (`kind: income`)',
      '`spending_history` (`kind: savings`)',
      '`accounts_overview` (`months`)',
    ])
      expect(skill).toContain(row)
  })

  it('is sent whole by the prompts, every file once, without frontmatter', () => {
    expect([...SKILL_FILES].sort()).toEqual(
      skillFiles()
        .map((f) => f.path)
        .sort(),
    )
    const bundle = skillBundle()
    for (const file of SKILL_FILES)
      expect(bundle.split(`=== Fichier ${file} ===`)).toHaveLength(2)
    expect(bundle).not.toMatch(/^description: /m)
  })

  it('gives each prompt its method and every file that method links to', () => {
    for (const files of Object.values(PROMPT_FILES)) {
      const sent = new Set<string>(files)
      expect(sent).toContain('SKILL.md')
      for (const file of files) {
        if (file === 'SKILL.md') continue
        const text = readFileSync(join(SKILL_DIR, file), 'utf8')
        for (const [, target] of text.matchAll(/\]\(([a-z-]+\.md)\)/g))
          expect(sent, `${file} → ${target}`).toContain(`references/${target}`)
      }
    }
    expect(skillBundle(PROMPT_FILES.monthReview)).not.toContain(
      'point-finances.md ===',
    )
  })

  it('carries no token, URL or address', () => {
    for (const { path, text } of skillFiles()) {
      expect(text, path).not.toMatch(/fin_pat_|Bearer |https?:\/\//)
      expect(text, path).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}/i)
      // No IBAN-like account number.
      expect(text, path).not.toMatch(/\bFR\d{2}[ \d]{10,}/)
    }
  })
})

/** Tool names written in backticks in a text. */
function toolsNamed(text: string): Set<string> {
  const names = new Set(tools.map((t) => t.name))
  return new Set(
    [...text.matchAll(/`([a-z]+(?:_[a-z]+)+)`|\b([a-z]+(?:_[a-z]+)+)\b/g)]
      .map(([, quoted, bare]) => quoted ?? bare ?? '')
      .filter((name) => names.has(name)),
  )
}

/** The text of a prompt's single message. */
function promptText(result: ReturnType<typeof monthReviewPrompt>): string {
  const content = result.messages[0]?.content
  return content?.type === 'text' ? content.text : ''
}

describe('prompts and their guides (#533)', () => {
  const now = new Date('2026-11-15T10:00:00Z')
  const prompts = [
    {
      name: 'revue_du_mois',
      text: promptText(monthReviewPrompt(now, '2026-10')),
      files: PROMPT_FILES.monthReview,
    },
    {
      name: 'importer_mes_investissements',
      text: promptText(investmentsImportPrompt(now, undefined)),
      files: PROMPT_FILES.investments,
    },
  ]

  it.each(prompts)(
    '$name sends its guide as is and names no tool of its own',
    ({ text, files }) => {
      const bundle = skillBundle(files)
      expect(text.endsWith(bundle)).toBe(true)
      // The method lives in the Skill only: the prompt's own words name no
      // tool, so its tools are exactly its guide's.
      const intro = text.slice(0, text.length - bundle.length)
      expect([...toolsNamed(intro)]).toEqual([])
      expect(toolsNamed(text)).toEqual(toolsNamed(bundle))
    },
  )
})

/** The lines of a Markdown section, from its `## <heading>` to the next. */
function section(text: string, heading: string): string {
  const start = text.indexOf(`\n## ${heading}`)
  expect(start, heading).toBeGreaterThanOrEqual(0)
  const end = text.indexOf('\n## ', start + 1)
  return text.slice(start, end < 0 ? undefined : end)
}

function csvHeader(text: string): string | undefined {
  return /```csv\n([^\n]+)\n/.exec(text)?.[1]
}

function bullet(text: string, start: string): string {
  const line = text.split('\n').find((l) => l.startsWith(`- ${start}`))
  expect(line, start).toBeDefined()
  return line ?? ''
}

function backticked(text: string): string[] {
  return [...text.matchAll(/`([^`]+)`/g)].map(([, v]) => v ?? '')
}

describe('standard format, said the same everywhere (#533)', () => {
  const { required, optional, header, dateLayout, decimalMarks, separators } =
    STANDARD_FORMAT
  const guide = section(
    readFileSync(join(SKILL_DIR, 'references/import-releve.md'), 'utf8'),
    '3. The standard format',
  )
  const domain = section(
    readFileSync(
      join(SKILL_DIR, '../../docs/domain/import-formats.md'),
      'utf8',
    ),
    'Standard cash format',
  )

  it('has a header made of its required columns and the balance', () => {
    expect(header).toBe([...required, 'balance'].join(';'))
    expect(STANDARD_FORMAT_HELP).toContain(`\`${header}\``)
  })

  it('is the Skill guide’s format', () => {
    expect(csvHeader(guide)).toBe(header)
    const columns = bullet(guide, 'Required header:')
    const [requiredHeader, ...others] = backticked(columns)
    expect(requiredHeader).toBe(required.join(';'))
    expect(others.sort()).toEqual([...optional].sort())
    expect(backticked(bullet(guide, '`date`'))).toContain(dateLayout)
    const amount = bullet(guide, '`amount`')
    expect(amount).toMatch(/negative = money going out/)
    for (const mark of decimalMarks) expect(backticked(amount)).toContain(mark)
    const encoding = bullet(guide, STANDARD_FORMAT.encoding)
    for (const separator of separators)
      expect(encoding).toContain(
        separator === 'tab' ? 'a tab' : `\`${separator}\``,
      )
  })

  it('is the domain doc’s format, the one the API reads', () => {
    expect(csvHeader(domain)).toBe(header)
    const rows = [
      ...domain.matchAll(/^\| `([a-z_]+)` +\|[^|]*\| (yes|no) +\|(.*)\|$/gm),
    ]
    const columns = (needed: string) =>
      rows
        .filter(([, , r]) => r === needed)
        .map(([, c]) => c)
        .sort()
    expect(columns('yes')).toEqual([...required].sort())
    expect(columns('no')).toEqual([...optional].sort())
    const date = rows.find(([, c]) => c === 'date')?.[3] ?? ''
    expect(date).toContain(`\`${dateLayout}\``)
    const encoding = bullet(domain, `**Encoding** ${STANDARD_FORMAT.encoding}`)
    for (const separator of separators)
      expect(encoding).toContain(
        separator === 'tab' ? 'tab' : `\`${separator}\``,
      )
  })
})

describe('tool definitions size', () => {
  it(`stays under ${TOOL_DEFINITIONS_BUDGET} characters`, async () => {
    const { client } = await connect({})
    const { tools: listed } = await client.listTools()
    expect(listed).toHaveLength(51)
    const size = listed.reduce((sum, t) => sum + JSON.stringify(t).length, 0)
    expect(size).toBeLessThanOrEqual(TOOL_DEFINITIONS_BUDGET)
  })
})

interface SkillVersionScript {
  skillHash(dir: string): string
  currentVersion(dir: string, now?: Date): string
  writtenVersion(dir: string): string | null
  writeVersion(dir: string, shared: string | null): string
  checkVersion(dir?: string, shared?: string): string | null
}

/** `scripts/skill-version.mjs`, by a path TypeScript does not follow. */
async function versionScript(): Promise<SkillVersionScript> {
  const path = join(SKILL_DIR, '../../scripts/skill-version.mjs')
  return (await import(/* @vite-ignore */ path)) as SkillVersionScript
}

describe('the Skill version (#1057)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'skill-version-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('is written in SKILL.md and @capi/shared, for the Skill as it is', async () => {
    const script = await versionScript()
    expect(script.checkVersion()).toBeNull()
    const written = script.writtenVersion(SKILL_DIR)
    expect(written).toMatch(SKILL_VERSION_PATTERN)
    expect(skillVersion()).toBe(written)
  })

  it('changes when a file of the Skill changes, and only then', async () => {
    const script = await versionScript()
    const copy = join(dir, 'capi')
    cpSync(SKILL_DIR, copy, { recursive: true })
    const before = script.skillHash(copy)
    // Writing the version again does not change it (it is left out).
    script.writeVersion(copy, null)
    expect(script.skillHash(copy)).toBe(before)

    const sheet = join(copy, 'references/crypto.md')
    writeFileSync(sheet, `${readFileSync(sheet, 'utf8')}\nOne more rule.\n`)
    expect(script.skillHash(copy)).not.toBe(before)
    expect(script.checkVersion(copy, join(dir, 'none.ts'))).toMatch(
      /pnpm skill:version/,
    )
    const next = script.writeVersion(copy, null)
    expect(next).toMatch(SKILL_VERSION_PATTERN)
    expect(next.endsWith(`.${script.skillHash(copy)}`)).toBe(true)
    expect(script.writtenVersion(copy)).toBe(next)
  })

  it('is dated in Europe/Paris on the day of the change', async () => {
    const script = await versionScript()
    const copy = join(dir, 'dated')
    cpSync(SKILL_DIR, copy, { recursive: true })
    writeFileSync(join(copy, 'references/new.md'), 'x')
    // 23:30 UTC on 31 December is already 1 January in Paris.
    expect(
      script.currentVersion(copy, new Date('2026-12-31T23:30:00Z')),
    ).toMatch(/^2027-01-01\./)
  })
})
