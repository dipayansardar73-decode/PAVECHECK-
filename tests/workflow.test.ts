import { describe, it, expect } from 'vitest';
import {
  demonstration,
  states,
  evaluate,
  coverage,
  lotStatus,
  transition,
  ncrStages,
  addTest,
  validateLot,
  matchRule,
  failureStats,
} from '../src/model';
import { importCSV, template, csv, parseCSV, validateProject, report } from '../src/io';
describe('Criteria, lots and workflow', () => {
  it('deterministic 80-lot two-carriageway synthetic register', () => {
    const p = demonstration();
    expect(p.lots.length).toBe(80);
    expect(JSON.stringify(p)).toBe(JSON.stringify(demonstration()));
    expect(p.lots.some((l) => !l.constructed)).toBe(true);
  });
  it('DEMO-02 fails 95 and meets 97 inclusive', () => {
    const r = demonstration().rules.find((r) => r.id === 'DEMO-02')!;
    expect(evaluate(95, 'percent', r, '2026-11-20')).toBe(states[1]);
    expect(evaluate(97, 'percent', r, '2026-11-20')).toBe(states[0]);
  });
  it('DEMO-04 fails absorption 2.5', () =>
    expect(evaluate(2.5, 'percent', demonstration().rules[3], '2026-11-20')).toBe(states[1]));
  it('missing invalid unsupported never meets', () => {
    expect(evaluate(null, 'percent', null, '2026-11-20')).toBe(states[2]);
    expect(evaluate(NaN, 'percent', null, '2026-11-20')).toBe(states[3]);
    expect(evaluate(10, 'percent', null, '2026-11-20')).toBe(states[4]);
  });
  it('expired, wrong unit, future rule require review', () => {
    const r = demonstration().rules[0];
    expect(evaluate(10, 'mm', r, '2026-11-20')).toBe(states[5]);
    expect(evaluate(10, 'percent', { ...r, expires: '2026-01-02' }, '2026-11-20')).toBe(states[5]);
    expect(evaluate(10, 'percent', r, '2025-01-01')).toBe(states[5]);
  });
  it('method, profile and condition must match', () => {
    const p = demonstration(),
      l = p.lots.find((l) => l.layer === 'Subgrade')!;
    expect(
      matchRule(p, l, {
        metric: 'CBR',
        method: 'unknown',
        condition: 'soaked',
        material: 'SOIL-A',
        profile: p.profile,
      }),
    ).toBeNull();
    expect(
      matchRule(p, l, {
        metric: 'CBR',
        method: 'training',
        condition: 'unsoaked',
        material: 'SOIL-A',
        profile: p.profile,
      }),
    ).toBeNull();
  });
  it('SAMPLING-01 independent locations exclude retests', () => {
    const p = demonstration(),
      l = p.lots[0];
    l.quantity = 1800;
    l.quantityPerTest = 500;
    p.tests = p.tests.filter((t) => t.lotId === l.id).slice(0, 1);
    const original = p.tests[0];
    p.tests = [
      original,
      { ...original, id: '2', sample: '2', location: '2' },
      { ...original, id: '3', sample: '3', location: '3' },
      { ...original, id: 'retest', sample: 'retest', retestOf: original.id },
    ];
    expect(coverage(p, l)).toMatchObject({
      required: 4,
      completed: 3,
      outstanding: 1,
      percent: 75,
    });
  });
  it('replicates at same location do not increase coverage', () => {
    const p = demonstration(),
      l = p.lots[0];
    const t = p.tests.find((t) => t.lotId === l.id)!;
    p.tests = [t, { ...t, id: 'replicate', sample: 'replicate' }];
    expect(coverage(p, l).completed).toBe(1);
    expect(lotStatus(p, l)).toBe('Evidence / review needed');
  });
  it('WORKFLOW-01 linked passing retest preserves original failure and NCR', () => {
    let p = demonstration();
    const n = p.ncrs[0],
      t = p.tests.find((t) => t.id === n.testId)!;
    p = addTest(p, { ...t, id: 'RETEST', sample: 'RETEST', value: 98, retestOf: t.id });
    p.ncrs[0].retestId = 'RETEST';
    expect(p.tests.find((x) => x.id === t.id)?.evaluation).toBe(states[1]);
    expect(p.tests.find((x) => x.id === 'RETEST')?.evaluation).toBe(states[0]);
    expect(
      lotStatus(
        p,
        p.lots.find((l) => l.id === t.lotId)!,
      ),
    ).toBe('Unresolved NCR');
    for (const stage of ncrStages.slice(1, 7))
      p = transition(p, n.id, stage, 'Reviewer', 'Evidence reviewed');
    expect(p.ncrs[0].status).toBe('Awaiting review');
    expect(p.tests.some((x) => x.id === t.id)).toBe(true);
    p = transition(p, n.id, ncrStages[7], 'Reviewer', 'Closure decision recorded');
    expect(p.ncrs[0].events.length).toBe(8);
  });
  it('cannot skip NCR stages or close without reviewer', () => {
    const p = demonstration();
    expect(() => transition(p, p.ncrs[0].id, ncrStages[7], 'Reviewer', 'Close')).toThrow();
    expect(() => transition(p, p.ncrs[0].id, ncrStages[1], '', '')).toThrow();
  });
  it('new rule version does not rewrite history', () => {
    const p = demonstration(),
      before = JSON.stringify(p.tests);
    p.rules.push({ ...p.rules[0], version: 2, lower: 99 });
    expect(JSON.stringify(p.tests)).toBe(before);
  });
  it('overlapping lot boundaries rejected', () => {
    const p = demonstration();
    expect(() => validateLot(p, { ...p.lots[0], id: 'overlap' })).toThrow();
  });
  it('no constructed green without evidence', () => {
    const p = demonstration();
    p.tests = [];
    expect(lotStatus(p, p.lots[0])).toBe('Not tested');
  });
  it('failure denominator excludes invalid pending no criterion', () => {
    const p = demonstration(),
      t = p.tests[0];
    expect(
      failureStats([
        { ...t, evaluation: states[0] },
        { ...t, evaluation: states[1] },
        { ...t, evaluation: states[2] },
        { ...t, evaluation: states[3] },
        { ...t, evaluation: states[4] },
      ]),
    ).toMatchObject({ n: 2, failed: 1, invalid: 1, pending: 1 });
  });
});
describe('Portable import and report integrity', () => {
  it('CSV fixture imports a reported value', () => {
    const p = importCSV(demonstration(), template);
    expect(p.tests.at(-1)?.provenance).toBe('externally reported');
    expect(p.tests.at(-1)?.evaluation).toBe(states[5]);
  });
  it('duplicate, malformed, missing, negative, unit imports reject atomically', () => {
    const p = demonstration();
    for (const input of [
      template.replace('USER-001', 'T-1'),
      template + '\nmalformed',
      template.replace(',10,percent', ',,percent'),
      template.replace(',10,percent', ',-10,percent'),
      template.replace(',10,percent', ',10,mm'),
    ])
      expect(() => importCSV(p, input)).toThrow();
    expect(p.tests.every((t) => t.id !== 'USER-001')).toBe(true);
  });
  it('invalid dates and out-of-lot chainages rejected', () => {
    expect(() =>
      importCSV(demonstration(), template.replace('2026-11-20', '2026-02-30')),
    ).toThrow();
    expect(() => importCSV(demonstration(), template.replace(',25,L', ',125,L'))).toThrow();
  });
  it('quoted CSV round trip with commas quotes newlines', () => {
    const rows = [{ a: 'one,two', b: 'three"four\nfive' }];
    expect(parseCSV(csv(rows))).toEqual(rows);
  });
  it('CSV spreadsheet formula escaping', () => expect(csv([{ a: '=1+1' }])).toContain("'=1+1"));
  it('full portable JSON validation', () => {
    const p = demonstration();
    expect(validateProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(() => validateProject({ schema: 1 })).toThrow();
  });
  it('JSON rejects duplicates and broken links', () => {
    const p = demonstration();
    p.tests.push({ ...p.tests[0] });
    expect(() => validateProject(p)).toThrow();
  });
  it('self-contained HTML escapes user-supplied text and includes history', () => {
    const p = demonstration();
    p.name = '<script>alert(1)</script>';
    const h = report(p);
    expect(h).not.toContain('<script>');
    expect(h).toContain('&lt;script&gt;');
    expect(h).toContain('corrective-action history');
    expect(h).toContain('<svg');
    expect(h).toContain('Not a signed inspection certificate');
  });
});
