import { describe, expect, it } from 'vitest'
import type { CryptoMovementKind } from '#/database/schema/domain-enums'
import { joinShiftedLegs, type LegView, type TimedGroup } from './shifted-legs'

/** Synthetic lines only. */
type Line = LegView & { id: string }

const at = (time: string) => Date.parse(`2025-01-12T${time}Z`)
const line = (
  id: string,
  kind: CryptoMovementKind,
  asset: string,
  quantity: bigint,
): Line => ({ id, kind, asset, quantity })
const group = (time: string, ...lines: Line[]): TimedGroup<Line> => ({
  at: at(time),
  lines,
})
const ids = (groups: TimedGroup<Line>[]) =>
  groups.map((g) => g.lines.map((l) => l.id))
const join = (groups: TimedGroup<Line>[]) => joinShiftedLegs(groups, (l) => l)

describe('joinShiftedLegs (#900)', () => {
  it('joins the two legs of a convert one second apart, at the first', () => {
    const joined = join([
      group('12:00:08', line('in', 'convert', 'BTC', 1n)),
      group('12:00:09', line('out', 'convert', 'PENDLE', -338n)),
    ])
    expect(ids(joined)).toEqual([['in', 'out']])
    expect(joined[0].at).toBe(at('12:00:08'))
  })

  it('joins a trade whose fee sits with one leg', () => {
    const joined = join([
      group(
        '12:00:08',
        line('spend', 'buy', 'EUR', -100n),
        line('fee', 'fee', 'EUR', -1n),
      ),
      group('12:00:09', line('buy', 'buy', 'BTC', 1n)),
    ])
    expect(ids(joined)).toEqual([['spend', 'fee', 'buy']])
  })

  it('never merges two converts a few seconds apart, each complete', () => {
    const joined = join([
      group(
        '12:00:08',
        line('a-out', 'convert', 'ETH', -1n),
        line('a-in', 'convert', 'BTC', 1n),
      ),
      group(
        '12:00:09',
        line('b-out', 'convert', 'SOL', -1n),
        line('b-in', 'convert', 'BTC', 1n),
      ),
    ])
    expect(ids(joined)).toEqual([
      ['a-out', 'a-in'],
      ['b-out', 'b-in'],
    ])
  })

  it('pairs two shifted converts in a row each with its own leg', () => {
    const joined = join([
      group('12:00:08', line('a-in', 'convert', 'BTC', 1n)),
      group('12:00:09', line('a-out', 'convert', 'ETH', -1n)),
      group('12:00:10', line('b-in', 'convert', 'BTC', 1n)),
      group('12:00:11', line('b-out', 'convert', 'SOL', -1n)),
    ])
    expect(ids(joined)).toEqual([
      ['a-in', 'a-out'],
      ['b-in', 'b-out'],
    ])
  })

  it('leaves legs too far apart, in the same direction, of one ticker or of two families', () => {
    expect(
      ids(
        join([
          group('12:00:08', line('in', 'convert', 'BTC', 1n)),
          group('12:00:11', line('out', 'convert', 'ETH', -1n)),
        ]),
      ),
    ).toEqual([['in'], ['out']])
    expect(
      ids(
        join([
          group('12:00:08', line('a', 'convert', 'BTC', -1n)),
          group('12:00:09', line('b', 'convert', 'ETH', -1n)),
        ]),
      ),
    ).toEqual([['a'], ['b']])
    expect(
      ids(
        join([
          group('12:00:08', line('a', 'convert', 'BTC', -1n)),
          group('12:00:09', line('b', 'convert', 'BTC', 1n)),
        ]),
      ),
    ).toEqual([['a'], ['b']])
    expect(
      ids(
        join([
          group('12:00:08', line('buy', 'buy', 'SOL', 1n)),
          group('12:00:09', line('out', 'convert', 'ETH', -1n)),
          group('12:00:10', line('in', 'convert', 'BTC', 1n)),
        ]),
      ),
    ).toEqual([['buy'], ['out', 'in']])
  })

  it('leaves a withdrawal or a deposit alone', () => {
    expect(
      ids(
        join([
          group('12:00:08', line('w', 'withdrawal', 'BTC', -1n)),
          group('12:00:09', line('in', 'convert', 'ETH', 1n)),
        ]),
      ),
    ).toEqual([['w'], ['in']])
  })
})
