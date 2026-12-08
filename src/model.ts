import { density, validDate, nonnegative, positive, chainage, stats, finite } from './engineering';
export const layers = ['Embankment', 'Subgrade', 'GSB', 'WMM'] as const;
export type Layer = (typeof layers)[number];
export const states = [
  'Meets configured criterion',
  'Does not meet configured criterion',
  'Pending test',
  'Invalid or incomplete result',
  'No applicable criterion',
  'Requires engineering review',
  'Not applicable',
] as const;
export type Evaluation = (typeof states)[number];
export type Rule = {
  id: string;
  version: number;
  profile: string;
  layer: string;
  metric: string;
  unit: string;
  lower: number | null;
  upper: number | null;
  inclusive: boolean;
  method: string;
  condition: string;
  material: string;
  effective: string;
  expires?: string;
  source: string;
  notes: string;
  sampling: string;
};
export type Lot = {
  id: string;
  start: number;
  end: number;
  carriageway: 'L' | 'R';
  layer: Layer;
  source: string;
  material: string;
  constructed: boolean;
  width: number;
  thickness: number;
  date: string;
  quantity: number;
  quantityUnit: string;
  quantityPerTest: number;
  minimum: number;
  requiredMetrics: string[];
  sublot: string;
};
export type Test = {
  id: string;
  sample: string;
  location: string;
  lotId: string;
  chainage: number;
  metric: string;
  unit: string;
  value: number | null;
  date: string;
  source: string;
  lab: string;
  method: string;
  condition: string;
  material: string;
  profile: string;
  provenance: string;
  raw: Record<string, unknown>;
  evaluation: Evaluation;
  rule: Rule | null;
  retestOf?: string;
  invalidReason?: string;
};
export const ncrStages = [
  'Identified',
  'Under investigation',
  'Corrective action proposed',
  'Corrective action recorded',
  'Retest pending',
  'Retest evaluated',
  'Awaiting review',
  'Closed by recorded reviewer action',
];
export type NCR = {
  id: string;
  lotId: string;
  testId: string;
  issue: string;
  action: string;
  responsible: string;
  status: string;
  created: string;
  retestId?: string;
  events: { date: string; status: string; actor: string; comment: string }[];
};
export type Project = {
  schema: 1;
  name: string;
  description: string;
  start: number;
  end: number;
  width: number;
  seed: number;
  provenance: string;
  profile: string;
  lots: Lot[];
  tests: Test[];
  rules: Rule[];
  ncrs: NCR[];
  thickness: Record<string, number>;
  audit: { date: string; message: string }[];
};
export function evaluate(
  value: number | null,
  unit: string,
  rule: Rule | null,
  date: string,
  review = false,
  invalid = false,
): Evaluation {
  if (invalid || (value !== null && !Number.isFinite(value))) return states[3];
  if (value === null) return states[2];
  if (review) return states[5];
  if (!rule) return states[4];
  if (
    unit !== rule.unit ||
    !validDate(date) ||
    date < rule.effective ||
    (rule.expires && date > rule.expires) ||
    (rule.lower === null && rule.upper === null)
  )
    return states[5];
  const ok =
    (rule.lower === null || (rule.inclusive ? value >= rule.lower : value > rule.lower)) &&
    (rule.upper === null || (rule.inclusive ? value <= rule.upper : value < rule.upper));
  return ok ? states[0] : states[1];
}
export function matchRule(
  p: Project,
  lot: Lot,
  t: Pick<Test, 'metric' | 'method' | 'condition' | 'material' | 'profile'>,
) {
  return (
    p.rules
      .filter(
        (r) =>
          r.profile === t.profile &&
          (r.layer === lot.layer ||
            (r.layer === 'Aggregate' && ['GSB', 'WMM'].includes(lot.layer)) ||
            (r.layer === 'Concrete' && ['Slump', 'Compressive strength'].includes(t.metric))) &&
          r.metric === t.metric &&
          (!r.method || r.method === t.method) &&
          (!r.condition || r.condition === t.condition) &&
          (!r.material || r.material === t.material),
      )
      .sort((a, b) => b.version - a.version)[0] ?? null
  );
}
export function required(l: Lot) {
  if (!l.constructed) return 0;
  positive(l.quantityPerTest);
  nonnegative(l.quantity, l.minimum);
  return Math.max(l.minimum, Math.ceil(l.quantity / l.quantityPerTest));
}
export function coverage(p: Project, l: Lot) {
  const all = p.tests.filter(
      (t) => t.lotId === l.id && !t.retestOf && l.requiredMetrics.includes(t.metric),
    ),
    valid = all.filter(
      (t) =>
        t.value !== null && ![states[2], states[3]].includes(t.evaluation as (typeof states)[2]),
    );
  const locations = new Set(valid.map((t) => t.location));
  const need = required(l);
  return {
    required: need,
    completed: locations.size,
    pending: all.filter((t) => t.evaluation === states[2]).length,
    invalid: all.filter((t) => t.evaluation === states[3]).length,
    outstanding: Math.max(0, need - locations.size),
    percent: need ? Math.min(100, (100 * locations.size) / need) : 0,
  };
}
export function lotStatus(p: Project, l: Lot) {
  if (!l.constructed) return 'Not constructed';
  const ts = p.tests.filter((t) => t.lotId === l.id && l.requiredMetrics.includes(t.metric));
  if (p.ncrs.some((n) => n.lotId === l.id && n.status !== ncrStages[7])) return 'Unresolved NCR';
  if (
    ts.some(
      (t) =>
        t.evaluation === states[1] &&
        !p.ncrs.some((n) => n.testId === t.id && n.status === ncrStages[7]),
    )
  )
    return 'Nonconforming';
  if (!ts.length) return 'Not tested';
  if (
    l.source === 'Unknown source' ||
    coverage(p, l).outstanding ||
    l.requiredMetrics.some((m) => !ts.some((t) => t.metric === m && t.evaluation === states[0])) ||
    ts.some((t) => ![states[0], states[1], states[6]].includes(t.evaluation as (typeof states)[0]))
  )
    return 'Evidence / review needed';
  return 'Ready for review';
}
export function validateLot(p: Project, l: Lot, existingId?: string) {
  if (!l.id.trim() || p.lots.some((x) => x.id === l.id && x.id !== existingId))
    throw Error('Unique lot ID required.');
  if (l.start < p.start || l.end > p.end || l.end <= l.start)
    throw Error('Lot range must be within the project.');
  if (!layers.includes(l.layer)) throw Error('Unknown layer.');
  if (
    p.lots.some(
      (x) =>
        x.id !== existingId &&
        x.layer === l.layer &&
        x.carriageway === l.carriageway &&
        x.start < l.end &&
        l.start < x.end,
    )
  )
    throw Error('Overlapping lot in the same layer and carriageway.');
  positive(l.width, l.thickness, l.quantityPerTest);
  nonnegative(l.quantity, l.minimum);
  if (!validDate(l.date)) throw Error('Valid construction date required.');
}
export function validateTest(p: Project, t: Test) {
  finite(t.chainage);
  const lot = p.lots.find((l) => l.id === t.lotId);
  if (!lot) throw Error('Unknown construction lot.');
  if (!lot.constructed) throw Error('Lot is not constructed.');
  if (!t.id || p.tests.some((x) => x.id === t.id)) throw Error('Duplicate or missing test ID.');
  if (!t.sample || p.tests.some((x) => x.sample === t.sample))
    throw Error('Duplicate or missing sample ID; use specimen groups for replicates.');
  if (!t.location || !t.method || !t.lab || !t.source || !t.material)
    throw Error('Location, method, material, source and laboratory required.');
  if (t.material !== lot.material || t.source !== lot.source)
    throw Error('Material and source must match the selected lot.');
  if (!validDate(t.date) || t.date < lot.date)
    throw Error('Test date must be valid and not precede construction.');
  if (t.chainage < lot.start || t.chainage >= lot.end)
    throw Error('Sample chainage must lie inside the lot.');
  const unit =
    t.metric === 'Slump'
      ? 'mm'
      : t.metric === 'Compressive strength'
        ? 'MPa'
        : t.metric === 'Proctor compaction'
          ? 'kg/m³'
          : 'percent';
  if (t.unit !== unit) throw Error('Inconsistent test unit.');
  if (t.value !== null) nonnegative(t.value);
  if (t.metric === 'CBR' && !['soaked', 'unsoaked'].includes(t.condition))
    throw Error('Specify soaked or unsoaked condition.');
  if (t.retestOf) {
    const orig = p.tests.find((x) => x.id === t.retestOf);
    if (!orig || orig.lotId !== t.lotId || orig.metric !== t.metric || orig.material !== t.material)
      throw Error('Retest must match original lot, metric and material.');
  }
  if (
    t.metric === 'Relative compaction' &&
    t.provenance === 'calculated' &&
    (!t.raw.mddRef ||
      !t.raw.mddMaterial ||
      t.raw.mddMaterial !== t.material ||
      !t.raw.compactionMethod)
  )
    throw Error('Compatible material and documented MDD method required.');
  if (t.metric === 'Relative compaction' && t.provenance === 'calculated') {
    const ref = p.tests.find((r) => r.id === t.raw.mddRef && r.metric === 'Proctor compaction');
    if (
      !ref ||
      ref.material !== t.material ||
      ref.raw.compactionMethod !== t.raw.compactionMethod ||
      ref.value !== t.raw.mdd
    )
      throw Error(
        'MDD reference must exist and match material, compaction method and adopted value.',
      );
  }
}
export function addTest(p: Project, t: Test) {
  validateTest(p, t);
  const lot = p.lots.find((l) => l.id === t.lotId)!;
  t.rule = matchRule(p, lot, t);
  t.evaluation = evaluate(
    t.value,
    t.unit,
    t.rule,
    t.date,
    t.metric === 'Relative compaction' && (t.value ?? 0) > 100,
    !!t.invalidReason,
  );
  return {
    ...p,
    tests: [...p.tests, t],
    audit: [...p.audit, { date: new Date().toISOString(), message: `Recorded ${t.id}` }],
  };
}
export function transition(p: Project, id: string, status: string, actor: string, comment: string) {
  if (!actor.trim() || !comment.trim()) throw Error('Reviewer/role and comments required.');
  if (!ncrStages.includes(status)) throw Error('Unknown workflow state.');
  const n = p.ncrs.find((n) => n.id === id);
  if (!n) throw Error('Unknown NCR.');
  const old = ncrStages.indexOf(n.status),
    next = ncrStages.indexOf(status);
  if (next !== old + 1) throw Error('Advance one workflow stage at a time.');
  if (next >= 3 && !n.action.trim())
    throw Error('Corrective action must be recorded before advancing.');
  if (next >= 5) {
    const retest = p.tests.find((t) => t.id === n.retestId);
    if (!retest || retest.retestOf !== n.testId)
      throw Error('A linked, evaluated retest is required.');
    if (retest.evaluation !== states[0])
      throw Error('Retest does not meet its configured criterion.');
  }
  return {
    ...p,
    ncrs: p.ncrs.map((x) =>
      x.id === id
        ? {
            ...x,
            status,
            events: [...x.events, { date: new Date().toISOString(), status, actor, comment }],
          }
        : x,
    ),
  };
}
export function demonstration(): Project {
  const p: Project = {
    schema: 1,
    name: 'Karnataka Highway Quality Control',
    description: 'Synthetic training corridor · 1,000 m · two carriageways',
    start: 0,
    end: 1000,
    width: 10,
    seed: 748,
    provenance: 'Deterministic synthetic training data; no contractor, NHAI or laboratory records.',
    profile: 'Illustrative training criteria',
    lots: [],
    tests: [],
    rules: [],
    ncrs: [],
    thickness: {
      Embankment: 500,
      Subgrade: 300,
      GSB: 200,
      WMM: 250,
      'Bituminous base': 100,
      'Wearing course': 40,
    },
    audit: [],
  };
  const defs: [string, string, string, number | null, number | null][] = [
    ['DEMO-01', 'Subgrade', 'CBR', 8, null],
    ['DEMO-02', 'Subgrade', 'Relative compaction', 97, null],
    ['DEMO-03', 'Embankment', 'Relative compaction', 95, null],
    ['DEMO-04', 'Aggregate', 'Water absorption', null, 2],
    ['DEMO-05', 'Aggregate', 'Combined shape index', null, 30],
    ['DEMO-06', 'Concrete', 'Slump', 75, 100],
  ];
  p.rules = defs.map(([id, layer, metric, lower, upper]) => ({
    id,
    layer,
    metric,
    lower,
    upper,
    version: 1,
    profile: p.profile,
    unit: metric === 'Slump' ? 'mm' : 'percent',
    inclusive: true,
    method: 'training',
    condition: metric === 'CBR' ? 'soaked' : '',
    material: '',
    effective: '2026-01-01',
    source: 'Synthetic brief §15; illustrative limits only',
    notes: 'Not a formal standards profile.',
    sampling: 'Illustrative: one independent location per 500 m²',
  }));
  for (const carriageway of ['L', 'R'] as const)
    for (const [li, layer] of layers.entries())
      for (let i = 0; i < 10; i++) {
        const constructed = i < (li === 0 ? 10 : li === 1 ? 9 : li === 2 ? 7 : 4);
        const l: Lot = {
          id: `${carriageway}-${layer.slice(0, 3).toUpperCase()}-${String(i + 1).padStart(2, '0')}`,
          start: i * 100,
          end: (i + 1) * 100,
          carriageway,
          layer,
          source: i === 6 ? 'Unknown source' : li < 2 ? 'Borrow area A' : 'Quarry B',
          material: li < 2 ? 'SOIL-A' : 'AGG-B',
          constructed,
          width: 10,
          thickness: p.thickness[layer],
          date: '2026-11-10',
          quantity: constructed ? 1000 : 0,
          quantityUnit: 'm²',
          quantityPerTest: 500,
          minimum: 0,
          requiredMetrics:
            layer === 'Subgrade'
              ? ['Relative compaction', 'CBR']
              : li === 0
                ? ['Relative compaction']
                : ['Water absorption', 'Combined shape index'],
          sublot: `${carriageway}-${i + 1}`,
        };
        p.lots.push(l);
        if (!constructed) continue;
        for (let j = 0; j < 2; j++) {
          if ((i + li + j + (carriageway === 'R' ? 1 : 0)) % 11 === 7) continue;
          const metrics =
            li < 2
              ? ['Relative compaction', ...(layer === 'Subgrade' && j === 0 ? ['CBR'] : [])]
              : ['Water absorption', 'Combined shape index'];
          for (const metric of metrics) {
            const fail =
              (i === 3 && layer === 'Subgrade' && j === 0) ||
              (i === 1 && layer === 'WMM' && j === 0);
            const invalid = i === 4 && layer === 'GSB' && j === 0;
            const value =
              metric === 'Relative compaction'
                ? fail
                  ? 95
                  : 97 + ((i + j) % 3) * 0.45
                : metric === 'CBR'
                  ? 10
                  : metric === 'Water absorption'
                    ? fail
                      ? 2.5
                      : 1.2 + ((i + j) % 4) * 0.1
                    : 27;
            const raw =
              metric === 'Relative compaction'
                ? {
                    wetKg: (value / 100) * 2000 * 0.001 * 1.1,
                    volumeM3: 0.001,
                    moisture: 10,
                    mdd: 2000,
                    mddRef: 'LAB-MDD-SOIL-A',
                    mddMaterial: 'SOIL-A',
                    compactionMethod: 'Modified training',
                    dryDensity: density((value / 100) * 2000 * 0.001 * 1.1, 0.001, 10, 2000).dry,
                  }
                : metric === 'CBR'
                  ? {
                      points: [
                        { x: 0, y: 0 },
                        { x: 2.5, y: 1.344 },
                        { x: 5, y: 1.6128 },
                      ],
                      referenceLoads: [13.44, 20.16],
                      adoption: 'training-2.5',
                    }
                  : metric === 'Water absorption'
                    ? { dry: 2000, ssd: 2000 * (1 + value / 100) }
                    : { eligible: 1000, flaky: 180, elongatedNonflaky: 90 };
            const t: Test = {
              id: `T-${p.tests.length + 1}`,
              sample: `S-${p.tests.length + 1}`,
              location: `${l.id}-P${j + 1}`,
              lotId: l.id,
              chainage: l.start + 25 + j * 50,
              metric,
              unit: 'percent',
              value: invalid ? null : value,
              date: `2026-11-${String(15 + i).padStart(2, '0')}`,
              source: l.source,
              lab: 'Training laboratory',
              method: 'training',
              condition: metric === 'CBR' ? 'soaked' : '',
              material: l.material,
              profile: p.profile,
              provenance: 'calculated',
              raw,
              evaluation: states[2],
              rule: null,
              ...(invalid ? { invalidReason: 'Original weighing sheet incomplete' } : {}),
            };
            t.rule = matchRule(p, l, t);
            t.evaluation = evaluate(t.value, t.unit, t.rule, t.date, false, invalid);
            p.tests.push(t);
            if (t.evaluation === states[1])
              p.ncrs.push({
                id: `NCR-${String(p.ncrs.length + 1).padStart(3, '0')}`,
                lotId: l.id,
                testId: t.id,
                issue: `${metric}: ${value}% does not meet illustrative criterion.`,
                action:
                  'Investigate material and workmanship; record corrective action and obtain a linked retest.',
                responsible: 'Site engineer',
                status: ncrStages[0],
                created: t.date,
                events: [
                  {
                    date: t.date,
                    status: ncrStages[0],
                    actor: 'Synthetic data generator',
                    comment: 'Original result retained.',
                  },
                ],
              });
          }
        }
      }
  const pendingLot = p.lots.find((l) => l.id === 'L-WMM-04')!;
  p.tests.push({
    id: 'PENDING-01',
    sample: 'PENDING-SAMPLE-01',
    location: pendingLot.id + '-P1',
    lotId: pendingLot.id,
    chainage: 325,
    metric: 'Water absorption',
    unit: 'percent',
    value: null,
    date: '2026-11-20',
    source: pendingLot.source,
    lab: 'Training laboratory',
    method: 'training',
    condition: '',
    material: pendingLot.material,
    profile: p.profile,
    provenance: 'pending inspection',
    raw: { reason: 'Sample collected; oven-dry weighing awaited' },
    evaluation: states[2],
    rule: null,
  });
  const concreteLot = p.lots.find((l) => l.id === 'L-EMB-01')!;
  [28, 30, 32, 24].forEach((v, i) =>
    p.tests.push({
      id: `CUBE-${i + 1}`,
      sample: `CONC-SPEC-${i + 1}`,
      location: 'CULVERT-C1',
      lotId: concreteLot.id,
      chainage: 25,
      metric: 'Compressive strength',
      unit: 'MPa',
      value: v,
      date: i === 3 ? '2026-11-17' : '2026-12-08',
      source: concreteLot.source,
      lab: 'Training laboratory',
      method: 'training',
      condition: i === 3 ? '7-day' : '28-day',
      material: concreteLot.material,
      profile: p.profile,
      provenance: 'calculated',
      raw: {
        batch: 'BATCH-C1',
        group: i === 3 ? 'C1-7' : 'C1-28',
        structure: 'Culvert C1 headwall',
        cast: '2026-11-10',
        loadKN: v * 22.5,
        xMM: 150,
        yMM: 150,
        failure: 'Normal',
      },
      evaluation: states[4],
      rule: null,
    }),
  );
  p.tests.push({
    id: 'LAB-MDD-SOIL-A',
    sample: 'LAB-SOIL-A-REFERENCE',
    location: 'BORROW-A-LAB',
    lotId: concreteLot.id,
    chainage: 25,
    metric: 'Proctor compaction',
    unit: 'kg/m³',
    value: 2000,
    date: '2026-11-15',
    source: concreteLot.source,
    lab: 'Training laboratory',
    method: 'training',
    condition: 'Modified training',
    material: 'SOIL-A',
    profile: p.profile,
    provenance: 'calculated',
    raw: {
      compactionMethod: 'Modified training',
      omc: 10,
      adoptedMdd: 2000,
      document: 'Synthetic reference laboratory sheet; not a certificate',
      trials: [6, 8, 10, 12, 14].map((w, i) => ({
        w,
        empty: 4,
        wet: 4 + [1800, 1950, 2000, 1950, 1800][i] * (1 + w / 100) * 0.001,
        volume: 0.001,
      })),
    },
    evaluation: states[4],
    rule: null,
  });
  const pendingNcr = p.ncrs.at(-1)!;
  pendingNcr.status = ncrStages[4];
  pendingNcr.events = ncrStages.slice(0, 5).map((status) => ({
    date: '2026-11-25',
    status,
    actor: 'Synthetic site engineer',
    comment: 'Synthetic workflow example; corrective action recorded, retest awaited.',
  }));
  return p;
}
export function failureStats(ts: Test[]) {
  const evaluated = ts.filter((t) =>
    [states[0], states[1]].includes(t.evaluation as (typeof states)[0]),
  );
  return {
    n: evaluated.length,
    failed: evaluated.filter((t) => t.evaluation === states[1]).length,
    pending: ts.filter((t) => t.evaluation === states[2]).length,
    invalid: ts.filter((t) => t.evaluation === states[3]).length,
    mean: stats(evaluated.map((t) => t.value!)).mean,
    sd: stats(evaluated.map((t) => t.value!)).sd,
  };
}
export function lotLabel(l: Lot) {
  return `${chainage(l.start)}–${chainage(l.end)} · ${l.carriageway} · ${l.layer}`;
}
