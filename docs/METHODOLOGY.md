# PaveCheck methodology

PaveCheck links observations to a sample, independent location, construction lot, carriageway, material source and laboratory method. Metres are the internal chainage unit; intervals are half-open [start, end). The bundled 80 lots represent 10 segments × 4 layers × 2 carriageways. The default width is 10 m per carriageway, with 1,000 m² per constructed lot. Quantity is explicitly stored rather than inferred as completed from planned length.

## Calculations

| Module | Formula and units |
| --- | --- |
| Moisture | 100(M2 − M3)/(M3 − M1); consistent mass units |
| Wet density | wet mass kg / volume m³ |
| Dry density | wet density / (1 + moisture/100) |
| Relative compaction | 100 × field dry density / relevant reference MDD |
| Sand replacement | hole volume = (discharged − cone correction) kg / calibrated sand kg/m³ |
| CBR | 100 × measured kN / reference kN, separately at 2.5 and 5 mm |
| Sieve passing | 100 − cumulative retained mass/original dry mass × 100 |
| Flakiness | 100 × flaky mass/original eligible mass |
| Elongation | 100 × elongated mass/documented eligible mass |
| Sequential combined shape | 100 × (flaky + elongated nonflaky)/original eligible mass |
| Absorption | 100 × (SSD − oven-dry)/oven-dry |
| AIV / ACV | 100 × applicable fines/original eligible sample |
| LA abrasion | 100 × (initial dry − retained dry)/initial dry |
| Concrete strength | failure kN × 1,000 / actual loaded face mm² = MPa |
| Air voids | 100 × (1 − Gmb/Gmm), compatible specimen inputs only |

Proctor points are derived from mould mass difference and volume. The observed peak is always retained. A three-point quadratic through a local peak is available only when measurements bracket it, curvature is negative and the vertex lies between neighbouring measured moisture contents. No extrapolated MDD is adopted. Standard and Modified Proctor records must be distinguished by their documented reference.

CBR uses piecewise linear interpolation within measured readings. Benchmark reference loads 13.44 and 20.16 kN are illustrative. The training procedure adopts 2.5 mm only if 5 mm does not exceed it; otherwise no final result is adopted. Formal method-specific repeat evidence and origin-correction workflows require engineering review.

Sieve mass recovery uses the original mass, with configurable tolerance. No renormalisation occurs. Semilog plotting excludes pan. Row-specific lower and upper envelopes can be entered with raw sieve rows; observations, envelopes and calculation output are stored in the result record. These are project data, not claimed standard gradations.

## Evaluation and history

Rules carry profile, ID, version, layer, metric, unit, method, condition, material, effective/expiry dates, bounds, inclusivity, source, reviewer notes and sampling description. Exact rule snapshots accompany new evaluations. New versions never rewrite stored outcomes. A mismatched unit, effective date or expired version requires review. Missing rules never create passing results.

The profile called Illustrative training criteria reproduces the six example limits in the brief. It is synthetic and does not implement official MoRTH, BIS or IRC acceptance. User-defined rules can be created in a separate profile.

Routine required count = max(explicit minimum, ceil(constructed quantity/quantity per test)). Unique valid locations in applicable required test types count once. Retests do not count as routine coverage. A lot is ready for review only with adequate routine locations, required metrics meeting configured criteria and no unresolved NCR. Unknown material sources require review. Concrete structure records do not satisfy soil sampling coverage.

NCRs move sequentially through eight states. Closure requires a separately saved linked retest meeting its recorded criterion, reviewer name/role, comments and explicit reviewer transition. Original results remain unchanged. Local roles are not authenticated signatures.

## Data provenance

Seed 748 and deterministic formulas generate all bundled observations in `src/model.ts:demonstration`. `npm run generate` exports the project and independent benchmark outputs. No chart has independent random data. Random suggested sampling locations use a seeded LCG with multiplier 1664525, increment 1013904223, modulus 2³².

Analytical failure rate uses valid records whose historical states are Meets configured criterion or Does not meet configured criterion. Pending, invalid and unsupported records are reported separately. Retests remain separate observations; independence and comparability must be assessed before statistical inference. Sample SD uses n−1. No process capability or predictive ML claims are made.
