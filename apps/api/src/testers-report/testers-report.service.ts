import { Injectable } from '@nestjs/common'
import { FEEDBACK_KINDS } from '@capi/shared/feedback'
import {
  USAGE_CAUSES,
  USAGE_GESTURES,
  USAGE_PLACES,
  USAGE_SCREENS,
} from '@capi/shared/usage'
import {
  baseOf,
  blocksOf,
  countedOf,
  gesturesOf,
  journeyOf,
  readingOf,
  screensOf,
  testersOf,
  timeOf,
  type UsageFigures,
} from '@capi/shared/usage-reading'
import { AdminUsageService } from '#/admin'
import { parisToday } from '#/common/calendar'
import { AdminFeedbackService } from '#/feedback'
import { ReportAccessService } from './report-access.service'
import type { TestersReportDto } from './testers-report.dto'

/**
 * What the admin site shows, for the owner's Claude (#1701): the words the
 * testers sent and their figures as counts. Built field by field, so a first
 * name, an id or a picture never gets in.
 */
@Injectable()
export class TestersReportService {
  constructor(
    private readonly access: ReportAccessService,
    private readonly usage: AdminUsageService,
    private readonly feedback: AdminFeedbackService,
  ) {}

  async read(readerId: string): Promise<TestersReportDto> {
    const adminId = await this.access.adminFor(readerId)
    const figures = await this.usage.read()
    const sent = await this.feedback.list(adminId)
    return {
      ...reportOf(figures),
      feedback: sent.map((one) => ({
        kind: FEEDBACK_KINDS[one.kind],
        text: one.text,
        hasPicture: one.hasPicture,
        page: one.screen && USAGE_SCREENS[one.screen],
        place: USAGE_PLACES[one.platform],
        device: one.device,
        appVersion: one.appVersion,
        state: one.state,
        sentOn: parisToday(new Date(one.sentAt)),
      })),
    }
  }
}

function reportOf(figures: UsageFigures): Omit<TestersReportDto, 'feedback'> {
  const { today } = figures
  const testers = testersOf(figures)
  const base = countedOf(testers).length
  return {
    today,
    testers: testers.length,
    counted: base,
    readings: [
      readingOf('active', testers, today),
      ...journeyOf(testers, today),
    ].map((reading) => ({
      did: reading.did,
      people: reading.yes.length,
      base: baseOf(reading),
      goal: reading.goal,
    })),
    minutes: timeOf(testers),
    blocks: blocksOf(figures, testers).map(({ name, who, times, causes }) => ({
      name,
      people: who.length,
      times,
      causes: causes.map(({ cause, screen, times: often }) => ({
        cause: USAGE_CAUSES[cause],
        page: USAGE_SCREENS[screen],
        times: often,
      })),
    })),
    pages: screensOf(figures, base).map(({ name, people }) => ({
      name: USAGE_SCREENS[name],
      people,
    })),
    gestures: gesturesOf(figures, base).map(({ name, people }) => ({
      name: USAGE_GESTURES[name],
      people,
    })),
  }
}
