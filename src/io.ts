import { Project, Test, Rule, addTest, coverage, lotStatus, states, validateLot } from './model';
import { validDate, chainage } from './engineering';
export function csv(rows: Record<string, unknown>[]) {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    let s = typeof v === 'object' ? JSON.stringify(v) : String(v ?? '');
    if (/^[=+@\-\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return [keys.map(cell).join(','), ...rows.map((r) => keys.map((k) => cell(r[k])).join(','))].join(
    '\r\n',
  );
}
export function parseCSV(input: string) {
  const lines: string[][] = [];
  let row: string[] = [],
    v = '',
    quoted = false;
  const text = input.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        v += '"';
        i++;
      } else if (v === '' || quoted) quoted = !quoted;
      else throw Error('Malformed CSV quote.');
    } else if (c === ',' && !quoted) {
      row.push(v);
      v = '';
    } else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(v);
      if (row.some(Boolean)) lines.push(row);
      row = [];
      v = '';
    } else v += c;
  }
  if (quoted) throw Error('Unclosed CSV quote.');
  if (v || row.length) {
    row.push(v);
    lines.push(row);
  }
  const headers = lines.shift();
  if (!headers || new Set(headers).size !== headers.length)
    throw Error('Unique CSV headers required.');
  return lines.map((r, i) => {
    if (r.length !== headers.length) throw Error(`CSV row ${i + 2}: wrong number of fields.`);
    return Object.fromEntries(headers.map((k, j) => [k, r[j]]));
  });
}
export const template =
  'test_id,lot_id,chainage_m,carriageway,layer,test_type,test_date,value,unit,material_id,method_ref,source\nUSER-001,L-SUB-01,25,L,Subgrade,CBR,2026-11-20,10,percent,SOIL-A,training,Borrow area A';
export function importCSV(p: Project, text: string) {
  let next = structuredClone(p);
  const errors: string[] = [];
  parseCSV(text).forEach((r, i) => {
    try {
      const fields = [
        'test_id',
        'lot_id',
        'chainage_m',
        'carriageway',
        'layer',
        'test_type',
        'test_date',
        'value',
        'unit',
        'material_id',
        'method_ref',
        'source',
      ];
      if (fields.some((k) => !r[k]?.trim())) throw Error('Missing required field.');
      const l = p.lots.find((l) => l.id === r.lot_id);
      if (!l || l.layer !== r.layer || l.carriageway !== r.carriageway)
        throw Error('Lot, layer and carriageway mismatch.');
      const known = [
        'CBR',
        'Relative compaction',
        'Water absorption',
        'Combined shape index',
        'Slump',
        'Compressive strength',
        'Moisture content',
        'Flakiness index',
        'Elongation index',
        'Aggregate impact value',
        'Aggregate crushing value',
        'Los Angeles abrasion',
        'Proctor compaction',
      ];
      if (!known.includes(r.test_type)) throw Error('Unrecognised test type.');
      const t: Test = {
        id: r.test_id,
        sample: r.sample_id || r.test_id,
        location: r.location_id || `${r.lot_id}:${r.chainage_m}`,
        lotId: r.lot_id,
        chainage: Number(r.chainage_m),
        metric: r.test_type,
        unit: r.unit,
        value: Number(r.value),
        date: r.test_date,
        material: r.material_id,
        method: r.method_ref,
        source: r.source,
        lab: r.lab_id || 'External laboratory (not specified)',
        condition: r.condition || (r.test_type === 'CBR' ? 'soaked' : ''),
        profile: p.profile,
        provenance: 'externally reported',
        raw: {
          importRow: i + 2,
          methodProvenance: r.method_ref,
          conditionAssumption:
            r.test_type === 'CBR' && !r.condition
              ? 'soaked training assumption; requires review'
              : '',
        },
        evaluation: states[2],
        rule: null,
      };
      next = addTest(next, t);
      if (r.test_type === 'CBR' && !r.condition)
        next.tests[next.tests.length - 1].evaluation = states[5];
    } catch (e) {
      errors.push(`Row ${i + 2}: ${(e as Error).message}`);
    }
  });
  if (errors.length) throw Error(errors.join('\n'));
  return next;
}
function object(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
export function validateProject(input: unknown): Project {
  if (
    !object(input) ||
    input.schema !== 1 ||
    typeof input.name !== 'string' ||
    !Number.isFinite(input.start) ||
    !Number.isFinite(input.end) ||
    Number(input.end) <= Number(input.start) ||
    !Array.isArray(input.lots) ||
    !Array.isArray(input.tests) ||
    !Array.isArray(input.rules) ||
    !Array.isArray(input.ncrs) ||
    !object(input.thickness) ||
    !Array.isArray(input.audit)
  )
    throw Error('Unsupported or incomplete project schema.');
  const p = input as unknown as Project;
  if (p.lots.length > 10000 || p.tests.length > 100000)
    throw Error('Project exceeds supported local capacity.');
  const lots = p.lots;
  p.lots = [];
  for (const l of lots) {
    validateLot(p, l);
    p.lots.push(l);
  }
  const testIds = new Set<string>(),
    samples = new Set<string>();
  for (const t of p.tests) {
    if (
      !object(t) ||
      !t.id ||
      testIds.has(t.id) ||
      !t.sample ||
      samples.has(t.sample) ||
      !p.lots.some((l) => l.id === t.lotId) ||
      !Number.isFinite(t.chainage) ||
      !validDate(t.date) ||
      !states.includes(t.evaluation) ||
      (t.value !== null && (!Number.isFinite(t.value) || t.value < 0)) ||
      !object(t.raw)
    )
      throw Error('Invalid, duplicate or incomplete test in project JSON.');
    if ((t.evaluation === states[0] || t.evaluation === states[1]) && (t.value === null || !t.rule))
      throw Error('Evaluated results require a valid value and historical rule.');
    const expectedUnit =
      t.metric === 'Slump'
        ? 'mm'
        : t.metric === 'Compressive strength'
          ? 'MPa'
          : t.metric === 'Proctor compaction'
            ? 'kg/m³'
            : 'percent';
    if (t.unit !== expectedUnit) throw Error('Inconsistent result unit.');
    const l = p.lots.find((l) => l.id === t.lotId)!;
    if (t.chainage < l.start || t.chainage >= l.end) throw Error('Test outside lot bounds.');
    if (
      t.rule &&
      (!Number.isInteger(t.rule.version) ||
        t.rule.version < 1 ||
        !t.rule.source ||
        t.rule.metric !== t.metric ||
        t.rule.unit !== t.unit)
    )
      throw Error('Invalid historical criteria snapshot.');
    testIds.add(t.id);
    samples.add(t.sample);
  }
  for (const t of p.tests)
    if (t.retestOf && !testIds.has(t.retestOf)) throw Error('Missing original result for retest.');
  for (const r of p.rules) validateRule(r);
  for (const n of p.ncrs)
    if (!testIds.has(n.testId) || !Array.isArray(n.events) || !n.events.length)
      throw Error('Invalid NCR reference/history.');
  return p;
}
export function validateRule(r: Rule) {
  if (
    !r.id ||
    !Number.isInteger(r.version) ||
    r.version < 1 ||
    !r.profile ||
    !r.metric ||
    !r.unit ||
    !r.source ||
    !validDate(r.effective) ||
    (r.expires && (!validDate(r.expires) || r.expires < r.effective)) ||
    (r.lower === null && r.upper === null) ||
    (r.lower !== null && !Number.isFinite(r.lower)) ||
    (r.upper !== null && !Number.isFinite(r.upper)) ||
    (r.lower !== null && r.upper !== null && r.lower > r.upper)
  )
    throw Error(
      'Rule requires ID, profile, version, source, valid dates and ordered numerical limits.',
    );
}
export function download(name: string, data: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const esc = (s: unknown) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
function table(rows: Record<string, unknown>[]) {
  if (!rows.length) return '<p>No records.</p>';
  return `<table><thead><tr>${Object.keys(rows[0])
    .map((k) => `<th>${esc(k)}</th>`)
    .join('')}</tr></thead><tbody>${rows
    .map(
      (r) =>
        `<tr>${Object.values(r)
          .map((v) => `<td>${esc(typeof v === 'object' ? JSON.stringify(v) : v)}</td>`)
          .join('')}</tr>`,
    )
    .join('')}</tbody></table>`;
}
export function report(p: Project) {
  const summary = p.lots.map((l) => ({
    Lot: l.id,
    Chainage: `${chainage(l.start)}–${chainage(l.end)}`,
    Carriageway: l.carriageway,
    Layer: l.layer,
    Constructed: l.constructed,
    State: lotStatus(p, l),
    Required: coverage(p, l).required,
    Completed: coverage(p, l).completed,
    Outstanding: coverage(p, l).outstanding,
  }));
  const colors = (s: string) =>
    s === 'Ready for review'
      ? '#3e936d'
      : /NCR|Nonconforming/.test(s)
        ? '#cb6459'
        : s === 'Not constructed'
          ? '#dce2e7'
          : '#d9a13e';
  const strips = ['L', 'R']
    .map(
      (cw) =>
        `<h3>Carriageway ${cw}</h3><svg viewBox="0 0 720 160" role="img" aria-label="Corridor evidence matrix">${[
          'Embankment',
          'Subgrade',
          'GSB',
          'WMM',
        ]
          .map(
            (layer, j) =>
              `<text x="0" y="${j * 34 + 20}" font-size="12">${layer}</text>${p.lots
                .filter((l) => l.carriageway === cw && l.layer === layer)
                .map(
                  (l, i) =>
                    `<rect x="${110 + i * 60}" y="${j * 34}" width="54" height="28" fill="${colors(lotStatus(p, l))}"><title>${esc(l.id + ' ' + lotStatus(p, l))}</title></rect>`,
                )
                .join('')}`,
          )
          .join('')}</svg>`,
    )
    .join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>PaveCheck technical report</title><style>body{font:14px system-ui;color:#172d3a;max-width:1200px;margin:40px auto;padding:24px}h1{font-size:32px}h2{margin-top:40px;border-bottom:2px solid #315e5b;padding-bottom:8px}table{border-collapse:collapse;width:100%;font-size:11px;table-layout:fixed;overflow-wrap:anywhere}td,th{border:1px solid #ccd4d9;padding:7px;text-align:left}th{background:#edf4f2}svg{max-width:800px}details{border:1px solid #dae4e0;padding:14px;margin:16px 0;break-inside:avoid}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;background:#f5f8f7;padding:12px}.notice{background:#fff5d9;padding:16px}@media print{body{margin:0;padding:0}tr{break-inside:avoid}h2{break-after:avoid}}</style><h1>PaveCheck</h1><p>Preliminary quality-control record · Generated ${esc(new Date().toISOString())}</p><div class="notice">Synthetic demonstration / user-entered data. Not a signed inspection certificate, construction release or contractual acceptance.</div><h2>Project and provenance</h2><p>${esc(p.name)} · ${esc(p.description)}</p><p>${esc(p.provenance)} Seed: ${p.seed}. Profile: ${esc(p.profile)}</p><h2>Corridor evidence charts</h2>${strips}<p>Green: ready for review. Red: unresolved failure/NCR. Amber: missing evidence or review. Grey: not constructed.</p><h2>Lot and sampling register</h2>${table(summary)}<h2>Test observations, calculations and historical criteria</h2>${table(p.tests.map((t) => ({ Test: t.id, Lot: t.lotId, Metric: t.metric, Result: t.value === null ? 'Missing' : t.value.toFixed(3) + ' ' + t.unit, State: t.evaluation, Rule: t.rule ? t.rule.id + ' v' + t.rule.version : 'None' })))}<h2>Raw observations and traceability appendix</h2>${p.tests.map((t) => `<details open><summary><strong>${esc(t.id)} · ${esc(t.metric)}</strong></summary><p>Sample ${esc(t.sample)} · Location ${esc(t.location)} · ${esc(t.date)} · ${esc(t.lab)} · ${esc(t.method)} · ${esc(t.condition)} · ${esc(t.provenance)}${t.retestOf ? ' · Retest of ' + esc(t.retestOf) : ''}</p><pre>${esc(JSON.stringify(t.raw, null, 2))}</pre><p>Historical criterion: ${esc(t.rule ? JSON.stringify(t.rule) : 'No applicable criterion')}</p></details>`).join('')}<h2>Current and archived criteria</h2>${table(p.rules.map((r) => ({ ...r })))}<h2>Nonconformity and corrective-action history</h2>${table(p.ncrs.map((n) => ({ ...n })))}<h2>Sampling suggestions and project history</h2>${table(p.audit.map((e) => ({ ...e })))}<h2>Methodology</h2><p>Moisture = 100(Mwet−Mdry)/(Mdry−Mcontainer). Dry density = wet density/(1+w/100). RC = 100ρdry/MDD. CBR = 100 load/reference load with interpolation within measured range only. Strength = kN×1000/actual loaded face area. Sequential combined shape uses disjoint masses and original eligible denominator. Sampling uses ceiling(constructed quantity/quantity per test), unique independent locations, excluding retests.</p><h2>Software verification</h2><p>See VERIFICATION.md in the accompanying source for executed automated test counts. These are computational checks; no field or accredited laboratory validation.</p><h2>Scope and outstanding evidence</h2><p>${summary.filter((l) => l.Outstanding > 0).length} lots have outstanding routine samples. Nonconformities remain recorded after retesting and require explicit reviewer action. Identity fields are local labels, not authenticated signatures. No official standards acceptance profile is provided. Layer thicknesses are illustrative and are not pavement structural design.</p><h2>References</h2><p><a href="https://www.fhwa.dot.gov/publications/research/infrastructure/12039/index.cfm">FHWA-HRT-12-039 (2012, archived QA context)</a>; <a href="https://www.fhwa.dot.gov/engineering/geotech/pubs/05037/05b.cfm">FHWA NHI-05-037, CBR context</a>; <a href="https://standards.bis.gov.in/">BIS catalogue</a>. Verify contract, edition and method before real use.</p></html>`;
}
