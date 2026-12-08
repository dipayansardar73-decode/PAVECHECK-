import { useState } from 'react';
import * as E from './engineering';
import { Project, Test, states, addTest, lotLabel } from './model';
import { Chart } from './components';
type Field = [string, string, number | string];
const forms: Record<string, Field[]> = {
  'Moisture content': [
    ['m1', 'Empty container (g)', 30],
    ['m2', 'Container + wet soil (g)', 162],
    ['m3', 'Container + dry soil (g)', 150],
  ],
  'Relative compaction': [
    ['wet', 'Wet soil mass (kg)', 2.09],
    ['volume', 'Cutter volume (m³)', 0.001],
    ['w', 'Moisture (%)', 10],
    ['mdd', 'Reference MDD (kg/m³)', 2000],
  ],
  'Sand replacement': [
    ['discharged', 'Discharged sand (kg)', 2],
    ['cone', 'Cone correction (kg)', 0.5],
    ['sand', 'Calibrated sand density (kg/m³)', 1500],
    ['wet', 'Wet soil mass (kg)', 2.09],
    ['w', 'Moisture (%)', 10],
    ['mdd', 'Reference MDD (kg/m³)', 2000],
  ],
  'Proctor compaction': [],
  CBR: [
    ['r25', 'Reference load at 2.5 mm (kN)', 13.44],
    ['r5', 'Reference load at 5 mm (kN)', 20.16],
  ],
  'Sieve analysis': [
    ['original', 'Original dry mass (g)', 1000],
    ['tolerance', 'Mass recovery tolerance (%)', 1],
  ],
  'Combined shape index': [
    ['original', 'Original eligible mass (g)', 1000],
    ['flaky', 'Flaky mass (g)', 180],
    ['elongated', 'Elongated nonflaky mass (g)', 90],
  ],
  'Water absorption': [
    ['ssd', 'SSD mass (g)', 2050],
    ['dry', 'Oven-dry mass (g)', 2000],
  ],
  'Aggregate impact value': [
    ['original', 'Original sample mass (g)', 300],
    ['fines', 'Applicable fines (g)', 60],
  ],
  'Aggregate crushing value': [
    ['original', 'Original sample mass (g)', 3000],
    ['fines', 'Applicable fines (g)', 700],
  ],
  'Los Angeles abrasion': [
    ['original', 'Initial dry mass (g)', 3000],
    ['retained', 'Retained dry mass (g)', 2400],
  ],
  Slump: [['slump', 'Measured slump (mm)', 90]],
  'Compressive strength': [
    ['load', 'Failure load (kN)', 675],
    ['x', 'Loaded face width (mm)', 150],
    ['y', 'Loaded face length (mm)', 150],
  ],
  'Air voids': [
    ['gmb', 'Bulk specific gravity Gmb', 2.4],
    ['gmm', 'Maximum theoretical Gmm', 2.5],
  ],
};
const defaultCurve: Record<string, string> = {
  CBR: '[{"x":0,"y":0},{"x":1,"y":0.5},{"x":2.5,"y":1.344},{"x":5,"y":1.6128},{"x":7.5,"y":2}]',
  'Proctor compaction': JSON.stringify(
    [6, 8, 10, 12, 14].map((w, i) => ({
      w,
      empty: 4,
      wet: 4 + [1800, 1950, 2000, 1950, 1800][i] * (1 + w / 100) * 0.001,
      volume: 0.001,
    })),
    null,
    2,
  ),
  'Sieve analysis':
    '[{"sieve":20,"mass":0},{"sieve":10,"mass":200},{"sieve":4.75,"mass":300},{"sieve":2.36,"mass":250},{"sieve":0.075,"mass":200},{"sieve":null,"mass":50}]',
};
export default function Laboratory({
  p,
  onChange,
  category,
  onNotice,
}: {
  p: Project;
  onChange: (p: Project) => void;
  category: string;
  onNotice: (s: string) => void;
}) {
  const options =
    category === 'Soil laboratory'
      ? Object.keys(forms).slice(0, 5)
      : category === 'Aggregate laboratory'
        ? Object.keys(forms).slice(5, 11)
        : Object.keys(forms).slice(11);
  const [kind, setKind] = useState(options[0]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [curve, setCurve] = useState('');
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');
  const [lot, setLot] = useState(p.lots.find((l) => l.constructed)!.id);
  const [method, setMethod] = useState('training');
  const [condition, setCondition] = useState('soaked');
  const [observation, setObservation] = useState('True');
  const [cast, setCast] = useState('2026-11-10');
  const [date, setDate] = useState('2026-12-08');
  const [id, setId] = useState(`USER-${p.tests.length + 1}`);
  const [mddRef, setMddRef] = useState('LAB-MDD-SOIL-A');
  const [mddMaterial, setMddMaterial] = useState('SOIL-A');
  const [compactionMethod, setCompactionMethod] = useState('Modified training');
  const [location, setLocation] = useState('');
  const [ch, setCh] = useState('0+025');
  const [ret, setRet] = useState('');
  const [structure, setStructure] = useState('Culvert C1 headwall');
  const [sample, setSample] = useState('CONC-C1');
  const [notes, setNotes] = useState('');
  const [failure, setFailure] = useState('Normal');
  const [samplingTime, setSamplingTime] = useState('09:00');
  const fields = forms[kind] || [];
  const n = (key: string) => {
    const raw = values[key] ?? String(fields.find((f) => f[0] === key)?.[2] ?? '');
    if (raw.trim() === '') throw Error('Missing numerical observation.');
    const v = Number(raw);
    E.finite(v);
    return v;
  };
  function calculate() {
    try {
      setError('');
      if (!method.trim()) throw Error('Documented test method required.');
      let r: Record<string, unknown> = {};
      switch (kind) {
        case 'Moisture content':
          r = {
            ...E.moisture(n('m1'), n('m2'), n('m3')),
            formula: '100 × water mass / dry soil mass',
          };
          break;
        case 'Relative compaction':
          r = {
            ...E.density(n('wet'), n('volume'), n('w'), n('mdd')),
            formula: 'ρwet = mass / volume; ρdry = ρwet / (1+w/100); RC = 100ρdry/MDD',
          };
          break;
        case 'Sand replacement':
          r = {
            ...E.sandDensity(n('discharged'), n('cone'), n('sand'), n('wet'), n('w'), n('mdd')),
            formula: 'Hole volume = (discharged − cone) / calibrated sand density',
          };
          break;
        case 'Proctor compaction': {
          const out = E.proctor(JSON.parse(curve || defaultCurve[kind]));
          r = { ...out, value: out.observed.y, review: !out.fitted };
          break;
        }
        case 'CBR':
          r = {
            ...E.cbr(
              JSON.parse(curve || defaultCurve[kind]),
              n('r25'),
              n('r5'),
              method === 'training' ? 'training-2.5' : method,
            ),
            formula: '100 × measured load / specified reference load',
          };
          break;
        case 'Sieve analysis': {
          const out = E.sieve(
            n('original'),
            JSON.parse(curve || defaultCurve[kind]),
            n('tolerance'),
          );
          r = { ...out, value: out.recovery, review: !out.valid };
          break;
        }
        case 'Combined shape index': {
          const out = E.shape(n('original'), n('flaky'), n('elongated'));
          r = {
            ...out,
            value: out.combined,
            formula: '100 × (flaky + elongated nonflaky) / original eligible mass',
          };
          break;
        }
        case 'Water absorption':
          r = {
            value: E.absorption(n('ssd'), n('dry')),
            formula: '100 × (SSD − oven-dry) / oven-dry',
          };
          break;
        case 'Aggregate impact value':
        case 'Aggregate crushing value':
          r = {
            value: E.fines(n('original'), n('fines')),
            formula: '100 × applicable fines / original test mass',
          };
          break;
        case 'Los Angeles abrasion':
          r = {
            value: E.abrasion(n('original'), n('retained')),
            formula: '100 × (initial − retained) / initial',
          };
          break;
        case 'Slump':
          r = {
            ...E.slump(n('slump'), observation),
            note:
              observation === 'True'
                ? 'Compare with configured workability range.'
                : 'Shear or collapse requires review.',
          };
          break;
        case 'Compressive strength':
          r = {
            ...E.cube(n('load'), n('x'), n('y'), cast, date),
            note: 'Specimen calculation only. No configured concrete acceptance procedure.',
          };
          break;
        case 'Air voids':
          r = {
            value: E.airVoids(n('gmb'), n('gmm')),
            note: 'Optional record; not a mix design or acceptance.',
          };
      }
      setResult(r);
    } catch (e) {
      setResult(null);
      setError((e as Error).message);
    }
  }
  function save() {
    try {
      if (!result) throw Error('Calculate the observations first.');
      const l = p.lots.find((l) => l.id === lot)!;
      const metric = kind === 'Sand replacement' ? 'Relative compaction' : kind;
      const raw: Record<string, unknown> = {
        ...Object.fromEntries(fields.map((f) => [f[0], n(f[0])])),
        ...(defaultCurve[kind] ? { measurements: JSON.parse(curve || defaultCurve[kind]) } : {}),
        method,
        mddRef,
        mddMaterial,
        compactionMethod,
        observation,
        failure,
        samplingTime,
        notes,
        cast,
        structure: kind === 'Compressive strength' || kind === 'Slump' ? structure : undefined,
        batch: sample,
        group: `${sample}-${String(result.age ?? 'fresh')}`,
        calculation: result,
      };
      const t: Test = {
        id,
        sample: id,
        location: location || `${l.id}:${E.parseChainage(ch)}`,
        lotId: lot,
        chainage: E.parseChainage(ch),
        metric,
        unit:
          kind === 'Slump'
            ? 'mm'
            : kind === 'Compressive strength'
              ? 'MPa'
              : kind === 'Proctor compaction'
                ? 'kg/m³'
                : 'percent',
        value: typeof result.value === 'number' ? result.value : null,
        date,
        source: l.source,
        lab: 'User laboratory',
        method,
        condition:
          kind === 'CBR' ? condition : kind === 'Compressive strength' ? `${result.age}-day` : '',
        material: l.material,
        profile: p.profile,
        provenance: 'calculated',
        raw,
        evaluation: states[2],
        rule: null,
        ...(ret ? { retestOf: ret } : {}),
      };
      let next = addTest(p, t);
      const saved = next.tests[next.tests.length - 1];
      if (result.review || result.value === null) saved.evaluation = states[5];
      if (kind === 'Sieve analysis' && result.valid === false) saved.evaluation = states[3];
      if (ret)
        next = {
          ...next,
          ncrs: next.ncrs.map((n) => (n.testId === ret ? { ...n, retestId: id } : n)),
        };
      onChange(next);
      onNotice(`Saved ${id} with calculation and criteria snapshot.`);
      setId(`USER-${next.tests.length + 1}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const points =
    kind === 'Proctor compaction'
      ? (result?.points as E.Point[])
      : kind === 'CBR' && result
        ? JSON.parse(curve || defaultCurve[kind])
        : kind === 'Sieve analysis' && result
          ? (result.table as { sieve: number | null; passing: number }[])
              .filter((r) => r.sieve !== null)
              .map((r) => ({ x: r.sieve!, y: r.passing }))
          : [];
  return (
    <div className="lab-layout">
      <section className="panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">RAW OBSERVATIONS</span>
            <h2>Laboratory workbench</h2>
          </div>
          <span className="chip">SI units</span>
        </div>
        <label>
          Test procedure
          <select
            aria-label="Test procedure"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setValues({});
              setCurve('');
              setResult(null);
              setError('');
            }}
          >
            {options.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <div className="form-grid">
          {fields.map(([key, label, def]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                step="any"
                value={values[key] ?? def}
                onChange={(e) => {
                  setValues({ ...values, [key]: e.target.value });
                  setResult(null);
                }}
              />
            </label>
          ))}
        </div>
        {defaultCurve[kind] && (
          <label>
            Measured rows (editable JSON)
            {kind === 'Sieve analysis' && (
              <small>Add lower / upper to rows for your documented envelope.</small>
            )}
            <textarea
              rows={10}
              value={curve || defaultCurve[kind]}
              onChange={(e) => {
                setCurve(e.target.value);
                setResult(null);
              }}
            />
          </label>
        )}
        <label>
          Method reference
          <input
            value={method}
            onChange={(e) => {
              setMethod(e.target.value);
              setResult(null);
            }}
          />
        </label>
        {['Relative compaction', 'Sand replacement'].includes(kind) && (
          <>
            <div className="notice">
              Confirm method suitability for the material. Cutter and sand replacement methods are
              not suitable for every soil or coarse aggregate.
            </div>
            <div className="form-grid">
              <label>
                MDD reference / certificate
                <input value={mddRef} onChange={(e) => setMddRef(e.target.value)} />
              </label>
              <label>
                MDD material ID
                <input value={mddMaterial} onChange={(e) => setMddMaterial(e.target.value)} />
              </label>
              <label>
                Reference compaction method
                <input
                  value={compactionMethod}
                  onChange={(e) => setCompactionMethod(e.target.value)}
                />
              </label>
            </div>
          </>
        )}
        {kind === 'CBR' && (
          <label>
            Test condition
            <select value={condition} onChange={(e) => setCondition(e.target.value)}>
              <option>soaked</option>
              <option>unsoaked</option>
            </select>
            <small>
              Reference loads are illustrative benchmark inputs. Origin correction must be
              laboratory approved and documented.
            </small>
          </label>
        )}
        {kind === 'Slump' && (
          <label>
            Observed form
            <select
              value={observation}
              onChange={(e) => {
                setObservation(e.target.value);
                setResult(null);
              }}
            >
              <option>True</option>
              <option>Shear</option>
              <option>Collapse</option>
            </select>
          </label>
        )}
        {kind === 'Compressive strength' && (
          <div className="form-grid">
            <label>
              Casting date
              <input
                type="date"
                value={cast}
                onChange={(e) => {
                  setCast(e.target.value);
                  setResult(null);
                }}
              />
            </label>
            <label>
              Sample / batch group
              <input value={sample} onChange={(e) => setSample(e.target.value)} />
            </label>
          </div>
        )}
        {['Slump', 'Compressive strength'].includes(kind) && (
          <label>
            Structure / construction activity
            <input value={structure} onChange={(e) => setStructure(e.target.value)} />
          </label>
        )}
        <label>
          Specimen / equipment notes and tested fractions
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        {kind === 'Proctor compaction' && (
          <label>
            Compaction method / energy
            <input value={compactionMethod} onChange={(e) => setCompactionMethod(e.target.value)} />
          </label>
        )}
        {kind === 'Slump' && (
          <label>
            Sampling time
            <input
              type="time"
              value={samplingTime}
              onChange={(e) => setSamplingTime(e.target.value)}
            />
          </label>
        )}
        {kind === 'Compressive strength' && (
          <label>
            Failure observation
            <input value={failure} onChange={(e) => setFailure(e.target.value)} />
          </label>
        )}
        <button className="primary" onClick={calculate}>
          Calculate result
        </button>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </section>
      <div>
        <section className="panel result">
          <span className="eyebrow">CALCULATION OUTPUT</span>
          <h2>
            {result
              ? typeof result.value === 'number'
                ? `${result.value.toFixed(3)} ${kind === 'Compressive strength' ? 'MPa' : kind === 'Slump' ? 'mm' : kind === 'Proctor compaction' ? 'kg/m³' : '%'}`
                : 'Requires engineering review'
              : 'Ready to calculate'}
          </h2>
          <p>
            {result
              ? String(
                  result.formula ??
                    result.note ??
                    'Observed measurements and documented calculation',
                )
              : 'Enter raw measurements and calculate to see the result and intermediate values.'}
          </p>
          {result && (
            <dl className="results">
              {Object.entries(result)
                .filter(([k, v]) => typeof v === 'number' && k !== 'value')
                .map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{Number(v).toFixed(4)}</dd>
                  </div>
                ))}
            </dl>
          )}
          {result?.review === true && (
            <div className="notice">
              Engineering review required. This result will not be marked as meeting a criterion.
            </div>
          )}
          {points?.length > 0 && (
            <Chart
              points={points}
              logX={kind === 'Sieve analysis'}
              series={
                kind === 'Sieve analysis' && result?.table
                  ? (['lower', 'upper'] as const)
                      .map((bound) => ({
                        label: `Project ${bound} envelope`,
                        color: bound === 'lower' ? '#c59042' : '#8b789e',
                        points: (
                          result.table as { sieve: number | null; lower?: number; upper?: number }[]
                        )
                          .filter((r) => r.sieve !== null && typeof r[bound] === 'number')
                          .map((r) => ({ x: r.sieve!, y: r[bound]! })),
                      }))
                      .filter((s) => s.points.length > 0)
                  : []
              }
              label={
                kind === 'CBR'
                  ? 'Penetration (mm) / load (kN)'
                  : kind === 'Sieve analysis'
                    ? 'Sieve opening (mm, log) / passing (%)'
                    : 'Moisture (%) / dry density (kg/m³)'
              }
            />
          )}
          <small>
            {kind === 'Proctor compaction'
              ? 'MDD output is the observed peak. Fitted peak, when bracketed, is recorded separately.'
              : ''}
          </small>
          {result?.table !== undefined && (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Sieve</th>
                    <th>Retained %</th>
                    <th>Passing %</th>
                    <th>Envelope</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    result.table as {
                      sieve: number | null;
                      retained: number;
                      passing: number;
                      exceeds: boolean;
                    }[]
                  ).map((r, i) => (
                    <tr key={i}>
                      <td>{r.sieve ?? 'Pan'}</td>
                      <td>{r.retained.toFixed(2)}</td>
                      <td>{r.passing.toFixed(2)}</td>
                      <td>{r.exceeds ? 'Outside' : 'Within / not specified'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="panel">
          <h2>Attach to inspection register</h2>
          <label>
            Construction lot
            <select
              aria-label="Construction lot"
              value={lot}
              onChange={(e) => {
                setLot(e.target.value);
                const l = p.lots.find((l) => l.id === e.target.value)!;
                setCh(E.chainage(l.start + 25));
              }}
            >
              {p.lots
                .filter((l) => l.constructed)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.id} · {lotLabel(l)}
                  </option>
                ))}
            </select>
          </label>
          <div className="form-grid">
            <label>
              Test / specimen ID
              <input value={id} onChange={(e) => setId(e.target.value)} />
            </label>
            <label>
              Chainage
              <input value={ch} onChange={(e) => setCh(e.target.value)} />
            </label>
            <label>
              Test date
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setResult(null);
                }}
              />
            </label>
            <label>
              Sampling location ID
              <input
                placeholder="Defaults to lot + chainage"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </label>
          </div>
          <label>
            Linked original (retest only)
            <select value={ret} onChange={(e) => setRet(e.target.value)}>
              <option value="">Routine independent sample</option>
              {p.tests
                .filter(
                  (t) =>
                    t.lotId === lot &&
                    t.metric === (kind === 'Sand replacement' ? 'Relative compaction' : kind) &&
                    t.evaluation === states[1],
                )
                .map((t) => (
                  <option key={t.id}>{t.id}</option>
                ))}
            </select>
          </label>
          <button disabled={!result} className="primary" onClick={save}>
            Save calculated test
          </button>
        </section>
      </div>
    </div>
  );
}
