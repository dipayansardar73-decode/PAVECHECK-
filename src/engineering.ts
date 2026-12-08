/** Deterministic calculations. SI units unless a function explicitly names another unit. */
export function finite(...v: number[]) {
  if (v.some((x) => typeof x !== 'number' || !Number.isFinite(x)))
    throw Error('Every observation must be a finite number.');
}
export function positive(...v: number[]) {
  finite(...v);
  if (v.some((x) => x <= 0))
    throw Error('Mass, volume and reference denominators must be greater than zero.');
}
export function nonnegative(...v: number[]) {
  finite(...v);
  if (v.some((x) => x < 0)) throw Error('Observations cannot be negative.');
}
export function moisture(m1: number, m2: number, m3: number) {
  nonnegative(m1, m2, m3);
  if (m2 < m3 || m3 <= m1) throw Error('Require wet ≥ dry > empty container mass.');
  return { water: m2 - m3, dry: m3 - m1, value: (100 * (m2 - m3)) / (m3 - m1) };
}
export function density(wetKg: number, volumeM3: number, w: number, mdd: number) {
  positive(wetKg, volumeM3, mdd);
  nonnegative(w);
  const bulk = wetKg / volumeM3,
    dry = bulk / (1 + w / 100),
    value = (100 * dry) / mdd;
  return { bulk, dry, mdd, value, review: value > 100 };
}
export function sandDensity(
  discharged: number,
  cone: number,
  sand: number,
  wet: number,
  w: number,
  mdd: number,
) {
  positive(discharged, sand);
  nonnegative(cone);
  if (discharged <= cone) throw Error('Discharged sand must exceed cone correction.');
  const holeMass = discharged - cone,
    volume = holeMass / sand;
  return { holeMass, volume, ...density(wet, volume, w, mdd) };
}
export function proctor(trials: { w: number; empty: number; wet: number; volume: number }[]) {
  if (trials.length < 1) throw Error('Enter compaction trials.');
  const points = trials
    .map((t) => {
      positive(t.volume);
      nonnegative(t.w, t.empty, t.wet);
      if (t.wet <= t.empty) throw Error('Loaded mould must exceed empty mould mass.');
      return { x: t.w, y: (t.wet - t.empty) / t.volume / (1 + t.w / 100) };
    })
    .sort((a, b) => a.x - b.x);
  if (new Set(points.map((p) => p.x)).size !== points.length)
    throw Error('Moisture values must be unique.');
  const peak = points.reduce((a, b) => (a.y > b.y ? a : b));
  const i = points.indexOf(peak);
  let fitted: null | { x: number; y: number } = null;
  if (i > 0 && i < points.length - 1) {
    const [a, b, c] = points.slice(i - 1, i + 2);
    const slope1 = (b.y - a.y) / (b.x - a.x),
      slope2 = (c.y - b.y) / (c.x - b.x),
      A = (slope2 - slope1) / (c.x - a.x),
      B = slope1 - A * (a.x + b.x),
      C = a.y - A * a.x * a.x - B * a.x,
      x = -B / (2 * A);
    if (A < 0 && x >= a.x && x <= c.x) fitted = { x, y: A * x * x + B * x + C };
  }
  return {
    points,
    observed: peak,
    fitted,
    note: fitted
      ? 'Three-point local quadratic interpolation, bounded by measured neighbours.'
      : 'No bracketed peak: observed maximum only; add trials.',
  };
}
export type Point = { x: number; y: number };
export function interpolate(points: Point[], x: number) {
  if (points.length < 2) throw Error('At least two curve points required.');
  points.forEach((p) => nonnegative(p.x, p.y));
  const p = [...points].sort((a, b) => a.x - b.x);
  if (new Set(p.map((a) => a.x)).size !== p.length) throw Error('Duplicate penetration readings.');
  if (x < p[0].x || x > p[p.length - 1].x)
    throw Error('Target is outside measured range; extrapolation prohibited.');
  const exact = p.find((p) => p.x === x);
  if (exact) return exact.y;
  const i = p.findIndex((p) => p.x > x),
    a = p[i - 1],
    b = p[i];
  return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
}
export function cbr(points: Point[], r25 = 13.44, r5 = 20.16, method = '') {
  positive(r25, r5);
  const c25 = (100 * interpolate(points, 2.5)) / r25,
    c5 = (100 * interpolate(points, 5)) / r5;
  return {
    c25,
    c5,
    value: c5 <= c25 && method === 'training-2.5' ? c25 : null,
    review: c5 > c25 || method !== 'training-2.5',
    note:
      c5 > c25
        ? '5 mm exceeds 2.5 mm: repeat-test evidence and method review required.'
        : 'Adoption requires the selected documented procedure.',
  };
}
export function sieve(
  original: number,
  rows: { sieve: number | null; mass: number; lower?: number; upper?: number }[],
  tolerance = 1,
) {
  positive(original);
  nonnegative(tolerance);
  if (!rows.length || rows.filter((r) => r.sieve === null).length !== 1)
    throw Error('Exactly one pan required.');
  let last = Infinity,
    cum = 0;
  const table = rows.map((r) => {
    nonnegative(r.mass);
    if (r.sieve !== null) {
      positive(r.sieve);
      if (r.sieve >= last) throw Error('Sieves must be strictly descending, pan last.');
      last = r.sieve;
    } else last = 0;
    cum += (100 * r.mass) / original;
    return {
      ...r,
      retained: (100 * r.mass) / original,
      cumulative: cum,
      passing: 100 - cum,
      exceeds:
        (r.lower !== undefined && 100 - cum < r.lower) ||
        (r.upper !== undefined && 100 - cum > r.upper),
    };
  });
  const recovery = (rows.reduce((s, r) => s + r.mass, 0) / original) * 100;
  return {
    table,
    recovery,
    valid: Math.abs(recovery - 100) <= tolerance,
    note: 'Original mass denominator; no renormalisation. Pan excluded from logarithmic plot.',
  };
}
export function shape(
  original: number,
  flaky: number,
  elongated: number,
  sequential = true,
  elongationDenominator = original,
) {
  positive(original, elongationDenominator);
  nonnegative(flaky, elongated);
  if (
    flaky > original ||
    elongated > elongationDenominator ||
    (sequential && flaky + elongated > original)
  )
    throw Error('Particle masses exceed eligible population.');
  return {
    fi: (100 * flaky) / original,
    ei: (100 * elongated) / elongationDenominator,
    combined: sequential ? (100 * (flaky + elongated)) / original : null,
    denominator: original,
  };
}
export function absorption(ssd: number, dry: number) {
  positive(dry);
  nonnegative(ssd);
  if (ssd < dry) throw Error('SSD mass cannot be below oven-dry mass.');
  return (100 * (ssd - dry)) / dry;
}
export function fines(original: number, finesMass: number) {
  positive(original);
  nonnegative(finesMass);
  if (finesMass > original) throw Error('Fines exceed original sample mass.');
  return (100 * finesMass) / original;
}
export function abrasion(original: number, retained: number) {
  positive(original);
  nonnegative(retained);
  if (retained > original) throw Error('Retained mass exceeds original.');
  return (100 * (original - retained)) / original;
}
export function slump(mm: number, observation: string) {
  nonnegative(mm);
  return { value: observation === 'True' ? mm : null, review: observation !== 'True' };
}
export function cube(loadKN: number, xMM: number, yMM: number, cast: string, test: string) {
  positive(loadKN, xMM, yMM);
  const age = ageDays(cast, test);
  return { value: (loadKN * 1000) / (xMM * yMM), age, area: xMM * yMM };
}
export function validDate(d: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    !isNaN(Date.parse(d)) &&
    new Date(d).toISOString().slice(0, 10) === d
  );
}
export function ageDays(cast: string, test: string) {
  if (!validDate(cast) || !validDate(test)) throw Error('Valid ISO dates required.');
  const n = (Date.parse(test) - Date.parse(cast)) / 86400000;
  if (n < 0) throw Error('Testing cannot precede casting.');
  return n;
}
export function stats(values: number[]) {
  if (!values.length) return { n: 0, mean: null, sd: null };
  finite(...values);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return {
    n: values.length,
    mean,
    sd:
      values.length > 1
        ? Math.sqrt(values.reduce((s, x) => s + (x - mean) ** 2, 0) / (values.length - 1))
        : null,
  };
}
export function airVoids(gmb: number, gmm: number) {
  positive(gmb, gmm);
  if (gmb > gmm) throw Error('Gmb must not exceed Gmm.');
  return 100 * (1 - gmb / gmm);
}
export function parseChainage(s: string) {
  if (!/^(\d+\+\d{3}|\d+(\.\d+)?)$/.test(s.trim()))
    throw Error('Use metres or chainage such as 1+250.');
  const parts = s.split('+');
  const n = parts.length === 2 ? Number(parts[0]) * 1000 + Number(parts[1]) : Number(s);
  nonnegative(n);
  return n;
}
export function chainage(n: number) {
  return `${Math.floor(n / 1000)}+${Math.round(n % 1000)
    .toString()
    .padStart(3, '0')}`;
}
export function randomPositions(seed: number, start: number, end: number, n: number) {
  finite(seed, start, end, n);
  if (end <= start || n < 0 || !Number.isInteger(n) || n > 10000)
    throw Error('Invalid sampling range/count.');
  let a = seed >>> 0;
  return Array.from({ length: n }, () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return Math.round((start + (a / 4294967296) * (end - start)) * 100) / 100;
  });
}
