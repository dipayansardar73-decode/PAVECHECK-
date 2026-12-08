import { describe, it, expect } from 'vitest';
import * as E from '../src/engineering';
describe('Independent brief benchmarks', () => {
  it('MOISTURE-01', () =>
    expect(E.moisture(30, 162, 150)).toEqual({ water: 12, dry: 120, value: 10 }));
  it('DENSITY-01', () => {
    const r = E.density(2.09, 0.001, 10, 2000);
    expect(r.bulk).toBeCloseTo(2090);
    expect(r.dry).toBeCloseTo(1900);
    expect(r.value).toBeCloseTo(95);
  });
  it('SAND-01', () => {
    const r = E.sandDensity(2, 0.5, 1500, 2.09, 10, 2000);
    expect(r.volume).toBe(0.001);
    expect(r.value).toBeCloseTo(95);
  });
  it('PROCTOR-01', () => {
    const r = E.proctor(
      [6, 8, 10, 12, 14].map((w, i) => ({
        w,
        empty: 4,
        wet: 4 + [1800, 1950, 2000, 1950, 1800][i] * (1 + w / 100) * 0.001,
        volume: 0.001,
      })),
    );
    expect(r.observed.x).toBe(10);
    expect(r.observed.y).toBeCloseTo(2000);
    expect(r.fitted?.x).toBeCloseTo(10);
    expect(r.fitted?.y).toBeCloseTo(2000);
  });
  it('CBR-01', () => {
    const r = E.cbr(
      [
        { x: 0, y: 0 },
        { x: 2.5, y: 1.344 },
        { x: 5, y: 1.6128 },
      ],
      13.44,
      20.16,
      'training-2.5',
    );
    expect(r.c25).toBeCloseTo(10);
    expect(r.c5).toBeCloseTo(8);
    expect(r.value).toBeCloseTo(10);
  });
  it('CBR reverse result requires review', () => {
    const r = E.cbr(
      [
        { x: 0, y: 0 },
        { x: 2.5, y: 1 },
        { x: 5, y: 4 },
      ],
      13.44,
      20.16,
      'training-2.5',
    );
    expect(r.value).toBeNull();
    expect(r.review).toBe(true);
  });
  it('CBR without selected method requires review', () =>
    expect(
      E.cbr([
        { x: 0, y: 0 },
        { x: 2.5, y: 1.344 },
        { x: 5, y: 1.6128 },
      ]).value,
    ).toBeNull());
  it('SIEVE-01', () => {
    const r = E.sieve(1000, [
      { sieve: 20, mass: 0 },
      { sieve: 10, mass: 200 },
      { sieve: 4.75, mass: 300 },
      { sieve: 2.36, mass: 250 },
      { sieve: 0.075, mass: 200 },
      { sieve: null, mass: 50 },
    ]);
    expect(r.table.slice(0, -1).map((r) => r.passing)).toEqual([100, 80, 50, 25, 5]);
    expect(r.recovery).toBe(100);
    expect(r.valid).toBe(true);
  });
  it('SHAPE-01', () => {
    const r = E.shape(1000, 180, 90);
    expect(r.fi).toBe(18);
    expect(r.combined).toBe(27);
  });
  it('independent populations are not combined', () =>
    expect(E.shape(1000, 180, 90, false, 500).combined).toBeNull());
  it('ABSORPTION-01', () => expect(E.absorption(2050, 2000)).toBe(2.5));
  it('IMPACT-01', () => expect(E.fines(300, 60)).toBe(20));
  it('CRUSHING-01', () => expect(E.fines(3000, 700)).toBeCloseTo(23.333333));
  it('ABRASION-01', () => expect(E.abrasion(3000, 2400)).toBe(20));
  it('CONCRETE-01', () => {
    const r = E.cube(675, 150, 150, '2026-11-10', '2026-12-08');
    expect(r.value).toBe(30);
    expect(r.age).toBe(28);
  });
  it('CONCRETE-02', () => {
    const values = [630, 675, 720].map(
      (load) => E.cube(load, 150, 150, '2026-11-10', '2026-12-08').value,
    );
    expect(values).toEqual([28, 30, 32]);
    expect(E.stats(values)).toEqual({ n: 3, mean: 30, sd: 2 });
  });
  it('slump collapse has no valid numerical result', () =>
    expect(E.slump(90, 'Collapse')).toEqual({ value: null, review: true }));
  it('true slump', () => expect(E.slump(90, 'True').value).toBe(90));
  it('optional air voids', () => expect(E.airVoids(2.4, 2.5)).toBeCloseTo(4));
});
describe('Engineering guards', () => {
  it.each([
    [30, 100, 110],
    [30, 162, 30],
    [-1, 2, 1],
    [30, NaN, 150],
  ])('rejects invalid moisture %s %s %s', (a, b, c) => expect(() => E.moisture(a, b, c)).toThrow());
  it.each([
    [2, 0, 10, 2000],
    [2, 0.001, -1, 2000],
    [2, 0.001, 10, 0],
    [NaN, 0.001, 10, 2000],
  ])('rejects invalid density %s %s %s %s', (a, b, c, d) =>
    expect(() => E.density(a, b, c, d)).toThrow(),
  );
  it('over 100 percent raises investigation', () =>
    expect(E.density(2.5, 0.001, 10, 2000).review).toBe(true));
  it('invalid sand calibration', () =>
    expect(() => E.sandDensity(0.5, 0.5, 1500, 2, 10, 2000)).toThrow());
  it('unbracketed peak not fitted', () =>
    expect(
      E.proctor([
        { w: 6, empty: 4, wet: 6, volume: 0.001 },
        { w: 8, empty: 4, wet: 6.2, volume: 0.001 },
      ]).fitted,
    ).toBeNull());
  it('CBR interpolation inside range', () =>
    expect(
      E.interpolate(
        [
          { x: 0, y: 0 },
          { x: 5, y: 10 },
        ],
        2.5,
      ),
    ).toBe(5));
  it('no extrapolation', () =>
    expect(() =>
      E.interpolate(
        [
          { x: 0, y: 0 },
          { x: 2, y: 2 },
        ],
        5,
      ),
    ).toThrow());
  it('no duplicate penetrations', () =>
    expect(() =>
      E.interpolate(
        [
          { x: 0, y: 0 },
          { x: 0, y: 2 },
        ],
        0,
      ),
    ).toThrow());
  it('mass mismatch invalidates sieve, without renormalising', () => {
    const r = E.sieve(1000, [
      { sieve: 10, mass: 500 },
      { sieve: null, mass: 200 },
    ]);
    expect(r.valid).toBe(false);
    expect(r.table[0].passing).toBe(50);
  });
  it('rejects pan at zero opening', () =>
    expect(() => E.sieve(100, [{ sieve: 0, mass: 100 }])).toThrow());
  it('rejects combined double counting', () => expect(() => E.shape(1000, 800, 400)).toThrow());
  it('rejects SSD below dry', () => expect(() => E.absorption(1900, 2000)).toThrow());
  it('rejects fines over original', () => expect(() => E.fines(300, 400)).toThrow());
  it('rejects abrasion retained above original', () =>
    expect(() => E.abrasion(300, 400)).toThrow());
  it('rejects negative cube age', () =>
    expect(() => E.cube(675, 150, 150, '2026-12-08', '2026-11-10')).toThrow());
  it('rejects invalid dates', () => expect(E.validDate('2026-02-30')).toBe(false));
  it('chainage parsing and rendering', () => {
    expect(E.parseChainage('89+900')).toBe(89900);
    expect(E.chainage(1250)).toBe('1+250');
    expect(() => E.parseChainage('1+2500')).toThrow();
  });
  it('repeatable locations within range', () => {
    const a = E.randomPositions(748, 100, 200, 5);
    expect(a).toEqual(E.randomPositions(748, 100, 200, 5));
    expect(a.every((x) => x >= 100 && x < 200)).toBe(true);
  });
});
