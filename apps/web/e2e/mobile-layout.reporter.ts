import { appendFileSync } from 'node:fs'
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter'
import { AUDIT_ATTACHMENT } from './mobile-layout.checks'
import type { AuditReport, Check } from './mobile-layout.checks'

/** At most this many controls per failure in the summary. */
const MAX_ITEMS = 6

/** The checks' names in the summary, in French like the app. */
const CHECK_NAMES: Record<Check, string> = {
  overflow: 'défilement horizontal',
  dialogOverflow: 'fenêtre qui défile de côté',
  smallTargets: 'cible < 44 px',
  overflowingText: 'texte qui dépasse',
  smallInputs: 'champ < 16 px',
  looseHitAreas: 'zone de clic hors de son bouton',
}

const cell = (text: string) =>
  text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim()

const size = (r: AuditReport) =>
  r.viewport
    ? `${r.project} (${r.viewport.width}×${r.viewport.height})`
    : r.project

const theme = (r: AuditReport) => (r.scheme === 'dark' ? 'sombre' : 'clair')

const items = (list: Array<string>) =>
  [
    ...list.slice(0, MAX_ITEMS).map((i) => `\`${cell(i)}\``),
    ...(list.length > MAX_ITEMS
      ? [`… et ${list.length - MAX_ITEMS} autres`]
      : []),
  ].join('<br>')

/**
 * Writes the mobile layout audit's outcome to the GitHub job summary (#668):
 * each new failure with its page, size, scheme and the controls at fault, the
 * tests that failed before measuring, then the known failures (counted) and
 * the known ones that pass now. Does nothing outside GitHub Actions
 * (`GITHUB_STEP_SUMMARY` unset). Demo data only: the controls' texts are the
 * demo account's.
 */
export default class MobileLayoutSummary implements Reporter {
  private readonly reports: Array<AuditReport> = []
  private readonly broken: Array<{ title: string; error: string }> = []

  onTestEnd(test: TestCase, result: TestResult) {
    const attachment = result.attachments.find(
      (a) => a.name === AUDIT_ATTACHMENT && a.body,
    )
    if (attachment?.body) {
      this.reports.push(JSON.parse(attachment.body.toString()) as AuditReport)
      return
    }
    if (result.status === 'failed' || result.status === 'timedOut') {
      const project = test.parent.project()?.name ?? ''
      this.broken.push({
        title: `${test.title} · ${project}`,
        error: (result.error?.message ?? result.status).split('\n')[0] ?? '',
      })
    }
  }

  onEnd() {
    const file = process.env['GITHUB_STEP_SUMMARY']
    if (!file) return
    appendFileSync(file, this.markdown())
  }

  private markdown(): string {
    const failing = this.reports.filter((r) => r.failures.length > 0)
    const known = this.reports.filter((r) => r.known.length > 0)
    const fixed = this.reports.filter((r) => r.fixed.length > 0)
    const out: Array<string> = ['## Mise en page téléphone', '']
    if (failing.length === 0 && this.broken.length === 0) {
      out.push(
        `✅ Aucun nouveau problème sur ${this.reports.length} pages mesurées.`,
        '',
      )
    }
    if (failing.length > 0) {
      out.push(
        `❌ **${failing.length} page(s) avec un nouveau problème.** Les captures sont dans l’artefact \`mobile-layout\` du job.`,
        '',
        '| Page | Taille | Thème | Problème | Contrôles en cause |',
        '| --- | --- | --- | --- | --- |',
      )
      for (const r of failing)
        for (const f of r.failures)
          out.push(
            `| \`${cell(r.path)}\` ${cell(r.page)} | ${size(r)} | ${theme(r)} | ${CHECK_NAMES[f.check]} | ${items(f.items)} |`,
          )
      out.push('')
    }
    if (this.broken.length > 0) {
      out.push(
        `⚠️ **${this.broken.length} test(s) arrêté(s) avant la mesure** (une étape ne trouve plus son bouton ?)`,
        '',
      )
      for (const b of this.broken)
        out.push(`- ${cell(b.title)} : \`${cell(b.error)}\``)
      out.push('')
    }
    if (known.length > 0) {
      out.push(
        '<details><summary>' +
          `Déjà connus (mobile-layout.known.ts) : ${known.length} page(s), non bloquants` +
          '</summary>',
        '',
        '| Page | Taille | Thème | Problème | Contrôles en cause |',
        '| --- | --- | --- | --- | --- |',
      )
      for (const r of known)
        for (const f of r.known)
          out.push(
            `| ${cell(r.page)} | ${size(r)} | ${theme(r)} | ${CHECK_NAMES[f.check]} | ${items(f.items)} |`,
          )
      out.push('', '</details>', '')
    }
    if (fixed.length > 0) {
      out.push(
        '🎉 Connus mais passent maintenant (à retirer de `mobile-layout.known.ts` si c’est vrai dans les deux thèmes) :',
        '',
      )
      for (const r of fixed)
        out.push(
          `- ${cell(r.page)} · ${size(r)} · ${theme(r)} : ${r.fixed.map((c) => CHECK_NAMES[c]).join(', ')}`,
        )
      out.push('')
    }
    return out.join('\n')
  }
}
