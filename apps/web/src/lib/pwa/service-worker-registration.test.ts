import { describe, expect, it } from 'vitest'
import {
  CHECK_EVERY_MS,
  MIN_CHECK_GAP_MS,
  shouldCheckForUpdate,
  shouldRegisterServiceWorker,
  shouldReloadOnControllerChange,
  waitingWorkerAction,
} from './service-worker-registration'

describe('shouldRegisterServiceWorker', () => {
  it('registers only in production, on a secure context, when supported', () => {
    expect(
      shouldRegisterServiceWorker({
        production: true,
        secureContext: true,
        supported: true,
      }),
    ).toBe(true)
  })

  it.each([
    { production: false, secureContext: true, supported: true },
    { production: true, secureContext: false, supported: true },
    { production: true, secureContext: true, supported: false },
  ])('does not register when %o', (env) => {
    expect(shouldRegisterServiceWorker(env)).toBe(false)
  })
})

describe('waitingWorkerAction', () => {
  it('does nothing on the first install (no controller)', () => {
    expect(
      waitingWorkerAction({
        controlled: false,
        pageBuild: 'b2',
        workerBuild: 'b2',
      }),
    ).toBe('none')
  })

  it('activates silently a worker of the version the page already runs', () => {
    expect(
      waitingWorkerAction({
        controlled: true,
        pageBuild: 'b2',
        workerBuild: 'b2',
      }),
    ).toBe('activate')
  })

  it('offers a newer version', () => {
    expect(
      waitingWorkerAction({
        controlled: true,
        pageBuild: 'b1',
        workerBuild: 'b2',
      }),
    ).toBe('offer')
  })

  it('offers a worker that does not tell its version', () => {
    expect(
      waitingWorkerAction({
        controlled: true,
        pageBuild: 'b1',
        workerBuild: null,
      }),
    ).toBe('offer')
  })
})

describe('shouldReloadOnControllerChange', () => {
  const base = { clicked: false, hadController: true, pageBuild: 'b1' }

  it('reloads after « Recharger », whatever the versions', () => {
    expect(
      shouldReloadOnControllerChange({
        ...base,
        clicked: true,
        hadController: false,
        workerBuild: 'b1',
      }),
    ).toBe(true)
  })

  it('never reloads on the first install', () => {
    expect(
      shouldReloadOnControllerChange({
        ...base,
        hadController: false,
        workerBuild: 'b2',
      }),
    ).toBe(false)
  })

  it('does not reload a page that already runs the new version', () => {
    expect(shouldReloadOnControllerChange({ ...base, workerBuild: 'b1' })).toBe(
      false,
    )
  })

  it('reloads a page older than the new controller', () => {
    expect(shouldReloadOnControllerChange({ ...base, workerBuild: 'b2' })).toBe(
      true,
    )
  })

  it('reloads when the new controller does not tell its version', () => {
    expect(shouldReloadOnControllerChange({ ...base, workerBuild: null })).toBe(
      true,
    )
  })
})

describe('shouldCheckForUpdate', () => {
  const lastCheck = 1_000_000

  it('checks on each return to the app, not only once an hour', () => {
    expect(
      shouldCheckForUpdate({
        visible: true,
        now: lastCheck + MIN_CHECK_GAP_MS,
        lastCheck,
      }),
    ).toBe(true)
  })

  it('does not check twice within a few seconds', () => {
    expect(
      shouldCheckForUpdate({
        visible: true,
        now: lastCheck + MIN_CHECK_GAP_MS - 1,
        lastCheck,
      }),
    ).toBe(false)
  })

  it('does not check while the app is in the background', () => {
    expect(
      shouldCheckForUpdate({
        visible: false,
        now: lastCheck + CHECK_EVERY_MS,
        lastCheck,
      }),
    ).toBe(false)
  })
})
