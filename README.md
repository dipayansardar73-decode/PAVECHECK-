# PaveCheck

**Intelligent Highway Quality Assurance System**

PaveCheck is a browser-based civil engineering workstation connecting laboratory measurements with construction lots, chainage, pavement layers, material sources, sampling coverage and corrective actions.

**Author:** Dipayan Sardar · Department of Civil Engineering, Jadavpur University, India.

[Public source repository](https://github.com/dipayansardar73-decode/PAVECHECK-)

[Live demonstration](https://dipayansardar73-decode.github.io/PAVECHECK-/)

The complete source, verification records and GitHub Actions deployment workflow are provided here. No official construction records are included.

![PaveCheck project overview](docs/overview.png)

## What it does

- Manages a 1 km synthetic training corridor with 80 lots across two carriageways and four principal pavement layers.
- Offers moisture, Proctor, cutter/sand-replacement density, relative compaction, CBR, sieve gradation, shape indices, absorption, impact, crushing, abrasion, slump and concrete cube calculations. Includes an optional air-voids calculator.
- Keeps calculations separate from project criteria. Six clearly labelled illustrative rules can be versioned; approved user-defined project rules have a separate profile.
- Displays a selectable chainage-by-layer evidence matrix and configurable illustrative pavement cross-section.
- Counts routine sampling at unique independent locations using constructed quantities. Retests do not fill missing routine coverage.
- Tracks original failures, corrective actions, linked retests and explicit reviewer closure through an eight-stage NCR workflow.
- Provides transparent trends, failure denominators, material-source comparisons, layer counts, NCR Pareto and concrete specimen-group statistics.
- Imports externally reported CSV values and portable full-project JSON. Exports registers, project backups and a self-contained printable HTML technical report.
- Saves validated data in the current browser, without a paid API, Python runtime, application authentication or backend.

All example records are synthetic. Software review states are preliminary QC records, not acceptance certificates or construction release.

## Motivation

Quality-control records are useful only when their sample identity, laboratory method, material source, construction location and required evidence remain connected. PaveCheck provides that connection and makes missing inspections and unresolved failures visible. It complements drainage and earthwork planning without modifying other repositories.

## Run locally

Requires Node.js 22 or later:

```sh
npm ci
npm run dev
```

For a static production build:

```sh
npm run build
npm run preview
```

The `dist/` directory can be hosted by any static web server. Vite uses `base: './'`, so assets resolve on both a root deployment and the GitHub Pages `/PAVECHECK-/` project path. No application server is required by visitors.

## Verification

```sh
npm test
npm run generate
python -m pip install pytest
python -m pytest tests/test_independent.py -q
npm run build
npx playwright install chromium
npm run test:browser
```

See [VERIFICATION.md](docs/VERIFICATION.md) for actual executed results and scope. Browser tests cover both carriageways, drill-down, calculation, save/reload, criteria history, NCR creation, linked retest and reviewer closure, report downloads, malformed imports and mobile access. GitHub Actions runs the same checks before Pages deployment.

## Engineering equations

| Measurement | Calculation |
| --- | --- |
| Moisture | w = 100(Mwet − Mdry)/(Mdry − Mcontainer) |
| Dry density | ρd = ρbulk/(1 + w/100) |
| Relative compaction | RC = 100ρfield,dry/MDD |
| CBR | 100 × measured load/reference load |
| Sieve passing | 100 − cumulative retained mass/original dry mass × 100 |
| Sequential combined shape | 100 × (flaky + elongated nonflaky)/original eligible mass |
| Absorption | 100 × (SSD − oven-dry)/oven-dry |
| Concrete strength | failure load in kN × 1,000 / actual loaded area in mm² |
| Routine sample requirement | ceil(constructed quantity/quantity per test), with an explicit minimum only when configured |

Mass/volume units and denominators are explicit. Invalid observations do not create results. CBR extrapolation is prohibited. A greater 5 mm CBR triggers review instead of automatic adoption. Unbracketed compaction trials report the observed maximum only. See [METHODOLOGY.md](docs/METHODOLOGY.md).

## Architecture

```mermaid
flowchart LR
  A[Raw observations / reported values] --> B[Validation]
  B --> C[Pure engineering functions]
  C --> D[Test records]
  E[Versioned project criteria] --> D
  F[Lots / quantities / independent locations] --> G[Evidence and sampling]
  D --> G
  G --> H[NCR and linked retests]
  D --> I[Charts and reports]
  G --> I
  H --> I
  J[Validated browser storage] <--> D
```

- `src/engineering.ts`: pure calculations, interpolation, statistics, chainage and seeded positions.
- `src/model.ts`: typed project model, deterministic data, criterion matching, snapshots, sampling and NCR transitions.
- `src/io.ts`: atomic CSV validation, JSON validation, safe exports and self-contained HTML report.
- `src/Laboratory.tsx`: raw laboratory workbench and traceable record attachment.
- `src/App.tsx`: connected corridor, inspection, analytics, criteria and reporting workspaces.
- `scripts/generate.mjs`: deterministic dataset, template and JavaScript benchmark export.
- `tests/`: numerical, workflow, independent Python and production-browser checks.

## Data schema

| Entity | Key fields |
| --- | --- |
| Project | schema version, identity, corridor bounds, seed, profile, provenance |
| Lot | ID, range, carriageway, layer, sublot, source, material, construction date/quantity/unit, required metrics, sampling rule |
| Test | ID, sample, independent location, lot, chainage, metric/value/unit, date, laboratory, method, condition, provenance, raw observations, evaluation, exact rule snapshot, original retest link |
| Rule | ID/version/profile, layer/metric/unit, material/method/condition, bounds/inclusivity, effective/expiry dates, source, notes, sampling description |
| NCR | ID, original test/lot, issue, action, responsible role, state, linked retest, reviewer events |

[Downloadable synthetic project JSON](public/data/synthetic-project.json), [CSV template](public/data/test-template.csv), [complex raw observation examples](public/data/complex-measurements.json). The JSON schema is versioned as `schema: 1`. Unknown or malformed projects are rejected. Externally reported values remain distinguishable from raw-observation calculations.

## References and limits

[Source review](docs/SOURCES.md) distinguishes retrieved authoritative context from unverified editions. Formal MoRTH, IRC or BIS acceptance profiles are intentionally not claimed. The six DEMO limits are training data. The CBR loads 13.44/20.16 kN are benchmark inputs, not a universal standards assertion.

[Known limitations](docs/LIMITATIONS.md): browser-local identities are not authenticated signatures; records are not tamper-proof; no accredited laboratory or field validation; no pavement structural design; concrete statistics do not establish contractual acceptance; complex age-specific sampling and formal CBR repeat adoption require engineering review.

## License

Original code: [MIT](LICENSE). [Third-party notices](docs/THIRD_PARTY.md).
